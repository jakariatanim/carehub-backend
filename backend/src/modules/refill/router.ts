import { Router } from 'express';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { notImplemented } from '../../shared/errors.js';

export const refillRouter = Router();

// 24: Refill list (Admin gets 403)
refillRouter.get('/patients/:id/refill-list', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('GET /api/v1/patients/:id/refill-list'));
