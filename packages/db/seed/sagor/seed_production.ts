import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { prisma as defaultPrisma, type PrismaClient } from '../../src/index.js';
import { seedVerifiedCatalog } from '../zakaria/seed_verified_catalog.js';

export interface SagorSeedSummary {
  genericsUpserted: number;
  brandsUpserted: number;
  rulesUpserted: number;
  rulesSkippedMissingGeneric: number;
  missingGenerics: string[];
}

export async function seedSagorProduction(
  client: PrismaClient = defaultPrisma,
  options: { pruneUnverified?: boolean } = {},
): Promise<SagorSeedSummary> {
  const verified = await seedVerifiedCatalog(client, options);
  return {
    genericsUpserted: verified.genericsUpserted,
    brandsUpserted: verified.brandsCreated + verified.brandsUpdated,
    rulesUpserted: verified.interactionsUpserted,
    rulesSkippedMissingGeneric: 0,
    missingGenerics: [],
  };
}

const isDirectRun =
  typeof process.argv[1] === 'string' && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isDirectRun) {
  const pruneUnverified = process.argv.includes('--prune-unverified');
  seedSagorProduction(defaultPrisma, { pruneUnverified })
    .then((summary) => {
      console.log(
        `Sagor production seed done (verified catalog): ${summary.genericsUpserted} generics, ${summary.brandsUpserted} brands, ${summary.rulesUpserted} verified rules upserted.`,
      );
    })
    .catch((err) => {
      console.error('Sagor production seed failed:', err);
      process.exit(1);
    })
    .finally(async () => {
      await defaultPrisma.$disconnect();
    });
}
