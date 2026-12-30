import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@carehub/db';
import { requireAuth } from '../../shared/auth.js';
import { sendError } from '../../shared/errors.js';
import { normalizePhone } from '../auth/validation.js';

export const settingsRouter = Router();

const timeStr = z.string().regex(/^\d{2}:\d{2}$/, 'সময় HH:MM ফরম্যাটে দিন');

const updateSettingsSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  language: z.enum(['bn', 'en']).optional(),
  timezone: z.string().trim().min(2).max(64).optional(),
  alarmSound: z.enum(['soft_chime', 'classic_bell', 'voice_bn_reminder', 'voice_bn_water']).optional(),
  defaultMealTimes: z
    .object({
      morning_before: timeStr,
      morning_after: timeStr,
      noon_before: timeStr,
      noon_after: timeStr,
      night_before: timeStr,
      night_after: timeStr,
      bedtime: timeStr,
    })
    .partial()
    .optional(),
  emergencyContactPhone: z.string().trim().max(24).nullable().optional(),
  missedAlertAfterMinutes: z.number().int().min(1).max(120).optional(),
  defaultRefillThresholdDays: z.number().int().min(1).max(30).optional(),
  reduceMotion: z.boolean().optional(),
  bloodGroup: z.string().trim().max(8).nullable().optional(),
  birthYear: z.number().int().min(1900).max(2026).nullable().optional(),
  chronicConditions: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
});

const settingsSelect = {
  id: true,
  name: true,
  phone: true,
  email: true,
  role: true,
  timezone: true,
  language: true,
  alarmSound: true,
  defaultMealTimes: true,
  emergencyContactPhone: true,
  missedAlertAfterMinutes: true,
  defaultRefillThresholdDays: true,
  reduceMotion: true,
  bloodGroup: true,
  birthYear: true,
  chronicConditions: true,
  mustChangePassword: true,
} as const;

// 9. GET /api/v1/settings
settingsRouter.get('/settings', requireAuth, async (req, res, next) => {
  try {
    const settings = await prisma.user.findUniqueOrThrow({
      where: { id: req.user!.id },
      select: settingsSelect,
    });
    return res.status(200).json({ success: true, data: { settings } });
  } catch (err) {
    next(err);
  }
});

// 10. PATCH /api/v1/settings
settingsRouter.patch('/settings', requireAuth, async (req, res, next) => {
  try {
    const parsed = updateSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || 'সেটিংস তথ্য সঠিক নয়';
      return sendError(res, 400, 'VALIDATION_ERROR', msg, 'Invalid settings payload.');
    }

    let emergencyContactPhone: string | null | undefined = parsed.data.emergencyContactPhone;
    if (typeof emergencyContactPhone === 'string' && emergencyContactPhone.trim() !== '') {
      const normalized = normalizePhone(emergencyContactPhone);
      if (!normalized) {
        return sendError(
          res,
          400,
          'INVALID_PHONE',
          'সঠিক জরুরি মোবাইল নম্বর দিন (যেমন 017XXXXXXXX বা +88017...)।',
          'Invalid emergency phone number.',
        );
      }
      emergencyContactPhone = normalized;
    } else if (emergencyContactPhone === '') {
      emergencyContactPhone = null;
    }

    const updated = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.language !== undefined ? { language: parsed.data.language } : {}),
        ...(parsed.data.timezone !== undefined ? { timezone: parsed.data.timezone } : {}),
        ...(parsed.data.alarmSound !== undefined ? { alarmSound: parsed.data.alarmSound } : {}),
        ...(parsed.data.defaultMealTimes !== undefined ? { defaultMealTimes: parsed.data.defaultMealTimes } : {}),
        ...(emergencyContactPhone !== undefined ? { emergencyContactPhone } : {}),
        ...(parsed.data.missedAlertAfterMinutes !== undefined
          ? { missedAlertAfterMinutes: parsed.data.missedAlertAfterMinutes }
          : {}),
        ...(parsed.data.defaultRefillThresholdDays !== undefined
          ? { defaultRefillThresholdDays: parsed.data.defaultRefillThresholdDays }
          : {}),
        ...(parsed.data.reduceMotion !== undefined ? { reduceMotion: parsed.data.reduceMotion } : {}),
        ...(parsed.data.bloodGroup !== undefined ? { bloodGroup: parsed.data.bloodGroup } : {}),
        ...(parsed.data.birthYear !== undefined ? { birthYear: parsed.data.birthYear } : {}),
        ...(parsed.data.chronicConditions !== undefined ? { chronicConditions: parsed.data.chronicConditions } : {}),
      },
      select: settingsSelect,
    });

    return res.status(200).json({ success: true, data: { settings: updated } });
  } catch (err) {
    next(err);
  }
});
