import { describe, expect, it } from 'vitest';
import { computeCompositionHash } from '../src/composition.js';

describe('computeCompositionHash', () => {
  it('returns the same hash regardless of ingredient order or trailing zeros', () => {
    const hashA = computeCompositionHash({
      dosageForm: 'tablet',
      releaseType: 'IR',
      ingredients: [
        { genericId: 'gen-b', strengthValue: '500.000', strengthUnit: 'mg' },
        { genericId: 'gen-a', strengthValue: 50, strengthUnit: 'MG' },
      ],
    });
    const hashB = computeCompositionHash({
      dosageForm: 'TABLET',
      releaseType: 'ir',
      ingredients: [
        { genericId: 'gen-a', strengthValue: '50.0', strengthUnit: 'mg' },
        { genericId: 'gen-b', strengthValue: 500, strengthUnit: 'mg' },
      ],
    });

    expect(hashA).toBe(hashB);
    expect(hashA).toMatch(/^[a-f0-9]{64}$/);
  });

  it('changes hash when release type or dosage form differs', () => {
    const ir = computeCompositionHash({
      dosageForm: 'tablet',
      releaseType: 'IR',
      ingredients: [{ genericId: 'gen-a', strengthValue: 500, strengthUnit: 'mg' }],
    });
    const xr = computeCompositionHash({
      dosageForm: 'tablet',
      releaseType: 'XR',
      ingredients: [{ genericId: 'gen-a', strengthValue: 500, strengthUnit: 'mg' }],
    });
    expect(ir).not.toBe(xr);
  });

  it('throws on empty ingredients or non-positive strength', () => {
    expect(() =>
      computeCompositionHash({ dosageForm: 'tablet', releaseType: 'IR', ingredients: [] }),
    ).toThrow();
    expect(() =>
      computeCompositionHash({
        dosageForm: 'tablet',
        releaseType: 'IR',
        ingredients: [{ genericId: 'gen-a', strengthValue: 0, strengthUnit: 'mg' }],
      }),
    ).toThrow();
  });
});
