import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { brandInName } from './brands';
import { allFoods, loadAllFoods, loadFoodDb } from './foods';
import { mended, suspect } from './foodCheck';
import type { Food } from './types';

const f = (per100: Partial<Food['per100']>, source: Food['source'] = 'off') => ({ name: 'Bar', source, per100: { kcal: 400, protein: 10, carbs: 50, fat: 15, fiber: 4, ...per100 } }) as Food;

it('leaves out a nutrient that can’t be right, and says why', () => {
  const r = mended(f({ sugar: 70, satFat: 5, sodium: 120_000 }));
  expect([r.per100.sugar, r.per100.satFat, r.per100.sodium]).toEqual([null, 5, null]);
  expect(r.checkNote).toMatch(/more sugar than carbs and more sodium/);
});
it('allows for labels that round each line', () => { const x = f({ carbs: 50, sugar: 51 }); expect(mended(x)).toBe(x); });
it('fibre can’t be bigger than carbs on a US label, but can in Europe', () => {
  expect(suspect(f({ carbs: 10, fiber: 30, kcal: 215 }, 'usda-branded'))).toMatch(/more fibre than carbs/);
  expect(suspect(f({ carbs: 10, fiber: 30, kcal: 275 }, 'off'))).toBeNull();
});
it('fills a missing brand only when the name starts with it', () => {
  expect(['OREO Original', 'Nestlé Cheerios', 'Kelloggs Corn Flakes', 'Milkshake with Oreo', 'Philly cheesesteak', 'Kinderpunsch'].map(brandInName)).toEqual(['Oreo', 'Nestlé', 'Kellogg\'s', '', '', '']);
});
it('no food in the app’s own list breaks these rules', async () => {
  vi.stubGlobal('fetch', async (u: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(`public/data/${String(u).split('/').pop()!.split('?')[0]}`, 'utf8')) }));
  await loadFoodDb(); await loadAllFoods();
  const all = allFoods(); expect(all.length).toBeGreaterThan(20_000);
  const why = (x: Food) => mended<Pick<Food, 'per100' | 'checkNote'>>({ per100: x.per100 }).checkNote ?? '';
  expect(all.filter((x) => why(x).startsWith('The record lists')).map((x) => `${x.name} | ${why(x)}`)).toEqual([]);
}, 40_000);
