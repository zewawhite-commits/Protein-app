import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { allFoods, loadAllFoods } from './foods';
import { DISH_TYPES, foodKind, SIMPLE_GROUPS } from './foodKind';
import { inEnglish } from './foodWords';
import { fillIn } from './productDetails';
import { resolve, searchInOrder } from './searchOrder';
import type { Food } from './types';

beforeAll(async () => {
  globalThis.fetch = (async (u: string) => new Response(readFileSync(`public/data/${String(u).split('/').pop()}`))) as never;
  await loadAllFoods();
});
const named = (n: string) => allFoods().find((f) => f.name === n)!;

describe('food categories', () => {
  it('lists only real, simple foods under Simple foods', () => {
    const bad = SIMPLE_GROUPS.flatMap((g) => g.foods.map((n) => [n, resolve(n)?.food] as const)).filter(([, f]) => !f || foodKind(f) !== 'simple').map(([n]) => n);
    expect(bad).toEqual([]);
  });
  it('tells simple foods, dishes and products apart', () => {
    for (const n of ['Banana, raw', 'Cheese, feta', 'Milk, fat free (skim)', 'Nuts, almonds']) expect(foodKind(named(n)), n).toBe('simple');
    for (const n of ['Burrito, cheese only', 'POPEYES, Coleslaw', 'Pizza with meat and fruit, thick crust']) expect(foodKind(named(n)), n).toBe('dish');
    expect(foodKind({ name: 'Oreo Original', category: 'Packaged product', source: 'off' })).toBe('brand');
    for (const q of ['sushi', 'biryani', 'paella', 'tacos', 'pierogi']) expect(foodKind(searchInOrder(q)[0]), q).toBe('dish');
  });
  it('has dishes behind every kind of dish', () => {
    for (const [label, q] of DISH_TYPES) expect(searchInOrder(q, { limit: 200 }).filter((f) => foodKind(f) === 'dish').length, label).toBeGreaterThan(20);
  });
  it('understands food words in other languages, but leaves dish names alone', () => {
    expect(['arroz', 'Poulet', '牛奶', 'молоко', 'دجاج', 'queso', 'Hähnchen'].map(inEnglish)).toEqual(['rice', 'chicken', 'milk', 'milk', 'chicken', 'cheese', 'chicken']);
    expect(['arroz con pollo', 'latte', 'pain au chocolat', 'chai', 'rice'].map(inEnglish)).toEqual(['arroz con pollo', 'latte', 'pain au chocolat', 'chai', 'rice']);
  });
});

describe('filling in a product from its label', () => {
  const ours = { id: 'off:5000159407236', ref: '5000159407236', name: 'Mars', category: 'Packaged product', state: 'na', source: 'off', per100: { kcal: 449, protein: 4, carbs: 69, fat: 17, fiber: null }, portions: [] } as unknown as Food;
  const label = { ...ours, per100: { kcal: 448, protein: 4.2, carbs: 69, fat: 17, fiber: 1, sugar: 60, satFat: 8 }, portions: [{ label: '1 bar', grams: 51 }], label: { ingredients: 'Sugar, milk' }, image: 'https://images.openfoodfacts.org/x.jpg' } as unknown as Food;
  it('adds what is missing and never changes a number already shown', () => {
    const f = fillIn(ours, label);
    expect(f.per100).toMatchObject({ kcal: 449, protein: 4, fiber: 1, sugar: 60, satFat: 8 });
    expect(f).toMatchObject({ image: label.image, label: label.label, portions: label.portions });
  });
  it('adds nothing from another product or a different recipe', () => {
    expect(fillIn(ours, { ...label, ref: '5000159407243' })).toBe(ours);
    expect(fillIn(ours, { ...label, per100: { ...label.per100, kcal: 300 } })).toBe(ours);
    expect(fillIn(ours, null)).toBe(ours);
  });
});
