/**
 * Deterministic nutrition maths. Everything here is a pure function of
 * source data (per-100 g values) and the weight the user entered.
 * No estimation, no AI — keep suggestions elsewhere.
 */
import type { LogEntry, Per100, Profile } from './types';
import { ALL_KEYS, type ExtraKey } from './nutrients';
import { valueOf } from './nutrientDetails';

export const round1 = (n: number) => Math.round(n * 10) / 10;

/** Scale a per-100 g value to a weight in grams. null stays null. */
export function scale(per100: number | null, grams: number): number | null {
  if (per100 == null || !Number.isFinite(grams) || grams <= 0) return per100 == null ? null : 0;
  return (per100 * grams) / 100;
}

type Summed = 'kcal' | 'fat' | 'carbs' | 'fiber' | ExtraKey;
const SUMMED: Summed[] = ['kcal', 'fat', 'carbs', 'fiber', ...ALL_KEYS];

/** The most one food can weigh in one go (10 kg). A slip like 99999999 g must never reach the diary. */
export const MAX_GRAMS = 10000;
export const safeGrams = (g: number): number => (Number.isFinite(g) ? Math.min(MAX_GRAMS, Math.max(0, g)) : 0);

export type Totals = { protein: number } & Record<Summed, number> & {
  /** True when at least one entry lacked a value for that nutrient, so the total is a lower bound. */
  incomplete: Record<Summed, boolean>;
  /** How many of the counted foods had a value, and how many foods were counted. */
  known: Partial<Record<Summed, number>>;
  foods: number;
};

export function nutrientsFor(per100: Per100, grams: number) {
  return {
    protein: scale(per100.protein, grams) ?? 0,
    kcal: scale(per100.kcal, grams),
    fat: scale(per100.fat, grams),
    carbs: scale(per100.carbs, grams),
    fiber: scale(per100.fiber, grams),
  };
}

export function sumEntries(entries: LogEntry[]): Totals {
  const t = { protein: 0, incomplete: {}, known: {}, foods: 0 } as unknown as Totals;
  for (const k of SUMMED) { t[k] = 0; t.incomplete[k] = false; }
  for (const e of entries) {
    if (e.planned || e.foodId === 'photo-only') continue; // planned for later, or a photo-diary entry with no numbers
    t.foods++;
    t.protein += scale(e.food.per100.protein, e.grams) ?? 0;
    for (const k of SUMMED) {
      const v = scale(valueOf({ id: e.foodId, per100: e.food.per100, sourceNote: e.food.sourceNote }, k), e.grams);
      if (v == null) { t.incomplete[k] = true; continue; }
      t.known[k] = (t.known[k] ?? 0) + 1;
      // Calories are rounded per food, exactly as each row shows them, so the day total always equals the sum of the rows.
      t[k] += k === 'kcal' ? Math.round(v) : v;
    }
  }
  return t;
}

/** Nutrients that no counted food in the list has a value for: show "no data" for these, never 0. */
export function missingAll(entries: LogEntry[]): Set<string> {
  const counted = entries.filter((e) => !e.planned && e.foodId !== 'photo-only');
  const out = new Set<string>();
  if (!counted.length) return out;
  for (const k of SUMMED) if (counted.every((e) => valueOf({ id: e.foodId, per100: e.food.per100, sourceNote: e.food.sourceNote }, k) == null)) out.add(k);
  return out;
}

/** Totals with nutrients nobody has data for set to null (so lists can say "no data"). */
export function knownTotals(t: Totals, entries: LogEntry[]): Record<string, number | null> {
  const none = missingAll(entries);
  return Object.fromEntries(Object.entries(t).filter(([k]) => k !== 'incomplete' && k !== 'known' && k !== 'foods').map(([k, v]) => [k, none.has(k) ? null : (v as number)]));
}

/** One nutrient for a weight, or null when the source has no value. */
export const amountOf = (per100: Per100, key: keyof Per100, grams: number) => scale(per100[key] ?? null, grams);

/** Daily protein goal in grams for a profile. */
export function dailyGoal(p: Pick<Profile, 'goalMode' | 'goalGrams' | 'gramsPerKg' | 'bodyWeightKg'>): number {
  if (p.goalMode === 'perKg' && p.bodyWeightKg && p.gramsPerKg > 0) {
    return Math.round(p.bodyWeightKg * p.gramsPerKg);
  }
  return Math.max(0, Math.round(p.goalGrams || 0));
}

/** Grams of a food needed to supply `proteinG` grams of protein. */
export function gramsForProtein(per100Protein: number, proteinG: number): number | null {
  if (per100Protein <= 0 || proteinG <= 0) return null;
  return Math.ceil((proteinG / per100Protein) * 100);
}

export const KG_PER_LB = 0.45359237;
export const toKg = (v: number, unit: 'kg' | 'lb') => (unit === 'kg' ? v : v * KG_PER_LB);
export const fromKg = (kg: number, unit: 'kg' | 'lb') => (unit === 'kg' ? kg : kg / KG_PER_LB);

const ALCOHOLIC = /\b(beer|lager|stout|ale|cider|wine|champagne|prosecco|vodka|gin|rum|whisk(?:e)?y|scotch|brandy|cognac|tequila|liqueur|spirits?|alcoholic|martini|cocktail|sherry|port|sake|palm wine|ogogoro|burukutu|pito|schnapps|margarita|mojito|daiquiri|liqueurs?|malt liquor|black russian|bloody mary|irish coffee|mirin|vanilla (bean )?extract|sangria|cosmopolitan|manhattan|screwdriver|gimlet|mai tai|tom collins|whiskey sour|mudslide|kahlua|amaretto|eggnog with alcohol|creme de menthe|grasshopper|white russian|long island|tom and jerry|hot toddy|mint julep|piña colada|pina colada|sake|soju|shochu|ouzo|absinthe|cognac|armagnac|pimms|alcopop|hard lemonade|hard seltzer|wine cooler|cape cod|coffee, irish)\b/i;

/**
 * Alcohol per 100 g for alcoholic drinks, worked out from the calories the table gives
 * (7 kcal per gram of alcohol after protein, carbs and fat). The tables don't list it, so the
 * calories from alcohol would otherwise look unexplained. Null for anything else.
 */
export function alcoholPer100(name: string, per100: Per100, category?: string): number | null {
  const drink = ALCOHOLIC.test(name) || /^(Beer|Wine|Liquor and cocktails|Alcoholic beverages)/.test(category ?? '');
  if (!drink || /\b(non-?alcoholic|alcohol[- ]free|0\.0%?|dealcoholi[sz]ed|vinegar|cooking wine|sauce|cake|chocolate)\b/i.test(name) || per100.kcal == null) return null;
  const rest = (per100.kcal - 4 * per100.protein - 4 * (per100.carbs ?? 0) - 9 * (per100.fat ?? 0)) / 7;
  return rest > 0.5 ? Math.round(rest * 10) / 10 : null;
}
