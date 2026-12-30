import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { prisma as defaultPrisma, type PrismaClient } from '../../src/index.js';
import { seedSagorProduction } from './seed_production.js';

export const SAGOR_DEV_PATIENT_PHONE = '+8801700000999';

export async function seedSagorDev(client: PrismaClient = defaultPrisma) {
  const summary = await seedSagorProduction(client);

  // Marked isTestData: true so purge_test_data.ts removes it cleanly without touching catalog data.
  // Password hash is a non-usable placeholder marker for dev catalog/demo isolation only.
  await client.user.upsert({
    where: { phone: SAGOR_DEV_PATIENT_PHONE },
    update: {
      name: 'Sagor Dev Patient (Demo)',
      isTestData: true,
      role: 'PATIENT',
    },
    create: {
      name: 'Sagor Dev Patient (Demo)',
      phone: SAGOR_DEV_PATIENT_PHONE,
      passwordHash: '!SEED_DEV_LOGIN_DISABLED!',
      role: 'PATIENT',
      timezone: 'Asia/Dhaka',
      language: 'bn',
      isTestData: true,
      isActive: true,
    },
  });

  return summary;
}

const isDirectRun =
  typeof process.argv[1] === 'string' && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isDirectRun) {
  seedSagorDev()
    .then((summary) => {
      console.log(
        `Sagor dev seed done: ${summary.genericsUpserted} generics, ${summary.brandsUpserted} brands, ${summary.rulesUpserted} draft rules upserted (+1 isTestData demo user).`,
      );
      if (summary.rulesSkippedMissingGeneric > 0) {
        console.warn(
          `Skipped ${summary.rulesSkippedMissingGeneric} interaction rules waiting for Zakaria generics: ${summary.missingGenerics.join(', ')}`,
        );
      }
    })
    .catch((err) => {
      console.error('Sagor dev seed failed:', err);
      process.exit(1);
    })
    .finally(async () => {
      await defaultPrisma.$disconnect();
    });
}
