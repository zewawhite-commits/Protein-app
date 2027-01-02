import { COOK_CODES, RETENTION, RETENTION_KEYS } from './retention';
import { foodById } from './foods';
import type { CookMethod, Food, Per100 } from './types';

/** How a recipe is cooked. Only vitamins and minerals change: calories, protein, carbs and fat stay with the food. */
export const COOK_METHODS = ['baked', 'grilled', 'fried', 'stewed', 'boiled', 'steamed'] as const;
export type { CookMethod };
export const COOK_LABEL: Record<CookMethod, string> = { baked: 'Baked or roasted', grilled: 'Grilled', fried: 'Fried', stewed: 'Soup or stew', boiled: 'Boiled, water drained', steamed: 'Steamed' };

const has = (s: string, r: RegExp) => r.test(s);
/**
 * Which row of the official table a raw ingredient follows, or null when there isn't one.
 * Cooked, canned and ready-made foods were already measured after cooking, so nothing more is taken off them.
 */
export function cookKind(food: Pick<Food, 'name' | 'category' | 'state' | 'per100' | 'source'> | undefined): string | null {
  if (!food || food.source === 'recipe' || food.source === 'custom' || food.source === 'off' || food.source === 'usda-branded') return null;
  const n = food.name.toLowerCase(), c = food.category.toLowerCase();
  if (has(n, /\b(cooked|boiled|fried|roasted|baked|grilled|braised|stewed|canned|steamed|toasted|smoked|juice|sauce|soup|powder|oil|pickled|dried|dehydrated)\b/) && !/dr(y|ied)/.test(food.state) && !(has(n, /\bdried\b/) && has(c, /legume|bean/) && food.state === 'raw')) return null;
  if (has(c, /dairy|egg|milk|cheese/)) return has(n, /\begg/) ? 'egg' : has(n, /cheese/) ? 'cheese' : has(n, /\bmilk\b/) && !has(n, /soy|almond|oat|coconut/) ? 'milk' : null;
  if (has(c, /cereal|pasta|rice|grain/) && !has(c, /dish|breakfast|ready/)) return has(n, /\brice\b/) && !has(n, /flour|noodle/) ? 'rice' : has(n, /pasta|spaghetti|macaroni|noodle/) ? 'pasta' : has(n, /flour|meal\b|semolina/) ? 'flour' : null;
  if (food.state !== 'raw' && food.state !== 'dry') return null;
  if (has(n, /\b(liver|kidney|heart|tripe|tongue|brain|gizzard|giblet|lung|spleen|sweetbread|intestine)s?\b/) && has(c, /beef|pork|lamb|poultry|meat|game/)) return null;
  if (has(c, /legume|bean/)) return 'legumes';
  if (has(c, /poultry/)) return 'chicken';
  if (has(c, /pork/)) return 'pork';
  if (has(c, /beef/)) return has(n, /ground|mince/) ? 'mince' : 'beef';
  if (has(c, /lamb|meat|goat/)) return has(n, /chicken|turkey|duck|goose|fowl|quail/) ? 'chicken' : has(n, /veal/) ? 'veal' : has(n, /pork|pig/) ? 'pork' : has(n, /beef|cow|ox/) ? has(n, /mince|ground/) ? 'mince' : 'beef' : has(n, /lamb|mutton|goat|sheep/) ? 'lamb' : null;
  if (has(c, /fish|shellfish/)) return has(n, /shrimp|prawn|crab|lobster|crayfish|clam|mussel|oyster|scallop|squid|octopus|snail|whelk|periwinkle|cockle/) ? 'shellfish' : (food.per100.fat ?? 0) > 5 ? 'oilyFish' : 'leanFish';
  if (has(c, /nut/)) return 'nuts';
  if (has(c, /fruit/)) return has(n, /orange|lemon|lime|grapefruit|tangerine|clementine|mandarin|pomelo/) ? 'citrus' : has(n, /plantain/) ? 'veg' : 'fruit';
  if (has(c, /vegetable|tuber|root|australian/)) {
    if (has(n, /sweet ?potato/)) return 'sweetPotato';
    if (has(n, /\bpotato/)) return 'potato';
    if (has(n, /\btomato/)) return 'tomato';
    if (has(n, /spinach|kale|chard|collard|\bgreens\b|\bleaves\b|\bleaf\b|amaranth|watercress|rocket|arugula|pak choi|bok choy/)) return 'greens';
    if (has(n, /carrot|beet|turnip|parsnip|radish|yam|cassava|taro|cocoyam|celeriac|swede|rutabaga|onion|garlic|ginger/)) return 'roots';
    // The Australian list mixes every kind of food, so only what was recognised above counts there.
    return has(c, /australian/) ? null : 'veg';
  }
  return null;
}

/** The share of one nutrient left in a raw ingredient after cooking (1 = all of it). */
export function keeps(kind: string | null, method: CookMethod | undefined, k: string): number {
  if (!kind || !method) return 1;
  const i = (RETENTION_KEYS as readonly string[]).indexOf(k);
  const code = COOK_CODES[kind]?.split(' ')[COOK_METHODS.indexOf(method)];
  return i < 0 || !code ? 1 : (RETENTION[code]?.[i] ?? 100) / 100;
}

export const kindOf = (foodId: string) => cookKind(foodById(foodId));

/** The biggest changes cooking makes to a recipe, for one plain line under the numbers. */
export function biggestLosses(before: Per100, after: Per100, top = 3): { key: string; pct: number }[] {
  const b = before as unknown as Record<string, number | null>, a = after as unknown as Record<string, number | null>;
  return RETENTION_KEYS.filter((k) => (b[k] ?? 0) > 0 && a[k] != null).map((k) => ({ key: k as string, pct: Math.round((1 - a[k]! / b[k]!) * 100) })).filter((x) => x.pct >= 5).sort((x, y) => y.pct - x.pct).slice(0, top);
}
