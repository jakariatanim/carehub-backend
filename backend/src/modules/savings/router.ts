import { Router } from 'express';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { notImplemented } from '../../shared/errors.js';

export const savingsRouter = Router();

// 23: Savings summary (Admin gets 403)
savingsRouter.get('/patients/:id/savings-summary', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('GET /api/v1/patients/:id/savings-summary'));
