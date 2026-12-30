import { Router } from 'express';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { notImplemented } from '../../shared/errors.js';

export const allergiesRouter = Router();

// 18-20: Patient allergies (Admin gets 403)
allergiesRouter.get('/patients/:id/allergies', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('GET /api/v1/patients/:id/allergies'));
allergiesRouter.post('/patients/:id/allergies', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('POST /api/v1/patients/:id/allergies'));
allergiesRouter.delete('/patients/:id/allergies/:allergyId', requireAuth, requireRole('PATIENT', 'CAREGIVER'), notImplemented('DELETE /api/v1/patients/:id/allergies/:allergyId'));
