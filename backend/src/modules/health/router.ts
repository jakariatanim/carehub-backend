import { Router } from 'express';
import { prisma } from '@carehub/db';
import { sendError } from '../../shared/errors.js';

export const healthRouter = Router();

// 1. GET /api/v1/health (supports ?probe=live)
healthRouter.get('/health', async (req, res) => {
  if (req.query.probe === 'live') {
    return res.status(200).json({ success: true, status: 'alive' });
  }

  try {
    await prisma.$queryRaw`SELECT 1`;
    const hb = await prisma.workerHeartbeat.findFirst({
      orderBy: { lastHeartbeatAt: 'desc' },
    });
    const ageMs = hb ? Date.now() - hb.lastHeartbeatAt.getTime() : null;
    const isStale = ageMs === null || ageMs > 5 * 60 * 1000;

    if (isStale) {
      return res.status(503).json({
        success: false,
        status: 'degraded',
        db: 'ok',
        workerHeartbeatAgeSeconds: ageMs === null ? null : Math.floor(ageMs / 1000),
      });
    }

    return res.status(200).json({
      success: true,
      status: 'ok',
      db: 'ok',
      workerHeartbeatAgeSeconds: Math.floor(ageMs / 1000),
    });
  } catch {
    return sendError(
      res,
      503,
      'SERVICE_UNAVAILABLE',
      'ডেটাবেস সংযোগ পাওয়া যাচ্ছে না।',
      'Database connection unavailable.',
    );
  }
});
