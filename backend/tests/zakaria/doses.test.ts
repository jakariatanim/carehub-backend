import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '@carehub/db';
import { createApp } from '../../src/app.js';
import { localDateTimeToUtc } from '../../src/modules/schedules/dose-generator.js';

const testDbUrl =
  process.env.TEST_DATABASE_URL || 'postgresql://carehub:carehub@localhost:15432/carehub_test';

function assertLocalTestDb(urlStr: string) {
  const host = new URL(urlStr).hostname;
  if (host !== 'localhost' && host !== '127.0.0.1' && host !== 'postgres') {
    throw new Error(`Refusing to run tests on non-local DB host: ${host}`);
  }
}

describe('Tests #5 & #6: Timezone golden rule, PRN isolation, atomic stockDeducted, Undo & 20-min guard', () => {
  const app = createApp();
  const suffix = `${Date.now()}`.slice(-6);
  const patientPhone = `+8801755${suffix}`;
  const caregiverPhone = `+8801855${suffix}`;
  const createdPhones = [patientPhone, caregiverPhone];

  let patientId = '';
  let patientToken = '';
  let caregiverToken = '';
  let scheduleId = '';
  let prnScheduleId = '';
  let dose1Id = '';
  let dose2Id = '';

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

    // Patient in Asia/Dhaka (+06:00), Caregiver in America/New_York (-05:00)
    const pt = await request(app).post('/api/v1/auth/register').send({
      name: 'Patient Dhaka',
      phone: patientPhone,
      email: `dose-pt-${suffix}@test.local`,
      password: 'Password123!',
      role: 'PATIENT',
      timezone: 'Asia/Dhaka',
      consentAccepted: true,
    });
    expect(pt.status).toBe(201);
    patientToken = pt.body.data.token;
    patientId = pt.body.data.user.id;

    const cg = await request(app).post('/api/v1/auth/register').send({
      name: 'Caregiver NY',
      phone: caregiverPhone,
      email: `dose-cg-${suffix}@test.local`,
      password: 'Password123!',
      role: 'CAREGIVER',
      timezone: 'America/New_York',
      consentAccepted: true,
    });
    expect(cg.status).toBe(201);
    caregiverToken = cg.body.data.token;
    const caregiverId = cg.body.data.user.id;

    await prisma.caregiverLink.create({
      data: {
        patientId,
        caregiverId,
        permission: 'PRIMARY',
        status: 'approved',
      },
    });
  });

  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  it('Test #5: converts schedule times using patient.timezone (Asia/Dhaka), NOT caregiver timezone', () => {
    // 08:00 Asia/Dhaka (+06:00) must be 02:00 UTC
    const utc = localDateTimeToUtc('2026-12-30', '08:00', 'Asia/Dhaka');
    expect(utc.toISOString()).toBe('2026-12-30T02:00:00.000Z');
  });

  it('Test #5: caregiver creates schedule & PRN schedule; doses stored in patient.timezone and PRN stays isolated', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const sch = await request(app)
      .post('/api/v1/schedules')
      .set('Authorization', `Bearer ${caregiverToken}`)
      .send({
        patientId,
        customName: 'Half-Tab Test',
        dosageQty: 0.5,
        dosageUnit: 'tablet',
        scheduleType: 'fixed_time',
        timeSlots: ['08:00', '20:00'],
        startDate: today,
        stockCount: 10,
      });
    expect(sch.status).toBe(201);
    scheduleId = sch.body.data.schedule.id;

    const todayRes = await request(app)
      .get(`/api/v1/patients/${patientId}/doses/today`)
      .set('Authorization', `Bearer ${caregiverToken}`);
    expect(todayRes.status).toBe(200);
    expect(todayRes.body.data.timezone).toBe('Asia/Dhaka');
    expect(todayRes.body.data.doses.length).toBe(2);

    const morningDose = todayRes.body.data.doses.find((d: { slotKey: string }) => d.slotKey === '08:00');
    const eveningDose = todayRes.body.data.doses.find((d: { slotKey: string }) => d.slotKey === '20:00');
    expect(morningDose).toBeTruthy();
    expect(eveningDose).toBeTruthy();
    expect(new Date(morningDose.scheduledAt).getUTCHours()).toBe(2); // 08:00 +06 => 02:00 UTC
    dose1Id = morningDose.id;
    dose2Id = eveningDose.id;

    // Create PRN schedule and ensure it creates 0 scheduled pending doses
    const prnSch = await request(app)
      .post('/api/v1/schedules')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        customName: 'PRN Fever Tab',
        dosageQty: 1,
        dosageUnit: 'tablet',
        scheduleType: 'prn',
        timeSlots: [],
        startDate: today,
        stockCount: 5,
      });
    expect(prnSch.status).toBe(201);
    prnScheduleId = prnSch.body.data.schedule.id;
    expect(prnSch.body.data.doses.created).toBe(0);
  });

  it('Test #6: 0.5 dose taken deducts 0.5, double-tap within 20 min returns 409, and Undo restores exact 0.5', async () => {
    // Take dose 1
    const take1 = await request(app)
      .patch(`/api/v1/doses/${dose1Id}/status`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ status: 'taken' });
    expect(take1.status).toBe(200);
    expect(take1.body.data.dose.status).toBe('taken');
    expect(take1.body.data.dose.stockDeducted).toBe(0.5);

    const afterTake = await prisma.schedule.findUniqueOrThrow({ where: { id: scheduleId } });
    expect(Number(afterTake.stockCount)).toBe(9.5);

    // Repeat taken on SAME dose is idempotent (no double deduction)
    const repeat = await request(app)
      .patch(`/api/v1/doses/${dose1Id}/status`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ status: 'taken' });
    expect(repeat.status).toBe(200);
    expect(repeat.body.data.alreadyTaken).toBe(true);
    const afterRepeat = await prisma.schedule.findUniqueOrThrow({ where: { id: scheduleId } });
    expect(Number(afterRepeat.stockCount)).toBe(9.5);

    // 20-minute double-tap guard on dose 2 of SAME schedule
    const guard = await request(app)
      .patch(`/api/v1/doses/${dose2Id}/status`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ status: 'taken' });
    expect(guard.status).toBe(409);
    expect(guard.body.error.code).toBe('DOUBLE_TAP_GUARD');

    // Undo dose 1 restores EXACT 0.5 -> stock returns to 10 (no free-pill bug!)
    const undo = await request(app)
      .patch(`/api/v1/doses/${dose1Id}/status`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ status: 'undo' });
    expect(undo.status).toBe(200);
    expect(undo.body.data.dose.status).toBe('pending');
    expect(undo.body.data.dose.stockDeducted).toBe(0);

    const afterUndo = await prisma.schedule.findUniqueOrThrow({ where: { id: scheduleId } });
    expect(Number(afterUndo.stockCount)).toBe(10);
  });

  it('supports skipped -> undo and PRN record -> undo (cancels & refunds stock)', async () => {
    const skipRes = await request(app)
      .patch(`/api/v1/doses/${dose2Id}/status`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ status: 'skipped', skipReason: 'Out of home' });
    expect(skipRes.status).toBe(200);
    expect(skipRes.body.data.dose.status).toBe('skipped');

    const undoSkip = await request(app)
      .patch(`/api/v1/doses/${dose2Id}/status`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ status: 'undo' });
    expect(undoSkip.status).toBe(200);
    expect(undoSkip.body.data.dose.status).toBe('pending');

    // Record PRN dose
    const prnRes = await request(app)
      .post('/api/v1/doses/prn')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ scheduleId: prnScheduleId });
    expect(prnRes.status).toBe(201);
    const prnDoseId = prnRes.body.data.dose.id;

    const afterPrn = await prisma.schedule.findUniqueOrThrow({ where: { id: prnScheduleId } });
    expect(Number(afterPrn.stockCount)).toBe(4);

    // Undo PRN dose -> status becomes cancelled and stock returns to 5
    const undoPrn = await request(app)
      .patch(`/api/v1/doses/${prnDoseId}/status`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ status: 'undo' });
    expect(undoPrn.status).toBe(200);
    expect(undoPrn.body.data.dose.status).toBe('cancelled');

    const afterPrnUndo = await prisma.schedule.findUniqueOrThrow({ where: { id: prnScheduleId } });
    expect(Number(afterPrnUndo.stockCount)).toBe(5);
  });
});
