import { createAlert, prisma, publishEvent, type PriceUnit } from '@carehub/db';

const LOCK_KEY_REFILL = 41003;
const TRACKABLE_UNITS = new Set<PriceUnit>(['piece', 'sachet']);

function getLocalDateString(timezone: string, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  }
}

function computeWeeklyUnits(schedule: {
  dosageQty: unknown;
  timeSlots: unknown;
  daysOfWeek: number[];
  intervalDays: number | null;
}): number {
  const qty = Number(schedule.dosageQty);
  const slotsCount = Array.isArray(schedule.timeSlots) ? schedule.timeSlots.length : 0;
  if (qty <= 0 || slotsCount <= 0) return 0;
  if (schedule.intervalDays && schedule.intervalDays > 0) {
    return qty * slotsCount * (7 / schedule.intervalDays);
  }
  const daysPerWeek = schedule.daysOfWeek.length > 0 ? schedule.daysOfWeek.length : 7;
  return qty * slotsCount * daysPerWeek;
}

export async function runRefillCheck(now = new Date()): Promise<{ alerted: number }> {
  let alerted = 0;

  await prisma.$transaction(async (tx) => {
    const lockRows = await tx.$queryRaw<Array<{ locked: boolean }>>`
      SELECT pg_try_advisory_xact_lock(${LOCK_KEY_REFILL}) AS locked
    `;
    if (!lockRows[0]?.locked) return;

    const schedules = await tx.schedule.findMany({
      where: {
        status: 'active',
        scheduleType: { not: 'prn' },
        stockCount: { not: null },
        refillAlertedAt: null,
      },
      include: {
        patient: {
          select: {
            id: true,
            timezone: true,
            defaultRefillThresholdDays: true,
          },
        },
        brand: {
          select: {
            nameEn: true,
            nameBn: true,
            priceUnit: true,
          },
        },
      },
      take: 100,
    });

    for (const sched of schedules) {
      if (sched.stockCount === null) continue;
      if (sched.brand && !TRACKABLE_UNITS.has(sched.brand.priceUnit)) continue;

      if (sched.endDate) {
        const localToday = new Date(`${getLocalDateString(sched.patient.timezone, now)}T00:00:00.000Z`);
        if (sched.endDate < localToday) continue;
      }

      const weeklyUnits = computeWeeklyUnits(sched);
      const dailyDose = weeklyUnits / 7;
      if (dailyDose <= 0) continue;

      const remainingDays = Number(sched.stockCount) / dailyDose;
      const threshold = sched.refillThresholdDays ?? sched.patient.defaultRefillThresholdDays;
      if (remainingDays > threshold) continue;

      // Conditional update ensures idempotency per refill_cycle
      const marked = await tx.schedule.updateMany({
        where: { id: sched.id, refillAlertedAt: null, refillCycle: sched.refillCycle },
        data: { refillAlertedAt: now },
      });
      if (marked.count !== 1) continue;

      const primaryLinks = await tx.caregiverLink.findMany({
        where: { patientId: sched.patientId, status: 'approved', permission: 'PRIMARY' },
        select: { caregiverId: true },
      });

      const recipientIds = [...new Set([sched.patientId, ...primaryLinks.map((l) => l.caregiverId)])];
      const medNameBn = sched.brand?.nameBn ?? sched.customName ?? 'ওষুধ';
      const medNameEn = sched.brand?.nameEn ?? sched.customName ?? 'Medicine';
      const roundedDays = Math.max(0, Math.floor(remainingDays));

      for (const recipientId of recipientIds) {
        await createAlert(tx, {
          recipientId,
          patientId: sched.patientId,
          scheduleId: sched.id,
          type: 'REFILL',
          severity: 'YELLOW',
          dedupeKey: `REFILL:${sched.id}:c${sched.refillCycle}:${recipientId}`,
          titleBn: `ওষুধ শেষ হয়ে আসছে: ${medNameBn}`,
          titleEn: `Low Stock: ${medNameEn}`,
          messageBn: `${medNameBn}-এর বর্তমান স্টক প্রায় ${roundedDays} দিন চলবে। সময়মতো কিনে রাখুন।`,
          messageEn: `${medNameEn} has approximately ${roundedDays} day(s) of stock left.`,
        });
      }

      alerted++;
      await publishEvent(tx, 'carehub_events', {
        event: 'alerts_updated',
        patientId: sched.patientId,
        recipientIds,
      });
    }
  });

  return { alerted };
}
