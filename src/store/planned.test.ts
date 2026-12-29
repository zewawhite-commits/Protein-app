import { describe, expect, it } from 'vitest';
import { addDays, todayKey } from '@/lib/dates';
import type { Food } from '@/lib/types';
import { useStore } from './useStore';

const food = { id: 'x', name: 'Rice', category: '', state: 'cooked', source: 'custom', per100: { kcal: 130, protein: 3, carbs: 28, fat: 0, fiber: 0 }, portions: [] } as unknown as Food;
const add = (days: number, planned?: boolean) => useStore.getState().addEntry({ date: addDays(todayKey(), days), meal: 'lunch', food, grams: 100, planned });

describe('planned or eaten', () => {
  it('food put on a day to come is a plan, today and past days count as eaten unless planned', () => {
    expect(add(1).planned).toBe(true);
    expect(add(0).planned).toBeUndefined();
    expect(add(-1).planned).toBeUndefined();
    expect(add(0, true).planned).toBe(true);
  });
});
