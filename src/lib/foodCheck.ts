import type { Food } from './types.js';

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

/**
 * Calories above pure fat, on a record whose protein, carbs and fat are fine (nearly always an oil whose
 * label rounded a small serving up: 130 kcal for 14 g). The calories are worked out from the record's own
 * protein, carbs and fat instead, and the food says so. The same goes for 0 calories on a food that has
 * protein or fat. With only carbs, 0 can be right (sweeteners, fibre), so the food just says to check.
 * Anything else is returned as it is.
 */
export function mended<T extends Pick<Food, 'per100' | 'checkNote'>>(f: T): T {
  const { kcal, protein: p, carbs: c, fat: a } = f.per100;
  if (kcal === 0) {
    const [pr, cb, ft] = [p ?? 0, c ?? 0, a ?? 0];
    const real = Math.round(4 * pr + 4 * cb + 9 * ft);
    if (real <= 20 || Math.min(pr, cb, ft) < 0 || pr + cb + ft > 106) return f;
    if (4 * pr + 9 * ft <= 10) return { ...f, checkNote: f.checkNote ?? 'The record says 0 kcal but lists carbs. That’s right for sweeteners and fibre. For anything else, check the pack.' };
    return {
      ...f, per100: { ...f.per100, kcal: Math.min(900, real) },
      checkNote: f.checkNote ?? 'The record says 0 kcal, which can’t be right with this much protein or fat. We use the calories from its protein, carbs and fat instead.',
    };
  }
  if (kcal == null || kcal <= 905 || p == null || c == null || a == null || Math.min(p, c, a) < 0 || p + c + a > 106) return f;
  return {
    ...f, per100: { ...f.per100, kcal: Math.min(900, Math.round(4 * p + 4 * c + 9 * a)) },
    checkNote: f.checkNote ?? `The label says ${Math.round(kcal)} kcal per 100 g, more than any food can have. We use the calories from its protein, carbs and fat instead.`,
  };
}

/** Possible, but the calories don't fit the protein, carbs and fat (often kJ typed as kcal). Worth checking the pack. */
export function doubtful({ per100: p }: Pick<Food, 'per100'>): boolean {
  if (p.kcal == null || p.carbs == null || p.fat == null || p.protein == null) return false;
  const from = 4 * p.protein + 4 * p.carbs + 9 * p.fat;
  // Fibre and sweeteners lower the real figure: only clear mismatches count. Too high has fewer honest reasons (fibre
  // listed apart from carbs), so it is caught sooner: a boxed macaroni gives its cooked calories, 564, for a dry 402.
  return p.kcal > 1.25 * (from + 2 * (p.fiber ?? 0)) + 40 || p.kcal < 0.5 * from - 60;
}

/** Serving sizes that can't be one serving (under half a gram, over 1.5 kg) are dropped rather than offered. */
export const saneServings = ({ portions }: Pick<Values, 'portions'>): Food['portions'] => (portions ?? []).filter((x) => x.grams >= 0.5 && x.grams <= 1500);
