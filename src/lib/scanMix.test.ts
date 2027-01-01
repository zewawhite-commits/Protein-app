import { beforeAll, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadAllFoods, loadFoodDb } from './foods';
import { matchItem } from './recognize-client';
import type { CookingMethod, RecognizedItem } from './recognition';

// Real answers from the scanner on weighed meals, January 2027. Each of these once got the wrong record.
beforeAll(async () => {
  vi.stubGlobal('fetch', async (u: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(resolve(__dirname, '../../public/data', String(u).split('/data/').pop()!.split('?')[0]), 'utf8')) }));
  await loadFoodDb(); await loadAllFoods();
}, 60_000);
type Ing = [string, RecognizedItem['state'], number];
const see = (name: string, state: RecognizedItem['state'], method: CookingMethod, kcalCheck: number, searchQueries: string[], ings: Ing[] = [], hidden: string[] = []) => matchItem({
  name, state, method, kcalCheck, searchQueries, localName: '', cuisine: '', confidence: 'medium', size: 'medium', estimatedGrams: 100, gramsLow: 80, gramsHigh: 130,
  hidden: hidden.map((h) => ({ name: h, searchQueries: [h], little: 3, usual: 8, lot: 15 })),
  ingredients: ings.map(([n, s, share]) => ({ name: n, state: s, share, visible: true, searchQueries: [n] })),
} as RecognizedItem, []);

it.each([
  ['Pan-fried chicken breast pieces', 'cooked', 'fried', 190, ['chicken breast pan fried', 'chicken breast roasted'], /chicken.*breast.*fried/i],
  ['Roasted baby potatoes', 'cooked', 'roasted', 120, ['potatoes roasted', 'potato baked flesh and skin'], /^potato, roasted/i],
  ['Roasted potato and sweet potato cubes', 'cooked', 'roasted', 140, ['potatoes roasted with oil', 'home fries potatoes'], /^potato(?!.*duchesse)/i],
  ['Sautéed mixed vegetables with sweet potato, zucchini, spinach, tomato and carrot', 'cooked', 'fried', 70, ['mixed vegetables sauteed', 'zucchini sauteed'], /^vegetables/i],
  ['Caesar-style salad with creamy dressing and croutons', 'raw', 'raw', 150, ['caesar salad with dressing', 'caesar salad'], /caesar salad/i],
  ['Pizza slices with red pepper, black olive and jalapeño', 'cooked', 'baked', 250, ['pizza cheese vegetable thin crust', 'pizza cheese'], /^pizza(?!.*gluten)/i],
] as const)('%s', (name, state, method, kcal, q, want) => { expect(see(name, state, method, kcal, [...q]).candidates[0].name).toMatch(want); });

it.each(['vinaigrette dressing', 'salad dressing vinaigrette', 'salad dressing (vinaigrette)', 'salad dressing', 'caesar dressing'])('the extra "%s" is a dressing, never a dish that comes with one', (h) => {
  const m = see('Spinach salad', 'raw', 'raw', 25, ['spinach raw'], [], [h]);
  expect(m.hidden[0].food.name).toMatch(/^(salad )?dressing|^caesar dressing/i);
  expect(m.hidden[0].food.name).not.toMatch(/fat-free|low calorie|coleslaw/i);
});

const SALAD: Ing[] = [['mixed salad greens', 'raw', 50], ['chickpeas', 'cooked', 20], ['feta cheese', 'na', 15], ['carrot', 'raw', 15]];
it('a salad with chickpeas and feta is worked out from its parts, not logged as plain leaves', () => {
  const m = see('Mixed green salad with chickpeas, feta and carrot', 'raw', 'raw', 95, ['mixed greens salad', 'salad greens mixed raw'], SALAD, ['vinaigrette dressing']);
  const f = m.candidates[0];
  expect(f.id).toMatch(/^mix:/);
  // 50 g leaves (11) + 20 g chickpeas (33) + 15 g feta (40) + 15 g carrot (6)
  expect(f.per100.kcal).toBeGreaterThan(75); expect(f.per100.kcal).toBeLessThan(105);
  expect(f.sourceNote).toMatch(/feta/i);
  // The dressing is still asked about.
  expect(m.hidden).toHaveLength(1);
});
it('a dish with its own record keeps it, with the worked-out one as another choice', () => {
  const m = see('Jollof rice', 'cooked', 'stewed', 150, ['jollof rice'], [['white rice', 'cooked', 75], ['tomato sauce', 'cooked', 20], ['onion', 'cooked', 5]]);
  expect(m.candidates[0].name).toMatch(/jollof/i);
  expect(m.candidates.some((c) => c.id.startsWith('mix:'))).toBe(true);
});
it('nothing is worked out when too little of the dish is accounted for', () => {
  expect(see('Green salad', 'raw', 'raw', 20, ['lettuce raw'], [['lettuce', 'raw', 30], ['zzqxv', 'raw', 40]]).candidates.some((c) => c.id.startsWith('mix:'))).toBe(false);
  expect(see('Green salad', 'raw', 'raw', 20, ['lettuce raw'], [['lettuce', 'raw', 0], ['tomato', 'raw', 0]]).candidates.some((c) => c.id.startsWith('mix:'))).toBe(false);
});
