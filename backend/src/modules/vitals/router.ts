import { Router } from 'express';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { notImplemented } from '../../shared/errors.js';

export const vitalsRouter = Router();

// 39-40: Vitals (Admin gets 403)
vitalsRouter.post('/patients/:id/vitals', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('POST /api/v1/patients/:id/vitals'));
vitalsRouter.get('/patients/:id/vitals', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('GET /api/v1/patients/:id/vitals'));
