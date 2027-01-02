import { sendNotification, setVapidDetails } from 'web-push';
import { prisma } from '@carehub/db';

const LOCK_KEY_PUSH = 41004;
const LOOKBACK_MS = 10 * 60_000;
const LOOKAHEAD_MS = 1 * 60_000;
const BATCH_SIZE = 100;

export interface GenericPushPayload {
  title: string;
  body: string;
  url: '/patient/today' | '/notifications';
  tag: string;
}

/**
 * Privacy rule: NEVER include medicine names, doses, diagnoses, or health data in push payloads.
 */
export function buildGenericPushPayload(lang: 'bn' | 'en' = 'bn'): GenericPushPayload {
  if (lang === 'en') {
    return {
      title: 'CareHub Reminder',
      body: 'Time for your medicine — open CareHub',
      url: '/patient/today',
      tag: 'carehub-dose-reminder',
    };
  }
  return {
    title: 'CareHub রিমাইন্ডার',
    body: 'ওষুধ খাওয়ার সময় হয়েছে — CareHub খুলে দেখুন',
    url: '/patient/today',
    tag: 'carehub-dose-reminder',
  };
}

function getVapidConfig(): { publicKey: string; privateKey: string; subject: string } | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() || '';
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || '';
  const subject = process.env.VAPID_SUBJECT?.trim() || 'mailto:support@carehub.local';
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject };
}

export interface PushRunResult {
  sent: number;
  deletedStale: number;
  claimedDoses: number;
  skipped: boolean;
}

export async function runPushReminders(now = new Date()): Promise<PushRunResult> {
  const vapid = getVapidConfig();
  if (!vapid) {
    return { sent: 0, deletedStale: 0, claimedDoses: 0, skipped: true };
  }

  setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  // Claim due doses atomically inside a short advisory-locked transaction (no network I/O inside lock)
  const claimedTargets: Array<{ patientId: string; lang: 'bn' | 'en' }> = [];
  let claimedDoses = 0;

  await prisma.$transaction(async (tx) => {
    const lockRows = await tx.$queryRaw<Array<{ locked: boolean }>>`
      SELECT pg_try_advisory_xact_lock(${LOCK_KEY_PUSH}) AS locked
    `;
    if (!lockRows[0]?.locked) return;

    const windowStart = new Date(now.getTime() - LOOKBACK_MS);
    const windowEnd = new Date(now.getTime() + LOOKAHEAD_MS);

    const candidates = await tx.doseLog.findMany({
      where: {
        status: 'pending',
        remindedAt: null,
        scheduledAt: {
          gte: windowStart,
          lte: windowEnd,
        },
        schedule: {
          scheduleType: { not: 'prn' },
          status: 'active',
        },
      },
      select: {
        id: true,
        patientId: true,
        patient: {
          select: {
            language: true,
          },
        },
      },
      take: BATCH_SIZE,
    });

    const seenPatients = new Set<string>();
    for (const dose of candidates) {
      const updated = await tx.doseLog.updateMany({
        where: {
          id: dose.id,
          status: 'pending',
          remindedAt: null,
        },
        data: {
          remindedAt: now,
        },
      });
      if (updated.count === 1) {
        claimedDoses++;
        if (!seenPatients.has(dose.patientId)) {
          seenPatients.add(dose.patientId);
          claimedTargets.push({
            patientId: dose.patientId,
            lang: dose.patient.language === 'en' ? 'en' : 'bn',
          });
        }
      }
    }
  });

  if (claimedTargets.length === 0) {
    return { sent: 0, deletedStale: 0, claimedDoses, skipped: false };
  }

  let sent = 0;
  let deletedStale = 0;

  for (const target of claimedTargets) {
    const subs = await prisma.pushSubscription.findMany({
      where: { userId: target.patientId },
      select: { id: true, endpoint: true, p256dh: true, auth: true },
    });
    if (subs.length === 0) continue;

    const payload = JSON.stringify(buildGenericPushPayload(target.lang));

    for (const sub of subs) {
      try {
        await sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          payload,
          { TTL: 600 },
        );
        sent++;
      } catch (err) {
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          await prisma.pushSubscription.deleteMany({ where: { id: sub.id } });
          deletedStale++;
        } else {
          // Never log endpoint secrets, medicine names, or health data
          console.error('Worker push send failed with status:', statusCode || 'unknown');
        }
      }
    }
  }

  return { sent, deletedStale, claimedDoses, skipped: false };
}
