import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { PLATES, SIDES } from '@/data/plates';
import { allFoods, loadAllFoods, searchFoods } from './foods';
import { dishSearches, estimateParts, partFood, plateTotals, sameDish } from './plates';
import { mealTypeOf } from './recipeIndex';
import { SIDE_FOODS, usualSides } from './sides';
import { isNigerian } from './tastes';
import type { Food } from './types';
import { unitOptions } from './units';

beforeAll(async () => {
  globalThis.fetch = (async (u: string) => new Response(readFileSync(`public/data/${String(u).split('/').pop()}`))) as never;
  await loadAllFoods();
});
const recipe = (name: string) => ({ name, source: 'recipe' as const, category: '' });
const names = (name: string) => usualSides(recipe(name)).map((p) => p.name);

describe('sides often eaten with a dish', () => {
  it('are real foods with a measure of their own', () => {
    const wrong = [...Object.values(SIDE_FOODS), ...SIDES].filter((p) => { const f = partFood(p.foodId); return !f || f.per100.kcal == null || (p.unit !== 'g' && !unitOptions(f).some((o) => o.key === p.unit)); });
    expect(wrong.map((p) => `${p.name} ${p.foodId} ${p.unit}`)).toEqual([]);
  });
  it('fit the dish', () => {
    expect(names('Chicken tikka masala')).toContain('Naan (wheat)');
    expect(names('Beef tacos')).toContain('Guacamole');
    expect(names('Mixed grill, Turkish')).toContain('Hummus');
    expect(names('Spaghetti carbonara')).toContain('Salad');
    expect(names('Mango smoothie')).toEqual([]);
    expect(names('Chocolate cake')).toContain('Strawberries');
    expect(usualSides({ name: 'Bananas, raw', source: 'usda-sr', category: 'Fruit' })).toEqual([]);
  });
  it('every savoury dish in the app has some, and none is a Nigerian dish', () => {
    const dishes = allFoods().filter((f) => f.source === 'recipe' && mealTypeOf(f.name) !== 'Drinks');
    const none = dishes.filter((f) => !usualSides(f).length).map((f) => f.name);
    // What's left are drinks and ice cream.
    expect(none.length / dishes.length).toBeLessThan(0.03);
    expect(Object.values(SIDE_FOODS).filter((p) => isNigerian(p.name))).toEqual([]);
  });
});

describe('what is probably in a food without an ingredient list', () => {
  const pasta = () => allFoods().find((f) => f.source === 'recipe' && /^spaghetti bolognese/i.test(f.name))!;
  const packet = (per100: Partial<Food['per100']>): Food => ({ ...pasta(), id: 'off:1', source: 'off', name: 'Spaghetti bolognese, Shop', sourceNote: undefined, per100: { ...pasta().per100, ...per100 } });
  it('uses a similar dish, with the calories of the record', () => {
    const f = packet({ kcal: Math.round(pasta().per100.kcal! * 1.05) });
    const made = estimateParts(f, 300, [pasta()])!;
    expect(made.from.id).toBe(pasta().id);
    expect(made.items.length).toBeGreaterThan(2);
    const kcal = plateTotals(made.items).totals.kcal;
    expect(Math.abs(kcal - f.per100.kcal! * 3) / kcal).toBeLessThan(0.08);
  });
  it('knows the same dish by its name', () => {
    expect(sameDish({ name: 'Classic Spaghetti Bolognese 400g, Shop' }, { name: 'Spaghetti bolognese' })).toBe(true);
    expect(sameDish({ name: 'Spaghetti Bolognese, Shop' }, { name: 'Spaghetti with clams' })).toBe(false);
    expect(sameDish({ name: 'Butter Chicken Sauce, Shop' }, { name: 'Butter chicken' })).toBe(false);
    expect(sameDish({ name: 'Chicken Tikka Masala & Pilau Rice, Shop' }, { name: 'Chicken tikka masala' })).toBe(false);
    expect(sameDish({ name: 'Chicken Fried Rice, Shop' }, { name: 'Chicken fried rice' })).toBe(true);
    expect(sameDish({ name: 'Pad thai stir fry sauce, Shop' }, { name: 'Fry sauce and fries' })).toBe(false);
    expect(sameDish({ name: 'Beef stew, Shop' }, { name: 'Beef stew, Angolan' })).toBe(false);
    expect(sameDish({ name: 'Vegetable lasagne, Shop' }, { name: 'Lasagna', sourceNote: 'beef' })).toBe(false);
    expect(sameDish({ name: 'Beef lasagne, Shop' }, { name: 'Lasagna', sourceNote: '80 g Beef, ground' })).toBe(true);
    expect(sameDish({ name: 'Korean bibimbap' }, { name: 'Bibimbap (Korean rice bowl)' })).toBe(true);
    expect(dishSearches('Beef Lasagne Family Size, Shop')).toEqual(['Beef Lasagne Family Size', 'Beef Lasagne Family', 'Beef Lasagne', 'Lasagne Family Size', 'Size']);
  });
  it('says nothing when no dish is close', () => {
    expect(estimateParts(packet({ kcal: 600, fat: 60, carbs: 5, protein: 5 }), 300, [pasta()])).toBeNull();
    expect(estimateParts(packet({ kcal: null }), 300, [pasta()])).toBeNull();
    expect(estimateParts(packet({}), 300, [])).toBeNull();
  });
});

describe('cow skin (wele)', () => {
  it('has the official figures, which add up, and leaves the rest unknown', () => {
    const f = partFood('ngfct:08_01_02')!;
    expect(f.per100).toMatchObject({ protein: 46.9, kcal: 224.65, fat: 1.09, carbs: 6.8 });
    expect(4 * 46.9 + 9 * 1.09 + 4 * 6.8 + 2 * 0.02).toBeCloseTo(224.65, 2);
    expect(f.per100.iron).toBeNull();
    expect(f.source).toBe('ng-fct');
  });
  it.each(['wele', 'ponmo', 'kpomo', 'cow skin'])('is found as %s', (q) => { expect(searchFoods(q, { limit: 5 })[0]?.id).toBe('ngfct:08_01_02'); });
  it('can be added to waakye, but is not there until someone taps it', () => {
    const w = PLATES.find((p) => p.dish === 'recipe:r013')!;
    expect(w.sides.some((x) => x.foodId === 'ngfct:08_01_02')).toBe(true);
    expect(w.parts.some((x) => x.foodId === 'ngfct:08_01_02')).toBe(false);
  });
});
