import { z } from 'zod';

const BD_LOCAL_PHONE = /^01\d{9}$/;
const E164_PHONE = /^\+[1-9]\d{7,14}$/;

export function normalizePhone(raw: string): string | null {
  const cleaned = raw.trim().replace(/[\s\-()]/g, '');
  if (BD_LOCAL_PHONE.test(cleaned)) {
    return `+88${cleaned}`;
  }
  if (E164_PHONE.test(cleaned)) {
    return cleaned;
  }
  return null;
}

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'নাম কমপক্ষে ২ অক্ষরের হতে হবে').max(120),
  phone: z.string().trim().min(8).max(24),
  email: z.string().trim().email('সঠিক ইমেইল ঠিকানা দিন').max(180),
  password: z.string().min(6, 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে').max(128),
  role: z.enum(['PATIENT', 'CAREGIVER']).default('PATIENT'),
  timezone: z.string().trim().min(2).max(64).default('Asia/Dhaka'),
  language: z.enum(['bn', 'en']).default('bn'),
  consentAccepted: z.literal(true, {
    errorMap: () => ({ message: 'সচেতনতামূলক শর্তে সম্মতি দিতে হবে' }),
  }),
  consentVersion: z.string().trim().min(1).max(32).default('v1'),
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(3).max(180),
  password: z.string().min(1).max(128),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(6, 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে').max(128),
});

export const forgotPasswordRequestSchema = z.object({
  email: z.string().trim().email('সঠিক ইমেইল ঠিকানা দিন').max(180),
});

export const forgotPasswordResetSchema = z.object({
  email: z.string().trim().email('সঠিক ইমেইল ঠিকানা দিন').max(180),
  otp: z.string().trim().regex(/^\d{6}$/, '৬-সংখ্যার সঠিক OTP কোড দিন'),
  newPassword: z.string().min(6, 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে').max(128),
});
