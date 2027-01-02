import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@carehub/db';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { sendError } from '../../shared/errors.js';
import { assertPatientReadAccess } from '../savings/access.js';
import {
  getPublicPushConfig,
  pushSubscribeSchema,
  pushUnsubscribeSchema,
} from './push.js';

export const alertsRouter = Router();

const uuidParamSchema = z.object({
  id: z.string().uuid('সঠিক ID দিন।'),
});

const alertsQuerySchema = z.object({
  unreadOnly: z
    .union([z.string(), z.boolean()])
    .optional()
    .transform((v) => v === true || v === 'true' || v === '1'),
});

const resolveBodySchema = z.object({
  note: z.string().trim().max(300).optional(),
});

function serializeAlert(a: {
  id: string;
  patientId: string;
  doseLogId: string | null;
  scheduleId: string | null;
  secondaryScheduleId: string | null;
  type: string;
  severity: string;
  titleBn: string;
  titleEn: string;
  messageBn: string;
  messageEn: string;
  isRead: boolean;
  acknowledgedAt: Date | null;
  resolvedAt: Date | null;
  resolvedNote: string | null;
  createdAt: Date;
}) {
  return {
    id: a.id,
    patient_id: a.patientId,
    dose_log_id: a.doseLogId,
    schedule_id: a.scheduleId,
    secondary_schedule_id: a.secondaryScheduleId,
    type: a.type,
    severity: a.severity,
    title_bn: a.titleBn,
    title_en: a.titleEn,
    message_bn: a.messageBn,
    message_en: a.messageEn,
    is_read: a.isRead,
    acknowledged_at: a.acknowledgedAt ? a.acknowledgedAt.toISOString() : null,
    resolved_at: a.resolvedAt ? a.resolvedAt.toISOString() : null,
    resolved_note: a.resolvedNote,
    created_at: a.createdAt.toISOString(),
  };
}

// 41: GET /api/v1/interaction-jobs/:id (Admin gets 403)
alertsRouter.get(
  '/interaction-jobs/:id',
  requireAuth,
  requireRole('PATIENT', 'CAREGIVER'),
  async (req, res, next) => {
    try {
      const parsed = uuidParamSchema.safeParse(req.params);
      if (!parsed.success) {
        return sendError(res, 400, 'VALIDATION_ERROR', 'সঠিক job ID দিন।', 'Invalid job ID.');
      }

      const job = await prisma.interactionCheckJob.findUnique({
        where: { id: parsed.data.id },
        select: {
          id: true,
          patientId: true,
          scheduleId: true,
          prescriptionId: true,
          trigger: true,
          status: true,
          attempts: true,
          durationMs: true,
          resultJson: true,
          lastError: true,
          processedAt: true,
          createdAt: true,
        },
      });

      if (!job) {
        return sendError(res, 404, 'JOB_NOT_FOUND', 'চেক জব পাওয়া যায়নি।', 'Interaction job not found.');
      }

      // Resolve owning patient from DB row, then enforce RBAC/IDOR
      await assertPatientReadAccess(req.user!, job.patientId);

      return res.json({
        success: true,
        data: {
          id: job.id,
          patient_id: job.patientId,
          schedule_id: job.scheduleId,
          prescription_id: job.prescriptionId,
          trigger: job.trigger,
          status: job.status,
          attempts: job.attempts,
          duration_ms: job.durationMs,
          result_json: job.resultJson,
          last_error: job.lastError,
          processed_at: job.processedAt ? job.processedAt.toISOString() : null,
          created_at: job.createdAt.toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// 42: GET /api/v1/alerts?unreadOnly= (revoked links hide old patient alerts)
alertsRouter.get('/alerts', requireAuth, async (req, res, next) => {
  try {
    const query = alertsQuerySchema.safeParse(req.query);
    if (!query.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'ভুল প্যারামিটার।', 'Invalid query parameters.');
    }

    const user = req.user!;
    let revokedFilter = {};

    if (user.role === 'CAREGIVER') {
      const approved = await prisma.caregiverLink.findMany({
        where: { caregiverId: user.id, status: 'approved' },
        select: { patientId: true },
      });
      const allowedPatientIds = approved.map((l) => l.patientId);
      revokedFilter = {
        OR: [
          { patientId: user.id },
          { type: { in: ['SECURITY_NOTICE', 'SYSTEM'] } },
          ...(allowedPatientIds.length > 0 ? [{ patientId: { in: allowedPatientIds } }] : []),
        ],
      };
    }

    const baseWhere = {
      recipientId: user.id,
      ...revokedFilter,
    };

    const [rows, unreadCount] = await Promise.all([
      prisma.alert.findMany({
        where: {
          ...baseWhere,
          ...(query.data.unreadOnly ? { isRead: false } : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.alert.count({
        where: {
          ...baseWhere,
          isRead: false,
        },
      }),
    ]);

    return res.json({
      success: true,
      data: {
        items: rows.map(serializeAlert),
        unread_count: unreadCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

// 43: PATCH /api/v1/alerts/read-all
alertsRouter.patch('/alerts/read-all', requireAuth, async (req, res, next) => {
  try {
    const result = await prisma.alert.updateMany({
      where: { recipientId: req.user!.id, isRead: false },
      data: { isRead: true },
    });
    return res.json({ success: true, data: { updated: result.count } });
  } catch (err) {
    next(err);
  }
});

// 44: PATCH /api/v1/alerts/:id/acknowledge
alertsRouter.patch('/alerts/:id/acknowledge', requireAuth, async (req, res, next) => {
  try {
    const parsed = uuidParamSchema.safeParse(req.params);
    if (!parsed.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'সঠিক alert ID দিন।', 'Invalid alert ID.');
    }

    const alert = await prisma.alert.findUnique({ where: { id: parsed.data.id } });
    if (!alert) {
      return sendError(res, 404, 'ALERT_NOT_FOUND', 'অ্যালার্ট পাওয়া যায়নি।', 'Alert not found.');
    }
    if (alert.recipientId !== req.user!.id) {
      return sendError(res, 403, 'FORBIDDEN', 'এই অ্যালার্টে আপনার অনুমতি নেই।', 'Forbidden.');
    }

    const updated = await prisma.alert.update({
      where: { id: alert.id },
      data: { isRead: true, acknowledgedAt: alert.acknowledgedAt ?? new Date() },
    });

    return res.json({ success: true, data: serializeAlert(updated) });
  } catch (err) {
    next(err);
  }
});

// 45: PATCH /api/v1/alerts/:id/resolve
alertsRouter.patch('/alerts/:id/resolve', requireAuth, async (req, res, next) => {
  try {
    const parsed = uuidParamSchema.safeParse(req.params);
    const body = resolveBodySchema.safeParse(req.body ?? {});
    if (!parsed.success || !body.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'ভুল তথ্য দেওয়া হয়েছে।', 'Invalid request data.');
    }

    const alert = await prisma.alert.findUnique({ where: { id: parsed.data.id } });
    if (!alert) {
      return sendError(res, 404, 'ALERT_NOT_FOUND', 'অ্যালার্ট পাওয়া যায়নি।', 'Alert not found.');
    }
    if (alert.recipientId !== req.user!.id) {
      return sendError(res, 403, 'FORBIDDEN', 'এই অ্যালার্টে আপনার অনুমতি নেই।', 'Forbidden.');
    }

    const updated = await prisma.alert.update({
      where: { id: alert.id },
      data: {
        isRead: true,
        acknowledgedAt: alert.acknowledgedAt ?? new Date(),
        resolvedAt: alert.resolvedAt ?? new Date(),
        resolvedNote: body.data.note ?? alert.resolvedNote ?? 'resolved_by_user',
      },
    });

    return res.json({ success: true, data: serializeAlert(updated) });
  } catch (err) {
    next(err);
  }
});

// Push notifications: GET /api/v1/push/public-key
alertsRouter.get('/push/public-key', requireAuth, (_req, res) => {
  return res.json({
    success: true,
    data: getPublicPushConfig(),
  });
});

// Push notifications: POST /api/v1/push/subscribe
alertsRouter.post('/push/subscribe', requireAuth, async (req, res, next) => {
  try {
    const parsed = pushSubscribeSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return sendError(
        res,
        400,
        'VALIDATION_ERROR',
        'সঠিক নোটিফিকেশন সাবস্ক্রিপশন তথ্য দিন।',
        'Invalid push subscription payload.',
      );
    }

    const userId = req.user!.id;
    const { endpoint, keys, userAgent } = parsed.data;
    const resolvedUa = userAgent ?? (typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 512) : null);

    const subscription = await prisma.pushSubscription.upsert({
      where: { endpoint },
      update: {
        userId,
        p256dh: keys.p256dh,
        auth: keys.auth,
        userAgent: resolvedUa,
      },
      create: {
        userId,
        endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
        userAgent: resolvedUa,
      },
      select: {
        id: true,
        endpoint: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return res.status(201).json({
      success: true,
      data: {
        id: subscription.id,
        endpoint: subscription.endpoint,
        created_at: subscription.createdAt.toISOString(),
        updated_at: subscription.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
});

// Push notifications: DELETE /api/v1/push/unsubscribe
alertsRouter.delete('/push/unsubscribe', requireAuth, async (req, res, next) => {
  try {
    const parsed = pushUnsubscribeSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return sendError(
        res,
        400,
        'VALIDATION_ERROR',
        'সঠিক endpoint দিন।',
        'Invalid push unsubscribe payload.',
      );
    }

    const result = await prisma.pushSubscription.deleteMany({
      where: {
        endpoint: parsed.data.endpoint,
        userId: req.user!.id,
      },
    });

    return res.json({
      success: true,
      data: {
        removed: result.count,
      },
    });
  } catch (err) {
    next(err);
  }
});
