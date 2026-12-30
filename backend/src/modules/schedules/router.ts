import { Router } from 'express';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { notImplemented } from '../../shared/errors.js';

export const schedulesRouter = Router();

// 30-34: Schedules (Admin gets 403)
schedulesRouter.get('/patients/:id/schedules', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('GET /api/v1/patients/:id/schedules'));
schedulesRouter.post('/schedules', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('POST /api/v1/schedules'));
schedulesRouter.patch('/schedules/:id', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('PATCH /api/v1/schedules/:id'));
schedulesRouter.post('/schedules/:id/switch-brand', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('POST /api/v1/schedules/:id/switch-brand'));
schedulesRouter.patch('/schedules/:id/restock', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('PATCH /api/v1/schedules/:id/restock'));
