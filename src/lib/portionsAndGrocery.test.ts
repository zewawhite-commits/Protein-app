import { beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { allFoods, loadAllFoods } from './foods';
import { searchInOrder } from './searchOrder';
import { dbServing, spooned, servingMeasure, servingUnit } from './dbServing';
import { measureText, unitOptions } from './units';
import { nutrientsFor } from './nutrition';
import { CATALOG, SECTIONS, listed, searchCatalog } from './groceryCatalog';
import { seasoningsFor, usualSeasonings } from './seasonings';
import { AISLE_ORDER, aisleOf, groceryList } from './mealPlan';
import { isAlcoholic } from './alcohol';
import type { Food } from './types';

beforeAll(async () => { vi.stubGlobal('fetch', async (u: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(`public/data/${String(u).split('/').pop()!.split('?')[0]}`, 'utf8')) })); await loadAllFoods(); });
const first = (q: string) => searchInOrder(q, { limit: 1 })[0];
const line = (q: string) => { const f = first(q), s = dbServing(f); return `${s.text} — ${Math.round(((f.per100.kcal ?? 0) * s.grams) / 100)} kcal`; };
const shop = (o: Partial<Food>) => ({ id: 'off:1', name: 'Thing', category: 'Packaged product', source: 'off', state: 'na', per100: { kcal: 42, protein: 0, carbs: 10, fat: 0 }, portions: [], ...o }) as unknown as Food;

describe('the serving in the food’s own record', () => {
  it('names the amount beside the calories', () => {
    expect([line('chicken breast'), line('egg'), line('bread'), line('olive oil'), line('milk')]).toEqual(['100 g — 165 kcal', '1 large (50 g) — 78 kcal', '1 slice (28 g) — 75 kcal', '1 tbsp (14 g) — 126 kcal', '100 ml — 63 kcal']);
    expect(line('rice')).toMatch(/^100 g — 1[23]\d kcal$/); expect(line('jollof rice')).toMatch(/^100 g — /);
  });
  it('is never a size we only estimated', () => {
    for (const f of allFoods()) { const s = dbServing(f); if (s.unit !== 'item') continue; expect([f.name, s.text, /typical|bowl|plate|serving|portion/i.test(s.text)]).toEqual([f.name, s.text, false]); }
  });
  it('for a product is the serving on its label, or 100 g, or 100 ml exactly', () => {
    expect(dbServing(shop({ portions: [{ label: '1 serving (30 g)', grams: 30 }] })).text).toBe('1 serving (30 g)');
    expect(dbServing(shop({})).text).toBe('100 g');
    const cola = shop({ name: 'Cola' }), s = dbServing(cola); expect([s.text, nutrientsFor(cola.per100, s.grams).kcal]).toEqual(['100 ml', 42]);
  });
  it('100 g of a spice, oil or powder is never logged without asking', () => {
    for (const q of ['cinnamon', 'butter', 'mayonnaise', 'black pepper', 'cocoa powder', 'peanut butter']) for (const f of searchInOrder(q, { limit: 2 })) { const s = dbServing(f); expect([f.name, s.grams < 50 || f.source === 'recipe' || spooned(f)]).toEqual([f.name, true]); }
    for (const q of ['rice', 'chicken breast', 'potato salad', 'spinach', 'salmon', 'beans']) expect([q, spooned(first(q))]).toEqual([q, false]);
  });
  it('uses ml only for what is drunk, never for food cooked or packed in a liquid', () => {
    const of = (name: string, category = '') => dbServing({ ...shop({ name, category }), source: 'usda' } as unknown as Food).text;
    for (const n of ['Rice, white, basmati, boiled in unsalted water', 'Bean, white, soaked, boiled in different water', 'Tuna, canned in water, drained', 'Squash, winter, raw', 'Yogurt, whole milk, plain', 'Cream crackers', 'Peaches, canned in juice', 'Pork, cured, ham -- water added, rump', 'Coffee, instant, not reconstituted', 'Potato, mashed, made with milk', 'Beef and rice with cream sauce', 'Orange juice, frozen concentrate, undiluted']) expect([n, of(n)]).toEqual([n, '100 g']);
    for (const n of ['Milk, whole', 'Orange juice, raw', 'Coffee, brewed', 'Cola, diet', 'Tea, hot, leaf, black', 'Water, tap', 'Soy milk, unsweetened', 'Orange squash', 'Fanta Orange', 'Smoothie, fruit']) expect([n, of(n)]).toEqual([n, '100 ml']);
    expect(unitOptions({ ...shop({ name: 'Tuna, canned in oil', category: 'Fish' }), source: 'usda' } as unknown as Food).some((u) => u.label === 'ml')).toBe(false);
  });
  it('opens in the editor as the same amount, for every food', () => {
    const off = allFoods().filter((f) => { const s = dbServing(f), u = servingUnit(f, s); return Math.abs(Number(u.amount) * u.unit.grams - s.grams) > Math.max(0.6, s.grams * 0.01); });
    expect(off.map((f) => f.name)).toEqual([]);
  });
  it('is kept with the diary entry, and the food record is untouched', () => {
    const f = first('egg'), was = JSON.stringify(f), m = servingMeasure(f)!; expect(measureText({ grams: dbServing(f).grams, measure: m })).toBe('1 large egg'); expect(servingMeasure(first('chicken breast'))).toBeUndefined();
    const rice = first('rice'); expect(nutrientsFor(rice.per100, 150).kcal! / nutrientsFor(rice.per100, 100).kcal!).toBeCloseTo(1.5, 1);
    expect(unitOptions(rice).map((u) => u.label)).toEqual(expect.arrayContaining(['g', 'kg', 'cup', 'half plate', 'quarter plate', 'half cup'])); expect(unitOptions(rice).some((u) => /slice|egg/.test(u.label))).toBe(false);
    expect(JSON.stringify(f)).toBe(was);
  });
});

describe('ingredients and seasonings to shop for', () => {
  it('covers everyday kitchens, once each, with no alcohol', () => {
    const names = CATALOG.map((i) => i.name.toLowerCase()); expect(names.length).toBeGreaterThan(750); expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
    expect(CATALOG.filter((i) => isAlcoholic(i.name) || i.name.length > 40 || /@|\//.test(i.name)).map((i) => i.name)).toEqual([]);
    expect(SECTIONS.find((s) => s.id === 'spices')!.items.length).toBeGreaterThan(70);
    for (const i of CATALOG) { expect(AISLE_ORDER).toContain(i.aisle); expect([i.name, listed(i.name)?.name]).toEqual([i.name, i.name]); }
  });
  it('finds things by any of their names', () => {
    for (const [q, name] of [['cilantro', 'Fresh coriander'], ['scallions', 'Spring onions'], ['zucchini', 'Courgettes'], ['chili powder', 'Chilli powder'], ['jalapeno', 'Jalapeños'], ['besan', 'Chickpea flour'], ['cumin', 'Cumin seeds'], ['garam', 'Garam masala'], ['shrimp', 'Shrimp stock cubes']]) expect(searchCatalog(q).map((i) => i.name)).toContain(name);
    expect(searchCatalog('salt')[0].name).toBe('Salt'); expect(searchCatalog('zzzz')).toEqual([]);
  });
  it('puts them on the right shelf', () => {
    for (const [n, a] of [['Garam masala', 'Herbs and spices'], ['Pepper, black', 'Herbs and spices'], ['Bell peppers', 'Vegetables'], ['Fresh coriander', 'Vegetables'], ['Fish sauce', 'Pantry'], ['Tofu, firm', 'Dairy'], ['Taro, cooked', 'Vegetables'], ['Sugars, brown', 'Pantry'], ['Cranberries, raw', 'Fruits'], ['Sorghum, grain', 'Grains'], ['Almonds', 'Snacks'], ['Coconut milk', 'Pantry']]) expect([n, aisleOf(n)]).toEqual([n, a]);
  });
  it('dish ingredients rarely fall under Other', () => {
    let all = 0, other = 0;
    for (const f of allFoods().filter((x) => x.source === 'recipe')) for (const g of groceryList([{ planned: true, food: f, foodId: f.id, grams: 300, date: '2026-01-01', meal: 'lunch', id: 'x' } as never], [])) { all += g.items.length; if (g.aisle === 'Other') other += g.items.length; }
    expect(other / all).toBeLessThan(0.02);
  });
  it('suggests what a dish is usually seasoned with, and only known items', () => {
    expect(usualSeasonings('Chicken tikka masala')).toEqual(expect.arrayContaining(['Salt', 'Garam masala'])); expect(usualSeasonings('Ramen')).toContain('Miso paste'); expect(usualSeasonings('Orange juice')).toEqual([]);
    const dishes = allFoods().filter((f) => f.source === 'recipe').map((f) => f.name); for (const d of dishes) for (const s of usualSeasonings(d)) expect(listed(s)?.name).toBe(s);
    const tips = seasoningsFor(['Lasagna', 'Spaghetti bolognese'], ['Salt', 'Garlic, raw']); expect(tips[0].dishes).toHaveLength(2); expect(tips.map((t) => t.name)).not.toContain('Salt'); expect(tips.map((t) => t.name)).not.toContain('Garlic');
  });
});
