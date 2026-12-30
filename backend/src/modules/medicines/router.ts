import { Router } from 'express';
import { requireAuth } from '../../shared/auth.js';
import { notImplemented } from '../../shared/errors.js';

export const medicinesRouter = Router();

// 21-22: Medicines search & alternatives
medicinesRouter.get('/medicines/search', requireAuth, notImplemented('GET /api/v1/medicines/search'));
medicinesRouter.get('/medicines/:brandId/alternatives', requireAuth, notImplemented('GET /api/v1/medicines/:brandId/alternatives'));
