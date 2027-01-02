import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '@carehub/db';
import { createApp } from '../../src/app.js';

const testDbUrl = process.env.TEST_DATABASE_URL || 'postgresql://carehub:carehub@localhost:15432/carehub_test';

function assertLocalTestDb(urlStr: string) {
  const host = new URL(urlStr).hostname;
  if (host !== 'localhost' && host !== '127.0.0.1' && host !== 'postgres') {
    throw new Error(`Refusing to run tests on non-local DB host: ${host}`);
  }
}

describe('Test #2: E.164, assisted-create, reset-pin, invite rate limit & allergies RBAC', () => {
  const app = createApp();
  const suffix = `${Date.now()}`.slice(-6);
  const caregiverPhone = `+8801822${suffix}`;
  const patientPhoneLocal = `01722${suffix}`;
  const patientPhoneE164 = `+8801722${suffix}`;
  const assistedPhone = `01622${suffix}`;
  const assistedE164 = `+8801622${suffix}`;
  const createdPhones = [caregiverPhone, patientPhoneE164, assistedE164];

  let caregiverToken = '';
  let patientToken = '';
  let assistedPatientId = '';
  let inviteCode = '';

  async function cleanupTestUsers() {
    const users = await prisma.user.findMany({
      where: { phone: { in: createdPhones } },
      select: { id: true },
    });
    const ids = users.map((u) => u.id);
    if (ids.length > 0) {
      await prisma.auditLog.deleteMany({ where: { actorId: { in: ids } } });
      await prisma.alert.deleteMany({
        where: { OR: [{ patientId: { in: ids } }, { recipientId: { in: ids } }] },
      });
      await prisma.caregiverLink.deleteMany({
        where: { OR: [{ patientId: { in: ids } }, { caregiverId: { in: ids } }] },
      });
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }
    await prisma.rateLimit.deleteMany({});
  }

  beforeAll(async () => {
    assertLocalTestDb(testDbUrl);
    await cleanupTestUsers();
  });

  afterAll(async () => {
    await cleanupTestUsers();
    await prisma.$disconnect();
  });

  it('registers caregiver and patient, normalizes BD phone to E.164', async () => {
    const cg = await request(app).post('/api/v1/auth/register').send({
      name: 'Caregiver Two',
      phone: caregiverPhone,
      email: `cc-cg-${suffix}@test.local`,
      password: 'Password123!',
      role: 'CAREGIVER',
      consentAccepted: true,
    });
    expect(cg.status).toBe(201);
    caregiverToken = cg.body.data.token;

    const pt = await request(app).post('/api/v1/auth/register').send({
      name: 'Patient Two',
      phone: patientPhoneLocal,
      email: `cc-pt-${suffix}@test.local`,
      password: 'Password123!',
      role: 'PATIENT',
      consentAccepted: true,
    });
    expect(pt.status).toBe(201);
    expect(pt.body.data.user.phone).toBe(patientPhoneE164);
    patientToken = pt.body.data.token;
  });

  it('allows caregiver assisted-create and creates approved PRIMARY link', async () => {
    const res = await request(app)
      .post('/api/v1/patients/assisted-create')
      .set('Authorization', `Bearer ${caregiverToken}`)
      .send({ name: 'Elder Parent', phone: assistedPhone, relation: 'Father' });

    expect(res.status).toBe(201);
    expect(res.body.data.patient.phone).toBe(assistedE164);
    expect(res.body.data.patient.mustChangePassword).toBe(true);
    expect(res.body.data.link.permission).toBe('PRIMARY');
    expect(res.body.data.link.status).toBe('approved');
    assistedPatientId = res.body.data.patient.id;

    // Duplicate phone returns PATIENT_ALREADY_EXISTS
    const dup = await request(app)
      .post('/api/v1/patients/assisted-create')
      .set('Authorization', `Bearer ${caregiverToken}`)
      .send({ name: 'Elder Again', phone: assistedPhone });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('PATIENT_ALREADY_EXISTS');
  });

  it('allows PRIMARY caregiver to reset patient PIN and creates SECURITY_NOTICE', async () => {
    const res = await request(app)
      .patch(`/api/v1/patients/${assistedPatientId}/reset-pin`)
      .set('Authorization', `Bearer ${caregiverToken}`)
      .send({});
    expect(res.status).toBe(200);
    expect(res.body.data.temporaryPin).toMatch(/^\d{6}$/);

    const notices = await prisma.alert.findMany({
      where: { patientId: assistedPatientId, type: 'SECURITY_NOTICE' },
    });
    expect(notices.length).toBeGreaterThanOrEqual(2);
  });

  it('updates settings and validates emergency phone format', async () => {
    const bad = await request(app)
      .patch('/api/v1/settings')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ emergencyContactPhone: '123' });
    expect(bad.status).toBe(400);

    const good = await request(app)
      .patch('/api/v1/settings')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ emergencyContactPhone: '01799001122', missedAlertAfterMinutes: 45 });
    expect(good.status).toBe(200);
    expect(good.body.data.settings.emergencyContactPhone).toBe('+8801799001122');
    expect(good.body.data.settings.missedAlertAfterMinutes).toBe(45);
  });

  it('generates 6-digit invite and rate-limits redeem to 5 attempts per 15 min', async () => {
    const gen = await request(app)
      .post('/api/v1/invites/generate')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(gen.status).toBe(200);
    inviteCode = gen.body.data.code;
    expect(inviteCode).toMatch(/^\d{6}$/);

    for (let i = 0; i < 5; i++) {
      const r = await request(app)
        .post('/api/v1/invites/redeem')
        .set('Authorization', `Bearer ${caregiverToken}`)
        .send({ patientPhone: patientPhoneLocal, code: '000000' });
      expect(r.status).toBe(400);
    }

    const sixth = await request(app)
      .post('/api/v1/invites/redeem')
      .set('Authorization', `Bearer ${caregiverToken}`)
      .send({ patientPhone: patientPhoneLocal, code: inviteCode });
    expect(sixth.status).toBe(429);
    expect(sixth.body.error.code).toBe('RATE_LIMITED');
  });

  it('rejects malformed UUIDs cleanly with 400 instead of 500 across patients, links, and allergies', async () => {
    const r1 = await request(app)
      .patch('/api/v1/patients/not-a-uuid/reset-pin')
      .set('Authorization', `Bearer ${caregiverToken}`)
      .send({});
    expect(r1.status).toBe(400);

    const r2 = await request(app)
      .patch('/api/v1/links/not-a-uuid')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ status: 'approved' });
    expect(r2.status).toBe(400);

    const r3 = await request(app)
      .delete('/api/v1/links/not-a-uuid')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(r3.status).toBe(400);

    const r4 = await request(app)
      .get('/api/v1/patients/not-a-uuid/allergies')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(r4.status).toBe(400);
  });
});
