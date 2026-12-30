import { afterEach, describe, expect, it } from 'vitest';
import { useStore } from '@/store/useStore';
import { addMealSection, allMeals, mealLabel, saidOwnMeal, type MealSetup } from './meals';

afterEach(() => useStore.getState().updateSettings({ mealSetup: undefined }));

describe('adding your own meals', () => {
  it('has no limit, and each meal keeps its own name and time', () => {
    let setup: MealSetup | undefined;
    for (let i = 1; i <= 15; i++) setup = addMealSection(setup, 4, `Meal no ${i}`, `${String(i + 6).padStart(2, '0')}:15`).setup;
    expect(setup!.order).toHaveLength(20); // 15 new + the 5 standard ones
    expect(new Set(setup!.order).size).toBe(20);
    const mine = setup!.order.filter((m) => m.startsWith('m-'));
    expect(mine.map((m) => setup!.names![m])).toEqual(Array.from({ length: 15 }, (_, i) => `Meal no ${i + 1}`));
    expect(setup!.times![mine[9]]).toBe('16:15');
  });
  it('puts a meal in its place in the day', () => {
    const { setup, meal } = addMealSection(undefined, 4, 'Pre-workout', '17:00');
    expect(setup.order.indexOf(meal)).toBe(setup.order.indexOf('lunch') + 1);
    expect(setup.order.indexOf(meal)).toBeLessThan(setup.order.indexOf('dinner'));
  });
  it('gives back a meal they already have instead of a second one', () => {
    const a = addMealSection(undefined, 4, 'Supper', '21:00');
    const b = addMealSection(a.setup, 4, ' supper ', '21:30');
    expect(b).toMatchObject({ existed: true, meal: a.meal });
    expect(b.setup.order).toHaveLength(a.setup.order.length);
    expect(b.setup.times![a.meal]).toBe('21:30');
    expect(addMealSection(undefined, 4, 'Lunch').meal).toBe('lunch');
  });
  it('never renames food logged in a removed section', () => {
    const setup: MealSetup = { order: ['breakfast', 'lunch', 'dinner'] };
    expect(addMealSection(setup, 4, 'Tea', undefined, new Set(['snack'])).meal).toMatch(/^m-/);
  });
  it('own meals are counted in lists of every meal, once', () => {
    const { setup, meal } = addMealSection(undefined, 4, 'Meal 6', '15:00');
    useStore.getState().updateSettings({ mealSetup: setup });
    const list = allMeals([meal, 'lunch', 'm-gone1']);
    expect(list).toEqual(expect.arrayContaining([meal, 'm-gone1', 'other']));
    expect(new Set(list).size).toBe(list.length);
    expect(mealLabel(meal)).toBe('Meal 6');
  });
  it('voice understands their own meal names', () => {
    const { meal } = addMealSection(undefined, 4, 'Pre-workout');
    const meals = [{ value: 'lunch' as const, label: 'Lunch' }, { value: meal, label: 'Pre-workout' }];
    expect(saidOwnMeal('two eggs and toast for my pre workout', meals)).toEqual({ meal, rest: 'two eggs and toast' });
    expect(saidOwnMeal('For pre-workout I had a banana', meals)).toEqual({ meal, rest: 'I had a banana' });
    expect(saidOwnMeal('two eggs for lunch', meals)).toBeNull();
    expect(saidOwnMeal('a pre-workout shake', meals)).toBeNull();
  });
});
