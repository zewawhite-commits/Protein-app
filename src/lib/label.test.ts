import { describe, expect, it } from 'vitest';
import { checkEnergy, sanitizeLabel } from './label';

describe('label energy check', () => {
  const l = (kcal: number) => sanitizeLabel({ isLabel: true, basis: 'per100g', kcal, protein: 7, carbs: 60, fat: 25 });
  it('turns a kJ figure read as kcal back into kcal', () => { const r = checkEnergy(l(2060)); expect(r.kcal).toBe(492); expect(r.note).toMatch(/kJ/); });
  it('leaves a label that adds up alone', () => expect(checkEnergy(l(495))).toEqual(l(495)));
  it('points out a misread digit, without changing it', () => { const r = checkEnergy(l(195)); expect(r.kcal).toBe(195); expect(r.note).toMatch(/check/); });
});
