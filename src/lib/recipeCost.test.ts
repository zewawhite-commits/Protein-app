import { describe, expect, it } from 'vitest';
import { recipeCost } from './recipeCost';
import { offToFood as server } from '../../api/_lib/foodSources';
import { officialPrice } from './shopPrices';
import { mergeSnapshots } from './sync';
const now = Date.UTC(2027, 0, 2);

describe('recipe cost', () => {
  const stew = [{ name: 'Chicken breast', grams: 500 }, { name: 'Rice', grams: 200 }, { name: 'Tomatoes', grams: 200 }, { name: 'Salt', grams: 5 }, { name: 'Water', grams: 400 }];
  it('adds up the national average prices and ignores salt and water', () => {
    const c = recipeCost(stew, 'US', now)!;
    expect(c.of).toBe(3); expect(c.priced).toBe(3);
    expect(c.total).toBeGreaterThan(2); expect(c.total).toBeLessThan(12);
  });
  it('counts cooked rice as the dry rice you buy', () => {
    const dry = recipeCost([{ name: 'Rice', grams: 100 }, { name: 'Chicken breast', grams: 100 }], 'US', now)!.total;
    const cooked = recipeCost([{ name: 'Rice, cooked', grams: 100 }, { name: 'Chicken breast', grams: 100 }], 'US', now)!.total;
    expect(cooked).toBeLessThan(dry);
  });
  it('shows nothing when most ingredients have no price, or outside the three countries', () => {
    expect(recipeCost([{ name: 'Saffron', grams: 5 }, { name: 'Dried shrimp powder', grams: 50 }, { name: 'Rice', grams: 20 }], 'US', now)).toBeNull();
    expect(recipeCost(stew, 'NG', now)).toBeNull();
  });
  it('shows nothing when the meat has no price, and never prices one flour or rice as another', () => {
    expect(recipeCost([{ name: 'Lamb', grams: 100 }, { name: 'Rice', grams: 900 }, { name: 'Tomatoes', grams: 300 }], 'US', now)).toBeNull();
    for (const n of ['Cassava flour', 'Pearl millet, flour', 'Rice paper', 'Bread, chapati or roti, plain', 'Sun-dried tomatoes']) expect(officialPrice(n, 'US', now), n).toBeNull();
    expect(officialPrice('Plain flour', 'US', now)).not.toBeNull();
  });
});
it('a discontinued product is marked as no longer sold', () => {
  const p = { code: '5000000000000', product_name: 'Old biscuits', nutriments: { 'energy-kcal_100g': 480, proteins_100g: 6, carbohydrates_100g: 65, fat_100g: 21 } };
  expect(server({ ...p, obsolete: 'on' } as never)).toMatchObject({ gone: true });
  expect(server(p as never)).not.toHaveProperty('gone');
});
it('food categories from two phones are both kept, and a deleted one stays deleted', () => {
  const g = (id: string, at: number) => ({ id, name: id, foodIds: ['a'], createdAt: at, updatedAt: at }), t = Date.now();
  const m = mergeSnapshots({ foodGroups: [g('mine', t - 50)], deleted: { old: t - 10 } } as never, { foodGroups: [g('theirs', t - 60), g('old', t - 90)] } as never, t, t - 5) as { foodGroups: { id: string }[] };
  expect(m.foodGroups.map((x) => x.id).sort()).toEqual(['mine', 'theirs']);
});
