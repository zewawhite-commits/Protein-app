import { beforeEach, describe, expect, it } from 'vitest';
import { copyPlanned, movePlanned } from '@/components/MovePlan';
import { useStore } from '@/store/useStore';

const food = { id: 'usda:1', name: 'Rice, cooked', source: 'usda-sr', per100: { protein: 3, kcal: 130, fat: 0, carbs: 28, fiber: 0 } } as never;
const all = () => useStore.getState().entries;

describe('moving and copying planned meals', () => {
  beforeEach(() => useStore.setState({ entries: [], deleted: {} }));

  it('moves a planned food to another day and meal, still planned', () => {
    const e = useStore.getState().addEntry({ date: '2030-01-07', meal: 'lunch', food, grams: 200, planned: true });
    movePlanned([e], '2030-01-09', 'dinner');
    expect(all()).toHaveLength(1);
    expect(all()[0]).toMatchObject({ date: '2030-01-09', meal: 'dinner', grams: 200, planned: true });
  });

  it('copies a planned food and leaves the first one alone', () => {
    const e = useStore.getState().addEntry({ date: '2030-01-07', meal: 'lunch', food, grams: 200, planned: true });
    copyPlanned([e], '2030-01-10', 'breakfast');
    expect(all().map((x) => [x.date, x.meal, x.planned])).toEqual(expect.arrayContaining([['2030-01-07', 'lunch', true], ['2030-01-10', 'breakfast', true]]));
    expect(all()).toHaveLength(2);
  });

  it('keeps a plate together, as its own plate', () => {
    const plate = { id: 'p1', name: 'My plate' } as never;
    const list = [100, 50].map((grams) => useStore.getState().addEntry({ date: '2030-01-07', meal: 'lunch', food, grams, planned: true, plate }));
    copyPlanned(list, '2030-01-08', 'lunch');
    const made = all().filter((x) => x.date === '2030-01-08');
    expect(made).toHaveLength(2);
    expect(new Set(made.map((x) => x.plate?.id)).size).toBe(1);
    expect(made[0].plate?.id).not.toBe('p1');
  });

  it('never counts a copy of an eaten meal as eaten', () => {
    const e = useStore.getState().addEntry({ date: '2030-01-07', meal: 'lunch', food, grams: 180, planned: false });
    useStore.setState({ entries: [{ ...e, planGrams: 200 }] });
    copyPlanned(all(), '2030-01-08', 'lunch');
    expect(all().find((x) => x.date === '2030-01-08')).toMatchObject({ planned: true, grams: 200 });
  });
});
