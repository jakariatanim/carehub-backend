import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { prisma } from '@carehub/db';
import { createApp } from '../../src/app.js';
import {
  buildGenericPushPayload,
  runPushReminders,
} from '../../../worker/src/jobs/push/index.js';

const testDbUrl = process.env.TEST_DATABASE_URL || '';
if (!testDbUrl || /supabase/i.test(testDbUrl) || !/localhost|127\.0\.0\.1/i.test(testDbUrl)) {
  throw new Error('Push tests must run ONLY on a local TEST_DATABASE_URL (never Supabase).');
}

const PHONES = {
  patientA: '+8801798880011',
  patientB: '+8801798880012',
};

const ENDPOINT_A = 'https://fcm.googleapis.com/fcm/send/carehub-test-endpoint-a';

function sign(userId: string, role: 'PATIENT' | 'CAREGIVER' | 'ADMIN') {
  return jwt.sign({ sub: userId, role, tv: 1 }, process.env.JWT_SECRET!, { expiresIn: '1h' });
}

describe('Phase 12: Web Push (VAPID) API, RBAC & Payload Privacy', () => {
  const app = createApp();
  let tokenA = '';
  let tokenB = '';
  let userAId = '';
  let userBId = '';

  const origPub = process.env.VAPID_PUBLIC_KEY;
  const origPriv = process.env.VAPID_PRIVATE_KEY;

  beforeAll(async () => {
    const upsertUser = (name: string, phone: string) =>
      prisma.user.upsert({
        where: { phone },
        update: { role: 'PATIENT', isActive: true, tokenVersion: 1, mustChangePassword: false, isTestData: true },
        create: {
          name,
          phone,
          passwordHash: 'test-hash-not-for-login',
          role: 'PATIENT',
          isActive: true,
          tokenVersion: 1,
          mustChangePassword: false,
          isTestData: true,
        },
      });

    const a = await upsertUser('Push Test A', PHONES.patientA);
    const b = await upsertUser('Push Test B', PHONES.patientB);
    userAId = a.id;
    userBId = b.id;
    tokenA = sign(a.id, 'PATIENT');
    tokenB = sign(b.id, 'PATIENT');
  });

  afterAll(async () => {
    if (origPub === undefined) delete process.env.VAPID_PUBLIC_KEY;
    else process.env.VAPID_PUBLIC_KEY = origPub;
    if (origPriv === undefined) delete process.env.VAPID_PRIVATE_KEY;
    else process.env.VAPID_PRIVATE_KEY = origPriv;

    await prisma.pushSubscription.deleteMany({
      where: { userId: { in: [userAId, userBId] } },
    });
    await prisma.user.deleteMany({
      where: { phone: { in: Object.values(PHONES) } },
    });
    await prisma.$disconnect();
  });

  it('requires auth on all push endpoints', async () => {
    expect((await request(app).get('/api/v1/push/public-key')).status).toBe(401);
    expect((await request(app).post('/api/v1/push/subscribe').send({})).status).toBe(401);
    expect((await request(app).delete('/api/v1/push/unsubscribe').send({})).status).toBe(401);
  });

  it('returns only public key / enabled flag and never leaks VAPID_PRIVATE_KEY', async () => {
    delete process.env.VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
    const disabled = await request(app)
      .get('/api/v1/push/public-key')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(disabled.status).toBe(200);
    expect(disabled.body.data).toEqual({ publicKey: null, enabled: false });

    process.env.VAPID_PUBLIC_KEY = 'demo-public-key-value';
    process.env.VAPID_PRIVATE_KEY = 'super-secret-private-key';
    const enabled = await request(app)
      .get('/api/v1/push/public-key')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(enabled.status).toBe(200);
    expect(enabled.body.data).toEqual({ publicKey: 'demo-public-key-value', enabled: true });
    expect(JSON.stringify(enabled.body)).not.toContain('super-secret-private-key');
  });

  it('validates subscribe payload with Zod, upserts for req.user, and prevents IDOR unsubscribe', async () => {
    const invalid = await request(app)
      .post('/api/v1/push/subscribe')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ endpoint: 'http://evil.example.com/hook', keys: { p256dh: 'short', auth: 'x' } });
    expect(invalid.status).toBe(400);

    const sub = await request(app)
      .post('/api/v1/push/subscribe')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        endpoint: ENDPOINT_A,
        keys: {
          p256dh: 'BOr4m8ExampleValidP256dhKeyValue1234567890',
          auth: 'ExampleAuthSecret123',
        },
        userAgent: 'Vitest/1.0',
      });
    expect(sub.status).toBe(201);
    expect(sub.body.data.endpoint).toBe(ENDPOINT_A);

    // Patient B must NOT be able to delete Patient A's subscription
    const idorAttempt = await request(app)
      .delete('/api/v1/push/unsubscribe')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ endpoint: ENDPOINT_A });
    expect(idorAttempt.status).toBe(200);
    expect(idorAttempt.body.data.removed).toBe(0);

    const stillExists = await prisma.pushSubscription.findUnique({ where: { endpoint: ENDPOINT_A } });
    expect(stillExists?.userId).toBe(userAId);

    // Owner Patient A can unsubscribe cleanly
    const ownerUnsub = await request(app)
      .delete('/api/v1/push/unsubscribe')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ endpoint: ENDPOINT_A });
    expect(ownerUnsub.status).toBe(200);
    expect(ownerUnsub.body.data.removed).toBe(1);
  });

  it('builds strictly generic push payloads with zero medicine/health data', () => {
    const bnPayload = buildGenericPushPayload('bn');
    const enPayload = buildGenericPushPayload('en');

    expect(bnPayload.body).toContain('ওষুধ খাওয়ার সময় হয়েছে');
    expect(enPayload.body).toContain('Time for your medicine');
    expect(bnPayload.url).toBe('/patient/today');
    expect(enPayload.url).toBe('/patient/today');

    for (const p of [bnPayload, enPayload]) {
      const visible = `${p.title} ${p.body}`.toLowerCase();
      expect(visible).not.toContain('napa');
      expect(visible).not.toContain('mg');
      expect(visible).not.toContain('dose');
      expect(visible).not.toContain('diagnosis');
    }
  });

  it('gracefully no-ops in runPushReminders when VAPID env vars are missing', async () => {
    delete process.env.VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
    const result = await runPushReminders(new Date());
    expect(result).toEqual({ sent: 0, deletedStale: 0, claimedDoses: 0, skipped: true });
  });
});
