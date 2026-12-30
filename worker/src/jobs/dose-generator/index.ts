import { prisma } from '@carehub/db';

const ADVISORY_LOCK_KEY = 400101;

function getLocalDateString(date: Date, timeZone: string): string {
  let safeTz = timeZone;
  try {
    Intl.DateTimeFormat('en-US', { timeZone });
  } catch {
    safeTz = 'Asia/Dhaka';
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

function getTzOffsetMs(utcDate: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(utcDate);
  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== 'literal') map[part.type] = Number(part.value);
  }
  const hour = map.hour === 24 ? 0 : map.hour;
  return Date.UTC(map.year, map.month - 1, map.day, hour, map.minute, map.second) - utcDate.getTime();
}

function localDateTimeToUtc(dateStr: string, timeStr: string, timeZone: string): Date {
  let safeTz = timeZone;
  try {
    Intl.DateTimeFormat('en-US', { timeZone });
  } catch {
    safeTz = 'Asia/Dhaka';
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm, 0, 0);
  const o1 = getTzOffsetMs(new Date(guess), safeTz);
  const o2 = getTzOffsetMs(new Date(guess - o1), safeTz);
  return new Date(guess - o2);
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function normalizeSlots(raw: unknown): Array<{ key: string; time: string }> {
  if (!Array.isArray(raw)) return [];
  const out: Array<{ key: string; time: string }> = [];
  for (const item of raw) {
    if (typeof item === 'string' && /^\d{2}:\d{2}$/.test(item.trim())) {
      out.push({ key: item.trim(), time: item.trim() });
    } else if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>;
      const time = typeof rec.time === 'string' ? rec.time.trim() : '';
      const key = typeof rec.key === 'string' && rec.key.trim() ? rec.key.trim() : time;
      if (/^\d{2}:\d{2}$/.test(time)) out.push({ key, time });
    }
  }
  return out;
}

/**
 * Rolling timezone-aware dose generator + end_date auto-completion.
 * Uses pg_try_advisory_xact_lock inside a transaction (safe for PgBouncer).
 */
export async function runDoseGenerator(now: Date = new Date()): Promise<{
  completedSchedules: number;
  createdDoses: number;
}> {
  return prisma.$transaction(async (tx) => {
    const lockRows = await tx.$queryRaw<Array<{ locked: boolean }>>`
      SELECT pg_try_advisory_xact_lock(${ADVISORY_LOCK_KEY}) AS locked
    `;
    if (!lockRows[0]?.locked) {
      return { completedSchedules: 0, createdDoses: 0 };
    }

    const activeSchedules = await tx.schedule.findMany({
      where: { status: 'active' },
      include: { patient: { select: { timezone: true } } },
    });

    let completedSchedules = 0;
    let createdDoses = 0;

    for (const schedule of activeSchedules) {
      const tz = schedule.patient.timezone || 'Asia/Dhaka';
      const todayLocal = getLocalDateString(now, tz);
      const startStr = schedule.startDate.toISOString().slice(0, 10);
      const endStr = schedule.endDate ? schedule.endDate.toISOString().slice(0, 10) : null;

      // Auto-complete expired schedules
      if (endStr && endStr < todayLocal) {
        await tx.schedule.update({
          where: { id: schedule.id },
          data: { status: 'completed', stoppedAt: now },
        });
        await tx.doseLog.updateMany({
          where: { scheduleId: schedule.id, status: 'pending', scheduledAt: { gt: now } },
          data: { status: 'cancelled' },
        });
        completedSchedules++;
        continue;
      }

      // PRN isolation: never auto-generate pending doses for PRN
      if (schedule.scheduleType === 'prn') continue;

      const slots = normalizeSlots(schedule.timeSlots);
      for (let offset = 0; offset <= 2; offset++) {
        const localDateStr = addDays(todayLocal, offset);
        if (localDateStr < startStr) continue;
        if (endStr && localDateStr > endStr) continue;

        if (schedule.daysOfWeek.length > 0) {
          const [y, m, d] = localDateStr.split('-').map(Number);
          const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
          if (!schedule.daysOfWeek.includes(dow)) continue;
        } else if (schedule.intervalDays && schedule.intervalDays > 0) {
          const [ay, am, ad] = localDateStr.split('-').map(Number);
          const [by, bm, bd] = startStr.split('-').map(Number);
          const diff = Math.round((Date.UTC(ay, am - 1, ad) - Date.UTC(by, bm - 1, bd)) / 86400000);
          if (diff < 0 || diff % schedule.intervalDays !== 0) continue;
        }

        const localDateObj = new Date(`${localDateStr}T00:00:00.000Z`);
        for (const slot of slots) {
          const existing = await tx.doseLog.findFirst({
            where: {
              scheduleId: schedule.id,
              localScheduledDate: localDateObj,
              slotKey: slot.key,
            },
            select: { id: true },
          });
          if (existing) continue;

          const scheduledAt = localDateTimeToUtc(localDateStr, slot.time, tz);
          await tx.doseLog.create({
            data: {
              scheduleId: schedule.id,
              scheduleVersion: schedule.scheduleVersion,
              patientId: schedule.patientId,
              localScheduledDate: localDateObj,
              slotKey: slot.key,
              scheduledAt,
              status: 'pending',
            },
          });
          createdDoses++;
        }
      }
    }

    return { completedSchedules, createdDoses };
  });
}
