import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '@carehub/db';
import { runOutageCheck } from '../../src/jobs/outage/index.js';
import { runDoseGenerator } from '../../src/jobs/dose-generator/index.js';
import { runCleanup } from '../../src/jobs/cleanup/index.js';

const testDbUrl =
  process.env.TEST_DATABASE_URL || 'postgresql://carehub:carehub@localhost:15432/carehub_test';

function assertLocalTestDb(urlStr: string) {
  const host = new URL(urlStr).hostname;
  if (host !== 'localhost' && host !== '127.0.0.1' && host !== 'postgres') {
    throw new Error(`Refusing to run tests on non-local DB host: ${host}`);
  }
}

describe('Test #8b: Worker outage summary, end_date auto-completion & cleanup', () => {
  const suffix = `${Date.now()}`.slice(-6);
  const phone = `+8801788${suffix}`;
  let patientId = '';
  let expiredScheduleId = '';
  let staleDoseId = '';

  async function cleanup() {
    if (patientId) {
      await prisma.alert.deleteMany({ where: { patientId } });
      await prisma.doseLog.deleteMany({ where: { patientId } });
      await prisma.schedule.deleteMany({ where: { patientId } });
      await prisma.user.deleteMany({ where: { id: patientId } });
    }
    await prisma.rateLimit.deleteMany({ where: { keyHash: `expired-test-${suffix}` } });
  }

  beforeAll(async () => {
    assertLocalTestDb(testDbUrl);
    const user = await prisma.user.create({
      data: {
        name: 'Outage Patient',
        phone,
        passwordHash: 'hash',
        role: 'PATIENT',
        timezone: 'Asia/Dhaka',
      },
    });
    patientId = user.id;

    // Expired schedule (endDate in past)
    const expSch = await prisma.schedule.create({
      data: {
        patientId,
        customName: 'Expired Med',
        dosageQty: 1,
        dosageUnit: 'tablet',
        scheduleType: 'fixed_time',
        timeSlots: ['08:00'],
        startDate: new Date('2020-01-01T00:00:00.000Z'),
        endDate: new Date('2020-01-05T00:00:00.000Z'),
        status: 'active',
      },
    });
    expiredScheduleId = expSch.id;

    // Active schedule with a pending dose > 3 hours overdue
    const actSch = await prisma.schedule.create({
      data: {
        patientId,
        customName: 'Overdue Med',
        dosageQty: 1,
        dosageUnit: 'tablet',
        scheduleType: 'fixed_time',
        timeSlots: ['08:00'],
        startDate: new Date('2026-12-01T00:00:00.000Z'),
        status: 'active',
      },
    });

    const threeHoursAgo = new Date(Date.now() - 3 * 60 * 60 * 1000);
    const dose = await prisma.doseLog.create({
      data: {
        scheduleId: actSch.id,
        scheduleVersion: 1,
        patientId,
        localScheduledDate: new Date(threeHoursAgo.toISOString().slice(0, 10) + 'T00:00:00.000Z'),
        slotKey: '08:00',
        scheduledAt: threeHoursAgo,
        status: 'pending',
      },
    });
    staleDoseId = dose.id;

    await prisma.rateLimit.create({
      data: {
        keyHash: `expired-test-${suffix}`,
        windowStart: new Date(Date.now() - 3 * 60 * 60 * 1000),
        attemptCount: 2,
      },
    });
  });

  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  it('auto-completes expired schedules in runDoseGenerator', async () => {
    await runDoseGenerator(new Date());
    const after = await prisma.schedule.findUniqueOrThrow({ where: { id: expiredScheduleId } });
    expect(after.status).toBe('completed');
  });

  it('marks >2h stale doses as missed and sends ONE deduplicated OUTAGE_SUMMARY', async () => {
    const first = await runOutageCheck(new Date());
    expect(first.markedMissed).toBeGreaterThanOrEqual(1);

    const doseAfter = await prisma.doseLog.findUniqueOrThrow({ where: { id: staleDoseId } });
    expect(doseAfter.status).toBe('missed');

    const alerts1 = await prisma.alert.findMany({
      where: { patientId, type: 'OUTAGE_SUMMARY' },
    });
    expect(alerts1.length).toBe(1);

    // Re-running must NOT create duplicate alerts
    await runOutageCheck(new Date());
    const alerts2 = await prisma.alert.findMany({
      where: { patientId, type: 'OUTAGE_SUMMARY' },
    });
    expect(alerts2.length).toBe(1);
  });

  it('cleans expired rate_limits rows in runCleanup', async () => {
    const res = await runCleanup(new Date());
    expect(res.deletedRateLimits).toBeGreaterThanOrEqual(1);
  });
});
