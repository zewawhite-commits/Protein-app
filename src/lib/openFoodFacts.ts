import { brandInName } from './brands.js';
import { packBrand, plainText } from './packText';
import { alcoholTags, isAlcoholic } from './alcohol';
import { countryNames } from './soldIn';
import { barcodeForms, labelEnergy } from './barcodes';
/**
 * Open Food Facts — open, worldwide database of packaged products (label data,
 * community-contributed, ODbL licence). Used live for branded products not in the
 * bundled databases. Products without a protein-per-100 g value are skipped.
 */
import { labelDetails } from './labelNutrients';
import type { Food } from './types';

const BASE = 'https://world.openfoodfacts.org';
const FIELDS = 'code,product_name,generic_name,brands,quantity,serving_size,serving_quantity,categories_tags,nutriments,last_modified_t,ingredients_text,ingredients_text_en,labels_tags,ingredients_analysis_tags,allergens_tags,traces_tags,countries_tags,image_front_small_url,obsolete,nova_group,product_quantity,product_quantity_unit';

interface OffProduct {
  /** What the whole pack holds. */
  product_quantity?: number | string; product_quantity_unit?: string;
  /** How processed it is, 1 to 4 (NOVA). */
  nova_group?: number | string;
  /** "on" when no longer sold. */
  obsolete?: string;
  image_front_small_url?: string;
  ingredients_text?: string; ingredients_text_en?: string; labels_tags?: string[]; ingredients_analysis_tags?: string[];
  /** Declared allergens and "may contain" (cross-contact) traces, as taxonomy tags like "en:milk". */
  allergens_tags?: string[]; traces_tags?: string[];
  countries_tags?: string[];
  code: string;
  /** When the product's data was last changed (unix seconds). */
  last_modified_t?: number;
  product_name?: string;
  generic_name?: string;
  brands?: string;
  serving_size?: string;
  serving_quantity?: number | string;
  categories_tags?: string[];
  nutriments?: Record<string, number | string | undefined>;
}

const n = (v: unknown): number | null => {
  const x = typeof v === 'string' ? Number(v) : (v as number);
  return Number.isFinite(x) && x >= 0 ? Math.round(x * 100) / 100 : null;
};

const mg = (v: unknown) => { const x = n(v); return x == null ? null : Math.round(Number(v) * 1e5) / 100; };
const ug = (v: unknown) => { const x = n(v); return x == null ? null : Math.round(Number(v) * 1e8) / 100; };

/** Ingredient list and diet labels from the pack, for the "Is this vegan?" check. */
const tagNames = (t?: string[]) => (t ?? []).map((x) => x.replace(/^[a-z]{2}:/, '')).filter(Boolean).slice(0, 20);
const lbl = (p: Pick<OffProduct, 'ingredients_text_en' | 'ingredients_text' | 'labels_tags' | 'ingredients_analysis_tags' | 'allergens_tags' | 'traces_tags' | 'nova_group'>) => {
  const ingredients = (p.ingredients_text_en || p.ingredients_text || '').slice(0, 2000) || undefined;
  const tags = [...(p.labels_tags ?? []), ...(p.ingredients_analysis_tags ?? [])].filter((t) => /vegan|vegetarian/.test(t)).slice(0, 10);
  const allergens = tagNames(p.allergens_tags), traces = tagNames(p.traces_tags), nova = [1, 2, 3, 4].find((x) => x === Number(p.nova_group));
  return ingredients || nova || tags.length || allergens.length || traces.length
    ? { ...(ingredients && { ingredients }), ...(tags.length && { tags }), ...(allergens.length && { allergens }), ...(traces.length && { traces }), ...(nova && { nova }) }
    : undefined;
};
/** The whole pack, offered after one serving and never on its own, so nobody logs a full pack by accident. */
export const wholePack = (p: { product_quantity?: number | string; product_quantity_unit?: string }, serving: number) => {
  const g = Number(p.product_quantity), u = (p.product_quantity_unit ?? 'g').toLowerCase();
  return (u === 'g' || u === 'ml') && g > serving * 1.2 && g <= 5000 ? [{ label: `The whole pack (${Math.round(g)} ${u})`, grams: Math.round(g) }] : [];
};
export function offToFood(p: OffProduct): Food | null {
  const nu = p.nutriments ?? {};
  const { kcal, protein } = labelEnergy({ kcal: n(nu['energy-kcal_100g']), kj: n(nu.energy_100g), protein: n(nu.proteins_100g), carbs: n(nu.carbohydrates_100g), fat: n(nu.fat_100g) });
  const name = plainText(p.product_name || p.generic_name);
  if (protein == null || protein > 100 || !name) return null;
  // No alcohol at all in Nutivili: alcoholic drinks, drinks that imitate them, and anything with alcohol listed.
  if (alcoholTags(p.categories_tags) || (n(nu.alcohol_100g) ?? 0) > 0 || isAlcoholic(name)) return null;
  const brand = packBrand(p.brands) || brandInName(name);
  const serving = n(p.serving_quantity);
  return {
    id: `off:${p.code}`,
    ref: p.code,
    name: brand && !name.toLowerCase().includes(brand.toLowerCase()) ? `${name}, ${brand}` : name,
    category: 'Packaged product',
    state: 'na',
    per100: {
      protein, kcal, fat: n(nu.fat_100g), carbs: n(nu.carbohydrates_100g), fiber: n(nu.fiber_100g),
      // Label values: grams in Open Food Facts; minerals/vitamins converted to mg / µg.
      sugar: n(nu.sugars_100g), addedSugar: n(nu['added-sugars_100g']), satFat: n(nu['saturated-fat_100g']),
      cholesterol: mg(nu.cholesterol_100g), sodium: mg(nu.sodium_100g), potassium: mg(nu.potassium_100g),
      calcium: mg(nu.calcium_100g), iron: mg(nu.iron_100g), magnesium: mg(nu.magnesium_100g), zinc: mg(nu.zinc_100g),
      vitA: ug(nu['vitamin-a_100g']), vitC: mg(nu['vitamin-c_100g']), vitD: ug(nu['vitamin-d_100g']), vitB12: ug(nu['vitamin-b12_100g']), folate: ug(nu.folates_100g),
      vitE: mg(nu['vitamin-e_100g']), vitK: ug(nu['vitamin-k_100g']), thiamin: mg(nu['vitamin-b1_100g']), riboflavin: mg(nu['vitamin-b2_100g']), niacin: mg(nu['vitamin-pp_100g']), vitB6: mg(nu['vitamin-b6_100g']),
      phosphorus: mg(nu.phosphorus_100g), monoFat: n(nu['monounsaturated-fat_100g']), polyFat: n(nu['polyunsaturated-fat_100g']),
      pantothenic: mg(nu['pantothenic-acid_100g']), biotin: ug(nu.biotin_100g), selenium: ug(nu.selenium_100g), copper: mg(nu.copper_100g), manganese: mg(nu.manganese_100g), iodine: ug(nu.iodine_100g),
      transFat: n(nu['trans-fat_100g']), omega3: n(nu['omega-3-fat_100g']), omega6: n(nu['omega-6-fat_100g']), starch: n(nu.starch_100g),
      ...labelDetails(nu),
    },
    portions: serving ? [{ label: p.serving_size ? `1 serving (${p.serving_size})` : '1 serving', grams: serving }, ...wholePack(p, serving)] : [],
    source: 'off',
    ...(p.obsolete === 'on' && { gone: true }),
    ...(countryNames(p.countries_tags).length && { soldIn: countryNames(p.countries_tags) }),
    ...(lbl(p) && { label: lbl(p) }),
    ...(p.image_front_small_url?.startsWith('https://images.openfoodfacts.org/') && { image: p.image_front_small_url }),
    ...(p.last_modified_t ? { sourceNote: `label data ${new Date(p.last_modified_t * 1000).toISOString().slice(0, 7)}` } : {}),
  };
}

export async function searchProducts(query: string, signal?: AbortSignal): Promise<Food[]> {
  const url = `${BASE}/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=24&fields=${FIELDS}`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(res.status === 503 ? 'Product search is busy — try again shortly.' : `Product search failed (${res.status}).`);
  const data = (await res.json()) as { products?: OffProduct[] };
  return (data.products ?? []).map(offToFood).filter((f): f is Food => !!f);
}

export async function productByBarcode(code: string): Promise<Food | null> {
  const res = await fetch(`${BASE}/api/v2/product/${encodeURIComponent(barcodeForms(code).find((x) => x.length === 13) ?? code)}.json?fields=${FIELDS}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Product lookup failed (${res.status}).`);
  const data = (await res.json()) as { product?: OffProduct };
  return data.product ? offToFood({ ...data.product, code }) : null;
}
