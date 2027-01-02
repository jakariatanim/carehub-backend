import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { prisma, createAlert } from '@carehub/db';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { sendError } from '../../shared/errors.js';
import { normalizePhone } from '../auth/validation.js';

export const patientsRouter = Router();

const assistedCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(8).max(24),
  relation: z.string().trim().min(1).max(60).default('Family'),
  timezone: z.string().trim().min(2).max(64).default('Asia/Dhaka'),
  birthYear: z.number().int().min(1900).max(new Date().getFullYear()).optional(),
  bloodGroup: z.string().trim().max(8).optional(),
});

const resetPinSchema = z.object({
  pin: z.string().regex(/^\d{4,8}$/, 'PIN অবশ্যই ৪ থেকে ৮ সংখ্যার হতে হবে').optional(),
});

function generatePin(): string {
  return String(randomInt(100000, 1000000));
}

// 11. POST /api/v1/patients/assisted-create
patientsRouter.post(
  '/patients/assisted-create',
  requireAuth,
  requireRole('CAREGIVER'),
  async (req, res, next) => {
    try {
      const parsed = assistedCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendError(
          res,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message || 'রোগীর তথ্য সঠিক নয়।',
          'Invalid patient details.',
        );
      }

      const phone = normalizePhone(parsed.data.phone);
      if (!phone) {
        return sendError(
          res,
          400,
          'INVALID_PHONE',
          'সঠিক মোবাইল নম্বর দিন (যেমন 017XXXXXXXX বা +88017...)।',
          'Provide a valid E.164 or Bangladesh phone number.',
        );
      }

      const existing = await prisma.user.findUnique({ where: { phone }, select: { id: true } });
      if (existing) {
        return sendError(
          res,
          409,
          'PATIENT_ALREADY_EXISTS',
          'এই ফোন নম্বরে আগেই অ্যাকাউন্ট আছে। রোগীর কাছ থেকে ইনভাইট কোড নিয়ে যুক্ত করুন।',
          'Patient account already exists. Please use an invite code to link.',
        );
      }

      const tempPin = generatePin();
      const passwordHash = await bcrypt.hash(tempPin, 10);

      const result = await prisma.$transaction(async (tx) => {
        const patient = await tx.user.create({
          data: {
            name: parsed.data.name,
            phone,
            passwordHash,
            role: 'PATIENT',
            timezone: parsed.data.timezone,
            birthYear: parsed.data.birthYear ?? null,
            bloodGroup: parsed.data.bloodGroup ?? null,
            mustChangePassword: true,
          },
          select: {
            id: true,
            name: true,
            phone: true,
            role: true,
            timezone: true,
            mustChangePassword: true,
          },
        });

        const link = await tx.caregiverLink.create({
          data: {
            patientId: patient.id,
            caregiverId: req.user!.id,
            relation: parsed.data.relation,
            permission: 'PRIMARY',
            status: 'approved',
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: req.user!.id,
            action: 'PATIENT_ASSISTED_CREATE',
            entityType: 'user',
            entityId: patient.id,
            diffJson: { linkId: link.id, permission: 'PRIMARY' },
          },
        });

        return { patient, link };
      });

      return res.status(201).json({
        success: true,
        data: {
          patient: result.patient,
          link: result.link,
          temporaryPin: tempPin,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// 12. PATCH /api/v1/patients/:id/reset-pin
patientsRouter.patch(
  '/patients/:id/reset-pin',
  requireAuth,
  requireRole('CAREGIVER'),
  async (req, res, next) => {
    try {
      const idCheck = z.string().uuid().safeParse(req.params.id);
      if (!idCheck.success) {
        return sendError(res, 400, 'INVALID_ID', 'সঠিক রোগীর আইডি দিন।', 'Invalid patient ID.');
      }
      const patientId = idCheck.data;
      const parsed = resetPinSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return sendError(
          res,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message || 'সঠিক PIN দিন।',
          'Invalid PIN format.',
        );
      }

      const link = await prisma.caregiverLink.findUnique({
        where: {
          patientId_caregiverId: {
            patientId,
            caregiverId: req.user!.id,
          },
        },
      });

      if (!link || link.status !== 'approved' || link.permission !== 'PRIMARY') {
        return sendError(
          res,
          403,
          'FORBIDDEN',
          'শুধুমাত্র অনুমোদিত PRIMARY কেয়ারগিভার রোগীর PIN রিসেট করতে পারবেন।',
          'Only an approved PRIMARY caregiver can reset the patient PIN.',
        );
      }

      const newPin = parsed.data.pin || generatePin();
      const passwordHash = await bcrypt.hash(newPin, 10);
      const dedupeKey = `PIN_RESET:${patientId}:${Date.now()}`;

      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: patientId },
          data: {
            passwordHash,
            mustChangePassword: true,
            failedLoginCount: 0,
            lockedUntil: null,
            tokenVersion: { increment: 1 },
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: req.user!.id,
            action: 'PATIENT_PIN_RESET',
            entityType: 'user',
            entityId: patientId,
            diffJson: { resetBy: req.user!.id, mustChangePassword: true },
          },
        });

        await createAlert(tx, {
          recipientId: patientId,
          patientId,
          type: 'SECURITY_NOTICE',
          severity: 'YELLOW',
          dedupeKey,
          titleBn: 'আপনার PIN রিসেট করা হয়েছে',
          titleEn: 'Your PIN has been reset',
          messageBn: 'আপনার PRIMARY কেয়ারগিভার একটি অস্থায়ী PIN সেট করেছেন। লগইনের পর পাসওয়ার্ড পরিবর্তন করুন।',
          messageEn: 'Your PRIMARY caregiver reset your PIN. Please change your password after login.',
        });

        await createAlert(tx, {
          recipientId: req.user!.id,
          patientId,
          type: 'SECURITY_NOTICE',
          severity: 'INFO',
          dedupeKey: `${dedupeKey}:primary`,
          titleBn: 'রোগীর PIN রিসেট সম্পন্ন',
          titleEn: 'Patient PIN reset completed',
          messageBn: 'অস্থায়ী PIN তৈরি হয়েছে এবং রোগীর পুরনো সেশন বাতিল করা হয়েছে।',
          messageEn: 'A temporary PIN has been generated and previous sessions were revoked.',
        });
      });

      return res.status(200).json({
        success: true,
        data: { temporaryPin: newPin, mustChangePassword: true },
      });
    } catch (err) {
      next(err);
    }
  },
);
