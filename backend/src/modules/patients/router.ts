import { Router } from 'express';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { notImplemented } from '../../shared/errors.js';

export const patientsRouter = Router();

// 11-12: Assisted patient creation & PIN reset
patientsRouter.post(
  '/patients/assisted-create',
  requireAuth,
  requireRole('CAREGIVER'),
  notImplemented('POST /api/v1/patients/assisted-create'),
);
patientsRouter.patch(
  '/patients/:id/reset-pin',
  requireAuth,
  requireRole('CAREGIVER'),
  notImplemented('PATCH /api/v1/patients/:id/reset-pin'),
);
