import { Router } from 'express';
import { z } from 'zod';
import {
  createAlert,
  MeasurementContext,
  prisma,
  publishEvent,
} from '@carehub/db';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { sendError } from '../../shared/errors.js';

export const vitalsRouter = Router();

const createVitalSchema = z
  .object({
    systolicBp: z.number().int().min(40).max(300).optional().nullable(),
    diastolicBp: z.number().int().min(20).max(200).optional().nullable(),
    bloodSugarMmol: z.number().min(0.5).max(50).optional().nullable(),
    measurementContext: z.nativeEnum(MeasurementContext).optional().nullable(),
    weightKg: z.number().min(1).max(350).optional().nullable(),
    pulseBpm: z.number().int().min(20).max(250).optional().nullable(),
    note: z.string().trim().max(300).optional().nullable(),
    measuredAt: z.string().datetime().optional(),
  })
  .superRefine((data, ctx) => {
    const hasAny =
      data.systolicBp != null ||
      data.diastolicBp != null ||
      data.bloodSugarMmol != null ||
      data.weightKg != null ||
      data.pulseBpm != null;
    if (!hasAny) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'অন্তত একটি স্বাস্থ্য পরিমাপ (BP, সুগার, ওজন বা পালস) দিন।',
      });
    }
  });

async function canAccessPatientVitals(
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
  return write ? link.permission === 'PRIMARY' || link.permission === 'ATTENDANT' : true;
}

export function evaluateVitalAbnormal(input: {
  systolicBp?: number | null;
  diastolicBp?: number | null;
  bloodSugarMmol?: number | null;
}): { isAbnormal: boolean; reasonsBn: string[]; reasonsEn: string[] } {
  const reasonsBn: string[] = [];
  const reasonsEn: string[] = [];

  if (input.systolicBp != null && input.systolicBp >= 160) {
    reasonsBn.push(`উচ্চ সিস্টোলিক BP (${input.systolicBp})`);
    reasonsEn.push(`High systolic BP (${input.systolicBp})`);
  }
  if (input.systolicBp != null && input.systolicBp <= 90) {
    reasonsBn.push(`নিম্ন সিস্টোলিক BP (${input.systolicBp})`);
    reasonsEn.push(`Low systolic BP (${input.systolicBp})`);
  }
  if (input.diastolicBp != null && input.diastolicBp >= 100) {
    reasonsBn.push(`উচ্চ ডায়াস্টোলিক BP (${input.diastolicBp})`);
    reasonsEn.push(`High diastolic BP (${input.diastolicBp})`);
  }
  if (input.bloodSugarMmol != null && input.bloodSugarMmol < 3.9) {
    reasonsBn.push(`নিম্ন ব্লাড সুগার (${input.bloodSugarMmol} mmol/L)`);
    reasonsEn.push(`Low blood sugar (${input.bloodSugarMmol} mmol/L)`);
  }
  if (input.bloodSugarMmol != null && input.bloodSugarMmol >= 14.0) {
    reasonsBn.push(`উচ্চ ব্লাড সুগার (${input.bloodSugarMmol} mmol/L)`);
    reasonsEn.push(`High blood sugar (${input.bloodSugarMmol} mmol/L)`);
  }

  return {
    isAbnormal: reasonsBn.length > 0,
    reasonsBn,
    reasonsEn,
  };
}

function serializeVital(v: {
  id: string;
  patientId: string;
  loggedBy: string;
  systolicBp: number | null;
  diastolicBp: number | null;
  bloodSugarMmol: { toString(): string } | number | null;
  measurementContext: MeasurementContext | null;
  weightKg: { toString(): string } | number | null;
  pulseBpm: number | null;
  isAbnormal: boolean;
  note: string | null;
  measuredAt: Date;
  createdAt: Date;
}) {
  return {
    id: v.id,
    patientId: v.patientId,
    loggedBy: v.loggedBy,
    systolicBp: v.systolicBp,
    diastolicBp: v.diastolicBp,
    bloodSugarMmol: v.bloodSugarMmol !== null ? Number(v.bloodSugarMmol) : null,
    measurementContext: v.measurementContext,
    weightKg: v.weightKg !== null ? Number(v.weightKg) : null,
    pulseBpm: v.pulseBpm,
    isAbnormal: v.isAbnormal,
    note: v.note,
    measuredAt: v.measuredAt.toISOString(),
    createdAt: v.createdAt.toISOString(),
  };
}

// 39. POST /api/v1/patients/:id/vitals
vitalsRouter.post(
  '/patients/:id/vitals',
  requireAuth,
  requireRole('PATIENT', 'CAREGIVER'),
  async (req, res, next) => {
    try {
      const idCheck = z.string().uuid().safeParse(req.params.id);
      if (!idCheck.success) {
        return sendError(res, 400, 'VALIDATION_ERROR', 'সঠিক রোগীর ID দিন।', 'Invalid patient ID.');
      }
      const patientId = idCheck.data;
      const allowed = await canAccessPatientVitals(
        req.user!.id,
        req.user!.role,
        patientId,
        true,
      );
      if (!allowed) {
        return sendError(res, 403, 'FORBIDDEN', 'স্বাস্থ্য পরিমাপ যোগ করার অনুমতি নেই।', 'Forbidden.');
      }

      const parsed = createVitalSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendError(
          res,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message || 'পরিমাপের তথ্য সঠিক নয়।',
          'Invalid vitals payload.',
        );
      }

      const check = evaluateVitalAbnormal(parsed.data);
      const measuredAt = parsed.data.measuredAt ? new Date(parsed.data.measuredAt) : new Date();

      const vital = await prisma.$transaction(async (tx) => {
        const created = await tx.vitalsLog.create({
          data: {
            patientId,
            loggedBy: req.user!.id,
            systolicBp: parsed.data.systolicBp ?? null,
            diastolicBp: parsed.data.diastolicBp ?? null,
            bloodSugarMmol: parsed.data.bloodSugarMmol ?? null,
            measurementContext: parsed.data.measurementContext ?? null,
            weightKg: parsed.data.weightKg ?? null,
            pulseBpm: parsed.data.pulseBpm ?? null,
            isAbnormal: check.isAbnormal,
            note: parsed.data.note ?? null,
            measuredAt,
          },
        });

        if (check.isAbnormal) {
          const caregivers = await tx.caregiverLink.findMany({
            where: { patientId, status: 'approved' },
            select: { caregiverId: true },
          });
          const recipients = Array.from(new Set([patientId, ...caregivers.map((c) => c.caregiverId)]));
          for (const recipientId of recipients) {
            await createAlert(tx, {
              recipientId,
              patientId,
              type: 'VITAL_ALERT',
              severity: 'RED',
              dedupeKey: `VITAL:${created.id}:${recipientId}`,
              titleBn: 'অস্বাভাবিক স্বাস্থ্য পরিমাপ',
              titleEn: 'Abnormal Vital Reading',
              messageBn: `${check.reasonsBn.join(', ')}। দ্রুত চিকিৎসকের পরামর্শ নিন।`,
              messageEn: `${check.reasonsEn.join(', ')}. Please consult a doctor promptly.`,
            });
          }
        }

        await publishEvent(tx, 'carehub_events', {
          event: 'vitals_updated',
          patientId,
          vitalId: created.id,
          isAbnormal: check.isAbnormal,
        });

        return created;
      });

      return res.status(201).json({
        success: true,
        data: { vital: serializeVital(vital) },
      });
    } catch (err) {
      next(err);
    }
  },
);

// 40. GET /api/v1/patients/:id/vitals?days=14|30
vitalsRouter.get(
  '/patients/:id/vitals',
  requireAuth,
  requireRole('PATIENT', 'CAREGIVER'),
  async (req, res, next) => {
    try {
      const idCheck = z.string().uuid().safeParse(req.params.id);
      if (!idCheck.success) {
        return sendError(res, 400, 'VALIDATION_ERROR', 'সঠিক রোগীর ID দিন।', 'Invalid patient ID.');
      }
      const patientId = idCheck.data;
      const allowed = await canAccessPatientVitals(
        req.user!.id,
        req.user!.role,
        patientId,
        false,
      );
      if (!allowed) {
        return sendError(res, 403, 'FORBIDDEN', 'স্বাস্থ্য পরিমাপ দেখার অনুমতি নেই।', 'Forbidden.');
      }

      const days = req.query.days === '30' ? 30 : 14;
      const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

      const vitals = await prisma.vitalsLog.findMany({
        where: {
          patientId,
          measuredAt: { gte: since },
        },
        orderBy: { measuredAt: 'desc' },
      });

      return res.status(200).json({
        success: true,
        data: {
          days,
          abnormalCount: vitals.filter((v) => v.isAbnormal).length,
          vitals: vitals.map(serializeVital),
        },
      });
    } catch (err) {
      next(err);
    }
  },
);
