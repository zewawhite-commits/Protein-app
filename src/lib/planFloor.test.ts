import { describe, expect, it } from 'vitest';
import { planFloor, raisePlan, sanitizePlan, type DayPlan } from './plan';

const item = (name: string, grams: number) => ({ name, localName: '', searchQueries: [name], grams });
const day = (grams: number): DayPlan => ({ title: 'Day', tips: [], meals: [{ meal: 'lunch', title: 'Lunch', items: [item('rice', grams), item('fish', grams)] }] });
const kcal = (k: Record<string, number | null>) => (i: { name: string }) => k[i.name];

describe('a planned day never goes below the person’s minimum', () => {
  it('knows the minimum for each person', () => {
    expect(planFloor({})).toBe(1200); expect(planFloor({ sex: 'female' })).toBe(1200); expect(planFloor({ sex: 'male' })).toBe(1500);
    expect(planFloor({ sex: 'female', pregnant: true, targets: { kcal: 2200 } })).toBe(2090);
    expect(planFloor({ sex: 'male', age: 16, targets: { kcal: 2600 } })).toBe(2470);
    expect(planFloor({ sex: 'female', age: 30, targets: { kcal: 2600 } })).toBe(1200); // an adult may plan a lighter day
  });
  it('makes portions bigger when the foods add up to too little', () => {
    const next = raisePlan(day(400), 1200, kcal({ rice: 130, fish: 100 })); // 920 kcal
    expect(next.raised).toBe(1200);
    expect(next.meals[0].items.map((i) => i.grams)).toEqual([522, 522]);
    expect((522 * 130 + 522 * 100) / 100).toBeGreaterThanOrEqual(1200);
    expect(raisePlan(next, 1200, kcal({ rice: 130, fish: 100 }))).toBe(next); // once only
  });
  it('leaves a day alone that is fine, unsure, or far too small to fix by portions', () => {
    for (const [p, k] of [[day(700), { rice: 130, fish: 100 }], [day(400), { rice: 130, fish: null }], [day(100), { rice: 130, fish: 100 }]] as const) expect(raisePlan(p, 1200, kcal(k))).toBe(p);
  });
  it('an edited plan is checked again', () => expect(sanitizePlan({ ...day(400), raised: 1200 }).raised).toBeUndefined());
});
