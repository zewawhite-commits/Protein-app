import { beforeAll, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { allFoods, loadAllFoods, loadFoodDb } from './foods';
import { asExtra, countedIn, extraAmount, extraGrams, extraUnits, stepExtra, usualExtras, type Extra } from './extras';

beforeAll(async () => {
  vi.stubGlobal('fetch', async (u: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(resolve(__dirname, '../../public/data', String(u).split('/data/').pop()!.split('?')[0]), 'utf8')) }));
  await loadFoodDb(); await loadAllFoods();
}, 60_000);
const get = (n: string) => usualExtras(allFoods().length).find((x) => x.name === n)!;
const kcal = (x: Extra) => ((x.food.per100.kcal ?? 0) * extraGrams(x)) / 100;

it('every usual add-on has its official record, all four numbers and a sensible helping', () => {
  const list = usualExtras(allFoods().length);
  expect(list).toHaveLength(25);
  for (const x of list) {
    for (const k of ['kcal', 'protein', 'carbs', 'fat'] as const) expect(x.food.per100[k], `${x.name} ${k}`).not.toBeNull();
    expect(extraGrams(x), x.name).toBeGreaterThan(1); expect(extraGrams(x), x.name).toBeLessThan(35);
    expect(x.unit.key, x.name).not.toBe('g');
  }
  expect(new Set(list.map((x) => x.id)).size).toBe(25);
});

it('a tablespoon of oil is 14 g and 126 kcal, all of it fat; a teaspoon is a third', () => {
  const oil = get('Cooking oil'), tsp = extraUnits(oil.food).find((u) => u.key === 'tsp')!;
  expect(extraGrams(oil)).toBe(14); expect(kcal(oil)).toBeCloseTo(126, 0); expect(oil.food.per100.carbs).toBe(0);
  expect(extraGrams({ ...oil, unit: tsp })).toBeCloseTo(4.7, 1);
  expect(extraAmount({ ...oil, qty: 2 })).toBe('2 tablespoons'); expect(extraAmount({ ...oil, qty: 0.5, unit: tsp })).toBe('½ teaspoon');
});

it('steps never reach zero or jump', () => {
  let x = get('Butter'); const down = [0, 0, 0, 0].map(() => (x = { ...x, qty: stepExtra(x, false) }).qty);
  expect(down).toEqual([0.75, 0.5, 0.25, 0.25]);
  const up = [0, 0, 0, 0, 0].map(() => (x = { ...x, qty: stepExtra(x, true) }).qty); expect(up).toEqual([0.5, 0.75, 1, 1.5, 2]);
  const g = extraUnits(x.food).find((u) => u.key === 'g')!; expect(stepExtra({ ...x, unit: g, qty: 12 }, true)).toBe(15); expect(stepExtra({ ...x, unit: g, qty: 3 }, false)).toBe(1);
});

it('says when the food already counts its oil', () => {
  const by = (n: string) => allFoods().find((f) => f.name.toLowerCase().startsWith(n))!;
  expect(countedIn(get('Cooking oil'), [by('egg omelet or scrambled egg, with tomatoes, fat added')])).toBeTruthy();
  expect(countedIn(get('Cooking oil'), [by('egg omelet or scrambled egg, with tomatoes, no added fat')])).toBeUndefined();
  expect(countedIn(get('Ketchup'), [by('egg omelet or scrambled egg, with tomatoes, fat added')])).toBeUndefined();
});

it('any other food can be added, in one of its own servings or 100 g', () => {
  const egg = allFoods().find((f) => f.name === 'Boiled eggs' || /^Egg, whole, boiled/.test(f.name))!;
  expect(extraGrams(asExtra(egg, 'Egg'))).toBeGreaterThan(20);
  expect(extraGrams(asExtra({ ...egg, portions: [] }, 'Egg'))).toBe(100);
});
