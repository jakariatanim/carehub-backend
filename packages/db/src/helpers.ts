import type { AlertSeverity, AlertType, JobTrigger, Prisma, PrismaClient } from '@prisma/client';

export type DbClient = PrismaClient | Prisma.TransactionClient;

export interface CreateAlertInput {
  recipientId: string;
  patientId: string;
  type: AlertType;
  severity: AlertSeverity;
  dedupeKey: string;
  titleBn: string;
  titleEn: string;
  messageBn: string;
  messageEn: string;
  doseLogId?: string | null;
  scheduleId?: string | null;
  secondaryScheduleId?: string | null;
}

export async function createAlert(db: DbClient, input: CreateAlertInput) {
  return db.alert.upsert({
    where: {
      recipientId_type_dedupeKey: {
        recipientId: input.recipientId,
        type: input.type,
        dedupeKey: input.dedupeKey,
      },
    },
    create: {
      recipientId: input.recipientId,
      patientId: input.patientId,
      type: input.type,
      severity: input.severity,
      dedupeKey: input.dedupeKey,
      titleBn: input.titleBn,
      titleEn: input.titleEn,
      messageBn: input.messageBn,
      messageEn: input.messageEn,
      doseLogId: input.doseLogId ?? null,
      scheduleId: input.scheduleId ?? null,
      secondaryScheduleId: input.secondaryScheduleId ?? null,
    },
    update: {},
  });
}

export interface ResolveAlertsInput {
  patientId?: string;
  scheduleId?: string;
  doseLogId?: string;
  types?: AlertType[];
  resolvedNote: string;
}

export async function resolveAlerts(db: DbClient, input: ResolveAlertsInput) {
  const where: Prisma.AlertWhereInput = {
    resolvedAt: null,
  };
  if (input.patientId) where.patientId = input.patientId;
  if (input.scheduleId) {
    where.OR = [{ scheduleId: input.scheduleId }, { secondaryScheduleId: input.scheduleId }];
  }
  if (input.doseLogId) where.doseLogId = input.doseLogId;
  if (input.types && input.types.length > 0) where.type = { in: input.types };

  return db.alert.updateMany({
    where,
    data: {
      resolvedAt: new Date(),
      resolvedNote: input.resolvedNote,
    },
  });
}

export async function publishEvent(
  db: DbClient,
  channel: 'carehub_events',
  payload: Record<string, unknown>,
) {
  const serialized = JSON.stringify(payload);
  await db.$executeRaw`SELECT pg_notify(${channel}, ${serialized})`;
}

export interface EnqueueInteractionCheckInput {
  patientId: string;
  scheduleId?: string | null;
  prescriptionId?: string | null;
  trigger: JobTrigger;
}

export async function enqueueInteractionCheck(db: DbClient, input: EnqueueInteractionCheckInput) {
  const job = await db.interactionCheckJob.create({
    data: {
      patientId: input.patientId,
      scheduleId: input.scheduleId ?? null,
      prescriptionId: input.prescriptionId ?? null,
      trigger: input.trigger,
      status: 'pending',
    },
  });

  await publishEvent(db, 'carehub_events', {
    event: 'interaction_job_created',
    jobId: job.id,
    patientId: job.patientId,
  });

  return job;
}

export interface GenerateDosesInput {
  scheduleId: string;
  daysAhead?: number;
  now?: Date;
}

/**
 * Shared dose generator stub (Phase 0).
 * Full timezone-aware generation and cancelled future dose revival land in Phase 3/4.
 */
export async function generateDoses(_db: DbClient, _input: GenerateDosesInput): Promise<{ created: number; revived: number }> {
  return { created: 0, revived: 0 };
}
