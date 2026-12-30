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

function normalizeStrength(value: number | string): string {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    throw new Error('Ingredient strength must be a positive number');
  }
  return num.toFixed(3).replace(/\.?0+$/, '');
}

export function computeCompositionHash(input: CompositionInput): string {
  const form = input.dosageForm.trim().toLowerCase();
  const release = input.releaseType.trim().toUpperCase();
  const sorted = [...input.ingredients]
    .map((ing) => ({
      genericId: ing.genericId.trim().toLowerCase(),
      strength: normalizeStrength(ing.strengthValue),
      unit: ing.strengthUnit.trim().toLowerCase(),
    }))
    .sort((a, b) => a.genericId.localeCompare(b.genericId));

  if (sorted.length === 0) {
    throw new Error('Brand must have at least one ingredient');
  }

  const canonical = `${form}|${release}|${sorted
    .map((i) => `${i.genericId}:${i.strength}${i.unit}`)
    .join('+')}`;

  return createHash('sha256').update(canonical).digest('hex');
}
