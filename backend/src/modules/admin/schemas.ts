import { z } from 'zod';

export const uuidParamSchema = z.object({
  id: z.string().uuid('সঠিক ID দিন।'),
});

export const createGenericSchema = z.object({
  name_en: z.string().trim().min(2).max(100),
  name_bn: z.string().trim().min(1).max(100),
  category: z.string().trim().min(2).max(80),
  is_nti: z.boolean().optional().default(false),
});

export const updateGenericSchema = z.object({
  name_en: z.string().trim().min(2).max(100).optional(),
  name_bn: z.string().trim().min(1).max(100).optional(),
  category: z.string().trim().min(2).max(80).optional(),
  is_nti: z.boolean().optional(),
});

export const ingredientInputSchema = z.object({
  generic_id: z.string().uuid(),
  strength_value: z.coerce.number().positive().max(100000),
  strength_unit: z.enum(['mg', 'mcg', 'g', 'IU', 'ml']),
});

export const previewHashSchema = z.object({
  dosage_form: z.enum(['tablet', 'capsule', 'sachet', 'syrup', 'inhaler', 'injection', 'drops']),
  release_type: z.enum(['IR', 'SR', 'XR', 'MR', 'ER', 'DR']).default('IR'),
  ingredients: z.array(ingredientInputSchema).min(1).max(10),
});

export const createBrandSchema = z.object({
  medicine_code: z.string().trim().min(2).max(60),
  name_en: z.string().trim().min(2).max(120),
  name_bn: z.string().trim().min(1).max(120),
  company: z.string().trim().min(2).max(100),
  dosage_form: z.enum(['tablet', 'capsule', 'sachet', 'syrup', 'inhaler', 'injection', 'drops']),
  release_type: z.enum(['IR', 'SR', 'XR', 'MR', 'ER', 'DR']).default('IR'),
  unit_price: z.coerce.number().positive().max(100000),
  price_unit: z.enum(['piece', 'sachet', 'bottle', 'device']).default('piece'),
  pack_size: z.coerce.number().int().positive().max(1000).nullable().optional(),
  pill_color: z.string().trim().max(50).nullable().optional(),
  pill_shape: z.string().trim().max(50).nullable().optional(),
  data_source: z.string().trim().min(2).max(100).optional().default('DGDA / MedEx'),
  last_verified_at: z.string().datetime().nullable().optional(),
  is_active: z.boolean().optional().default(true),
  ingredients: z.array(ingredientInputSchema).min(1).max(10),
});

export const updateBrandSchema = z.object({
  name_en: z.string().trim().min(2).max(120).optional(),
  name_bn: z.string().trim().min(1).max(120).optional(),
  company: z.string().trim().min(2).max(100).optional(),
  dosage_form: z.enum(['tablet', 'capsule', 'sachet', 'syrup', 'inhaler', 'injection', 'drops']).optional(),
  release_type: z.enum(['IR', 'SR', 'XR', 'MR', 'ER', 'DR']).optional(),
  unit_price: z.coerce.number().positive().max(100000).optional(),
  price_unit: z.enum(['piece', 'sachet', 'bottle', 'device']).optional(),
  pack_size: z.coerce.number().int().positive().max(1000).nullable().optional(),
  pill_color: z.string().trim().max(50).nullable().optional(),
  pill_shape: z.string().trim().max(50).nullable().optional(),
  data_source: z.string().trim().min(2).max(100).optional(),
  last_verified_at: z.string().datetime().nullable().optional(),
  is_active: z.boolean().optional(),
  ingredients: z.array(ingredientInputSchema).min(1).max(10).optional(),
});

export const createInteractionSchema = z
  .object({
    generic_a_id: z.string().uuid(),
    generic_b_id: z.string().uuid(),
    severity: z.enum(['YELLOW', 'RED']),
    warning_bn: z.string().trim().min(5).max(500),
    warning_en: z.string().trim().max(500).nullable().optional(),
    recommendation_bn: z.string().trim().min(5).max(500),
    review_status: z.enum(['draft', 'verified']).optional().default('draft'),
    data_source: z.string().trim().min(2).max(100).optional().default('BNF / Drugs.com'),
    is_active: z.boolean().optional().default(true),
  })
  .refine((d) => d.generic_a_id !== d.generic_b_id, {
    message: 'দুটি আলাদা জেনেরিক নির্বাচন করুন।',
  });

export const updateInteractionSchema = z.object({
  severity: z.enum(['YELLOW', 'RED']).optional(),
  warning_bn: z.string().trim().min(5).max(500).optional(),
  warning_en: z.string().trim().max(500).nullable().optional(),
  recommendation_bn: z.string().trim().min(5).max(500).optional(),
  review_status: z.enum(['draft', 'verified']).optional(),
  data_source: z.string().trim().min(2).max(100).optional(),
  is_active: z.boolean().optional(),
});

export const simulateInteractionSchema = z.object({
  generic_ids: z.array(z.string().uuid()).min(2).max(20),
});

export const updateUserStatusSchema = z.object({
  is_active: z.boolean(),
});

export const resetPasswordSchema = z.object({
  temporary_password: z.string().min(6, 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।').max(128),
});
