import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { computeCompositionHash, prisma as defaultPrisma, type PrismaClient } from '../../src/index.js';
import { INTERACTION_RULES_27, SAGOR_BRANDS, SAGOR_GENERICS } from './data.js';

export interface SagorSeedSummary {
  genericsUpserted: number;
  brandsUpserted: number;
  rulesUpserted: number;
  rulesSkippedMissingGeneric: number;
  missingGenerics: string[];
}

export async function seedSagorProduction(client: PrismaClient = defaultPrisma): Promise<SagorSeedSummary> {
  let genericsUpserted = 0;
  for (const g of SAGOR_GENERICS) {
    await client.generic.upsert({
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
    genericsUpserted++;
  }

  // Load all generics currently in DB (Sagor's + Zakaria's if merged)
  const allGenerics = await client.generic.findMany({
    select: { id: true, nameEn: true },
  });
  const genericByName = new Map(allGenerics.map((g) => [g.nameEn, g.id]));

  let brandsUpserted = 0;
  for (const b of SAGOR_BRANDS) {
    const resolvedIngredients = b.ingredients.map((ing) => {
      const genericId = genericByName.get(ing.genericNameEn);
      if (!genericId) {
        throw new Error(`Missing Sagor generic for brand ${b.medicineCode}: ${ing.genericNameEn}`);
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

    const brand = await client.brand.upsert({
      where: { medicineCode: b.medicineCode },
      update: {
        nameEn: b.nameEn,
        nameBn: b.nameBn,
        company: b.company,
        dosageForm: b.dosageForm,
        releaseType: b.releaseType,
        unitPrice: b.unitPrice,
        priceUnit: b.priceUnit,
        packSize: b.packSize,
        pillColor: b.pillColor,
        pillShape: b.pillShape,
        compositionHash,
        dataSource: 'DGDA / MedEx',
        lastVerifiedAt: null,
        isActive: true,
      },
      create: {
        medicineCode: b.medicineCode,
        nameEn: b.nameEn,
        nameBn: b.nameBn,
        company: b.company,
        dosageForm: b.dosageForm,
        releaseType: b.releaseType,
        unitPrice: b.unitPrice,
        priceUnit: b.priceUnit,
        packSize: b.packSize,
        pillColor: b.pillColor,
        pillShape: b.pillShape,
        compositionHash,
        dataSource: 'DGDA / MedEx',
        lastVerifiedAt: null,
        isActive: true,
      },
    });

    for (const ing of resolvedIngredients) {
      await client.brandIngredient.upsert({
        where: {
          brandId_genericId: {
            brandId: brand.id,
            genericId: ing.genericId,
          },
        },
        update: {
          strengthValue: ing.strengthValue,
          strengthUnit: ing.strengthUnit,
        },
        create: {
          brandId: brand.id,
          genericId: ing.genericId,
          strengthValue: ing.strengthValue,
          strengthUnit: ing.strengthUnit,
        },
      });
    }

    brandsUpserted++;
  }

  let rulesUpserted = 0;
  let rulesSkippedMissingGeneric = 0;
  const missingSet = new Set<string>();

  for (const rule of INTERACTION_RULES_27) {
    const idA = genericByName.get(rule.genericAEn);
    const idB = genericByName.get(rule.genericBEn);
    if (!idA || !idB) {
      rulesSkippedMissingGeneric++;
      if (!idA) missingSet.add(rule.genericAEn);
      if (!idB) missingSet.add(rule.genericBEn);
      continue;
    }

    const [genericAId, genericBId] = idA.localeCompare(idB) < 0 ? [idA, idB] : [idB, idA];

    await client.drugInteraction.upsert({
      where: {
        genericAId_genericBId: {
          genericAId,
          genericBId,
        },
      },
      update: {
        severity: rule.severity,
        warningBn: rule.warningBn,
        warningEn: rule.warningEn,
        recommendationBn: rule.recommendationBn,
        reviewStatus: 'draft',
        dataSource: 'BNF / Drugs.com',
        lastVerifiedAt: null,
        isActive: true,
      },
      create: {
        genericAId,
        genericBId,
        severity: rule.severity,
        warningBn: rule.warningBn,
        warningEn: rule.warningEn,
        recommendationBn: rule.recommendationBn,
        reviewStatus: 'draft',
        dataSource: 'BNF / Drugs.com',
        lastVerifiedAt: null,
        isActive: true,
      },
    });
    rulesUpserted++;
  }

  return {
    genericsUpserted,
    brandsUpserted,
    rulesUpserted,
    rulesSkippedMissingGeneric,
    missingGenerics: [...missingSet].sort(),
  };
}

const isDirectRun =
  typeof process.argv[1] === 'string' && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isDirectRun) {
  seedSagorProduction()
    .then((summary) => {
      console.log(
        `Sagor production seed done: ${summary.genericsUpserted} generics, ${summary.brandsUpserted} brands, ${summary.rulesUpserted} draft rules upserted.`,
      );
      if (summary.rulesSkippedMissingGeneric > 0) {
        console.warn(
          `Skipped ${summary.rulesSkippedMissingGeneric} interaction rules waiting for Zakaria generics: ${summary.missingGenerics.join(', ')}`,
        );
      }
    })
    .catch((err) => {
      console.error('Sagor production seed failed:', err);
      process.exit(1);
    })
    .finally(async () => {
      await defaultPrisma.$disconnect();
    });
}
