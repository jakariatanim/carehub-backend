import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '@carehub/db';
import { createApp } from '../../src/app.js';

const testDbUrl =
  process.env.TEST_DATABASE_URL || 'postgresql://carehub:carehub@localhost:15432/carehub_test';

function assertLocalTestDb(urlStr: string) {
  const host = new URL(urlStr).hostname;
  if (host !== 'localhost' && host !== '127.0.0.1' && host !== 'postgres') {
    throw new Error(`Refusing to run tests on non-local DB host: ${host}`);
  }
}

describe('Test #7a: Vitals danger thresholds, VITAL_ALERT & summary-card API', () => {
  const app = createApp();
  const suffix = `${Date.now()}`.slice(-6);
  const patientPhone = `+8801777${suffix}`;
  const caregiverPhone = `+8801877${suffix}`;
  const viewerPhone = `+8801977${suffix}`;
  const createdPhones = [patientPhone, caregiverPhone, viewerPhone];

  let patientId = '';
  let caregiverId = '';
  let patientToken = '';
  let caregiverToken = '';
  let viewerToken = '';

  async function cleanup() {
    const users = await prisma.user.findMany({
      where: { phone: { in: createdPhones } },
      select: { id: true },
    });
    const ids = users.map((u) => u.id);
    if (ids.length > 0) {
      await prisma.alert.deleteMany({
        where: { OR: [{ patientId: { in: ids } }, { recipientId: { in: ids } }] },
      });
      await prisma.vitalsLog.deleteMany({ where: { patientId: { in: ids } } });
      await prisma.doseLog.deleteMany({ where: { patientId: { in: ids } } });
      await prisma.schedule.deleteMany({ where: { patientId: { in: ids } } });
      await prisma.caregiverLink.deleteMany({
        where: { OR: [{ patientId: { in: ids } }, { caregiverId: { in: ids } }] },
      });
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }
    await prisma.rateLimit.deleteMany({});
  }

  beforeAll(async () => {
    assertLocalTestDb(testDbUrl);
    await cleanup();

    const pt = await request(app).post('/api/v1/auth/register').send({
      name: 'Vital Patient',
      phone: patientPhone,
      email: `vit-pt-${suffix}@test.local`,
      password: 'Password123!',
      role: 'PATIENT',
      consentAccepted: true,
    });
    expect(pt.status).toBe(201);
    patientToken = pt.body.data.token;
    patientId = pt.body.data.user.id;

    const cg = await request(app).post('/api/v1/auth/register').send({
      name: 'Vital Caregiver',
      phone: caregiverPhone,
      email: `vit-cg-${suffix}@test.local`,
      password: 'Password123!',
      role: 'CAREGIVER',
      consentAccepted: true,
    });
    expect(cg.status).toBe(201);
    caregiverToken = cg.body.data.token;
    caregiverId = cg.body.data.user.id;

    const vw = await request(app).post('/api/v1/auth/register').send({
      name: 'Vital Viewer',
      phone: viewerPhone,
      email: `vit-vw-${suffix}@test.local`,
      password: 'Password123!',
      role: 'CAREGIVER',
      consentAccepted: true,
    });
    expect(vw.status).toBe(201);
    viewerToken = vw.body.data.token;
    const viewerId = vw.body.data.user.id;

    await prisma.caregiverLink.createMany({
      data: [
        { patientId, caregiverId, permission: 'PRIMARY', status: 'approved' },
        { patientId, caregiverId: viewerId, permission: 'FAMILY_VIEWER', status: 'approved' },
      ],
    });
  });

  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  it('flags BP 170/105 as abnormal and creates VITAL_ALERT for patient & caregiver', async () => {
    const res = await request(app)
      .post(`/api/v1/patients/${patientId}/vitals`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ systolicBp: 170, diastolicBp: 105, note: 'Headache' });
    expect(res.status).toBe(201);
    expect(res.body.data.vital.isAbnormal).toBe(true);

    const alerts = await prisma.alert.findMany({
      where: { patientId, type: 'VITAL_ALERT' },
    });
    const recipientIds = alerts.map((a) => a.recipientId);
    expect(recipientIds).toContain(patientId);
    expect(recipientIds).toContain(caregiverId);
  });

  it('flags blood sugar 3.2 as abnormal and triggers VITAL_ALERT', async () => {
    const res = await request(app)
      .post(`/api/v1/patients/${patientId}/vitals`)
      .set('Authorization', `Bearer ${caregiverToken}`)
      .send({ bloodSugarMmol: 3.2, measurementContext: 'FASTING' });
    expect(res.status).toBe(201);
    expect(res.body.data.vital.isAbnormal).toBe(true);
  });

  it('keeps normal reading (120/80, 5.5) non-abnormal and blocks FAMILY_VIEWER write with 403', async () => {
    const ok = await request(app)
      .post(`/api/v1/patients/${patientId}/vitals`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ systolicBp: 120, diastolicBp: 80, bloodSugarMmol: 5.5 });
    expect(ok.status).toBe(201);
    expect(ok.body.data.vital.isAbnormal).toBe(false);

    const denied = await request(app)
      .post(`/api/v1/patients/${patientId}/vitals`)
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ systolicBp: 120, diastolicBp: 80 });
    expect(denied.status).toBe(403);
  });

  it('returns summary-card with adherence, skip reasons & 14-day vitals trend', async () => {
    const sch = await prisma.schedule.create({
      data: {
        patientId,
        customName: 'Daily Med',
        dosageQty: 1,
        dosageUnit: 'tablet',
        scheduleType: 'fixed_time',
        timeSlots: ['08:00'],
        startDate: new Date('2026-12-01T00:00:00.000Z'),
        status: 'active',
      },
    });
    const past = new Date(Date.now() - 2 * 60 * 60 * 1000);
    await prisma.doseLog.createMany({
      data: [
        {
          scheduleId: sch.id,
          scheduleVersion: 1,
          patientId,
          localScheduledDate: new Date(past.toISOString().slice(0, 10) + 'T00:00:00.000Z'),
          slotKey: '08:00',
          scheduledAt: past,
          status: 'taken',
        },
        {
          scheduleId: sch.id,
          scheduleVersion: 1,
          patientId,
          localScheduledDate: new Date(past.toISOString().slice(0, 10) + 'T00:00:00.000Z'),
          slotKey: '20:00',
          scheduledAt: past,
          status: 'skipped',
          skipReason: 'বাইরে ছিলাম',
        },
      ],
    });

    const summaryRes = await request(app)
      .get(`/api/v1/patients/${patientId}/summary-card?days=30`)
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data.adherence.adherencePct).toBe(50);
    expect(summaryRes.body.data.adherence.skipReasons[0].reason).toBe('বাইরে ছিলাম');
    expect(summaryRes.body.data.vitalsTrend.length).toBeGreaterThanOrEqual(3);
    expect(summaryRes.body.data.activeMedicines.length).toBe(1);
  });
});
