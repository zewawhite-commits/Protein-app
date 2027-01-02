import { afterEach, expect, it, vi } from 'vitest';
import { suspect } from './foodCheck';
import { lessWords, searchExternal } from './foodSearch';
const f = (name: string, kcal: number, protein = 3, carbs = 15, fat = 5) => ({ name, brand: '', source: 'off' as const, per100: { kcal, protein, carbs, fat, fiber: null } as never });
it('a dry snack with one piece’s calories saved as 100 g isn’t trusted', () => {
  for (const n of ['Ulker Biscuits', 'Bran rusks', 'Chipsy chips', 'Salted crackers', 'Honey granola']) expect(suspect(f(n, 113)), n).toMatch(/Dry snacks/);
  for (const n of ['Cookies and cream ice cream', 'Biscuits and gravy', 'Granola yogurt', 'Apple crisps', 'Cookie dough', 'Frozen potato chips', 'Cracker spread']) expect(suspect(f(n, 113)) ?? '', n).not.toMatch(/Dry snacks/);
  expect(suspect(f('Digestive biscuits', 480, 7, 63, 21))).toBeNull();
  expect(suspect({ ...f('Muesli amande', 114), brand: 'Activia' })).toBeNull();
});
it('with a shop or country in the search, the food itself is still found', async () => {
  expect(lessWords('rewe magerquark')).toEqual(['magerquark', 'rewe']); expect(lessWords('milk')).toEqual([]);
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (u: string) => { const q = new URL(u, 'http://x').searchParams.get('q')!; asked.push(q); return { ok: true, headers: { get: () => 'application/json' }, json: async () => ({ hasMore: true, foods: q === 'weetabix' ? [{ id: 'off:1', source: 'off', kind: 'branded', name: 'Weetabix', per100: { kcal: 362, protein: 12, carbs: 69, fat: 2 }, portions: [] }] : [] }) }; });
  const r = await searchExternal('weetabix kenya'); expect(asked).toEqual(['weetabix kenya', 'kenya', 'weetabix']); expect(r.near).toBe('weetabix'); expect(r.foods.map((x) => x.name)).toEqual(['Weetabix']); expect(r.hasMore).toBe(false);
  asked.length = 0; const none = await searchExternal('zzqx qqzx'); expect(none.foods).toEqual([]); expect(none.near).toBeUndefined(); expect(asked).toHaveLength(3);
});
afterEach(() => vi.unstubAllGlobals());
