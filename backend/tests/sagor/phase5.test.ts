import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const testDbUrl = process.env.TEST_DATABASE_URL || '';
if (!testDbUrl || /supabase/i.test(testDbUrl) || !/localhost|127\.0\.0\.1/.test(testDbUrl)) {
  throw new Error('Test #10 must run ONLY on a local TEST_DATABASE_URL (never Supabase).');
}

process.env.DATABASE_URL = testDbUrl;

const [{ createApp }, { prisma }, { config }] = await Promise.all([
  import('../../src/app.js'),
  import('@carehub/db'),
  import('../../src/shared/config.js'),
]);

const app = createApp();
const PHONES = {
  admin: '+8801766660001',
  patient: '+8801766660002',
};

let adminId = '';
let patientId = '';
let adminToken = '';
let patientToken = '';
let failedJobId = '';

describe('Test #10: Admin ops privacy whitelist, jobs retry, data quality, audit logs & self-deactivate guard', () => {
  beforeAll(async () => {
    const [admin, patient] = await Promise.all([
      prisma.user.upsert({
        where: { phone: PHONES.admin },
        update: { isActive: true, isTestData: true, tokenVersion: 1, mustChangePassword: false },
        create: { name: 'T10 Admin', phone: PHONES.admin, passwordHash: '!TEST!', role: 'ADMIN', isActive: true, isTestData: true },
      }),
      prisma.user.upsert({
        where: { phone: PHONES.patient },
        update: { isActive: true, isTestData: true, tokenVersion: 1, mustChangePassword: false },
        create: { name: 'T10 Patient', phone: PHONES.patient, passwordHash: '!TEST!', role: 'PATIENT', isActive: true, isTestData: true },
      }),
    ]);

    adminId = admin.id;
    patientId = patient.id;
    adminToken = jwt.sign({ sub: admin.id, tv: 1, role: 'ADMIN' }, config.jwtSecret, { expiresIn: '1h' });
    patientToken = jwt.sign({ sub: patient.id, tv: 1, role: 'PATIENT' }, config.jwtSecret, { expiresIn: '1h' });

    const job = await prisma.interactionCheckJob.create({
      data: {
        patientId,
        trigger: 'create',
        status: 'failed',
        attempts: 1,
        lastError: 'test_failure',
        resultJson: { secret_health_field: 'NEVER_EXPOSED_TO_ADMIN' },
      },
    });
    failedJobId = job.id;
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { actorId: adminId } });
    await prisma.interactionCheckJob.deleteMany({ where: { patientId } });
    await prisma.user.deleteMany({ where: { phone: { in: Object.values(PHONES) } } });
    await prisma.$disconnect();
  });

  it('blocks non-admin from admin ops endpoints', async () => {
    expect((await request(app).get('/api/v1/admin/overview').set('Authorization', `Bearer ${patientToken}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/admin/jobs').set('Authorization', `Bearer ${patientToken}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/admin/audit-logs').set('Authorization', `Bearer ${patientToken}`)).status).toBe(403);
  });

  it('returns privacy-safe overview & data quality without health data', async () => {
    const ov = await request(app).get('/api/v1/admin/overview').set('Authorization', `Bearer ${adminToken}`);
    expect(ov.status).toBe(200);
    expect(ov.body.data.users.total).toBeGreaterThanOrEqual(2);
    expect(ov.body.data.jobs.failed).toBeGreaterThanOrEqual(1);

    const dq = await request(app).get('/api/v1/admin/data-quality').set('Authorization', `Bearer ${adminToken}`);
    expect(dq.status).toBe(200);
    expect(typeof dq.body.data.unverified_brands_count).toBe('number');
    expect(typeof dq.body.data.draft_interactions_count).toBe('number');
  });

  it('hides result_json and patientId from /admin/jobs and supports retry + bulk retry + audit logs', async () => {
    const jobsRes = await request(app)
      .get('/api/v1/admin/jobs?status=failed')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(jobsRes.status).toBe(200);
    const raw = JSON.stringify(jobsRes.body);
    expect(raw).not.toContain('NEVER_EXPOSED_TO_ADMIN');
    expect(raw).not.toContain('result_json');
    expect(raw).not.toContain('resultJson');
    expect(raw).not.toContain('patient_id');
    expect(raw).not.toContain(patientId);

    const singleRetry = await request(app)
      .post(`/api/v1/admin/jobs/${failedJobId}/retry`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(singleRetry.status).toBe(200);
    expect(singleRetry.body.data.status).toBe('pending');

    // Mark failed again and test bulk retry
    await prisma.interactionCheckJob.update({ where: { id: failedJobId }, data: { status: 'failed' } });
    const bulk = await request(app)
      .post('/api/v1/admin/jobs/retry-failed')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(bulk.status).toBe(200);
    expect(bulk.body.data.retried).toBeGreaterThanOrEqual(1);

    const audit = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(audit.status).toBe(200);
    expect(audit.body.data.items.length).toBeGreaterThanOrEqual(2);
    expect(audit.body.data.items.some((i: { action: string }) => i.action === 'JOB_RETRIED')).toBe(true);
    expect(audit.body.data.items.some((i: { action: string }) => i.action === 'JOBS_BULK_RETRIED')).toBe(true);
  });

  it('prevents admin self-deactivation with 400', async () => {
    const res = await request(app)
      .patch(`/api/v1/admin/users/${adminId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ is_active: false });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('SELF_DEACTIVATE_BLOCKED');
  });
});
