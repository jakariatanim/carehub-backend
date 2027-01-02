import { Router } from 'express';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@carehub/db';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { config } from '../../shared/config.js';
import { sendError } from '../../shared/errors.js';
import { checkRateLimit } from '../auth/rate-limit.js';
import { normalizePhone } from '../auth/validation.js';

export const linksRouter = Router();

const INVITE_TTL_MS = 24 * 60 * 60 * 1000;

function hashInviteCode(code: string): string {
  return createHmac('sha256', config.inviteHmacSecret).update(code.trim()).digest('hex');
}

function safeHashEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'hex');
  const bb = Buffer.from(b, 'hex');
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

const redeemSchema = z.object({
  patientPhone: z.string().trim().min(8).max(24),
  code: z.string().trim().regex(/^\d{6}$/, '৬ সংখ্যার ইনভাইট কোড দিন'),
  relation: z.string().trim().min(1).max(60).default('Family'),
});

const updateLinkSchema = z.object({
  status: z.enum(['approved', 'rejected']).optional(),
  permission: z.enum(['PRIMARY', 'ATTENDANT', 'FAMILY_VIEWER']).optional(),
  relation: z.string().trim().min(1).max(60).optional(),
});

// 13. POST /api/v1/invites/generate
linksRouter.post('/invites/generate', requireAuth, requireRole('PATIENT'), async (req, res, next) => {
  try {
    const code = String(randomInt(100000, 1000000));
    const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

    await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        inviteCodeHash: hashInviteCode(code),
        inviteExpiresAt: expiresAt,
      },
    });

    return res.status(200).json({
      success: true,
      data: { code, expiresAt },
    });
  } catch (err) {
    next(err);
  }
});

// 14. POST /api/v1/invites/redeem (rate-limited: 5 attempts / 15 min)
linksRouter.post('/invites/redeem', requireAuth, requireRole('CAREGIVER'), async (req, res, next) => {
  try {
    const rl = await checkRateLimit(`invite-redeem:${req.user!.id}`, 5, 15 * 60 * 1000);
    if (!rl.allowed) {
      return sendError(
        res,
        429,
        'RATE_LIMITED',
        'অনেকবার ভুল ইনভাইট কোড চেষ্টা করা হয়েছে। ১৫ মিনিট পর আবার চেষ্টা করুন।',
        'Too many invite redeem attempts. Please try again in 15 minutes.',
      );
    }

    const parsed = redeemSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(
        res,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'ইনভাইট তথ্য সঠিক নয়।',
        'Invalid invite redeem payload.',
      );
    }

    const phone = normalizePhone(parsed.data.patientPhone);
    if (!phone) {
      return sendError(
        res,
        400,
        'INVALID_PHONE',
        'রোগীর সঠিক মোবাইল নম্বর দিন।',
        'Invalid patient phone number.',
      );
    }

    const patient = await prisma.user.findUnique({
      where: { phone },
      select: { id: true, role: true, inviteCodeHash: true, inviteExpiresAt: true },
    });

    if (
      !patient ||
      patient.role !== 'PATIENT' ||
      !patient.inviteCodeHash ||
      !patient.inviteExpiresAt ||
      patient.inviteExpiresAt < new Date()
    ) {
      return sendError(
        res,
        400,
        'INVALID_INVITE',
        'ইনভাইট কোডটি সঠিক নয় অথবা মেয়াদ শেষ হয়ে গেছে।',
        'Invite code is invalid or expired.',
      );
    }

    const providedHash = hashInviteCode(parsed.data.code);
    if (!safeHashEqual(providedHash, patient.inviteCodeHash)) {
      return sendError(
        res,
        400,
        'INVALID_INVITE',
        'ইনভাইট কোডটি সঠিক নয়।',
        'Invite code is invalid.',
      );
    }

    const link = await prisma.$transaction(async (tx) => {
      const upserted = await tx.caregiverLink.upsert({
        where: {
          patientId_caregiverId: {
            patientId: patient.id,
            caregiverId: req.user!.id,
          },
        },
        create: {
          patientId: patient.id,
          caregiverId: req.user!.id,
          relation: parsed.data.relation,
          permission: 'FAMILY_VIEWER',
          status: 'pending',
        },
        update: {
          relation: parsed.data.relation,
          status: 'pending',
        },
      });

      await tx.user.update({
        where: { id: patient.id },
        data: {
          inviteCodeHash: null,
          inviteExpiresAt: null,
        },
      });

      return upserted;
    });

    return res.status(201).json({ success: true, data: { link } });
  } catch (err) {
    next(err);
  }
});

// 15. GET /api/v1/links
linksRouter.get('/links', requireAuth, async (req, res, next) => {
  try {
    const where =
      req.user!.role === 'PATIENT'
        ? { patientId: req.user!.id }
        : req.user!.role === 'CAREGIVER'
          ? { caregiverId: req.user!.id }
          : null;

    if (!where) {
      return res.status(200).json({ success: true, data: { links: [] } });
    }

    const links = await prisma.caregiverLink.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        patient: { select: { id: true, name: true, phone: true, timezone: true, bloodGroup: true } },
        caregiver: { select: { id: true, name: true, phone: true, timezone: true } },
      },
    });

    return res.status(200).json({ success: true, data: { links } });
  } catch (err) {
    next(err);
  }
});

// 16. PATCH /api/v1/links/:id (PATIENT owns & approves/rejects/changes permission)
linksRouter.patch('/links/:id', requireAuth, requireRole('PATIENT'), async (req, res, next) => {
  try {
    const idCheck = z.string().uuid().safeParse(req.params.id);
    if (!idCheck.success) {
      return sendError(res, 400, 'INVALID_ID', 'সঠিক লিংক আইডি দিন।', 'Invalid link ID.');
    }
    const parsed = updateLinkSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'সঠিক তথ্য দিন।', 'Invalid link update payload.');
    }

    const link = await prisma.caregiverLink.findUnique({ where: { id: idCheck.data } });
    if (!link) {
      return sendError(res, 404, 'LINK_NOT_FOUND', 'লিংক পাওয়া যায়নি।', 'Link not found.');
    }
    if (link.patientId !== req.user!.id) {
      return sendError(res, 403, 'FORBIDDEN', 'এই লিংক পরিবর্তনের অনুমতি নেই।', 'Forbidden.');
    }

    const updated = await prisma.caregiverLink.update({
      where: { id: link.id },
      data: {
        ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
        ...(parsed.data.permission !== undefined ? { permission: parsed.data.permission } : {}),
        ...(parsed.data.relation !== undefined ? { relation: parsed.data.relation } : {}),
      },
    });

    return res.status(200).json({ success: true, data: { link: updated } });
  } catch (err) {
    next(err);
  }
});

// 17. DELETE /api/v1/links/:id (revoke by patient or linked caregiver)
linksRouter.delete('/links/:id', requireAuth, requireRole('PATIENT', 'CAREGIVER'), async (req, res, next) => {
  try {
    const idCheck = z.string().uuid().safeParse(req.params.id);
    if (!idCheck.success) {
      return sendError(res, 400, 'INVALID_ID', 'সঠিক লিংক আইডি দিন।', 'Invalid link ID.');
    }
    const link = await prisma.caregiverLink.findUnique({ where: { id: idCheck.data } });
    if (!link) {
      return sendError(res, 404, 'LINK_NOT_FOUND', 'লিংক পাওয়া যায়নি।', 'Link not found.');
    }
    if (link.patientId !== req.user!.id && link.caregiverId !== req.user!.id) {
      return sendError(res, 403, 'FORBIDDEN', 'এই লিংক বাতিল করার অনুমতি নেই।', 'Forbidden.');
    }

    const updated = await prisma.caregiverLink.update({
      where: { id: link.id },
      data: { status: 'revoked' },
    });

    return res.status(200).json({ success: true, data: { link: updated } });
  } catch (err) {
    next(err);
  }
});
