import { beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve as path } from 'node:path';
import { allFoods, loadAllFoods, loadFoodDb, searchFoods } from './foods';
import { SIMPLE_GROUPS } from './foodKind';
import { resolve, searchInOrder, searchSections } from './searchOrder';
import { startMeasure } from './units';
import { usualServing } from './usualServing';
import { understand } from './voiceMeal';

beforeAll(async () => {
  vi.stubGlobal('fetch', async (u: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(path(__dirname, '../../public/data', String(u).split('/data/').pop()!.split('?')[0]), 'utf8')) }));
  await loadFoodDb(); await loadAllFoods();
});
const ctx = () => ({ custom: [], entries: [], cache: new Map() }) as never;
const said = (t: string) => understand(`I had ${t}`, ctx())[0];

describe('one normal serving', () => {
  it.each([
    ['Olive oil', 12, 16], ['Butter', 12, 16], ['Sugar', 3, 6], ['Peanut butter', 28, 36], ['Almonds=Nuts, almonds', 25, 35], ['Whole milk', 230, 260],
    ['Beef steak=Beef, steak, NFS', 120, 220], ['Egg white=Egg, white, cooked, no added fat', 28, 38], ['Kidney beans=Beans, kidney, red, mature seeds, cooked, boiled, without salt', 130, 185],
    ['Grapes', 120, 165], ['Watermelon', 140, 165], ['Porridge=Porridge, made with water', 230, 260], ['Bagel=Bagels, plain', 95, 115], ['Dark chocolate=Dark chocolate candy', 25, 50],
    ['Hummus=Hummus, plain', 25, 40], ['Cream cheese=Cheese, cream', 25, 35], ['Pasta', 120, 210],
  ])('%s', (entry, lo, hi) => {
    const f = resolve(entry)!.food;
    for (const g of [usualServing(f).grams, startMeasure(f).grams]) { expect(g).toBeGreaterThanOrEqual(lo); expect(g).toBeLessThanOrEqual(hi); }
  });
  it('never starts an everyday food above 500 calories', () => {
    const high = SIMPLE_GROUPS.flatMap((g) => g.foods).map((e) => resolve(e)!.food).filter((f) => (f.per100.kcal ?? 0) * usualServing(f).grams / 100 > 500).map((f) => f.name);
    expect(high).toEqual([]);
  });
  it('never starts a powder, a creamer or a dry soup as a full glass', () => {
    const wrong = allFoods().filter((f) => f.source !== 'recipe' && /powder|creamer|\binstant\b.*\bdry|bouillon/i.test(f.name) && (f.per100.kcal ?? 0) > 300 && usualServing(f).grams > 120).map((f) => f.name);
    expect(wrong).toEqual([]);
  });
  it('hides notes that are not amounts', () => {
    expect(allFoods().flatMap((f) => f.portions).filter((p) => /guideline|\byields\b|(cubic|surface|linear) inch/i.test(p.label))).toEqual([]);
  });
});

describe('everyday foods come first', () => {
  it('in search', () => {
    const off = SIMPLE_GROUPS.flatMap((g) => g.foods).filter((e) => Math.abs((searchFoods(e.split('=')[0])[0]?.per100.kcal ?? -999) - (resolve(e)!.food.per100.kcal ?? 0)) > 25);
    expect(off).toEqual([]);
  }, 30_000);
  it('on both search screens', () => {
    const off = SIMPLE_GROUPS.flatMap((g) => g.foods).filter((e) => {
      const name = e.split('=')[0], want = resolve(e)!.food, tops = [searchInOrder(name)[0], searchSections(name)?.[0].rows[0].food].filter(Boolean) as { per100: { kcal: number | null } }[];
      return tops.some((f) => Math.abs((f.per100.kcal ?? -999) - (want.per100.kcal ?? 0)) > 40);
    });
    expect(off).toEqual([]);
  }, 30_000);
  it.each([
    ['a glass of milk', /^Milk/, 230, 260], ['2 rashers of bacon', /bacon/, 14, 24], ['large fries', /french fries/, 140, 160], ['10 chicken nuggets', /nuggets/, 150, 170],
    ['a can of coke', /cola/, 325, 375], ['a baked potato', /Potato, baked/, 200, 300], ['a cucumber', /Cucumber/, 150, 250], ['2 slices of pizza', /^Pizza, cheese/, 160, 240],
    ['a packet of crisps', /chips/i, 25, 30], ['a cup of hot chocolate', /Hot chocolate/, 230, 260], ['a pat of butter', /Butter/, 5, 5],
  ])('by voice: %s', (t, name, lo, hi) => { const l = said(t); expect(l.food!.name).toMatch(name); expect(l.grams).toBeGreaterThanOrEqual(lo); expect(l.grams).toBeLessThanOrEqual(hi); });
  it.each(['a glass of red wine', 'a pint of beer', 'a shot of whiskey'])('never swaps %s for vinegar or root beer', (t) => { expect(said(t).food).toBeFalsy(); });
});
