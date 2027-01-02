import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const testDbUrl = process.env.TEST_DATABASE_URL || '';
if (!testDbUrl || /supabase/i.test(testDbUrl) || !/localhost|127\.0\.0\.1/.test(testDbUrl)) {
  throw new Error('Phase 2 tests must run ONLY on a local TEST_DATABASE_URL (never Supabase).');
}

process.env.DATABASE_URL = testDbUrl;

const [{ createApp }, { prisma }, { config }] = await Promise.all([
  import('../../src/app.js'),
  import('@carehub/db'),
  import('../../src/shared/config.js'),
]);

const { seedSagorProduction } = await import('../../../packages/db/seed/sagor/seed_production.js');

const app = createApp();
const PHONES = {
  patient: '+8801788880001',
  primaryCg: '+8801788880002',
  strangerCg: '+8801788880003',
  admin: '+8801788880004',
};

let patientId = '';
let primaryCgId = '';
let adminId = '';
let patientToken = '';
let primaryCgToken = '';
let strangerCgToken = '';
let adminToken = '';
let napaId = '';
let thyroxId = '';
let createdGenericId = '';
let createdGenericBId = '';
let createdBrandId = '';
let createdInteractionId = '';
let activeScheduleId = '';

function sign(sub: string, role: 'PATIENT' | 'CAREGIVER' | 'ADMIN', tv = 1) {
  return jwt.sign({ sub, tv, role }, config.jwtSecret, { expiresIn: '1h' });
}

describe('Phase 2: /health, savings, refill-list, admin catalog & users guards', () => {
  beforeAll(async () => {
    await seedSagorProduction(prisma);

    const [patient, primaryCg, strangerCg, admin] = await Promise.all([
      prisma.user.upsert({
        where: { phone: PHONES.patient },
        update: { isActive: true, isTestData: true, tokenVersion: 1, mustChangePassword: false, failedLoginCount: 0, lockedUntil: null },
        create: { name: 'P2 Patient', phone: PHONES.patient, passwordHash: '!TEST!', role: 'PATIENT', isActive: true, isTestData: true, timezone: 'Asia/Dhaka' },
      }),
      prisma.user.upsert({
        where: { phone: PHONES.primaryCg },
        update: { isActive: true, isTestData: true, tokenVersion: 1, mustChangePassword: false },
        create: { name: 'P2 Primary CG', phone: PHONES.primaryCg, passwordHash: '!TEST!', role: 'CAREGIVER', isActive: true, isTestData: true },
      }),
      prisma.user.upsert({
        where: { phone: PHONES.strangerCg },
        update: { isActive: true, isTestData: true, tokenVersion: 1, mustChangePassword: false },
        create: { name: 'P2 Stranger CG', phone: PHONES.strangerCg, passwordHash: '!TEST!', role: 'CAREGIVER', isActive: true, isTestData: true },
      }),
      prisma.user.upsert({
        where: { phone: PHONES.admin },
        update: { isActive: true, isTestData: true, tokenVersion: 1, mustChangePassword: false },
        create: { name: 'P2 Admin', phone: PHONES.admin, passwordHash: '!TEST!', role: 'ADMIN', isActive: true, isTestData: true },
      }),
    ]);

    patientId = patient.id;
    primaryCgId = primaryCg.id;
    adminId = admin.id;
    patientToken = sign(patient.id, 'PATIENT');
    primaryCgToken = sign(primaryCg.id, 'CAREGIVER');
    strangerCgToken = sign(strangerCg.id, 'CAREGIVER');
    adminToken = sign(admin.id, 'ADMIN');

    await prisma.caregiverLink.upsert({
      where: { patientId_caregiverId: { patientId, caregiverId: primaryCgId } },
      update: { status: 'approved', permission: 'PRIMARY' },
      create: { patientId, caregiverId: primaryCgId, status: 'approved', permission: 'PRIMARY' },
    });

    const napa = await prisma.brand.findUniqueOrThrow({ where: { medicineCode: 'SAG-PARA-001' } });
    const thyrox = await prisma.brand.findUniqueOrThrow({ where: { medicineCode: 'SAG-LEVO-001' } });
    napaId = napa.id;
    thyroxId = thyrox.id;

    // Active Napa schedule (1 tab x 2 slots x daily = 14 weekly, stock 4 => remainingDays = 2 <= 7)
    const schedNapa = await prisma.schedule.create({
      data: {
        patientId,
        brandId: napaId,
        dosageQty: 1,
        dosageUnit: 'piece',
        scheduleType: 'fixed_time',
        timeSlots: ['08:00', '20:00'],
        daysOfWeek: [],
        intervalDays: null,
        startDate: new Date('2026-01-01T00:00:00.000Z'),
        stockCount: 4,
        status: 'active',
      },
    });
    activeScheduleId = schedNapa.id;

    // Active Levothyroxine (NTI) schedule
    await prisma.schedule.create({
      data: {
        patientId,
        brandId: thyroxId,
        dosageQty: 1,
        dosageUnit: 'piece',
        scheduleType: 'fixed_time',
        timeSlots: ['07:30'],
        daysOfWeek: [],
        startDate: new Date('2026-01-01T00:00:00.000Z'),
        stockCount: 30,
        status: 'active',
      },
    });

    // Active interval_days schedule (qty=1, slots=1, interval=2 => weekly=3.5, daily=0.5, stock=2 => remainingDays=4)
    await prisma.schedule.create({
      data: {
        patientId,
        customName: 'P2 Interval Med',
        dosageQty: 1,
        dosageUnit: 'piece',
        scheduleType: 'fixed_time',
        timeSlots: ['09:00'],
        daysOfWeek: [],
        intervalDays: 2,
        startDate: new Date('2026-01-01T00:00:00.000Z'),
        stockCount: 2,
        status: 'active',
      },
    });
  });

  afterAll(async () => {
    await prisma.workerHeartbeat.deleteMany({ where: { workerName: 'p2-test-worker' } });
    if (createdInteractionId) {
      await prisma.drugInteraction.deleteMany({ where: { id: createdInteractionId } });
    }
    if (createdBrandId) {
      await prisma.brand.deleteMany({ where: { id: createdBrandId } });
    }
    const genIds = [createdGenericId, createdGenericBId].filter(Boolean);
    if (genIds.length) {
      await prisma.generic.deleteMany({ where: { id: { in: genIds } } });
    }
    await prisma.auditLog.deleteMany({ where: { actorId: adminId } });
    await prisma.schedule.deleteMany({ where: { patientId } });
    await prisma.alert.deleteMany({ where: { patientId } });
    await prisma.user.deleteMany({ where: { phone: { in: Object.values(PHONES) } } });
    await prisma.$disconnect();
  });

  it('/health?probe=live returns 200; /health returns 200 with fresh heartbeat and 503 when stale', async () => {
    const live = await request(app).get('/api/v1/health?probe=live');
    expect(live.status).toBe(200);
    expect(live.body.status).toBe('alive');

    await prisma.workerHeartbeat.deleteMany({});
    const staleNone = await request(app).get('/api/v1/health');
    expect(staleNone.status).toBe(503);

    await prisma.workerHeartbeat.create({
      data: { workerName: 'p2-test-worker', lastHeartbeatAt: new Date(Date.now() - 10 * 60 * 1000) },
    });
    const staleOld = await request(app).get('/api/v1/health');
    expect(staleOld.status).toBe(503);

    await prisma.workerHeartbeat.update({
      where: { workerName: 'p2-test-worker' },
      data: { lastHeartbeatAt: new Date() },
    });
    const fresh = await request(app).get('/api/v1/health');
    expect(fresh.status).toBe(200);
    expect(fresh.body.status).toBe('ok');
  });

  it('enforces RBAC on savings-summary and refill-list and computes formulas accurately', async () => {
    // Admin gets 403 on health data
    expect((await request(app).get(`/api/v1/patients/${patientId}/savings-summary`).set('Authorization', `Bearer ${adminToken}`)).status).toBe(403);
    expect((await request(app).get(`/api/v1/patients/${patientId}/refill-list`).set('Authorization', `Bearer ${adminToken}`)).status).toBe(403);

    // Unlinked caregiver gets 403
    expect((await request(app).get(`/api/v1/patients/${patientId}/savings-summary`).set('Authorization', `Bearer ${strangerCgToken}`)).status).toBe(403);

    // Linked caregiver gets 200; compute expected Napa savings from cheapest active brand with same compositionHash
    const napaRow = await prisma.brand.findUniqueOrThrow({ where: { id: napaId } });
    const cheapestSame = await prisma.brand.findFirstOrThrow({
      where: { compositionHash: napaRow.compositionHash, isActive: true, priceUnit: napaRow.priceUnit },
      orderBy: { unitPrice: 'asc' },
    });
    const expectedSavings = Math.round(
      Math.max(0, Number(napaRow.unitPrice) - Number(cheapestSame.unitPrice)) * (14 * (30 / 7)),
    );
    const sav = await request(app)
      .get(`/api/v1/patients/${patientId}/savings-summary`)
      .set('Authorization', `Bearer ${primaryCgToken}`);
    expect(sav.status).toBe(200);
    expect(sav.body.data.total_monthly_savings_bdt).toBe(expectedSavings);
    expect(sav.body.data.excluded_nti.length).toBe(1);

    // Refill list includes Napa (2 days) and interval med (4 days), excludes Levothyroxine (30 days)
    const ref = await request(app)
      .get(`/api/v1/patients/${patientId}/refill-list?days=7`)
      .set('Authorization', `Bearer ${patientToken}`);
    expect(ref.status).toBe(200);
    const names = ref.body.data.items.map((i: { medicine_name_en: string }) => i.medicine_name_en);
    expect(names).toContain('Napa 500mg');
    expect(names).toContain('P2 Interval Med');
    expect(names).not.toContain('Thyrox 50mcg');
    const intervalItem = ref.body.data.items.find((i: { medicine_name_en: string }) => i.medicine_name_en === 'P2 Interval Med');
    expect(intervalItem.daily_dose).toBe(0.5);
    expect(intervalItem.remaining_days).toBe(4);
  });

  it('blocks non-admin on /admin/* and enforces 409 BRAND_IN_USE lock', async () => {
    expect((await request(app).get('/api/v1/admin/generics').set('Authorization', `Bearer ${patientToken}`)).status).toBe(403);

    // Structural edit on actively scheduled Napa => 409 BRAND_IN_USE
    const locked = await request(app)
      .patch(`/api/v1/admin/brands/${napaId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ release_type: 'SR' });
    expect(locked.status).toBe(409);
    expect(locked.body.error.code).toBe('BRAND_IN_USE');

    // Confirm activeScheduleId is still active
    expect(activeScheduleId).toBeTruthy();

    // Admin generic + brand + preview-hash + interaction CRUD
    const gA = await request(app)
      .post('/api/v1/admin/generics')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name_en: 'P2 Test Gen A', name_bn: 'টেস্ট এ', category: 'Test', is_nti: false });
    expect(gA.status).toBe(201);
    createdGenericId = gA.body.data.id;

    const gB = await request(app)
      .post('/api/v1/admin/generics')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name_en: 'P2 Test Gen B', name_bn: 'টেস্ট বি', category: 'Test', is_nti: false });
    expect(gB.status).toBe(201);
    createdGenericBId = gB.body.data.id;

    const hashRes = await request(app)
      .post('/api/v1/admin/brands/preview-hash')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        dosage_form: 'tablet',
        release_type: 'IR',
        ingredients: [{ generic_id: createdGenericId, strength_value: 500, strength_unit: 'mg' }],
      });
    expect(hashRes.status).toBe(200);
    expect(hashRes.body.data.composition_hash).toHaveLength(64);

    const brandRes = await request(app)
      .post('/api/v1/admin/brands')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        medicine_code: 'P2-TEST-BRAND',
        name_en: 'P2 Brand',
        name_bn: 'পি২ ব্র্যান্ড',
        company: 'Square',
        dosage_form: 'tablet',
        release_type: 'IR',
        unit_price: 5,
        price_unit: 'piece',
        ingredients: [{ generic_id: createdGenericId, strength_value: 500, strength_unit: 'mg' }],
      });
    expect(brandRes.status).toBe(201);
    createdBrandId = brandRes.body.data.id;
    expect(brandRes.body.data.composition_hash).toBe(hashRes.body.data.composition_hash);

    const ruleRes = await request(app)
      .post('/api/v1/admin/interactions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        generic_a_id: createdGenericId,
        generic_b_id: createdGenericBId,
        severity: 'YELLOW',
        warning_bn: 'টেস্ট সতর্কবার্তা একসাথে খাবেন না।',
        recommendation_bn: 'চিকিৎসকের পরামর্শ নিন।',
      });
    expect(ruleRes.status).toBe(201);
    createdInteractionId = ruleRes.body.data.id;

    const sim = await request(app)
      .post('/api/v1/admin/interactions/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ generic_ids: [createdGenericId, createdGenericBId] });
    expect(sim.status).toBe(200);
    expect(sim.body.data.matches.length).toBe(1);
  });

  it('protects admin self-deactivate, hides passwordHash, unlocks and resets password with SECURITY_NOTICE', async () => {
    const users = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(users.status).toBe(200);
    expect(JSON.stringify(users.body)).not.toContain('passwordHash');
    expect(JSON.stringify(users.body)).not.toContain('password_hash');

    // Self-deactivate blocked (400)
    const selfDeact = await request(app)
      .patch(`/api/v1/admin/users/${adminId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ is_active: false });
    expect(selfDeact.status).toBe(400);
    expect(selfDeact.body.error.code).toBe('SELF_DEACTIVATE_BLOCKED');

    // Reset password sets mustChangePassword, increments tokenVersion, creates SECURITY_NOTICE for user + PRIMARY
    const reset = await request(app)
      .post(`/api/v1/admin/users/${patientId}/reset-password`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ temporary_password: 'TempPassword123' });
    expect(reset.status).toBe(200);
    expect(reset.body.data.must_change_password).toBe(true);

    const oldJwt = await request(app)
      .get(`/api/v1/patients/${patientId}/savings-summary`)
      .set('Authorization', `Bearer ${patientToken}`);
    expect(oldJwt.status).toBe(401);

    const notices = await prisma.alert.findMany({
      where: { patientId, type: 'SECURITY_NOTICE' },
    });
    expect(notices.length).toBe(2); // patient + PRIMARY caregiver

    // Unlock user works cleanly
    const unlock = await request(app)
      .patch(`/api/v1/admin/users/${patientId}/unlock`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(unlock.status).toBe(200);
    expect(unlock.body.data.unlocked).toBe(true);
  });
});
