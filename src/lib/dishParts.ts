/**
 * The parts of a dish, read from its own stored recipe, so any dish can open in "Build your plate" with real
 * amounts. Nothing is guessed:
 *  - "Egusi soup with pounded yam" is stored as that soup served with that staple → two parts;
 *  - a plate made of other dishes keeps those dishes as parts (src/data/dishPlates.ts);
 *  - a dish put together from cooked foods ("Steak with potatoes") opens as those foods. Its oil, spices and
 *    sauce stay together as one part, worked out from the same ingredient records, so the parts always add up
 *    to the dish.
 * A dish cooked into one thing (a soup, a cake) stays one food here; the staples it's stored with are its sides.
 *
 * Any dish, and any dish that is a part of a plate, also opens down to its single ingredients: ingredientParts().
 */
import { DISH_PLATES } from '@/data/dishPlates';
import { INGREDIENT_NAMES } from '@/data/ingredientNames';
import { PART_NAMES } from '@/data/partNames';
import type { PlatePart, PlateProfile } from '@/data/plates';
import { foodById, loadedFoods, splitName } from './foods';
import { noteItems, standInFor, TAG_PREFIX, type NoteItem } from './recordTags';
import type { CustomFood, Food } from './types';
import { unitOptions } from './units';

type Ingredient = NoteItem;
/** "… per 420 g cooked: 187.5 g Rice, white [USDA 168878]; …" → cooked weight and each ingredient with its record. */
function recipeOf(food: Food): { yieldG: number; items: Ingredient[] } | null {
  const m = /per ([\d.]+) g[^:]*: (.*)$/s.exec(food.sourceNote ?? '');
  if (!m) return null;
  const items = noteItems(m[2]);
  return items.length ? { yieldG: Number(m[1]), items } : null;
}
/** Notes saved before the tables were told apart say USDA for all of them, so the other tables are tried too. */
const recordOf = (i: Ingredient): Food | undefined => { for (const id of [i.id, ...Object.values(TAG_PREFIX).map((p) => `${p}:${i.key}`)]) { const f = foodById(id); if (f) return f; } return undefined; };
const TAG_OF = Object.fromEntries(Object.entries(TAG_PREFIX).map(([t, p]) => [p, t]));
/** Named on a stored plate, but too small or too plain to be split out of other dishes. */
const SMALL_NAMES: Record<string, string> = { '170000': 'Onions', '170189': 'Tahini (sesame)', '170173': 'Coconut milk' };
const nameOf = (key: string, f: Food) => PART_NAMES[key] ?? SMALL_NAMES[key] ?? splitName(f.name).title;
/** The everyday name of a food record ("Olive oil", "Fried egg"); a dish or packet keeps its own. */
export const everydayName = (f: Food) => { const key = f.id.split(':')[1] ?? ''; return PART_NAMES[key] ?? INGREDIENT_NAMES[key] ?? splitName(f.name).title; };
const round1 = (n: number) => Math.round(n * 10) / 10;

/** The measure that shows this amount plainly ("1 large" egg, "1½ cups"), or grams when none fits. */
function unitOf(food: Food, grams: number): string {
  for (const o of unitOptions(food)) {
    if (!o.grams || o.part || o.kind !== 'household' || !/egg|large|medium|cup|cooking spoon|piece|slice|fillet|portion|tortilla|patty/i.test(o.key)) continue;
    const q = grams / o.grams, step = /cup/i.test(o.key) ? 0.25 : /egg|large|slice|tortilla|patty/i.test(o.key) ? 1 : 0.5;
    if (q >= step - 0.02 && q <= 4 && Math.abs(q / step - Math.round(q / step)) < 0.02) return o.key;
  }
  return unitOptions(food).find((o) => o.key === 'g' || o.key === 'ml')?.key ?? 'g';
}
const part = (food: Food, name: string, grams: number): PlatePart => ({ foodId: food.id, name, grams: round1(grams), unit: unitOf(food, grams) });

/** One thing once cooked, baked or blended: its ingredients aren't separate on the plate. */
const ONE_THING = /\b(cakes?|pies?|smoothie|shake|milkshake|juice|pudding|porridge|fritters?|dumplings?|cookies?|pancakes?|ice cream|drink|tea|coffee|tart|loaf|muffins?|dip|hummus|chutney|balls?|patties|patty|croquettes?|quiche|omelett?e?|salsa|rolls?|sundae|parfait|dessert|risotto|frittata|casserole|gratin|lasagn[ae]|moussaka|samosas?|empanadas?|past(y|ies)|dolma|terrine|p[âa]t[ée]|sausages?|kibbeh|meatloaf|burek|b[öo]rek|gozleme|ravioli|tortellini|gnocchi|pierogi|momos?|wontons?|gyoza|strudel|hal[wv]a|kugel|congee|pottage|stuffing|stuffed|spread|jam|trifle|crumble|brownies?|brik|torrejas|pudim|flan|tamales?|arepas?|quesadillas?)\b/i;
const WET = /\b(soup|stew|curry|sauce|broth|chowder|chili|ramen|pho|laksa)\b/i;
/** Still raw flour, dough or dry grain: what's eaten isn't the ingredient, so the dish isn't split. */
const DIPS = new Set(['2710169', '172454', '2705448']);
const DOUGH = /\b(flours?|dough|crust|phyllo|pastry|semolina|breadcrumbs|batter|cornmeal|starch|uncooked)\b|\b(rice|noodles?|pasta|beans|lentils|peas|milk|yeast)\b.*\bdry\b|\bdry form\b/i;
const STAPLE = /^(rice|brown rice|sticky rice|rice noodles|pasta|spaghetti|egg noodles|chow mein|soba|couscous|bulgur|quinoa|millet|barley|buckwheat|hominy|.*bread|bread .*|english muffin|tortillas \(corn\)|taco shells|croissant|chapati|.*potato(es)?|yam|cassava|taro|cocoyam|.*plantain|breadfruit)$/i;
const SAUCY = /\b(sauce|stock|broth|soup|gravy|milk|cream|yogurt|tomato|water|butter milk|mayonnaise|dressing|paste|pur[ée]e)/i;

/** Oil, spices, sauce and small amounts, as one food with the values of its own ingredient records. */
function restOf(dish: Food, items: Ingredient[]): Food | null {
  const list = items.map((i) => ({ ...i, food: recordOf(i) }));
  if (list.some((x) => !x.food)) return null;
  const total = list.reduce((t, x) => t + x.grams, 0);
  const keys = Object.keys(dish.per100) as (keyof Food['per100'])[];
  // Unknown when the dish itself doesn't know it, or when more than a tenth of the weight has no figure.
  const value = (k: keyof Food['per100']) => {
    const missing = list.filter((x) => x.food!.per100[k] == null).reduce((t, x) => t + x.grams, 0);
    return missing / total > 0.1 ? null : list.reduce((t, x) => t + ((x.food!.per100[k] ?? 0) * x.grams) / total, 0);
  };
  const per100 = Object.fromEntries(keys.map((k) => [k, value(k)])) as unknown as Food['per100'];
  if (per100.protein == null) return null;
  const saucy = list.some((x) => SAUCY.test(x.name) && x.grams / total > 0.15);
  return {
    id: `${dish.id}#rest`, name: saucy ? 'Sauce and seasoning' : 'Oil and seasoning', category: dish.category, state: dish.state, portions: [], source: 'recipe', per100,
    sourceNote: `Rest of ${dish.name}: standard recipe, per ${round1(total)} g: ${list.map((x) => `${round1(x.grams)} g ${x.name} [${TAG_OF[x.id.split(':')[0]]} ${x.key}]`).join('; ')}`,
  };
}

let dishes: { size: number; byName: Map<string, Food>; sides: Map<string, PlatePart[]> } | null = null;
/** Dishes by name, and the staples each is stored with. Rebuilt when the second food file has loaded. */
function index() {
  const all = loadedFoods();
  if (dishes?.size === all.length) return dishes;
  const byName = new Map<string, Food>(), sides = new Map<string, PlatePart[]>();
  for (const f of all) if (f.source === 'recipe' && !byName.has(f.name.toLowerCase())) byName.set(f.name.toLowerCase(), f);
  dishes = { size: all.length, byName, sides };
  cache.clear();
  const addSide = (main: string, side: PlatePart) => { const have = sides.get(main) ?? []; if (main !== side.foodId && !have.some((x) => x.foodId === side.foodId)) sides.set(main, [...have, side]); };
  // "Eba and egusi soup" is a stored plate: eba is one of egusi soup's usual staples.
  for (const list of Object.values(DISH_PLATES)) {
    const foods = list.flatMap(([id, g]) => { const x = foodById(id); return x ? [part(x, x.source === 'recipe' ? x.name : nameOf(id.split(':')[1], x), g)] : []; });
    const staples = foods.filter((x) => SWALLOWS.test(x.name) || STAPLE.test(x.name));
    for (const m of foods) if (m.foodId.startsWith('recipe:') && !staples.includes(m)) staples.forEach((s) => addSide(m.foodId, s));
  }
  for (const f of all) {
    const s = f.source === 'recipe' ? served(f, byName) : null;
    if (s) addSide(s[0].foodId, s[1]);
  }
  return dishes;
}
/** Staples that are recipes of their own here. */
const SWALLOWS = /^(pounded yam|eba|amala|fufu|semovita|banku|ugali|funge)$/i;
const SWALLOW: Record<string, string> = { nsima: 'ugali', nshima: 'ugali', sadza: 'ugali', pap: 'ugali', xima: 'ugali', posho: 'ugali' };
/** "(Egusi soup served with pounded yam)" → that soup at its own serving, and the staple. */
function served(f: Food, byName: Map<string, Food>): [PlatePart, PlatePart] | null {
  const m = /recipe \((.+) served with ([^()]+)\), per ([\d.]+) g/.exec(f.sourceNote ?? '');
  const main = m && byName.get(m[1].split(' (')[0].toLowerCase());
  const r = main && recipeOf(f);
  if (!m || !main || !r) return null;
  const swallow = m[2] in SWALLOW || SWALLOWS.test(m[2]) ? byName.get(SWALLOW[m[2]] ?? m[2]) : undefined;
  const last = r.items[r.items.length - 1];
  const staple = swallow ?? recordOf(last);
  if (!staple) return null;
  const label = m[2].charAt(0).toUpperCase() + m[2].slice(1);
  // A swallow is stored as 250 g of its own recipe; a bread or rice as its record's grams.
  return [part(main, main.name, main.portions[0]?.grams ?? recipeOf(main)!.yieldG), part(staple, swallow ? label : label === 'Bread' ? 'Bread' : label, swallow ? 250 : last.grams)];
}

const restFoods = new Map<string, Food>();
/** The food behind a plate part: a database record, or a dish's own sauce and seasoning. */
export function partFood(id: string): Food | undefined {
  const f = foodById(id) ?? restFoods.get(id);
  if (f || !id.endsWith('#rest')) return f;
  dishProfile(id.slice(0, -5)); // works out the dish, and its sauce with it
  return restFoods.get(id);
}

const WATER = new Set(['173647', '2710707']);
/** The measure for an ingredient: spoons too, when the amount is a plain number of them. */
function smallUnit(food: Food, grams: number): string {
  if (grams < 60) for (const o of unitOptions(food)) {
    if (!/\b(tbsp|tablespoon|tsp|teaspoon|clove)s?\b/i.test(o.key) || !o.grams) continue;
    const q = (grams / o.grams) * 2;
    if (q >= 0.98 && q <= 8 && Math.abs(q - Math.round(q)) < 0.04) return o.key;
  }
  const u = unitOf(food, grams);
  return /portion|bowl/i.test(u) ? 'g' : u;
}
/**
 * Every ingredient of a dish, in the amount that went into `grams` of it. Nothing is estimated here: these are the
 * records and weights the dish's own numbers were worked out from, so together they come to the same nutrition
 * (meat and vegetables by the weight that went in, so the pieces can weigh more or less than the cooked dish).
 * Works for the app's dishes, a plate's "Sauce and seasoning", and the person's own recipes. Null when a food has
 * no ingredient list, or was logged with other numbers than its recipe gives.
 */
export function ingredientParts(food: Food, grams: number): { food: Food; name: string; grams: number; unit: string }[] | null {
  const own = (food as CustomFood).recipe;
  let list: { food: Food; name: string; grams: number }[];
  let whole: number;
  if (own?.ingredients?.length) {
    whole = own.cookedGrams || own.ingredients.reduce((t, i) => t + i.grams, 0);
    list = own.ingredients.map((i) => { const rec = foodById(i.foodId); return { food: { ...(rec ?? { category: '', portions: [], state: 'na', source: 'custom' }), id: i.foodId, name: rec?.name ?? i.name, per100: i.per100 } as Food, name: i.name, grams: i.grams }; });
  } else {
    const r = food.source === 'recipe' ? recipeOf(food) : null;
    if (!r) return null;
    whole = r.yieldG;
    const found = r.items.map((i) => ({ i, f: recordOf(i) }));
    if (found.some((x) => !x.f)) return null;
    list = found.filter(({ i }) => !WATER.has(i.key)).map(({ i, f }) => ({ food: f!, name: standInFor(i.name) ?? everydayName(f!), grams: i.grams }));
  }
  if (!whole || !list.length) return null;
  const kcal = (list.reduce((t, x) => t + ((x.food.per100.kcal ?? 0) * x.grams) / 100, 0) * 100) / whole;
  if (food.per100.kcal != null && Math.abs(kcal - food.per100.kcal) > Math.max(5, food.per100.kcal * 0.05)) return null;
  const merged = new Map<string, { food: Food; name: string; grams: number }>();
  for (const x of list) { const have = merged.get(x.food.id); if (have) have.grams += x.grams; else merged.set(x.food.id, { ...x }); }
  return [...merged.values()].map((x) => {
    const g = (x.grams * grams) / whole, at = g < 10 ? Math.round(g * 100) / 100 : round1(g);
    return { ...x, grams: at, unit: smallUnit(x.food, at) };
  }).filter((x) => x.grams > 0);
}

const cache = new Map<string, PlateProfile | null>();
function sizesOf(f: Food, weight: number): PlateProfile['sizes'] | undefined {
  const at = (re: RegExp) => f.portions.find((p) => re.test(p.label))?.grams;
  const small = at(/\bsmall\b/i), large = at(/\blarge\b/i);
  const base = at(/\bmedium\b/i) ?? f.portions[0]?.grams ?? weight;
  return small && small < base ? { small: small / base, regular: 1, large: large && large > base ? large / base : (2 * base - small) / base } : undefined;
}

/** A dish as a plate, or undefined when it isn't a stored dish with anything to separate or serve it with. */
export function dishProfile(id: string): PlateProfile | undefined {
  if (!id.startsWith('recipe:')) return undefined;
  const { byName, sides } = index();
  if (!cache.has(id)) cache.set(id, build(foodById(id), byName, sides));
  return cache.get(id) ?? undefined;
}
function build(f: Food | undefined, byName: Map<string, Food>, sides: Map<string, PlatePart[]>): PlateProfile | null {
  const r = f && recipeOf(f);
  if (!f || !r) return null;
  const profile = (parts: PlatePart[], extra: PlatePart[] = []): PlateProfile => ({
    dish: f.id, family: f.id, name: f.name, version: f.name, basis: 'recipe', parts,
    sizes: sizesOf(f, r.yieldG), sides: extra.filter((s) => !parts.some((p) => p.foodId === s.foodId)),
  });
  const meal = served(f, byName);
  if (meal) return profile(meal, sides.get(meal[0].foodId));
  const stored = DISH_PLATES[f.id];
  if (stored) {
    const parts = stored.flatMap(([pid, g]) => { const x = foodById(pid); return x ? [part(x, x.source === 'recipe' ? x.name : nameOf(x.id.split(':')[1], x), g)] : []; });
    return parts.length === stored.length ? profile(parts) : null;
  }
  const alone = () => { const s = sides.get(f.id); return s?.length ? profile([part(f, f.name, f.portions[0]?.grams ?? r.yieldG)], s) : null; };
  const raw = r.items.reduce((t, i) => t + i.grams, 0);
  // Weight changed in the pot: it was cooked together, so the parts can't be taken apart.
  if (ONE_THING.test(f.name) || Math.abs(raw - r.yieldG) > 0.03 * r.yieldG) return alone();
  const k = (f.portions[0]?.grams ?? r.yieldG) / r.yieldG;
  const items = r.items.map((i) => ({ ...i, grams: i.grams * k }));
  const own = items.filter((i) => (i.grams >= 25 || DIPS.has(i.key)) && PART_NAMES[i.key] && recordOf(i));
  const rest = items.filter((i) => !own.includes(i));
  const restG = rest.reduce((t, i) => t + i.grams, 0);
  if (own.length < 2 || restG > 0.6 * raw * k || rest.some((i) => i.grams >= 10 && DOUGH.test(i.name))) return alone();
  if (WET.test(f.name) && !own.some((i) => i.grams >= 60 && STAPLE.test(PART_NAMES[i.key]))) return alone();
  const parts = own.map((i) => part(recordOf(i)!, standInFor(i.name) ?? PART_NAMES[i.key], i.grams));
  if (new Set(parts.map((p) => p.foodId)).size !== parts.length) return alone();
  if (restG >= 1) {
    const food = restOf(f, rest);
    if (!food) return alone();
    restFoods.set(food.id, food);
    parts.push({ foodId: food.id, name: food.name, grams: round1(restG), unit: 'g' });
  }
  return profile(parts, sides.get(f.id));
}
