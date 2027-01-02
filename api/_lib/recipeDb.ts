/**
 * Recipes with full steps from the food database: our own collection (recipe:nutivili) and the Wikibooks
 * Cookbook (recipe:wikibooks, CC BY-SA 4.0). Served at /api/recipes (vercel.json rewrite to api/photos).
 *
 *   GET /api/recipes?meal=dinner&q=salmon&page=1  → { recipes: RecipeCard[], hasMore }
 *   GET /api/recipes?id=nutivili:123              → { recipe: RecipeFull }
 */
import { foodDb, searchKey, type Query } from './foodDb.js';
import { allergenPattern } from '../../src/lib/allergens.js';
import { DIET_WORDS } from '../../src/lib/goals.js';
import { COOKS, WAITING } from '../../src/lib/recipeFacts.js';
import { COOK, CUISINE, KCAL, LIMITS, NO_FILTERS, SORTS, LEVELS, TIME, cuisinePattern, type RecipeFilters } from '../../src/lib/recipeFilters.js';

export const MEALS = ['breakfast', 'lunch', 'dinner', 'snack', 'starter', 'dessert', 'drink'] as const;
/** One serving's value of a per-100 g column. */
const serving = (col: string) => `(${col} * f.serving_size_g / 100)`;
/** Fibre in one serving. When an ingredient has no fibre value the total is unknown, but what the others add up to is a safe minimum. */
const FIBRE = `COALESCE(${serving('f.fiber_100g')}, (SELECT sum((i->>'grams')::numeric * (i#>>'{per100,fiber}')::numeric) FROM jsonb_array_elements(d.ingredients) i) / 100 * f.serving_size_g / NULLIF(d.total_weight_g, 0))`;
const NUTRITION_SQL: Record<string, string> = {
  high_protein: `${serving('f.protein_100g')} >= ${LIMITS.protein}`, low_carb: `${serving('f.carbs_100g')} <= ${LIMITS.carbs}`, low_fat: `${serving('f.fat_100g')} <= ${LIMITS.fat}`,
  high_iron: `${serving("(d.nutrients->>'iron')::numeric")} >= ${LIMITS.iron}`, high_fibre: `${FIBRE} >= ${LIMITS.fibre}`,
};
/** Our own recipes are marked 1 to 3; the collected ones 1 to 5, where 1 and 2 are both easy. One with no mark is in no group. */
const LEVEL_SQL = "(CASE WHEN d.difficulty IS NULL THEN NULL WHEN f.source = 'recipe:wikibooks' THEN (CASE WHEN d.difficulty <= 2 THEN 'easy' WHEN d.difficulty = 3 THEN 'medium' ELSE 'hard' END) WHEN d.difficulty <= 1 THEN 'easy' WHEN d.difficulty = 2 THEN 'medium' ELSE 'hard' END)";
/** Cooking minutes, as timeSplit counts them: the steps' own minutes without waiting. Null when no step says. */
const pgWords = (source: string) => source.replace(/\\b/g, '\\y').replace(/'/g, "''");
const COOK_MIN = `(SELECT sum((s->>'minutes')::numeric) FROM jsonb_array_elements(d.instructions) s WHERE jsonb_typeof(s) = 'object' AND s ? 'minutes' AND s->>'text' !~* '${pgWords(WAITING)}')`;
const NO_COOK = `NOT EXISTS (SELECT 1 FROM jsonb_array_elements(d.instructions) s WHERE s ? 'heat' OR s ? 'oven_c' OR s ? 'minutes' OR COALESCE(s->>'text', s #>> '{}') ~* '${pgWords(COOKS)}')`;
/** Some collected recipes don't say how many they serve, so a whole cake is down as one serving. Those never count as "high protein" and sort last. */
export const WHOLE_G = 700;
const BELIEVABLE = `(f.serving_size_g <= CASE WHEN COALESCE(d.servings, 1) = 1 THEN ${WHOLE_G} ELSE 1000 END AND ${serving('f.kcal_100g')} <= 1500)`;
const SORT_SQL: Record<string, string> = { protein: `${BELIEVABLE} DESC NULLS LAST, ${serving('f.protein_100g')} DESC NULLS LAST, f.id`, kcal: `${BELIEVABLE} DESC NULLS LAST, ${serving('f.kcal_100g')} ASC NULLS LAST, f.id`, time: 'd.prep_minutes ASC NULLS LAST, f.id' };
/** What the dish is made of as its cook wrote it, and the matched food names too (an allergy check would rather warn once too often). */
const MADE_OF = "SELECT string_agg(i->>'text', '; ') AS made, COALESCE(string_agg(i->>'food', '; '), '') AS matched, f.name || '; ' || string_agg(COALESCE(i->>'text', '') || '; ' || COALESCE(i->>'food', ''), '; ') AS all_of FROM jsonb_array_elements(d.ingredients) i";
/** The app's own word lists in Postgres spelling. */
const pg = (source: string) => source.replace(/\\b/g, '\\y');

/** Filters from the address: only known names and plain words get through, and every pattern goes in as a parameter. */
export function readFilters(p: URLSearchParams): RecipeFilters {
  const list = (k: string) => (p.get(k) ?? '').split(',').map((x) => x.trim()).filter(Boolean), known = (o: [string, string][], v: string | null) => (v && o.some(([k]) => k === v) ? v : '');
  const f: RecipeFilters = {
    meal: p.get('meal') ?? '', nutrition: list('nutrition').filter((n) => n in NUTRITION_SQL), kcal: known(KCAL, p.get('kcal')), time: known(TIME, p.get('time')), level: known(LEVELS, p.get('level')), cook: known(COOK, p.get('cook')), cuisine: known(CUISINE, p.get('cuisine')),
    diet: ['vegetarian', 'vegan', 'pescatarian', 'lacto-vegetarian', 'ovo-vegetarian', 'jain'].includes(p.get('diet') ?? '') ? p.get('diet')! : '',
    without: [...new Set(list('without'))].filter((w) => w.length > 1 && w.length <= 30 && /^[\p{L}\p{N} '’-]+$/u.test(w)).slice(0, 20), sort: known(SORTS, p.get('sort')),
  };
  // Older copies of the app ask for a ready-made collection.
  const old = p.get('collection');
  if (old === 'high_protein') f.nutrition.push('high_protein'); else if (old === 'quick') f.time = '15'; else if (old === 'low_calorie') f.kcal = '400'; else if (old === 'vegetarian') f.diet = 'vegetarian';
  return f;
}

/** `quick` filters read a number from the row; `deep` ones read the ingredient list, so they run last and only on as many rows as needed. */
function filterSql(f: RecipeFilters, params: unknown[]): { quick: string[]; deep: string[] } {
  const add = (v: unknown) => { params.push(v); return `$${params.length}`; }, quick: string[] = [], deep: string[] = [];
  if ((MEALS as readonly string[]).includes(f.meal)) quick.push(`f.meal_type = ${add(f.meal)}::meal_type`);
  for (const n of f.nutrition) (n === 'high_fibre' ? deep : quick).push(NUTRITION_SQL[n]);
  if (f.nutrition.length) quick.push(BELIEVABLE);
  if (f.kcal) quick.push(`${serving('f.kcal_100g')} < ${Number(f.kcal)}`);
  if (f.time) quick.push(`d.prep_minutes <= ${Number(f.time)}`);
  if (f.level) quick.push(`${LEVEL_SQL} = ${add(f.level)}`);
  if (f.cuisine) quick.push(`f.name ~* ${add(pg(cuisinePattern(f.cuisine)))}`);
  if (f.cook) deep.push(f.cook === '0' ? NO_COOK : `${COOK_MIN} <= ${Number(f.cook)}`);
  if (f.diet) {
    // As in fitsDiet: "Vegan tigelle" is judged by what's in it, not by the dish it's named after.
    // Meat and fish are also looked for in the matched food ("flank" is "Beef, flank, steak").
    const alike = add(pg(DIET_WORDS.PLANT_ALIKE.source)), everything = "m.made || '; ' || m.matched";
    const no = (re: RegExp, of = 'm.made') => deep.push(`regexp_replace(CASE WHEN f.name ~* '^(vegan|vegetarian)\\y' THEN '' ELSE f.name END || '; ' || COALESCE(${of}, ''), ${alike}, ' ', 'gi') !~* ${add(pg(re.source))}`);
    no(DIET_WORDS.MEAT, everything);
    if (f.diet !== 'pescatarian') no(DIET_WORDS.FISH, everything);
    if (f.diet === 'vegan') no(DIET_WORDS.ANIMAL);
    if (f.diet === 'lacto-vegetarian') no(DIET_WORDS.EGG);
    if (f.diet === 'jain') { no(DIET_WORDS.EGG); no(DIET_WORDS.JAIN, everything); }
    if (f.diet === 'ovo-vegetarian') no(DIET_WORDS.DAIRY);
  }
  for (const w of f.without) {
    const { hit, skip } = allergenPattern(w);
    deep.push(`${skip ? `regexp_replace(COALESCE(m.all_of, f.name), ${add(pg(skip))}, ' ', 'gi')` : 'COALESCE(m.all_of, f.name)'} !~* ${add(pg(hit))}`);
  }
  return { quick, deep };
}
const SOURCES = ['nutivili', 'wikibooks'];

export interface RecipeCard {
  id: string; name: string; meal: string; minutes: number | null; servings: number | null;
  kcal: number | null; protein: number | null; carbs?: number | null; fiber?: number | null; /** The fibre is at least this much: an ingredient has no value for it. */ fiberMin?: boolean;
  /** The recipe doesn't say how many it serves, so the numbers are for all of it. */ whole?: boolean;
  /** easy, medium or hard; missing when nobody rated it. */ level?: string | null; image: string | null; plus: boolean; source: string;
}
/** One ingredient: its weight and, when it was matched to a USDA food, that food's values per 100 g. */
export interface Ingredient { text: string; grams: number | null; food?: string; per100?: Macros & Partial<Record<(typeof EXTRA)[number], number | null>> }
export interface Macros { kcal: number | null; protein: number | null; carbs: number | null; fat: number | null; fiber: number | null }
/** Extra nutrients a recipe may carry (same names and units as the app: g, mg or µg per 100 g).
 * Same order as EXTRA_NUTR in pipeline/etl_worldwide.py: each ingredient's "more" list follows it. */
export const EXTRA = ['sugar', 'satFat', 'monoFat', 'polyFat', 'transFat', 'cholesterol', 'sodium', 'potassium', 'calcium', 'iron', 'magnesium',
  'zinc', 'phosphorus', 'selenium', 'copper', 'manganese', 'vitA', 'vitC', 'vitD', 'vitE', 'vitK', 'thiamin', 'riboflavin', 'niacin',
  'pantothenic', 'vitB6', 'vitB12', 'folate'] as const;
export interface Step { text: string; minutes?: number; heat?: string; oven_c?: number }
export interface RecipeFull extends RecipeCard {
  servingGrams: number | null; totalGrams: number | null; difficulty: number | null;
  /** Per 100 g of the dish: the five main values, plus sugars, saturated fat, sodium, iron, vitamins… when every ingredient has them. */
  per100: { kcal: number | null; protein: number | null; carbs: number | null; fat: number | null; fiber: number | null } & Record<string, number | null>;
  ingredients: Ingredient[]; steps: Step[];
  imageCredit: string | null; sourceUrl: string | null; note: string | null;
}

const num = (v: string | null | undefined) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const r1 = (v: number) => Math.round(v * 10) / 10;

const CARD = `f.name, f.meal_type::text AS meal, f.source, f.source_id, f.kcal_100g, f.protein_100g, f.serving_size_g, f.image_url, f.is_plus,
  d.prep_minutes, d.servings, f.carbs_100g, f.fiber_100g, ${LEVEL_SQL} AS level`;

export function toCard(r: Record<string, string | null>): RecipeCard | null {
  const src = (r.source ?? '').replace(/^recipe:/, '');
  if (!SOURCES.includes(src) || !r.source_id || !r.name) return null;
  const g = num(r.serving_size_g);
  const per = (v: string | null) => { const x = num(v); return g != null && x != null ? (x * g) / 100 : null; };
  const kcal = per(r.kcal_100g);
  const protein = per(r.protein_100g);
  const one = (v: number | null) => (v == null ? null : r1(v));
  const servings = num(r.servings), whole = (servings ?? 1) === 1 && g != null && (g > WHOLE_G || (kcal ?? 0) > 1500);
  return {
    ...(whole && { whole: true }), id: `${src}:${r.source_id}`, name: r.name, meal: r.meal ?? 'any', minutes: num(r.prep_minutes), servings: whole ? null : servings,
    kcal: kcal == null ? null : Math.round(kcal), protein: protein == null ? null : r1(protein), carbs: one(per(r.carbs_100g ?? null)), fiber: one(per(r.fiber_100g ?? null) ?? num(r.fibre_min)),
    ...(r.level && { level: r.level }), ...(r.fiber_100g == null && num(r.fibre_min) != null && { fiberMin: true }), image: r.image_url || null,
    plus: r.is_plus === 't' || r.is_plus === 'true', source: src,
  };
}

function parse<T>(v: string | null, fallback: T): T {
  try { return v ? JSON.parse(v) as T : fallback; } catch { return fallback; }
}

export function toFull(r: Record<string, string | null>): RecipeFull | null {
  const card = toCard(r);
  if (!card) return null;
  const steps = parse<(Step | string)[]>(r.instructions, []).map((s) => (typeof s === 'string' ? { text: s } : s)).filter((s) => s && typeof s.text === 'string');
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
  const ingredients = parse<{ text?: unknown; grams?: unknown; food?: unknown; per100?: Record<string, unknown>; more?: unknown }[]>(r.ingredients, []).map((i) => {
    const out: Ingredient = { text: String(i.text ?? ''), grams: typeof i.grams === 'number' ? i.grams : null };
    if (typeof i.food === 'string' && i.food) out.food = i.food;
    const p = i.per100;
    if (p && typeof p === 'object' && n(p.kcal) != null) {
      out.per100 = { kcal: n(p.kcal), protein: n(p.protein), carbs: n(p.carbs), fat: n(p.fat), fiber: n(p.fiber) };
      if (Array.isArray(i.more) && i.more.length === EXTRA.length) EXTRA.forEach((k, x) => { out.per100![k] = n((i.more as unknown[])[x]); });
    }
    return out;
  });
  const more = parse<Record<string, unknown>>(r.nutrients, {});
  const extra: Record<string, number> = {};
  for (const k of EXTRA) { const v = n(more?.[k]); if (v != null) extra[k] = v; }
  return {
    ...card, servingGrams: num(r.serving_size_g), totalGrams: num(r.total_weight_g), difficulty: num(r.difficulty),
    per100: { kcal: num(r.kcal_100g), protein: num(r.protein_100g), carbs: num(r.carbs_100g), fat: num(r.fat_100g), fiber: num(r.fiber_100g), ...extra },
    ingredients, steps, imageCredit: r.image_credit || null, sourceUrl: r.source_url || null, note: r.nutrition_note || null,
  };
}

/** The rows that match, in order: sorted on the quick filters first, then the ingredient lists are read one by one until there are enough. */
function matching(q: string, f: RecipeFilters) {
  const params: unknown[] = [SOURCES.map((s) => `recipe:${s}`)], { quick, deep } = filterSql(f, params), where = ['f.source = ANY($1)', ...quick];
  const key = searchKey(q), words = key.split(' ').filter((w) => w.length > 1).slice(0, 5);
  for (const w of words) { params.push(`%${w}%`); where.push(`f.search_name LIKE $${params.length}`); }
  let order = SORT_SQL[f.sort] ?? 'f.id';
  if (words.length && !SORT_SQL[f.sort]) { params.push(`${key}%`); order = `(f.search_name LIKE $${params.length}) DESC, length(f.search_name), f.id`; }
  const rows = `FROM foods f JOIN recipe_details d ON d.food_id = f.id WHERE ${where.join(' AND ')}`;
  if (!deep.length) return { params, sql: rows, order: ` ORDER BY ${order}` };
  return {
    params, order: '', // already in order from the inner list
    sql: `FROM (SELECT f.id ${rows} ORDER BY ${order} OFFSET 0) s CROSS JOIN LATERAL (SELECT * FROM foods WHERE id = s.id OFFSET 0) f
      CROSS JOIN LATERAL (SELECT * FROM recipe_details WHERE food_id = s.id OFFSET 0) d CROSS JOIN LATERAL (${MADE_OF} OFFSET 0) m WHERE ${deep.join(' AND ')}`,
  };
}

export async function listRecipes(q: string, f: Partial<RecipeFilters>, page: number, size: number, run: Query | null): Promise<{ recipes: RecipeCard[]; hasMore: boolean } | null> {
  if (!run) return null;
  const filters = { ...NO_FILTERS, ...f }, { params, sql, order } = matching(q, filters);
  params.push(size + 1, (page - 1) * size);
  const rows = await run(`SELECT ${CARD}${filters.nutrition.includes('high_fibre') ? `, ${FIBRE} AS fibre_min` : ''} ${sql}${order} LIMIT $${params.length - 1} OFFSET $${params.length}`, params);
  return { recipes: rows.slice(0, size).map(toCard).filter((x): x is RecipeCard => !!x), hasMore: rows.length > size };
}

/** How many recipes match, up to 200 ("200+"). */
export const COUNT_CAP = 200;
export async function countRecipes(q: string, f: Partial<RecipeFilters>, run: Query): Promise<number> {
  const { params, sql, order } = matching(q, { ...NO_FILTERS, ...f });
  // The order only matters here when it uses a parameter: Postgres refuses one that's sent but never used.
  const rows = await run(`SELECT count(*) AS n FROM (SELECT 1 ${sql}${order.includes('$') ? order : ''} LIMIT ${COUNT_CAP + 1}) x`, params);
  return Number(rows[0]?.n ?? 0);
}

export async function recipeById(id: string, run: Query | null): Promise<RecipeFull | null> {
  if (!run) return null;
  const m = /^([a-z]+):([\w.-]{1,40})$/.exec(id);
  if (!m || !SOURCES.includes(m[1])) return null;
  const rows = await run(`SELECT ${CARD}, f.fat_100g, d.ingredients::text AS ingredients, d.instructions::text AS instructions,
    d.total_weight_g, d.source_url, d.nutrition_note, d.difficulty, d.image_credit, (to_jsonb(d) -> 'nutrients')::text AS nutrients
    FROM foods f JOIN recipe_details d ON d.food_id = f.id WHERE f.source = $1 AND f.source_id = $2 LIMIT 1`, [`recipe:${m[1]}`, m[2]]);
  return rows[0] ? toFull(rows[0]) : null;
}

const reply = (body: unknown, status = 200, cache = 'public, s-maxage=3600, stale-while-revalidate=86400') =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': cache } });

export async function recipesHandler(request: Request, f: typeof fetch = fetch): Promise<Response> {
  const p = new URL(request.url).searchParams;
  const run = foodDb(f);
  if (!run) return reply({ error: 'Recipes are not connected yet.' }, 503, 'no-store');
  try {
    const id = p.get('id');
    if (id) {
      const recipe = await recipeById(id, run);
      return recipe ? reply({ recipe }) : reply({ error: 'Recipe not found.' }, 404, 'public, s-maxage=300');
    }
    const q = (p.get('q') ?? '').slice(0, 80), filters = readFilters(p);
    if (p.get('count')) { const n = await countRecipes(q, filters, run); return reply({ total: Math.min(n, COUNT_CAP), more: n > COUNT_CAP }); }
    const page = Math.max(1, Math.min(500, Number(p.get('page')) || 1));
    const size = Math.max(5, Math.min(40, Number(p.get('size')) || 20));
    const out = await listRecipes(q, filters, page, size, run);
    return reply(out ?? { recipes: [], hasMore: false });
  } catch (e) {
    console.error('recipes service:', (e as Error).message); // so the cause shows in the server log
    return reply({ error: 'Recipes are busy. Try again in a moment.' }, 503, 'no-store');
  }
}
