import type { Food } from './types';

type Values = Pick<Food, 'per100' | 'portions'>;

/**
 * Numbers no food can have per 100 g: more calories than pure fat (about 900), or more than 100 g of
 * protein, carbs and fat together (with room for rounding, for how fibre is counted, and for UK tables, which list plain sugar as 105 g of carbs). Such records
 * are left out of online search results; the record itself isn't deleted.
 */
export function impossible({ per100: p }: Pick<Food, 'per100'>): boolean {
  const macros = [p.protein, p.carbs, p.fat];
  if ((p.kcal ?? 0) > 905) return true;
  if ([...macros, p.fiber].some((v) => v != null && (v < 0 || v > 106))) return true;
  return macros.reduce<number>((t, v) => t + (v ?? 0), 0) > 110;
}

/** Possible, but the calories don't fit the protein, carbs and fat (often kJ typed as kcal). Worth checking the pack. */
export function doubtful({ per100: p }: Pick<Food, 'per100'>): boolean {
  if (p.kcal == null || p.carbs == null || p.fat == null || p.protein == null) return false;
  const from = 4 * p.protein + 4 * p.carbs + 9 * p.fat;
  // Fibre and sweeteners lower the real figure, alcohol raises it: only clear mismatches count.
  return p.kcal > 1.6 * from + 60 || p.kcal < 0.5 * from - 60;
}

/** Serving sizes that can't be one serving (under half a gram, over 1.5 kg) are dropped rather than offered. */
export const saneServings = ({ portions }: Pick<Values, 'portions'>): Food['portions'] => (portions ?? []).filter((x) => x.grams >= 0.5 && x.grams <= 1500);
