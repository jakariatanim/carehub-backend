import { Router } from 'express';
import { z } from 'zod';
import {
  createAlert,
  DoseStatus,
  prisma,
  publishEvent,
  resolveAlerts,
} from '@carehub/db';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { AppError, sendError } from '../../shared/errors.js';
import {
  addDaysToDateString,
  getLocalDateString,
} from '../schedules/dose-generator.js';

export const dosesRouter = Router();

const TWENTY_MINUTES_MS = 20 * 60 * 1000;
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

const updateDoseStatusSchema = z.object({
  status: z.enum(['taken', 'taken_late', 'skipped', 'undo']),
  skipReason: z.string().trim().max(200).optional().nullable(),
  confirm: z.boolean().optional(),
  idempotencyKey: z.string().trim().max(120).optional(),
});

const prnDoseSchema = z.object({
  scheduleId: z.string().uuid('সঠিক ওষুধের শিডিউল নির্বাচন করুন।'),
  confirm: z.boolean().optional(),
  idempotencyKey: z.string().trim().max(120).optional(),
});

type AccessMode = 'read' | 'dose_write';

async function canAccessPatientDoses(
  userId: string,
  role: string,
  patientId: string,
  mode: AccessMode,
): Promise<boolean> {
  if (role === 'ADMIN') return false;
  if (userId === patientId) return true;
  if (role !== 'CAREGIVER') return false;

  const link = await prisma.caregiverLink.findUnique({
    where: {
      patientId_caregiverId: {
        patientId,
        caregiverId: userId,
      },
    },
    select: { status: true, permission: true },
  });
  if (!link || link.status !== 'approved') return false;
  if (mode === 'read') return true;
  // Both PRIMARY and ATTENDANT can log/undo doses; FAMILY_VIEWER is read-only.
  return link.permission === 'PRIMARY' || link.permission === 'ATTENDANT';
}

const doseInclude = {
  schedule: {
    select: {
      id: true,
      brandId: true,
      customName: true,
      dosageQty: true,
      dosageUnit: true,
      scheduleType: true,
      pillColor: true,
      stockCount: true,
      graceMinutes: true,
      status: true,
      brand: {
        select: {
          id: true,
          nameEn: true,
          nameBn: true,
          company: true,
          pillColor: true,
        },
      },
    },
  },
};

function serializeDose(d: {
  id: string;
  scheduleId: string;
  scheduleVersion: number;
  patientId: string;
  localScheduledDate: Date;
  slotKey: string | null;
  scheduledAt: Date;
  status: DoseStatus;
  previousStatus: DoseStatus | null;
  skipReason: string | null;
  takenAt: Date | null;
  takenByUserId: string | null;
  stockDeducted: { toString(): string } | number;
  schedule: {
    id: string;
    brandId: string | null;
    customName: string | null;
    dosageQty: { toString(): string } | number;
    dosageUnit: string;
    scheduleType: string;
    pillColor: string | null;
    stockCount: { toString(): string } | number | null;
    graceMinutes: number;
    status: string;
    brand: {
      id: string;
      nameEn: string;
      nameBn: string;
      company: string;
      pillColor: string | null;
    } | null;
  };
}) {
  return {
    id: d.id,
    scheduleId: d.scheduleId,
    scheduleVersion: d.scheduleVersion,
    patientId: d.patientId,
    localScheduledDate: d.localScheduledDate.toISOString().slice(0, 10),
    slotKey: d.slotKey,
    scheduledAt: d.scheduledAt.toISOString(),
    status: d.status,
    previousStatus: d.previousStatus,
    skipReason: d.skipReason,
    takenAt: d.takenAt ? d.takenAt.toISOString() : null,
    takenByUserId: d.takenByUserId,
    stockDeducted: Number(d.stockDeducted),
    schedule: {
      id: d.schedule.id,
      nameEn: d.schedule.brand?.nameEn || d.schedule.customName || 'ওষুধ',
      nameBn: d.schedule.brand?.nameBn || d.schedule.customName || 'ওষুধ',
      company: d.schedule.brand?.company || null,
      dosageQty: Number(d.schedule.dosageQty),
      dosageUnit: d.schedule.dosageUnit,
      scheduleType: d.schedule.scheduleType,
      pillColor: d.schedule.pillColor || d.schedule.brand?.pillColor || null,
      stockCount: d.schedule.stockCount !== null ? Number(d.schedule.stockCount) : null,
      graceMinutes: d.schedule.graceMinutes,
      status: d.schedule.status,
    },
  };
}

// 35. GET /api/v1/patients/:id/doses/today
dosesRouter.get(
  '/patients/:id/doses/today',
  requireAuth,
  requireRole('PATIENT', 'CAREGIVER'),
  async (req, res, next) => {
    try {
      const idCheck = z.string().uuid().safeParse(req.params.id);
      if (!idCheck.success) {
        return sendError(res, 400, 'VALIDATION_ERROR', 'সঠিক রোগীর ID দিন।', 'Invalid patient ID.');
      }

      const patientId = idCheck.data;
      const allowed = await canAccessPatientDoses(req.user!.id, req.user!.role, patientId, 'read');
      if (!allowed) {
        return sendError(res, 403, 'FORBIDDEN', 'আজকের ওষুধ দেখার অনুমতি নেই।', 'Forbidden.');
      }

      const patient = await prisma.user.findUnique({
        where: { id: patientId },
        select: {
          id: true,
          name: true,
          timezone: true,
          bloodGroup: true,
          emergencyContactPhone: true,
          chronicConditions: true,
          alarmSound: true,
          _count: { select: { allergies: true } },
        },
      });
      if (!patient) {
        return sendError(res, 404, 'PATIENT_NOT_FOUND', 'রোগী পাওয়া যায়নি।', 'Patient not found.');
      }

      const todayLocal = getLocalDateString(new Date(), patient.timezone);
      const todayDate = new Date(`${todayLocal}T00:00:00.000Z`);

      const [todayDoses, prnSchedules, recentDoses] = await Promise.all([
        prisma.doseLog.findMany({
          where: {
            patientId,
            localScheduledDate: todayDate,
            status: { not: 'cancelled' },
          },
          include: doseInclude,
          orderBy: { scheduledAt: 'asc' },
        }),
        prisma.schedule.findMany({
          where: {
            patientId,
            scheduleType: 'prn',
            status: 'active',
          },
          include: {
            brand: {
              select: { id: true, nameEn: true, nameBn: true, company: true, pillColor: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.doseLog.findMany({
          where: {
            patientId,
            localScheduledDate: {
              gte: new Date(`${addDaysToDateString(todayLocal, -30)}T00:00:00.000Z`),
              lte: todayDate,
            },
            status: { not: 'cancelled' },
            schedule: { scheduleType: { not: 'prn' } },
          },
          select: { localScheduledDate: true, status: true },
        }),
      ]);

      const scheduledDoses = todayDoses.filter((d) => d.schedule.scheduleType !== 'prn');
      const prnDoses = todayDoses.filter((d) => d.schedule.scheduleType === 'prn');

      const summary = {
        total: scheduledDoses.length,
        taken: scheduledDoses.filter((d) => d.status === 'taken' || d.status === 'taken_late').length,
        skipped: scheduledDoses.filter((d) => d.status === 'skipped').length,
        missed: scheduledDoses.filter((d) => d.status === 'missed').length,
        pending: scheduledDoses.filter((d) => d.status === 'pending').length,
        streakDays: computeStreakDays(recentDoses, todayLocal),
      };

      return res.status(200).json({
        success: true,
        data: {
          date: todayLocal,
          timezone: patient.timezone,
          doses: scheduledDoses.map(serializeDose),
          prnDoses: prnDoses.map(serializeDose),
          prnSchedules: prnSchedules.map((s) => ({
            id: s.id,
            nameEn: s.brand?.nameEn || s.customName || 'ওষুধ',
            nameBn: s.brand?.nameBn || s.customName || 'ওষুধ',
            dosageQty: Number(s.dosageQty),
            dosageUnit: s.dosageUnit,
            pillColor: s.pillColor || s.brand?.pillColor || null,
            stockCount: s.stockCount !== null ? Number(s.stockCount) : null,
          })),
          summary,
          patientCard: {
            name: patient.name,
            bloodGroup: patient.bloodGroup,
            emergencyContactPhone: patient.emergencyContactPhone,
            chronicConditions: patient.chronicConditions,
            alarmSound: patient.alarmSound,
            allergyCount: patient._count.allergies,
          },
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

function computeStreakDays(
  rows: Array<{ localScheduledDate: Date; status: DoseStatus }>,
  todayLocal: string,
): number {
  const byDay = new Map<string, DoseStatus[]>();
  for (const r of rows) {
    const key = r.localScheduledDate.toISOString().slice(0, 10);
    const list = byDay.get(key) ?? [];
    list.push(r.status);
    byDay.set(key, list);
  }

  let streak = 0;
  for (let offset = 0; offset < 30; offset++) {
    const day = addDaysToDateString(todayLocal, -offset);
    const statuses = byDay.get(day);
    if (!statuses || statuses.length === 0) {
      if (offset === 0) continue; // Allow streak to count from yesterday if no doses logged today yet
      break;
    }
    const allTaken = statuses.every((s) => s === 'taken' || s === 'taken_late');
    if (allTaken) {
      streak++;
    } else if (offset === 0 && statuses.some((s) => s === 'pending')) {
      continue;
    } else {
      break;
    }
  }
  return streak;
}

// 36. PATCH /api/v1/doses/:id/status
dosesRouter.patch(
  '/doses/:id/status',
  requireAuth,
  requireRole('PATIENT', 'CAREGIVER'),
  async (req, res, next) => {
    try {
      const idCheck = z.string().uuid().safeParse(req.params.id);
      if (!idCheck.success) {
        return sendError(res, 400, 'VALIDATION_ERROR', 'সঠিক ডোজ ID দিন।', 'Invalid dose ID.');
      }

      const parsed = updateDoseStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendError(
          res,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message || 'ডোজ স্ট্যাটাস তথ্য সঠিক নয়।',
          'Invalid dose status payload.',
        );
      }

      const existing = await prisma.doseLog.findUnique({
        where: { id: idCheck.data },
        include: { schedule: true },
      });
      if (!existing) {
        return sendError(res, 404, 'DOSE_NOT_FOUND', 'ডোজ পাওয়া যায়নি।', 'Dose not found.');
      }

      const allowed = await canAccessPatientDoses(
        req.user!.id,
        req.user!.role,
        existing.patientId,
        'dose_write',
      );
      if (!allowed) {
        return sendError(res, 403, 'FORBIDDEN', 'এই ডোজ আপডেট করার অনুমতি নেই।', 'Forbidden.');
      }

      const now = new Date();
      const targetStatus = parsed.data.status;

      const result = await prisma.$transaction(async (tx) => {
        if (targetStatus === 'taken') {
          if (existing.status === 'taken') {
            const current = await tx.doseLog.findUniqueOrThrow({
              where: { id: existing.id },
              include: doseInclude,
            });
            return { dose: current, alreadyTaken: true };
          }
          if (existing.status !== 'pending') {
            throw new AppError(
              409,
              'INVALID_TRANSITION',
              'কেবল অপেক্ষমাণ (pending) ডোজ খাওয়া হিসেবে চিহ্নিত করা যায়।',
              'Only pending doses can be marked taken.',
            );
          }

          // 20-minute double-tap guard
          if (!parsed.data.confirm) {
            const recentSame = await tx.doseLog.findFirst({
              where: {
                scheduleId: existing.scheduleId,
                id: { not: existing.id },
                status: { in: ['taken', 'taken_late'] },
                takenAt: { gte: new Date(now.getTime() - TWENTY_MINUTES_MS) },
              },
              select: { id: true, takenAt: true },
            });
            if (recentSame) {
              throw new AppError(
                409,
                'DOUBLE_TAP_GUARD',
                'গত ২০ মিনিটের মধ্যে এই ওষুধটি ইতিমধ্যে নেওয়া হয়েছে। নিশ্চিত করতে confirm পাঠান।',
                'This medicine was already taken within the last 20 minutes. Pass confirm: true to proceed.',
              );
            }
          }

          const deduct =
            existing.schedule.stockCount !== null
              ? Math.min(Number(existing.schedule.stockCount), Number(existing.schedule.dosageQty))
              : 0;

          const updatedCount = await tx.doseLog.updateMany({
            where: { id: existing.id, status: 'pending' },
            data: {
              status: 'taken',
              previousStatus: 'pending',
              takenAt: now,
              takenByUserId: req.user!.id,
              stockDeducted: deduct,
              skipReason: null,
            },
          });
          if (updatedCount.count === 0) {
            throw new AppError(409, 'INVALID_TRANSITION', 'ডোজের অবস্থা ইতিমধ্যে পরিবর্তিত হয়েছে।', 'Dose already updated.');
          }

          if (deduct > 0) {
            await tx.schedule.update({
              where: { id: existing.scheduleId },
              data: { stockCount: { decrement: deduct } },
            });
          }
        } else if (targetStatus === 'taken_late') {
          if (existing.status === 'taken_late') {
            const current = await tx.doseLog.findUniqueOrThrow({
              where: { id: existing.id },
              include: doseInclude,
            });
            return { dose: current, alreadyTaken: true };
          }
          if (existing.status !== 'missed') {
            throw new AppError(
              409,
              'INVALID_TRANSITION',
              'কেবল মিসড ডোজ দেরিতে খাওয়া (taken_late) করা যায়।',
              'Only missed doses can be marked taken_late.',
            );
          }

          if (!parsed.data.confirm) {
            const recentSame = await tx.doseLog.findFirst({
              where: {
                scheduleId: existing.scheduleId,
                id: { not: existing.id },
                status: { in: ['taken', 'taken_late'] },
                takenAt: { gte: new Date(now.getTime() - TWENTY_MINUTES_MS) },
              },
              select: { id: true },
            });
            if (recentSame) {
              throw new AppError(
                409,
                'DOUBLE_TAP_GUARD',
                'গত ২০ মিনিটের মধ্যে এই ওষুধটি ইতিমধ্যে নেওয়া হয়েছে। নিশ্চিত করতে confirm পাঠান।',
                'This medicine was already taken within the last 20 minutes.',
              );
            }
          }

          const deduct =
            existing.schedule.stockCount !== null
              ? Math.min(Number(existing.schedule.stockCount), Number(existing.schedule.dosageQty))
              : 0;

          const updatedCount = await tx.doseLog.updateMany({
            where: { id: existing.id, status: 'missed' },
            data: {
              status: 'taken_late',
              previousStatus: 'missed',
              takenAt: now,
              takenByUserId: req.user!.id,
              stockDeducted: deduct,
            },
          });
          if (updatedCount.count === 0) {
            throw new AppError(409, 'INVALID_TRANSITION', 'ডোজের অবস্থা ইতিমধ্যে পরিবর্তিত হয়েছে।', 'Dose already updated.');
          }

          if (deduct > 0) {
            await tx.schedule.update({
              where: { id: existing.scheduleId },
              data: { stockCount: { decrement: deduct } },
            });
          }

          await resolveAlerts(tx, {
            doseLogId: existing.id,
            types: ['MISSED_L1', 'MISSED_L2', 'MISSED_INFO_PRIMARY'],
            resolvedNote: 'Dose taken late',
          });

          const primaryLinks = await tx.caregiverLink.findMany({
            where: {
              patientId: existing.patientId,
              status: 'approved',
              permission: 'PRIMARY',
            },
            select: { caregiverId: true },
          });
          for (const l of primaryLinks) {
            await createAlert(tx, {
              recipientId: l.caregiverId,
              patientId: existing.patientId,
              doseLogId: existing.id,
              scheduleId: existing.scheduleId,
              type: 'TAKEN_LATE',
              severity: 'INFO',
              dedupeKey: `TAKEN_LATE:${existing.id}:${l.caregiverId}`,
              titleBn: 'মিসড ডোজ দেরিতে নেওয়া হয়েছে',
              titleEn: 'Missed dose taken late',
              messageBn: 'আগে মিস হওয়া একটি ওষুধ এখন খাওয়া হয়েছে।',
              messageEn: 'A previously missed dose has now been taken.',
            });
          }
        } else if (targetStatus === 'skipped') {
          if (existing.status !== 'pending') {
            throw new AppError(
              409,
              'INVALID_TRANSITION',
              'কেবল অপেক্ষমাণ (pending) ডোজ এড়িয়ে যাওয়া যায়।',
              'Only pending doses can be skipped.',
            );
          }
          await tx.doseLog.updateMany({
            where: { id: existing.id, status: 'pending' },
            data: {
              status: 'skipped',
              previousStatus: 'pending',
              skipReason: parsed.data.skipReason ?? null,
              takenByUserId: req.user!.id,
            },
          });
        } else if (targetStatus === 'undo') {
          if (!['taken', 'taken_late', 'skipped'].includes(existing.status)) {
            throw new AppError(
              409,
              'INVALID_TRANSITION',
              'এই ডোজ ফিরিয়ে আনা যাবে না।',
              'Only taken, taken_late, or skipped doses can be undone.',
            );
          }
          const refTime = existing.takenAt ?? existing.updatedAt;
          if (now.getTime() - refTime.getTime() > TWENTY_FOUR_HOURS_MS) {
            throw new AppError(
              409,
              'UNDO_WINDOW_EXPIRED',
              '২৪ ঘণ্টা পেরিয়ে যাওয়ায় এই ডোজ আর ফিরিয়ে আনা যাবে না।',
              'Undo window (24h) has expired.',
            );
          }

          const isPrn = existing.schedule.scheduleType === 'prn';
          const refund = Number(existing.stockDeducted);
          const revertTo: DoseStatus = isPrn
            ? 'cancelled'
            : existing.previousStatus ?? 'pending';

          await tx.doseLog.update({
            where: { id: existing.id },
            data: {
              status: revertTo,
              previousStatus: isPrn ? 'taken' : null,
              takenAt: null,
              skipReason: null,
              stockDeducted: 0,
            },
          });

          if (refund > 0 && existing.schedule.stockCount !== null) {
            await tx.schedule.update({
              where: { id: existing.scheduleId },
              data: { stockCount: { increment: refund } },
            });
          }

          // Re-open missed alerts if reverting to missed
          if (revertTo === 'missed') {
            await tx.alert.updateMany({
              where: {
                doseLogId: existing.id,
                type: { in: ['MISSED_L1', 'MISSED_L2', 'MISSED_INFO_PRIMARY'] },
                resolvedNote: 'Dose taken late',
              },
              data: {
                resolvedAt: null,
                resolvedNote: null,
              },
            });
          }
        }

        const updated = await tx.doseLog.findUniqueOrThrow({
          where: { id: existing.id },
          include: doseInclude,
        });

        await publishEvent(tx, 'carehub_events', {
          event: 'dose_updated',
          patientId: existing.patientId,
          doseLogId: updated.id,
          status: updated.status,
        });

        return { dose: updated, alreadyTaken: false };
      });

      return res.status(200).json({
        success: true,
        data: {
          dose: serializeDose(result.dose),
          alreadyTaken: result.alreadyTaken,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// 37. POST /api/v1/doses/prn
dosesRouter.post(
  '/doses/prn',
  requireAuth,
  requireRole('PATIENT', 'CAREGIVER'),
  async (req, res, next) => {
    try {
      const parsed = prnDoseSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendError(
          res,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message || 'PRN ডোজ তথ্য সঠিক নয়।',
          'Invalid PRN dose payload.',
        );
      }

      const schedule = await prisma.schedule.findUnique({
        where: { id: parsed.data.scheduleId },
        include: { patient: { select: { timezone: true } } },
      });
      if (!schedule) {
        return sendError(res, 404, 'SCHEDULE_NOT_FOUND', 'শিডিউল পাওয়া যায়নি।', 'Schedule not found.');
      }

      const allowed = await canAccessPatientDoses(
        req.user!.id,
        req.user!.role,
        schedule.patientId,
        'dose_write',
      );
      if (!allowed) {
        return sendError(res, 403, 'FORBIDDEN', 'PRN ডোজ রেকর্ড করার অনুমতি নেই।', 'Forbidden.');
      }

      if (schedule.scheduleType !== 'prn') {
        return sendError(
          res,
          400,
          'NOT_PRN_SCHEDULE',
          'এটি প্রয়োজনভিত্তিক (PRN) ওষুধ নয়।',
          'Selected schedule is not a PRN schedule.',
        );
      }

      const now = new Date();
      const todayLocal = getLocalDateString(now, schedule.patient.timezone);
      const localDateObj = new Date(`${todayLocal}T00:00:00.000Z`);

      const dose = await prisma.$transaction(async (tx) => {
        if (!parsed.data.confirm) {
          const recent = await tx.doseLog.findFirst({
            where: {
              scheduleId: schedule.id,
              status: 'taken',
              takenAt: { gte: new Date(now.getTime() - TWENTY_MINUTES_MS) },
            },
            select: { id: true },
          });
          if (recent) {
            throw new AppError(
              409,
              'DOUBLE_TAP_GUARD',
              'গত ২০ মিনিটের মধ্যে এই ওষুধটি ইতিমধ্যে নেওয়া হয়েছে। নিশ্চিত করতে confirm পাঠান।',
              'This PRN medicine was already taken within the last 20 minutes.',
            );
          }
        }

        const deduct =
          schedule.stockCount !== null
            ? Math.min(Number(schedule.stockCount), Number(schedule.dosageQty))
            : 0;

        const created = await tx.doseLog.create({
          data: {
            scheduleId: schedule.id,
            scheduleVersion: schedule.scheduleVersion,
            patientId: schedule.patientId,
            localScheduledDate: localDateObj,
            slotKey: `prn:${now.toISOString()}`,
            scheduledAt: now,
            status: 'taken',
            previousStatus: 'pending',
            takenAt: now,
            takenByUserId: req.user!.id,
            stockDeducted: deduct,
            idempotencyKey: parsed.data.idempotencyKey ?? null,
          },
          include: doseInclude,
        });

        if (deduct > 0) {
          await tx.schedule.update({
            where: { id: schedule.id },
            data: { stockCount: { decrement: deduct } },
          });
        }

        await publishEvent(tx, 'carehub_events', {
          event: 'dose_updated',
          patientId: schedule.patientId,
          doseLogId: created.id,
          status: 'taken',
        });

        return created;
      });

      return res.status(201).json({
        success: true,
        data: { dose: serializeDose(dose) },
      });
    } catch (err) {
      next(err);
    }
  },
);

// 38. GET /api/v1/patients/:id/doses/history?range=7d|30d
dosesRouter.get(
  '/patients/:id/doses/history',
  requireAuth,
  requireRole('PATIENT', 'CAREGIVER'),
  async (req, res, next) => {
    try {
      const idCheck = z.string().uuid().safeParse(req.params.id);
      if (!idCheck.success) {
        return sendError(res, 400, 'VALIDATION_ERROR', 'সঠিক রোগীর ID দিন।', 'Invalid patient ID.');
      }

      const patientId = idCheck.data;
      const allowed = await canAccessPatientDoses(req.user!.id, req.user!.role, patientId, 'read');
      if (!allowed) {
        return sendError(res, 403, 'FORBIDDEN', 'হিস্ট্রি দেখার অনুমতি নেই।', 'Forbidden.');
      }

      const patient = await prisma.user.findUnique({
        where: { id: patientId },
        select: { timezone: true },
      });
      if (!patient) {
        return sendError(res, 404, 'PATIENT_NOT_FOUND', 'রোগী পাওয়া যায়নি।', 'Patient not found.');
      }

      const range = req.query.range === '30d' ? 30 : 7;
      const todayLocal = getLocalDateString(new Date(), patient.timezone);
      const startLocal = addDaysToDateString(todayLocal, -(range - 1));

      const doses = await prisma.doseLog.findMany({
        where: {
          patientId,
          localScheduledDate: {
            gte: new Date(`${startLocal}T00:00:00.000Z`),
            lte: new Date(`${todayLocal}T00:00:00.000Z`),
          },
          status: { not: 'cancelled' },
        },
        include: doseInclude,
        orderBy: { scheduledAt: 'desc' },
      });

      const now = new Date();
      const eligible = doses.filter(
        (d) => d.schedule.scheduleType !== 'prn' && d.scheduledAt.getTime() <= now.getTime(),
      );
      const takenCount = eligible.filter(
        (d) => d.status === 'taken' || d.status === 'taken_late',
      ).length;
      const adherencePct = eligible.length > 0 ? Math.round((takenCount / eligible.length) * 100) : 100;

      return res.status(200).json({
        success: true,
        data: {
          range: range === 30 ? '30d' : '7d',
          startDate: startLocal,
          endDate: todayLocal,
          adherencePct,
          totalScheduled: eligible.length,
          takenCount,
          doses: doses.map(serializeDose),
        },
      });
    } catch (err) {
      next(err);
    }
  },
);
