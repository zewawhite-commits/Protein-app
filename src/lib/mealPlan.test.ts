import { describe, expect, it } from 'vitest';
import { answers, dueToConfirm, groceryList, planStatus, plannedVsActual } from './mealPlan';
import type { CustomFood, LogEntry } from './types';

const food = (name: string, kcal: number, protein: number, sourceNote?: string) => ({ name, per100: { kcal, protein, carbs: 10, fat: 5 }, sourceNote }) as LogEntry['food'];
const e = (id: string, x: Partial<LogEntry>): LogEntry => ({ id, date: '2026-11-29', loggedAt: 1, meal: 'lunch', foodId: id, food: food('Rice', 130, 3), grams: 200, ...x });

describe('meal plan', () => {
  it('statuses', () => {
    expect(planStatus(e('a', { planned: true }))).toBe('planned');
    expect(planStatus(e('a', { planned: true, cooked: true }))).toBe('cooked');
    expect(planStatus(e('a', { planned: true, skipped: true }))).toBe('skipped');
    expect(planStatus(e('a', { planGrams: 200 }))).toBe('eaten');
    expect(planStatus(e('a', {}))).toBe('logged');
  });
  it('eating keeps the planned amount and logs what was eaten', () => {
    const p = e('a', { planned: true, date: '2026-12-01' });
    const ch = answers.ate(p, 150, '2026-11-29');
    expect(ch).toMatchObject({ planned: false, planGrams: 200, grams: 150, date: '2026-11-29' });
  });
  it('planned vs actual: skipped counts as planned, never as eaten', () => {
    const list = [e('a', { grams: 150, planGrams: 200 }), e('b', { planned: true, skipped: true }), e('c', { grams: 100 })];
    const r = plannedVsActual(list, '2026-11-29');
    expect(Math.round(r.planned.kcal)).toBe(520);
    expect(Math.round(r.actual.kcal)).toBe(325);
    expect(r.counts).toMatchObject({ eaten: 1, skipped: 1 });
  });
  it('asks only after the meal time and not for answered meals', () => {
    const list = [e('a', { planned: true, meal: 'dinner' }), e('b', { planned: true, meal: 'breakfast' }), e('c', { planned: true, skipped: true, meal: 'breakfast' })];
    expect(dueToConfirm(list, '2026-11-29', 12).map((x) => x.id)).toEqual(['b']);
  });
  it('grocery list splits dishes, combines duplicates and groups by aisle', () => {
    const dish = food('Jollof rice', 180, 4, 'Nigerian standard recipe, per 1000 g cooked: 400 g Rice, white, raw; 200 g Tomatoes, raw; 50 g Oil, vegetable');
    const own: CustomFood = { id: 'my', name: 'My bowl', source: 'custom', per100: { kcal: 1, protein: 1, carbs: 1, fat: 1 }, createdAt: 1, updatedAt: 1, recipe: { ingredients: [{ foodId: 'x', name: 'Tomatoes, raw', grams: 100, per100: { kcal: 1, protein: 1, carbs: 1, fat: 1 } }], cookedGrams: 100, servings: 1 } } as CustomFood;
    const items = [e('a', { planned: true, food: dish, grams: 500 }), e('b', { planned: true, foodId: 'my', food: food('My bowl', 1, 1), grams: 100 }), e('c', { planned: true, skipped: true, food: dish, grams: 500 })];
    const g = groceryList(items, [own]);
    const flat = Object.fromEntries(g.flatMap((x) => x.items.map((i) => [i.name, [x.aisle, Math.round(i.grams)]])));
    expect(flat['Tomatoes, raw']).toEqual(['Vegetables', 200]);
    expect(flat['Rice, white']).toEqual(['Grains & carbohydrates', 200]);
    expect(flat['Oil, vegetable'][0]).toBe('Oils, sauces & condiments');
  });
});
