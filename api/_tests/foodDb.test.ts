import { describe, expect, it } from 'vitest';
import { neonQuery, rowToFood, searchFoodDb, searchKey, sqlEndpoint } from '../_lib/foodDb';

const CONN = 'postgresql://user:secret@ep-cool-name-123456-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require';

describe('food database search', () => {
  it('finds the HTTPS endpoint for a Neon connection string and refuses other hosts', () => {
    expect(sqlEndpoint(CONN)).toBe('https://api.eu-central-1.aws.neon.tech/sql');
    expect(sqlEndpoint('postgres://u:p@localhost:5432/db')).toBeNull();
  });

  it('cleans the search the same way the importer cleaned names', () => {
    expect(searchKey("  Crème Brûlée & Ben's 2.5% ")).toBe('creme brulee and bens 2.5%');
    expect(searchKey('Молоко 3.2% «Домик»')).toBe('молоко 3.2% домик');
    const names = ['寿司', 'ラーメン', '김치찌개', 'حليب', 'דבש', 'दूध'];
    expect(names.map(searchKey)).toEqual(names);
    expect(searchKey('Γάλα')).toBe('γαλα');
  });

  it('sends a parameterised query and maps rows to foods', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fakeFetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({
        fields: ['name', 'brand', 'barcode', 'category', 'food_form', 'kcal_100g', 'protein_100g', 'carbs_100g', 'fat_100g', 'fiber_100g', 'serving_size_g', 'source', 'source_id'].map((name) => ({ name })),
        rows: [
          ['GREEK YOGURT, PLAIN', 'FAGE', '5201054017456', 'Yogurt', 'packaged', '97', '9', '3.9', '5', null, '170', 'usda_branded', '2000123'],
          ['Chicken breast, roasted', null, null, null, 'single_cooked', '165', '31', '0', '3.6', '0', null, 'usda_sr', '171477'],
          ['Ignored recipe', null, null, null, 'mixed_dish', '100', '5', '10', '3', null, null, 'recipe:x', '1'],
        ],
      }), { status: 200 });
    }) as unknown as typeof fetch;
    const run = neonQuery(CONN, fakeFetch)!;
    const r = await searchFoodDb('greek yogurt', 1, 20, run);
    expect(calls).toHaveLength(1);
    const sent = JSON.parse(String(calls[0].init.body));
    expect(sent.params.slice(0, 3)).toEqual(['%greek%', '%yogurt%', 'greek yogurt%']);
    expect(sent.query).not.toContain('greek');
    // Only a capped pool is ranked, so a common word doesn't read tens of thousands of rows.
    expect(sent.query).toContain('LIMIT 300)');
    // Copies of one product show once.
    expect(sent.query).toContain('WHERE copy = 1');
    expect(sent.query).toContain('LIMIT 600)');
    // Ordering that pool made Postgres read the whole table for less common words.
    expect(sent.query).not.toContain('ORDER BY id LIMIT 600');
    expect((calls[0].init.headers as Record<string, string>)['Neon-Connection-String']).toBe(CONN);
    expect(r!.foods.map((x) => x.id)).toEqual(['usda:2000123', 'usda:171477']);
    expect(r!.foods[0]).toMatchObject({ name: 'Greek Yogurt, Plain, Fage', kind: 'branded', source: 'usda-branded', portions: [{ label: '1 serving', grams: 170 }] });
    expect(r!.foods[0].per100).toMatchObject({ kcal: 97, protein: 9, carbs: 3.9, fat: 5, fiber: null });
    expect(r!.foods[1]).toMatchObject({ kind: 'generic', source: 'usda-sr', fdcId: 171477 });
  });

  it('puts a product with exactly the words searched first, and never finds a short word inside a longer one', async () => {
    const seen: string[] = [];
    const run = async (q: string) => { seen.push(q); return []; };
    await searchFoodDb('al ain dates', 1, 20, run);
    await searchFoodDb('egg', 1, 20, run);
    expect(seen[0]).toMatch(/search_name = left.*array_agg.*LIKE \$\d+\) DESC/s);
    expect(seen[0].match(/substr\(\$1, 2\)/g)?.length).toBeGreaterThan(0);
    expect(seen[0]).not.toContain('substr($3, 2)');
    expect(seen.at(-1)).not.toContain('substr($1, 2)');
  });

  it('searches packaged products only when asked', async () => {
    const seen: string[] = [];
    await searchFoodDb('milk', 1, 20, async (q) => { seen.push(q); return []; }, true);
    expect(seen[0]).toContain("(source IN ('off', 'usda_branded'))");
    expect(seen[0]).not.toContain('usda_sr');
  });

  it('shows readable names', () => {
    const row = (name: string, brand: string | null) => rowToFood({ source: 'off', source_id: '1', name, brand, protein_100g: '1' })!.name;
    expect(row('Baker&#39;s &quot;best&quot; loaf', null)).toBe('Baker\'s "best" loaf');
    expect(row('5201627260364', 'Fage')).toBe('Fage product');
    expect(row('5201627260364', null)).toBe('Product without a name');
    expect(row('寿司', null)).toBe('寿司');
  });

  it('gives up quietly without a database', async () => {
    expect(await searchFoodDb('rice', 1, 20, null)).toBeNull();
    expect(rowToFood({ source: 'off', source_id: null, name: 'x' })).toBeNull();
  });
});
