import { z } from 'zod';

export const searchQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(80, 'সার্চ লেখা সর্বোচ্চ ৮০ অক্ষরের হতে পারে।')
    .optional()
    .default(''),
  category: z
    .string()
    .trim()
    .max(40, 'ক্যাটাগরি নাম সঠিক নয়।')
    .optional()
    .default(''),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .default(20),
});

export const alternativesParamsSchema = z.object({
  brandId: z.string().uuid('সঠিক medicine ID দিন।'),
});

export const alternativesQuerySchema = z.object({
  weeklyUnits: z
    .union([z.string().trim(), z.number()])
    .optional()
    .transform((val) => {
      if (val === undefined || val === '') return undefined;
      return Number(val);
    })
    .refine(
      (val) => val === undefined || (Number.isFinite(val) && val > 0 && val <= 1000),
      'weeklyUnits অবশ্যই ০-এর বড় এবং ১০০০-এর কম বা সমান সংখ্যা হতে হবে।',
    ),
});
