import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { foodItem, plateTotals } from './plates';
import { allFoods, loadAllFoods, searchFoods } from './foods';

/** Every nutrient of a plate is the sum of its parts, whatever the number of parts; taking one off takes all of it off. */
describe('plates with many parts', () => {
  beforeAll(async () => {
    globalThis.fetch = (async (u: string) => new Response(readFileSync(`public/data/${String(u).split('/').pop()}`))) as never;
    await loadAllFoods();
  });
  it.each([2, 5, 10, 15])('%i parts add up, and removing or changing one updates the total', (n) => {
    const pool = allFoods().filter((f) => f.per100.kcal && f.per100.iron != null && f.per100.calcium != null);
    const items = Array.from({ length: n }, (_, i) => ({ ...foodItem(pool[(i * 97) % pool.length], `Part ${i}`), grams: 30 + i * 17.5 }));
    const sum = (list: typeof items, k: 'kcal' | 'protein' | 'carbs' | 'fat' | 'iron' | 'calcium') => list.reduce((a, x) => a + (k === 'kcal' ? Math.round(((x.food.per100[k] ?? 0) * x.grams) / 100) : ((x.food.per100[k] ?? 0) * x.grams) / 100), 0); // calories are rounded per food, as each row shows them
    for (const k of ['kcal', 'protein', 'carbs', 'fat', 'iron', 'calcium'] as const) {
      const of = (list: typeof items) => Number((plateTotals(list).totals as unknown as Record<string, number>)[k]);
      expect(of(items)).toBeCloseTo(sum(items, k), 3);
      expect(of(items.slice(1))).toBeCloseTo(sum(items, k) - sum(items.slice(0, 1), k), 3);
      const more = items.map((x, i) => (i ? x : { ...x, grams: x.grams * 2 }));
      expect(of(more)).toBeCloseTo(sum(items, k) + sum(items.slice(0, 1), k), 3);
    }
  });
  it.each([
    [['white rice', 180], ['grilled chicken', 120], ['mixed vegetables', 90], ['tomato sauce', 60]],
    [['pounded yam', 300], ['egusi soup', 250], ['beef', 80], ['fried fish', 100]],
    [['cooked pasta', 220], ['minced beef', 110], ['pasta sauce', 125], ['cheddar cheese', 20]],
  ] as [string, number][][])('the testing brief’s plates: each part is its own food and they add up', (...parts) => {
    const items = parts.map(([q, g]) => { const f = searchFoods(q)[0]; expect(f, q).toBeTruthy(); return { ...foodItem(f, q), grams: g }; });
    expect(new Set(items.map((x) => x.food.id)).size).toBe(parts.length);
    const t = plateTotals(items).totals as unknown as Record<string, number>;
    for (const k of ['protein', 'carbs', 'fat'] as const) expect(t[k]).toBeCloseTo(items.reduce((a, x) => a + ((x.food.per100[k] ?? 0) * x.grams) / 100, 0), 3);
    const less = plateTotals(items.slice(1)).totals as unknown as Record<string, number>;
    expect(t.kcal - less.kcal).toBe(Math.round((items[0].food.per100.kcal! * items[0].grams) / 100));
  });
});
