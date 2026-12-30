import { createHash } from 'node:crypto';
import { prisma } from '@carehub/db';

const DEFAULT_WINDOW_MS = 15 * 60 * 1000;

export function hashRateLimitKey(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

export async function checkRateLimit(
  rawKey: string,
  maxAttempts: number,
  windowMs: number = DEFAULT_WINDOW_MS,
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const keyHash = hashRateLimitKey(rawKey);
  const now = new Date();
  const existing = await prisma.rateLimit.findUnique({ where: { keyHash } });

  if (!existing) {
    await prisma.rateLimit.create({
      data: {
        keyHash,
        windowStart: now,
        attemptCount: 1,
      },
    });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.blockedUntil && existing.blockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((existing.blockedUntil.getTime() - now.getTime()) / 1000),
    };
  }

  if (now.getTime() - existing.windowStart.getTime() > windowMs) {
    await prisma.rateLimit.update({
      where: { keyHash },
      data: {
        windowStart: now,
        attemptCount: 1,
        blockedUntil: null,
      },
    });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  const nextCount = existing.attemptCount + 1;
  if (nextCount > maxAttempts) {
    const blockedUntil = new Date(now.getTime() + windowMs);
    await prisma.rateLimit.update({
      where: { keyHash },
      data: {
        attemptCount: nextCount,
        blockedUntil,
      },
    });
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }

  await prisma.rateLimit.update({
    where: { keyHash },
    data: { attemptCount: nextCount },
  });
  return { allowed: true, retryAfterSeconds: 0 };
}

export async function clearRateLimit(rawKey: string): Promise<void> {
  const keyHash = hashRateLimitKey(rawKey);
  await prisma.rateLimit.deleteMany({ where: { keyHash } });
}
