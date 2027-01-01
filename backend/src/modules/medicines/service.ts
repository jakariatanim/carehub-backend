import { prisma, type PriceUnit } from '@carehub/db';
import { AppError } from '../../shared/errors.js';

const TRACKABLE_PRICE_UNITS = new Set<PriceUnit>(['piece', 'sachet']);

const brandInclude = {
  ingredients: {
    include: {
      generic: {
        select: {
          id: true,
          nameEn: true,
          nameBn: true,
          category: true,
          isNti: true,
        },
      },
    },
    orderBy: {
      generic: {
        nameEn: 'asc' as const,
      },
    },
  },
};

type BrandWithIngredients = Awaited<
  ReturnType<typeof prisma.brand.findMany<{ include: typeof brandInclude }>>
>[number];

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function serializeBrand(brand: BrandWithIngredients) {
  const isNti = brand.ingredients.some((ing) => ing.generic.isNti);
  const priceTrackable = TRACKABLE_PRICE_UNITS.has(brand.priceUnit);

  return {
    id: brand.id,
    medicine_code: brand.medicineCode,
    name_en: brand.nameEn,
    name_bn: brand.nameBn,
    company: brand.company,
    dosage_form: brand.dosageForm,
    release_type: brand.releaseType,
    unit_price: Number(brand.unitPrice),
    price_unit: brand.priceUnit,
    price_trackable: priceTrackable,
    pack_size: brand.packSize,
    pill_color: brand.pillColor,
    pill_shape: brand.pillShape,
    composition_hash: brand.compositionHash,
    data_source: brand.dataSource,
    last_verified_at: brand.lastVerifiedAt ? brand.lastVerifiedAt.toISOString() : null,
    is_nti: isNti,
    ingredients: brand.ingredients.map((ing) => ({
      generic_id: ing.generic.id,
      name_en: ing.generic.nameEn,
      name_bn: ing.generic.nameBn,
      category: ing.generic.category,
      is_nti: ing.generic.isNti,
      strength_value: Number(ing.strengthValue),
      strength_unit: ing.strengthUnit,
    })),
  };
}

export function calculateMonthlySavings(
  currentUnitPrice: number,
  altUnitPrice: number,
  weeklyUnits: number,
): number {
  return round2((currentUnitPrice - altUnitPrice) * (weeklyUnits / 7) * 30);
}

export async function searchMedicines(query: string, limit: number, category = '') {
  const filters: Array<Record<string, unknown>> = [{ isActive: true }];
  if (query) {
    filters.push({
      OR: [
        { nameEn: { contains: query, mode: 'insensitive' as const } },
        { nameBn: { contains: query, mode: 'insensitive' as const } },
        { medicineCode: { contains: query, mode: 'insensitive' as const } },
        { company: { contains: query, mode: 'insensitive' as const } },
        {
          ingredients: {
            some: {
              generic: {
                OR: [
                  { nameEn: { contains: query, mode: 'insensitive' as const } },
                  { nameBn: { contains: query, mode: 'insensitive' as const } },
                ],
              },
            },
          },
        },
      ],
    });
  }
  if (category) {
    filters.push({
      ingredients: {
        some: {
          generic: {
            category: { contains: category, mode: 'insensitive' as const },
          },
        },
      },
    });
  }
  const where = filters.length === 1 ? { isActive: true } : { AND: filters };

  const brands = await prisma.brand.findMany({
    where,
    include: brandInclude,
    orderBy: [{ nameEn: 'asc' }, { unitPrice: 'asc' }],
    take: limit,
  });

  return {
    items: brands.map(serializeBrand),
    total: brands.length,
    disclaimer_bn: 'ডেমো দাম, যাচাই হয়নি। ফার্মেসিভেদে সামান্য ভিন্ন হতে পারে।',
    disclaimer_en: 'Demo prices, not verified. Actual pharmacy prices may vary slightly.',
  };
}

export async function getBrandAlternatives(brandId: string, weeklyUnits?: number) {
  const current = await prisma.brand.findFirst({
    where: { id: brandId, isActive: true },
    include: brandInclude,
  });

  if (!current) {
    throw new AppError(
      404,
      'BRAND_NOT_FOUND',
      'ওষুধটি পাওয়া যায়নি।',
      'Medicine brand not found.',
    );
  }

  const currentSerialized = serializeBrand(current);
  const currentPrice = currentSerialized.unit_price;
  const isNti = currentSerialized.is_nti;
  const priceTrackable = currentSerialized.price_trackable;
  const savingsExcluded = isNti || !priceTrackable;

  const altBrands = await prisma.brand.findMany({
    where: {
      isActive: true,
      compositionHash: current.compositionHash,
      id: { not: current.id },
    },
    include: brandInclude,
    orderBy: [{ unitPrice: 'asc' }, { nameEn: 'asc' }],
  });

  const alternatives = altBrands.map((alt) => {
    const serialized = serializeBrand(alt);
    const altPrice = serialized.unit_price;
    const altTrackable = serialized.price_trackable;
    const rowExcluded = isNti || !priceTrackable || !altTrackable;
    const unitDiff = round2(currentPrice - altPrice);
    const monthlySavings =
      !rowExcluded && weeklyUnits !== undefined
        ? calculateMonthlySavings(currentPrice, altPrice, weeklyUnits)
        : null;

    return {
      ...serialized,
      unit_diff_bdt: unitDiff,
      is_cheaper: altPrice < currentPrice,
      savings_excluded: rowExcluded,
      monthly_savings_bdt: monthlySavings,
    };
  });

  return {
    brand: currentSerialized,
    composition_hash: current.compositionHash,
    weekly_units: weeklyUnits ?? null,
    is_nti: isNti,
    savings_excluded: savingsExcluded,
    savings_warning_bn: isNti
      ? 'সতর্কতা: এটি সংবেদনশীল (NTI) ওষুধ। চিকিৎসকের পরামর্শ ছাড়া ব্র্যান্ড পরিবর্তন করবেন না। এটি মোট সাশ্রয়ের হিসাব থেকে বাদ দেওয়া হয়েছে।'
      : !priceTrackable
        ? 'এই এককের (bottle/device) জন্য মাসিক সাশ্রয় ও স্টক হিসাব ট্র্যাক করা হয় না।'
        : null,
    savings_warning_en: isNti
      ? 'Warning: Narrow Therapeutic Index (NTI) medicine. Do not switch brands without medical advice. Excluded from total savings.'
      : !priceTrackable
        ? 'Monthly savings and stock are not tracked for bottle/device units.'
        : null,
    alternatives,
    disclaimer_bn: 'এটি সাধারণ সচেতনতামূলক তথ্য। চিকিৎসকের পরামর্শ ছাড়া কোনো ওষুধ বদলাবেন বা বন্ধ করবেন না।',
    disclaimer_en: 'For general awareness only. Do not switch or stop any medicine without consulting a doctor.',
  };
}
