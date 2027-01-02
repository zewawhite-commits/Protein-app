/**
 * What someone told Coach they ate, as foods with amounts they can change. A meal people put together themselves (a seafood
 * boil, a poke bowl) is the foods they listed, never a standard plate; each amount says whether it was weighed or is a usual size.
 */
import { PLATES, type PlatePart } from '@/data/plates';
import { gramsFor, isBoil, parseSaid, type SaidFood } from './describe';
import { partFood } from './dishParts';
import { splitName } from './foods';
import { servingOf } from './plantProtein';
import { everydayName, ingredientParts, withoutParts } from './plates';
import { askShells, edibleGrams, shellInfo, type ShellId } from './shells';
import type { CustomFood, Food, LogEntry } from './types';
import { foodsFor } from './voiceMeal';

export const BOIL_DISH = 'recipe:r198';
export interface MealRow {
  key: string; said: string; food: Food | null;
  /** Nothing matched for certain: the closest foods, to pick from. */
  options?: Food[];
  /** The number as given or typed; with shells on it isn't what was eaten (see eatenGrams). */
  grams: number;
  /** A usual size, not a weight the person gave. */
  usual?: boolean;
  shell?: ShellId;
  /** Given as a weight that may include the shells. */
  askShell?: boolean;
  without?: string[];
  /** A short name for a part picked from the list. */
  name?: string;
}
export interface CoachMeal { /** A meal of their own ("Seafood boil"), logged as one. */ name?: string; /** Nothing was listed yet: ask what was in it. */ pick?: boolean; rows: MealRow[] }

const WEIGHT = /^(g|gram|kg|kilo|kilogram|oz|ounce|lb|pound|ml|millilit(er|re)|l|lit(er|re))$/;
const cap = (s: string) => s.replace(/^\p{Ll}/u, (c) => c.toUpperCase());
/** Weight of one of something people count ("two eggs"), or null when the record has no such piece. */
function perItem(food: Food): number | null {
  const ps = food.portions ?? [];
  const counted = ps.find((p) => /\((\d+)\)/.test(p.label) && !/small|large/i.test(p.label)) ?? ps.find((p) => /\((\d+)\)/.test(p.label));
  if (counted) return counted.grams / Number(/\((\d+)\)/.exec(counted.label)![1]);
  const one = ps.find((p) => /^1 (medium|large|whole|piece|egg|slice|fruit|item)\b/i.test(p.label)) ?? ps.find((p) => /^1 [a-z]/i.test(p.label) && !/cup|tbsp|tsp|oz|serving|portion|plate|bowl/i.test(p.label));
  return one?.grams ?? null;
}
function amountOf(p: SaidFood, food: Food): { grams: number; usual?: boolean } {
  const g = gramsFor(food, p.qty, p.unit, p.size)?.grams, one = g == null && p.qty && !p.unit ? perItem(food) : null;
  const grams = Math.round(g ?? (one ? one * p.qty! : servingOf(food).grams));
  return p.qty != null && WEIGHT.test(p.unit ?? '') ? { grams } : { grams, usual: true };
}

export function readMeal(text: string, custom: CustomFood[], entries: LogEntry[] = []): CoachMeal {
  const said = parseSaid(text).slice(0, 20);
  const own = said.find((s) => s.partOf && !/smoothie|shake|parfait/.test(s.partOf))?.partOf;
  if (said.length === 1 && isBoil(said[0].text) && !WEIGHT.test(said[0].unit ?? '')) return { name: cap(said[0].text), pick: true, rows: [] };
  const ctx = { custom, entries, cache: new Map() };
  const rows = said.map((p, i): MealRow => {
    const { options, unsure } = foodsFor(p, ctx);
    const row: MealRow = { key: `${i}-${p.text}`, said: p.text, food: null, grams: 0, ...(p.without && { without: p.without }), ...(p.shell && { shell: p.shell }) };
    if (!options.length) return row;
    if (unsure) return { ...row, options: options.slice(0, 4), ...amountOf(p, options[0]) };
    return { ...row, food: options[0], ...amountOf(p, options[0]), ...(askShells(options[0], p) && { askShell: true }) };
  });
  return { ...(own && { name: cap(own) }), rows };
}
/** One of the closest foods was the right one: it keeps the weight that was said, or takes its own usual size. */
export const pickFood = (r: MealRow, food: Food): MealRow => ({ ...r, food, options: undefined, ...(r.usual && { grams: Math.round(servingOf(food).grams) }) });

/** Ready to count: a known food, an amount, and no open question about shells. */
export const counts = (r: MealRow): boolean => !!r.food && r.grams > 0 && !(r.askShell && !r.shell) && edibleGrams(r.food, r.grams, r.shell) != null;
export const eatenGrams = (r: MealRow): number => edibleGrams(r.food, r.grams, r.shell) ?? 0;
/** The foods to log for a row; "pasta without cheese" is that dish's other ingredients. */
export const foodsOf = (r: MealRow): { food: Food; grams: number; name: string; unit: string }[] => {
  const grams = eatenGrams(r);
  return (r.without && r.food && withoutParts(r.food, grams, r.without)) || [{ food: r.food!, grams, name: rowName(r), unit: 'g' }];
};
const plain = (id: string) => boilParts().find((p) => p.foodId === id)?.name.replace(/, peeled$| (tail )?meat$/, '');
export const rowName = (r: MealRow): string => r.name ?? (r.food && plain(r.food.id)) ?? (!r.food ? cap(r.said) : r.food.source === 'recipe' || r.food.source === 'custom' ? splitName(r.food.name).title : everydayName(r.food).replace(/, no added fat$/i, ''));

const CORE: [keyof Food['per100'], string][] = [['kcal', 'calories'], ['protein', 'protein'], ['carbs', 'carbs'], ['fat', 'fat'], ['fiber', 'fibre']];
export function mealSums(rows: MealRow[]) {
  const foods = rows.filter(counts).flatMap(foodsOf);
  const sum = (k: keyof Food['per100']) => foods.reduce((t, f) => t + (((f.food.per100[k] as number | null) ?? 0) * f.grams) / 100, 0);
  return { foods, kcal: sum('kcal'), protein: sum('protein'), carbs: sum('carbs'), fat: sum('fat'), fiber: sum('fiber') };
}
/** In plain words: which amounts are usual sizes, what was worked out from a recipe, and which figures nobody has. */
export function mealNotes(rows: MealRow[]): string[] {
  const ok = rows.filter(counts), list = (x: string[]) => (x.length > 1 ? `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}` : x[0]);
  const low = (r: MealRow) => rowName(r).replace(/^\p{Lu}(?=\p{Ll})/u, (c) => c.toLowerCase());
  const usual = ok.filter((r) => r.usual).map(low), made = ok.filter((r) => r.food!.source === 'recipe' && (ingredientParts(r.food!, 100)?.length ?? 2) > 1).map(low), shells = ok.filter((r) => r.shell && r.shell !== 'meat').map(low);
  const gaps = CORE.flatMap(([k, label]) => { const who = ok.filter((r) => r.food!.per100[k] == null && !(k === 'fiber' && (r.food!.per100.carbs ?? 9) < 2)).map(low); return who.length ? [`No ${label} figure for ${list(who)}, so that total may be low.`] : []; });
  return [
    ...(usual.length ? [`Usual size, not weighed: ${list(usual)}.`] : []),
    ...(shells.length ? [`Meat worked out from the weight with shells: ${list(shells)}.`] : []),
    ...(made.length ? [`Worked out from a recipe: ${list(made)}.`] : []),
    ...gaps,
  ];
}

/** What people put in a seafood boil, to tap. Starting amounts are usual sizes, shown as such. */
export const boilParts = (): PlatePart[] => { const p = PLATES.find((x) => x.dish === BOIL_DISH)!; return [...p.parts, ...p.sides]; };
export function partRow(p: PlatePart): MealRow | null {
  const food = partFood(p.foodId);
  return food ? { key: `part-${p.foodId}`, said: p.name, name: p.name, food, grams: p.grams, usual: true } : null;
}
export { shellInfo };

/** A list of weighed foods, or "work out my seafood boil: …": a meal to add up, even when nobody said "I ate". */
export const listsMeal = (text: string): boolean => {
  if (/\b(recipe|cook|make me|suggest|ideas?|plan|should i|instead of|grocery|shopping)\b/i.test(text)) return false;
  const amounts = text.match(/\b(\d+(?:[.,]\d+)?|one|two|three|four|five|six|half)\s*(?:g|grams?|kg|oz|lbs?|ml|cups?|tbsps?|tablespoons?|tsps?|large|medium|small|boiled|fried|corn|eggs?|slices?|pieces?)\b/gi)?.length ?? 0;
  return amounts >= 3 || (amounts >= 2 && /\b(calories|kcal|nutrition|macros|work out|calculate|count|add up)\b/i.test(text));
};
