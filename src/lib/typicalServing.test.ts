import { describe, expect, it } from 'vitest';
import { servingKind, typicalServing } from './typicalServing';
import { measuresFor, startMeasure } from './units';
import { impossible, mended } from './foodCheck';
import type { Food } from './types';

const product = (name: string, more: Partial<Food> = {}): Food => ({ id: 'off:1', name, category: 'Packaged product', state: 'na', source: 'off', portions: [], per100: { kcal: 200, protein: 5, carbs: 20, fat: 10, fiber: 1 }, ...more });

describe('typical servings for products whose record has none', () => {
  it.each([
    ['Yaourt nature', 'yogurt'], ['Huile d’olive vierge extra', 'oil'], ['Jus d’orange', 'juice'], ['Brioche tressée pur beurre', 'cake'], ['Comté AOP', 'cheese'],
    ['Galletas María', 'biscuits'], ['Pain complet', 'sliced bread'], ['Thon à l’huile', 'canned fish'], ['Pure honey', 'honey'], ['Dark chocolate 70%', 'chocolate'],
    ['Peanut butter crunchy', 'spread'], ['Lait demi-écrémé', 'milk or plant drink'], ['Haferflocken', 'oats'], ['Tomato ketchup', 'ketchup or mustard'],
  ])('%s → %s', (name, kind) => expect(servingKind(name)?.kind).toBe(kind));

  it('makes no guess for mixed or unknown products', () => {
    for (const n of ['Le parmentier', 'Cassoulet de Castelnaudary', 'Chicken curry with rice', 'Ramune', 'Salsa agridulce']) expect(typicalServing(product(n)), n).toBeNull();
  });
  it('is offered as an estimate, and the food still starts at 100 g', () => {
    const f = product('Yaourt nature');
    expect(measuresFor(f)).toEqual([{ label: '1 usual serving', grams: 150, verified: false }]);
    expect(startMeasure(f)).toEqual({ unit: 'g', qty: '100', grams: 100 });
  });
  it('never replaces the serving on the label', () => {
    const f = product('Yaourt nature', { portions: [{ label: '1 serving', grams: 125 }] });
    expect(measuresFor(f).some((m) => /usual/.test(m.label))).toBe(false);
    expect(startMeasure(f).grams).toBe(125);
  });
});

describe('calories above pure fat', () => {
  it('are worked out from the record’s own fat, and the food says so', () => {
    const f = mended(product('Extra virgin olive oil', { per100: { kcal: 929, protein: 0, carbs: 0, fat: 100, fiber: 0 } }));
    expect(f.per100.kcal).toBe(900);
    expect(f.checkNote).toMatch(/929 kcal/);
    expect(impossible(f)).toBe(false);
  });
  it('leaves good records, and ones that can’t be put right, as they are', () => {
    const good = product('Crisps'); expect(mended(good)).toBe(good);
    const bad = product('?', { per100: { kcal: 2000, protein: 60, carbs: 60, fat: 60, fiber: 0 } });
    expect(mended(bad)).toBe(bad); expect(impossible(bad)).toBe(true);
    expect(mended(product('?', { per100: { kcal: 1500, protein: null as unknown as number, carbs: 20, fat: 5, fiber: 0 } })).checkNote).toBeUndefined();
  });
});
