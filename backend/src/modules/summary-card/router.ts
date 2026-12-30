import { Router } from 'express';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { notImplemented } from '../../shared/errors.js';

export const summaryCardRouter = Router();

// 46: Summary card (Admin gets 403)
summaryCardRouter.get('/patients/:id/summary-card', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('GET /api/v1/patients/:id/summary-card'));
