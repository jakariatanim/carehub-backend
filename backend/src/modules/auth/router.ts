import { Router } from 'express';
import { requireAuth } from '../../shared/auth.js';
import { notImplemented } from '../../shared/errors.js';

export const authRouter = Router();

// 2-7: Auth endpoints
authRouter.post('/auth/register', notImplemented('POST /api/v1/auth/register'));
authRouter.post('/auth/login', notImplemented('POST /api/v1/auth/login'));
authRouter.post('/auth/logout', requireAuth, notImplemented('POST /api/v1/auth/logout'));
authRouter.get('/auth/me', requireAuth, notImplemented('GET /api/v1/auth/me'));
authRouter.patch('/auth/change-password', requireAuth, notImplemented('PATCH /api/v1/auth/change-password'));
authRouter.post('/auth/sse-token', requireAuth, notImplemented('POST /api/v1/auth/sse-token'));
