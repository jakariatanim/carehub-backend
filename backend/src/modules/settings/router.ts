import { Router, raw, type Request, type Response, type NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '@carehub/db';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { sendError } from '../../shared/errors.js';
import { normalizePhone } from '../auth/validation.js';

export const settingsRouter = Router();

const MAX_AVATAR_BYTES = 500 * 1024; // 500KB strict server limit

const avatarBase64Schema = z.object({
  dataBase64: z.string().min(1, 'ছবির ডেটা দিন।'),
});

function detectImageMimeFromMagicBytes(buf: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

async function canViewUserAvatar(viewerId: string, viewerRole: string, targetUserId: string): Promise<boolean> {
  if (viewerId === targetUserId) return true;
  if (viewerRole === 'ADMIN') return false;
  const link = await prisma.caregiverLink.findFirst({
    where: {
      status: 'approved',
      OR: [
        { patientId: viewerId, caregiverId: targetUserId },
        { caregiverId: viewerId, patientId: targetUserId },
      ],
    },
    select: { id: true },
  });
  return Boolean(link);
}

const timeStr = z.string().regex(/^\d{2}:\d{2}$/, 'সময় HH:MM ফরম্যাটে দিন');

const updateSettingsSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  language: z.enum(['bn', 'en']).optional(),
  timezone: z.string().trim().min(2).max(64).optional(),
  alarmSound: z
    .enum([
      'alarm_classic',
      'alarm_bell',
      'alarm_urgent',
      'soft_chime',
      'classic_bell',
      'voice_bn_reminder',
      'voice_bn_water',
    ])
    .optional(),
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
  birthYear: z.number().int().min(1900).max(new Date().getFullYear()).nullable().optional(),
  chronicConditions: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
});

const settingsSelect = {
  id: true,
  name: true,
  phone: true,
  email: true,
  role: true,
  adminSubRole: true,
  adminPermissions: true,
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
    const [settings, avatarMeta] = await Promise.all([
      prisma.user.findUniqueOrThrow({
        where: { id: req.user!.id },
        select: settingsSelect,
      }),
      prisma.userAvatar.findUnique({
        where: { userId: req.user!.id },
        select: { updatedAt: true },
      }),
    ]);
    return res.status(200).json({
      success: true,
      data: {
        settings: {
          ...settings,
          hasAvatar: Boolean(avatarMeta),
          avatarUpdatedAt: avatarMeta ? avatarMeta.updatedAt.toISOString() : null,
        },
      },
    });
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

const ADMIN_PERMISSIONS = [
  'catalog_view',
  'catalog_edit',
  'interactions_manage',
  'users_view',
  'users_manage',
  'audit_view',
  'team_manage',
] as const;

const ADMIN_SUB_ROLES = [
  'SUPER_ADMIN',
  'CATALOG_MANAGER',
  'MODERATOR',
  'SUPPORT_AGENT',
  'CUSTOM',
] as const;

const adminTeamSelect = {
  id: true,
  name: true,
  phone: true,
  email: true,
  isActive: true,
  adminSubRole: true,
  adminPermissions: true,
  mustChangePassword: true,
  createdAt: true,
} as const;

function hasTeamManageAccess(user: {
  role: string;
  adminSubRole: string | null;
  adminPermissions: string[];
}): boolean {
  if (user.role !== 'ADMIN') return false;
  if (!user.adminSubRole || user.adminSubRole === 'SUPER_ADMIN') return true;
  return user.adminPermissions.includes('team_manage');
}

async function ensureTeamManager(userId: string) {
  const actor = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, adminSubRole: true, adminPermissions: true },
  });
  return actor && hasTeamManageAccess(actor) ? actor : null;
}

const createAdminMemberSchema = z.object({
  name: z.string().trim().min(2, 'কমপক্ষে ২ অক্ষরের নাম দিন').max(120),
  phone: z.string().trim().min(6, 'সঠিক ফোন নম্বর দিন').max(24),
  email: z.string().trim().email('সঠিক ইমেইল দিন').max(160),
  password: z.string().min(6, 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে').max(128),
  adminSubRole: z.enum(ADMIN_SUB_ROLES),
  adminPermissions: z.array(z.enum(ADMIN_PERMISSIONS)).min(1, 'কমপক্ষে ১টি এক্সেস নির্বাচন করুন'),
});

const updateAdminMemberSchema = z.object({
  adminSubRole: z.enum(ADMIN_SUB_ROLES).optional(),
  adminPermissions: z.array(z.enum(ADMIN_PERMISSIONS)).min(1, 'কমপক্ষে ১টি এক্সেস নির্বাচন করুন').optional(),
  isActive: z.boolean().optional(),
});

// GET /api/v1/settings/admin-team
settingsRouter.get('/settings/admin-team', requireAuth, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const actor = await ensureTeamManager(req.user!.id);
    if (!actor) {
      return sendError(
        res,
        403,
        'FORBIDDEN',
        'অ্যাডমিন টিম দেখার অনুমতি আপনার নেই।',
        'You do not have permission to manage the admin team.',
      );
    }

    const members = await prisma.user.findMany({
      where: { role: 'ADMIN' },
      select: adminTeamSelect,
      orderBy: { createdAt: 'asc' },
    });

    return res.status(200).json({ success: true, data: { members } });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/settings/admin-team
settingsRouter.post('/settings/admin-team', requireAuth, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const actor = await ensureTeamManager(req.user!.id);
    if (!actor) {
      return sendError(
        res,
        403,
        'FORBIDDEN',
        'নতুন অ্যাডমিন/মডারেটর যোগ করার অনুমতি আপনার নেই।',
        'You do not have permission to add admin team members.',
      );
    }

    const parsed = createAdminMemberSchema.safeParse(req.body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || 'তথ্য সঠিক নয়';
      return sendError(res, 400, 'VALIDATION_ERROR', msg, 'Invalid admin member payload.');
    }

    const phone = normalizePhone(parsed.data.phone);
    if (!phone) {
      return sendError(
        res,
        400,
        'INVALID_PHONE',
        'সঠিক মোবাইল নম্বর দিন (যেমন 017XXXXXXXX বা +88017...)।',
        'Invalid phone number.',
      );
    }
    const email = parsed.data.email.toLowerCase();

    const existing = await prisma.user.findFirst({
      where: { OR: [{ phone }, { email }] },
      select: { id: true },
    });
    if (existing) {
      return sendError(
        res,
        409,
        'USER_EXISTS',
        'এই ফোন নম্বর বা ইমেইল দিয়ে আগেই একটি অ্যাকাউন্ট আছে।',
        'A user with this phone or email already exists.',
      );
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const uniquePermissions = Array.from(new Set(parsed.data.adminPermissions));

    const created = await prisma.$transaction(async (tx) => {
      const member = await tx.user.create({
        data: {
          name: parsed.data.name,
          phone,
          email,
          passwordHash,
          role: 'ADMIN',
          adminSubRole: parsed.data.adminSubRole,
          adminPermissions: uniquePermissions,
          mustChangePassword: true,
          isActive: true,
        },
        select: adminTeamSelect,
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'ADMIN_STAFF_CREATED',
          entityType: 'user',
          entityId: member.id,
          diffJson: {
            role: 'ADMIN',
            admin_sub_role: parsed.data.adminSubRole,
            permissions_count: uniquePermissions.length,
          },
        },
      });

      return member;
    });

    return res.status(201).json({ success: true, data: { member: created } });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/settings/admin-team/:id
settingsRouter.patch('/settings/admin-team/:id', requireAuth, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const actor = await ensureTeamManager(req.user!.id);
    if (!actor) {
      return sendError(
        res,
        403,
        'FORBIDDEN',
        'অ্যাডমিন টিমের এক্সেস পরিবর্তনের অনুমতি আপনার নেই।',
        'You do not have permission to update admin team access.',
      );
    }

    const targetId = String(req.params.id ?? '');
    if (!z.string().uuid().safeParse(targetId).success) {
      return sendError(res, 400, 'INVALID_ID', 'অবৈধ ইউজার আইডি।', 'Invalid user id.');
    }

    const parsed = updateAdminMemberSchema.safeParse(req.body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || 'তথ্য সঠিক নয়';
      return sendError(res, 400, 'VALIDATION_ERROR', msg, 'Invalid admin member update payload.');
    }

    const target = await prisma.user.findUnique({
      where: { id: targetId },
      select: { id: true, role: true, isActive: true, adminSubRole: true, adminPermissions: true },
    });
    if (!target || target.role !== 'ADMIN') {
      return sendError(res, 404, 'NOT_FOUND', 'অ্যাডমিন সদস্য পাওয়া যায়নি।', 'Admin member not found.');
    }

    if (target.id === actor.id) {
      if (parsed.data.isActive === false) {
        return sendError(res, 400, 'SELF_ACTION_BLOCKED', 'নিজেকে নিষ্ক্রিয় করা যাবে না।', 'You cannot deactivate yourself.');
      }
      if (parsed.data.adminPermissions && !parsed.data.adminPermissions.includes('team_manage')) {
        return sendError(
          res,
          400,
          'SELF_ACTION_BLOCKED',
          'নিজের টিম ম্যানেজ এক্সেস সরানো যাবে না।',
          'You cannot remove your own team_manage permission.',
        );
      }
    }

    const uniquePermissions = parsed.data.adminPermissions
      ? Array.from(new Set(parsed.data.adminPermissions))
      : undefined;

    const updated = await prisma.$transaction(async (tx) => {
      const member = await tx.user.update({
        where: { id: target.id },
        data: {
          ...(parsed.data.adminSubRole !== undefined ? { adminSubRole: parsed.data.adminSubRole } : {}),
          ...(uniquePermissions !== undefined ? { adminPermissions: uniquePermissions } : {}),
          ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
          ...(parsed.data.isActive === false ? { tokenVersion: { increment: 1 } } : {}),
        },
        select: adminTeamSelect,
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'ADMIN_STAFF_UPDATED',
          entityType: 'user',
          entityId: member.id,
          diffJson: {
            ...(parsed.data.adminSubRole !== undefined ? { admin_sub_role: parsed.data.adminSubRole } : {}),
            ...(uniquePermissions !== undefined ? { permissions_count: uniquePermissions.length } : {}),
            ...(parsed.data.isActive !== undefined ? { is_active: parsed.data.isActive } : {}),
          },
        },
      });

      return member;
    });

    return res.status(200).json({ success: true, data: { member: updated } });
  } catch (err) {
    next(err);
  }
});

// ---- Profile Avatar Endpoints (database-backed, <=500KB, magic bytes verified) ----
const handleUploadAvatar = async (req: Request, res: Response, next: NextFunction) => {
  try {
    let imageBuffer: Buffer | null = null;
    if (Buffer.isBuffer(req.body)) {
      imageBuffer = req.body;
    } else {
      const parsed = avatarBase64Schema.safeParse(req.body);
      if (!parsed.success) {
        return sendError(
          res,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message || 'ছবির ডেটা পাওয়া যায়নি।',
          'Image payload is required (raw image/* or base64 JSON).',
        );
      }
      const stripped = parsed.data.dataBase64.replace(/^data:image\/[a-z+]+;base64,/i, '');
      imageBuffer = Buffer.from(stripped, 'base64');
    }

    if (!imageBuffer || imageBuffer.length === 0) {
      return sendError(res, 400, 'INVALID_IMAGE', 'ছবির ফাইল খালি।', 'Image file is empty.');
    }
    if (imageBuffer.length > MAX_AVATAR_BYTES) {
      return sendError(
        res,
        413,
        'FILE_TOO_LARGE',
        'ছবির আকার ৫০০KB-এর বেশি হতে পারবে না।',
        'Image size must not exceed 500KB.',
      );
    }

    const detectedMime = detectImageMimeFromMagicBytes(imageBuffer);
    if (!detectedMime) {
      return sendError(
        res,
        400,
        'INVALID_IMAGE',
        'কেবল আসল JPEG, PNG বা WebP ছবি আপলোড করা যাবে।',
        'Only valid JPEG, PNG, or WebP images are allowed.',
      );
    }

    const saved = await prisma.userAvatar.upsert({
      where: { userId: req.user!.id },
      create: {
        userId: req.user!.id,
        mimeType: detectedMime,
        sizeBytes: imageBuffer.length,
        data: new Uint8Array(imageBuffer),
      },
      update: {
        mimeType: detectedMime,
        sizeBytes: imageBuffer.length,
        data: new Uint8Array(imageBuffer),
      },
      select: { mimeType: true, sizeBytes: true, updatedAt: true },
    });

    return res.status(200).json({
      success: true,
      data: {
        avatar: {
          mimeType: saved.mimeType,
          sizeBytes: saved.sizeBytes,
          updatedAt: saved.updatedAt.toISOString(),
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

const avatarRawMiddleware = raw({
  type: ['image/jpeg', 'image/png', 'image/webp', 'application/octet-stream'],
  limit: MAX_AVATAR_BYTES + 1024,
});

settingsRouter.put('/settings/avatar', requireAuth, avatarRawMiddleware, handleUploadAvatar);
settingsRouter.post('/settings/avatar', requireAuth, avatarRawMiddleware, handleUploadAvatar);

const sendUserAvatar = async (userId: string, res: Response) => {
  const avatar = await prisma.userAvatar.findUnique({
    where: { userId },
    select: { mimeType: true, data: true },
  });
  if (!avatar) {
    return sendError(res, 404, 'AVATAR_NOT_FOUND', 'প্রোফাইল ছবি পাওয়া যায়নি।', 'Avatar not found.');
  }
  res.setHeader('Content-Type', avatar.mimeType);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.status(200).send(Buffer.from(avatar.data));
};

settingsRouter.get('/settings/avatar', requireAuth, async (req, res, next) => {
  try {
    return await sendUserAvatar(req.user!.id, res);
  } catch (err) {
    next(err);
  }
});

settingsRouter.get('/settings/avatar/:userId', requireAuth, async (req, res, next) => {
  try {
    const idCheck = z.string().uuid().safeParse(req.params.userId);
    if (!idCheck.success) {
      return sendError(res, 400, 'INVALID_ID', 'সঠিক ইউজার আইডি দিন।', 'Invalid user ID.');
    }
    const allowed = await canViewUserAvatar(req.user!.id, req.user!.role, idCheck.data);
    if (!allowed) {
      return sendError(res, 403, 'FORBIDDEN', 'এই ছবি দেখার অনুমতি নেই।', 'Forbidden.');
    }
    return await sendUserAvatar(idCheck.data, res);
  } catch (err) {
    next(err);
  }
});

settingsRouter.delete('/settings/avatar', requireAuth, async (req, res, next) => {
  try {
    await prisma.userAvatar.deleteMany({ where: { userId: req.user!.id } });
    return res.status(200).json({ success: true, data: { removed: true } });
  } catch (err) {
    next(err);
  }
});
