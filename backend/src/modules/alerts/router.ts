import { Router } from 'express';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { notImplemented } from '../../shared/errors.js';

export const alertsRouter = Router();

// 41: Interaction job status (Admin gets 403)
alertsRouter.get('/interaction-jobs/:id', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('GET /api/v1/interaction-jobs/:id'));

// 42-45: Alerts (own alerts for any authenticated user)
alertsRouter.get('/alerts', requireAuth, notImplemented('GET /api/v1/alerts'));
alertsRouter.patch('/alerts/read-all', requireAuth, notImplemented('PATCH /api/v1/alerts/read-all'));
alertsRouter.patch('/alerts/:id/acknowledge', requireAuth, notImplemented('PATCH /api/v1/alerts/:id/acknowledge'));
alertsRouter.patch('/alerts/:id/resolve', requireAuth, notImplemented('PATCH /api/v1/alerts/:id/resolve'));
