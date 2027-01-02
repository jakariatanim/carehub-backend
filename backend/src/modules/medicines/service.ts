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

function normalizeSearchText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u09BC]/g, '') // Bangla nukta variation
    .replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
    .replace(/[-_.,()/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  if (Math.abs(a.length - b.length) > 4) return 99;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array<number>(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

function fuzzyMatchScore(rawQuery: string, brand: BrandWithIngredients): number {
  const q = normalizeSearchText(rawQuery);
  if (!q) return 1;

  const qCompact = q.replace(/\s+/g, '');
  const fields = [
    brand.nameEn,
    brand.nameBn,
    brand.medicineCode,
    brand.company,
    ...brand.ingredients.flatMap((ing) => [ing.generic.nameEn, ing.generic.nameBn]),
  ].map(normalizeSearchText);

  let best = 0;
  for (const field of fields) {
    if (!field) continue;
    const fCompact = field.replace(/\s+/g, '');
    if (field === q || fCompact === qCompact) return 100;
    if (field.startsWith(q) || fCompact.startsWith(qCompact)) {
      best = Math.max(best, 90);
      continue;
    }
    if (field.includes(q) || fCompact.includes(qCompact)) {
      best = Math.max(best, 80);
      continue;
    }
    // Check token-level & full-word typo tolerance (Bangla + English)
    const tokens = field.split(' ').filter(Boolean);
    const maxAllowed = qCompact.length <= 3 ? 1 : qCompact.length <= 6 ? 2 : 3;
    for (const token of tokens) {
      const d = levenshteinDistance(qCompact, token);
      if (d <= maxAllowed) {
        best = Math.max(best, 70 - d * 12);
      }
      // Also compare against same-length prefix of longer word (helps partial typed typos)
      if (token.length > qCompact.length && qCompact.length >= 3) {
        const dp = levenshteinDistance(qCompact, token.slice(0, qCompact.length));
        if (dp <= 1) {
          best = Math.max(best, 60 - dp * 10);
        }
      }
    }
  }
  return best;
}

export async function searchMedicines(query: string, limit: number, category = '') {
  const trimmedQuery = query.trim();
  const baseWhere: Array<Record<string, unknown>> = [{ isActive: true }];
  if (category) {
    baseWhere.push({
      ingredients: {
        some: {
          generic: {
            category: { contains: category, mode: 'insensitive' as const },
          },
        },
      },
    });
  }

  const exactFilters = [...baseWhere];
  if (trimmedQuery) {
    exactFilters.push({
      OR: [
        { nameEn: { contains: trimmedQuery, mode: 'insensitive' as const } },
        { nameBn: { contains: trimmedQuery, mode: 'insensitive' as const } },
        { medicineCode: { contains: trimmedQuery, mode: 'insensitive' as const } },
        { company: { contains: trimmedQuery, mode: 'insensitive' as const } },
        {
          ingredients: {
            some: {
              generic: {
                OR: [
                  { nameEn: { contains: trimmedQuery, mode: 'insensitive' as const } },
                  { nameBn: { contains: trimmedQuery, mode: 'insensitive' as const } },
                ],
              },
            },
          },
        },
      ],
    });
  }

  const where = exactFilters.length === 1 ? { isActive: true } : { AND: exactFilters };

  let brands = await prisma.brand.findMany({
    where,
    include: brandInclude,
    orderBy: [{ nameEn: 'asc' }, { unitPrice: 'asc' }],
    take: limit,
  });

  // Smart fuzzy fallback for English/Bangla typos or near-matches
  if (trimmedQuery && brands.length < 5) {
    const candidateWhere = baseWhere.length === 1 ? { isActive: true } : { AND: baseWhere };
    const candidates = await prisma.brand.findMany({
      where: candidateWhere,
      include: brandInclude,
      orderBy: [{ nameEn: 'asc' }, { unitPrice: 'asc' }],
    });

    const scored = candidates
      .map((brand) => ({ brand, score: fuzzyMatchScore(trimmedQuery, brand) }))
      .filter((entry) => entry.score >= 34)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.brand.nameEn.localeCompare(b.brand.nameEn);
      });

    if (scored.length > 0) {
      brands = scored.slice(0, limit).map((entry) => entry.brand);
    }
  }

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
