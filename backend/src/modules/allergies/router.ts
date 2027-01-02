import { Router } from 'express';
import { z } from 'zod';
import { enqueueInteractionCheck, prisma } from '@carehub/db';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { sendError } from '../../shared/errors.js';

export const allergiesRouter = Router();

const createAllergySchema = z.object({
  genericId: z.string().uuid('সঠিক জেনেরিক নির্বাচন করুন'),
  reactionNote: z.string().trim().max(300).optional(),
});

async function canAccessAllergies(userId: string, role: string, patientId: string, write: boolean): Promise<boolean> {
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
  });
  if (!link || link.status !== 'approved') return false;
  return write ? link.permission === 'PRIMARY' : true;
}

// 18. GET /api/v1/patients/:id/allergies
allergiesRouter.get('/patients/:id/allergies', requireAuth, requireRole('PATIENT', 'CAREGIVER'), async (req, res, next) => {
  try {
    const idCheck = z.string().uuid().safeParse(req.params.id);
    if (!idCheck.success) {
      return sendError(res, 400, 'INVALID_ID', 'সঠিক রোগীর আইডি দিন।', 'Invalid patient ID.');
    }
    const patientId = idCheck.data;
    if (!(await canAccessAllergies(req.user!.id, req.user!.role, patientId, false))) {
      return sendError(res, 403, 'FORBIDDEN', 'এই রোগীর অ্যালার্জি দেখার অনুমতি নেই।', 'Forbidden.');
    }

    const allergies = await prisma.patientAllergy.findMany({
      where: { patientId },
      include: { generic: { select: { id: true, nameEn: true, nameBn: true, category: true } } },
      orderBy: { createdAt: 'desc' },
    });

    return res.status(200).json({ success: true, data: { allergies } });
  } catch (err) {
    next(err);
  }
});

// 19. POST /api/v1/patients/:id/allergies
allergiesRouter.post('/patients/:id/allergies', requireAuth, requireRole('PATIENT', 'CAREGIVER'), async (req, res, next) => {
  try {
    const idCheck = z.string().uuid().safeParse(req.params.id);
    if (!idCheck.success) {
      return sendError(res, 400, 'INVALID_ID', 'সঠিক রোগীর আইডি দিন।', 'Invalid patient ID.');
    }
    const patientId = idCheck.data;
    if (!(await canAccessAllergies(req.user!.id, req.user!.role, patientId, true))) {
      return sendError(res, 403, 'FORBIDDEN', 'অ্যালার্জি যোগ করার অনুমতি নেই।', 'Forbidden.');
    }

    const parsed = createAllergySchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'তথ্য সঠিক নয়।', 'Invalid allergy payload.');
    }

    const allergy = await prisma.$transaction(async (tx) => {
      const saved = await tx.patientAllergy.upsert({
        where: {
          patientId_genericId: {
            patientId,
            genericId: parsed.data.genericId,
          },
        },
        create: {
          patientId,
          genericId: parsed.data.genericId,
          reactionNote: parsed.data.reactionNote ?? null,
        },
        update: {
          reactionNote: parsed.data.reactionNote ?? null,
        },
        include: { generic: { select: { id: true, nameEn: true, nameBn: true, category: true } } },
      });

      await enqueueInteractionCheck(tx, { patientId, trigger: 'edit' });
      return saved;
    });

    return res.status(201).json({ success: true, data: { allergy } });
  } catch (err) {
    next(err);
  }
});

// 20. DELETE /api/v1/patients/:id/allergies/:allergyId
allergiesRouter.delete(
  '/patients/:id/allergies/:allergyId',
  requireAuth,
  requireRole('PATIENT', 'CAREGIVER'),
  async (req, res, next) => {
    try {
      const pCheck = z.string().uuid().safeParse(req.params.id);
      const aCheck = z.string().uuid().safeParse(req.params.allergyId);
      if (!pCheck.success || !aCheck.success) {
        return sendError(res, 400, 'INVALID_ID', 'সঠিক রোগী ও অ্যালার্জি আইডি দিন।', 'Invalid patient or allergy ID.');
      }
      const patientId = pCheck.data;
      const allergyId = aCheck.data;

      const existing = await prisma.patientAllergy.findUnique({ where: { id: allergyId } });
      if (!existing) {
        return sendError(res, 404, 'ALLERGY_NOT_FOUND', 'অ্যালার্জি তথ্য পাওয়া যায়নি।', 'Allergy not found.');
      }
      if (!(await canAccessAllergies(req.user!.id, req.user!.role, existing.patientId, true)) || existing.patientId !== patientId) {
        return sendError(res, 403, 'FORBIDDEN', 'অ্যালার্জি মুছে ফেলার অনুমতি নেই।', 'Forbidden.');
      }

      await prisma.$transaction(async (tx) => {
        await tx.patientAllergy.delete({ where: { id: allergyId } });
        await enqueueInteractionCheck(tx, { patientId, trigger: 'edit' });
      });
      return res.status(200).json({ success: true });
    } catch (err) {
      next(err);
    }
  },
);
