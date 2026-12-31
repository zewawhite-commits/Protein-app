import { beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { allFoods, foodById, loadAllFoods } from './foods';
import { measureText, setOwnMeasures, unitOptions, type UnitChoice } from './units';
import { switchAmount } from '@/components/AmountUnit';
import { nutrientsFor } from './nutrition';
import type { Food } from './types';

beforeAll(async () => { vi.stubGlobal('fetch', async (u: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(`public/data/${String(u).split('/').pop()!.split('?')[0]}`, 'utf8')) })); await loadAllFoods(); }, 30000);
const food = (name: string): Food => { const f = allFoods().find((x) => x.name === name); if (!f) throw new Error(name); return f; };
const has = (f: Food, l: RegExp) => unitOptions(f).find((u) => l.test(u.label));
const u = (f: Food, key: string): UnitChoice => { const x = unitOptions(f).find((o) => o.key === key || o.label === key); if (!x) throw new Error(`${f.name}: ${key}`); return x; };

describe('units that suit the food', () => {
  it.each([
    ['Rice, white, cooked, no added fat', ['g', 'bowl', 'half bowl', 'cup', 'half cup', 'plate', 'half plate', 'quarter plate', 'serving', 'tbsp']],
    ['Bread, white', ['g', 'slice', 'loaf']],
    ['Egg, whole, cooked, hard-boiled', ['g', 'large|egg|piece']],
    ['Milk, whole', ['ml', 'L', 'cup', 'glass', 'fl oz']],
    ['Chicken, broilers or fryers, meat only, cooked, roasted', ['g', 'kg', 'serving|portion']],
    ['Soup, tomato', ['g', 'ml', 'bowl', 'cup', 'ladle']],
    ['Banana, raw', ['g', 'banana|medium|piece', 'half']],
    ['Oil, olive', ['g', 'ml', 'tsp', 'tbsp']],
  ])('%s', (name, want) => {
    const f = allFoods().find((x) => x.name === name) ?? allFoods().find((x) => x.name.startsWith(name))!;
    expect(f, name).toBeTruthy();
    for (const w of want) expect(has(f, new RegExp(/^(g|kg|ml|L|fl oz|tsp|tbsp)$/.test(w) ? `^${w}$` : w)), `${name}: ${w} in ${unitOptions(f).map((x) => x.label)}`).toBeTruthy();
  });
  it('a plate is not offered for oil, nor millilitres for bread', () => {
    expect(has(food('Oil, avocado'), /plate|bowl/)).toBeUndefined(); expect(has(food('Bread, white'), /^(ml|L|fl oz)$/)).toBeUndefined();
  });
  it('every food has grams, kilograms, ounces and pounds, no unit twice, and no impossible size', () => {
    const bad: string[] = [];
    for (const f of allFoods()) {
      const l = unitOptions(f).filter((x) => !x.alias), keys = l.map((x) => x.key), labels = l.map((x) => x.label);
      if (!['g', 'kg', 'mg', 'oz', 'lb'].every((k) => keys.includes(k)) || new Set(keys).size !== keys.length || new Set(labels).size !== labels.length || l.some((x) => !(x.grams > 0) || !Number.isFinite(x.grams))) bad.push(`${f.name}: ${labels}`);
    }
    expect(bad.slice(0, 10)).toEqual([]);
  });
});

describe('weights and volumes', () => {
  it('uses exact weights, and each liquid’s own density', () => {
    const rice = food('Rice, white, cooked, no added fat');
    expect(u(rice, 'kg').grams).toBe(1000); expect(u(rice, 'mg').grams).toBe(0.001); expect(u(rice, 'oz').grams).toBeCloseTo(28.35, 2); expect(u(rice, 'lb').grams).toBeCloseTo(453.59, 2);
    const oil = allFoods().find((f) => /^Oil, olive/.test(f.name))!; expect(u(oil, 'ml').grams).toBeCloseTo(0.92, 2); expect(u(oil, 'fl oz').grams).toBeCloseTo(27.2, 1);
    expect(u(food('Milk, whole'), 'ml').grams).toBeCloseTo(1.03, 2);
  });
  it('fractions of a plate, bowl and cup follow that food’s own size', () => {
    const f = food('Rice, white, cooked, no added fat'), plate = unitOptions(f).find((x) => /plate$/.test(x.label) && !x.part)!;
    expect(u(f, 'half plate').grams).toBeCloseTo(plate.grams / 2, 1); expect(u(f, 'quarter plate').grams).toBeCloseTo(plate.grams / 4, 1);
  });
  it('switching unit keeps what was eaten, and never multiplies it', () => {
    const f = food('Rice, white, cooked, no added fat'), g = u(f, 'g'), oz = u(f, 'oz'), cup = u(f, 'cup'), bowl = unitOptions(f).find((x) => /bowl$/.test(x.label) && !x.part)!;
    expect(Number(switchAmount('150', g, oz, true)) * oz.grams).toBeCloseTo(150, 0);
    expect(Number(switchAmount('8', oz, cup, true)) * cup.grams).toBeCloseTo(8 * oz.grams, -1);
    expect(switchAmount('2', cup, bowl, true)).toBe('2'); // counts stay counts
    expect(switchAmount('1½', cup, g, true)).toBe(String(Math.round(1.5 * cup.grams * 10) / 10));
    expect(switchAmount('', g, cup, true)).toBe('1');
  });
  it('nutrition follows the amount for halves, one and a half and two and a half', () => {
    const f = food('Rice, white, cooked, no added fat'), plate = unitOptions(f).find((x) => /plate$/.test(x.label) && !x.part)!, one = nutrientsFor(f.per100, plate.grams).kcal!;
    for (const q of [0.5, 1.5, 2.5]) expect(nutrientsFor(f.per100, q * plate.grams).kcal!).toBeCloseTo(one * q, 0);
  });
});

describe('the person’s own sizes', () => {
  it('replace the estimate for that food only, with its halves', () => {
    const f = food('Rice, white, cooked, no added fat'), key = unitOptions(f).find((x) => /bowl$/.test(x.label) && !x.part)!.key;
    setOwnMeasures({ [f.id]: { [key]: 320 } });
    expect(u(f, key)).toMatchObject({ grams: 320, mine: true, estimated: false }); expect(u(f, 'half bowl').grams).toBe(160);
    const other = allFoods().find((x) => /^Rice, brown, cooked/.test(x.name))!; expect(unitOptions(other).some((x) => x.grams === 320)).toBe(false);
    setOwnMeasures(undefined); expect(u(f, key).grams).not.toBe(320);
  });
});

describe('the amount in the Diary', () => {
  const m = (qty: number, unit: string, each: number) => ({ grams: qty * each, measure: { qty, unit, key: unit, each } });
  it('reads the way it was entered', () => {
    expect(measureText(m(1.5, 'medium bowl', 250))).toBe('1½ medium bowls'); expect(measureText(m(1, 'half plate', 150))).toBe('half plate'); expect(measureText(m(2, 'tbsp', 15))).toBe('2 tbsp');
    expect(measureText(m(2.5, 'serving', 100))).toBe('2½ servings'); expect(measureText(m(150, 'g', 1))).toBeNull();
  });
  it('says nothing once the weight was changed another way', () => { expect(measureText({ ...m(1, 'cup', 158), grams: 90 })).toBeNull(); });
});
it('foodById still finds the foods measured here', () => { expect(foodById(food('Banana, raw').id)?.name).toBe('Banana, raw'); });
