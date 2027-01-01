/**
 * The filters for recipes and dishes, in one place: the recipe service turns them into its search, and the
 * dish list checks them here, so "High protein" means the same everywhere. Every limit is for one serving.
 */
export const LIMITS = { protein: 25, fibre: 8, carbs: 20, fat: 10, iron: 4.5 } as const;
export const NUTRITION: [string, string][] = [['high_protein', 'High protein'], ['high_fibre', 'High fibre'], ['low_carb', 'Low carb'], ['low_fat', 'Low fat'], ['high_iron', 'High iron']];
export const KCAL: [string, string][] = [['300', 'Under 300 kcal'], ['400', 'Under 400 kcal'], ['600', 'Under 600 kcal']];
export const TIME: [string, string][] = [['15', '15 min or less'], ['30', '30 min or less'], ['45', '45 min or less']];
/** Time at the stove or oven. "No cooking" needs no heat at all. */
export const COOK: [string, string][] = [['0', 'No cooking'], ['15', 'Cook 15 min or less'], ['30', 'Cook 30 min or less']];
/**
 * Cuisines, recognised by the dish's own name. An ingredient alone never counts: a bowl with Greek yogurt isn't
 * Greek and a salad with edamame isn't Japanese. Only cuisines with a real choice of recipes are offered.
 */
const CUISINE_WORDS: [string, string, string][] = [
  ['italian', 'Italian', String.raw`\b(italian|spaghetti|penne|linguine|fettuccine|tagliatelle|fusilli|rigatoni|farfalle|macaroni|orzo|pasta|lasagn[ea]|risotto|gnocchi|bolognese|carbonara|frittata|caprese|bruschetta|polenta|minestrone|focaccia|tiramisu|ravioli|pizza)\b`],
  ['mexican', 'Mexican', String.raw`\b(mexican|tacos?|burritos?|quesadillas?|enchiladas?|fajitas?|guacamole|tamales?|pozole|tostadas?|nachos|salsa verde|huevos rancheros|pico de gallo)\b`],
  ['chinese', 'Chinese', String.raw`\b(chinese|hoisin|chow mein|lo mein|kung pao|sweet and sour|szechuan|sichuan|wontons?|congee|char siu|egg drop)\b|\b(sesame chilli|black pepper)\b.*\bstir-fry\b`],
  ['indian', 'Indian', String.raw`\b(indian|korma|keema|masala|tikka|tandoori|biryani|dal|dhal|daal|paneer|naan|samosas?|chana|aloo|saag|raita|lassi|pakoras?|chapati|sylheti|bengali|tomato curry)\b`],
  ['middle-eastern', 'Middle Eastern', String.raw`\b(middle eastern|lebanese|turkish|persian|hummus|falafel|shawarma|tabbouleh|fattoush|shakshuka|za.?atar|kofta|kebabs?|labneh|baklava|dolma)\b`],
  ['mediterranean', 'Greek & Mediterranean', String.raw`\b(mediterranean|greek salad|greek lemon|greek chicken|tzatziki|souvlaki|gyros?|moussaka|spanakopita|pastitsio|paella|gazpacho|spanish)\b`],
  ['southeast-asian', 'Southeast Asian', String.raw`\b(thai|vietnamese|filipino|indonesian|malaysian|satay|laksa|rendang|pad thai|pho|sambal|nasi|adobo|sinigang|pancit|lumpia|coconut curry|sopas)\b`],
  ['japanese', 'Japanese', String.raw`\b(japanese|teriyaki|teriyaki-style|sushi|sashimi|ramen|miso|udon|soba|katsu|tempura|onigiri|gyoza|okonomiyaki|donburi)\b`],
  ['american', 'American', String.raw`\b(american|cajun|bbq|barbecue|burgers?|buffalo|cornbread|grits|gumbo|jambalaya|chowder|sloppy joes?|mac and cheese|cobb|meatloaf|pancakes)\b`],
  ['british', 'British & Irish', String.raw`\b(british|english|irish|scottish|welsh|shepherd.?s pie|cottage pie|scones?|crumble|crumpets?|trifle|leek and potato)\b`],
  ['african', 'African', String.raw`\b(african|nigerian|ghanaian|ethiopian|moroccan|egyptian|kenyan|jollof|egusi|suya|injera|tagine|harissa|chermoula|ugali|fufu|berbere|wat|peri.peri|piri.piri|bobotie|mandazi|chakalaka)\b`],
];
export const CUISINE: [string, string][] = CUISINE_WORDS.map(([k, l]) => [k, l]);
export const cuisinePattern = (k: string) => CUISINE_WORDS.find(([x]) => x === k)?.[2] ?? '';
/** How hard a recipe is: simple steps, a few things at once, or real technique. */
export const LEVELS: [string, string][] = [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']];
export const DIETS: [string, string][] = [['vegetarian', 'Vegetarian'], ['vegan', 'Vegan'], ['pescatarian', 'Pescatarian']];
/** Shown as "No dairy": judged from the ingredients listed, never a promise that something is allergy-safe. */
export const WITHOUT: [string, string][] = [['Dairy', 'No dairy'], ['Gluten', 'No gluten'], ['Tree nuts', 'No tree nuts'], ['Peanuts', 'No peanuts'], ['Eggs', 'No eggs'], ['Soy', 'No soy'], ['Pork', 'No pork']];
export const SORTS: [string, string][] = [['', 'Recommended'], ['protein', 'Most protein'], ['kcal', 'Fewest calories'], ['time', 'Quickest']];
export const LIMITS_NOTE = `For one serving: high protein is ${LIMITS.protein} g or more, high fibre ${LIMITS.fibre} g or more, low carb ${LIMITS.carbs} g or less, low fat ${LIMITS.fat} g or less, high iron ${LIMITS.iron} mg or more.`;

export interface RecipeFilters { meal: string; nutrition: string[]; kcal: string; time: string; cook: string; cuisine: string; level: string; diet: string; without: string[]; sort: string }
export const NO_FILTERS: RecipeFilters = { meal: '', nutrition: [], kcal: '', time: '', cook: '', cuisine: '', level: '', diet: '', without: [], sort: '' };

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
  for (const [k, v] of Object.entries({ meal: f.meal, nutrition: [...f.nutrition].sort().join(','), kcal: f.kcal, time: f.time, cook: f.cook, cuisine: f.cuisine, level: f.level, diet: f.diet, without: without.join(','), sort: f.sort })) if (v) p.set(k, v);
  return p;
}
