import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { ALLERGEN_NAMES, foodAllergens } from './allergens';
import { parseSaid } from './describe';
import { allFoods, foodById, loadAllFoods, searchFoods } from './foods';
import { dishForWithout, withoutNote } from './without';
import { alternativesTo, amountText, cookingWays, ingredientParts, nudge, partFood, partItem, plateFor, plateTotals, scaleItems, splitItem, withoutParts, type PlateItem } from './plates';
import { searchInOrder } from './searchOrder';
import type { CustomFood, Food } from './types';
import { unitOptions } from './units';

beforeAll(async () => {
  globalThis.fetch = (async (u: string) => new Response(readFileSync(`public/data/${String(u).split('/').pop()}`))) as never;
  await loadAllFoods();
});
const dish = (name: string): Food => allFoods().find((f) => f.source === 'recipe' && f.name.toLowerCase().startsWith(name.toLowerCase()))!;
const one = (f: Food, grams = f.portions[0].grams): PlateItem => ({ food: f, name: f.name, grams, unit: 'g' });
const kcal = (x: Pick<PlateItem, 'food' | 'grams'>[]) => plateTotals(x).totals.kcal;

describe('any dish opens down to its ingredients', () => {
  it('every one of the app’s dishes, with the same calories, protein, carbs and fat as before', () => {
    const wrong: string[] = [];
    let n = 0;
    for (const f of allFoods()) {
      if (f.source !== 'recipe') continue;
      n++;
      const g = f.portions[0]?.grams ?? 300, parts = ingredientParts(f, g);
      if (!parts?.length) { wrong.push(`${f.name}: no ingredients`); continue; }
      const t = plateTotals(parts).totals;
      for (const k of ['kcal', 'protein', 'carbs', 'fat'] as const) { const want = ((f.per100[k] ?? 0) * g) / 100; if (f.per100[k] != null && Math.abs(t[k] - want) > Math.max(k === 'kcal' ? 4 : 1, want * 0.03)) wrong.push(`${f.name}: ${k} ${t[k]} not ${want}`); }
      if (parts.some((p) => !unitOptions(p.food).some((o) => o.key === p.unit))) wrong.push(`${f.name}: a measure that food doesn't have`);
    }
    expect(n).toBeGreaterThan(12_000);
    expect(wrong).toEqual([]);
  }, 60_000);
  it('ingredient names never hide an allergen of the food behind them', () => {
    const avoid = ALLERGEN_NAMES.filter((a) => !['Gluten', 'Beef', 'Tree nuts'].includes(a));
    const seen = new Set<string>(), hidden: string[] = [];
    for (const f of allFoods()) if (f.source === 'recipe') for (const p of ingredientParts(f, 100) ?? []) {
      if (seen.has(p.food.id)) continue;
      seen.add(p.food.id);
      const said = foodAllergens({ ...p.food, name: p.name }, avoid);
      hidden.push(...foodAllergens(p.food, avoid).filter((a) => !said.includes(a)).map((a) => `${p.name} hides ${a} (${p.food.name})`));
    }
    // "Sesame butter" is not butter, bambara groundnuts are beans, and fermented locust beans are only shown with natto's figures.
    expect(hidden.filter((x) => !/^Tahini .*Dairy|^Bambara|^Fermented locust beans hides Soy/.test(x))).toEqual([]);
  }, 60_000);
  it('the examples from around the world are all there and can all be changed inside', () => {
    for (const q of ['Salmon sushi roll', 'Shoyu ramen', 'Chicken biryani', 'Chicken risotto', 'Lasagne', 'Greek salad', 'Jollof rice', 'Egusi soup', 'Cheeseburger', 'Mapo tofu', 'Chicken empanadas', 'Arepa with cheese', 'Beef tacos', 'Falafel', 'Couscous', 'Chicken shawarma', 'Beef bibimbap', 'Burrito bowl', 'Japanese bento', 'Paneer thali', 'Seafood pasta', 'Lebanese mixed grill', 'Turkish mixed grill']) {
      const f = dish(q);
      expect(f, q).toBeTruthy();
      expect(splitItem([one(f)], f.id)!.length, q).toBeGreaterThan(1);
    }
  });
  it('a person’s own recipe opens too, and a packet doesn’t pretend to', () => {
    const rice = foodById('usda:168878')!, oil = foodById('usda:171413')!;
    const own = { ...rice, id: 'custom:1', source: 'custom', name: 'My rice', per100: { ...rice.per100, kcal: 170 }, recipe: { ingredients: [{ foodId: rice.id, name: 'Rice', grams: 200, per100: rice.per100 }, { foodId: oil.id, name: 'Olive oil', grams: 10, per100: oil.per100 }], cookedGrams: 205, servings: 2 } } as unknown as CustomFood;
    expect(ingredientParts(own, 102.5)!.map((p) => [p.name, p.grams])).toEqual([['Rice', 100], ['Olive oil', 5]]);
    expect(ingredientParts(rice, 100)).toBeNull();
  });
  it('a dish with other numbers than its recipe (corrected by the person) stays as it was logged', () => {
    const f = dish('Lasagne');
    expect(ingredientParts({ ...f, per100: { ...f.per100, kcal: 400 } }, 100)).toBeNull();
  });
});

describe('Turkish mixed grill, as asked for', () => {
  const plate = () => plateFor('recipe:r14304')!.parts.map((p) => partItem(p, partFood(p.foodId)!, 1, true));
  it('is found by name and shows each food on it', () => {
    expect(searchInOrder('turkish mixed grill', { limit: 5 })[0].id).toBe('recipe:r14304');
    expect(plate().map((i) => i.name)).toEqual(['Chicken shish', 'Adana kebab (minced lamb)', 'Lamb chops', 'Grilled beef', 'Bulgur', 'Red peppers', 'Grilled tomato', 'Hummus', 'Pita bread (wheat)', 'Garlic sauce']);
    const f = foodById('recipe:r14304')!;
    expect(Math.abs(kcal(plate()) - (f.per100.kcal! * 660) / 100)).toBeLessThan(5);
  });
  it('take out the lamb chops, more chicken, bulgur from 150 to 200 g, extra hummus: the total follows', () => {
    const before = plate();
    const part = (n: string) => before.find((i) => i.name === n)!;
    const after = before.filter((i) => i.name !== 'Lamb chops').map((i) => (i.name === 'Chicken shish' ? { ...i, grams: 120 } : i.name === 'Bulgur' ? { ...i, grams: 200 } : i.name === 'Hummus' ? { ...i, grams: 70 } : i));
    const per = (n: string) => part(n).food.per100.kcal! / 100;
    // The diary rounds each food to a whole calorie.
    expect(Math.abs(kcal(after) - (kcal(before) - per('Lamb chops') * 70 + per('Chicken shish') * 40 + per('Bulgur') * 50 + per('Hummus') * 30))).toBeLessThan(3);
  });
});

describe('changing what is inside', () => {
  it('opens a dish that is part of a plate, joining foods already on it', () => {
    const lasagne = one(dish('Lasagne')), cheese = { food: foodById('usda:171247')!, name: 'Parmesan cheese', grams: 10, unit: 'g' };
    const next = splitItem([cheese, lasagne], lasagne.food.id)!;
    expect(new Set(next.map((i) => i.food.id)).size).toBe(next.length);
    expect(Math.abs(kcal(next) - kcal([cheese, lasagne]))).toBeLessThan(5);
  });
  it('opens the sauce of a plate dish, even after the app was closed', () => {
    const p = allFoods().map((f) => (f.source === 'recipe' ? plateFor(f.id) : undefined)).find((x) => x?.parts.some((y) => y.foodId.endsWith('#rest')))!;
    const rest = p.parts.find((y) => y.foodId.endsWith('#rest'))!;
    expect(ingredientParts(partFood(rest.foodId)!, rest.grams)!.length).toBeGreaterThan(0);
  });
  it('half of it is half of everything', () => {
    const all = splitItem([one(dish('Chicken risotto'))], dish('Chicken risotto').id)!;
    expect(kcal(scaleItems(all, 0.5)) / kcal(all)).toBeCloseTo(0.5, 2);
  });
  it('small amounts go up and down by a gram, never the wrong way', () => {
    const salt = { food: foodById('usda:173468')!, name: 'Salt', grams: 2, unit: 'g' };
    expect([nudge(salt, 1), nudge(salt, -1), nudge({ ...salt, grams: 0.5 }, 1), nudge({ ...salt, grams: 0.1 }, -1)]).toEqual([3, 1, 0.6, 0.1]);
    expect(amountText({ ...salt, grams: 1.7 })).toBe('1.7 g');
  });
  it('offers the same food cooked other ways, each a real record', () => {
    expect(cookingWays(foodById('usda:173423')!).map((w) => w.way)).toEqual(expect.arrayContaining(['Boiled', 'Fried', 'Poached', 'Scrambled']));
    expect(cookingWays(foodById('usda:171477')!).map((w) => w.way)).toEqual(expect.arrayContaining(['Fried', 'Roasted', 'Stewed']));
  });
  it('offers something of the same kind instead', () => {
    const names = (id: string) => alternativesTo(foodById(id)!, () => true).map((x) => x.name).join(', ');
    expect(names('usda:171247')).toMatch(/^(\w+ )+cheese/i);
    expect(names('usda:171413')).toMatch(/oil|butter/i);
    expect(names('usda:171265')).toMatch(/Soy milk/);
  });
  it('kilograms, cups and tablespoons where they fit', () => {
    const keys = (id: string) => unitOptions(foodById(id)!).map((o) => o.label);
    expect(keys('usda:171477')).toContain('kg');
    expect(keys('usda:168878')).toEqual(expect.arrayContaining(['g', 'kg', 'cup', 'tbsp']));
  });
});

describe('said without something', () => {
  it('belongs to the food named before it', () => {
    expect(parseSaid('chicken pasta without cheese and a banana').map((s) => [s.text, s.without])).toEqual([['chicken pasta', ['cheese']], ['banana', undefined]]);
    expect(parseSaid('burger no onions or pickles')[0].without).toEqual(['onions', 'pickles']);
  });
  it('takes it out of the dish, and says nothing changed when it was never in it', () => {
    const f = dish('Lasagne'), left = withoutParts(f, 300, ['cheese'])!;
    expect(left.some((p) => /cheese/i.test(p.food.name))).toBe(false);
    expect(kcal(left)).toBeLessThan((f.per100.kcal! * 300) / 100);
    expect(withoutParts(f, 300, ['pineapple'])).toBeNull();
  });
});

describe('left out by voice, text or Coach', () => {
  it('uses a dish with known ingredients, so what was left out really comes out', () => {
    for (const [said, gone] of [['lasagne', 'cheese'], ['bibimbap', 'egg'], ['cheeseburger', 'cheese']]) {
      const whole = searchFoods(said, { limit: 1 })[0], f = dishForWithout(said, whole, [gone])!;
      expect(withoutParts(f, 300, [gone]), `${said} without ${gone} (${f.name})`).toBeTruthy();
      expect(withoutNote(f, 300, [gone])).toBe(`Without ${gone}: taken out`);
    }
  });
  it('says so when it could not', () => {
    const bread = foodById('usda:174924') ?? foodById('usda:174915')!;
    expect(dishForWithout('bread', bread, ['cheese'])).toBe(bread);
    expect(withoutNote(bread, 100, ['cheese'])).toMatch(/not taken out/);
  });
});
