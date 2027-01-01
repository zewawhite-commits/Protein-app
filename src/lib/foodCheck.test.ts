import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { doubtful, impossible, mended, saneServings } from './foodCheck';
import { startMeasure } from './units';
import type { Food } from './types';
const f = (kcal: number | null, protein: number, carbs: number | null, fat: number | null, fiber: number | null = null) => ({ per100: { kcal, protein, carbs, fat, fiber } });
describe('food numbers', () => {
  it('leaves out only what no food can have', () => {
    expect(impossible(f(2400, 10, 60, 20))).toBe(true); // kJ typed as kcal
    expect(impossible(f(400, 90, 60, 20))).toBe(true);
    expect(impossible(f(884, 0, 0, 100))).toBe(false); // oil
    expect(impossible(f(null, 20, null, null))).toBe(false);
  });
  it('flags calories that do not fit', () => {
    expect(doubtful(f(800, 5, 20, 5))).toBe(true);
    expect(doubtful(f(20, 20, 60, 10))).toBe(true);
    expect(doubtful(f(240, 0, 100, 0))).toBe(false); // sweetener
    expect(doubtful(f(130, 2.7, 28, 0.3))).toBe(false);
  });
  it('works out calories recorded as 0, but not for sweeteners', () => {
    const note = (x: object) => (x as { checkNote?: string }).checkNote;
    expect(mended(f(0, 3.5, 5, 0.1)).per100.kcal).toBe(35); // skimmed milk
    expect(mended(f(0, 25, 1, 33)).per100.kcal).toBe(401);
    const sweet = mended(f(0, 0, 99, 0));
    expect(sweet.per100.kcal).toBe(0);
    expect(note(sweet)).toMatch(/sweeteners/);
    expect(note(mended(f(0, 0, 0, 0)))).toBeUndefined(); // water
  });
  it('drops servings nobody could mean', () => {
    expect(saneServings({ portions: [{ label: 'a', grams: 0.1 }, { label: 'b', grams: 30 }, { label: 'c', grams: 9000 }] }).map((p) => p.label)).toEqual(['b']);
  });
  it('finds nothing impossible in the app’s own foods', () => {
    const rows = (p: string) => JSON.parse(readFileSync(p, 'utf8')).foods as unknown[][];
    const bad = rows('public/data/foods.json').filter((r) => impossible(f(r[5] as number, r[4] as number, r[7] as number, r[6] as number)));
    expect(bad.map((r) => r[1])).toEqual([]);
  });
});

describe('packaged products', () => {
  const p = (portions: { label: string; grams: number }[]) => ({ id: 'off:1', name: 'Golden Penny Noodles', category: 'Packaged product', state: 'na', source: 'off', per100: { kcal: 450, protein: 10, carbs: 62, fat: 18, fiber: 2 }, portions }) as unknown as Food;
  it('start at the serving on the label, or 100 g when there is none', () => {
    expect(startMeasure(p([{ label: '1 serving', grams: 70 }])).grams).toBe(70);
    expect(startMeasure(p([]))).toEqual({ unit: 'g', qty: '100', grams: 100 });
  });
});
it('asks to check a label whose calories are for the cooked food', () => {
  expect(doubtful(f(564.52, 16.13, 80.65, 1.61))).toBe(true);
  expect(doubtful(f(357, 12.84, 67.14, 4.28))).toBe(false);
  expect(doubtful(f(486, 16.5, 7.7, 30.7, 34.4))).toBe(false); // chia: fibre listed apart
});
it('reads added sugar a little above all the sugar as all of it', () => {
  const f = (addedSugar: number) => mended({ per100: { kcal: 42, protein: 0, carbs: 10.6, fat: 0, sugar: 10.6, addedSugar } as Food['per100'] }).per100.addedSugar;
  expect(f(10.9)).toBe(10.6); expect(f(9)).toBe(9); expect(f(80)).toBeNull();
});
