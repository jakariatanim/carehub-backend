import { Router } from 'express';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { notImplemented } from '../../shared/errors.js';

export const linksRouter = Router();

// 13-17: Invites & caregiver links
linksRouter.post('/invites/generate', requireAuth, requireRole('PATIENT'), notImplemented('POST /api/v1/invites/generate'));
linksRouter.post('/invites/redeem', requireAuth, requireRole('CAREGIVER'), notImplemented('POST /api/v1/invites/redeem'));
linksRouter.get('/links', requireAuth, notImplemented('GET /api/v1/links'));
linksRouter.patch('/links/:id', requireAuth, requireRole('PATIENT'), notImplemented('PATCH /api/v1/links/:id'));
linksRouter.delete('/links/:id', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('DELETE /api/v1/links/:id'));
