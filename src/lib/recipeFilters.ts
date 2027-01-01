/**
 * The filters for recipes and dishes, in one place: the recipe service turns them into its search, and the
 * dish list checks them here, so "High protein" means the same everywhere. Every limit is for one serving.
 */
export const LIMITS = { protein: 25, fibre: 8, carbs: 20, fat: 10, iron: 4.5 } as const;
export const NUTRITION: [string, string][] = [['high_protein', 'High protein'], ['high_fibre', 'High fibre'], ['low_carb', 'Low carb'], ['low_fat', 'Low fat'], ['high_iron', 'High iron']];
export const KCAL: [string, string][] = [['300', 'Under 300 kcal'], ['400', 'Under 400 kcal'], ['600', 'Under 600 kcal']];
export const TIME: [string, string][] = [['15', '15 min or less'], ['30', '30 min or less'], ['45', '45 min or less']];
/** How hard a recipe is: simple steps, a few things at once, or real technique. */
export const LEVELS: [string, string][] = [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']];
export const DIETS: [string, string][] = [['vegetarian', 'Vegetarian'], ['vegan', 'Vegan'], ['pescatarian', 'Pescatarian']];
/** Shown as "No dairy": judged from the ingredients listed, never a promise that something is allergy-safe. */
export const WITHOUT: [string, string][] = [['Dairy', 'No dairy'], ['Gluten', 'No gluten'], ['Tree nuts', 'No tree nuts'], ['Peanuts', 'No peanuts'], ['Eggs', 'No eggs'], ['Soy', 'No soy'], ['Pork', 'No pork']];
export const SORTS: [string, string][] = [['', 'Recommended'], ['protein', 'Most protein'], ['kcal', 'Fewest calories'], ['time', 'Quickest']];
export const LIMITS_NOTE = `For one serving: high protein is ${LIMITS.protein} g or more, high fibre ${LIMITS.fibre} g or more, low carb ${LIMITS.carbs} g or less, low fat ${LIMITS.fat} g or less, high iron ${LIMITS.iron} mg or more.`;

export interface RecipeFilters { meal: string; nutrition: string[]; kcal: string; time: string; level: string; diet: string; without: string[]; sort: string }
export const NO_FILTERS: RecipeFilters = { meal: '', nutrition: [], kcal: '', time: '', level: '', diet: '', without: [], sort: '' };

export interface Serving { kcal?: number | null; protein?: number | null; carbs?: number | null; fat?: number | null; fiber?: number | null; iron?: number | null }
/** Whether one serving fits. A number we don't have never counts as low or high. */
export function fitsNutrition(s: Serving, nutrition: string[], kcal = ''): boolean {
  const has = (v: number | null | undefined, ok: (x: number) => boolean) => v != null && Number.isFinite(v) && ok(v);
  const rule: Record<string, () => boolean> = {
    high_protein: () => has(s.protein, (v) => v >= LIMITS.protein), high_fibre: () => has(s.fiber, (v) => v >= LIMITS.fibre), low_carb: () => has(s.carbs, (v) => v <= LIMITS.carbs),
    low_fat: () => has(s.fat, (v) => v <= LIMITS.fat), high_iron: () => has(s.iron, (v) => v >= LIMITS.iron),
  };
  return nutrition.every((n) => rule[n]?.() ?? true) && (!kcal || has(s.kcal, (v) => v < Number(kcal)));
}

/** The person's own way of eating as a filter choice ("plant-based" is vegan; no restrictions is none). */
export const dietFilter = (diet?: string): string => (!diet || diet === 'all' || diet === 'flexitarian' ? '' : diet === 'plant-based' ? 'vegan' : diet);

/** Filters as a web address query, leaving out what isn't set. `avoid` is the person's own avoid list. */
export function filterQuery(f: RecipeFilters, avoid: string[] = []): URLSearchParams {
  const p = new URLSearchParams(), without = [...new Set([...f.without, ...avoid])].sort();
  for (const [k, v] of Object.entries({ meal: f.meal, nutrition: [...f.nutrition].sort().join(','), kcal: f.kcal, time: f.time, level: f.level, diet: f.diet, without: without.join(','), sort: f.sort })) if (v) p.set(k, v);
  return p;
}
