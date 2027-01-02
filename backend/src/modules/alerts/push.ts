import { z } from 'zod';

const endpointSchema = z
  .string()
  .trim()
  .url('সঠিক Push endpoint URL দিন।')
  .max(2048)
  .refine(
    (val) =>
      val.startsWith('https://') ||
      (process.env.NODE_ENV !== 'production' && val.startsWith('http://localhost')),
    'Push endpoint অবশ্যই https হতে হবে।',
  );

export const pushSubscribeSchema = z.object({
  endpoint: endpointSchema,
  keys: z.object({
    p256dh: z.string().trim().min(10).max(512),
    auth: z.string().trim().min(8).max(256),
  }),
  userAgent: z.string().trim().max(512).optional(),
});

export const pushUnsubscribeSchema = z.object({
  endpoint: endpointSchema,
});

export function getPublicPushConfig(): { publicKey: string | null; enabled: boolean } {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() || '';
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || '';
  if (!publicKey || !privateKey) {
    return { publicKey: null, enabled: false };
  }
  return { publicKey, enabled: true };
}
