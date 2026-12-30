import { Router } from 'express';
import { z } from 'zod';
import { prisma, type PriceUnit } from '@carehub/db';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { sendError } from '../../shared/errors.js';
import {
  assertPatientReadAccess,
  computeWeeklyUnits,
  getLocalDateString,
  round2,
} from '../savings/access.js';

const paramsSchema = z.object({
  id: z.string().uuid('সঠিক patient ID দিন।'),
});

const querySchema = z.object({
  days: z.coerce.number().int().min(1).max(90).optional().default(7),
});

const TRACKABLE_UNITS = new Set<PriceUnit>(['piece', 'sachet']);

export const refillRouter = Router();

// 24: GET /api/v1/patients/:id/refill-list?days=7 (Admin gets 403)
refillRouter.get(
  '/patients/:id/refill-list',
  requireAuth,
  requireRole('PATIENT', 'CAREGIVER'),
  async (req, res, next) => {
    try {
      const params = paramsSchema.safeParse(req.params);
      if (!params.success) {
        return sendError(
          res,
          400,
          'VALIDATION_ERROR',
          params.error.issues[0]?.message || 'ভুল patient ID।',
          'Invalid patient ID.',
        );
      }

      const query = querySchema.safeParse(req.query);
      if (!query.success) {
        return sendError(
          res,
          400,
          'VALIDATION_ERROR',
          'days অবশ্যই ১ থেকে ৯০-এর মধ্যে হতে হবে।',
          'days must be between 1 and 90.',
        );
      }

      const patient = await assertPatientReadAccess(req.user!, params.data.id);
      const localToday = new Date(`${getLocalDateString(patient.timezone)}T00:00:00.000Z`);

      const schedules = await prisma.schedule.findMany({
        where: {
          patientId: patient.id,
          status: 'active',
          scheduleType: { not: 'prn' },
          stockCount: { not: null },
          OR: [{ endDate: null }, { endDate: { gte: localToday } }],
        },
        include: {
          brand: {
            select: {
              id: true,
              nameEn: true,
              nameBn: true,
              company: true,
              unitPrice: true,
              priceUnit: true,
              lastVerifiedAt: true,
            },
          },
        },
      });

      const items = [];
      for (const sched of schedules) {
        if (sched.stockCount === null) continue;
        if (sched.brand && !TRACKABLE_UNITS.has(sched.brand.priceUnit)) continue;

        const weeklyUnits = computeWeeklyUnits(sched);
        const dailyDose = weeklyUnits / 7;
        if (dailyDose <= 0) continue;

        const stockCount = Number(sched.stockCount);
        const remainingDays = round2(stockCount / dailyDose);
        if (remainingDays > query.data.days) continue;

        const neededForWindow = Math.max(0, Math.ceil(dailyDose * query.data.days - stockCount));
        const unitPrice = sched.brand ? Number(sched.brand.unitPrice) : null;

        items.push({
          schedule_id: sched.id,
          brand_id: sched.brandId,
          medicine_name_en: sched.brand?.nameEn ?? sched.customName ?? 'Custom medicine',
          medicine_name_bn: sched.brand?.nameBn ?? sched.customName ?? 'কাস্টম ওষুধ',
          stock_count: stockCount,
          dosage_unit: sched.dosageUnit,
          daily_dose: round2(dailyDose),
          remaining_days: remainingDays,
          suggested_buy_qty: neededForWindow,
          estimated_cost_bdt: unitPrice !== null ? round2(unitPrice * neededForWindow) : null,
          last_verified_at: sched.brand?.lastVerifiedAt
            ? sched.brand.lastVerifiedAt.toISOString()
            : null,
        });
      }

      items.sort((a, b) => a.remaining_days - b.remaining_days);

      return res.json({
        success: true,
        data: {
          patient_id: patient.id,
          window_days: query.data.days,
          items,
          disclaimer_bn: 'ডেমো দাম, যাচাই হয়নি। ফার্মেসিভেদে সামান্য ভিন্ন হতে পারে।',
          disclaimer_en: 'Demo prices, not verified. Actual pharmacy prices may vary slightly.',
        },
      });
    } catch (err) {
      next(err);
    }
  },
);
