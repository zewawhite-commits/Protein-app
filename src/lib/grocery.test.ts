import { describe, expect, it } from 'vitest';
import { applyPantry, copyList, fmtQty, frequentItems, makeItem, mergeItems, needsFromPlanned, newList, periodRange, periodText, refreshFromNeeds } from './grocery';
import { sanitizeGroceryAi } from './groceryAi';
import type { LogEntry } from './types';

const food = (name: string) => ({ id: name, name, per100: { kcal: 100, protein: 1, carbs: 1, fat: 1 } }) as unknown as LogEntry['food'];
const plan = (name: string, grams: number, extra: Partial<LogEntry> = {}) => ({ id: name + grams, date: '2026-12-05', meal: 'dinner', foodId: name, food: food(name), grams, loggedAt: 1, planned: true, ...extra }) as LogEntry;

describe('grocery lists', () => {
  it('adds up the same ingredient and keeps different varieties apart', () => {
    const out = mergeItems([makeItem('Tomatoes, raw', 300)], [makeItem('Tomatoes, raw', 400), makeItem('Onions, red', 100), makeItem('Onions, white', 50)]);
    expect(out.find((x) => x.name.startsWith('Tomatoes'))!.qty).toBe(700);
    expect(out.filter((x) => /onion/i.test(x.name))).toHaveLength(2);
  });

  it('never adds grams to pieces', () => {
    const out = mergeItems([makeItem('Eggs', 6, 'pcs')], [makeItem('Eggs', 100, 'g')]);
    expect(out).toHaveLength(2);
  });

  it('only counts planned, not skipped or eaten, meals', () => {
    const needs = needsFromPlanned([plan('Rice, white', 200), plan('Rice, white', 100), plan('Chicken', 150, { skipped: true }), plan('Beans', 80, { planned: false })], []);
    expect(needs).toHaveLength(1);
    expect(needs[0].qty).toBe(300);
  });

  it('updates from the plan without losing what the person added or bought', () => {
    const manual = makeItem('Bin bags', 1, 'pcs', { manual: true });
    const bought = { ...makeItem('Spinach', 200), bought: true };
    const stale = makeItem('Chicken', 300);
    const out = refreshFromNeeds([manual, bought, stale], [makeItem('Spinach', 100), makeItem('Garlic', 20)]);
    expect(out.map((x) => x.name).sort()).toEqual(['Bin bags', 'Garlic', 'Spinach']);
    expect(out.find((x) => x.name === 'Spinach')!.bought).toBe(true);
  });

  it('marks pantry items as already at home', () => {
    const out = applyPantry([makeItem('Salt', 5), makeItem('Rice', 500)], [{ id: 'p', name: 'salt', updatedAt: 1 }]);
    expect(out.find((x) => x.name === 'Salt')!.atHome).toBe(true);
    expect(out.find((x) => x.name === 'Rice')!.atHome).toBeUndefined();
    const more = applyPantry([makeItem('Onions, raw', 100), makeItem('Peppers, red', 50)], [{ id: 'o', name: 'Onions', updatedAt: 1 }, { id: 'g', name: 'Peppers, green', updatedAt: 1 }]);
    expect(more[0].atHome).toBe(true);
    expect(more[1].atHome).toBeUndefined();
  });
});

import { recipeNeeds, reuseList, sourcesOf } from './grocery';
describe('grocery sources and reuse', () => {
  it('names every source of an item', () => {
    const planner = newList('Week', 'planner', []);
    const x = makeItem('Tomatoes', 200, 'g', { from: ['Jollof rice', 'Chicken stew'] });
    expect(sourcesOf(x, planner)).toEqual(['Meal Planner – Jollof rice', 'Meal Planner – Chicken stew']);
    const mine = newList('Mine', 'recipes', []);
    expect(sourcesOf(makeItem('Rice', 500, 'g', { manual: true, via: 'db' }), mine)).toEqual(['Nutivili food database']);
    expect(sourcesOf(makeItem('Foil', 1, 'pcs', { manual: true, via: 'typed' }), mine)).toEqual(['Added by you']);
    expect(sourcesOf(makeItem('Onions', 100, 'g', { from: ['Stir-fry'] }), mine)).toEqual(['Recipe – Stir-fry']);
  });
  it('scales a measured recipe to the servings chosen', () => {
    // Whole recipe: 1000 g cooked from 600 g rice + 400 g chicken; 2 servings of 250 g = half.
    const items = recipeNeeds('Rice and chicken', [{ name: 'Rice, white', grams: 600 }, { name: 'Chicken breast', grams: 400 }], 250, 2, 1000);
    expect(items.map((i) => [i.name, Math.round(i.qty)])).toEqual([['Rice, white', 300], ['Chicken breast', 200]]);
    expect(items[0].from).toEqual(['Rice and chicken']);
  });
  it('shops again from a fresh copy and leaves the old list as it was', () => {
    const old = { ...newList('Week 1', 'manual', [makeItem('Eggs', 12, 'pcs', { bought: true, manual: true })]), status: 'completed' as const };
    const copy = reuseList(old);
    expect(copy.id).not.toBe(old.id);
    expect(copy.status).toBe('active');
    expect(copy.items[0].bought).toBe(false);
    expect(old.items[0].bought).toBe(true);
  });
});

describe('grocery lists: periods, units and copies', () => {
  it('works out the dates for daily, weekly, monthly and custom lists', () => {
    expect(periodRange('day', '2026-12-07')).toEqual({ from: '2026-12-07', to: '2026-12-07' });
    expect(periodRange('week', '2026-12-07')).toEqual({ from: '2026-12-07', to: '2026-12-13' });
    expect(periodRange('month', '2026-12-07')).toEqual({ from: '2026-12-07', to: '2027-01-06' });
    expect(periodRange('month', '2027-01-31')).toEqual({ from: '2027-01-31', to: '2027-02-28' });
    expect(periodRange('custom', '2026-12-07', '2026-12-09')).toEqual({ from: '2026-12-07', to: '2026-12-09' });
    expect(periodText({ period: 'week', from: '2026-12-07', to: '2026-12-13' })).toBe('Weekly · 7 Dec – 13 Dec');
  });
  it('adds the same food in g and kg together', () => {
    const out = mergeItems([makeItem('Rice', 500, 'g')], [makeItem('Rice', 1, 'kg')]);
    expect(out).toHaveLength(1);
    expect(out[0].qty).toBe(1500);
    expect(fmtQty(out[0])).toBe('1.5 kg');
    expect(fmtQty(makeItem('Milk', 2, 'bottle'))).toBe('2 bottles');
    expect(fmtQty(makeItem('Spinach', 1, 'bunch'))).toBe('1 bunch');
  });
  it('counts pantry amounts in other units (1 kg at home covers 500 g)', () => {
    const [a] = applyPantry([makeItem('Rice', 500, 'g')], [{ id: 'p', name: 'Rice', updatedAt: 0, qty: 1, unit: 'kg' }]);
    expect(a.atHome).toBe(true);
    const [b] = applyPantry([makeItem('Rice', 2, 'kg')], [{ id: 'p', name: 'Rice', updatedAt: 0, qty: 500, unit: 'g' }]);
    expect(b.atHome).toBe(false);
    expect(b.pantryQty).toBe(0.5);
  });
  it('suggests what you buy often and copies lists with nothing ticked', () => {
    const a = newList('A', 'manual', [makeItem('Eggs', 12, 'pcs', { bought: true }), makeItem('Rice', 1, 'kg')], { period: 'week', from: '2026-12-07', to: '2026-12-13' });
    const b = newList('B', 'manual', [makeItem('Eggs', 6, 'pcs')]);
    expect(frequentItems([a, b])[0]).toBe('Eggs');
    const c = copyList(a);
    expect(c.name).toBe('A (copy)');
    expect(c.items.every((x) => !x.bought)).toBe(true);
    expect(c.period).toBe('week');
    expect(c.id).not.toBe(a.id);
  });
  it('AI suggestions never carry prices or currency', () => {
    const r = sanitizeGroceryAi({ title: 'Week', meals: [], notes: ['Buy rice in bulk, about ₦2,000', 'Shop seasonal vegetables'], items: [{ name: 'Rice', qty: 2, unit: 'kg', shelf: 'Grains & carbohydrates', why: 'costs $3', onList: false }, { name: 'rice', qty: 1, unit: 'kg', shelf: 'Other', why: '', onList: false }, { name: 'Beans', qty: 1, unit: 'nope', shelf: 'nope', why: 'Lunch', onList: false }] });
    expect(r.notes).toEqual(['Shop seasonal vegetables']);
    expect(r.items).toHaveLength(2);
    expect(r.items[0].why).toBe('');
    expect(r.items[1]).toMatchObject({ unit: 'pcs', shelf: 'Other' });
  });
});
