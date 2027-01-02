import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '@carehub/db';
import { createApp } from '../../src/app.js';
import { normalizePhone } from '../../src/modules/auth/validation.js';

const testDbUrl = process.env.TEST_DATABASE_URL || 'postgresql://carehub:carehub@localhost:15432/carehub_test';

function assertLocalTestDb(urlStr: string) {
  const host = new URL(urlStr).hostname;
  if (host !== 'localhost' && host !== '127.0.0.1' && host !== 'postgres') {
    throw new Error(`Refusing to run tests on non-local DB host: ${host}`);
  }
}

describe('Test #1: Auth, RBAC, token_version, lockout & E.164', () => {
  const app = createApp();
  const suffix = `${Date.now()}`.slice(-6);
  const patientPhoneLocal = `01711${suffix}`;
  const patientPhoneE164 = `+8801711${suffix}`;
  const adminPhone = `+8801911${suffix}`;
  const createdPhones = [patientPhoneE164, adminPhone];

  let patientToken = '';
  let adminToken = '';

  beforeAll(async () => {
    assertLocalTestDb(testDbUrl);
    await prisma.user.deleteMany({ where: { phone: { in: createdPhones } } });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { phone: { in: createdPhones } } });
    await prisma.$disconnect();
  });

  it('normalizes BD local numbers and validates E.164', () => {
    expect(normalizePhone('01712345678')).toBe('+8801712345678');
    expect(normalizePhone('+14155552671')).toBe('+14155552671');
    expect(normalizePhone('12345')).toBeNull();
  });

  it('blocks self-registering as ADMIN', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Fake Admin',
      phone: patientPhoneLocal,
      password: 'Password123!',
      role: 'ADMIN',
      consentAccepted: true,
    });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('registers a patient with normalized E.164 phone and returns safe user', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Test Patient',
      phone: patientPhoneLocal,
      email: `auth-pt-${suffix}@test.local`,
      password: 'Password123!',
      role: 'PATIENT',
      consentAccepted: true,
    });
    expect(res.status).toBe(201);
    expect(res.body.data.user.phone).toBe(patientPhoneE164);
    expect(res.body.data.user.passwordHash).toBeUndefined();
    patientToken = res.body.data.token;
  });

  it('allows /auth/me with valid token and enforces RBAC on admin routes', async () => {
    const me = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${patientToken}`);
    expect(me.status).toBe(200);
    expect(me.body.data.user.phone).toBe(patientPhoneE164);

    const adminRes = await request(app).get('/api/v1/admin/overview').set('Authorization', `Bearer ${patientToken}`);
    expect(adminRes.status).toBe(403);
  });

  it('revokes old token immediately on logout (token_version++)', async () => {
    const out = await request(app).post('/api/v1/auth/logout').set('Authorization', `Bearer ${patientToken}`);
    expect(out.status).toBe(200);

    const me = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${patientToken}`);
    expect(me.status).toBe(401);
    expect(me.body.error.code).toBe('SESSION_REVOKED');
  });

  it('locks account after 5 failed login attempts', async () => {
    for (let i = 0; i < 4; i++) {
      const r = await request(app).post('/api/v1/auth/login').send({
        identifier: patientPhoneLocal,
        password: 'WrongPassword!',
      });
      expect(r.status).toBe(401);
    }
    const fifth = await request(app).post('/api/v1/auth/login').send({
      identifier: patientPhoneLocal,
      password: 'WrongPassword!',
    });
    expect(fifth.status).toBe(423);
    expect(fifth.body.error.code).toBe('ACCOUNT_LOCKED');

    // Unlock in DB for subsequent test
    await prisma.user.update({
      where: { phone: patientPhoneE164 },
      data: { failedLoginCount: 0, lockedUntil: null, mustChangePassword: true },
    });
  });

  it('enforces mustChangePassword on non-auth routes while allowing /auth/me & /auth/change-password', async () => {
    const login = await request(app).post('/api/v1/auth/login').send({
      identifier: patientPhoneE164,
      password: 'Password123!',
    });
    expect(login.status).toBe(200);
    const oldToken = login.body.data.token as string;

    const me = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${oldToken}`);
    expect(me.status).toBe(200);

    const blocked = await request(app).get('/api/v1/settings').set('Authorization', `Bearer ${oldToken}`);
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('MUST_CHANGE_PASSWORD');

    const changed = await request(app)
      .patch('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${oldToken}`)
      .send({ currentPassword: 'Password123!', newPassword: 'NewPassword456!' });
    expect(changed.status).toBe(200);
    expect(changed.body.data.user.mustChangePassword).toBe(false);

    const oldCheck = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${oldToken}`);
    expect(oldCheck.status).toBe(401);

    const newCheck = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${changed.body.data.token}`);
    expect(newCheck.status).toBe(200);
  });

  it('gives ADMIN 403 on patient health routes', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Temp Admin',
      phone: adminPhone,
      email: `auth-ad-${suffix}@test.local`,
      password: 'Password123!',
      role: 'CAREGIVER',
      consentAccepted: true,
    });
    expect(reg.status).toBe(201);
    const adminUser = await prisma.user.update({
      where: { phone: adminPhone },
      data: { role: 'ADMIN' },
    });
    // Re-login to get ADMIN role token
    const login = await request(app).post('/api/v1/auth/login').send({
      identifier: adminPhone,
      password: 'Password123!',
    });
    expect(login.status).toBe(200);
    adminToken = login.body.data.token;

    const dosesRes = await request(app)
      .get(`/api/v1/patients/${adminUser.id}/doses/today`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dosesRes.status).toBe(403);

    const rxRes = await request(app).get('/api/v1/prescriptions').set('Authorization', `Bearer ${adminToken}`);
    expect(rxRes.status).toBe(403);
  });
});
