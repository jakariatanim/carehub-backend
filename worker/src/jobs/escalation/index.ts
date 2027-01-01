import { createAlert, prisma, publishEvent } from '@carehub/db';

const LOCK_KEY_ESCALATION = 41002;

export async function runEscalation(now = new Date()): Promise<{ l1Sent: number; l2Sent: number }> {
  let l1Sent = 0;
  let l2Sent = 0;

  await prisma.$transaction(async (tx) => {
    const lockRows = await tx.$queryRaw<Array<{ locked: boolean }>>`
      SELECT pg_try_advisory_xact_lock(${LOCK_KEY_ESCALATION}) AS locked
    `;
    if (!lockRows[0]?.locked) return;

    // Fetch candidate non-PRN doses that are still pending or missed with escalationLevel < 2
    const candidates = await tx.doseLog.findMany({
      where: {
        status: { in: ['pending', 'missed'] },
        escalationLevel: { lt: 2 },
        scheduledAt: { lte: now },
        schedule: {
          scheduleType: { not: 'prn' },
          status: 'active',
        },
      },
      include: {
        patient: {
          select: {
            id: true,
            name: true,
            missedAlertAfterMinutes: true,
          },
        },
        schedule: {
          select: {
            id: true,
            graceMinutes: true,
            customName: true,
            brand: { select: { nameEn: true, nameBn: true } },
          },
        },
      },
      take: 100,
    });

    for (const dose of candidates) {
      const graceMs = dose.schedule.graceMinutes * 60_000;
      const l2DelayMs = dose.patient.missedAlertAfterMinutes * 60_000;
      const l1Time = new Date(dose.scheduledAt.getTime() + graceMs);
      const l2Time = new Date(l1Time.getTime() + l2DelayMs);

      if (now < l1Time) continue;

      const medNameBn = dose.schedule.brand?.nameBn ?? dose.schedule.customName ?? 'ওষুধ';
      const medNameEn = dose.schedule.brand?.nameEn ?? dose.schedule.customName ?? 'Medicine';

      const links = await tx.caregiverLink.findMany({
        where: { patientId: dose.patientId, status: 'approved' },
        select: { caregiverId: true, permission: true },
      });

      const attendants = links.filter((l) => l.permission === 'ATTENDANT').map((l) => l.caregiverId);
      const primaries = links.filter((l) => l.permission === 'PRIMARY').map((l) => l.caregiverId);
      const viewers = links.filter((l) => l.permission === 'FAMILY_VIEWER').map((l) => l.caregiverId);
      const hasAnyCaregiver = links.length > 0;

      // Level 1 escalation
      if (dose.escalationLevel === 0 && now >= l1Time) {
        const updated = await tx.doseLog.updateMany({
          where: {
            id: dose.id,
            status: { in: ['pending', 'missed'] },
            escalationLevel: 0,
          },
          data: {
            status: 'missed',
            missedAlertedAt: now,
            escalationLevel: 1,
          },
        });

        if (updated.count === 1) {
          l1Sent++;
          const recipientsNotified: string[] = [];

          if (attendants.length > 0) {
            for (const cgId of attendants) {
              await createAlert(tx, {
                recipientId: cgId,
                patientId: dose.patientId,
                doseLogId: dose.id,
                scheduleId: dose.scheduleId,
                type: 'MISSED_L1',
                severity: 'YELLOW',
                dedupeKey: `MISSED_L1:${dose.id}:${cgId}`,
                titleBn: `মিসড ডোজ (L1): ${medNameBn}`,
                titleEn: `Missed Dose (L1): ${medNameEn}`,
                messageBn: `${dose.patient.name}-এর ${medNameBn} ডোজের সময় পার হয়ে গেছে। অনুগ্রহ করে দ্রুত খোঁজ নিন।`,
                messageEn: `${dose.patient.name}'s dose of ${medNameEn} is overdue. Please check in.`,
              });
              recipientsNotified.push(cgId);
            }
            // Immediate INFO notice to PRIMARY when ATTENDANT exists
            for (const cgId of primaries) {
              await createAlert(tx, {
                recipientId: cgId,
                patientId: dose.patientId,
                doseLogId: dose.id,
                scheduleId: dose.scheduleId,
                type: 'MISSED_INFO_PRIMARY',
                severity: 'INFO',
                dedupeKey: `MISSED_INFO_PRIMARY:${dose.id}:${cgId}`,
                titleBn: `তথ্য: ${medNameBn} ডোজ দেরি হচ্ছে`,
                titleEn: `Info: ${medNameEn} dose overdue`,
                messageBn: `${dose.patient.name}-এর ${medNameBn} ডোজ এখনো নেওয়া হয়নি। অ্যাটেন্ড্যান্টকে L1 রিমাইন্ডার পাঠানো হয়েছে।`,
                messageEn: `${dose.patient.name}'s ${medNameEn} dose is overdue. Attendant has been notified (L1).`,
              });
              recipientsNotified.push(cgId);
            }
          } else if (hasAnyCaregiver) {
            const directTargets = [...new Set([...primaries, ...viewers])];
            for (const cgId of directTargets) {
              await createAlert(tx, {
                recipientId: cgId,
                patientId: dose.patientId,
                doseLogId: dose.id,
                scheduleId: dose.scheduleId,
                type: 'MISSED_L1',
                severity: 'YELLOW',
                dedupeKey: `MISSED_L1:${dose.id}:${cgId}`,
                titleBn: `মিসড ডোজ (L1): ${medNameBn}`,
                titleEn: `Missed Dose (L1): ${medNameEn}`,
                messageBn: `${dose.patient.name}-এর ${medNameBn} ডোজের সময় পার হয়ে গেছে।`,
                messageEn: `${dose.patient.name}'s dose of ${medNameEn} is overdue.`,
              });
              recipientsNotified.push(cgId);
            }
          } else {
            // No caregiver linked: alert the patient directly
            await createAlert(tx, {
              recipientId: dose.patientId,
              patientId: dose.patientId,
              doseLogId: dose.id,
              scheduleId: dose.scheduleId,
              type: 'MISSED_L1',
              severity: 'YELLOW',
              dedupeKey: `MISSED_L1:${dose.id}:${dose.patientId}`,
              titleBn: `রিমাইন্ডার: ${medNameBn} বাকি আছে`,
              titleEn: `Reminder: ${medNameEn} overdue`,
              messageBn: `আপনার ${medNameBn} ডোজের সময় পার হয়ে গেছে।`,
              messageEn: `Your dose of ${medNameEn} is overdue.`,
            });
            recipientsNotified.push(dose.patientId);
          }

          await publishEvent(tx, 'carehub_events', {
            event: 'alerts_updated',
            patientId: dose.patientId,
            recipientIds: recipientsNotified,
          });
        }
      }

      // Level 2 escalation (caregivers only — never send "please contact" to the patient themselves)
      if (now >= l2Time && hasAnyCaregiver) {
        const updated = await tx.doseLog.updateMany({
          where: {
            id: dose.id,
            status: 'missed',
            escalationLevel: 1,
          },
          data: {
            escalatedAt: now,
            escalationLevel: 2,
          },
        });

        if (updated.count === 1) {
          l2Sent++;
          const l2Targets = [...new Set([...primaries, ...viewers])];

          for (const targetId of l2Targets) {
            await createAlert(tx, {
              recipientId: targetId,
              patientId: dose.patientId,
              doseLogId: dose.id,
              scheduleId: dose.scheduleId,
              type: 'MISSED_L2',
              severity: 'RED',
              dedupeKey: `MISSED_L2:${dose.id}:${targetId}`,
              titleBn: `জরুরি মিসড ডোজ (L2): ${medNameBn}`,
              titleEn: `Urgent Missed Dose (L2): ${medNameEn}`,
              messageBn: `${dose.patient.name}-এর ${medNameBn} ডোজ এখনো নেওয়া হয়নি। অনুগ্রহ করে এখনই যোগাযোগ করুন।`,
              messageEn: `${dose.patient.name}'s dose of ${medNameEn} is still missed. Please check immediately.`,
            });
          }

          if (l2Targets.length > 0) {
            await publishEvent(tx, 'carehub_events', {
              event: 'alerts_updated',
              patientId: dose.patientId,
              recipientIds: l2Targets,
            });
          }
        }
      }
    }
  });

  return { l1Sent, l2Sent };
}
