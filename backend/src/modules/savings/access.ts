import { prisma } from '@carehub/db';
import type { AuthUser } from '../../shared/auth.js';
import { AppError } from '../../shared/errors.js';

export async function assertPatientReadAccess(user: AuthUser, patientId: string) {
  if (user.role === 'ADMIN') {
    throw new AppError(
      403,
      'FORBIDDEN',
      'অ্যাডমিন রোগীর স্বাস্থ্যতথ্য দেখতে পারবেন না।',
      'Admins cannot access patient health data.',
    );
  }

  const patient = await prisma.user.findUnique({
    where: { id: patientId },
    select: { id: true, role: true, timezone: true, isActive: true },
  });

  if (!patient || patient.role !== 'PATIENT') {
    throw new AppError(404, 'PATIENT_NOT_FOUND', 'রোগী পাওয়া যায়নি।', 'Patient not found.');
  }

  if (user.role === 'PATIENT') {
    if (user.id !== patient.id) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'আপনি অন্য রোগীর তথ্য দেখতে পারবেন না।',
        'You cannot access another patient record.',
      );
    }
    return patient;
  }

  // CAREGIVER must have an approved link
  const link = await prisma.caregiverLink.findUnique({
    where: {
      patientId_caregiverId: {
        patientId: patient.id,
        caregiverId: user.id,
      },
    },
    select: { status: true },
  });

  if (!link || link.status !== 'approved') {
    throw new AppError(
      403,
      'FORBIDDEN',
      'এই রোগীর তথ্য দেখার অনুমোদন আপনার নেই।',
      'You are not linked to this patient.',
    );
  }

  return patient;
}

/**
 * Returns YYYY-MM-DD in the patient's timezone (never CURRENT_DATE).
 */
export function getLocalDateString(timezone: string, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  }
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function computeWeeklyUnits(schedule: {
  dosageQty: unknown;
  timeSlots: unknown;
  daysOfWeek: number[];
  intervalDays: number | null;
}): number {
  const qty = Number(schedule.dosageQty);
  const slotsCount = Array.isArray(schedule.timeSlots) ? schedule.timeSlots.length : 0;
  if (qty <= 0 || slotsCount <= 0) return 0;

  if (schedule.intervalDays && schedule.intervalDays > 0) {
    return qty * slotsCount * (7 / schedule.intervalDays);
  }
  const daysPerWeek = schedule.daysOfWeek.length > 0 ? schedule.daysOfWeek.length : 7;
  return qty * slotsCount * daysPerWeek;
}
