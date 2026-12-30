import { prisma } from '@carehub/db';

const ONE_HOUR_MS = 60 * 60 * 1000;

/**
 * Cleans expired rate_limits rows safely.
 * (sse-token cleanup runs inside the API process per AUDIT_FIXES.md.)
 */
export async function runCleanup(now: Date = new Date()): Promise<{ deletedRateLimits: number }> {
  const oneHourAgo = new Date(now.getTime() - ONE_HOUR_MS);
  const result = await prisma.rateLimit.deleteMany({
    where: {
      OR: [
        { blockedUntil: { lt: now } },
        { blockedUntil: null, windowStart: { lt: oneHourAgo } },
      ],
    },
  });
  return { deletedRateLimits: result.count };
}
