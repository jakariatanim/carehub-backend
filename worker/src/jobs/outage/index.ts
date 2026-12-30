import { createAlert, prisma } from '@carehub/db';

const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
const ADVISORY_LOCK_KEY = 400102;

/**
 * Detects overdue pending doses after a >2h downtime gap:
 * silently marks them as `missed` and creates ONE `OUTAGE_SUMMARY` alert per affected patient.
 */
export async function runOutageCheck(
  now: Date = new Date(),
  outageThresholdMs: number = TWO_HOURS_MS,
): Promise<{ markedMissed: number; summaryAlerts: number }> {
  return prisma.$transaction(async (tx) => {
    const lockRows = await tx.$queryRaw<Array<{ locked: boolean }>>`
      SELECT pg_try_advisory_xact_lock(${ADVISORY_LOCK_KEY}) AS locked
    `;
    if (!lockRows[0]?.locked) {
      return { markedMissed: 0, summaryAlerts: 0 };
    }

    const cutoff = new Date(now.getTime() - outageThresholdMs);
    const staleDoses = await tx.doseLog.findMany({
      where: {
        status: 'pending',
        scheduledAt: { lt: cutoff },
        schedule: { scheduleType: { not: 'prn' } },
      },
      select: { id: true, patientId: true },
    });

    if (staleDoses.length === 0) {
      return { markedMissed: 0, summaryAlerts: 0 };
    }

    const byPatient = new Map<string, string[]>();
    for (const d of staleDoses) {
      const list = byPatient.get(d.patientId) ?? [];
      list.push(d.id);
      byPatient.set(d.patientId, list);
    }

    const dayKey = now.toISOString().slice(0, 10);
    let summaryAlerts = 0;

    for (const [patientId, doseIds] of byPatient.entries()) {
      await tx.doseLog.updateMany({
        where: { id: { in: doseIds }, status: 'pending' },
        data: {
          status: 'missed',
          missedAlertedAt: now,
          escalatedAt: now,
          escalationLevel: 2,
        },
      });

      const caregivers = await tx.caregiverLink.findMany({
        where: { patientId, status: 'approved' },
        select: { caregiverId: true },
      });
      const recipientIds = [patientId, ...caregivers.map((c) => c.caregiverId)];

      for (const recipientId of recipientIds) {
        await createAlert(tx, {
          recipientId,
          patientId,
          type: 'OUTAGE_SUMMARY',
          severity: 'YELLOW',
          dedupeKey: `OUTAGE_SUMMARY:${patientId}:${dayKey}:${recipientId}`,
          titleBn: 'সার্ভার ডাউনটাইম সারসংক্ষেপ',
          titleEn: 'Outage Summary',
          messageBn: `সার্ভার সাময়িক বন্ধ থাকায় ${doseIds.length}টি পুরনো ডোজ মিসড হিসেবে চিহ্নিত হয়েছে। অনুগ্রহ করে তালিকাটি দেখুন।`,
          messageEn: `Due to temporary downtime, ${doseIds.length} overdue dose(s) were marked as missed. Please review.`,
        });
        summaryAlerts++;
      }
    }

    return { markedMissed: staleDoses.length, summaryAlerts };
  });
}
