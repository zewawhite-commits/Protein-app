/**
 * Recipes with full steps from the food database: our own collection (recipe:nutivili) and the Wikibooks
 * Cookbook (recipe:wikibooks, CC BY-SA 4.0). Served at /api/recipes (vercel.json rewrite to api/photos).
 *
 *   GET /api/recipes?meal=dinner&q=salmon&page=1  → { recipes: RecipeCard[], hasMore }
 *   GET /api/recipes?id=nutivili:123              → { recipe: RecipeFull }
 */
import { foodDb, searchKey, type Query } from './foodDb.js';

export const MEALS = ['breakfast', 'lunch', 'dinner', 'snack', 'starter', 'dessert', 'drink'] as const;
/** Meat and fish words: a recipe whose ingredients name none of these is vegetarian (eggs and dairy allowed). */
const MEAT = 'chicken|turkey|beef|steak|minced (beef|lamb|pork|meat)|pork|bacon|ham|sausage|chorizo|salami|pepperoni|prosciutto|lamb|mutton|goat|veal|duck|venison|'
  + 'fish|salmon|tuna|cod|haddock|tilapia|mackerel|sardine|anchov|trout|prawn|shrimp|crab|lobster|mussel|clam|oyster|squid|scallop|'
  + 'gelatin|gelatine|lard|suet|worcestershire|bone broth';
/** Ready-made collections: per serving for protein and calories. */
export const COLLECTIONS: Record<string, string> = {
  high_protein: '(f.protein_100g * f.serving_size_g / 100) >= 30',
  quick: 'd.prep_minutes <= 20',
  low_calorie: '(f.kcal_100g * f.serving_size_g / 100) <= 400',
  vegetarian: `d.ingredients::text !~* '\\m(${MEAT})'`,
};
const SOURCES = ['nutivili', 'wikibooks'];

export interface RecipeCard {
  id: string; name: string; meal: string; minutes: number | null; servings: number | null;
  kcal: number | null; protein: number | null; image: string | null; plus: boolean; source: string;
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
  d.prep_minutes, d.servings`;

export function toCard(r: Record<string, string | null>): RecipeCard | null {
  const src = (r.source ?? '').replace(/^recipe:/, '');
  if (!SOURCES.includes(src) || !r.source_id || !r.name) return null;
  const g = num(r.serving_size_g);
  const per = (v: string | null) => { const x = num(v); return g != null && x != null ? (x * g) / 100 : null; };
  const kcal = per(r.kcal_100g);
  const protein = per(r.protein_100g);
  return {
    id: `${src}:${r.source_id}`, name: r.name, meal: r.meal ?? 'any', minutes: num(r.prep_minutes), servings: num(r.servings),
    kcal: kcal == null ? null : Math.round(kcal), protein: protein == null ? null : r1(protein), image: r.image_url || null,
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

export async function listRecipes(q: string, meal: string, page: number, size: number, run: Query | null, collection = ''): Promise<{ recipes: RecipeCard[]; hasMore: boolean } | null> {
  if (!run) return null;
  const params: unknown[] = [SOURCES.map((s) => `recipe:${s}`)];
  const where = ['f.source = ANY($1)'];
  if ((MEALS as readonly string[]).includes(meal)) {
    params.push(meal);
    where.push(`f.meal_type = $${params.length}::meal_type`);
  }
  if (COLLECTIONS[collection]) where.push(COLLECTIONS[collection]);
  const key = searchKey(q);
  const words = key.split(' ').filter((w) => w.length > 1).slice(0, 5);
  for (const w of words) {
    params.push(`%${w}%`);
    where.push(`f.search_name LIKE $${params.length}`);
  }
  let order = 'f.id';
  if (words.length) {
    params.push(`${key}%`);
    order = `(f.search_name LIKE $${params.length}) DESC, length(f.search_name), f.id`;
  }
  params.push(size + 1, (page - 1) * size);
  const rows = await run(`SELECT ${CARD} FROM foods f JOIN recipe_details d ON d.food_id = f.id WHERE ${where.join(' AND ')}
    ORDER BY ${order} LIMIT $${params.length - 1} OFFSET $${params.length}`, params);
  const recipes = rows.slice(0, size).map(toCard).filter((x): x is RecipeCard => !!x);
  return { recipes, hasMore: rows.length > size };
}

export async function recipeById(id: string, run: Query | null): Promise<RecipeFull | null> {
  if (!run) return null;
  const m = /^([a-z]+):([\w.-]{1,40})$/.exec(id);
  if (!m || !SOURCES.includes(m[1])) return null;
  const rows = await run(`SELECT ${CARD}, f.carbs_100g, f.fat_100g, f.fiber_100g, d.ingredients::text AS ingredients, d.instructions::text AS instructions,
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
    const page = Math.max(1, Math.min(500, Number(p.get('page')) || 1));
    const size = Math.max(5, Math.min(40, Number(p.get('size')) || 20));
    const out = await listRecipes((p.get('q') ?? '').slice(0, 80), p.get('meal') ?? '', page, size, run, p.get('collection') ?? '');
    return reply(out ?? { recipes: [], hasMore: false });
  } catch {
    return reply({ error: 'Recipes are busy. Try again in a moment.' }, 503, 'no-store');
  }
}
