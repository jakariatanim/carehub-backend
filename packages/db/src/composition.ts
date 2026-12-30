import { createHash } from 'node:crypto';

export interface CompositionIngredient {
  genericId: string;
  strengthValue: number | string;
  strengthUnit: string;
}

export interface CompositionInput {
  dosageForm: string;
  releaseType: string;
  ingredients: CompositionIngredient[];
}

function formatNumber(num: number): string {
  return num.toFixed(6).replace(/\.?0+$/, '');
}

function normalizeStrengthAndUnit(value: number | string, rawUnit: string): { strength: string; unit: string } {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    throw new Error('Ingredient strength must be a positive number');
  }
  const unit = rawUnit.trim().toLowerCase();

  // Convert mass units (g, mg, mcg) via mcg so 0.5g == 500mg and 0.05mg == 50mcg
  // while keeping canonical mg/mcg strings identical for backward compatibility.
  if (unit === 'g' || unit === 'mg' || unit === 'mcg') {
    const factorToMcg = unit === 'g' ? 1_000_000 : unit === 'mg' ? 1_000 : 1;
    const mcg = Math.round(num * factorToMcg * 1000) / 1000;
    if (mcg >= 1_000) {
      return { strength: formatNumber(mcg / 1_000), unit: 'mg' };
    }
    return { strength: formatNumber(mcg), unit: 'mcg' };
  }

  return { strength: formatNumber(num), unit };
}

export function computeCompositionHash(input: CompositionInput): string {
  const form = input.dosageForm.trim().toLowerCase();
  const release = input.releaseType.trim().toUpperCase();
  const sorted = [...input.ingredients]
    .map((ing) => {
      const normalized = normalizeStrengthAndUnit(ing.strengthValue, ing.strengthUnit);
      return {
        genericId: ing.genericId.trim().toLowerCase(),
        strength: normalized.strength,
        unit: normalized.unit,
      };
    })
    .sort((a, b) => a.genericId.localeCompare(b.genericId));

  if (sorted.length === 0) {
    throw new Error('Brand must have at least one ingredient');
  }

  const canonical = `${form}|${release}|${sorted
    .map((i) => `${i.genericId}:${i.strength}${i.unit}`)
    .join('+')}`;

  return createHash('sha256').update(canonical).digest('hex');
}
