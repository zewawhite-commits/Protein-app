import { afterEach, describe, expect, it, vi } from 'vitest';
import { brandSpelling, searchKey } from '../_lib/foodDb';
import { complete, foodsHandler } from '../_lib/foodSearch';

const COLUMNS = ['name', 'brand', 'barcode', 'category', 'food_form', 'kcal_100g', 'protein_100g', 'carbs_100g', 'fat_100g', 'fiber_100g', 'serving_size_g', 'source', 'source_id'];
const rows = (n: number) => Array.from({ length: n }, (_, i) => [`Oat drink ${i}`, 'Oatly', `73943766${10000 + i}`, 'Drinks', 'packaged', '45', '1', '6.5', '1.5', '0.8', '100', 'off', `73943766${10000 + i}`]);
/** Our database with `n` matches, and live sources that note when they're asked. */
const server = (n: number) => {
  const asked: string[] = [], sql: string[] = [];
  const f = vi.fn(async (u: string, init?: RequestInit) => {
    if (String(u).includes('neon.tech')) { sql.push(String(init?.body)); return Response.json({ fields: COLUMNS.map((name) => ({ name })), rows: rows(n) }); }
    asked.push(`${u} ${init?.body ?? ''}`);
    return Response.json(String(u).includes('openfoodfacts') ? { products: [{ code: '5000159407236', product_name: 'Oat bar', brands: 'Other', nutriments: { proteins_100g: 5, 'energy-kcal_100g': 400 } }], count: 1 } : { foods: [], totalHits: 0 });
  });
  return { f: f as unknown as typeof fetch, asked, sql };
};
const ask = async (n: number, path: string) => { vi.stubEnv('DATABASE_URL', 'postgresql://u:p@ep-x.eu.aws.neon.tech/db'); const s = server(n); return { ...s, body: await (await foodsHandler(new Request(`https://x/api/foods?${path}`), s.f)).json() as { foods: { id: string }[]; unavailable: string[] } }; };
afterEach(() => vi.unstubAllEnvs());

describe('our database first, other sources only when needed', () => {
  it('asks nobody else when our own database has the answer', async () => {
    const { body, asked } = await ask(12, 'q=oat+drink');
    expect(body.foods).toHaveLength(12); expect(body.unavailable).toEqual([]); expect(asked).toEqual([]);
  });
  it('adds the live sources when it has few matches', async () => {
    const { body, asked } = await ask(2, 'q=oat+drink');
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.find((x) => x.includes('nal.usda.gov'))).toContain('"requireAllWords":true');
    expect(body.foods.map((x) => x.id)).toEqual(expect.arrayContaining(['off:7394376610000', 'off:5000159407236']));
  });
});

describe('a label with gaps', () => {
  it('takes only what it is missing from our own record', () => {
    const base = { id: 'off:9300601024339', name: 'Sugar', category: 'Packaged product', state: 'na', kind: 'branded', source: 'off', portions: [] };
    const got = complete({ ...base, per100: { kcal: null, protein: 0, carbs: 99 } } as never, { ...base, per100: { kcal: 400, protein: 1, carbs: 100 }, portions: [{ label: '1 serving', grams: 4 }] } as never);
    expect(got.per100).toMatchObject({ kcal: 400, protein: 0, carbs: 99 }); expect(got.portions).toHaveLength(1);
  });
});

describe('brand names', () => {
  it('are found however they are typed', () => {
    expect(brandSpelling(searchKey('CocaCola'))).toBe('coca cola');
    expect(brandSpelling(searchKey('coke zero'))).toBe('coca cola zero');
    expect(brandSpelling(searchKey('Kellogg corn flakes'))).toBe('kelloggs corn flakes');
    for (const q of ['Kellogg’s', "Kellogg's", 'Coca-Cola', 'Nestlé', 'oatly']) expect(brandSpelling(searchKey(q)), q).toBeNull();
    expect([searchKey('Kellogg’s'), searchKey('Coca-Cola'), searchKey('Nestlé')]).toEqual(['kelloggs', 'coca cola', 'nestle']);
  });
  it('put the brand’s own products first in branded search', async () => {
    const { sql } = await ask(12, 'q=oatly&kind=packaged');
    const { query, params } = JSON.parse(sql[0]) as { query: string; params: unknown[] };
    expect(query).toMatch(/ORDER BY \(btrim\(.*\) = left\(\$2::text, -1\)\) DESC/); expect(params[1]).toBe('oatly%');
  });
});
