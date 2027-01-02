import 'dotenv/config';
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type {
  DosageForm,
  InteractionSeverity,
  PriceUnit,
  ReleaseType,
  ReviewStatus,
  StrengthUnit,
} from '@prisma/client';
import {
  computeCompositionHash,
  prisma as defaultPrisma,
  type PrismaClient,
} from '../../src/index.js';

interface VerifiedGeneric {
  nameEn: string;
  nameBn: string;
  category: string;
  isNti: boolean;
}

interface VerifiedIngredient {
  genericNameEn: string;
  strengthValue: number;
  strengthUnit: StrengthUnit;
}

interface VerifiedBrand {
  medicineCode: string;
  nameEn: string;
  nameBn: string;
  company: string;
  dosageForm: DosageForm;
  releaseType: ReleaseType;
  unitPrice: number;
  priceUnit: PriceUnit;
  packSize: number | null;
  dataSource: string;
  lastVerifiedAt: string | null;
  isActive: boolean;
  ingredients: VerifiedIngredient[];
}

interface VerifiedInteraction {
  genericANameEn: string;
  genericBNameEn: string;
  severity: InteractionSeverity;
  warningEn: string | null;
  warningBn: string;
  recommendationBn: string;
  ruleVersion: number;
  reviewStatus: ReviewStatus;
  dataSource: string;
  lastVerifiedAt: string | null;
  isActive: boolean;
}

interface VerifiedCatalogFile {
  generics: VerifiedGeneric[];
  brands: VerifiedBrand[];
  interactions: VerifiedInteraction[];
}

export interface VerifiedCatalogSeedSummary {
  genericsUpserted: number;
  brandsUpdated: number;
  brandsCreated: number;
  brandsPruned: number;
  interactionsUpserted: number;
}

function loadCatalogJson(): VerifiedCatalogFile {
  const dir = dirname(fileURLToPath(import.meta.url));
  const raw = fs.readFileSync(join(dir, 'verified_catalog.json'), 'utf8');
  return JSON.parse(raw) as VerifiedCatalogFile;
}

/**
 * Idempotently uploads Zakaria's verified catalog (55 generics, 268 MedEx BD brands,
 * 56 verified clinical interaction rules) to any PostgreSQL database (local or live Supabase).
 * Preserves all existing user accounts, prescriptions, and patient schedules.
 */
export async function seedVerifiedCatalog(
  client: PrismaClient = defaultPrisma,
  options: { pruneUnverified?: boolean } = {},
): Promise<VerifiedCatalogSeedSummary> {
  const catalog = loadCatalogJson();
  const fallbackVerifiedAt = new Date();

  let genericsUpserted = 0;
  let brandsUpdated = 0;
  let brandsCreated = 0;
  let brandsPruned = 0;
  let interactionsUpserted = 0;

  // 1) Upsert all generics
  const genericIdByName = new Map<string, string>();
  for (const g of catalog.generics) {
    const row = await client.generic.upsert({
      where: { nameEn: g.nameEn },
      update: {
        nameBn: g.nameBn,
        category: g.category,
        isNti: g.isNti,
      },
      create: {
        nameEn: g.nameEn,
        nameBn: g.nameBn,
        category: g.category,
        isNti: g.isNti,
      },
    });
    genericIdByName.set(g.nameEn, row.id);
    genericsUpserted++;
  }

  // 2) Load existing brands once for safe in-place matching (avoids breaking active Schedules)
  const existingBrands = await client.brand.findMany({
    include: {
      ingredients: { select: { genericId: true } },
      _count: { select: { schedules: true } },
    },
  });
  const byCode = new Map(existingBrands.map((b) => [b.medicineCode, b]));
  const keptBrandIds = new Set<string>();

  for (const b of catalog.brands) {
    const resolvedIngredients = b.ingredients.map((ing) => {
      const genericId = genericIdByName.get(ing.genericNameEn);
      if (!genericId) {
        throw new Error(`Missing generic "${ing.genericNameEn}" for brand "${b.nameEn}"`);
      }
      return {
        genericId,
        strengthValue: ing.strengthValue,
        strengthUnit: ing.strengthUnit,
      };
    });

    const compositionHash = computeCompositionHash({
      dosageForm: b.dosageForm,
      releaseType: b.releaseType,
      ingredients: resolvedIngredients,
    });
    const verifiedAt = b.lastVerifiedAt ? new Date(b.lastVerifiedAt) : fallbackVerifiedAt;

    let existing = byCode.get(b.medicineCode);
    if (!existing) {
      const targetGenKey = resolvedIngredients.map((i) => i.genericId).sort().join('|');
      const targetName = b.nameEn.trim().toLowerCase();
      existing = existingBrands.find((eb) => {
        if (keptBrandIds.has(eb.id)) return false;
        const ebGenKey = eb.ingredients.map((i) => i.genericId).sort().join('|');
        return eb.nameEn.trim().toLowerCase() === targetName && ebGenKey === targetGenKey;
      });
    }

    if (existing) {
      keptBrandIds.add(existing.id);
      await client.$transaction(async (tx) => {
        await tx.brand.update({
          where: { id: existing.id },
          data: {
            nameEn: b.nameEn,
            nameBn: b.nameBn,
            company: b.company,
            dosageForm: b.dosageForm,
            releaseType: b.releaseType,
            unitPrice: b.unitPrice,
            priceUnit: b.priceUnit,
            packSize: b.packSize,
            compositionHash,
            dataSource: b.dataSource,
            lastVerifiedAt: verifiedAt,
            isActive: b.isActive,
          },
        });
        await tx.brandIngredient.deleteMany({ where: { brandId: existing.id } });
        await tx.brandIngredient.createMany({
          data: resolvedIngredients.map((ing) => ({
            brandId: existing.id,
            genericId: ing.genericId,
            strengthValue: ing.strengthValue,
            strengthUnit: ing.strengthUnit,
          })),
        });
      });
      brandsUpdated++;
    } else {
      const created = await client.brand.create({
        data: {
          medicineCode: b.medicineCode,
          nameEn: b.nameEn,
          nameBn: b.nameBn,
          company: b.company,
          dosageForm: b.dosageForm,
          releaseType: b.releaseType,
          unitPrice: b.unitPrice,
          priceUnit: b.priceUnit,
          packSize: b.packSize,
          compositionHash,
          dataSource: b.dataSource,
          lastVerifiedAt: verifiedAt,
          isActive: b.isActive,
          ingredients: {
            create: resolvedIngredients.map((ing) => ({
              genericId: ing.genericId,
              strengthValue: ing.strengthValue,
              strengthUnit: ing.strengthUnit,
            })),
          },
        },
      });
      keptBrandIds.add(created.id);
      byCode.set(created.medicineCode, {
        ...created,
        ingredients: resolvedIngredients.map((i) => ({ genericId: i.genericId })),
        _count: { schedules: 0 },
      });
      brandsCreated++;
    }
  }

  // Optional: prune unreferenced unverified demo brands if explicitly requested
  if (options.pruneUnverified) {
    for (const eb of existingBrands) {
      if (keptBrandIds.has(eb.id)) continue;
      if (eb._count.schedules > 0) continue;
      await client.brand.delete({ where: { id: eb.id } });
      brandsPruned++;
    }
  }

  // 3) Upsert all verified interaction rules (ordered pair constraint: genericAId < genericBId)
  for (const r of catalog.interactions) {
    const idA = genericIdByName.get(r.genericANameEn);
    const idB = genericIdByName.get(r.genericBNameEn);
    if (!idA || !idB) {
      throw new Error(`Missing generic for interaction "${r.genericANameEn}" + "${r.genericBNameEn}"`);
    }
    const [genericAId, genericBId] = idA < idB ? [idA, idB] : [idB, idA];
    const verifiedAt = r.lastVerifiedAt ? new Date(r.lastVerifiedAt) : fallbackVerifiedAt;

    await client.drugInteraction.upsert({
      where: { genericAId_genericBId: { genericAId, genericBId } },
      update: {
        severity: r.severity,
        warningEn: r.warningEn,
        warningBn: r.warningBn,
        recommendationBn: r.recommendationBn,
        ruleVersion: r.ruleVersion,
        reviewStatus: r.reviewStatus,
        dataSource: r.dataSource,
        lastVerifiedAt: verifiedAt,
        isActive: r.isActive,
      },
      create: {
        genericAId,
        genericBId,
        severity: r.severity,
        warningEn: r.warningEn,
        warningBn: r.warningBn,
        recommendationBn: r.recommendationBn,
        ruleVersion: r.ruleVersion,
        reviewStatus: r.reviewStatus,
        dataSource: r.dataSource,
        lastVerifiedAt: verifiedAt,
        isActive: r.isActive,
      },
    });
    interactionsUpserted++;
  }

  return {
    genericsUpserted,
    brandsUpdated,
    brandsCreated,
    brandsPruned,
    interactionsUpserted,
  };
}

const isDirectRun =
  typeof process.argv[1] === 'string' && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isDirectRun) {
  const pruneUnverified = process.argv.includes('--prune-unverified');
  seedVerifiedCatalog(defaultPrisma, { pruneUnverified })
    .then((summary) => {
      console.log('Verified catalog seed done:', JSON.stringify(summary, null, 2));
    })
    .catch((err) => {
      console.error('Verified catalog seed failed:', err instanceof Error ? err.message : err);
      process.exit(1);
    })
    .finally(async () => {
      await defaultPrisma.$disconnect();
    });
}
