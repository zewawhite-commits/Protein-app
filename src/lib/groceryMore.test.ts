import { describe, expect, it } from 'vitest';
import { PLAN_OPTS, groupedByMeal, lineCost, makeItem, planNeeds, sameItem, sourcesOf, newList } from './grocery';
import { costWith } from './shopPrices';
import { shopCountry } from './shopCountry';
import type { LogEntry } from './types';

const meal = { id: 'a', date: '2026-12-14', meal: 'dinner', grams: 200, planned: true, food: { id: 'x', name: 'Tomatoes, raw', category: 'Vegetables', state: 'raw', per100: { kcal: 18 }, portions: [], source: 'usda-sr' } } as unknown as LogEntry;

describe('grocery list extras', () => {
  it('multiplies planned amounts by the number of people', () => {
    const one = planNeeds([meal], [], PLAN_OPTS), four = planNeeds([meal], [], { ...PLAN_OPTS, people: 4 });
    expect(one.length).toBeGreaterThan(0);
    expect(four[0].qty).toBeCloseTo(one[0].qty * 4);
  });
  it('shows each item once when grouped by meal, shared and loose items last', () => {
    const items = [makeItem('Salt', 1, 'pcs'), makeItem('Onion', 2, 'pcs', { from: ['Stew', 'Jollof'] }), makeItem('Rice', 500, 'g', { from: ['Jollof'] }), makeItem('Oats', 1, 'pack', { note: 'breakfast' })];
    const g = groupedByMeal(items);
    expect(g.map((x) => x.title)).toEqual(['Jollof', 'Breakfast', 'For several meals', 'Everything else']);
    expect(g.flatMap((x) => x.items)).toHaveLength(items.length);
  });
  it('only adds up prices the person gave, in the same currency', () => {
    const rice = { ...makeItem('Rice', 1000, 'g'), price: { amount: 40, qty: 500, cur: 'GHS', at: 1 } };
    const egg = { ...makeItem('Eggs', 6, 'pcs'), price: { amount: 3, qty: 6, cur: 'GBP', at: 1 } };
    expect(lineCost(rice, 'GHS')).toBe(80);
    expect(lineCost(egg, 'GHS')).toBeNull();
    expect(costWith([rice, egg, makeItem('Yam', 1, 'pcs')], 'GHS', new Map())).toEqual({ total: 80, mine: 1, shop: 0, of: 3 });
    expect(costWith([{ ...rice, atHome: true }], 'GHS', new Map())).toEqual({ total: 0, mine: 0, shop: 0, of: 0 });
  });
  it('finds the item a new one is added to, and shows a note as what it is for', () => {
    const onion = makeItem('Onion', 2, 'pcs');
    expect(sameItem([onion], makeItem('onion', 1, 'pcs'))).toBe(onion);
    expect(sameItem([onion], makeItem('Yam', 1, 'pcs'))).toBeUndefined();
    expect(sourcesOf({ ...onion, note: 'Sunday jollof' }, newList('x', 'manual', []))).toContain('For: Sunday jollof');
  });
  it('uses the chosen country, then the profile, and never guesses', () => {
    expect(shopCountry('GH', 'Nigeria')?.cur).toBe('GHS');
    expect(shopCountry(undefined, 'Nigeria')?.cur).toBe('NGN');
    expect(shopCountry(undefined, undefined)).toBeUndefined();
  });
});
