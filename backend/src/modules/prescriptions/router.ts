import { Router } from 'express';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { notImplemented } from '../../shared/errors.js';

export const prescriptionsRouter = Router();

// 25-29: Prescriptions & images (Admin gets 403)
prescriptionsRouter.post('/prescriptions', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('POST /api/v1/prescriptions'));
prescriptionsRouter.get('/prescriptions', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('GET /api/v1/prescriptions'));
prescriptionsRouter.patch('/prescriptions/:id', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('PATCH /api/v1/prescriptions/:id'));
prescriptionsRouter.post('/prescriptions/:id/image', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('POST /api/v1/prescriptions/:id/image'));
prescriptionsRouter.get('/prescriptions/:id/image', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('GET /api/v1/prescriptions/:id/image'));
