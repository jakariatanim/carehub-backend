import { Router } from 'express';
import { notImplemented } from '../../shared/errors.js';

export const sseRouter = Router();

// 8: SSE stream (?token=...)
sseRouter.get('/events', notImplemented('GET /api/v1/events'));
