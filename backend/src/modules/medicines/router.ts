import { Router, type NextFunction, type Request, type Response } from 'express';
import { sendError } from '../../shared/errors.js';
import {
  alternativesParamsSchema,
  alternativesQuerySchema,
  searchQuerySchema,
} from './schemas.js';
import { getBrandAlternatives, searchMedicines } from './service.js';

export const medicinesRouter = Router();

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 120;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function publicMedicinesRateLimit(req: Request, res: Response, next: NextFunction) {
  if (process.env.VITEST || process.env.NODE_ENV === 'test') {
    return next();
  }
  const now = Date.now();
  const key = req.ip || 'unknown';
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets) {
      if (v.resetAt <= now) rateBuckets.delete(k);
    }
  }
  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return next();
  }
  if (existing.count >= RATE_MAX_REQUESTS) {
    return sendError(
      res,
      429,
      'RATE_LIMITED',
      'অনেক বেশি অনুরোধ পাঠানো হয়েছে। ১ মিনিট পর আবার চেষ্টা করুন।',
      'Too many requests. Please try again in a minute.',
    );
  }
  existing.count += 1;
  return next();
}

// 21: GET /api/v1/medicines/search?q= (public, rate-limited)
medicinesRouter.get('/medicines/search', publicMedicinesRateLimit, async (req, res, next) => {
  try {
    const parsed = searchQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || 'ভুল সার্চ প্যারামিটার।';
      return sendError(res, 400, 'VALIDATION_ERROR', msg, 'Invalid search query parameters.');
    }

    const data = await searchMedicines(parsed.data.q, parsed.data.limit, parsed.data.category);
    return res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// 22: GET /api/v1/medicines/:brandId/alternatives?weeklyUnits= (public, rate-limited)
medicinesRouter.get(
  '/medicines/:brandId/alternatives',
  publicMedicinesRateLimit,
  async (req, res, next) => {
  try {
    const params = alternativesParamsSchema.safeParse(req.params);
    if (!params.success) {
      const msg = params.error.issues[0]?.message || 'সঠিক medicine ID দিন।';
      return sendError(res, 400, 'VALIDATION_ERROR', msg, 'Invalid brandId parameter.');
    }

    const query = alternativesQuerySchema.safeParse(req.query);
    if (!query.success) {
      const msg = query.error.issues[0]?.message || 'ভুল weeklyUnits মান।';
      return sendError(res, 400, 'VALIDATION_ERROR', msg, 'Invalid weeklyUnits parameter.');
    }

    const data = await getBrandAlternatives(params.data.brandId, query.data.weeklyUnits);
    return res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});
