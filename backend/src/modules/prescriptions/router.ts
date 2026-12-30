import { Router, raw } from 'express';
import { z } from 'zod';
import { prisma, PrescriptionStatus } from '@carehub/db';
import { requireAuth, requireRole } from '../../shared/auth.js';
import { sendError } from '../../shared/errors.js';

export const prescriptionsRouter = Router();

const MAX_IMAGE_BYTES = 500 * 1024; // 500KB strict server limit

const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'তারিখ YYYY-MM-DD ফরম্যাটে দিন।');

const createPrescriptionSchema = z.object({
  patientId: z.string().uuid('সঠিক রোগী নির্বাচন করুন।').optional(),
  doctorName: z.string().trim().min(2, 'ডাক্তারের নাম দিন।').max(150),
  diagnosis: z.string().trim().max(300).optional().nullable(),
  prescribedDate: dateStringSchema,
  notes: z.string().trim().max(1000).optional().nullable(),
});

const updatePrescriptionSchema = z.object({
  doctorName: z.string().trim().min(2, 'ডাক্তারের নাম দিন।').max(150).optional(),
  diagnosis: z.string().trim().max(300).optional().nullable(),
  prescribedDate: dateStringSchema.optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
  status: z.nativeEnum(PrescriptionStatus).optional(),
});

const base64ImageSchema = z.object({
  dataBase64: z.string().min(1, 'ছবির ডেটা দিন।'),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
});

async function canAccessPatient(
  userId: string,
  role: string,
  patientId: string,
  write: boolean,
): Promise<boolean> {
  if (role === 'ADMIN') return false;
  if (userId === patientId) return true;
  if (role !== 'CAREGIVER') return false;

  const link = await prisma.caregiverLink.findUnique({
    where: {
      patientId_caregiverId: {
        patientId,
        caregiverId: userId,
      },
    },
    select: { status: true, permission: true },
  });
  if (!link || link.status !== 'approved') return false;
  return write ? link.permission === 'PRIMARY' : true;
}

function detectImageMimeFromMagicBytes(buf: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

function parseDateOnly(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

function serializePrescription(rx: {
  id: string;
  patientId: string;
  createdBy: string;
  doctorName: string;
  diagnosis: string | null;
  prescribedDate: Date;
  notes: string | null;
  hasFile: boolean;
  status: PrescriptionStatus;
  createdAt: Date;
  updatedAt: Date;
  file?: { mimeType: string; sizeBytes: number } | null;
  _count?: { schedules: number };
}) {
  return {
    id: rx.id,
    patientId: rx.patientId,
    createdBy: rx.createdBy,
    doctorName: rx.doctorName,
    diagnosis: rx.diagnosis,
    prescribedDate: rx.prescribedDate.toISOString().slice(0, 10),
    notes: rx.notes,
    hasFile: rx.hasFile,
    fileMeta: rx.file ? { mimeType: rx.file.mimeType, sizeBytes: rx.file.sizeBytes } : null,
    scheduleCount: rx._count?.schedules ?? 0,
    status: rx.status,
    createdAt: rx.createdAt.toISOString(),
    updatedAt: rx.updatedAt.toISOString(),
  };
}

// 25. POST /api/v1/prescriptions
prescriptionsRouter.post(
  '/prescriptions',
  requireAuth,
  requireRole('PATIENT', 'CAREGIVER'),
  async (req, res, next) => {
    try {
      const parsed = createPrescriptionSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendError(
          res,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message || 'প্রেসক্রিপশনের তথ্য সঠিক নয়।',
          'Invalid prescription payload.',
        );
      }

      const targetPatientId =
        req.user!.role === 'PATIENT' ? req.user!.id : parsed.data.patientId;

      if (!targetPatientId) {
        return sendError(
          res,
          400,
          'PATIENT_REQUIRED',
          'রোগী নির্বাচন করা বাধ্যতামূলক।',
          'patientId is required for caregiver.',
        );
      }

      if (
        req.user!.role === 'PATIENT' &&
        parsed.data.patientId &&
        parsed.data.patientId !== req.user!.id
      ) {
        return sendError(
          res,
          403,
          'FORBIDDEN',
          'অন্য রোগীর প্রেসক্রিপশন তৈরি করার অনুমতি নেই।',
          'Forbidden.',
        );
      }

      const allowed = await canAccessPatient(
        req.user!.id,
        req.user!.role,
        targetPatientId,
        true,
      );
      if (!allowed) {
        return sendError(
          res,
          403,
          'FORBIDDEN',
          'এই রোগীর প্রেসক্রিপশন যোগ করার অনুমতি আপনার নেই।',
          'You do not have write permission for this patient.',
        );
      }

      const prescription = await prisma.prescription.create({
        data: {
          patientId: targetPatientId,
          createdBy: req.user!.id,
          doctorName: parsed.data.doctorName,
          diagnosis: parsed.data.diagnosis ?? null,
          prescribedDate: parseDateOnly(parsed.data.prescribedDate),
          notes: parsed.data.notes ?? null,
          status: 'active',
        },
        include: {
          file: { select: { mimeType: true, sizeBytes: true } },
          _count: { select: { schedules: true } },
        },
      });

      return res.status(201).json({
        success: true,
        data: { prescription: serializePrescription(prescription) },
      });
    } catch (err) {
      next(err);
    }
  },
);

// 26. GET /api/v1/prescriptions?patientId=
prescriptionsRouter.get(
  '/prescriptions',
  requireAuth,
  requireRole('PATIENT', 'CAREGIVER'),
  async (req, res, next) => {
    try {
      const requestedPatientId =
        typeof req.query.patientId === 'string' && req.query.patientId.trim()
          ? req.query.patientId.trim()
          : undefined;

      let patientIds: string[] = [];

      if (requestedPatientId) {
        const uuidCheck = z.string().uuid().safeParse(requestedPatientId);
        if (!uuidCheck.success) {
          return sendError(
            res,
            400,
            'VALIDATION_ERROR',
            'সঠিক patientId দিন।',
            'Invalid patientId.',
          );
        }
        const allowed = await canAccessPatient(
          req.user!.id,
          req.user!.role,
          requestedPatientId,
          false,
        );
        if (!allowed) {
          return sendError(
            res,
            403,
            'FORBIDDEN',
            'এই রোগীর প্রেসক্রিপশন দেখার অনুমতি আপনার নেই।',
            'Forbidden.',
          );
        }
        patientIds = [requestedPatientId];
      } else if (req.user!.role === 'PATIENT') {
        patientIds = [req.user!.id];
      } else {
        const links = await prisma.caregiverLink.findMany({
          where: { caregiverId: req.user!.id, status: 'approved' },
          select: { patientId: true },
        });
        patientIds = links.map((l) => l.patientId);
      }

      if (patientIds.length === 0) {
        return res.status(200).json({ success: true, data: { prescriptions: [] } });
      }

      const prescriptions = await prisma.prescription.findMany({
        where: { patientId: { in: patientIds } },
        include: {
          file: { select: { mimeType: true, sizeBytes: true } },
          _count: { select: { schedules: true } },
        },
        orderBy: [{ prescribedDate: 'desc' }, { createdAt: 'desc' }],
      });

      return res.status(200).json({
        success: true,
        data: { prescriptions: prescriptions.map(serializePrescription) },
      });
    } catch (err) {
      next(err);
    }
  },
);

// 27. PATCH /api/v1/prescriptions/:id
prescriptionsRouter.patch(
  '/prescriptions/:id',
  requireAuth,
  requireRole('PATIENT', 'CAREGIVER'),
  async (req, res, next) => {
    try {
      const idCheck = z.string().uuid().safeParse(req.params.id);
      if (!idCheck.success) {
        return sendError(res, 400, 'VALIDATION_ERROR', 'সঠিক প্রেসক্রিপশন ID দিন।', 'Invalid prescription ID.');
      }

      const existing = await prisma.prescription.findUnique({ where: { id: idCheck.data } });
      if (!existing) {
        return sendError(res, 404, 'PRESCRIPTION_NOT_FOUND', 'প্রেসক্রিপশন পাওয়া যায়নি।', 'Prescription not found.');
      }

      const allowed = await canAccessPatient(
        req.user!.id,
        req.user!.role,
        existing.patientId,
        true,
      );
      if (!allowed) {
        return sendError(res, 403, 'FORBIDDEN', 'এই প্রেসক্রিপশন আপডেট করার অনুমতি নেই।', 'Forbidden.');
      }

      const parsed = updatePrescriptionSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendError(
          res,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message || 'আপডেট তথ্য সঠিক নয়।',
          'Invalid update payload.',
        );
      }

      const prescription = await prisma.prescription.update({
        where: { id: existing.id },
        data: {
          ...(parsed.data.doctorName !== undefined ? { doctorName: parsed.data.doctorName } : {}),
          ...(parsed.data.diagnosis !== undefined ? { diagnosis: parsed.data.diagnosis } : {}),
          ...(parsed.data.prescribedDate !== undefined
            ? { prescribedDate: parseDateOnly(parsed.data.prescribedDate) }
            : {}),
          ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
          ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
        },
        include: {
          file: { select: { mimeType: true, sizeBytes: true } },
          _count: { select: { schedules: true } },
        },
      });

      return res.status(200).json({
        success: true,
        data: { prescription: serializePrescription(prescription) },
      });
    } catch (err) {
      next(err);
    }
  },
);

// 28. POST /api/v1/prescriptions/:id/image (<= 500KB server limit, magic bytes verified)
prescriptionsRouter.post(
  '/prescriptions/:id/image',
  requireAuth,
  requireRole('PATIENT', 'CAREGIVER'),
  raw({
    type: ['image/jpeg', 'image/png', 'image/webp', 'application/octet-stream'],
    limit: MAX_IMAGE_BYTES + 1024,
  }),
  async (req, res, next) => {
    try {
      const idCheck = z.string().uuid().safeParse(req.params.id);
      if (!idCheck.success) {
        return sendError(res, 400, 'VALIDATION_ERROR', 'সঠিক প্রেসক্রিপশন ID দিন।', 'Invalid prescription ID.');
      }

      const existing = await prisma.prescription.findUnique({ where: { id: idCheck.data } });
      if (!existing) {
        return sendError(res, 404, 'PRESCRIPTION_NOT_FOUND', 'প্রেসক্রিপশন পাওয়া যায়নি।', 'Prescription not found.');
      }

      const allowed = await canAccessPatient(
        req.user!.id,
        req.user!.role,
        existing.patientId,
        true,
      );
      if (!allowed) {
        return sendError(res, 403, 'FORBIDDEN', 'ছবি আপলোড করার অনুমতি নেই।', 'Forbidden.');
      }

      let imageBuffer: Buffer | null = null;
      if (Buffer.isBuffer(req.body)) {
        imageBuffer = req.body;
      } else {
        const parsed = base64ImageSchema.safeParse(req.body);
        if (!parsed.success) {
          return sendError(
            res,
            400,
            'VALIDATION_ERROR',
            parsed.error.issues[0]?.message || 'ছবি পাওয়া যায়নি।',
            'Image payload is required (raw image/* or base64 JSON).',
          );
        }
        const stripped = parsed.data.dataBase64.replace(/^data:image\/[a-z+]+;base64,/i, '');
        imageBuffer = Buffer.from(stripped, 'base64');
      }

      if (!imageBuffer || imageBuffer.length === 0) {
        return sendError(res, 400, 'INVALID_IMAGE', 'ছবির ফাইল খালি।', 'Image file is empty.');
      }
      if (imageBuffer.length > MAX_IMAGE_BYTES) {
        return sendError(
          res,
          413,
          'FILE_TOO_LARGE',
          'ছবির আকার ৫০০KB-এর বেশি হতে পারবে না।',
          'Image size must not exceed 500KB.',
        );
      }

      const detectedMime = detectImageMimeFromMagicBytes(imageBuffer);
      if (!detectedMime) {
        return sendError(
          res,
          400,
          'INVALID_IMAGE',
          'কেবল আসল JPEG, PNG বা WebP ছবি আপলোড করা যাবে।',
          'Only valid JPEG, PNG, or WebP images are allowed.',
        );
      }

      const savedFile = await prisma.$transaction(async (tx) => {
        const file = await tx.prescriptionFile.upsert({
          where: { prescriptionId: existing.id },
          create: {
            prescriptionId: existing.id,
            mimeType: detectedMime,
            sizeBytes: imageBuffer!.length,
            data: new Uint8Array(imageBuffer!),
          },
          update: {
            mimeType: detectedMime,
            sizeBytes: imageBuffer!.length,
            data: new Uint8Array(imageBuffer!),
          },
          select: { mimeType: true, sizeBytes: true },
        });
        await tx.prescription.update({
          where: { id: existing.id },
          data: { hasFile: true },
        });
        return file;
      });

      return res.status(200).json({
        success: true,
        data: { image: savedFile },
      });
    } catch (err) {
      next(err);
    }
  },
);

// 29. GET /api/v1/prescriptions/:id/image (Cache-Control: private, no-store)
prescriptionsRouter.get(
  '/prescriptions/:id/image',
  requireAuth,
  requireRole('PATIENT', 'CAREGIVER'),
  async (req, res, next) => {
    try {
      const idCheck = z.string().uuid().safeParse(req.params.id);
      if (!idCheck.success) {
        return sendError(res, 400, 'VALIDATION_ERROR', 'সঠিক প্রেসক্রিপশন ID দিন।', 'Invalid prescription ID.');
      }

      const existing = await prisma.prescription.findUnique({
        where: { id: idCheck.data },
        include: { file: true },
      });
      if (!existing) {
        return sendError(res, 404, 'PRESCRIPTION_NOT_FOUND', 'প্রেসক্রিপশন পাওয়া যায়নি।', 'Prescription not found.');
      }

      const allowed = await canAccessPatient(
        req.user!.id,
        req.user!.role,
        existing.patientId,
        false,
      );
      if (!allowed) {
        return sendError(res, 403, 'FORBIDDEN', 'এই প্রেসক্রিপশনের ছবি দেখার অনুমতি নেই।', 'Forbidden.');
      }

      if (!existing.file) {
        return sendError(res, 404, 'IMAGE_NOT_FOUND', 'এই প্রেসক্রিপশনে কোনো ছবি নেই।', 'No image attached to this prescription.');
      }

      res.setHeader('Content-Type', existing.file.mimeType);
      res.setHeader('Content-Length', String(existing.file.sizeBytes));
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.status(200).send(Buffer.from(existing.file.data));
    } catch (err) {
      next(err);
    }
  },
);
