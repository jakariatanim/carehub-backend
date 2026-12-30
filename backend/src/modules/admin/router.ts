import { Router } from 'express';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { notImplemented } from '../../shared/errors.js';

export const adminRouter = Router();

adminRouter.use('/admin', requireAuth, requireRole('ADMIN'));

// 47-68: Admin Ops (22 endpoints, privacy-safe)
adminRouter.get('/admin/overview', notImplemented('GET /api/v1/admin/overview'));
adminRouter.get('/admin/data-quality', notImplemented('GET /api/v1/admin/data-quality'));

adminRouter.get('/admin/generics', notImplemented('GET /api/v1/admin/generics'));
adminRouter.post('/admin/generics', notImplemented('POST /api/v1/admin/generics'));
adminRouter.patch('/admin/generics/:id', notImplemented('PATCH /api/v1/admin/generics/:id'));

adminRouter.get('/admin/brands', notImplemented('GET /api/v1/admin/brands'));
adminRouter.post('/admin/brands', notImplemented('POST /api/v1/admin/brands'));
adminRouter.patch('/admin/brands/:id', notImplemented('PATCH /api/v1/admin/brands/:id'));
adminRouter.post('/admin/brands/preview-hash', notImplemented('POST /api/v1/admin/brands/preview-hash'));

adminRouter.get('/admin/interactions', notImplemented('GET /api/v1/admin/interactions'));
adminRouter.post('/admin/interactions', notImplemented('POST /api/v1/admin/interactions'));
adminRouter.patch('/admin/interactions/:id', notImplemented('PATCH /api/v1/admin/interactions/:id'));
adminRouter.delete('/admin/interactions/:id', notImplemented('DELETE /api/v1/admin/interactions/:id'));
adminRouter.post('/admin/interactions/simulate', notImplemented('POST /api/v1/admin/interactions/simulate'));

adminRouter.get('/admin/users', notImplemented('GET /api/v1/admin/users'));
adminRouter.patch('/admin/users/:id/status', notImplemented('PATCH /api/v1/admin/users/:id/status'));
adminRouter.patch('/admin/users/:id/unlock', notImplemented('PATCH /api/v1/admin/users/:id/unlock'));
adminRouter.post('/admin/users/:id/reset-password', notImplemented('POST /api/v1/admin/users/:id/reset-password'));

adminRouter.get('/admin/jobs', notImplemented('GET /api/v1/admin/jobs'));
adminRouter.post('/admin/jobs/:id/retry', notImplemented('POST /api/v1/admin/jobs/:id/retry'));
adminRouter.post('/admin/jobs/retry-failed', notImplemented('POST /api/v1/admin/jobs/retry-failed'));

adminRouter.get('/admin/audit-logs', notImplemented('GET /api/v1/admin/audit-logs'));
