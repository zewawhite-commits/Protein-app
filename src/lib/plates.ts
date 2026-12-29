/**
 * "Build your plate": a dish opened as its separate parts. All pure functions, shared by the plate
 * builder, the diary and saved meals. Every total is the sum of the parts, using the diary's own maths.
 */
import { EVERYDAY_MEATS, MEATS, MEAT_DISHES, PLATES, type MeatChoice, type MeatKind, type PlatePart, type PlateProfile } from '@/data/plates';
import { dishProfile, everydayName, ingredientParts, partFood } from './dishParts';
import { loadedFoods } from './foods';
import { knownTotals, sumEntries, type Totals } from './nutrition';
import type { Food, LogEntry, PlateRef } from './types';
import { fmtQty, groupOf, startMeasure, unitName, unitOptions } from './units';

export type PlateSize = 'small' | 'regular' | 'large';
export interface PlateItem {
  food: Food;
  /** What it's called on the plate and in the diary. */
  name: string;
  grams: number;
  unit: string;
  /** Regular-plate amount from the dish profile; missing for foods the person added. */
  base?: number;
  /** The person set this amount: changing the plate size leaves it alone. */
  touched?: boolean;
  /** Weighed by AI from a photo, and not checked by the person yet. */
  ai?: boolean;
  /** The diary entry this part came from, when changing a logged plate. */
  entryId?: string;
}

export const plateFor = (dish: string | undefined | null): PlateProfile | undefined => (dish ? PLATES.find((p) => p.dish === dish) ?? dishProfile(dish) : undefined);
export { everydayName, ingredientParts, partFood } from './dishParts';
export const versionsOf = (p: PlateProfile): PlateProfile[] => PLATES.filter((x) => x.family === p.family);

const unitOf = (food: Food, unit: string) => unitOptions(food).find((o) => o.key === unit);
/** How much one tap of + or − changes, in the unit shown. */
export function stepOf(food: Food, unit: string): number {
  if (unit === 'g' || unit === 'ml') return 10;
  if (/\bcup\b/i.test(unit)) return 0.25;
  // An egg is an egg.
  return groupOf(food) === 'eggs' ? 1 : 0.5;
}
const gramsPer = (food: Food, unit: string) => unitOf(food, unit)?.grams ?? 1;
const round1 = (n: number) => Math.round(n * 10) / 10;

/** The next amount up or down, on the unit's own steps ("1⅓ tbsp" + → "1½ tbsp"). Never below one step. */
export function nudge(item: Pick<PlateItem, 'food' | 'unit' | 'grams'>, dir: 1 | -1): number {
  const per = gramsPer(item.food, item.unit);
  let step = stepOf(item.food, item.unit);
  // A pinch of salt or a little oil: one gram at a time, or a tenth below that.
  if (item.unit === 'g' || item.unit === 'ml') step = item.grams < 1 || (item.grams <= 1 && dir < 0) ? 0.1 : item.grams < 20 || (item.grams <= 20 && dir < 0) ? 1 : step;
  if (dir < 0 && item.grams / per <= step + 0.001) return item.grams;
  const at = item.grams / per / step;
  const next = dir > 0 ? Math.floor(at + 0.05) + 1 : Math.ceil(at - 0.05) - 1;
  return round1(Math.max(1, next) * step * per);
}

/** A profile part at a plate size, rounded to an amount people can measure. The regular plate is exact. */
export function sizedGrams(food: Food, base: number, unit: string, ratio: number): number {
  if (ratio === 1) return base;
  const per = gramsPer(food, unit), step = stepOf(food, unit);
  return round1(Math.max(1, Math.round((base * ratio) / per / step)) * step * per);
}

export function partItem(part: PlatePart, food: Food, ratio = 1, fromProfile = false): PlateItem {
  const unit = unitOf(food, part.unit) ? part.unit : 'g';
  return { food, name: part.name, unit, grams: fromProfile ? sizedGrams(food, part.grams, unit, ratio) : part.grams, ...(fromProfile && { base: part.grams }) };
}

/** Any food from the database, at one normal measure of it. */
export function foodItem(food: Food, name: string): PlateItem {
  const m = startMeasure(food);
  return { food, name, unit: unitOf(food, m.unit) ? m.unit : 'g', grams: m.grams };
}

/**
 * Opens one part of a plate down to its own ingredients, in the same place. An ingredient that's already on the
 * plate (tomatoes in two dishes) is added to it, so nothing is lost or listed twice. Null when it has no list.
 */
export function splitItem(items: PlateItem[], id: string): PlateItem[] | null {
  const at = items.findIndex((i) => i.food.id === id);
  const parts = at < 0 ? null : ingredientParts(items[at].food, items[at].grams);
  if (!parts || (parts.length === 1 && parts[0].food.id === id)) return null;
  const others = items.map((i) => ({ ...i }));
  const fresh: PlateItem[] = [];
  for (const p of parts) {
    const same = others.find((i, k) => k !== at && i.food.id === p.food.id);
    if (same) { same.grams = round1(same.grams + p.grams); same.touched = true; } else fresh.push({ ...p, ...(items[at].ai && { ai: true }) });
  }
  return [...others.slice(0, at), ...fresh, ...others.slice(at + 1)];
}

const FILLER = new Set(['and', 'with', 'the', 'style', 'ready', 'meal', 'frozen', 'classic', 'homemade', 'traditional', 'nfs']);
const nameWords = (t: string) => [...new Set(wordsOf(t.normalize('NFD').replace(/[\u0300-\u036f]/g, '')).map((w) => w.replace(/^lasagna$/, 'lasagne')))].filter((w) => !FILLER.has(w));
/** Words that say what's in it: the other dish must have it too. */
const INSIDE = /^(chicken|beef|pork|lamb|turkey|duck|fish|salmon|tuna|prawn|shrimp|tofu|cheese|bean|mushroom|spinach|egg|bacon)$/;
const MEATLESS = /^(vegetable|veggie|vegan|vegetarian|veg|meatless)$/;
/** A jar, packet mix or snack named after a dish isn't the dish, and neither is a plate with more on it. */
const NOT_THE_DISH = /\b(sauces?|seasoning|spices?|mix|paste|kit|starter|blend|marinade|flavou?r(ed)?|crisps|chips|dip|soup|salad|baby|instant|noodles?|sandwich|wrap|pizza|pie|ravioli|rice|arroz|riz|pilau|pilaf|basmati|naan|crowns)\b/gi;
/**
 * The same dish by name: every word of the dish's name is in the food's ("Beef lasagne, Shop" is a beef lasagne) and
 * they are most of it. A dish of one place or kind ("Beef stew, Angolan") only stands in for a food that says so too.
 */
export function sameDish(food: Pick<Food, 'name'>, dish: Pick<Food, 'name' | 'sourceNote'>): boolean {
  const have = nameWords(food.name), own = nameWords(dish.name.split('(')[0]), said = nameWords(food.name.split(/,|\(/)[0]);
  if (!own.length || !own.every((w) => have.includes(w)) || said.filter((w) => !own.includes(w)).length > own.length) return false;
  const inDish = dish.name.toLowerCase(), made = `${inDish} ${dish.sourceNote ?? ''}`.toLowerCase();
  if (have.some((w) => !own.includes(w) && (MEATLESS.test(w) || (INSIDE.test(w) && !made.includes(w))))) return false;
  return !(food.name.match(NOT_THE_DISH) ?? []).some((w) => !inDish.includes(w.toLowerCase().replace(/s$/, '')));
}
/** Searches to try for dishes like this one: its name, then the name without its last words (often a shop or a size). */
export function dishSearches(name: string): string[] {
  const words = name.split(/,|\(/)[0].trim().split(/\s+/);
  return [...new Set([words, words.slice(0, 3), words.slice(0, 2), words.slice(1), words.slice(-1)].filter((w) => w.length).map((w) => w.join(' ')))];
}

/**
 * What's probably in a dish that has no ingredient list (a packet, an online food, a food-table dish): the
 * ingredients of the most similar dish of ours, sized so the calories match this food's own record. Always an
 * estimate, and shown as one. Null when none of the dishes is close enough to stand in for it.
 */
export function estimateParts(food: Food, grams: number, similar: Food[]): { from: Food; items: PlateItem[] } | null {
  const want = food.per100;
  if (want.kcal == null || want.kcal < 20 || want.fat == null || want.carbs == null) return null;
  let best: { from: Food; off: number; by: number } | null = null;
  for (const s of similar) {
    if (!s.per100.kcal || s.per100.fat == null || s.per100.carbs == null || (ingredientParts(s, 100)?.length ?? 0) < 2) continue;
    const by = want.kcal / s.per100.kcal;
    if (by < 0.6 || by > 1.6) continue;
    // How far apart the two are in where their calories come from, once they weigh the same in calories.
    const off = (4 * Math.abs(s.per100.protein * by - want.protein) + 4 * Math.abs(s.per100.carbs * by - want.carbs) + 9 * Math.abs(s.per100.fat * by - want.fat)) / want.kcal;
    // A dish with twice the meat isn't a fair stand-in, even when the rest fits.
    const meaty = Math.abs(s.per100.protein * by - want.protein);
    if (off <= 0.5 && (meaty <= 3 || meaty <= want.protein * 0.5) && (!best || off < best.off)) best = { from: s, off, by };
  }
  if (!best) return null;
  const { from, by } = best;
  return { from, items: ingredientParts(from, grams * by)!.map((p) => ({ ...p, touched: true })) };
}

/** Half of it, twice as much: every food on the plate by the same amount. */
export const scaleItems = (items: PlateItem[], by: number): PlateItem[] =>
  items.map((i) => { const g = i.grams * by; return { ...i, grams: g < 10 ? Math.round(g * 100) / 100 : round1(g), ...(i.base != null && { base: i.base * by }) }; });

const wordsOf = (t: string) => t.toLowerCase().replace(/[^a-z ]+/g, ' ').split(/\s+/).filter((w) => w.length > 2).map((w) => w.replace(/(ies)$/, 'y').replace(/([^s])s$/, '$1'));
/** "Chicken pasta without cheese": the dish's ingredients with the ones named taken out. Null when it had none of them. */
export function withoutParts(food: Food, grams: number, without: string[]): PlateItem[] | null {
  const parts = ingredientParts(food, grams);
  const gone = (p: { food: Food; name: string }) => { const have = wordsOf(`${p.name} ${p.food.name}`); return without.some((w) => { const ws = wordsOf(w); return ws.length > 0 && ws.every((x) => have.includes(x)); }); };
  const left = parts?.filter((p) => !gone(p));
  return parts && left && left.length && left.length < parts.length ? left : null;
}

/** The ways a food is cooked, as the food tables word them → what people call it. */
const COOKED: [RegExp, string][] = [
  [/^raw$/, 'Raw'], [/hard-boiled|^boiled$|cooked in skin/, 'Boiled'], [/pan-browned|pan-broiled|pan-fried|pan-seared/, 'Pan-fried'], [/^fried$|deep.?fried/, 'Fried'], [/^roasted$/, 'Roasted'], [/^broiled$|^grilled$|^barbecued$/, 'Grilled'],
  [/^baked$|^dry heat$/, 'Baked'], [/^steamed$|^moist heat$/, 'Steamed'], [/^stewed$|^braised$|^simmered$/, 'Stewed'], [/^poached$/, 'Poached'], [/^scrambled$/, 'Scrambled'], [/^toasted$/, 'Toasted'], [/^saut[eé]ed$/, 'Sautéed'], [/^microwaved$/, 'Microwaved'],
];
/** Words that say how it was prepared, or nothing about which food it is. */
const HOW = /^(cooked|drained|without salt|with salt|prepared|heated|fresh|year round average|flesh|cooked in skin|dry heat|moist heat|enriched|unenriched|unprepared)$/;
let ways: { size: number; of: Map<string, { way: string; food: Food }[]>; key: Map<string, string> } | null = null;
function cookedWays() {
  const all = loadedFoods();
  if (ways?.size === all.length) return ways;
  ways = { size: all.length, of: new Map(), key: new Map() };
  for (const f of all) {
    // One table with one way of naming, so only the cooking differs between two records.
    if (!/^usda:1[67]\d{4}$/.test(f.id) || f.per100.kcal == null) continue;
    const bits = f.name.toLowerCase().replace(/\s*\(includes foods[^)]*\)/, '').split(/,\s*/);
    const how = bits.flatMap((b) => { const w = COOKED.find(([r]) => r.test(b)); return w ? [w[1]] : []; });
    if (!how.length || /\bwith salt\b|frozen|canned|microwave/.test(f.name.toLowerCase())) continue;
    const key = bits.filter((b) => !HOW.test(b) && !COOKED.some(([r]) => r.test(b))).join(',');
    const list = ways.of.get(key) ?? [];
    ways.key.set(f.id, key);
    if (!list.some((x) => x.way === how[how.length - 1])) list.push({ way: how[how.length - 1], food: f });
    ways.of.set(key, list);
  }
  return ways;
}
/** The same food cooked other ways ("Egg: boiled, fried, scrambled"), each with its own figures. Empty when only one is known. */
export function cookingWays(food: Food): { way: string; food: Food }[] {
  const w = cookedWays(), key = w.key.get(food.id), list = key ? w.of.get(key)! : [];
  // The record on the plate stands for its own way, even when another has the same words.
  const mine = list.some((x) => x.food.id === food.id) ? list : [];
  if (mine.length < 2) return [];
  // Nobody eats it raw: that figure is for people who weighed it before cooking.
  return /^(meat|poultry|fish|seafood|eggs|beans|tubers)$/.test(groupOf(food)) ? [...mine.filter((x) => x.way !== 'Raw'), ...mine.filter((x) => x.way === 'Raw').map((x) => ({ ...x, way: 'Weighed raw' }))] : mine;
}
/** "Fried egg" → "Egg (poached)": the food's name once it's cooked another way. */
export function cookedName(name: string, food: Food, way: string): string {
  const known = everydayName(food);
  if (way !== 'Weighed raw' && /boiled|fried|roast|baked|grilled|poached|scrambled|steamed|stewed|cooked/i.test(known)) return known;
  const plain = name.replace(/(\s*\(|, )(weighed raw|raw|boiled|fried|pan-fried|roasted|grilled|baked|steamed|stewed|poached|scrambled|toasted|saut[eé]ed)\)$/i, (_, a: string) => (a === ', ' ? ')' : '')).replace(/^(raw|cooked|boiled|fried|roasted|grilled|baked|steamed|stewed|poached|scrambled) (?=\w)/i, '');
  const base = plain.charAt(0).toUpperCase() + plain.slice(1);
  return base.endsWith(')') ? `${base.slice(0, -1)}, ${way.toLowerCase()})` : `${base} (${way.toLowerCase()})`;
}

let used: { size: number; list: { food: Food; name: string; n: number }[] } | null = null;
/** Every ingredient the app's dishes are made with, most used first. */
function kitchen() {
  const all = loadedFoods();
  if (used?.size === all.length) return used.list;
  const n = new Map<string, number>();
  for (const f of all) if (f.source === 'recipe') for (const m of (f.sourceNote ?? '').matchAll(/\[(?:USDA|FAO) ([^\]]+)\]/g)) n.set(m[1], (n.get(m[1]) ?? 0) + 1);
  const seen = new Set<string>();
  const list = [...n].sort((a, b) => b[1] - a[1]).flatMap(([key, count]) => {
    const food = ['usda', 'wafct', 'cofid', 'afcd'].map((p) => partFood(`${p}:${key}`)).find(Boolean);
    const name = food && everydayName(food);
    if (!food || !name || seen.has(name)) return [];
    seen.add(name);
    return [{ food, name, n: count }];
  });
  used = { size: all.length, list };
  return list;
}
/** What to have instead: the same kind of ingredient (another oil, cheese, fish), the most used in dishes first. */
export function alternativesTo(food: Food, ok: (f: Food) => boolean, max = 8): { food: Food; name: string }[] {
  const group = groupOf(food), name = everydayName(food), meat = meatKind(food);
  const kindOf = (n: string) => KINDS.find((k) => k.test(n.replace(/\s*\(.*\)/, '')));
  const kind = kindOf(name);
  if (!kind && (group === 'other' || group === 'mixed')) return [];
  const same = kitchen().filter((x) => x.food.id !== food.id && x.name !== name && ((kind && kindOf(x.name) === kind) || groupOf(x.food) === group) && ok(x.food));
  // Cheese for cheese and milk for milk come before the rest of the dairy.
  return same.map((x, i) => ({ x, i, close: (kind && kindOf(x.name) === kind) || (meat && meatKind(x.food) === meat) ? 0 : 1 })).sort((a, b) => a.close - b.close || a.i - b.i).slice(0, max).map(({ x }) => ({ food: x.food, name: x.name }));
}
const KINDS = [/cheese|paneer/i, /sauce|tomato paste|salsa|ketchup|mayonnaise|mustard/i, /milk|kefir/i, /cream|yogurt/i, /\boil\b|^butter\b|^ghee|^lard/i, /rice/i, /noodle|pasta|spaghetti/i, /bread|bun|tortilla|chapati|bagel/i, /beans|lentils|peas/i, /nuts\b/i, /potato|yam|cassava|taro|plantain/i, /sugar|honey|syrup/i];

/** Change the whole plate's size: parts the person changed or added stay exactly as they set them. */
export const resize = (items: PlateItem[], ratio: number): PlateItem[] =>
  items.map((i) => (i.base == null || i.touched ? i : { ...i, grams: sizedGrams(i.food, i.base, i.unit, ratio) }));

/** Adds a food once: a second tap never doubles it. */
export const addOnce = (items: PlateItem[], add: PlateItem[]): PlateItem[] =>
  add.reduce((list, a) => (list.some((i) => i.food.id === a.food.id) ? list : [...list, a]), items);

const KIND_OF_ID = new Map<string, MeatKind>([...MEATS.flatMap((m) => m.ways.map((x) => [x.part.foodId, m.kind] as const)), ...(Object.entries(MEAT_DISHES) as [string, MeatKind][])]);
const KIND_WORDS: [MeatKind, RegExp][] = [
  ['chicken', /^(chicken|turkey|duck)\b/i], ['beef', /^(beef|veal|steak)\b/i], ['goat', /^goat (meat|,)|^goat$/i], ['lamb', /^(lamb|mutton)\b/i], ['pork', /^(pork|ham)\b/i], ['prawns', /^(shrimps?|prawns?|crustaceans)\b/i],
  ['fish', /^(fish|salmon|tilapia|tuna|mackerel|cod|catfish|sardines?)\b/i], ['tofu', /^tofu\b/i],
];
/** The meat, fish or tofu a part is, when it's a plain piece of it (not a mixed dish like butter chicken). */
export function meatKind(food: Pick<Food, 'id' | 'name' | 'source' | 'per100'>): MeatKind | undefined {
  const known = KIND_OF_ID.get(food.id);
  if (known) return known;
  if (food.source === 'recipe' || food.per100.protein < 8 || /\b(broth|stock|gravy|soup|sauce|fat|noodles?|rice|salad|sandwich|pie)\b/i.test(food.name)) return undefined;
  return KIND_WORDS.find(([, r]) => r.test(food.name))?.[0];
}

const STAPLE = /\b(rice|pasta|spaghetti|noodles?|potato(es)?|yams?|plantains?|fufu|banku|kenkey|ugali|couscous|cassava|atti[eé]k[eé]|injera|tortillas?|naan|chapati|roti|quinoa|bulgur|polenta|waakye|jollof|matoke|sweet potato)\b/i;
const NOT_STAPLE = /\b(pudding|cakes?|porridge|milk|cereal|crackers?|crisps?|chips|flour|bran|wine|vinegar|dessert|mango|muffins?|pancakes?|bread|soup)\b/i;
const HAS_MEAT = /\b(chicken|beef|steak|pork|ham|bacon|sausages?|lamb|goat|mutton|turkey|duck|fish|salmon|tuna|prawns?|shrimps?|seafood|meat|crab|tofu|oxtail|kebabs?)\b/i;
/** Which meats and fish to offer on this plate; none for a breakfast bowl, a dessert or a dish with its own meat. */
export function meatChoices(items: PlateItem[], profile: PlateProfile | undefined, ok: (food: Food) => boolean, find: (id: string) => Food | undefined): MeatChoice[] {
  if (profile?.meats === false) return [];
  const now = items.map((i) => meatKind(i.food)).find(Boolean);
  // A mixed grill has several on purpose: each is swapped or removed on its own.
  const served = profile ? profile.parts.flatMap((p) => find(p.foodId) ?? []) : items.map((i) => i.food);
  if (new Set(served.flatMap((f) => meatKind(f) ?? [])).size > 1) return [];
  if (!profile?.meats && !now && !items.some((i) => STAPLE.test(i.food.name) && !NOT_STAPLE.test(i.food.name))) return [];
  if (!now && items.some((i) => i.food.source === 'recipe' && HAS_MEAT.test(i.food.name))) return [];
  const kinds = [...(profile?.meats ?? EVERYDAY_MEATS)];
  if (now && !kinds.includes(now)) kinds.push(now);
  const list = kinds.flatMap((k) => { const m = MEATS.find((x) => x.kind === k)!; const ways = m.ways.filter((x) => { const f = find(x.part.foodId); return f && ok(f); }); return ways.length ? [{ ...m, ways }] : []; });
  // Someone who eats no meat still gets a choice.
  if (!list.some((m) => m.kind !== 'tofu')) { const b = MEATS.find((m) => m.kind === 'beans')!; if (b.ways.every((x) => { const f = find(x.part.foodId); return f && ok(f); })) list.push(b); }
  return list;
}

/** The piece put on the plate for a choice: the dish's own when it has one, else cooked the dish's usual way. */
export function meatPart(choice: MeatChoice, profile: PlateProfile | undefined, find: (id: string) => Food | undefined, ok: (food: Food) => boolean, way?: string): PlatePart {
  if (way) return choice.ways.find((x) => x.way === way)!.part;
  const own = profile?.parts.find((p) => { const f = find(p.foodId); return f && ok(f) && meatKind(f) === choice.kind; });
  return own ?? (choice.ways.find((x) => x.way === profile?.way) ?? choice.ways[0]).part;
}

/**
 * Puts the chosen meat where the plate's meat was (or after the first food when there was none), leaving every
 * other part as it is. null takes the meat off. A meat already on the plate is never doubled.
 */
export function chooseMeat(items: PlateItem[], next: PlateItem | null): PlateItem[] {
  if (!next) return items.filter((i) => !meatKind(i.food));
  const at = items.findIndex((i) => meatKind(i.food));
  if (at < 0) return addOnce([...items.slice(0, 1), next], items.slice(1));
  if (items.some((i, k) => k !== at && i.food.id === next.food.id)) return items.filter((_, k) => k !== at);
  return items.map((i, k) => (k === at ? { ...next, entryId: i.entryId } : i));
}

/** "½ cup", "2 tbsp", "2 eggs", "300 g". */
export function amountText(item: Pick<PlateItem, 'food' | 'unit' | 'grams'>): string {
  if (item.unit === 'g' || item.unit === 'ml' || !unitOf(item.food, item.unit)) return `${item.grams < 10 ? round1(item.grams) || '<0.1' : Math.round(item.grams)} g`;
  const q = item.grams / gramsPer(item.food, item.unit);
  let word = unitName(item.unit).toLowerCase().replace(/\btablespoons?\b/g, 'tbsp').replace(/\bteaspoons?\b/g, 'tsp').replace(/^cup\b.*$/, 'cup').replace(/^small\/regular /, '');
  if (groupOf(item.food) === 'eggs' && /^(large|medium|small)$/.test(word)) word = 'egg';
  if (word === 'fruit') word = 'whole';
  word = word.replace(/^piece\/slice$|^medium or regular slice$/, 'slice');
  if (q > 1.001 && word === 'patty') word = 'patties';
  return `${fmtQty(q)} ${q > 1.001 && /^((small|medium|large|thick) )?(egg|cup|fillet|spoon|cooking spoon|serving spoon|serving|portion|piece|slice|prawn|olive|chunk|cob|bowl|plate|thigh|drumstick|sausage|rasher|spear|pita)$/.test(word) ? `${word}s` : word}`;
}

/** The unit to show for an amount already logged: the one it was set in, or the profile's, else grams. */
export function unitFor(food: Food, saved: string | undefined, dish: string | undefined): string {
  const p = plateFor(dish);
  const want = saved ?? [...(p?.parts ?? []), ...(p?.sides ?? [])].find((x) => x.foodId === food.id)?.unit;
  return want && unitOf(food, want) ? want : 'g';
}

/** The same sums the diary uses, so the preview and the diary always agree. Nutrients no part has are null. */
export function plateTotals(items: Pick<PlateItem, 'food' | 'grams'>[]): { totals: Totals; known: Record<string, number | null> } {
  const list = items.map((i) => ({ food: i.food, foodId: i.food.id, grams: i.grams }) as unknown as LogEntry);
  const totals = sumEntries(list);
  return { totals, known: knownTotals(totals, list) };
}

/** Copies of plates are plates of their own: the parts stay together, apart from the original. */
export function freshPlates(): (ref: PlateRef | undefined) => PlateRef | undefined {
  const ids = new Map<string, string>();
  return (ref) => {
    if (!ref) return undefined;
    if (!ids.has(ref.id)) ids.set(ref.id, crypto.randomUUID());
    return { ...ref, id: ids.get(ref.id)! };
  };
}

export type DiaryBlock = { kind: 'food'; entry: LogEntry } | { kind: 'plate'; plate: PlateRef; entries: LogEntry[] };
/** One meal's foods with each plate gathered into one block, where its first part sits. */
export function diaryBlocks(list: LogEntry[]): DiaryBlock[] {
  const out: DiaryBlock[] = [];
  const at = new Map<string, Extract<DiaryBlock, { kind: 'plate' }>>();
  const size = (id: string) => list.filter((e) => e.plate?.id === id).length;
  for (const entry of list) {
    const ref = entry.plate;
    if (!ref || size(ref.id) < 2) { out.push({ kind: 'food', entry }); continue; }
    const seen = at.get(ref.id);
    if (seen) seen.entries.push(entry);
    else { const b = { kind: 'plate' as const, plate: ref, entries: [entry] }; at.set(ref.id, b); out.push(b); }
  }
  return out;
}

/** The same for planned food: a plate stays one block until its parts are answered one by one. */
export const planBlocks = (list: LogEntry[]): DiaryBlock[] =>
  diaryBlocks(list).flatMap((b): DiaryBlock[] => (b.kind === 'plate' && !b.entries.every((e) => e.planned && !e.skipped) ? b.entries.map((entry) => ({ kind: 'food', entry })) : [b]));
