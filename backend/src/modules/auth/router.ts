import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma, type UserRole } from '@carehub/db';
import { requireAuth } from '../../shared/auth.js';
import { config } from '../../shared/config.js';
import { sendError } from '../../shared/errors.js';
import { changePasswordSchema, loginSchema, normalizePhone, registerSchema } from './validation.js';
import { checkRateLimit, clearRateLimit } from './rate-limit.js';
import { issueSseToken } from './sse-tokens.js';

export const authRouter = Router();

const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const BCRYPT_ROUNDS = 10;

const safeUserSelect = {
  id: true,
  name: true,
  phone: true,
  email: true,
  role: true,
  timezone: true,
  language: true,
  isActive: true,
  mustChangePassword: true,
  tokenVersion: true,
  consentVersion: true,
  birthYear: true,
  bloodGroup: true,
  alarmSound: true,
  defaultMealTimes: true,
  emergencyContactPhone: true,
  missedAlertAfterMinutes: true,
  defaultRefillThresholdDays: true,
  reduceMotion: true,
  createdAt: true,
} as const;

function signToken(user: { id: string; role: UserRole; tokenVersion: number }) {
  return jwt.sign(
    { sub: user.id, role: user.role, tv: user.tokenVersion },
    config.jwtSecret,
    { expiresIn: config.jwtTtl as jwt.SignOptions['expiresIn'] },
  );
}

// 2. POST /api/v1/auth/register
authRouter.post('/auth/register', async (req, res, next) => {
  try {
    const ip = req.ip || 'unknown';
    const rl = await checkRateLimit(`register:${ip}`, 15);
    if (!rl.allowed) {
      return sendError(
        res,
        429,
        'RATE_LIMITED',
        'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
        'Too many registration attempts. Please try again later.',
      );
    }

    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || 'তথ্য সঠিক নয়';
      return sendError(res, 400, 'VALIDATION_ERROR', msg, 'Invalid registration input.');
    }

    const phone = normalizePhone(parsed.data.phone);
    if (!phone) {
      return sendError(
        res,
        400,
        'INVALID_PHONE',
        'সঠিক মোবাইল নম্বর দিন (যেমন 017XXXXXXXX বা +88017XXXXXXXX)।',
        'Provide a valid E.164 or Bangladesh phone number.',
      );
    }

    const email = parsed.data.email ? parsed.data.email.toLowerCase() : null;

    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ phone }, ...(email ? [{ email }] : [])],
      },
      select: { id: true, phone: true, email: true },
    });

    if (existing) {
      return sendError(
        res,
        409,
        'USER_EXISTS',
        'এই ফোন নম্বর বা ইমেইল দিয়ে আগেই অ্যাকাউন্ট খোলা আছে।',
        'An account with this phone number or email already exists.',
      );
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, BCRYPT_ROUNDS);
    const user = await prisma.user.create({
      data: {
        name: parsed.data.name,
        phone,
        email,
        passwordHash,
        role: parsed.data.role,
        timezone: parsed.data.timezone,
        language: parsed.data.language,
        consentVersion: parsed.data.consentVersion,
        consentAcceptedAt: new Date(),
      },
      select: safeUserSelect,
    });

    const token = signToken(user);
    return res.status(201).json({ success: true, data: { token, user } });
  } catch (err) {
    next(err);
  }
});

// 3. POST /api/v1/auth/login
authRouter.post('/auth/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(
        res,
        400,
        'VALIDATION_ERROR',
        'ফোন/ইমেইল ও পাসওয়ার্ড দিন।',
        'Please provide phone/email and password.',
      );
    }

    const rawId = parsed.data.identifier.trim();
    const isEmail = rawId.includes('@');
    const normalizedPhone = isEmail ? null : normalizePhone(rawId);
    const normalizedKey = isEmail ? rawId.toLowerCase() : normalizedPhone || rawId;
    const ip = req.ip || 'unknown';

    const rl = await checkRateLimit(`login:${ip}:${normalizedKey}`, 10);
    if (!rl.allowed) {
      return sendError(
        res,
        429,
        'RATE_LIMITED',
        'অনেকবার ভুল চেষ্টা করা হয়েছে। ১৫ মিনিট পর আবার চেষ্টা করুন।',
        'Too many login attempts. Please try again in 15 minutes.',
      );
    }

    const user = await prisma.user.findFirst({
      where: isEmail
        ? { email: rawId.toLowerCase() }
        : { phone: normalizedPhone ?? rawId },
    });

    if (!user) {
      return sendError(
        res,
        401,
        'INVALID_CREDENTIALS',
        'ফোন/ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।',
        'Invalid phone/email or password.',
      );
    }

    if (!user.isActive) {
      return sendError(
        res,
        403,
        'ACCOUNT_DISABLED',
        'এই অ্যাকাউন্টটি বন্ধ করা হয়েছে। অ্যাডমিনের সাথে যোগাযোগ করুন।',
        'This account has been deactivated.',
      );
    }

    const now = new Date();
    if (user.lockedUntil && user.lockedUntil > now) {
      return sendError(
        res,
        423,
        'ACCOUNT_LOCKED',
        'অনেকবার ভুল পাসওয়ার্ড দেওয়ায় অ্যাকাউন্টটি ১৫ মিনিটের জন্য লক করা হয়েছে।',
        'Account is temporarily locked due to too many failed login attempts.',
      );
    }

    const match = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!match) {
      const nextFails = user.failedLoginCount + 1;
      const shouldLock = nextFails >= MAX_FAILED_LOGINS;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginCount: nextFails,
          lockedUntil: shouldLock ? new Date(now.getTime() + LOCKOUT_MS) : null,
        },
      });
      return sendError(
        res,
        shouldLock ? 423 : 401,
        shouldLock ? 'ACCOUNT_LOCKED' : 'INVALID_CREDENTIALS',
        shouldLock
          ? '৫ বার ভুল পাসওয়ার্ড দেওয়ায় অ্যাকাউন্টটি ১৫ মিনিটের জন্য লক করা হয়েছে।'
          : 'ফোন/ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।',
        shouldLock
          ? 'Account locked for 15 minutes after 5 failed attempts.'
          : 'Invalid phone/email or password.',
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginCount: 0,
        lockedUntil: null,
      },
    });
    await clearRateLimit(`login:${ip}:${normalizedKey}`);

    const safeUser = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: safeUserSelect,
    });
    const token = signToken(safeUser);
    return res.status(200).json({ success: true, data: { token, user: safeUser } });
  } catch (err) {
    next(err);
  }
});

// 4. POST /api/v1/auth/logout
authRouter.post('/auth/logout', requireAuth, async (req, res, next) => {
  try {
    await prisma.user.update({
      where: { id: req.user!.id },
      data: { tokenVersion: { increment: 1 } },
    });
    return res.status(200).json({ success: true });
  } catch (err) {
    next(err);
  }
});

// 5. GET /api/v1/auth/me (allowed even if mustChangePassword = true)
authRouter.get('/auth/me', requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: safeUserSelect,
    });
    if (!user) {
      return sendError(res, 404, 'USER_NOT_FOUND', 'ব্যবহারকারী পাওয়া যায়নি।', 'User not found.');
    }
    return res.status(200).json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
});

// 6. PATCH /api/v1/auth/change-password
authRouter.patch('/auth/change-password', requireAuth, async (req, res, next) => {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || 'পাসওয়ার্ড তথ্য সঠিক নয়';
      return sendError(res, 400, 'VALIDATION_ERROR', msg, 'Invalid password change input.');
    }

    const existing = await prisma.user.findUniqueOrThrow({
      where: { id: req.user!.id },
      select: { id: true, passwordHash: true },
    });

    const match = await bcrypt.compare(parsed.data.currentPassword, existing.passwordHash);
    if (!match) {
      return sendError(
        res,
        401,
        'WRONG_CURRENT_PASSWORD',
        'বর্তমান পাসওয়ার্ড সঠিক নয়।',
        'Current password is incorrect.',
      );
    }

    if (parsed.data.currentPassword === parsed.data.newPassword) {
      return sendError(
        res,
        400,
        'SAME_PASSWORD',
        'নতুন পাসওয়ার্ড বর্তমান পাসওয়ার্ডের চেয়ে আলাদা হতে হবে।',
        'New password must be different from current password.',
      );
    }

    const passwordHash = await bcrypt.hash(parsed.data.newPassword, BCRYPT_ROUNDS);
    const updated = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        passwordHash,
        mustChangePassword: false,
        tokenVersion: { increment: 1 },
      },
      select: safeUserSelect,
    });

    const token = signToken(updated);
    return res.status(200).json({ success: true, data: { token, user: updated } });
  } catch (err) {
    next(err);
  }
});

// 7. POST /api/v1/auth/sse-token
authRouter.post('/auth/sse-token', requireAuth, (req, res) => {
  const issued = issueSseToken(req.user!.id);
  return res.status(200).json({ success: true, data: issued });
});
