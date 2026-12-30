import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { prisma, type UserRole } from '@carehub/db';
import { config } from './config.js';
import { sendError } from './errors.js';

export interface AuthUser {
  id: string;
  role: UserRole;
  name: string;
  phone: string;
  timezone: string;
  language: 'bn' | 'en';
  tokenVersion: number;
  mustChangePassword: boolean;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

interface JwtPayload {
  sub: string;
  tv: number;
  role: UserRole;
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) {
      return sendError(
        res,
        401,
        'UNAUTHORIZED',
        'অনুগ্রহ করে প্রথমে লগইন করুন।',
        'Please login first.',
      );
    }

    let payload: JwtPayload;
    try {
      payload = jwt.verify(token, config.jwtSecret) as JwtPayload;
    } catch {
      return sendError(
        res,
        401,
        'INVALID_TOKEN',
        'লগইন সেশন শেষ হয়ে গেছে। আবার লগইন করুন।',
        'Invalid or expired token. Please login again.',
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        role: true,
        name: true,
        phone: true,
        timezone: true,
        language: true,
        isActive: true,
        tokenVersion: true,
        mustChangePassword: true,
      },
    });

    if (!user || !user.isActive || user.tokenVersion !== payload.tv) {
      return sendError(
        res,
        401,
        'SESSION_REVOKED',
        'আপনার সেশন বাতিল করা হয়েছে। আবার লগইন করুন।',
        'Your session has been revoked. Please login again.',
      );
    }

    const fullPath = `${req.baseUrl}${req.path}`;
    const allowDuringPasswordReset =
      fullPath.endsWith('/auth/me') ||
      fullPath.endsWith('/auth/change-password') ||
      fullPath.endsWith('/auth/logout');

    if (user.mustChangePassword && !allowDuringPasswordReset) {
      return sendError(
        res,
        403,
        'MUST_CHANGE_PASSWORD',
        'কাজ চালিয়ে যেতে আগে পাসওয়ার্ড পরিবর্তন করুন।',
        'Password change is required before continuing.',
      );
    }

    req.user = {
      id: user.id,
      role: user.role,
      name: user.name,
      phone: user.phone,
      timezone: user.timezone,
      language: user.language,
      tokenVersion: user.tokenVersion,
      mustChangePassword: user.mustChangePassword,
    };

    next();
  } catch {
    return sendError(
      res,
      500,
      'AUTH_CHECK_FAILED',
      'অনুমোদন যাচাই করতে সমস্যা হয়েছে।',
      'Failed to verify authentication.',
    );
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return sendError(
        res,
        401,
        'UNAUTHORIZED',
        'অনুগ্রহ করে প্রথমে লগইন করুন।',
        'Please login first.',
      );
    }
    if (!allowedRoles.includes(req.user.role)) {
      return sendError(
        res,
        403,
        'FORBIDDEN',
        'এই কাজের অনুমতি আপনার নেই।',
        'You do not have permission for this action.',
      );
    }
    next();
  };
}
