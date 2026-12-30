import type { DbClient, ScheduleType } from '@carehub/db';

export interface NormalizedTimeSlot {
  key: string;
  time: string; // HH:mm in patient.timezone
  label?: string;
}

export function normalizeTimeSlots(raw: unknown): NormalizedTimeSlot[] {
  if (!Array.isArray(raw)) return [];
  const result: NormalizedTimeSlot[] = [];
  for (const item of raw) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (/^\d{2}:\d{2}$/.test(trimmed)) {
        result.push({ key: trimmed, time: trimmed });
      }
    } else if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>;
      const time = typeof rec.time === 'string' ? rec.time.trim() : '';
      const key = typeof rec.key === 'string' && rec.key.trim() ? rec.key.trim() : time;
      const label = typeof rec.label === 'string' && rec.label.trim() ? rec.label.trim() : undefined;
      if (/^\d{2}:\d{2}$/.test(time)) {
        result.push(label ? { key, time, label } : { key, time });
      }
    }
  }
  return result;
}

/**
 * Returns the local calendar date string (YYYY-MM-DD) for a UTC timestamp in the given IANA timezone.
 */
export function getLocalDateString(date: Date, timeZone: string): string {
  const safeTz = validateTimeZone(timeZone);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function validateTimeZone(timeZone: string): string {
  try {
    Intl.DateTimeFormat('en-US', { timeZone });
    return timeZone;
  } catch {
    return 'Asia/Dhaka';
  }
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
    if (part.type !== 'literal') {
      map[part.type] = Number(part.value);
    }
  }
  const hour = map.hour === 24 ? 0 : map.hour;
  const asUtc = Date.UTC(map.year, map.month - 1, map.day, hour, map.minute, map.second);
  return asUtc - utcDate.getTime();
}

/**
 * Converts a local calendar date (YYYY-MM-DD) + local time (HH:mm) in `timeZone` into a UTC Date.
 */
export function localDateTimeToUtc(dateStr: string, timeStr: string, timeZone: string): Date {
  const safeTz = validateTimeZone(timeZone);
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm, 0, 0);
  const offset1 = getTzOffsetMs(new Date(guess), safeTz);
  const firstPass = guess - offset1;
  const offset2 = getTzOffsetMs(new Date(firstPass), safeTz);
  return new Date(guess - offset2);
}

export function addDaysToDateString(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function dayOfWeekFromDateString(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
}

function diffDaysBetweenDateStrings(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  const msA = Date.UTC(ay, am - 1, ad);
  const msB = Date.UTC(by, bm - 1, bd);
  return Math.round((msA - msB) / 86400000);
}

export interface ScheduleForGeneration {
  id: string;
  patientId: string;
  scheduleType: ScheduleType;
  scheduleVersion: number;
  timeSlots: unknown;
  daysOfWeek: number[];
  intervalDays: number | null;
  startDate: Date;
  endDate: Date | null;
  status: string;
}

export interface GenerateScheduleDosesOptions {
  daysAhead?: number;
  now?: Date;
  /** If set, only doses with scheduledAt > minScheduledAt are created/revived (used by switch-brand). */
  minScheduledAt?: Date;
}

/**
 * Generates pending DoseLog rows for a schedule for [today .. today + daysAhead] in the patient's timezone.
 * - Skips PRN schedules (PRN isolation rule).
 * - Revives cancelled future doses on the same slot (sets pending + updated scheduledAt).
 * - Idempotent: never duplicates an existing (scheduleId, localScheduledDate, slotKey).
 */
export async function generateDosesForSchedule(
  db: DbClient,
  schedule: ScheduleForGeneration,
  patientTimeZone: string,
  options: GenerateScheduleDosesOptions = {},
): Promise<{ created: number; revived: number }> {
  if (schedule.status !== 'active' || schedule.scheduleType === 'prn') {
    return { created: 0, revived: 0 };
  }

  const slots = normalizeTimeSlots(schedule.timeSlots);
  if (slots.length === 0) {
    return { created: 0, revived: 0 };
  }

  const now = options.now ?? new Date();
  const daysAhead = options.daysAhead ?? 2;
  const todayLocal = getLocalDateString(now, patientTimeZone);
  const startDateStr = schedule.startDate.toISOString().slice(0, 10);
  const endDateStr = schedule.endDate ? schedule.endDate.toISOString().slice(0, 10) : null;

  let created = 0;
  let revived = 0;

  for (let offset = 0; offset <= daysAhead; offset++) {
    const localDateStr = addDaysToDateString(todayLocal, offset);

    if (localDateStr < startDateStr) continue;
    if (endDateStr && localDateStr > endDateStr) continue;

    if (schedule.daysOfWeek.length > 0) {
      const dow = dayOfWeekFromDateString(localDateStr);
      if (!schedule.daysOfWeek.includes(dow)) continue;
    } else if (schedule.intervalDays && schedule.intervalDays > 0) {
      const daysSinceStart = diffDaysBetweenDateStrings(localDateStr, startDateStr);
      if (daysSinceStart < 0 || daysSinceStart % schedule.intervalDays !== 0) continue;
    }

    const localDateObj = new Date(`${localDateStr}T00:00:00.000Z`);

    for (const slot of slots) {
      const scheduledAt = localDateTimeToUtc(localDateStr, slot.time, patientTimeZone);

      if (options.minScheduledAt && scheduledAt.getTime() <= options.minScheduledAt.getTime()) {
        continue;
      }

      const existing = await db.doseLog.findFirst({
        where: {
          scheduleId: schedule.id,
          localScheduledDate: localDateObj,
          slotKey: slot.key,
        },
        select: { id: true, status: true, scheduledAt: true },
      });

      if (existing) {
        if (existing.status === 'cancelled' && scheduledAt.getTime() > now.getTime()) {
          await db.doseLog.update({
            where: { id: existing.id },
            data: {
              status: 'pending',
              scheduledAt,
              scheduleVersion: schedule.scheduleVersion,
            },
          });
          revived++;
        }
        continue;
      }

      await db.doseLog.create({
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
      created++;
    }
  }

  return { created, revived };
}
