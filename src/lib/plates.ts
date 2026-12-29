/**
 * "Build your plate": a dish opened as its separate parts. All pure functions, shared by the plate
 * builder, the diary and saved meals. Every total is the sum of the parts, using the diary's own maths.
 */
import { PLATES, type PlatePart, type PlateProfile } from '@/data/plates';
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

/** "½ cup", "2 tbsp", "2 eggs", "300 g". */
export function amountText(item: Pick<PlateItem, 'food' | 'unit' | 'grams'>): string {
  if (item.unit === 'g' || item.unit === 'ml' || !unitOf(item.food, item.unit)) return `${Math.round(item.grams)} g`;
  const q = item.grams / gramsPer(item.food, item.unit);
  let word = unitName(item.unit).toLowerCase().replace(/\btablespoons?\b/g, 'tbsp').replace(/\bteaspoons?\b/g, 'tsp').replace(/^cup\b.*$/, 'cup').replace(/^small\/regular /, '');
  if (groupOf(item.food) === 'eggs' && /^(large|medium|small)$/.test(word)) word = 'egg';
  if (word === 'fruit') word = 'whole';
  return `${fmtQty(q)} ${q > 1.001 && /^(egg|cup|fillet|spoon|cooking spoon|serving|portion|piece|slice)$/.test(word) ? `${word}s` : word}`;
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
