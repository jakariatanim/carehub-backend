import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@carehub/db';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { sendError } from '../../shared/errors.js';
import {
  addDaysToDateString,
  getLocalDateString,
  normalizeTimeSlots,
} from '../schedules/dose-generator.js';

export const summaryCardRouter = Router();

async function canReadPatientSummary(
  userId: string,
  role: string,
  patientId: string,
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
    select: { status: true },
  });
  return !!link && link.status === 'approved';
}

// 46. GET /api/v1/patients/:id/summary-card?days=30
summaryCardRouter.get(
  '/patients/:id/summary-card',
  requireAuth,
  requireRole('PATIENT', 'CAREGIVER'),
  async (req, res, next) => {
    try {
      const idCheck = z.string().uuid().safeParse(req.params.id);
      if (!idCheck.success) {
        return sendError(res, 400, 'VALIDATION_ERROR', 'সঠিক রোগীর ID দিন।', 'Invalid patient ID.');
      }

      const patientId = idCheck.data;
      if (!(await canReadPatientSummary(req.user!.id, req.user!.role, patientId))) {
        return sendError(res, 403, 'FORBIDDEN', 'ভিজিট কার্ড দেখার অনুমতি নেই।', 'Forbidden.');
      }

      const daysRaw = Number(req.query.days);
      const days = daysRaw === 7 || daysRaw === 14 || daysRaw === 30 ? daysRaw : 30;

      const patient = await prisma.user.findUnique({
        where: { id: patientId },
        select: {
          id: true,
          name: true,
          phone: true,
          birthYear: true,
          bloodGroup: true,
          chronicConditions: true,
          emergencyContactPhone: true,
          timezone: true,
          allergies: {
            include: {
              generic: { select: { nameEn: true, nameBn: true } },
            },
          },
        },
      });
      if (!patient) {
        return sendError(res, 404, 'PATIENT_NOT_FOUND', 'রোগী পাওয়া যায়নি।', 'Patient not found.');
      }

      const now = new Date();
      const todayLocal = getLocalDateString(now, patient.timezone);
      const startLocal = addDaysToDateString(todayLocal, -(days - 1));
      const vitalsSince = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

      const [activeSchedules, doses, vitals] = await Promise.all([
        prisma.schedule.findMany({
          where: {
            patientId,
            status: 'active',
            OR: [
              { endDate: null },
              { endDate: { gte: new Date(`${todayLocal}T00:00:00.000Z`) } },
            ],
          },
          include: {
            brand: {
              select: { nameEn: true, nameBn: true, company: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.doseLog.findMany({
          where: {
            patientId,
            localScheduledDate: {
              gte: new Date(`${startLocal}T00:00:00.000Z`),
              lte: new Date(`${todayLocal}T00:00:00.000Z`),
            },
            status: { not: 'cancelled' },
            scheduledAt: { lte: now },
            schedule: { scheduleType: { not: 'prn' } },
          },
          select: { status: true, skipReason: true },
        }),
        prisma.vitalsLog.findMany({
          where: {
            patientId,
            measuredAt: { gte: vitalsSince },
          },
          orderBy: { measuredAt: 'desc' },
        }),
      ]);

      const totalScheduled = doses.length;
      const takenCount = doses.filter(
        (d) => d.status === 'taken' || d.status === 'taken_late',
      ).length;
      const missedCount = doses.filter((d) => d.status === 'missed').length;
      const skippedCount = doses.filter((d) => d.status === 'skipped').length;
      const adherencePct =
        totalScheduled > 0 ? Math.round((takenCount / totalScheduled) * 100) : 100;

      const skipReasonMap = new Map<string, number>();
      for (const d of doses) {
        if (d.status === 'skipped') {
          const reason = d.skipReason?.trim() || 'উল্লেখ নেই';
          skipReasonMap.set(reason, (skipReasonMap.get(reason) ?? 0) + 1);
        }
      }
      const skipReasons = Array.from(skipReasonMap.entries())
        .map(([reason, count]) => ({ reason, count }))
        .sort((a, b) => b.count - a.count);

      return res.status(200).json({
        success: true,
        data: {
          generatedAt: now.toISOString(),
          periodDays: days,
          patient: {
            id: patient.id,
            name: patient.name,
            phone: patient.phone,
            birthYear: patient.birthYear,
            bloodGroup: patient.bloodGroup,
            chronicConditions: patient.chronicConditions,
            emergencyContactPhone: patient.emergencyContactPhone,
            timezone: patient.timezone,
          },
          allergies: patient.allergies.map((a) => ({
            id: a.id,
            nameEn: a.generic.nameEn,
            nameBn: a.generic.nameBn,
            reactionNote: a.reactionNote,
          })),
          activeMedicines: activeSchedules.map((s) => ({
            id: s.id,
            nameEn: s.brand?.nameEn || s.customName || 'ওষুধ',
            nameBn: s.brand?.nameBn || s.customName || 'ওষুধ',
            dosageQty: Number(s.dosageQty),
            dosageUnit: s.dosageUnit,
            scheduleType: s.scheduleType,
            times: normalizeTimeSlots(s.timeSlots).map((t) => t.time),
          })),
          adherence: {
            adherencePct,
            totalScheduled,
            takenCount,
            missedCount,
            skippedCount,
            skipReasons,
          },
          vitalsTrend: vitals.map((v) => ({
            id: v.id,
            systolicBp: v.systolicBp,
            diastolicBp: v.diastolicBp,
            bloodSugarMmol: v.bloodSugarMmol !== null ? Number(v.bloodSugarMmol) : null,
            measurementContext: v.measurementContext,
            weightKg: v.weightKg !== null ? Number(v.weightKg) : null,
            pulseBpm: v.pulseBpm,
            isAbnormal: v.isAbnormal,
            measuredAt: v.measuredAt.toISOString(),
          })),
        },
      });
    } catch (err) {
      next(err);
    }
  },
);
