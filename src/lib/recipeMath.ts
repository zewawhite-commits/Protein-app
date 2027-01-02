import { DETAIL_KEYS, EXTRA_KEYS } from './nutrients';
import { detailsReady, valueOf } from './nutrientDetails';
import { keeps, kindOf, type CookMethod } from './cookingLoss';
import type { Per100, RecipeDef } from './types';

const KEYS = ['protein', 'kcal', 'fat', 'carbs', 'fiber', ...EXTRA_KEYS] as (keyof Per100)[];

/**
 * Per-100 g values of a cooked recipe: Σ(ingredient value × grams) ÷ cooked weight.
 * `cook` takes off the vitamins and minerals that kind of cooking loses (official figures, raw ingredients only).
 * A nutrient stays unknown (null) when ingredients without a value make up over 10% of the weight.
 */
export function recipePer100(ingredients: RecipeDef['ingredients'], cookedGrams: number, cook?: CookMethod): Per100 {
  const total = ingredients.reduce((s, i) => s + i.grams, 0);
  const out: Record<string, number | null> = {};
  const kinds = cook ? ingredients.map((i) => kindOf(i.foodId)) : [];
  // The detailed nutrients too, once their table is loaded (until then they're looked up from the saved recipe).
  for (const k of detailsReady() ? [...KEYS, ...DETAIL_KEYS] : KEYS) {
    let sum = 0;
    let missing = 0;
    for (const [n, i] of ingredients.entries()) {
      const v = valueOf({ id: i.foodId, per100: i.per100 }, k);
      if (v == null) missing += i.grams;
      else sum += (v * i.grams * (cook ? keeps(kinds[n], cook, k) : 1)) / 100;
    }
    out[k] = !total || !cookedGrams || missing / total > 0.1 ? null : Math.round(((sum * 100) / cookedGrams) * 100) / 100;
  }
  return { ...(out as unknown as Per100), protein: out.protein ?? 0 };
}
