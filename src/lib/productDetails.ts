import { useEffect, useState } from 'react';
import { validBarcode, barcodeForms } from './barcodes';
import { lookupBarcode } from './foodSearch';
import type { Food } from './types';

const seen = new Map<string, Food | null>();
const brand = (f: Food) => f.source === 'off' || f.source === 'usda-branded';

/**
 * A product with the rest of its label filled in: photo, ingredients, serving and the nutrients our own record
 * doesn't have. Numbers already shown never change, and nothing is added when the label disagrees with
 * them (it's another recipe or pack), so a value is never mixed in from a different product.
 * Allergens are the exception: the same barcode's warnings are always carried over, because a missed one can hurt.
 */
export function fillIn(food: Food, label: Food | null): Food {
  if (!label) return food;
  const sameCode = !!food.ref && !!label.ref && barcodeForms(food.ref).includes(label.ref);
  const near = (a: number | null | undefined, b: number | null | undefined, slack: number) => a == null || b == null || Math.abs(a - b) <= Math.max(slack, a * 0.08);
  const agrees = near(food.per100.kcal, label.per100.kcal, 12) && near(food.per100.protein, label.per100.protein, 1.5) && near(food.per100.carbs, label.per100.carbs, 3) && near(food.per100.fat, label.per100.fat, 2);
  if (!sameCode) return food;
  const warn = { ...(label.label?.allergens && { allergens: label.label.allergens }), ...(label.label?.traces && { traces: label.label.traces }) };
  if (!agrees) return Object.keys(warn).length ? { ...food, label: { ...warn, ...food.label } } : food;
  const per100 = { ...food.per100 } as Record<string, number | null | undefined>;
  for (const [k, v] of Object.entries(label.per100)) if (per100[k] == null && v != null) per100[k] = v as number;
  return {
    ...food, per100: per100 as unknown as Food['per100'],
    portions: food.portions.length ? food.portions : label.portions,
    ...(food.label || label.label ? { label: { ...label.label, ...food.label } } : {}),
    ...(food.soldIn ?? label.soldIn ? { soldIn: food.soldIn ?? label.soldIn } : {}),
    ...(food.image ?? label.image ? { image: food.image ?? label.image } : {}),
    ...(food.sourceNote ?? label.sourceNote ? { sourceNote: food.sourceNote ?? label.sourceNote } : {}),
  };
}

/** The food as given, and a moment later with its full label when it's a product we only have the main numbers for. */
export function useFullProduct(food: Food | null, off = false): Food | null {
  const code = !off && food && brand(food) && (!food.label || !food.image) ? food.ref ?? '' : '';
  const [, tick] = useState(0);
  useEffect(() => {
    if (!code || seen.has(code) || !validBarcode(code) || !navigator.onLine) return;
    let on = true;
    lookupBarcode(code).then((r) => { if (r.food || !r.unsure) seen.set(code, r.food); if (on) tick((n) => n + 1); }).catch(() => undefined);
    return () => { on = false; };
  }, [code]);
  return food && code && seen.get(code) ? fillIn(food, seen.get(code)!) : food;
}
