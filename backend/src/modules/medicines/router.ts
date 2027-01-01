import { Router } from 'express';
import { requireAuth } from '../../shared/auth.js';
import { sendError } from '../../shared/errors.js';
import {
  alternativesParamsSchema,
  alternativesQuerySchema,
  searchQuerySchema,
} from './schemas.js';
import { getBrandAlternatives, searchMedicines } from './service.js';

export const medicinesRouter = Router();

// 21: GET /api/v1/medicines/search?q=
medicinesRouter.get('/medicines/search', requireAuth, async (req, res, next) => {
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

// 22: GET /api/v1/medicines/:brandId/alternatives?weeklyUnits=
medicinesRouter.get('/medicines/:brandId/alternatives', requireAuth, async (req, res, next) => {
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
