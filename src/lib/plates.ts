/**
 * "Build your plate": a dish opened as its separate parts. All pure functions, shared by the plate
 * builder, the diary and saved meals. Every total is the sum of the parts, using the diary's own maths.
 */
import { EVERYDAY_MEATS, MEATS, MEAT_DISHES, PLATES, type MeatChoice, type MeatKind, type PlatePart, type PlateProfile } from '@/data/plates';
import { dishProfile } from './dishParts';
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
  /** The diary entry this part came from, when changing a logged plate. */
  entryId?: string;
}

export const plateFor = (dish: string | undefined | null): PlateProfile | undefined => (dish ? PLATES.find((p) => p.dish === dish) ?? dishProfile(dish) : undefined);
export { partFood } from './dishParts';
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
  const per = gramsPer(item.food, item.unit), step = stepOf(item.food, item.unit);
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
  if (item.unit === 'g' || item.unit === 'ml' || !unitOf(item.food, item.unit)) return `${Math.round(item.grams)} g`;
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
