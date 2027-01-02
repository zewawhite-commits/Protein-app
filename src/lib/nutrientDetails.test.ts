import { noteItems } from './recordTags';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { ALL_KEYS, AMINO_KEYS, DETAIL_KEYS, NOT_MEASURED, NUTRIENTS } from './nutrients';
import { setDetails, setRecipeLookup, valueOf } from './nutrientDetails';
import { knownTotals, sumEntries } from './nutrition';
import { labelDetails } from './labelNutrients';
import { recipePer100 } from './recipeMath';
import { reference } from './references';
import type { LogEntry, Per100 } from './types';

const read = (f: string) => JSON.parse(readFileSync(`public/data/${f}.json`, 'utf8'));
const file = read('nutrient-details') as { keys: string[]; rows: Record<string, string> };
const foods = read('foods'), more = read('foods-more');
type Row = [string, string, number, string, number, number, number, number, number, unknown, string, (number | null)[] | null, string?];
const all = [...foods.foods, ...more.foods] as Row[];
const PRE: Record<string, string> = { s: 'usda', f: 'usda', d: 'usda', n: 'ngfct', u: 'cofid', a: 'afcd', r: 'recipe' };
const per = (r: Row): Per100 => ({ protein: r[4], kcal: r[5], fat: r[6], carbs: r[7], fiber: r[8] });
const food = (id: string) => { const r = all.find((x) => `${PRE[x[10]]}:${x[0]}` === id)!; return { id, per100: per(r), sourceNote: r[12] }; };
const entry = (id: string, grams: number, extra: Partial<LogEntry> = {}): LogEntry => { const f = food(id); return { id, date: '2026-12-31', loggedAt: 0, meal: 'lunch', foodId: id, food: { name: id, state: 'cooked', per100: f.per100, source: 'usda-sr', sourceNote: f.sourceNote }, grams, ...extra } as LogEntry; };
const SALMON = 'usda:175168', APPLE = 'usda:171688';

beforeAll(() => setDetails(file));

describe('the detailed nutrient table', () => {
  it('lists the same nutrients, in the same order, as the app', () => expect(file.keys).toEqual([...DETAIL_KEYS]));
  it('every nutrient has a name, a unit and a group, once', () => {
    expect(new Set(ALL_KEYS).size).toBe(ALL_KEYS.length);
    for (const k of ALL_KEYS) { expect(NUTRIENTS[k].label, k).toBeTruthy(); expect(['g', 'mg', 'µg']).toContain(NUTRIENTS[k].unit); }
    expect(new Set(ALL_KEYS.map((k) => NUTRIENTS[k].label)).size).toBe(ALL_KEYS.length);
  });
  it('holds sensible numbers only', () => {
    for (const [id, line] of Object.entries(file.rows)) {
      const v = line.split(',');
      expect(v.length, id).toBeLessThanOrEqual(DETAIL_KEYS.length);
      v.forEach((x, i) => { if (x === '') return; const n = Number(x), unit = NUTRIENTS[DETAIL_KEYS[i]].unit; if (!(n >= 0) || n > (unit === 'g' ? 100.5 : unit === 'mg' ? 1e5 : 1e6)) throw new Error(`${id} ${DETAIL_KEYS[i]} ${x}`); });
    }
  });
  it('amino acids never add up to much more than the protein', () => {
    const bad = all.filter((r) => r[10] !== 'r').filter((r) => { const f = { id: `${PRE[r[10]]}:${r[0]}`, per100: per(r) }; return AMINO_KEYS.reduce((a, k) => a + (valueOf(f, k) ?? 0), 0) / 1000 > r[4] * 1.25 + 1; });
    expect(bad.map((r) => r[1])).toEqual([]);
  });
  it('really covers what the app says it does', () => {
    const measured = all.filter((r) => r[10] !== 'r').map((r) => ({ id: `${PRE[r[10]]}:${r[0]}`, per100: per(r) }));
    const n = (k: (typeof DETAIL_KEYS)[number]) => measured.filter((f) => valueOf(f, k) != null).length;
    for (const [k, least] of [['choline', 9000], ['leucine', 5000], ['epa', 12000], ['dha', 12000], ['ala', 13500], ['glucose', 5000], ['lycopene', 10000], ['lutein', 10000], ['betaCarotene', 12000], ['caffeine', 11000], ['chloride', 3000], ['fluoride', 900], ['flavonoids', 7000], ['isoflavones', 7000], ['anthocyanins', 7000]] as const) expect(n(k), k).toBeGreaterThan(least);
  });
});

describe('flavonoids and iodine from the official tables', () => {
  const iodine = (name: string) => all.find((x) => x[1] === name)![11]?.[29] ?? null; // extraFields: iodine
  const plain = (name: string) => { const r = all.find((x) => x[1] === name)!; return { id: `${PRE[r[10]]}:${r[0]}`, per100: per(r) }; };
  it('match the published figures', () => {
    expect(valueOf(plain('Blueberries, raw'), 'anthocyanins')).toBe(163); expect(valueOf(plain('Blueberries, raw'), 'flavonoids')).toBe(181); expect(iodine('Fish, haddock, raw')).toBe(227);
  });
  it('the parts are never more than the whole, and plain salt isn’t called iodised', () => {
    for (const r of all.filter((x) => x[10] !== 'r')) { const f = { id: `${PRE[r[10]]}:${r[0]}`, per100: per(r) }, t = valueOf(f, 'flavonoids'); if (t != null) expect((valueOf(f, 'isoflavones') ?? 0) + (valueOf(f, 'anthocyanins') ?? 0), r[1]).toBeLessThanOrEqual(t * 1.01 + 0.1); }
    expect(iodine('Salt, table')).toBeNull();
  });
});

describe('totals', () => {
  it('match the official figure for a real food', () => {
    const t = sumEntries([entry(SALMON, 200)]);
    expect(t.leucine).toBeCloseTo(3600, 0); expect(t.dha).toBeCloseTo(2.92, 2); expect(t.epa).toBeCloseTo(1.38, 2); expect(t.choline).toBeCloseTo(181, 0);
    expect(t.incomplete.leucine).toBe(false);
  });
  it('a food without a figure makes the total a minimum, never a zero', () => {
    const t = sumEntries([entry(SALMON, 100), entry(APPLE, 100)]);
    expect(t.betaine).toBeCloseTo(0.1); expect(t.incomplete.betaine).toBe(true); expect(t.known.betaine).toBe(1); expect(t.foods).toBe(2);
    const only = [entry(SALMON, 100)];
    expect(knownTotals(sumEntries(only), only).betaine).toBeNull();
    expect(knownTotals(sumEntries(only), only).solubleFiber).toBeNull();
  });
  it('planned meals aren’t counted', () => expect(sumEntries([entry(SALMON, 100, { planned: true })]).leucine).toBe(0));
  it('a food’s own value wins over the table', () => { const f = food(SALMON); expect(valueOf({ ...f, per100: { ...f.per100, choline: 5 } }, 'choline')).toBe(5); expect(valueOf({ ...f, per100: { ...f.per100, choline: null } }, 'choline')).toBeNull(); });
});

describe('dishes and recipes', () => {
  it('a dish equals the sum of its ingredients', () => {
    let checked = 0;
    for (const r of all.filter((x) => x[10] === 'r').slice(0, 4000)) {
      const m = /per ([\d.]+) g[^:]*: ([\s\S]*)/.exec(r[12] ?? ''); if (!m) continue;
      const parts = noteItems(m[2]).map((x) => ({ g: x.grams, v: valueOf({ id: x.id, per100: { protein: 0 } as Per100, sourceNote: x.id.startsWith('recipe:') ? food(x.id).sourceNote : undefined }, 'choline') }));
      const got = valueOf({ id: `recipe:${r[0]}`, per100: per(r), sourceNote: r[12] }, 'choline');
      if (!parts.length || parts.some((p) => p.v == null)) continue;
      expect(got, r[1]).toBeCloseTo(parts.reduce((a, p) => a + p.g * p.v!, 0) / +m[1], 5); checked++;
    }
    expect(checked).toBeGreaterThan(500);
  });
  it('a person’s own recipe is worked out from its ingredients', () => {
    const ingredients = [SALMON, APPLE].map((id) => ({ foodId: id, name: id, grams: 100, per100: food(id).per100 }));
    expect(recipePer100(ingredients, 200).leucine).toBeCloseTo(906.5, 0);
    setRecipeLookup((id) => (id === 'custom:x' ? { ingredients, cookedGrams: 200, servings: 1 } : undefined));
    expect(valueOf({ id: 'custom:x', per100: { protein: 11, kcal: 1, fat: 1, carbs: 1, fiber: 1 } }, 'leucine')).toBeCloseTo(906.5, 0);
    expect(valueOf({ id: 'custom:x', per100: { protein: 11, kcal: 1, fat: 1, carbs: 1, fiber: 1 } }, 'betaine')).toBeNull(); // half of it has no figure
  });
});

describe('pack labels', () => {
  it('reads what the pack lists, in the app’s units, and nothing else', () => expect(labelDetails({ choline_100g: 0.055, 'soluble-fiber_100g': 2.1, caffeine_100g: '0.032', epa: 3, chloride_100g: '' })).toEqual({ choline: 55, solubleFiber: 2.1, caffeine: 32 }));
});

describe('daily amounts', () => {
  const man = { age: 30, sex: 'male', bodyWeightKg: 80 } as const, woman = { age: 30, sex: 'female', bodyWeightKg: 60 } as const;
  it('follow age, sex and pregnancy', () => {
    expect(reference('choline', man)).toMatchObject({ amount: 550, kind: 'AI', upper: 3500 });
    expect(reference('choline', woman).amount).toBe(425);
    expect(reference('choline', { ...woman, pregnant: true }).amount).toBe(450);
    expect(reference('iodine', { ...woman, pregnant: true })).toMatchObject({ amount: 220, kind: 'RDA' });
    expect(reference('potassium', man).amount).toBe(3400);
    expect(reference('magnesium', { ...man, age: 40 }).amount).toBe(420);
    expect(reference('calcium', { ...woman, age: 60 }).amount).toBe(1200);
    expect(reference('vitD', { ...man, age: 75 }).amount).toBe(20);
    expect(reference('phosphorus', { ...man, age: 16 }).amount).toBe(1250);
  });
  it('use the general figure when age or sex isn’t known', () => { expect(reference('choline', {})).toMatchObject({ amount: 550, kind: 'DV' }); expect(reference('vitC', { age: 30, sex: 'unspecified' })).toMatchObject({ amount: 90, kind: 'DV' }); });
  it('amino acids go by body weight, for adults only', () => { expect(reference('leucine', man).amount).toBe(3360); expect(reference('leucine', { ...man, age: 16 }).amount).toBeNull(); expect(reference('leucine', { ...man, bodyWeightKg: undefined }).amount).toBeNull(); });
  it('never make up a target', () => { for (const k of ['epa', 'dha', 'lutein', 'lycopene', 'glucose', 'betaine', 'phytate', 'oxalate', 'solubleFiber', 'arginine', 'vitK2'] as const) expect(reference(k, man).amount, k).toBeNull(); expect(NOT_MEASURED).toContain('Creatine'); });
  it('upper limits sit on the right form', () => { expect(reference('vitA', man).upper).toBeUndefined(); expect(reference('retinol', man).upper).toBe(3000); expect(reference('magnesium', man).upperFrom).toBe('supplements'); });
});
