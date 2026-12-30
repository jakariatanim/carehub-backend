import { Router } from 'express';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { notImplemented } from '../../shared/errors.js';

export const dosesRouter = Router();

// 35-38: Doses (Admin gets 403)
dosesRouter.get('/patients/:id/doses/today', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('GET /api/v1/patients/:id/doses/today'));
dosesRouter.patch('/doses/:id/status', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('PATCH /api/v1/doses/:id/status'));
dosesRouter.post('/doses/prn', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('POST /api/v1/doses/prn'));
dosesRouter.get('/patients/:id/doses/history', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('GET /api/v1/patients/:id/doses/history'));
