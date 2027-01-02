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

// Valid 1x1 PNG buffer (67 bytes)
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

describe('Test #4: Prescriptions, image upload, safe brand switch & optimistic version lock', () => {
  const app = createApp();
  const suffix = `${Date.now()}`.slice(-6);
  const patientPhone = `+8801744${suffix}`;
  const viewerPhone = `+8801944${suffix}`;
  const primaryPhone = `+8801844${suffix}`;
  const adminPhone = `+8801544${suffix}`;
  const createdPhones = [patientPhone, viewerPhone, primaryPhone, adminPhone];

  let patientId = '';
  let patientToken = '';
  let viewerToken = '';
  let primaryToken = '';
  let adminToken = '';

  let brandAId = '';
  let brandBId = '';
  let prescriptionId = '';
  let scheduleId = '';
  let scheduleVersion = 1;
  let newScheduleId = '';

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
      await prisma.interactionCheckJob.deleteMany({ where: { patientId: { in: ids } } });
      await prisma.doseLog.deleteMany({ where: { patientId: { in: ids } } });
      await prisma.schedule.deleteMany({ where: { patientId: { in: ids } } });
      await prisma.prescriptionFile.deleteMany({
        where: { prescription: { patientId: { in: ids } } },
      });
      await prisma.prescription.deleteMany({ where: { patientId: { in: ids } } });
      await prisma.caregiverLink.deleteMany({
        where: { OR: [{ patientId: { in: ids } }, { caregiverId: { in: ids } }] },
      });
      await prisma.auditLog.deleteMany({ where: { actorId: { in: ids } } });
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }
    await prisma.rateLimit.deleteMany({});
  }

  beforeAll(async () => {
    assertLocalTestDb(testDbUrl);
    await cleanup();

    // Register patient, primary caregiver, family viewer
    const pt = await request(app).post('/api/v1/auth/register').send({
      name: 'Patient Four',
      phone: patientPhone,
      email: `sch-pt-${suffix}@test.local`,
      password: 'Password123!',
      role: 'PATIENT',
      consentAccepted: true,
    });
    expect(pt.status).toBe(201);
    patientToken = pt.body.data.token;
    patientId = pt.body.data.user.id;

    const pm = await request(app).post('/api/v1/auth/register').send({
      name: 'Primary Four',
      phone: primaryPhone,
      email: `sch-pm-${suffix}@test.local`,
      password: 'Password123!',
      role: 'CAREGIVER',
      consentAccepted: true,
    });
    expect(pm.status).toBe(201);
    primaryToken = pm.body.data.token;
    const primaryId = pm.body.data.user.id;

    const vw = await request(app).post('/api/v1/auth/register').send({
      name: 'Viewer Four',
      phone: viewerPhone,
      email: `sch-vw-${suffix}@test.local`,
      password: 'Password123!',
      role: 'CAREGIVER',
      consentAccepted: true,
    });
    expect(vw.status).toBe(201);
    viewerToken = vw.body.data.token;
    const viewerId = vw.body.data.user.id;

    await prisma.caregiverLink.createMany({
      data: [
        { patientId, caregiverId: primaryId, permission: 'PRIMARY', status: 'approved' },
        { patientId, caregiverId: viewerId, permission: 'FAMILY_VIEWER', status: 'approved' },
      ],
    });

    // Create an admin user directly in local test DB and log in
    const adminUser = await prisma.user.create({
      data: {
        name: 'Admin Four',
        phone: adminPhone,
        passwordHash: (
          await prisma.user.findUniqueOrThrow({ where: { id: patientId }, select: { passwordHash: true } })
        ).passwordHash,
        role: 'ADMIN',
        isActive: true,
      },
    });
    expect(adminUser.id).toBeTruthy();
    const adLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: adminPhone,
      password: 'Password123!',
    });
    expect(adLogin.status).toBe(200);
    adminToken = adLogin.body.data.token;

    // Pick 2 real seeded brands (fallback to creating temporary brands if empty)
    const brands = await prisma.brand.findMany({ where: { isActive: true }, take: 2 });
    if (brands.length >= 2) {
      brandAId = brands[0].id;
      brandBId = brands[1].id;
    } else {
      const g = await prisma.generic.create({
        data: { nameEn: `TestGen-${suffix}`, nameBn: 'টেস্ট', category: 'Test' },
      });
      const b1 = await prisma.brand.create({
        data: {
          medicineCode: `TST-A-${suffix}`,
          nameEn: 'Brand A',
          nameBn: 'ব্র্যান্ড এ',
          company: 'TestCo',
          dosageForm: 'tablet',
          releaseType: 'IR',
          unitPrice: 5,
          priceUnit: 'piece',
          compositionHash: `tablet|ir|${g.id}:500mg`,
        },
      });
      const b2 = await prisma.brand.create({
        data: {
          medicineCode: `TST-B-${suffix}`,
          nameEn: 'Brand B',
          nameBn: 'ব্র্যান্ড বি',
          company: 'TestCo',
          dosageForm: 'tablet',
          releaseType: 'IR',
          unitPrice: 3,
          priceUnit: 'piece',
          compositionHash: `tablet|ir|${g.id}:500mg`,
        },
      });
      brandAId = b1.id;
      brandBId = b2.id;
    }
  });

  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  it('blocks ADMIN and FAMILY_VIEWER from creating prescriptions', async () => {
    const adminRes = await request(app)
      .post('/api/v1/prescriptions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        patientId,
        doctorName: 'Dr. Test',
        prescribedDate: '2026-12-30',
      });
    expect(adminRes.status).toBe(403);

    const viewerRes = await request(app)
      .post('/api/v1/prescriptions')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({
        patientId,
        doctorName: 'Dr. Test',
        prescribedDate: '2026-12-30',
      });
    expect(viewerRes.status).toBe(403);
  });

  it('creates prescription, rejects fake image magic bytes, uploads valid PNG and serves private, no-store', async () => {
    const rxRes = await request(app)
      .post('/api/v1/prescriptions')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        doctorName: 'Dr. Rahman',
        diagnosis: 'Hypertension',
        prescribedDate: '2026-12-30',
        notes: 'Morning after food',
      });
    expect(rxRes.status).toBe(201);
    prescriptionId = rxRes.body.data.prescription.id;

    // Reject fake image bytes
    const fakeRes = await request(app)
      .post(`/api/v1/prescriptions/${prescriptionId}/image`)
      .set('Authorization', `Bearer ${patientToken}`)
      .set('Content-Type', 'image/png')
      .send(Buffer.from('not-a-real-png-file'));
    expect(fakeRes.status).toBe(400);
    expect(fakeRes.body.error.code).toBe('INVALID_IMAGE');

    // Upload real PNG via raw binary
    const uploadRes = await request(app)
      .post(`/api/v1/prescriptions/${prescriptionId}/image`)
      .set('Authorization', `Bearer ${patientToken}`)
      .set('Content-Type', 'image/png')
      .send(TINY_PNG);
    expect(uploadRes.status).toBe(200);
    expect(uploadRes.body.data.image.mimeType).toBe('image/png');

    // Serve image with Cache-Control: private, no-store
    const getImg = await request(app)
      .get(`/api/v1/prescriptions/${prescriptionId}/image`)
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(getImg.status).toBe(200);
    expect(getImg.headers['cache-control']).toBe('private, no-store');
    expect(getImg.headers['content-type']).toBe('image/png');
  });

  it('creates active schedule with immediate doses, and enforces PRN isolation', async () => {
    const today = new Date().toISOString().slice(0, 10);

    const schRes = await request(app)
      .post('/api/v1/schedules')
      .set('Authorization', `Bearer ${primaryToken}`)
      .send({
        patientId,
        prescriptionId,
        brandId: brandAId,
        dosageQty: 1,
        dosageUnit: 'tablet',
        scheduleType: 'fixed_time',
        timeSlots: ['08:00', '23:55'],
        startDate: today,
        stockCount: 30,
        refillThresholdDays: 5,
      });
    expect(schRes.status).toBe(201);
    scheduleId = schRes.body.data.schedule.id;
    scheduleVersion = schRes.body.data.schedule.version;
    expect(schRes.body.data.doses.created).toBeGreaterThanOrEqual(4);

    // PRN schedule should generate 0 pending doses
    const prnRes = await request(app)
      .post('/api/v1/schedules')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        brandId: brandAId,
        dosageQty: 1,
        dosageUnit: 'tablet',
        scheduleType: 'prn',
        timeSlots: [],
        startDate: today,
        stockCount: 10,
      });
    expect(prnRes.status).toBe(201);
    expect(prnRes.body.data.doses.created).toBe(0);
  });

  it('enforces optimistic version locking (409 on stale version)', async () => {
    // First update with current version succeeds and bumps version
    const okUpdate = await request(app)
      .patch(`/api/v1/schedules/${scheduleId}`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        version: scheduleVersion,
        dosageQty: 2,
      });
    expect(okUpdate.status).toBe(200);
    expect(okUpdate.body.data.schedule.version).toBe(scheduleVersion + 1);

    // Second update using stale version returns 409 VERSION_CONFLICT
    const staleUpdate = await request(app)
      .patch(`/api/v1/schedules/${scheduleId}`)
      .set('Authorization', `Bearer ${primaryToken}`)
      .send({
        version: scheduleVersion,
        dosageQty: 3,
      });
    expect(staleUpdate.status).toBe(409);
    expect(staleUpdate.body.error.code).toBe('VERSION_CONFLICT');
  });

  it('blocks switch-brand without confirmed:true or stock_count, and switches atomically with only >now doses', async () => {
    // Missing confirmed: true
    const noConfirm = await request(app)
      .post(`/api/v1/schedules/${scheduleId}/switch-brand`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        new_brand_id: brandBId,
        stock_count: 20,
      });
    expect(noConfirm.status).toBe(400);

    // Missing stock_count
    const noStock = await request(app)
      .post(`/api/v1/schedules/${scheduleId}/switch-brand`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        new_brand_id: brandBId,
        confirmed: true,
      });
    expect(noStock.status).toBe(400);

    // Create an open alert referencing the old schedule (as secondaryScheduleId too)
    await prisma.alert.create({
      data: {
        recipientId: patientId,
        patientId,
        secondaryScheduleId: scheduleId,
        type: 'INTERACTION',
        severity: 'YELLOW',
        dedupeKey: `TEST-SWITCH-${suffix}`,
        titleBn: 'টেস্ট',
        titleEn: 'Test',
        messageBn: 'টেস্ট',
        messageEn: 'Test',
      },
    });

    const beforeSwitch = Date.now();
    const switchRes = await request(app)
      .post(`/api/v1/schedules/${scheduleId}/switch-brand`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        new_brand_id: brandBId,
        stock_count: 20,
        confirmed: true,
      });
    expect(switchRes.status).toBe(201);
    expect(switchRes.body.data.oldSchedule.status).toBe('stopped');
    newScheduleId = switchRes.body.data.newSchedule.id;
    expect(switchRes.body.data.newSchedule.brandId).toBe(brandBId);
    expect(switchRes.body.data.newSchedule.stockCount).toBe(20);

    // Old future pending doses must be cancelled
    const remainingOldFuturePending = await prisma.doseLog.count({
      where: {
        scheduleId,
        status: 'pending',
        scheduledAt: { gt: new Date(beforeSwitch) },
      },
    });
    expect(remainingOldFuturePending).toBe(0);

    // Old alert (via secondaryScheduleId) must be resolved
    const openOldAlerts = await prisma.alert.count({
      where: { secondaryScheduleId: scheduleId, resolvedAt: null },
    });
    expect(openOldAlerts).toBe(0);

    // New schedule doses must ALL be strictly > beforeSwitch
    const newDoses = await prisma.doseLog.findMany({
      where: { scheduleId: newScheduleId },
    });
    expect(newDoses.length).toBeGreaterThan(0);
    for (const d of newDoses) {
      expect(d.scheduledAt.getTime()).toBeGreaterThan(beforeSwitch);
    }
  });

  it('restocks a schedule, increments refillCycle, and resolves REFILL alerts', async () => {
    await prisma.alert.create({
      data: {
        recipientId: patientId,
        patientId,
        scheduleId: newScheduleId,
        type: 'REFILL',
        severity: 'YELLOW',
        dedupeKey: `TEST-REFILL-${suffix}`,
        titleBn: 'রিফিল',
        titleEn: 'Refill',
        messageBn: 'স্টক কম',
        messageEn: 'Low stock',
      },
    });

    const restockRes = await request(app)
      .patch(`/api/v1/schedules/${newScheduleId}/restock`)
      .set('Authorization', `Bearer ${primaryToken}`)
      .send({ addCount: 30 });
    expect(restockRes.status).toBe(200);
    expect(restockRes.body.data.schedule.stockCount).toBe(50);
    expect(restockRes.body.data.schedule.refillCycle).toBe(2);
    expect(restockRes.body.data.schedule.refillAlertedAt).toBeNull();

    const openRefillAlerts = await prisma.alert.count({
      where: { scheduleId: newScheduleId, type: 'REFILL', resolvedAt: null },
    });
    expect(openRefillAlerts).toBe(0);
  });
});
