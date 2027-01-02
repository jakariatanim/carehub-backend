import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const testDbUrl = process.env.TEST_DATABASE_URL || '';
if (!testDbUrl || /supabase/i.test(testDbUrl) || !/localhost|127\.0\.0\.1/.test(testDbUrl)) {
  throw new Error('Test #3 must run ONLY on a local TEST_DATABASE_URL (never Supabase).');
}

// Point Prisma client to local TEST_DATABASE_URL before importing app/db modules.
process.env.DATABASE_URL = testDbUrl;

const [{ createApp }, { prisma, computeCompositionHash }, { config }, { calculateMonthlySavings }] =
  await Promise.all([
    import('../../src/app.js'),
    import('@carehub/db'),
    import('../../src/shared/config.js'),
    import('../../src/modules/medicines/service.js'),
  ]);

const { seedSagorProduction } = await import('../../../packages/db/seed/sagor/seed_production.js');
const { purgeTestData } = await import('../../../packages/db/seed/sagor/purge_test_data.js');

const app = createApp();
const TEST_PREFIX = 'TEST3-';
const TEST_USER_PHONE = '+8801799990003';
const PURGE_USER_PHONE = '+8801799990004';

let token = '';
let testUserId = '';
let napaId = '';
let renovaId = '';
let thyroxId = '';
let napaSyrupId = '';
let metIrId = '';
let metSrId = '';
let levo50McgId = '';
let levo50MgId = '';

describe('Test #3: composition_hash, is_nti, savings formula & medicines API', () => {
  beforeAll(async () => {
    await seedSagorProduction(prisma);

    // Isolated fixture user for authenticated API calls
    const user = await prisma.user.upsert({
      where: { phone: TEST_USER_PHONE },
      update: { isActive: true, isTestData: true, tokenVersion: 1, mustChangePassword: false },
      create: {
        name: 'Test 3 Patient',
        phone: TEST_USER_PHONE,
        passwordHash: '!TEST_ONLY_NO_LOGIN!',
        role: 'PATIENT',
        isActive: true,
        isTestData: true,
      },
    });
    testUserId = user.id;
    token = jwt.sign({ sub: user.id, tv: user.tokenVersion, role: user.role }, config.jwtSecret, {
      expiresIn: '1h',
    });

    // Fetch seeded Sagor brands
    const [napa, renova, thyrox, syrup] = await Promise.all([
      prisma.brand.findUniqueOrThrow({ where: { medicineCode: 'SAG-PARA-001' } }),
      prisma.brand.findUniqueOrThrow({ where: { medicineCode: 'SAG-PARA-003' } }),
      prisma.brand.findUniqueOrThrow({ where: { medicineCode: 'SAG-LEVO-001' } }),
      prisma.brand.findUniqueOrThrow({ where: { medicineCode: 'SAG-PARA-SYR-001' } }),
    ]);
    napaId = napa.id;
    renovaId = renova.id;
    thyroxId = thyrox.id;
    napaSyrupId = syrup.id;

    // Isolated fixtures for SR vs IR and 50mcg vs 50mg checks (do not touch Zakaria seed)
    const metGeneric = await prisma.generic.upsert({
      where: { nameEn: 'TEST3 Metformin Fixture' },
      update: { isNti: false },
      create: {
        nameEn: 'TEST3 Metformin Fixture',
        nameBn: 'টেস্ট মেটফরমিন',
        category: 'Diabetes',
        isNti: false,
      },
    });

    const levoGeneric = await prisma.generic.findUniqueOrThrow({ where: { nameEn: 'Levothyroxine' } });

    const irHash = computeCompositionHash({
      dosageForm: 'tablet',
      releaseType: 'IR',
      ingredients: [{ genericId: metGeneric.id, strengthValue: 500, strengthUnit: 'mg' }],
    });
    const srHash = computeCompositionHash({
      dosageForm: 'tablet',
      releaseType: 'SR',
      ingredients: [{ genericId: metGeneric.id, strengthValue: 500, strengthUnit: 'mg' }],
    });
    const mcgHash = computeCompositionHash({
      dosageForm: 'tablet',
      releaseType: 'IR',
      ingredients: [{ genericId: levoGeneric.id, strengthValue: 50, strengthUnit: 'mcg' }],
    });
    const mgHash = computeCompositionHash({
      dosageForm: 'tablet',
      releaseType: 'IR',
      ingredients: [{ genericId: levoGeneric.id, strengthValue: 50, strengthUnit: 'mg' }],
    });

    const metIr = await prisma.brand.upsert({
      where: { medicineCode: `${TEST_PREFIX}MET-IR` },
      update: { compositionHash: irHash, unitPrice: 6 },
      create: {
        medicineCode: `${TEST_PREFIX}MET-IR`,
        nameEn: 'TEST3 MetIR 500mg',
        nameBn: 'টেস্ট মেট আইআর ৫০০',
        company: 'TestCo',
        dosageForm: 'tablet',
        releaseType: 'IR',
        unitPrice: 6,
        priceUnit: 'piece',
        compositionHash: irHash,
        lastVerifiedAt: null,
        ingredients: {
          create: { genericId: metGeneric.id, strengthValue: 500, strengthUnit: 'mg' },
        },
      },
    });
    const metSr = await prisma.brand.upsert({
      where: { medicineCode: `${TEST_PREFIX}MET-SR` },
      update: { compositionHash: srHash, unitPrice: 4 },
      create: {
        medicineCode: `${TEST_PREFIX}MET-SR`,
        nameEn: 'TEST3 MetSR 500mg',
        nameBn: 'টেস্ট মেট এসআর ৫০০',
        company: 'TestCo',
        dosageForm: 'tablet',
        releaseType: 'SR',
        unitPrice: 4,
        priceUnit: 'piece',
        compositionHash: srHash,
        lastVerifiedAt: null,
        ingredients: {
          create: { genericId: metGeneric.id, strengthValue: 500, strengthUnit: 'mg' },
        },
      },
    });
    const levoMcg = await prisma.brand.upsert({
      where: { medicineCode: `${TEST_PREFIX}LEVO-MCG` },
      update: { compositionHash: mcgHash, unitPrice: 3 },
      create: {
        medicineCode: `${TEST_PREFIX}LEVO-MCG`,
        nameEn: 'TEST3 Levo 50mcg',
        nameBn: 'টেস্ট লেভো ৫০ মাইক্রোগ্রাম',
        company: 'TestCo',
        dosageForm: 'tablet',
        releaseType: 'IR',
        unitPrice: 3,
        priceUnit: 'piece',
        compositionHash: mcgHash,
        lastVerifiedAt: null,
        ingredients: {
          create: { genericId: levoGeneric.id, strengthValue: 50, strengthUnit: 'mcg' },
        },
      },
    });
    const levoMg = await prisma.brand.upsert({
      where: { medicineCode: `${TEST_PREFIX}LEVO-MG` },
      update: { compositionHash: mgHash, unitPrice: 1 },
      create: {
        medicineCode: `${TEST_PREFIX}LEVO-MG`,
        nameEn: 'TEST3 Levo 50mg',
        nameBn: 'টেস্ট লেভো ৫০ মি.গ্রা.',
        company: 'TestCo',
        dosageForm: 'tablet',
        releaseType: 'IR',
        unitPrice: 1,
        priceUnit: 'piece',
        compositionHash: mgHash,
        lastVerifiedAt: null,
        ingredients: {
          create: { genericId: levoGeneric.id, strengthValue: 50, strengthUnit: 'mg' },
        },
      },
    });

    metIrId = metIr.id;
    metSrId = metSr.id;
    levo50McgId = levoMcg.id;
    levo50MgId = levoMg.id;
  });

  afterAll(async () => {
    await prisma.brand.deleteMany({ where: { medicineCode: { startsWith: TEST_PREFIX } } });
    await prisma.generic.deleteMany({ where: { nameEn: 'TEST3 Metformin Fixture' } });
    await prisma.user.deleteMany({ where: { phone: { in: [TEST_USER_PHONE, PURGE_USER_PHONE] } } });
    await prisma.$disconnect();
  });

  it('normalizes 0.5g==500mg and 0.05mg==50mcg while keeping 50mcg!=50mg and SR!=IR', () => {
    const g05 = computeCompositionHash({
      dosageForm: 'tablet',
      releaseType: 'IR',
      ingredients: [{ genericId: 'g1', strengthValue: 0.5, strengthUnit: 'g' }],
    });
    const mg500 = computeCompositionHash({
      dosageForm: 'tablet',
      releaseType: 'IR',
      ingredients: [{ genericId: 'g1', strengthValue: 500, strengthUnit: 'mg' }],
    });
    const mg005 = computeCompositionHash({
      dosageForm: 'tablet',
      releaseType: 'IR',
      ingredients: [{ genericId: 'g1', strengthValue: 0.05, strengthUnit: 'mg' }],
    });
    const mcg50 = computeCompositionHash({
      dosageForm: 'tablet',
      releaseType: 'IR',
      ingredients: [{ genericId: 'g1', strengthValue: 50, strengthUnit: 'mcg' }],
    });
    const mg50 = computeCompositionHash({
      dosageForm: 'tablet',
      releaseType: 'IR',
      ingredients: [{ genericId: 'g1', strengthValue: 50, strengthUnit: 'mg' }],
    });
    const ir = computeCompositionHash({
      dosageForm: 'tablet',
      releaseType: 'IR',
      ingredients: [{ genericId: 'g1', strengthValue: 500, strengthUnit: 'mg' }],
    });
    const sr = computeCompositionHash({
      dosageForm: 'tablet',
      releaseType: 'SR',
      ingredients: [{ genericId: 'g1', strengthValue: 500, strengthUnit: 'mg' }],
    });

    expect(g05).toBe(mg500);
    expect(mg005).toBe(mcg50);
    expect(mcg50).not.toBe(mg50);
    expect(ir).not.toBe(sr);
  });

  it('allows public access to medicines search and validates parameters', async () => {
    const pubSearch = await request(app).get('/api/v1/medicines/search?q=Napa');
    expect(pubSearch.status).toBe(200);
    expect(pubSearch.body.success).toBe(true);

    const badUuid = await request(app)
      .get('/api/v1/medicines/not-a-uuid/alternatives')
      .set('Authorization', `Bearer ${token}`);
    expect(badUuid.status).toBe(400);

    const badUnits = await request(app)
      .get(`/api/v1/medicines/${napaId}/alternatives?weeklyUnits=-5`)
      .set('Authorization', `Bearer ${token}`);
    expect(badUnits.status).toBe(400);

    const missing = await request(app)
      .get('/api/v1/medicines/00000000-0000-0000-0000-000000000000/alternatives')
      .set('Authorization', `Bearer ${token}`);
    expect(missing.status).toBe(404);
  });

  it('searches medicines by English, Bangla, and generic name with verified last_verified_at', async () => {
    const byEn = await request(app)
      .get('/api/v1/medicines/search?q=Napa')
      .set('Authorization', `Bearer ${token}`);
    expect(byEn.status).toBe(200);
    expect(byEn.body.data.items.some((b: { medicine_code: string }) => b.medicine_code === 'SAG-PARA-001')).toBe(true);

    const byBn = await request(app)
      .get(encodeURI('/api/v1/medicines/search?q=নাপা'))
      .set('Authorization', `Bearer ${token}`);
    expect(byBn.status).toBe(200);
    expect(byBn.body.data.items.length).toBeGreaterThan(0);
    expect(byBn.body.data.items[0].last_verified_at).toBeTruthy();

    const byGeneric = await request(app)
      .get('/api/v1/medicines/search?q=Paracetamol')
      .set('Authorization', `Bearer ${token}`);
    expect(byGeneric.status).toBe(200);
    expect(byGeneric.body.data.items.length).toBeGreaterThanOrEqual(3);
  });

  it('computes monthly savings accurately for piece units and never mixes SR/IR or 50mcg/50mg', async () => {
    const res = await request(app)
      .get(`/api/v1/medicines/${napaId}/alternatives?weeklyUnits=14`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.is_nti).toBe(false);
    expect(res.body.data.savings_excluded).toBe(false);

    const renova = res.body.data.alternatives.find((a: { id: string }) => a.id === renovaId);
    expect(renova).toBeDefined();
    expect(renova.monthly_savings_bdt).toBe(calculateMonthlySavings(1.2, 1.2, 14));
    expect(renova.monthly_savings_bdt).toBe(0);

    // Positive savings check using verified MedEx BD Naproxen 500mg brands (Naprosyn 19 vs Sonap 10)
    const naprosyn = await prisma.brand.findUniqueOrThrow({ where: { medicineCode: 'SAG-NAPR-002' } });
    const sonap = await prisma.brand.findUniqueOrThrow({ where: { medicineCode: 'CH-VER-SONAP-500MG' } });
    const napRes = await request(app)
      .get(`/api/v1/medicines/${naprosyn.id}/alternatives?weeklyUnits=7`)
      .set('Authorization', `Bearer ${token}`);
    expect(napRes.status).toBe(200);
    const sonapAlt = napRes.body.data.alternatives.find((a: { id: string }) => a.id === sonap.id);
    expect(sonapAlt).toBeDefined();
    expect(sonapAlt.monthly_savings_bdt).toBe(calculateMonthlySavings(19, 10, 7));
    expect(sonapAlt.monthly_savings_bdt).toBeGreaterThan(0);

    // SR must never appear as alternative for IR
    const irRes = await request(app)
      .get(`/api/v1/medicines/${metIrId}/alternatives?weeklyUnits=7`)
      .set('Authorization', `Bearer ${token}`);
    expect(irRes.status).toBe(200);
    expect(irRes.body.data.alternatives.some((a: { id: string }) => a.id === metSrId)).toBe(false);

    // 50mg must never appear as alternative for 50mcg
    const mcgRes = await request(app)
      .get(`/api/v1/medicines/${levo50McgId}/alternatives?weeklyUnits=7`)
      .set('Authorization', `Bearer ${token}`);
    expect(mcgRes.status).toBe(200);
    expect(mcgRes.body.data.alternatives.some((a: { id: string }) => a.id === levo50MgId)).toBe(false);
  });

  it('excludes Levothyroxine (is_nti=true) and bottle units from savings totals', async () => {
    const ntiRes = await request(app)
      .get(`/api/v1/medicines/${thyroxId}/alternatives?weeklyUnits=7`)
      .set('Authorization', `Bearer ${token}`);

    expect(ntiRes.status).toBe(200);
    expect(ntiRes.body.data.is_nti).toBe(true);
    expect(ntiRes.body.data.savings_excluded).toBe(true);
    expect(ntiRes.body.data.savings_warning_bn).toContain('NTI');
    expect(ntiRes.body.data.alternatives.length).toBeGreaterThanOrEqual(2);
    for (const alt of ntiRes.body.data.alternatives) {
      expect(alt.savings_excluded).toBe(true);
      expect(alt.monthly_savings_bdt).toBeNull();
    }

    const bottleRes = await request(app)
      .get(`/api/v1/medicines/${napaSyrupId}/alternatives?weeklyUnits=7`)
      .set('Authorization', `Bearer ${token}`);
    expect(bottleRes.status).toBe(200);
    expect(bottleRes.body.data.savings_excluded).toBe(true);
  });

  it('purgeTestData deletes only isTestData users and preserves catalog', async () => {
    await prisma.user.create({
      data: {
        name: 'Disposable Test User',
        phone: PURGE_USER_PHONE,
        passwordHash: '!TEST_ONLY!',
        role: 'PATIENT',
        isTestData: true,
      },
    });

    const beforeBrands = await prisma.brand.count();
    const summary = await purgeTestData(prisma);
    expect(summary.deletedUsers).toBeGreaterThanOrEqual(1);
    const afterBrands = await prisma.brand.count();
    expect(afterBrands).toBe(beforeBrands);

    const deletedUser = await prisma.user.findUnique({ where: { phone: PURGE_USER_PHONE } });
    expect(deletedUser).toBeNull();

    // Recreate testUserId cleanly for afterAll hook consistency
    expect(testUserId).toBeTruthy();
  });
});
