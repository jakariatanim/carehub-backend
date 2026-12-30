import { Router } from 'express';
import { z } from 'zod';
import {
  enqueueInteractionCheck,
  prisma,
  resolveAlerts,
  ScheduleStatus,
  ScheduleType,
} from '@carehub/db';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { AppError, sendError } from '../../shared/errors.js';
import {
  generateDosesForSchedule,
  getLocalDateString,
  normalizeTimeSlots,
} from './dose-generator.js';

export const schedulesRouter = Router();

const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'তারিখ YYYY-MM-DD ফরম্যাটে দিন।');

const timeSlotInputSchema = z.union([
  z.string().regex(/^\d{2}:\d{2}$/, 'সময় HH:mm ফরম্যাটে দিন।'),
  z.object({
    key: z.string().trim().min(1).max(32).optional(),
    time: z.string().regex(/^\d{2}:\d{2}$/, 'সময় HH:mm ফরম্যাটে দিন।'),
    label: z.string().trim().max(40).optional(),
  }),
]);

const createScheduleSchema = z
  .object({
    patientId: z.string().uuid('সঠিক রোগী নির্বাচন করুন।').optional(),
    prescriptionId: z.string().uuid('সঠিক প্রেসক্রিপশন নির্বাচন করুন।').optional().nullable(),
    brandId: z.string().uuid('সঠিক ওষুধ নির্বাচন করুন।').optional().nullable(),
    customName: z.string().trim().min(2).max(150).optional().nullable(),
    dosageQty: z.number().positive('ডোজের পরিমাণ ০-এর বেশি হতে হবে।').max(1000),
    dosageUnit: z.string().trim().min(1, 'ডোজের একক দিন।').max(30),
    scheduleType: z.nativeEnum(ScheduleType),
    timeSlots: z.array(timeSlotInputSchema).max(12).default([]),
    daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).default([]),
    intervalDays: z.number().int().min(1).max(365).optional().nullable(),
    pillColor: z.string().trim().max(40).optional().nullable(),
    startDate: dateStringSchema,
    endDate: dateStringSchema.optional().nullable(),
    stockCount: z.number().min(0, 'স্টক ০ বা তার বেশি হতে হবে।').max(100000).optional().nullable(),
    refillThresholdDays: z.number().int().min(1).max(90).optional().nullable(),
    graceMinutes: z.number().int().min(1).max(180).default(30),
  })
  .superRefine((data, ctx) => {
    if (!data.brandId && !data.customName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'তালিকা থেকে ওষুধ নির্বাচন করুন অথবা কাস্টম ওষুধের নাম দিন।',
        path: ['brandId'],
      });
    }
    if (data.daysOfWeek.length > 0 && data.intervalDays != null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'সপ্তাহের দিন এবং intervalDays একসাথে দেওয়া যাবে না।',
        path: ['intervalDays'],
      });
    }
    if (data.endDate && data.endDate < data.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'শেষ তারিখ শুরুর তারিখের আগে হতে পারবে না।',
        path: ['endDate'],
      });
    }
    if (data.scheduleType !== 'prn' && data.timeSlots.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'অন্তত একটি ওষুধ খাওয়ার সময় দিন।',
        path: ['timeSlots'],
      });
    }
  });

const updateScheduleSchema = z
  .object({
    version: z.number().int().min(1, 'অপ্টিমিস্টিক লকিংয়ের জন্য version প্রয়োজন।'),
    dosageQty: z.number().positive().max(1000).optional(),
    dosageUnit: z.string().trim().min(1).max(30).optional(),
    scheduleType: z.nativeEnum(ScheduleType).optional(),
    timeSlots: z.array(timeSlotInputSchema).max(12).optional(),
    daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).optional(),
    intervalDays: z.number().int().min(1).max(365).optional().nullable(),
    pillColor: z.string().trim().max(40).optional().nullable(),
    endDate: dateStringSchema.optional().nullable(),
    stockCount: z.number().min(0).max(100000).optional().nullable(),
    refillThresholdDays: z.number().int().min(1).max(90).optional().nullable(),
    graceMinutes: z.number().int().min(1).max(180).optional(),
    status: z.nativeEnum(ScheduleStatus).optional(),
  });

const switchBrandSchema = z.object({
  new_brand_id: z.string().uuid('নতুন ওষুধ নির্বাচন করুন।'),
  stock_count: z.number({ required_error: 'নতুন ওষুধের স্টক সংখ্যা দিন।' }).min(0, 'স্টক ০ বা তার বেশি হতে হবে।').max(100000),
  confirmed: z.literal(true, {
    errorMap: () => ({ message: 'ব্র্যান্ড পরিবর্তনের আগে নিশ্চিতকরণ (confirmed: true) আবশ্যক।' }),
  }),
  dosage_qty: z.number().positive().max(1000).optional(),
  refill_threshold_days: z.number().int().min(1).max(90).optional().nullable(),
});

const restockSchema = z
  .object({
    stockCount: z.number().min(0).max(100000).optional(),
    addCount: z.number().positive().max(100000).optional(),
    stock_count: z.number().min(0).max(100000).optional(),
    add_count: z.number().positive().max(100000).optional(),
    refillThresholdDays: z.number().int().min(1).max(90).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    const hasSet = data.stockCount !== undefined || data.stock_count !== undefined;
    const hasAdd = data.addCount !== undefined || data.add_count !== undefined;
    if (!hasSet && !hasAdd) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'নতুন স্টক সংখ্যা (stockCount অথবা addCount) দিন।',
      });
    }
  });

async function canAccessPatient(
  userId: string,
  role: string,
  patientId: string,
  write: boolean,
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
  return write ? link.permission === 'PRIMARY' : true;
}

function parseDateOnly(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

function serializeSchedule(s: {
  id: string;
  prescriptionId: string | null;
  patientId: string;
  brandId: string | null;
  customName: string | null;
  dosageQty: { toString(): string } | number;
  dosageUnit: string;
  scheduleType: ScheduleType;
  timeSlots: unknown;
  daysOfWeek: number[];
  intervalDays: number | null;
  pillColor: string | null;
  startDate: Date;
  endDate: Date | null;
  scheduleEffectiveAt: Date;
  scheduleVersion: number;
  version: number;
  stockCount: { toString(): string } | number | null;
  refillThresholdDays: number | null;
  refillCycle: number;
  refillAlertedAt: Date | null;
  graceMinutes: number;
  status: ScheduleStatus;
  stoppedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  brand?: {
    id: string;
    nameEn: string;
    nameBn: string;
    company: string;
    dosageForm: string;
    releaseType: string;
    unitPrice: { toString(): string } | number;
    priceUnit: string;
    compositionHash: string;
    lastVerifiedAt: Date | null;
    ingredients?: Array<{
      strengthValue: { toString(): string } | number;
      strengthUnit: string;
      generic: {
        id: string;
        nameEn: string;
        nameBn: string;
        isNti: boolean;
      };
    }>;
  } | null;
  prescription?: {
    id: string;
    doctorName: string;
    prescribedDate: Date;
  } | null;
}) {
  return {
    id: s.id,
    prescriptionId: s.prescriptionId,
    patientId: s.patientId,
    brandId: s.brandId,
    customName: s.customName,
    dosageQty: Number(s.dosageQty),
    dosageUnit: s.dosageUnit,
    scheduleType: s.scheduleType,
    timeSlots: normalizeTimeSlots(s.timeSlots),
    daysOfWeek: s.daysOfWeek,
    intervalDays: s.intervalDays,
    pillColor: s.pillColor,
    startDate: s.startDate.toISOString().slice(0, 10),
    endDate: s.endDate ? s.endDate.toISOString().slice(0, 10) : null,
    scheduleEffectiveAt: s.scheduleEffectiveAt.toISOString(),
    scheduleVersion: s.scheduleVersion,
    version: s.version,
    stockCount: s.stockCount !== null ? Number(s.stockCount) : null,
    refillThresholdDays: s.refillThresholdDays,
    refillCycle: s.refillCycle,
    refillAlertedAt: s.refillAlertedAt ? s.refillAlertedAt.toISOString() : null,
    graceMinutes: s.graceMinutes,
    status: s.status,
    stoppedAt: s.stoppedAt ? s.stoppedAt.toISOString() : null,
    brand: s.brand
      ? {
          id: s.brand.id,
          nameEn: s.brand.nameEn,
          nameBn: s.brand.nameBn,
          company: s.brand.company,
          dosageForm: s.brand.dosageForm,
          releaseType: s.brand.releaseType,
          unitPrice: Number(s.brand.unitPrice),
          priceUnit: s.brand.priceUnit,
          compositionHash: s.brand.compositionHash,
          lastVerifiedAt: s.brand.lastVerifiedAt ? s.brand.lastVerifiedAt.toISOString() : null,
          ingredients: s.brand.ingredients?.map((i) => ({
            genericId: i.generic.id,
            nameEn: i.generic.nameEn,
            nameBn: i.generic.nameBn,
            isNti: i.generic.isNti,
            strengthValue: Number(i.strengthValue),
            strengthUnit: i.strengthUnit,
          })),
        }
      : null,
    prescription: s.prescription
      ? {
          id: s.prescription.id,
          doctorName: s.prescription.doctorName,
          prescribedDate: s.prescription.prescribedDate.toISOString().slice(0, 10),
        }
      : null,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  };
}

const scheduleInclude = {
  brand: {
    select: {
      id: true,
      nameEn: true,
      nameBn: true,
      company: true,
      dosageForm: true,
      releaseType: true,
      unitPrice: true,
      priceUnit: true,
      compositionHash: true,
      lastVerifiedAt: true,
      ingredients: {
        select: {
          strengthValue: true,
          strengthUnit: true,
          generic: {
            select: { id: true, nameEn: true, nameBn: true, isNti: true },
          },
        },
      },
    },
  },
  prescription: {
    select: { id: true, doctorName: true, prescribedDate: true },
  },
};

// 30. GET /api/v1/patients/:id/schedules
schedulesRouter.get(
  '/patients/:id/schedules',
  requireAuth,
  requireRole('PATIENT', 'CAREGIVER'),
  async (req, res, next) => {
    try {
      const idCheck = z.string().uuid().safeParse(req.params.id);
      if (!idCheck.success) {
        return sendError(res, 400, 'VALIDATION_ERROR', 'সঠিক রোগীর ID দিন।', 'Invalid patient ID.');
      }

      const allowed = await canAccessPatient(
        req.user!.id,
        req.user!.role,
        idCheck.data,
        false,
      );
      if (!allowed) {
        return sendError(res, 403, 'FORBIDDEN', 'এই রোগীর শিডিউল দেখার অনুমতি নেই।', 'Forbidden.');
      }

      const statusParam = typeof req.query.status === 'string' ? req.query.status : undefined;
      const statusCheck = statusParam ? z.nativeEnum(ScheduleStatus).safeParse(statusParam) : null;
      if (statusCheck && !statusCheck.success) {
        return sendError(res, 400, 'VALIDATION_ERROR', 'সঠিক status দিন।', 'Invalid status filter.');
      }

      const schedules = await prisma.schedule.findMany({
        where: {
          patientId: idCheck.data,
          ...(statusCheck?.data ? { status: statusCheck.data } : {}),
        },
        include: scheduleInclude,
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      });

      return res.status(200).json({
        success: true,
        data: { schedules: schedules.map(serializeSchedule) },
      });
    } catch (err) {
      next(err);
    }
  },
);

// 31. POST /api/v1/schedules
schedulesRouter.post(
  '/schedules',
  requireAuth,
  requireRole('PATIENT', 'CAREGIVER'),
  async (req, res, next) => {
    try {
      const parsed = createScheduleSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendError(
          res,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message || 'শিডিউলের তথ্য সঠিক নয়।',
          'Invalid schedule payload.',
        );
      }

      const targetPatientId =
        req.user!.role === 'PATIENT' ? req.user!.id : parsed.data.patientId;
      if (!targetPatientId) {
        return sendError(res, 400, 'PATIENT_REQUIRED', 'রোগী নির্বাচন করুন।', 'patientId is required.');
      }
      if (
        req.user!.role === 'PATIENT' &&
        parsed.data.patientId &&
        parsed.data.patientId !== req.user!.id
      ) {
        return sendError(res, 403, 'FORBIDDEN', 'অন্য রোগীর শিডিউল তৈরি করা যাবে না।', 'Forbidden.');
      }

      const allowed = await canAccessPatient(
        req.user!.id,
        req.user!.role,
        targetPatientId,
        true,
      );
      if (!allowed) {
        return sendError(res, 403, 'FORBIDDEN', 'এই রোগীর শিডিউল তৈরি করার অনুমতি নেই।', 'Forbidden.');
      }

      const normalizedSlots = normalizeTimeSlots(parsed.data.timeSlots);

      const result = await prisma.$transaction(async (tx) => {
        const patient = await tx.user.findUnique({
          where: { id: targetPatientId },
          select: { id: true, timezone: true },
        });
        if (!patient) {
          throw new AppError(404, 'PATIENT_NOT_FOUND', 'রোগী পাওয়া যায়নি।', 'Patient not found.');
        }

        if (parsed.data.brandId) {
          const brand = await tx.brand.findUnique({
            where: { id: parsed.data.brandId },
            select: { id: true, isActive: true },
          });
          if (!brand || !brand.isActive) {
            throw new AppError(404, 'BRAND_NOT_FOUND', 'নির্বাচিত ওষুধ পাওয়া যায়নি।', 'Selected brand not found.');
          }
        }

        if (parsed.data.prescriptionId) {
          const rx = await tx.prescription.findUnique({
            where: { id: parsed.data.prescriptionId },
            select: { id: true, patientId: true },
          });
          if (!rx || rx.patientId !== targetPatientId) {
            throw new AppError(
              404,
              'PRESCRIPTION_NOT_FOUND',
              'নির্বাচিত প্রেসক্রিপশন পাওয়া যায়নি।',
              'Prescription not found for this patient.',
            );
          }
        }

        const schedule = await tx.schedule.create({
          data: {
            patientId: targetPatientId,
            prescriptionId: parsed.data.prescriptionId ?? null,
            brandId: parsed.data.brandId ?? null,
            customName: parsed.data.brandId ? null : parsed.data.customName ?? null,
            dosageQty: parsed.data.dosageQty,
            dosageUnit: parsed.data.dosageUnit,
            scheduleType: parsed.data.scheduleType,
            timeSlots: normalizedSlots as unknown as object[],
            daysOfWeek: parsed.data.daysOfWeek,
            intervalDays: parsed.data.intervalDays ?? null,
            pillColor: parsed.data.pillColor ?? null,
            startDate: parseDateOnly(parsed.data.startDate),
            endDate: parsed.data.endDate ? parseDateOnly(parsed.data.endDate) : null,
            stockCount: parsed.data.stockCount ?? null,
            refillThresholdDays: parsed.data.refillThresholdDays ?? null,
            graceMinutes: parsed.data.graceMinutes,
            status: 'active',
            version: 1,
            scheduleVersion: 1,
          },
          include: scheduleInclude,
        });

        const doses = await generateDosesForSchedule(tx, schedule, patient.timezone, {
          daysAhead: 2,
        });

        const interactionJob = await enqueueInteractionCheck(tx, {
          patientId: targetPatientId,
          scheduleId: schedule.id,
          prescriptionId: schedule.prescriptionId,
          trigger: 'create',
        });

        return { schedule, doses, interactionJobId: interactionJob.id };
      });

      return res.status(201).json({
        success: true,
        data: {
          schedule: serializeSchedule(result.schedule),
          doses: result.doses,
          interactionJobId: result.interactionJobId,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// 32. PATCH /api/v1/schedules/:id (optimistic locking with version)
schedulesRouter.patch(
  '/schedules/:id',
  requireAuth,
  requireRole('PATIENT', 'CAREGIVER'),
  async (req, res, next) => {
    try {
      const idCheck = z.string().uuid().safeParse(req.params.id);
      if (!idCheck.success) {
        return sendError(res, 400, 'VALIDATION_ERROR', 'সঠিক শিডিউল ID দিন।', 'Invalid schedule ID.');
      }

      const existing = await prisma.schedule.findUnique({ where: { id: idCheck.data } });
      if (!existing) {
        return sendError(res, 404, 'SCHEDULE_NOT_FOUND', 'শিডিউল পাওয়া যায়নি।', 'Schedule not found.');
      }

      const allowed = await canAccessPatient(
        req.user!.id,
        req.user!.role,
        existing.patientId,
        true,
      );
      if (!allowed) {
        return sendError(res, 403, 'FORBIDDEN', 'এই শিডিউল আপডেট করার অনুমতি নেই।', 'Forbidden.');
      }

      const parsed = updateScheduleSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendError(
          res,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message || 'আপডেট তথ্য সঠিক নয়।',
          'Invalid schedule update payload.',
        );
      }

      const nextDaysOfWeek = parsed.data.daysOfWeek ?? existing.daysOfWeek;
      const nextIntervalDays =
        parsed.data.intervalDays !== undefined ? parsed.data.intervalDays : existing.intervalDays;
      if (nextDaysOfWeek.length > 0 && nextIntervalDays != null) {
        return sendError(
          res,
          400,
          'VALIDATION_ERROR',
          'সপ্তাহের দিন এবং intervalDays একসাথে দেওয়া যাবে না।',
          'daysOfWeek and intervalDays cannot both be set.',
        );
      }

      const now = new Date();
      const result = await prisma.$transaction(async (tx) => {
        const patient = await tx.user.findUnique({
          where: { id: existing.patientId },
          select: { timezone: true },
        });
        const tz = patient?.timezone || 'Asia/Dhaka';

        const isStopping = parsed.data.status === 'stopped' && existing.status !== 'stopped';
        const isReactivating =
          parsed.data.status === 'active' && existing.status !== 'active';

        const nextSlots =
          parsed.data.timeSlots !== undefined
            ? normalizeTimeSlots(parsed.data.timeSlots)
            : normalizeTimeSlots(existing.timeSlots);

        const nextStatus = parsed.data.status ?? existing.status;

        // Atomic optimistic lock check
        const lockResult = await tx.schedule.updateMany({
          where: { id: existing.id, version: parsed.data.version },
          data: {
            version: { increment: 1 },
            scheduleVersion: isStopping ? existing.scheduleVersion : { increment: 1 },
            ...(parsed.data.dosageQty !== undefined ? { dosageQty: parsed.data.dosageQty } : {}),
            ...(parsed.data.dosageUnit !== undefined ? { dosageUnit: parsed.data.dosageUnit } : {}),
            ...(parsed.data.scheduleType !== undefined ? { scheduleType: parsed.data.scheduleType } : {}),
            ...(parsed.data.timeSlots !== undefined
              ? { timeSlots: nextSlots as unknown as object[] }
              : {}),
            ...(parsed.data.daysOfWeek !== undefined ? { daysOfWeek: parsed.data.daysOfWeek } : {}),
            ...(parsed.data.intervalDays !== undefined ? { intervalDays: parsed.data.intervalDays } : {}),
            ...(parsed.data.pillColor !== undefined ? { pillColor: parsed.data.pillColor } : {}),
            ...(parsed.data.endDate !== undefined
              ? { endDate: parsed.data.endDate ? parseDateOnly(parsed.data.endDate) : null }
              : {}),
            ...(parsed.data.stockCount !== undefined ? { stockCount: parsed.data.stockCount } : {}),
            ...(parsed.data.refillThresholdDays !== undefined
              ? { refillThresholdDays: parsed.data.refillThresholdDays }
              : {}),
            ...(parsed.data.graceMinutes !== undefined ? { graceMinutes: parsed.data.graceMinutes } : {}),
            status: nextStatus,
            ...(isStopping ? { stoppedAt: now } : {}),
            ...(isReactivating ? { stoppedAt: null } : {}),
          },
        });

        if (lockResult.count === 0) {
          throw new AppError(
            409,
            'VERSION_CONFLICT',
            'অন্য কেউ এই শিডিউল ইতিমধ্যে পরিবর্তন করেছেন। পেজ রিলোড করে আবার চেষ্টা করুন।',
            'Schedule was modified by someone else (version conflict). Please reload and retry.',
          );
        }

        const updated = await tx.schedule.findUniqueOrThrow({
          where: { id: existing.id },
          include: scheduleInclude,
        });

        let doses = { created: 0, revived: 0 };
        let trigger: 'stop' | 'reactivate' | 'edit' = 'edit';

        if (isStopping) {
          trigger = 'stop';
          await tx.doseLog.updateMany({
            where: {
              scheduleId: existing.id,
              status: 'pending',
              scheduledAt: { gt: now },
            },
            data: { status: 'cancelled' },
          });
          await resolveAlerts(tx, {
            scheduleId: existing.id,
            resolvedNote: 'Schedule stopped',
          });
        } else {
          if (isReactivating) trigger = 'reactivate';
          if (updated.status === 'active') {
            // Cancel obsolete future pending slots, then regenerate/revive matching ones
            await tx.doseLog.updateMany({
              where: {
                scheduleId: existing.id,
                status: 'pending',
                scheduledAt: { gt: now },
              },
              data: { status: 'cancelled' },
            });
            doses = await generateDosesForSchedule(tx, updated, tz, {
              daysAhead: 2,
              now,
            });
          }
        }

        const interactionJob = await enqueueInteractionCheck(tx, {
          patientId: existing.patientId,
          scheduleId: updated.id,
          prescriptionId: updated.prescriptionId,
          trigger,
        });

        return { schedule: updated, doses, interactionJobId: interactionJob.id };
      });

      return res.status(200).json({
        success: true,
        data: {
          schedule: serializeSchedule(result.schedule),
          doses: result.doses,
          interactionJobId: result.interactionJobId,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// 33. POST /api/v1/schedules/:id/switch-brand (safe atomic switch, zero double-dose)
schedulesRouter.post(
  '/schedules/:id/switch-brand',
  requireAuth,
  requireRole('PATIENT', 'CAREGIVER'),
  async (req, res, next) => {
    try {
      const idCheck = z.string().uuid().safeParse(req.params.id);
      if (!idCheck.success) {
        return sendError(res, 400, 'VALIDATION_ERROR', 'সঠিক শিডিউল ID দিন।', 'Invalid schedule ID.');
      }

      const oldSchedule = await prisma.schedule.findUnique({ where: { id: idCheck.data } });
      if (!oldSchedule) {
        return sendError(res, 404, 'SCHEDULE_NOT_FOUND', 'শিডিউল পাওয়া যায়নি।', 'Schedule not found.');
      }

      const allowed = await canAccessPatient(
        req.user!.id,
        req.user!.role,
        oldSchedule.patientId,
        true,
      );
      if (!allowed) {
        return sendError(res, 403, 'FORBIDDEN', 'ব্র্যান্ড পরিবর্তন করার অনুমতি নেই।', 'Forbidden.');
      }

      if (oldSchedule.status !== 'active') {
        return sendError(
          res,
          400,
          'SCHEDULE_NOT_ACTIVE',
          'কেবল সক্রিয় শিডিউলের ব্র্যান্ড পরিবর্তন করা যায়।',
          'Only active schedules can switch brand.',
        );
      }

      const parsed = switchBrandSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendError(
          res,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message || 'নতুন ব্র্যান্ড, স্টক এবং নিশ্চিতকরণ আবশ্যক।',
          'new_brand_id, stock_count, and confirmed: true are required.',
        );
      }

      const now = new Date();
      const result = await prisma.$transaction(async (tx) => {
        const patient = await tx.user.findUnique({
          where: { id: oldSchedule.patientId },
          select: { timezone: true },
        });
        const tz = patient?.timezone || 'Asia/Dhaka';

        const newBrand = await tx.brand.findUnique({
          where: { id: parsed.data.new_brand_id },
          select: { id: true, isActive: true },
        });
        if (!newBrand || !newBrand.isActive) {
          throw new AppError(404, 'BRAND_NOT_FOUND', 'নতুন ওষুধ পাওয়া যায়নি।', 'Target brand not found.');
        }

        // 1. Stop old schedule
        const stoppedOld = await tx.schedule.update({
          where: { id: oldSchedule.id },
          data: {
            status: 'stopped',
            stoppedAt: now,
            version: { increment: 1 },
          },
          include: scheduleInclude,
        });

        // 2. Resolve open alerts referencing old schedule (primary or secondary)
        await resolveAlerts(tx, {
          scheduleId: oldSchedule.id,
          resolvedNote: 'Brand switched',
        });

        // 3. Cancel future pending doses on old schedule (scheduled_at > now)
        const cancelled = await tx.doseLog.updateMany({
          where: {
            scheduleId: oldSchedule.id,
            status: 'pending',
            scheduledAt: { gt: now },
          },
          data: { status: 'cancelled' },
        });

        // 4. Create new schedule
        const todayLocal = getLocalDateString(now, tz);
        const newSchedule = await tx.schedule.create({
          data: {
            prescriptionId: oldSchedule.prescriptionId,
            patientId: oldSchedule.patientId,
            brandId: parsed.data.new_brand_id,
            customName: null,
            dosageQty: parsed.data.dosage_qty ?? oldSchedule.dosageQty,
            dosageUnit: oldSchedule.dosageUnit,
            scheduleType: oldSchedule.scheduleType,
            timeSlots: oldSchedule.timeSlots as object[],
            daysOfWeek: oldSchedule.daysOfWeek,
            intervalDays: oldSchedule.intervalDays,
            pillColor: oldSchedule.pillColor,
            startDate: parseDateOnly(todayLocal),
            endDate: oldSchedule.endDate,
            scheduleEffectiveAt: now,
            scheduleVersion: 1,
            version: 1,
            stockCount: parsed.data.stock_count,
            refillThresholdDays:
              parsed.data.refill_threshold_days !== undefined
                ? parsed.data.refill_threshold_days
                : oldSchedule.refillThresholdDays,
            graceMinutes: oldSchedule.graceMinutes,
            status: 'active',
          },
          include: scheduleInclude,
        });

        // 5. Generate doses ONLY strictly > now
        const doses = await generateDosesForSchedule(tx, newSchedule, tz, {
          daysAhead: 2,
          now,
          minScheduledAt: now,
        });

        // 6. Enqueue interaction check
        const interactionJob = await enqueueInteractionCheck(tx, {
          patientId: oldSchedule.patientId,
          scheduleId: newSchedule.id,
          prescriptionId: newSchedule.prescriptionId,
          trigger: 'switch',
        });

        return {
          oldSchedule: stoppedOld,
          newSchedule,
          cancelledFutureDoses: cancelled.count,
          doses,
          interactionJobId: interactionJob.id,
        };
      });

      return res.status(201).json({
        success: true,
        data: {
          oldSchedule: serializeSchedule(result.oldSchedule),
          newSchedule: serializeSchedule(result.newSchedule),
          cancelledFutureDoses: result.cancelledFutureDoses,
          doses: result.doses,
          interactionJobId: result.interactionJobId,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// 34. PATCH /api/v1/schedules/:id/restock
schedulesRouter.patch(
  '/schedules/:id/restock',
  requireAuth,
  requireRole('PATIENT', 'CAREGIVER'),
  async (req, res, next) => {
    try {
      const idCheck = z.string().uuid().safeParse(req.params.id);
      if (!idCheck.success) {
        return sendError(res, 400, 'VALIDATION_ERROR', 'সঠিক শিডিউল ID দিন।', 'Invalid schedule ID.');
      }

      const existing = await prisma.schedule.findUnique({ where: { id: idCheck.data } });
      if (!existing) {
        return sendError(res, 404, 'SCHEDULE_NOT_FOUND', 'শিডিউল পাওয়া যায়নি।', 'Schedule not found.');
      }

      const allowed = await canAccessPatient(
        req.user!.id,
        req.user!.role,
        existing.patientId,
        true,
      );
      if (!allowed) {
        return sendError(res, 403, 'FORBIDDEN', 'রিস্টক করার অনুমতি নেই।', 'Forbidden.');
      }

      const parsed = restockSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendError(
          res,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message || 'স্টক সংখ্যা দিন।',
          'Invalid restock payload.',
        );
      }

      const setCount = parsed.data.stockCount ?? parsed.data.stock_count;
      const addCount = parsed.data.addCount ?? parsed.data.add_count;
      const currentStock = existing.stockCount !== null ? Number(existing.stockCount) : 0;
      const nextStock = setCount !== undefined ? setCount : currentStock + (addCount ?? 0);

      const updated = await prisma.$transaction(async (tx) => {
        const s = await tx.schedule.update({
          where: { id: existing.id },
          data: {
            stockCount: nextStock,
            refillCycle: { increment: 1 },
            refillAlertedAt: null,
            version: { increment: 1 },
            ...(parsed.data.refillThresholdDays !== undefined
              ? { refillThresholdDays: parsed.data.refillThresholdDays }
              : {}),
          },
          include: scheduleInclude,
        });

        await resolveAlerts(tx, {
          scheduleId: existing.id,
          types: ['REFILL'],
          resolvedNote: 'Medicine restocked',
        });

        return s;
      });

      return res.status(200).json({
        success: true,
        data: { schedule: serializeSchedule(updated) },
      });
    } catch (err) {
      next(err);
    }
  },
);
