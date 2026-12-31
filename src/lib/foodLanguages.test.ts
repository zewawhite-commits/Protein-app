import { beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { allFoods, loadAllFoods } from './foods';
import { inEnglish } from './foodWords';
import { searchInOrder } from './searchOrder';
import { impossible, suspect } from './foodCheck';
import type { Food } from './types';

beforeAll(async () => { vi.stubGlobal('fetch', async (u: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(`public/data/${String(u).split('/').pop()!.split('?')[0]}`, 'utf8')) })); await loadAllFoods(); });
const first = (q: string) => searchInOrder(q, { limit: 1 })[0]?.name;

describe('foods in other languages', () => {
  it('opens the same food as in English, with or without accents', () => {
    for (const [word, en] of [['espinacas', 'spinach'], ['épinards', 'spinach'], ['epinards', 'spinach'], ['spinazie', 'spinach'], ['菠菜', 'spinach'], ['سبانخ', 'spinach'], ['Jamón', 'ham'], ['pepino', 'cucumber'], ['огурец', 'cucumber'], ['ананас', 'pineapple'], ['arroz', 'rice'], ['पालक', 'spinach'], ['aubergine', 'eggplant'], ['amandes', 'almonds']]) expect([word, first(word)]).toEqual([word, first(en)]);
  });
  it('leaves dishes and words that mean something else alone', () => {
    for (const w of ['pain', 'latte', 'maki', 'roti', 'orzo', 'chili', 'curry', 'all', 'man', 'bánh mì', 'arroz con pollo', 'torta', 'gelato', 'pie']) expect(inEnglish(w)).toBe(w);
  });
  it('never takes over the exact name of a food we have', () => {
    const words = JSON.parse(readFileSync('public/data/food-languages.json', 'utf8')).words as Record<string, string>, names = new Set(allFoods().map((f) => f.name.toLowerCase()));
    expect(Object.keys(words).length).toBeGreaterThan(230);
    expect(Object.values(words).flatMap((l) => l.split(', ')).filter((w) => names.has(w))).toEqual([]);
  });
  it('plain foods come before dishes named after them', () => {
    for (const [q, name] of [['ricotta', /^Cheese, ricotta/], ['sour cream', /^Cream, sour/], ['black pepper', /^Spices, pepper/], ['rye bread', /^Bread, rye/], ['mung beans', /cooked, boiled/], ['white beans', /cooked, boiled/], ['farro', /^Spelt/], ['english muffin', /^English muffins, plain/], ['cookies', /^Cookie, NFS/]] as const) expect(first(q)).toMatch(name);
    expect(searchInOrder('kombucha')).toEqual([]);
  });
});

describe('records whose numbers can’t be right', () => {
  const p = (name: string, kcal: number, protein = 0, carbs = 0, fat = 0, o: Partial<Food> = {}) => ({ name, source: 'off', per100: { kcal, protein, carbs, fat, fiber: null }, ...o }) as unknown as Food;
  it('knows an oil, milk or honey saved with the wrong calories', () => {
    for (const f of [p('Extra Virgin Olive Oil, Bertolli', 130, 0, 0, 14, { brand: 'Bertolli' }), p("Huile d'olive vierge extra", 108, 0, 0, 12), p('Honey', 60, 0, 16), p('Whole milk', 600, 30, 40, 33), p('Water', 41, 0, 10), p('Almonds', 170, 6, 6, 15), p('Coke Zero', 140, 0, 35)]) expect(suspect(f)).toMatch(/normally has .*check the pack/);
  });
  it('accepts the right ones and foods that only mention them', () => {
    for (const f of [p('Extra Virgin Olive Oil', 824, 0, 0, 91.6), p('Tuna in olive oil', 190, 25, 0, 10), p('Whole milk', 64, 3.3, 4.7, 3.6), p('Milk chocolate', 535, 7.6, 59, 30), p('Coconut water', 19, 0.7, 3.7, 0.2), p('Honey roasted peanuts', 570, 24, 26, 42), p('Diet Coke', 0), p('Green tea', 0), p('Sea salt', 0), p('Thé vert', 0)]) expect([f.name, suspect(f)]).toEqual([f.name, null]);
  });
  it('questions zero for everything, and calories that don’t fit', () => { expect(suspect(p('Fish and chips', 0))).toMatch(/0 for everything/); expect(suspect(p('Brioche', 580, 0, 96, 0.7))).toMatch(/don’t fit/); });
  it('finds nothing wrong with the app’s own 30,000 foods', () => { expect(allFoods().filter((f) => impossible(f) || suspect(f)).map((f) => f.name)).toEqual([]); });
});
