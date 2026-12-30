import { Router } from 'express';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { sendError } from '../../shared/errors.js';
import { z } from 'zod';
import {
  createBrandSchema,
  createGenericSchema,
  createInteractionSchema,
  previewHashSchema,
  resetPasswordSchema,
  simulateInteractionSchema,
  updateBrandSchema,
  updateGenericSchema,
  updateInteractionSchema,
  updateUserStatusSchema,
  uuidParamSchema,
} from './schemas.js';
import {
  createBrand,
  createGeneric,
  createInteraction,
  deleteInteraction,
  getAdminDataQuality,
  getAdminOverview,
  listAdminAuditLogs,
  listAdminJobs,
  listAdminUsers,
  listBrands,
  listGenerics,
  listInteractions,
  previewCompositionHash,
  resetUserPassword,
  retryAdminJob,
  retryAllFailedJobs,
  simulateInteractions,
  unlockUser,
  updateBrand,
  updateGeneric,
  updateInteraction,
  updateUserStatus,
} from './service.js';

export const adminRouter = Router();

adminRouter.use('/admin', requireAuth, requireRole('ADMIN'));

// 47-48: Admin Overview & Data Quality (privacy-safe aggregates only)
adminRouter.get('/admin/overview', async (_req, res, next) => {
  try {
    const data = await getAdminOverview();
    return res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/admin/data-quality', async (_req, res, next) => {
  try {
    const data = await getAdminDataQuality();
    return res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// 49-51: Generics
adminRouter.get('/admin/generics', async (_req, res, next) => {
  try {
    const items = await listGenerics();
    return res.json({ success: true, data: { items } });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/admin/generics', async (req, res, next) => {
  try {
    const parsed = createGenericSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'সঠিক জেনেরিক তথ্য দিন।', 'Invalid generic data.');
    }
    const data = await createGeneric(req.user!.id, parsed.data);
    return res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/admin/generics/:id', async (req, res, next) => {
  try {
    const params = uuidParamSchema.safeParse(req.params);
    const body = updateGenericSchema.safeParse(req.body);
    if (!params.success || !body.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'ভুল তথ্য দেওয়া হয়েছে।', 'Invalid request data.');
    }
    const data = await updateGeneric(req.user!.id, params.data.id, body.data);
    return res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// 52-55: Brands
adminRouter.get('/admin/brands', async (_req, res, next) => {
  try {
    const items = await listBrands();
    return res.json({ success: true, data: { items } });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/admin/brands/preview-hash', async (req, res, next) => {
  try {
    const parsed = previewHashSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'সঠিক উপাদান তথ্য দিন।', 'Invalid composition input.');
    }
    const data = await previewCompositionHash(parsed.data);
    return res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/admin/brands', async (req, res, next) => {
  try {
    const parsed = createBrandSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'সঠিক ব্র্যান্ড তথ্য দিন।', 'Invalid brand data.');
    }
    const data = await createBrand(req.user!.id, parsed.data);
    return res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/admin/brands/:id', async (req, res, next) => {
  try {
    const params = uuidParamSchema.safeParse(req.params);
    const body = updateBrandSchema.safeParse(req.body);
    if (!params.success || !body.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'ভুল ব্র্যান্ড তথ্য।', 'Invalid brand update data.');
    }
    const data = await updateBrand(req.user!.id, params.data.id, body.data);
    return res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// 56-60: Interactions
adminRouter.get('/admin/interactions', async (_req, res, next) => {
  try {
    const items = await listInteractions();
    return res.json({ success: true, data: { items } });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/admin/interactions/simulate', async (req, res, next) => {
  try {
    const parsed = simulateInteractionSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'কমপক্ষে ২টি জেনেরিক দিন।', 'Provide at least 2 generic IDs.');
    }
    const data = await simulateInteractions(parsed.data.generic_ids);
    return res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/admin/interactions', async (req, res, next) => {
  try {
    const parsed = createInteractionSchema.safeParse(req.body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || 'ভুল ইন্টারঅ্যাকশন তথ্য।';
      return sendError(res, 400, 'VALIDATION_ERROR', msg, 'Invalid interaction rule data.');
    }
    const data = await createInteraction(req.user!.id, parsed.data);
    return res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/admin/interactions/:id', async (req, res, next) => {
  try {
    const params = uuidParamSchema.safeParse(req.params);
    const body = updateInteractionSchema.safeParse(req.body);
    if (!params.success || !body.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'ভুল তথ্য দেওয়া হয়েছে।', 'Invalid interaction update data.');
    }
    const data = await updateInteraction(req.user!.id, params.data.id, body.data);
    return res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/admin/interactions/:id', async (req, res, next) => {
  try {
    const params = uuidParamSchema.safeParse(req.params);
    if (!params.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'সঠিক ID দিন।', 'Invalid ID.');
    }
    const data = await deleteInteraction(req.user!.id, params.data.id);
    return res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// 61-64: Users (privacy-safe)
adminRouter.get('/admin/users', async (_req, res, next) => {
  try {
    const items = await listAdminUsers();
    return res.json({ success: true, data: { items } });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/admin/users/:id/status', async (req, res, next) => {
  try {
    const params = uuidParamSchema.safeParse(req.params);
    const body = updateUserStatusSchema.safeParse(req.body);
    if (!params.success || !body.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'ভুল তথ্য দেওয়া হয়েছে।', 'Invalid status payload.');
    }
    const data = await updateUserStatus(req.user!.id, params.data.id, body.data.is_active);
    return res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/admin/users/:id/unlock', async (req, res, next) => {
  try {
    const params = uuidParamSchema.safeParse(req.params);
    if (!params.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'সঠিক ID দিন।', 'Invalid ID.');
    }
    const data = await unlockUser(req.user!.id, params.data.id);
    return res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/admin/users/:id/reset-password', async (req, res, next) => {
  try {
    const params = uuidParamSchema.safeParse(req.params);
    const body = resetPasswordSchema.safeParse(req.body);
    if (!params.success || !body.success) {
      const msg = body.success ? 'সঠিক ID দিন।' : body.error.issues[0]?.message || 'ভুল পাসওয়ার্ড।';
      return sendError(res, 400, 'VALIDATION_ERROR', msg, 'Invalid password reset payload.');
    }
    const data = await resetUserPassword(req.user!.id, params.data.id, body.data.temporary_password);
    return res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// 65-68: Jobs Queue, Retry, Bulk Retry & Audit Logs (privacy-safe whitelist)
const jobStatusQuerySchema = z.object({
  status: z.enum(['pending', 'processing', 'done', 'failed']).optional(),
});

adminRouter.get('/admin/jobs', async (req, res, next) => {
  try {
    const parsed = jobStatusQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'ভুল status ফিল্টার।', 'Invalid status filter.');
    }
    const items = await listAdminJobs(parsed.data.status);
    return res.json({ success: true, data: { items } });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/admin/jobs/retry-failed', async (req, res, next) => {
  try {
    const data = await retryAllFailedJobs(req.user!.id);
    return res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/admin/jobs/:id/retry', async (req, res, next) => {
  try {
    const params = uuidParamSchema.safeParse(req.params);
    if (!params.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'সঠিক job ID দিন।', 'Invalid job ID.');
    }
    const data = await retryAdminJob(req.user!.id, params.data.id);
    return res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/admin/audit-logs', async (_req, res, next) => {
  try {
    const items = await listAdminAuditLogs();
    return res.json({ success: true, data: { items } });
  } catch (err) {
    next(err);
  }
});
