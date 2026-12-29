import { describe, expect, it } from 'vitest';
import { correctSearch, typoDistance } from '../_lib/spelling';
import { searchFoodDb, type Query } from '../_lib/foodDb';

const row = (name: string, id: string) => ({ name, source: 'off', source_id: id, brand: null, barcode: null, category: null, food_form: 'packaged', kcal_100g: '100', protein_100g: '5', carbs_100g: '5', fat_100g: '5', fiber_100g: null, serving_size_g: null });

describe('spelling correction for food searches', () => {
  it.each([
    ['chiken brest', 'chicken breast'], ['yogart', 'yogurt'], ['spagetti', 'spaghetti'], ['brocoli', 'broccoli'],
    ['bannana', 'banana'], ['avacado', 'avocado'], ['nuttela', 'nutella'], ['snikers', 'snickers'], ['jolof rice', 'jollof rice'],
    ['tomatoe soup', 'tomato soup'], ['potatos', 'potato'], ['indomei', 'indomie'], ['lasagnia', 'lasagna'],
  ])('%s → %s', (typed, meant) => expect(correctSearch(typed)).toBe(meant));

  it.each(['chicken breast', 'egusi soup', 'jollof rice', 'fonio', 'nutella', 'moi moi', 'milk 2.5%', 'eggs', 'eba', 'suya', 'yoghurt'])(
    'leaves %s alone', (q) => expect(correctSearch(q)).toBeNull());

  it('counts swapped letters as one edit and stops above the cap', () => {
    expect(typoDistance('mikl', 'milk', 2)).toBe(1);
    expect(typoDistance('rice', 'bread', 1)).toBe(2);
  });

  const fake = (found: Record<string, number>): { run: Query; asked: string[] } => {
    const asked: string[] = [];
    return { asked, run: async (_sql, params) => {
      const key = String(params[params.length - 3]).slice(0, -1);
      const [limit, offset] = params.slice(-2) as number[];
      asked.push(key);
      return Array.from({ length: found[key] ?? 0 }, (_, i) => row(`${key} ${i}`, `${key}-${i}`)).slice(offset, offset + limit);
    } };
  };

  it('a misspelled search shows the corrected results, on every page', async () => {
    const { run } = fake({ 'chicken breast': 30, 'chiken brest': 2 });
    const one = await searchFoodDb('chiken brest', 1, 20, run);
    expect(one!.foods.slice(0, 3).map((f) => f.name)).toEqual(['chiken brest 0', 'chicken breast 0', 'chiken brest 1']);
    expect(one).toMatchObject({ hasMore: true });
    const two = await searchFoodDb('chiken brest', 2, 20, run);
    expect(two!.foods).toHaveLength(10);
    expect(two!.foods[0].name).toBe('chicken breast 20');
  });

  it('products that share the typo never hide the correctly spelled ones', async () => {
    const { run } = fake({ 'spagetti': 25, 'spaghetti': 50 });
    const count = async (page: number) => { const f = (await searchFoodDb('spagetti', page, 20, run))!; return [f.foods.filter((x) => x.name.startsWith('spagetti')).length, f.foods.filter((x) => x.name.startsWith('spaghetti')).length, f.hasMore]; };
    expect(await count(1)).toEqual([20, 20, true]);
    expect(await count(2)).toEqual([5, 20, true]);
    expect(await count(3)).toEqual([0, 10, false]);
  });

  it('a correct search asks the database once', async () => {
    const { run, asked } = fake({ milk: 5 });
    await searchFoodDb('milk', 1, 20, run);
    expect(asked).toEqual(['milk']);
  });
});
