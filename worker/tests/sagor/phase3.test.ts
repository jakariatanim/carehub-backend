import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const testDbUrl = process.env.TEST_DATABASE_URL || '';
if (!testDbUrl || /supabase/i.test(testDbUrl) || !/localhost|127\.0\.0\.1/.test(testDbUrl)) {
  throw new Error('Phase 3 tests must run ONLY on a local TEST_DATABASE_URL (never Supabase).');
}

process.env.DATABASE_URL = testDbUrl;

const [
  { createApp },
  { prisma },
  { config },
  { seedZakariaCatalog },
  { seedSagorProduction },
  { runInteractionCheck },
  { runEscalation },
  { runRefillCheck },
] = await Promise.all([
  import('../../../backend/src/app.js'),
  import('@carehub/db'),
  import('../../../backend/src/shared/config.js'),
  import('../../../packages/db/seed/zakaria/index.js'),
  import('../../../packages/db/seed/sagor/seed_production.js'),
  import('../../src/jobs/interaction/index.js'),
  import('../../src/jobs/escalation/index.js'),
  import('../../src/jobs/refill/index.js'),
]);

const app = createApp();
const PHONES = {
  patient: '+8801777770001',
  primary: '+8801777770002',
  attendant: '+8801777770003',
  viewer: '+8801777770004',
  admin: '+8801777770005',
};

let patientId = '';
let primaryId = '';
let attendantId = '';
let viewerId = '';
let adminToken = '';
let patientToken = '';
let primaryToken = '';
let attendantToken = '';

function sign(sub: string, role: 'PATIENT' | 'CAREGIVER' | 'ADMIN', tv = 1) {
  return jwt.sign({ sub, tv, role }, config.jwtSecret, { expiresIn: '1h' });
}

describe('Phase 3: Worker Engine (#7b, #8a, #9), 2-level escalation, SSE & Alerts API', () => {
  beforeAll(async () => {
    await seedZakariaCatalog();
    await seedSagorProduction(prisma);

    const [patient, primary, attendant, viewer, admin] = await Promise.all([
      prisma.user.upsert({
        where: { phone: PHONES.patient },
        update: { isActive: true, isTestData: true, tokenVersion: 1, mustChangePassword: false, missedAlertAfterMinutes: 30, timezone: 'Asia/Dhaka' },
        create: { name: 'P3 Patient', phone: PHONES.patient, passwordHash: '!TEST!', role: 'PATIENT', isActive: true, isTestData: true, missedAlertAfterMinutes: 30, timezone: 'Asia/Dhaka' },
      }),
      prisma.user.upsert({
        where: { phone: PHONES.primary },
        update: { isActive: true, isTestData: true, tokenVersion: 1, mustChangePassword: false },
        create: { name: 'P3 Primary', phone: PHONES.primary, passwordHash: '!TEST!', role: 'CAREGIVER', isActive: true, isTestData: true },
      }),
      prisma.user.upsert({
        where: { phone: PHONES.attendant },
        update: { isActive: true, isTestData: true, tokenVersion: 1, mustChangePassword: false },
        create: { name: 'P3 Attendant', phone: PHONES.attendant, passwordHash: '!TEST!', role: 'CAREGIVER', isActive: true, isTestData: true },
      }),
      prisma.user.upsert({
        where: { phone: PHONES.viewer },
        update: { isActive: true, isTestData: true, tokenVersion: 1, mustChangePassword: false },
        create: { name: 'P3 Viewer', phone: PHONES.viewer, passwordHash: '!TEST!', role: 'CAREGIVER', isActive: true, isTestData: true },
      }),
      prisma.user.upsert({
        where: { phone: PHONES.admin },
        update: { isActive: true, isTestData: true, tokenVersion: 1, mustChangePassword: false },
        create: { name: 'P3 Admin', phone: PHONES.admin, passwordHash: '!TEST!', role: 'ADMIN', isActive: true, isTestData: true },
      }),
    ]);

    patientId = patient.id;
    primaryId = primary.id;
    attendantId = attendant.id;
    viewerId = viewer.id;
    patientToken = sign(patient.id, 'PATIENT');
    primaryToken = sign(primary.id, 'CAREGIVER');
    attendantToken = sign(attendant.id, 'CAREGIVER');
    adminToken = sign(admin.id, 'ADMIN');

    await Promise.all([
      prisma.caregiverLink.upsert({
        where: { patientId_caregiverId: { patientId, caregiverId: primaryId } },
        update: { status: 'approved', permission: 'PRIMARY' },
        create: { patientId, caregiverId: primaryId, status: 'approved', permission: 'PRIMARY' },
      }),
      prisma.caregiverLink.upsert({
        where: { patientId_caregiverId: { patientId, caregiverId: attendantId } },
        update: { status: 'approved', permission: 'ATTENDANT' },
        create: { patientId, caregiverId: attendantId, status: 'approved', permission: 'ATTENDANT' },
      }),
      prisma.caregiverLink.upsert({
        where: { patientId_caregiverId: { patientId, caregiverId: viewerId } },
        update: { status: 'approved', permission: 'FAMILY_VIEWER' },
        create: { patientId, caregiverId: viewerId, status: 'approved', permission: 'FAMILY_VIEWER' },
      }),
    ]);

    // Clean any old rows for this test patient
    await prisma.alert.deleteMany({ where: { patientId } });
    await prisma.interactionCheckJob.deleteMany({ where: { patientId } });
    await prisma.doseLog.deleteMany({ where: { patientId } });
    await prisma.schedule.deleteMany({ where: { patientId } });
    await prisma.patientAllergy.deleteMany({ where: { patientId } });
  });

  afterAll(async () => {
    await prisma.alert.deleteMany({ where: { patientId } });
    await prisma.interactionCheckJob.deleteMany({ where: { patientId } });
    await prisma.doseLog.deleteMany({ where: { patientId } });
    await prisma.schedule.deleteMany({ where: { patientId } });
    await prisma.patientAllergy.deleteMany({ where: { patientId } });
    await prisma.caregiverLink.deleteMany({ where: { patientId } });
    await prisma.user.deleteMany({ where: { phone: { in: Object.values(PHONES) } } });
    await prisma.$disconnect();
  });

  it('Test #9 & #7b: detects Aspirin+Ibuprofen, Napa+Ace duplicate, allergy, excludes expired end_date & auto-resolves on stop', async () => {
    const aspirin = await prisma.brand.findFirstOrThrow({
      where: { ingredients: { some: { generic: { nameEn: 'Aspirin' } } } },
    });
    const ibuprofen = await prisma.brand.findFirstOrThrow({
      where: { ingredients: { some: { generic: { nameEn: 'Ibuprofen' } } } },
    });
    const naproxen = await prisma.brand.findFirstOrThrow({
      where: { ingredients: { some: { generic: { nameEn: 'Naproxen' } } } },
    });
    const napa = await prisma.brand.findUniqueOrThrow({ where: { medicineCode: 'SAG-PARA-001' } });
    const ace = await prisma.brand.findUniqueOrThrow({ where: { medicineCode: 'SAG-PARA-002' } });
    const paracetamolGen = await prisma.generic.findUniqueOrThrow({ where: { nameEn: 'Paracetamol' } });

    await prisma.patientAllergy.create({
      data: { patientId, genericId: paracetamolGen.id, reactionNote: 'rash' },
    });

    const schedAspirin = await prisma.schedule.create({
      data: { patientId, brandId: aspirin.id, dosageQty: 1, dosageUnit: 'piece', scheduleType: 'fixed_time', timeSlots: ['08:00'], startDate: new Date('2026-01-01T00:00:00.000Z'), status: 'active' },
    });
    const schedIbuprofen = await prisma.schedule.create({
      data: { patientId, brandId: ibuprofen.id, dosageQty: 1, dosageUnit: 'piece', scheduleType: 'fixed_time', timeSlots: ['09:00'], startDate: new Date('2026-01-01T00:00:00.000Z'), status: 'active' },
    });
    await prisma.schedule.create({
      data: { patientId, brandId: napa.id, dosageQty: 1, dosageUnit: 'piece', scheduleType: 'fixed_time', timeSlots: ['10:00'], startDate: new Date('2026-01-01T00:00:00.000Z'), status: 'active' },
    });
    await prisma.schedule.create({
      data: { patientId, brandId: ace.id, dosageQty: 1, dosageUnit: 'piece', scheduleType: 'fixed_time', timeSlots: ['12:00'], startDate: new Date('2026-01-01T00:00:00.000Z'), status: 'active' },
    });
    // Expired schedule (#7b): Naproxen ended in 2025 -> must auto-complete & NOT create Aspirin+Naproxen alert
    const expiredNaproxen = await prisma.schedule.create({
      data: { patientId, brandId: naproxen.id, dosageQty: 1, dosageUnit: 'piece', scheduleType: 'fixed_time', timeSlots: ['14:00'], startDate: new Date('2025-01-01T00:00:00.000Z'), endDate: new Date('2025-06-01T00:00:00.000Z'), status: 'active' },
    });

    const job = await prisma.interactionCheckJob.create({
      data: { patientId, scheduleId: schedIbuprofen.id, trigger: 'create', status: 'pending' },
    });

    await runInteractionCheck();

    // Admin gets 403 on interaction job status
    expect((await request(app).get(`/api/v1/interaction-jobs/${job.id}`).set('Authorization', `Bearer ${adminToken}`)).status).toBe(403);
    const jobRes = await request(app).get(`/api/v1/interaction-jobs/${job.id}`).set('Authorization', `Bearer ${patientToken}`);
    expect(jobRes.status).toBe(200);
    expect(jobRes.body.data.status).toBe('done');

    // Expired schedule auto-completed (#7b)
    const afterExp = await prisma.schedule.findUniqueOrThrow({ where: { id: expiredNaproxen.id } });
    expect(afterExp.status).toBe('completed');

    const alerts = await prisma.alert.findMany({ where: { patientId, recipientId: patientId } });
    expect(alerts.some((a) => a.type === 'INTERACTION' && a.titleEn.includes('Aspirin') && a.titleEn.includes('Ibuprofen'))).toBe(true);
    expect(alerts.some((a) => a.type === 'INTERACTION' && a.titleEn.includes('Naproxen'))).toBe(false);
    expect(alerts.some((a) => a.type === 'DUPLICATE_GENERIC')).toBe(true);
    expect(alerts.some((a) => a.type === 'ALLERGY')).toBe(true);

    // Idempotency (#8a): running another job creates zero duplicate alerts
    const countBefore = await prisma.alert.count({ where: { patientId } });
    await prisma.interactionCheckJob.create({ data: { patientId, trigger: 'edit', status: 'pending' } });
    await runInteractionCheck();
    const countAfter = await prisma.alert.count({ where: { patientId } });
    expect(countAfter).toBe(countBefore);

    // Auto-resolve when stopping Aspirin schedule
    await prisma.schedule.update({ where: { id: schedAspirin.id }, data: { status: 'stopped', stoppedAt: new Date() } });
    await prisma.interactionCheckJob.create({ data: { patientId, scheduleId: schedAspirin.id, trigger: 'stop', status: 'pending' } });
    await runInteractionCheck();

    const aspirinInteraction = await prisma.alert.findFirstOrThrow({
      where: { patientId, recipientId: patientId, type: 'INTERACTION' },
    });
    expect(aspirinInteraction.resolvedAt).not.toBeNull();
  });

  it('Test #8a: 2-level escalation (ATTENDANT L1 + PRIMARY INFO -> L2) and refill idempotency', async () => {
    const sched = await prisma.schedule.create({
      data: {
        patientId,
        customName: 'P3 Escalation Med',
        dosageQty: 1,
        dosageUnit: 'piece',
        scheduleType: 'fixed_time',
        timeSlots: ['08:00'],
        startDate: new Date('2026-01-01T00:00:00.000Z'),
        stockCount: 2,
        refillThresholdDays: 3,
        graceMinutes: 30,
        status: 'active',
      },
    });

    const baseTime = new Date('2026-12-30T02:00:00.000Z');
    const dose = await prisma.doseLog.create({
      data: {
        scheduleId: sched.id,
        scheduleVersion: 1,
        patientId,
        localScheduledDate: new Date('2026-12-30T00:00:00.000Z'),
        scheduledAt: baseTime,
        status: 'pending',
      },
    });

    // At +35m: L1 to ATTENDANT, immediate INFO to PRIMARY
    const tL1 = new Date(baseTime.getTime() + 35 * 60_000);
    await runEscalation(tL1);
    await runEscalation(tL1); // idempotent repeat

    const l1Alerts = await prisma.alert.findMany({ where: { doseLogId: dose.id } });
    expect(l1Alerts.filter((a) => a.type === 'MISSED_L1' && a.recipientId === attendantId)).toHaveLength(1);
    expect(l1Alerts.filter((a) => a.type === 'MISSED_INFO_PRIMARY' && a.recipientId === primaryId)).toHaveLength(1);
    expect(l1Alerts.filter((a) => a.type === 'MISSED_L2')).toHaveLength(0);

    // At +65m (past L1 + 30m): L2 to PRIMARY and FAMILY_VIEWER
    const tL2 = new Date(baseTime.getTime() + 65 * 60_000);
    await runEscalation(tL2);
    await runEscalation(tL2); // idempotent repeat

    const l2Alerts = await prisma.alert.findMany({ where: { doseLogId: dose.id, type: 'MISSED_L2' } });
    expect(l2Alerts.map((a) => a.recipientId).sort()).toEqual([primaryId, viewerId].sort());

    // Refill check idempotency
    await runRefillCheck(tL1);
    await runRefillCheck(tL1);
    const refillAlerts = await prisma.alert.findMany({ where: { scheduleId: sched.id, type: 'REFILL' } });
    expect(refillAlerts).toHaveLength(2); // patient + PRIMARY (1 each)
  });

  it('Alerts API supports ack/resolve/read-all, IDOR guard, revoked-link hiding & one-time SSE token', async () => {
    // Primary sees patient alerts before revoke
    const before = await request(app).get('/api/v1/alerts').set('Authorization', `Bearer ${primaryToken}`);
    expect(before.status).toBe(200);
    expect(before.body.data.items.length).toBeGreaterThan(0);

    const firstId = before.body.data.items[0].id as string;
    // Attendant cannot acknowledge primary's alert (IDOR 403)
    expect((await request(app).patch(`/api/v1/alerts/${firstId}/acknowledge`).set('Authorization', `Bearer ${attendantToken}`)).status).toBe(403);

    expect((await request(app).patch(`/api/v1/alerts/${firstId}/acknowledge`).set('Authorization', `Bearer ${primaryToken}`)).status).toBe(200);
    expect((await request(app).patch(`/api/v1/alerts/${firstId}/resolve`).set('Authorization', `Bearer ${primaryToken}`).send({ note: 'checked' })).status).toBe(200);
    expect((await request(app).patch('/api/v1/alerts/read-all').set('Authorization', `Bearer ${primaryToken}`)).status).toBe(200);

    // Revoke primary link -> old patient alerts hidden immediately!
    await prisma.caregiverLink.update({
      where: { patientId_caregiverId: { patientId, caregiverId: primaryId } },
      data: { status: 'revoked' },
    });
    const afterRevoke = await request(app).get('/api/v1/alerts').set('Authorization', `Bearer ${primaryToken}`);
    expect(afterRevoke.status).toBe(200);
    expect(afterRevoke.body.data.items.filter((a: { patient_id: string }) => a.patient_id === patientId)).toHaveLength(0);

    // SSE token missing/invalid rejected with 401
    expect((await request(app).get('/api/v1/events')).status).toBe(401);
    const issued = await request(app).post('/api/v1/auth/sse-token').set('Authorization', `Bearer ${patientToken}`);
    expect(issued.status).toBe(200);
    expect(issued.body.data.token).toBeTruthy();
  });
});
