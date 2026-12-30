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
} from './access.js';

const paramsSchema = z.object({
  id: z.string().uuid('সঠিক patient ID দিন।'),
});

const TRACKABLE_UNITS = new Set<PriceUnit>(['piece', 'sachet']);

export const savingsRouter = Router();

// 23: GET /api/v1/patients/:id/savings-summary (Admin gets 403)
savingsRouter.get(
  '/patients/:id/savings-summary',
  requireAuth,
  requireRole('PATIENT', 'CAREGIVER'),
  async (req, res, next) => {
    try {
      const parsed = paramsSchema.safeParse(req.params);
      if (!parsed.success) {
        return sendError(
          res,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message || 'ভুল patient ID।',
          'Invalid patient ID.',
        );
      }

      const patient = await assertPatientReadAccess(req.user!, parsed.data.id);
      const localToday = new Date(`${getLocalDateString(patient.timezone)}T00:00:00.000Z`);

      const schedules = await prisma.schedule.findMany({
        where: {
          patientId: patient.id,
          status: 'active',
          scheduleType: { not: 'prn' },
          brandId: { not: null },
          OR: [{ endDate: null }, { endDate: { gte: localToday } }],
        },
        include: {
          brand: {
            include: {
              ingredients: {
                include: { generic: { select: { isNti: true, nameEn: true, nameBn: true } } },
              },
            },
          },
        },
      });

      const hashes = [...new Set(schedules.map((s) => s.brand?.compositionHash).filter((h): h is string => Boolean(h)))];
      const allSameHashBrands = hashes.length
        ? await prisma.brand.findMany({
            where: { isActive: true, compositionHash: { in: hashes } },
            orderBy: [{ unitPrice: 'asc' }, { nameEn: 'asc' }],
            select: {
              id: true,
              nameEn: true,
              nameBn: true,
              company: true,
              unitPrice: true,
              priceUnit: true,
              compositionHash: true,
            },
          })
        : [];

      const cheapestByHash = new Map<string, (typeof allSameHashBrands)[number]>();
      for (const b of allSameHashBrands) {
        if (!cheapestByHash.has(b.compositionHash)) {
          cheapestByHash.set(b.compositionHash, b);
        }
      }

      let totalMonthlySavingsBdt = 0;
      const items = [];
      const excludedNti = [];

      for (const sched of schedules) {
        const brand = sched.brand;
        if (!brand) continue;
        const isNti = brand.ingredients.some((i) => i.generic.isNti);
        const weeklyUnits = computeWeeklyUnits(sched);
        const dailyDose = weeklyUnits / 7;
        const currentPrice = Number(brand.unitPrice);

        if (isNti) {
          excludedNti.push({
            schedule_id: sched.id,
            brand_id: brand.id,
            name_en: brand.nameEn,
            name_bn: brand.nameBn,
            warning_bn:
              'সতর্কতা: সংবেদনশীল (NTI) ওষুধ চিকিৎসকের পরামর্শ ছাড়া পরিবর্তন করবেন না। এটি মোট সাশ্রয় থেকে বাদ দেওয়া হয়েছে।',
            warning_en:
              'Warning: NTI medicine cannot be switched without medical advice. Excluded from total savings.',
          });
          continue;
        }

        if (!TRACKABLE_UNITS.has(brand.priceUnit) || dailyDose <= 0) {
          continue;
        }

        const cheapest = cheapestByHash.get(brand.compositionHash);
        if (!cheapest || cheapest.id === brand.id) continue;

        const altPrice = Number(cheapest.unitPrice);
        if (altPrice >= currentPrice) continue;

        const monthlySavings = round2((currentPrice - altPrice) * dailyDose * 30);
        totalMonthlySavingsBdt += monthlySavings;

        items.push({
          schedule_id: sched.id,
          current_brand: {
            id: brand.id,
            name_en: brand.nameEn,
            name_bn: brand.nameBn,
            company: brand.company,
            unit_price: currentPrice,
            price_unit: brand.priceUnit,
            last_verified_at: brand.lastVerifiedAt ? brand.lastVerifiedAt.toISOString() : null,
          },
          suggested_brand: {
            id: cheapest.id,
            name_en: cheapest.nameEn,
            name_bn: cheapest.nameBn,
            company: cheapest.company,
            unit_price: altPrice,
            price_unit: cheapest.priceUnit,
          },
          weekly_units: round2(weeklyUnits),
          monthly_savings_bdt: monthlySavings,
        });
      }

      return res.json({
        success: true,
        data: {
          patient_id: patient.id,
          timezone: patient.timezone,
          total_monthly_savings_bdt: round2(totalMonthlySavingsBdt),
          items,
          excluded_nti: excludedNti,
          disclaimer_bn: 'ডেমো দাম, যাচাই হয়নি। ফার্মেসিভেদে সামান্য ভিন্ন হতে পারে।',
          disclaimer_en: 'Demo prices, not verified. Actual pharmacy prices may vary slightly.',
        },
      });
    } catch (err) {
      next(err);
    }
  },
);
