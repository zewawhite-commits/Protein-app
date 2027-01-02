import { describe, expect, it } from 'vitest';
import { loggedTwice } from './twice';
import { offToFood } from './openFoodFacts';
import type { LogEntry } from './types';

const e = (o: Partial<LogEntry> = {}) => ({ id: 'a', foodId: 'x', date: '2027-01-02', meal: 'lunch', grams: 100, loggedAt: 1e12, food: {}, ...o }) as LogEntry;
describe('logged twice', () => {
  const a = e();
  it('notices the same food again within ten minutes', () => expect(loggedTwice([a], [a, e({ id: 'b', loggedAt: 1e12 + 60_000 })])?.id).toBe('b'));
  it('says nothing about another amount, meal, day, plan or time', () => {
    for (const o of [{ grams: 50 }, { meal: 'dinner' }, { date: '2027-01-03' }, { planned: true }, { foodId: 'y' }, { loggedAt: 1e12 + 3_600_000 }] as Partial<LogEntry>[]) expect(loggedTwice([a], [a, e({ id: 'b', ...o })])).toBeNull();
    expect(loggedTwice([a], [a, e({ id: 'b' }), e({ id: 'c' })])).toBeNull();
  });
});
describe('packs', () => {
  const pack = (o: object) => offToFood({ code: '1', product_name: 'Sausages', nutriments: { 'energy-kcal_100g': 250, proteins_100g: 13, carbohydrates_100g: 5, fat_100g: 20 }, serving_size: '2 sausages (57 g)', serving_quantity: 57, ...o } as never)!;
  it('offers one serving first, then the whole pack', () => expect(pack({ product_quantity: '454', product_quantity_unit: 'g' }).portions?.map((p) => p.grams)).toEqual([57, 454]));
  it('never offers the pack alone, or a size it can’t use', () => {
    expect(pack({ serving_quantity: undefined, product_quantity: 454 }).portions).toEqual([]); expect(pack({ product_quantity: 60 }).portions).toHaveLength(1); expect(pack({ product_quantity: 1, product_quantity_unit: 'kg' }).portions).toHaveLength(1);
  });
  it('keeps how processed it is', () => { expect(pack({ nova_group: 4 }).label?.nova).toBe(4); expect(pack({ nova_group: 'x' }).label).toBeUndefined(); });
});
