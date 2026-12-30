import { Router } from 'express';
import { requireAuth } from '../../shared/auth.js';
import { notImplemented } from '../../shared/errors.js';

export const settingsRouter = Router();

// 9-10: Settings
settingsRouter.get('/settings', requireAuth, notImplemented('GET /api/v1/settings'));
settingsRouter.patch('/settings', requireAuth, notImplemented('PATCH /api/v1/settings'));
