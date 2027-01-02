import { beforeAll, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gramsFor, parseSaid } from './describe';
import { confidentMatch, loadAllFoods, loadFoodDb, searchFoods } from './foods';
import { foodsFor } from './voiceMeal';
import { matchItem } from './recognize-client';
import type { CookingMethod, RecognizedItem } from './recognition';

beforeAll(async () => {
  vi.stubGlobal('fetch', async (u: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(resolve(__dirname, '../../public/data', String(u).split('/data/').pop()!.split('?')[0]), 'utf8')) }));
  await loadFoodDb(); await loadAllFoods();
}, 60_000);

const see = (name: string, state: RecognizedItem['state'], method: CookingMethod = 'none', searchQueries: string[] = [name]): RecognizedItem => ({ name, localName: '', cuisine: '', searchQueries, state, estimatedGrams: 100, gramsLow: 80, gramsHigh: 120, confidence: 'high', method, size: 'medium', hidden: [], ingredients: [] });
/** What a scan would name, and the calories per 100 g published food tables give for it. */
const FOODS: [string, RecognizedItem['state'], CookingMethod, number, number][] = [
  ['White rice', 'cooked', 'boiled', 110, 145], ['Brown rice', 'cooked', 'boiled', 105, 135], ['Basmati rice', 'cooked', 'boiled', 105, 150], ['Couscous', 'cooked', 'none', 105, 190], ['Quinoa', 'cooked', 'boiled', 110, 135], ['Pasta', 'cooked', 'boiled', 125, 180],
  ['Spaghetti', 'cooked', 'boiled', 125, 180], ['Mashed potatoes', 'cooked', 'boiled', 70, 130], ['Boiled potatoes', 'cooked', 'boiled', 70, 100], ['Baked potato', 'cooked', 'baked', 85, 115], ['French fries', 'cooked', 'deep-fried', 220, 330], ['Sweet potato', 'cooked', 'baked', 75, 115],
  ['Fried plantain', 'cooked', 'fried', 150, 320], ['Boiled plantain', 'cooked', 'boiled', 100, 170], ['Boiled yam', 'cooked', 'boiled', 95, 160], ['Boiled eggs', 'cooked', 'boiled', 130, 165], ['Fried egg', 'cooked', 'fried', 165, 220], ['Scrambled eggs', 'cooked', 'fried', 130, 220], ['Egg whites', 'cooked', 'none', 40, 65],
  ['Grilled chicken breast', 'cooked', 'grilled', 140, 180], ['Roasted chicken thigh', 'cooked', 'roasted', 170, 250], ['Fried chicken drumstick', 'cooked', 'deep-fried', 210, 300], ['Fried chicken wings', 'cooked', 'deep-fried', 240, 340], ['Grilled salmon', 'cooked', 'grilled', 165, 245], ['Grilled tilapia', 'cooked', 'grilled', 105, 160],
  ['Grilled shrimp', 'cooked', 'grilled', 85, 150], ['Beef steak', 'cooked', 'grilled', 170, 290], ['Ground beef', 'cooked', 'fried', 200, 290], ['Bacon', 'cooked', 'fried', 400, 580], ['Lamb chops', 'cooked', 'grilled', 190, 320], ['Pork chop', 'cooked', 'grilled', 170, 270], ['Sausage', 'cooked', 'fried', 240, 350],
  ['Broccoli', 'cooked', 'steamed', 25, 50], ['Green beans', 'cooked', 'boiled', 20, 50], ['Carrots', 'cooked', 'boiled', 25, 55], ['Spinach', 'cooked', 'boiled', 18, 50], ['Corn on the cob', 'cooked', 'boiled', 80, 125], ['Mushrooms', 'cooked', 'none', 20, 60], ['Bell peppers', 'raw', 'raw', 18, 40],
  ['Tomato', 'raw', 'raw', 14, 25], ['Cucumber', 'raw', 'raw', 9, 18], ['Lettuce', 'raw', 'raw', 10, 22], ['Avocado', 'raw', 'raw', 140, 200], ['Onion', 'raw', 'raw', 30, 48], ['Apple', 'raw', 'raw', 45, 65], ['Banana', 'raw', 'raw', 80, 105], ['Orange', 'raw', 'raw', 37, 55], ['Strawberries', 'raw', 'raw', 28, 40], ['Mango', 'raw', 'raw', 52, 72], ['Watermelon', 'raw', 'raw', 25, 35], ['Grapes', 'raw', 'raw', 60, 85], ['Pineapple', 'raw', 'raw', 40, 62],
  ['Black beans', 'cooked', 'boiled', 80, 145], ['Chickpeas', 'cooked', 'boiled', 110, 180], ['Lentils', 'cooked', 'boiled', 85, 130], ['Tofu', 'cooked', 'none', 60, 160], ['White bread', 'na', 'none', 220, 290], ['Naan', 'na', 'none', 260, 330], ['Chapati', 'na', 'none', 200, 340], ['Croissant', 'na', 'none', 370, 450], ['Bagel', 'na', 'none', 240, 300],
  ['Oatmeal', 'cooked', 'boiled', 45, 85], ['Granola', 'na', 'none', 380, 510], ['Cornflakes', 'na', 'none', 340, 395], ['Cheddar cheese', 'na', 'none', 370, 430], ['Mozzarella', 'na', 'none', 240, 330], ['Greek yogurt', 'na', 'none', 55, 135], ['Butter', 'na', 'none', 680, 760], ['Almonds', 'na', 'none', 560, 640], ['Peanut butter', 'na', 'none', 560, 640], ['Hummus', 'na', 'none', 160, 330],
  ['Mayonnaise', 'na', 'none', 600, 750], ['Ketchup', 'na', 'none', 85, 130], ['Olive oil', 'na', 'none', 860, 902], ['Honey', 'na', 'none', 285, 335], ['Orange juice', 'na', 'none', 38, 55], ['Whole milk', 'na', 'none', 57, 72], ['Cola', 'na', 'none', 35, 48], ['Black coffee', 'na', 'none', 0, 5], ['Water', 'na', 'none', 0, 1],
  ['Cheese pizza', 'cooked', 'baked', 230, 310], ['Pepperoni pizza', 'cooked', 'baked', 240, 330], ['Cheeseburger', 'cooked', 'none', 220, 320], ['Lasagne', 'cooked', 'baked', 110, 220], ['Spaghetti bolognese', 'cooked', 'none', 85, 180], ['Macaroni and cheese', 'cooked', 'none', 120, 250], ['Fried rice', 'cooked', 'stir-fried', 130, 220], ['Chicken fried rice', 'cooked', 'stir-fried', 130, 220],
  ['Jollof rice', 'cooked', 'none', 110, 210], ['Chicken biryani', 'cooked', 'none', 120, 230], ['Pad thai', 'cooked', 'stir-fried', 120, 230], ['Chicken tikka masala', 'cooked', 'stewed', 90, 200], ['Butter chicken', 'cooked', 'stewed', 90, 220], ['Dal', 'cooked', 'stewed', 55, 140], ['Ramen', 'cooked', 'boiled', 40, 140], ['Pho', 'cooked', 'boiled', 30, 95], ['Miso soup', 'cooked', 'boiled', 12, 50],
  ['California roll', 'na', 'none', 90, 190], ['Falafel', 'cooked', 'deep-fried', 200, 350], ['Chicken shawarma', 'cooked', 'grilled', 120, 260], ['Beef tacos', 'cooked', 'none', 140, 260], ['Beef burrito', 'cooked', 'none', 140, 260], ['Paella', 'cooked', 'none', 90, 210], ['Moussaka', 'cooked', 'baked', 90, 210], ['Tabbouleh', 'raw', 'none', 60, 180], ['Greek salad', 'raw', 'none', 40, 150], ['Coleslaw', 'raw', 'none', 60, 200],
  ['Pancakes', 'cooked', 'fried', 180, 310], ['Waffles', 'cooked', 'baked', 240, 340], ['Chocolate cake', 'na', 'baked', 320, 460], ['Vanilla ice cream', 'na', 'none', 180, 250], ['Apple pie', 'na', 'baked', 210, 300], ['Doughnut', 'na', 'deep-fried', 340, 470], ['Dark chocolate', 'na', 'none', 480, 620], ['Potato chips', 'na', 'deep-fried', 480, 570], ['Popcorn', 'na', 'none', 370, 560], ['Injera', 'cooked', 'none', 85, 220], ['Egusi soup', 'cooked', 'stewed', 110, 280], ['Tom yum soup', 'cooked', 'boiled', 15, 90], ['Kimchi', 'na', 'none', 12, 45], ['Beef stew', 'cooked', 'stewed', 60, 160], ['Chicken noodle soup', 'cooked', 'boiled', 20, 80], ['Caesar salad', 'raw', 'none', 15, 210], ['Fish', 'cooked', 'none', 90, 210],
];

it('a scanned food gets a record with the calories food tables give it', () => {
  const wrong = FOODS.flatMap(([name, state, method, lo, hi]) => {
    const f = matchItem(see(name, state, method), []).candidates[0], k = f?.per100.kcal;
    return k != null && k >= lo && k <= hi ? [] : [`${name}: ${k ?? 'nothing'} not ${lo}-${hi} (${f?.name ?? '-'})`];
  });
  expect(wrong).toEqual([]);
}, 60_000);

it('hidden extras land on the plain oil, butter or sugar', () => {
  const extra = (name: string) => ({ name, searchQueries: [name], little: 5, usual: 10, lot: 20 });
  const m = matchItem({ ...see('Salad', 'raw'), hidden: ['Cooking oil', 'Olive oil', 'Palm oil', 'Butter', 'Ghee', 'Sugar', 'Mayonnaise', 'Salad dressing'].map(extra) }, []);
  const k = Object.fromEntries(m.hidden.map((h) => [h.extra.name, [Math.round(h.food.per100.kcal ?? -1), h.food.name]]));
  const range: Record<string, [number, number]> = { 'Cooking oil': [850, 902], 'Olive oil': [850, 902], 'Palm oil': [850, 902], Butter: [680, 760], Ghee: [850, 902], Sugar: [370, 405], Mayonnaise: [600, 750], 'Salad dressing': [200, 560] };
  expect(Object.entries(range).filter(([n, [lo, hi]]) => !(k[n] && (k[n][0] as number) >= lo && (k[n][0] as number) <= hi)).map(([n]) => [n, k[n]])).toEqual([]);
});

it('oil the record already includes is not offered again', () => {
  const oil = { name: 'Cooking oil', searchQueries: ['vegetable oil'], little: 5, usual: 10, lot: 20 };
  const ask = (name: string, method: CookingMethod) => matchItem({ ...see(name, 'cooked', method), hidden: [oil] }, []).hidden.length;
  expect([ask('Fried plantain', 'fried'), ask('French fries', 'deep-fried'), ask('Jollof rice', 'none')]).toEqual([0, 0, 0]);
  expect(ask('Broccoli', 'steamed')).toBe(1);
});

it('a record far from what the food normally has is passed over', () => {
  // The same word, two foods: the check picks the one whose numbers fit what was on the plate.
  const lean = matchItem({ ...see('Ground beef', 'cooked', 'fried'), kcalCheck: 190 }, []).candidates[0].per100.kcal!, fatty = matchItem({ ...see('Ground beef', 'cooked', 'fried'), kcalCheck: 290 }, []).candidates[0].per100.kcal!;
  expect(lean).toBeLessThan(fatty);
});

it.each([
  ['voice', (n: string) => foodsFor(parseSaid(n)[0], { custom: [], entries: [] }).options[0]],
  ['AI recipes, plans and Coach', (n: string) => confidentMatch([n])],
  ['search', (n: string) => searchFoods(n, { limit: 1 })[0]],
])('%s: the same everyday foods land on the same kind of record', (_, pick) => {
  const wrong = FOODS.flatMap(([name, , , lo, hi]) => { const f = pick(name), k = f?.per100.kcal; return k != null && k >= lo && k <= hi ? [] : [`${name}: ${k ?? 'nothing'} not ${lo}-${hi} (${f?.name ?? '-'})`]; });
  expect(wrong).toEqual([]);
}, 60_000);

it('"3 egg whites" is egg white, counted in whites', () => {
  const s = parseSaid('3 egg whites')[0], f = foodsFor(s, { custom: [], entries: [] }).options[0];
  expect(f.name).toMatch(/^Egg, white/);
  expect(gramsFor(f, s.qty, s.unit, s.size)?.grams).toBe(99);
});

it('names seen in the second weighed test get a record of that food, not a coated, branded, meatless or sauce one', () => {
  const top = (n: string, m: CookingMethod) => matchItem(see(n, 'cooked', m, [n.toLowerCase().replace(/ with.*| \(.*/, '')]), []).candidates[0]?.name ?? '';
  expect(top('Pan-fried beef steak slices with garlic and rosemary', 'fried')).not.toMatch(/country fried|breaded/i);
  expect(top('Cheese pizza square slice', 'baked')).toMatch(/^Pizza, cheese/);
  expect(top('Roasted potato and sweet potato cubes', 'roasted')).toMatch(/^Potato, roasted/);
  expect(top('Breaded fried chicken with crumb coating', 'fried')).toMatch(/^Chicken(?!.*meatless).*breaded/i);
  expect(top('Baked breaded chicken cutlet with sauce', 'baked')).toMatch(/^Chicken.*breaded/i);
});

it('a dish named for its egg, chicken or shrimp never becomes a plain sauce, or garden egg', () => {
  const top = (n: string, q: string[], k?: number) => matchItem({ ...see(n, 'cooked', 'fried', q), kcalCheck: k } as RecognizedItem, []).candidates[0];
  for (const n of ['Nigerian egg sauce (scrambled eggs in tomato-pepper stew)', 'Egg stew', 'Egg sauce']) { const f = top(n, [n.toLowerCase().split(' (')[0]], 160); expect(f.name).toMatch(/\begg (?!sauce|stew)/i); expect(f.per100.protein).toBeGreaterThan(9); }
  expect(top('Garden egg sauce', ['garden egg sauce']).name).toMatch(/garden egg/i);
  expect(top('Chicken stew', ['chicken stew']).name).toMatch(/chicken/i);
});

it('seasoning, a name in brackets and the way it was fried all lead to the plain food', () => {
  const got = (name: string, method: CookingMethod) => matchItem(see(name, 'cooked', method), []).candidates[0]?.name ?? 'nothing';
  expect(got('Roasted seasoned potato chunks', 'roasted')).toBe('Potato, roasted, NFS');
  for (const n of ['Pan-fried diced potatoes (home fries)', 'Pan-fried potato chunks', 'Home fries']) expect(got(n, 'fried'), n).toMatch(/home fries/);
  expect(got('Stir-fried broccoli', 'stir-fried')).toMatch(/^Broccoli, fresh, cooked/);
  expect(got('Chinese broccoli, stir-fried', 'stir-fried')).toMatch(/Broccoli, Chinese/i);
  expect(got('Stir-fried cabbage with tomato', 'stir-fried')).toMatch(/^Cabbage, green/);
  expect(got('Sautéed zucchini and yellow squash', 'fried')).toMatch(/^Summer squash/);
  expect(got('Ham and pineapple pizza, thick crust', 'baked')).toMatch(/Hawaiian pizza/);
  for (const n of ['Pickled cucumber', 'Pickles', 'Pickled beetroot', 'Pickled red onion']) expect(matchItem(see(n, 'na'), []).candidates[0]?.name ?? 'nothing', n).toMatch(/pickle|gherkin/i);
  for (const n of ['pickled cucumber', 'pickled onion', 'pickled red onions']) expect(searchFoods(n, { limit: 3 })[0]?.name ?? 'nothing', n).toMatch(/pickle/i);
  expect(got('French fries', 'deep-fried')).toMatch(/french fries/i);
});
