import {
  createAlert,
  prisma,
  publishEvent,
  resolveAlerts,
  type DbClient,
} from '@carehub/db';

const LOCK_KEY_INTERACTION = 41001;
const BATCH_SIZE = 5;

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

function canonicalPair(a: string, b: string): [string, string] {
  return a.localeCompare(b) < 0 ? [a, b] : [b, a];
}

function minMaxId(a: string, b: string): [string, string] {
  return a.localeCompare(b) < 0 ? [a, b] : [b, a];
}

interface ClaimedJob {
  id: string;
  patient_id: string;
  schedule_id: string | null;
  trigger: string;
}

async function processOneJob(tx: DbClient, job: ClaimedJob) {
  const startedAt = Date.now();
  const patient = await tx.user.findUnique({
    where: { id: job.patient_id },
    select: { id: true, timezone: true, isActive: true },
  });

  if (!patient) {
    await tx.interactionCheckJob.update({
      where: { id: job.id },
      data: {
        status: 'done',
        durationMs: Date.now() - startedAt,
        processedAt: new Date(),
        resultJson: { skipped: true, reason: 'patient_missing' },
      },
    });
    return;
  }

  const localToday = new Date(`${getLocalDateString(patient.timezone)}T00:00:00.000Z`);

  // Auto-complete expired active schedules (end_date < patient local today)
  const expiredSchedules = await tx.schedule.findMany({
    where: {
      patientId: patient.id,
      status: 'active',
      endDate: { lt: localToday },
    },
    select: { id: true },
  });

  if (expiredSchedules.length > 0) {
    const expiredIds = expiredSchedules.map((s) => s.id);
    await tx.schedule.updateMany({
      where: { id: { in: expiredIds }, status: 'active' },
      data: { status: 'completed' },
    });
    for (const schedId of expiredIds) {
      await resolveAlerts(tx, {
        patientId: patient.id,
        scheduleId: schedId,
        types: ['INTERACTION', 'DUPLICATE_GENERIC', 'ALLERGY'],
        resolvedNote: 'schedule_completed_auto',
      });
    }
  }

  // If triggered by schedule stop/switch, resolve alerts referencing that schedule
  if ((job.trigger === 'stop' || job.trigger === 'switch') && job.schedule_id) {
    await resolveAlerts(tx, {
      patientId: patient.id,
      scheduleId: job.schedule_id,
      types: ['INTERACTION', 'DUPLICATE_GENERIC', 'ALLERGY'],
      resolvedNote: `schedule_${job.trigger}`,
    });
  }

  // Active, non-expired schedules (per AUDIT_FIXES & Test #7b: expired excluded!)
  const activeSchedules = await tx.schedule.findMany({
    where: {
      patientId: patient.id,
      status: 'active',
      OR: [{ endDate: null }, { endDate: { gte: localToday } }],
    },
    include: {
      brand: {
        include: {
          ingredients: {
            include: {
              generic: { select: { id: true, nameEn: true, nameBn: true } },
            },
          },
        },
      },
    },
  });

  const approvedLinks = await tx.caregiverLink.findMany({
    where: { patientId: patient.id, status: 'approved' },
    select: { caregiverId: true },
  });

  const recipientIds = [...new Set([patient.id, ...approvedLinks.map((l) => l.caregiverId)])];

  const allergies = await tx.patientAllergy.findMany({
    where: { patientId: patient.id },
    include: { generic: { select: { id: true, nameEn: true, nameBn: true } } },
  });
  const allergyMap = new Map(allergies.map((a) => [a.genericId, a]));

  // Build generic -> schedules map for duplicate & interaction checks
  const schedulesByGeneric = new Map<
    string,
    Array<{ scheduleId: string; brandNameEn: string; brandNameBn: string; genericNameEn: string; genericNameBn: string }>
  >();

  for (const sched of activeSchedules) {
    if (!sched.brand) continue;
    for (const ing of sched.brand.ingredients) {
      const list = schedulesByGeneric.get(ing.genericId) ?? [];
      list.push({
        scheduleId: sched.id,
        brandNameEn: sched.brand.nameEn,
        brandNameBn: sched.brand.nameBn,
        genericNameEn: ing.generic.nameEn,
        genericNameBn: ing.generic.nameBn,
      });
      schedulesByGeneric.set(ing.genericId, list);
    }
  }

  let interactionCount = 0;
  let duplicateCount = 0;
  let allergyCount = 0;

  // 1) Allergy check (RED)
  for (const [genericId, list] of schedulesByGeneric.entries()) {
    const allergy = allergyMap.get(genericId);
    if (!allergy) continue;
    for (const item of list) {
      allergyCount++;
      for (const recipientId of recipientIds) {
        await createAlert(tx, {
          recipientId,
          patientId: patient.id,
          scheduleId: item.scheduleId,
          type: 'ALLERGY',
          severity: 'RED',
          dedupeKey: `ALLERGY:${patient.id}:${genericId}:${item.scheduleId}:${recipientId}`,
          titleBn: `অ্যালার্জি সতর্কতা: ${item.genericNameBn}`,
          titleEn: `Allergy Alert: ${item.genericNameEn}`,
          messageBn: `${item.brandNameBn}-এ থাকা ${item.genericNameBn}-এ রোগীর অ্যালার্জি নথিভুক্ত আছে। চিকিৎসকের পরামর্শ ছাড়া এটি দেবেন না।`,
          messageEn: `${item.brandNameEn} contains ${item.genericNameEn}, which is listed in patient allergies. Consult a doctor immediately.`,
        });
      }
    }
  }

  // 2) Duplicate generic check (YELLOW)
  for (const [genericId, list] of schedulesByGeneric.entries()) {
    const uniqueSchedules = [...new Map(list.map((i) => [i.scheduleId, i])).values()];
    if (uniqueSchedules.length < 2) continue;
    duplicateCount++;
    for (const item of uniqueSchedules) {
      const others = uniqueSchedules
        .filter((o) => o.scheduleId !== item.scheduleId)
        .map((o) => o.brandNameEn)
        .join(', ');
      for (const recipientId of recipientIds) {
        await createAlert(tx, {
          recipientId,
          patientId: patient.id,
          scheduleId: item.scheduleId,
          type: 'DUPLICATE_GENERIC',
          severity: 'YELLOW',
          dedupeKey: `DUP:${patient.id}:${genericId}:${item.scheduleId}:${recipientId}`,
          titleBn: `ডুপ্লিকেট জেনেরিক সতর্কতা: ${item.genericNameBn}`,
          titleEn: `Duplicate Generic: ${item.genericNameEn}`,
          messageBn: `${item.brandNameBn} এবং ${others} — দুটোতেই একই উপাদান (${item.genericNameBn}) আছে। অতিরিক্ত ডোজের ঝুঁকি এড়াতে চিকিৎসকের সাথে পরামর্শ করুন।`,
          messageEn: `${item.brandNameEn} and ${others} share the same active ingredient (${item.genericNameEn}). Consult a doctor to avoid double dosing.`,
        });
      }
    }
  }

  // 3) Drug-drug interaction check (active rules)
  const genericIds = [...schedulesByGeneric.keys()];
  if (genericIds.length >= 2) {
    const rules = await tx.drugInteraction.findMany({
      where: {
        isActive: true,
        genericAId: { in: genericIds },
        genericBId: { in: genericIds },
      },
      include: {
        genericA: { select: { nameEn: true, nameBn: true } },
        genericB: { select: { nameEn: true, nameBn: true } },
      },
    });

    const ruleByPair = new Map(
      rules.map((r) => {
        const [a, b] = canonicalPair(r.genericAId, r.genericBId);
        return [`${a}:${b}`, r];
      }),
    );

    const seenPairs = new Set<string>();
    for (let i = 0; i < genericIds.length; i++) {
      for (let j = i + 1; j < genericIds.length; j++) {
        const [gA, gB] = canonicalPair(genericIds[i], genericIds[j]);
        const rule = ruleByPair.get(`${gA}:${gB}`);
        if (!rule) continue;

        const listA = schedulesByGeneric.get(gA) ?? [];
        const listB = schedulesByGeneric.get(gB) ?? [];
        for (const sA of listA) {
          for (const sB of listB) {
            if (sA.scheduleId === sB.scheduleId) continue;
            const [minSched, maxSched] = minMaxId(sA.scheduleId, sB.scheduleId);
            const pairKey = `${rule.id}:${minSched}:${maxSched}`;
            if (seenPairs.has(pairKey)) continue;
            seenPairs.add(pairKey);
            interactionCount++;

            const statusTagBn =
              rule.reviewStatus === 'draft' ? ' [ড্রাফট: ফার্মাসিস্ট-যাচাই বাকি]' : ' [যাচাইকৃত সতর্কতা]';
            const statusTagEn =
              rule.reviewStatus === 'draft' ? ' [Draft: pharmacist review pending]' : ' [Verified alert]';

            for (const recipientId of recipientIds) {
              await createAlert(tx, {
                recipientId,
                patientId: patient.id,
                scheduleId: minSched,
                secondaryScheduleId: maxSched,
                type: 'INTERACTION',
                severity: rule.severity,
                dedupeKey: `INTERACTION:${patient.id}:${rule.id}:${rule.ruleVersion}:${minSched}:${maxSched}:${recipientId}`,
                titleBn: `ওষুধের ইন্টারঅ্যাকশন: ${rule.genericA.nameEn} + ${rule.genericB.nameEn}`,
                titleEn: `Drug Interaction: ${rule.genericA.nameEn} + ${rule.genericB.nameEn}`,
                messageBn: `${rule.warningBn} ${rule.recommendationBn}${statusTagBn}`,
                messageEn: `${rule.warningEn ?? rule.warningBn}${statusTagEn}`,
              });
            }
          }
        }
      }
    }
  }

  // Also resolve any stale open alerts for stopped/non-active schedules
  const activeScheduleIds = new Set(activeSchedules.map((s) => s.id));
  const openAlerts = await tx.alert.findMany({
    where: {
      patientId: patient.id,
      resolvedAt: null,
      type: { in: ['INTERACTION', 'DUPLICATE_GENERIC', 'ALLERGY'] },
    },
    select: { id: true, scheduleId: true, secondaryScheduleId: true },
  });
  const staleAlertIds = openAlerts
    .filter(
      (a) =>
        (a.scheduleId && !activeScheduleIds.has(a.scheduleId)) ||
        (a.secondaryScheduleId && !activeScheduleIds.has(a.secondaryScheduleId)),
    )
    .map((a) => a.id);

  if (staleAlertIds.length > 0) {
    await tx.alert.updateMany({
      where: { id: { in: staleAlertIds }, resolvedAt: null },
      data: { resolvedAt: new Date(), resolvedNote: 'schedule_no_longer_active' },
    });
  }

  const totalAlerts = interactionCount + duplicateCount + allergyCount;
  await tx.interactionCheckJob.update({
    where: { id: job.id },
    data: {
      status: 'done',
      durationMs: Date.now() - startedAt,
      processedAt: new Date(),
      lastError: null,
      resultJson: {
        active_schedules_checked: activeSchedules.length,
        interactions_found: interactionCount,
        duplicates_found: duplicateCount,
        allergies_found: allergyCount,
      },
    },
  });

  if (totalAlerts > 0) {
    await publishEvent(tx, 'carehub_events', {
      event: 'alerts_updated',
      patientId: patient.id,
      recipientIds,
    });
  }
}

export async function runInteractionCheck(): Promise<{ processed: number }> {
  let processed = 0;

  // Claim and process up to BATCH_SIZE pending jobs inside a transaction with advisory lock + SKIP LOCKED
  await prisma.$transaction(async (tx) => {
    const lockRows = await tx.$queryRaw<Array<{ locked: boolean }>>`
      SELECT pg_try_advisory_xact_lock(${LOCK_KEY_INTERACTION}) AS locked
    `;
    if (!lockRows[0]?.locked) return;

    const claimed = await tx.$queryRaw<ClaimedJob[]>`
      SELECT id, patient_id, schedule_id, trigger
      FROM interaction_check_jobs
      WHERE status = 'pending'
      ORDER BY created_at ASC
      LIMIT ${BATCH_SIZE}
      FOR UPDATE SKIP LOCKED
    `;

    for (const job of claimed) {
      await tx.interactionCheckJob.update({
        where: { id: job.id },
        data: { status: 'processing', attempts: { increment: 1 } },
      });

      try {
        await processOneJob(tx, job);
        processed++;
      } catch {
        // Never leak health data into job error logs or lastError column
        await tx.interactionCheckJob.update({
          where: { id: job.id },
          data: { status: 'failed', lastError: 'interaction_check_failed' },
        });
      }
    }
  });

  return { processed };
}
