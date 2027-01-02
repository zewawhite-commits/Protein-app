import { beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadAllFoods, searchFoods } from './foods';
import { COOK_METHODS, biggestLosses, cookKind, keeps } from './cookingLoss';
import { COOK_CODES, RETENTION, RETENTION_KEYS } from './retention';
import { recipePer100 } from './recipeMath';
import { planAsk } from './planChoices';
import { addLeftover, eatFrom, pantryForCoach, toCookWith, useSoon, type LeftoverFood } from './leftovers';
import { applyPantry, makeItem, type PantryItem } from './grocery';
import { edited } from '@/components/CopyPicker';
import { sourceShare } from './known';
import type { Food, LogEntry } from './types';

beforeAll(async () => {
  vi.stubGlobal('fetch', async (u: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(`public/${String(u).replace(/^\//, '')}`, 'utf8')) }));
  await loadAllFoods();
}, 60000);
const food = (q: string): Food => searchFoods(q, { limit: 1 })[0];
const of = (f: Food, grams: number) => ({ foodId: f.id, name: f.name, grams, per100: f.per100 });

describe('cooking method in the recipe calculator', () => {
  it('every kind of food has an official row for every method', () => {
    for (const [kind, codes] of Object.entries(COOK_CODES)) { const c = codes.split(' '); expect(c.length, kind).toBe(COOK_METHODS.length); for (const x of c) expect(RETENTION[x], `${kind} ${x}`).toHaveLength(RETENTION_KEYS.length); }
    for (const r of Object.values(RETENTION)) for (const v of r) { expect(v).toBeGreaterThan(0); expect(v).toBeLessThanOrEqual(100); }
  });
  it('uses the USDA figures as printed', () => { // greens boiled in water that's thrown away: vitamin C 55%, folate 60%
    expect(keeps('greens', 'boiled', 'vitC')).toBe(0.55); expect(keeps('greens', 'boiled', 'folate')).toBe(0.6);
    expect(keeps('chicken', 'baked', 'thiamin')).toBe(0.7); expect(keeps('beef', 'fried', 'vitB12')).toBe(0.8); expect(keeps('legumes', 'stewed', 'iron')).toBe(0.85);
  });
  it('lowers vitamins but never calories or macros', () => {
    const s = food('spinach raw'), items = [of(s, 200)], raw = recipePer100(items, 200), cooked = recipePer100(items, 200, 'boiled');
    expect(cookKind(s)).toBe('greens');
    for (const k of ['kcal', 'protein', 'carbs', 'fat', 'fiber'] as const) expect(cooked[k]).toBe(raw[k]);
    expect(cooked.vitC! / raw.vitC!).toBeCloseTo(0.55, 1); expect(biggestLosses(raw, cooked)[0]).toEqual({ key: 'vitC', pct: 45 });
  });
  it('takes nothing off food that was already measured cooked, packed or unknown', () => {
    for (const q of ['spinach cooked boiled', 'chicken breast roasted', 'tomato juice canned']) expect(cookKind(food(q)), q).toBeNull();
    expect(cookKind({ name: 'Raw kale', category: 'Vegetables', state: 'raw', per100: {} as never, source: 'custom' })).toBeNull();
    const c = food('spinach cooked boiled'); expect(recipePer100([of(c, 100)], 100, 'boiled')).toEqual(recipePer100([of(c, 100)], 100));
  });
  it('knows everyday raw ingredients', () => {
    const want: Record<string, string> = { 'potatoes raw': 'potato', 'carrots raw': 'roots', 'salmon raw': 'oilyFish', 'cod raw': 'leanFish', 'shrimp raw': 'shellfish', 'egg whole raw': 'egg', 'tomatoes red ripe raw': 'tomato', 'broccoli raw': 'veg', 'rice white raw': 'rice', 'beef ground raw': 'mince' };
    const got = Object.fromEntries(Object.keys(want).map((q) => [q, cookKind(food(q))])); expect(got).toEqual(want);
  });
});

const dish: LeftoverFood = { id: 'r1', name: 'Jollof rice', state: 'cooked', source: 'custom', per100: { kcal: 150, protein: 3, carbs: 25, fat: 4 } as never };
describe('pantry and leftovers', () => {
  it('adds to the same leftovers, and eating takes it off', () => {
    let p = addLeftover([], dish, 'Jollof rice', 300, '2027-01-05', 1, 'a'); p = addLeftover(p, dish, 'Jollof rice', 200, '2027-01-05', 2, 'b');
    expect(p).toHaveLength(1); expect(p[0].qty).toBe(500);
    p = eatFrom(p, 'a', 350, 3); expect(p[0].qty).toBe(150); expect(eatFrom(p, 'a', 147, 4)).toEqual([]);
  });
  it('leftovers never cross raw food off a shopping list', () => {
    const list = [makeItem('Jollof rice', 500, 'g', {})]; expect(applyPantry(list, addLeftover([], dish, 'Jollof rice', 900, '2027-01-05', 1, 'a'))[0].atHome).toBeFalsy();
  });
  it('meal plans are asked to use in-date raw food, soonest first', () => {
    const p = [{ id: '1', name: 'Rice', updatedAt: 1 }, { id: '2', name: 'Spinach', useBy: '2027-01-03', updatedAt: 1 }, { id: '3', name: 'Old ham', useBy: '2027-01-01', updatedAt: 1 }, ...addLeftover([], dish, 'Jollof rice', 300, '2027-01-05', 1, 'a')];
    expect(toCookWith(p, '2027-01-02')).toEqual(['Spinach', 'Rice']); expect(planAsk('', { pantry: toCookWith(p, '2027-01-02') })).toMatch(/at home.*avoid list: Spinach, Rice$/); expect(planAsk('Lunch', {})).toBe('Lunch');
  });
  it('says what to use soon, and tells Coach not to suggest food past its date', () => {
    const p = [['Milk', '2027-01-03'], ['Rice'], ['Ham', '2027-01-01'], ['Tofu', '2027-01-09'], ['Ancient', '2026-10-01']].map(([name, useBy], i) => ({ id: String(i), name, useBy, updatedAt: 1 })) as PantryItem[];
    const s = useSoon(p, '2027-01-02'); expect(s.soon.map((x) => x.name)).toEqual(['Milk']); expect(s.past.map((x) => x.name)).toEqual(['Ham']);
    const line = pantryForCoach(p, '2027-01-02')[0]; expect(line).toMatch(/Ham, past its date \(2027-01-01\), do not suggest/); expect(line.indexOf('Milk')).toBeLessThan(line.indexOf('Rice')); expect(pantryForCoach([], '2027-01-02')).toEqual([]);
  });
});

const e = (id: string, kcal: number, grams: number, source = 'usda-sr', o = {}): LogEntry => ({ id, date: '2027-01-01', meal: 'lunch', loggedAt: 1, foodId: id, grams, measure: { key: 'cup', unit: 'cup', qty: 1, each: grams } as never, food: { name: id, state: 'na', source, per100: { kcal } } as never, ...o });
describe('changing what is copied', () => {
  it('leaves foods out, changes amounts, and never touches the original', () => {
    const list = [e('a', 100, 150), e('b', 50, 200), e('c', 10, 10)], out = edited(list, ['b'], { a: 90, c: undefined });
    expect(out.map((x) => [x.id, x.grams])).toEqual([['a', 90], ['c', 10]]); expect(out[0].measure).toBeUndefined(); expect(out[1].measure).toBeDefined(); expect(list[0].grams).toBe(150);
  });
});
describe('how sure the numbers are', () => {
  it('splits a day by source and always adds up to 100', () => {
    const p = sourceShare([e('a', 100, 100), e('b', 100, 100, 'off'), e('c', 100, 100, 'recipe'), e('d', 999, 999, 'off', { planned: true })]);
    expect(p.map((x) => x.level)).toEqual(['measured', 'label', 'calculated']); expect(p.reduce((a, x) => a + x.pct, 0)).toBe(100); expect(sourceShare([])).toEqual([]);
  });
});
