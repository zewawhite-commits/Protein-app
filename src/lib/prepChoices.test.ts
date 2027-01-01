import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadFoodDb, type FoodDb } from './foods';
import { cookedHow, cookingChoices, tinChoices } from './prepChoices';
import { barcodeCountry } from './barcodeCountry';
import { plainProduct } from './foodSearch';

let db: FoodDb;
beforeAll(async () => { (globalThis as unknown as { fetch: unknown }).fetch = async () => new Response(readFileSync('public/data/foods.json', 'utf8')); db = await loadFoodDb(); });
const by = (n: string) => db.foods.find((f) => f.name === n)!;
describe('the same food in its other real records', () => {
  it('offers each way of cooking with its own record', () => {
    const c = cookingChoices(by('Cod, flesh only, baked'), db.foods);
    expect(c.map((x) => x.label)).toEqual(['Raw', 'Steamed', 'Microwaved', 'Grilled', 'Baked']);
    expect(new Set(c.map((x) => x.food.id)).size).toBe(5); expect(c.every((x) => x.food.source === by('Cod, flesh only, baked').source)).toBe(true);
  });
  it('never mixes two different foods', () => {
    for (const f of db.foods.filter((_, i) => i % 97 === 0)) for (const c of cookingChoices(f, db.foods)) expect(cookedHow(c.food.name)?.key).toBe(cookedHow(f.name)?.key);
    expect(cookedHow('Rice, cooked')).toBeNull();
  });
  it('drained or with the liquid, for tins that have both', () => {
    const c = tinChoices(by('Beans, kidney, red, mature seeds, canned, drained solids'), db.foods);
    expect(c.map((x) => [x.label, x.food.per100.kcal])).toEqual([['Drained', 124], ['With the liquid', 81]]);
    expect(tinChoices(by('Apples, raw, with skin') ?? db.foods[0], db.foods)).toEqual([]);
  });
});
it('tells which country a barcode is from', () => {
  expect(barcodeCountry('3017620422003')).toBe('France'); expect(barcodeCountry('036000291452')).toBe('USA or Canada'); expect(barcodeCountry('5000159407236')).toBe('United Kingdom');
  expect(barcodeCountry('6291041500213')).toBe('United Arab Emirates'); expect(barcodeCountry('2000000000008')).toBeNull(); expect(barcodeCountry('40822938')).toBeNull();
});
it('finds what a product is without its brand', () => expect(plainProduct({ name: 'Acme Crunchy Peanut Butter 340g, Acme', brand: 'Acme' })).toBe('crunchy peanut butter'));
