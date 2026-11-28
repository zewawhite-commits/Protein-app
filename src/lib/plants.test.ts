import { describe, expect, it } from 'vitest';
import { plantProtein } from './plantProtein';
import { plantDiversity, plantNutrients } from './insights';
import type { Food, LogEntry } from './types';

const f = (id: string, name: string, protein: number, extra: Partial<Food> = {}): Food => ({ id, name, category: 'x', state: 'cooked', per100: { kcal: 100, protein, carbs: 10, fat: 2 }, portions: [{ label: '1 cup', grams: 170 }], source: 'usda-sr', ...extra } as Food);

describe('plant protein finder', () => {
  it('groups plant foods, ranks by protein and leaves out animal foods and sauces', () => {
    const list = plantProtein([f('1', 'Lentils, cooked', 9), f('2', 'Tofu, firm', 15), f('3', 'Chicken breast', 31), f('4', 'Soy sauce', 8), f('5', 'Seitan', 25), f('6', 'Black bean stew', 7, { source: 'recipe', sourceNote: 'standard recipe, per 300 g cooked: 200 g Beans, black' })]);
    expect(list.map((p) => p.food.name)).toEqual(['Seitan', 'Tofu, firm', 'Lentils, cooked', 'Black bean stew']);
    expect(list.find((p) => p.food.name === 'Lentils, cooked')).toMatchObject({ group: 'beans', perServing: 15.3, serving: { label: '1 cup', grams: 170 } });
    expect(list.find((p) => p.food.name === 'Black bean stew')!.group).toBe('dishes');
  });
});

describe('plant variety and nutrients', () => {
  const e = (date: string, food: Food, grams = 100): LogEntry => ({ id: date + food.id, date, meal: 'lunch', foodId: food.id, food, grams, loggedAt: 1 } as LogEntry);
  const stew = f('s', 'Egusi soup', 8, { source: 'recipe', sourceNote: 'standard recipe, per 400 g cooked: 50 g Melon seeds; 100 g Spinach, raw; 80 g Beef; 10 g Oil, palm' });
  it('counts different plants, including those inside dishes, but not meat, oil or salt', () => {
    const d = plantDiversity([e('2026-11-27', stew), e('2026-11-26', f('b', 'Bananas, raw', 1)), e('2026-11-25', f('a', 'Apples, raw', 0.3))], '2026-11-28');
    expect(d.week).toEqual(['apple', 'banana', 'melon seed', 'spinach']);
  });
  it('averages protein, fibre, iron, calcium, zinc, vitamin D and B12 over logged days', () => {
    const tofu = f('t', 'Tofu', 15, { per100: { kcal: 144, protein: 15, carbs: 3, fat: 8, iron: 2.7, calcium: 350 } as Food['per100'] });
    const r = plantNutrients(['2026-11-26', '2026-11-27', '2026-11-28'].map((d) => e(d, tofu, 200)), '2026-11-28', 60);
    expect(r.loggedDays).toBe(3);
    expect(r.items.find((n) => n.key === 'protein')).toMatchObject({ avg: 30, pct: 50 });
    expect(r.items.find((n) => n.key === 'calcium')!.avg).toBe(700);
    expect(r.items.find((n) => n.key === 'vitB12')!.known).toBe(0);
  });
});
