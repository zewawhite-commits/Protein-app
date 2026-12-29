import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { PLATES, PROTEINS, SIDES } from '@/data/plates';
import { copyPlan } from './diary';
import { foodById, loadAllFoods } from './foods';
import { sumEntries } from './nutrition';
import { addOnce, amountText, diaryBlocks, nudge, partItem, planBlocks, plateFor, plateTotals, resize, type PlateItem } from './plates';
import { foodAllergens } from './allergens';
import type { LogEntry } from './types';
import { unitOptions } from './units';

beforeAll(async () => {
  globalThis.fetch = (async (u: string) => new Response(readFileSync(`public/data/${String(u).split('/').pop()}`))) as never;
  await loadAllFoods();
});
const waakye = plateFor('recipe:r013')!;
const build = (p = waakye): PlateItem[] => p.parts.map((x) => partItem(x, foodById(x.foodId)!, 1, true));
const entry = (id: string, plate?: string): LogEntry => ({ id, date: '2026-12-01', meal: 'lunch', foodId: id, food: { name: id, per100: { protein: 1, kcal: 1 } }, grams: 10, loggedAt: 1, ...(plate && { plate: { id: plate, name: 'P', unit: '1 tbsp' } }) }) as unknown as LogEntry;

describe('plate profiles', () => {
  it('every part, side and protein is a real food record with calories and its own measure', () => {
    const all = [...PLATES.flatMap((p) => [...p.parts, ...p.sides]), ...PROTEINS, ...SIDES];
    for (const x of all) {
      const f = foodById(x.foodId);
      expect(f, `${x.name} ${x.foodId}`).toBeTruthy();
      expect(f!.per100.kcal, x.name).toBeGreaterThan(0);
      expect(unitOptions(f!).some((o) => o.key === x.unit), `${x.name}: ${x.unit}`).toBe(true);
    }
    for (const p of PLATES) expect(foodById(p.dish), p.name).toBeTruthy();
  });
  it('never lists a food twice on one plate', () => {
    for (const p of PLATES) { const ids = [...p.parts, ...p.sides].map((x) => x.foodId); expect(new Set(ids).size).toBe(ids.length); }
  });
  it('the short everyday name never hides an allergen the full record shows', () => {
    const avoid = ['Fish', 'Shellfish', 'Eggs', 'Gluten', 'Wheat', 'Soy', 'Milk', 'Peanuts', 'Tree nuts', 'Sesame'];
    for (const x of [...PROTEINS, ...SIDES, ...PLATES.flatMap((p) => [...p.parts, ...p.sides])]) {
      const f = foodById(x.foodId)!;
      const short = foodAllergens({ ...f, name: x.name }, avoid);
      for (const a of foodAllergens(f, avoid)) expect(short, `${x.name} hides ${a}`).toContain(a);
    }
  });
  it('names match the record they point at', () => {
    const names = [...PROTEINS, ...SIDES, ...PLATES.flatMap((p) => p.parts)].map((x) => `${x.name} = ${foodById(x.foodId)!.name}`);
    expect([...new Set(names)]).toMatchInlineSnapshot(`
      [
        "Boiled egg = Egg, whole, cooked, hard-boiled",
        "Fried egg = Egg, whole, cooked, fried",
        "Grilled tilapia = Fish, tilapia, grilled",
        "Fried fish (catfish) = Fish, catfish, fried",
        "Chicken thigh, roasted = Chicken thigh, baked, broiled, or roasted, skin eaten, from raw",
        "Fried chicken drumstick = Chicken drumstick, fried, coated, skin / coating eaten, from raw",
        "Stewed beef = Beef, chuck for stew, separable lean and fat, all grades, cooked, braised",
        "Tofu = Tofu, firm, prepared with calcium sulfate and magnesium chloride (nigari)",
        "Black-eyed beans = Cowpeas, common (blackeyes, crowder, southern), mature seeds, cooked, boiled, without salt",
        "Tomato stew = Nigerian stew",
        "Shito = Shito",
        "Salad = Lettuce, salad with assorted vegetables including tomatoes and/or carrots, no dressing",
        "Fried plantain = Plantain, cooked with oil",
        "Avocado = Avocado, raw",
        "Spaghetti = Pasta, cooked, enriched, without added salt",
        "Gari = Cassava, grated, from fermented white cassava, toasted without oil (white gari)",
        "Waakye = Waakye",
        "Fish (tilapia) = Fish, tilapia, cooked, dry heat",
      ]
    `);
  });
});

describe('plate maths', () => {
  it('totals are the sum of the parts, the same as the diary', () => {
    const items = build();
    const { totals } = plateTotals(items);
    expect(totals.kcal).toBe(items.reduce((t, i) => t + Math.round((i.food.per100.kcal! * i.grams) / 100), 0));
    expect(totals).toEqual(sumEntries(items.map((i) => ({ food: i.food, foodId: i.food.id, grams: i.grams }) as unknown as LogEntry)));
  });
  it('a nutrient no part has is unknown, not zero', () => {
    const f = foodById('recipe:r013')!;
    const bare = { ...f, per100: { protein: 1, kcal: null, carbs: null, fat: null } } as unknown as typeof f;
    expect(plateTotals([{ food: bare, grams: 100 }]).known.kcal).toBeNull();
  });
  it('size changes scale the usual parts but leave changed and added ones alone, and regular restores exactly', () => {
    const items = build();
    items[3] = { ...items[3], grams: 45, touched: true };
    const egg = partItem(PROTEINS[0], foodById(PROTEINS[0].foodId)!);
    const large = resize([...items, egg], waakye.sizes!.large);
    expect(large.map((i) => i.grams)[0]).toBe(400);
    expect(large[3].grams).toBe(45);
    expect(large[4].grams).toBe(50);
    expect(resize(large, waakye.sizes!.regular).map((i) => i.grams)).toEqual([...items, egg].map((i) => i.grams));
  });
  it('adding the same food again never doubles it', () => {
    const items = build();
    expect(addOnce(items, [items[0]])).toHaveLength(items.length);
  });
  it('steps in the food’s own measure and never reaches zero', () => {
    const egg = partItem(PROTEINS[0], foodById(PROTEINS[0].foodId)!);
    expect(amountText(egg)).toBe('1 egg');
    const two = { ...egg, grams: nudge(egg, 1) };
    expect([two.grams, amountText(two)]).toEqual([100, '2 eggs']);
    expect(nudge(egg, -1)).toBe(50);
    const shito = build()[3];
    expect(amountText(shito)).toBe('1 tbsp');
    expect(nudge(shito, 1)).toBe(22.5);
  });
});

describe('plates in the diary', () => {
  it('gathers the parts of a plate, leaving other foods and lone parts as they are', () => {
    const b = diaryBlocks([entry('a', 'p'), entry('x'), entry('b', 'p'), entry('c', 'solo')]);
    expect(b.map((x) => (x.kind === 'plate' ? x.entries.map((e) => e.id).join('+') : x.entry.id))).toEqual(['a+b', 'x', 'c']);
  });
  it('a planned plate is one block until a part is answered on its own', () => {
    const p = (id: string, x: Partial<LogEntry> = {}) => ({ ...entry(id, 'p'), planned: true, ...x });
    expect(planBlocks([p('a'), p('b')])).toHaveLength(1);
    expect(planBlocks([p('a'), p('b', { planned: undefined })]).map((b) => b.kind)).toEqual(['food', 'food']);
  });
  it('a copy is its own plate, with its parts still together', () => {
    const c = copyPlan([entry('a', 'p'), entry('b', 'p'), entry('x')], '2026-12-02', '2026-12-04');
    expect(c[0].plate!.id).not.toBe('p');
    expect(c[0].plate!.id).toBe(c[1].plate!.id);
    expect(c[0].plate!.unit).toBe('1 tbsp');
    expect(c[2].plate).toBeUndefined();
  });
});
