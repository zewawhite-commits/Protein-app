/**
 * Iron support (free for everyone). Helps people who told us they have low iron, heavy periods
 * or eat mostly plants to notice iron in their food. It never diagnoses, never prescribes
 * supplements or doses, and anything medical goes back to their doctor.
 * Daily amounts: NIH Office of Dietary Supplements, Iron fact sheet (RDA).
 */
import type { Food, Profile } from './types.js';

export interface IronInfo {
  /** Told by a doctor they have low iron / iron-deficiency anaemia. */
  low?: boolean;
  heavyPeriods?: boolean;
  plantBased?: boolean;
  /** Optional blood test the person typed in, exactly as on their result. */
  test?: { date?: string; ferritin?: number; hb?: number; note?: string };
  updatedAt?: number;
}

/** Recommended daily iron (mg) for this person, or null when we don't know enough. */
export function ironTarget(p: Profile | null | undefined): number | null {
  if (!p) return null;
  const age = p.age ?? 30;
  let mg: number;
  if (p.pregnant) mg = 27;
  else if (p.sex === 'female') mg = age >= 51 ? 8 : age >= 19 ? 18 : age >= 14 ? 15 : 8;
  else if (p.sex === 'male') mg = age >= 19 ? 8 : age >= 14 ? 11 : 8;
  else return null;
  // Iron from plants is absorbed less well; NIH suggests 1.8× for vegetarians.
  const plants = p.iron?.plantBased || ['vegan', 'vegetarian', 'plant-based', 'lacto-vegetarian', 'ovo-vegetarian', 'jain'].includes(p.diet ?? '');
  return Math.round(mg * (plants ? 1.8 : 1));
}

/** Iron in a portion, or null if the food's record has no iron value (never guessed). */
export const ironIn = (f: Food, grams: number): number | null => (f.per100.iron == null ? null : (f.per100.iron * grams) / 100);

/** A "good source" is at least 15% of the 18 mg reference amount in 100 g. */
export const ironRich = (f: Food): boolean => (f.per100.iron ?? 0) >= 2.7;

const HAEM = /\b(beef|liver|lamb|mutton|goat|kidney|clam|mussel|oyster|sardine|tuna|mackerel|chicken|turkey|pork|fish|shrimp|prawn|crayfish)\b/i;
/** Haem iron (meat, fish) is absorbed well; plant iron does better with vitamin C at the same meal. */
export const isHaem = (f: Food) => HAEM.test(f.name);

export function ironTips(p: Profile | null | undefined): string[] {
  const tips = [
    'Pair plant iron (beans, lentils, leafy greens, fortified cereal) with vitamin C — citrus, peppers, tomatoes, strawberries.',
    'Tea and coffee can lower iron absorption: try them between meals rather than with them.',
  ];
  if (p?.iron?.plantBased) tips.push('Soaking or sprouting beans and grains helps your body take up more of their iron.');
  tips.push('Supplements and doses are for your doctor to decide — we only help with food.');
  return tips;
}

/** Short lines for the AI coach and meal plans, so iron is included without being preached about. */
export function ironForCoach(p: Profile | null | undefined, todayMg: number | null, incomplete: boolean): string[] {
  const i = p?.iron;
  if (!i || !(i.low || i.heavyPeriods || i.plantBased)) return [];
  const why = [i.low && 'told they have low iron', i.heavyPeriods && 'has heavy periods', i.plantBased && 'eats mostly plants'].filter(Boolean).join(', ');
  const t = ironTarget(p);
  const out = [
    `Iron support is ON (${why}): include iron-rich foods in suggestions and meal plans, pair plant iron with vitamin C, keep tea/coffee away from meals.`,
    'Iron: never diagnose, never suggest supplements or doses; send medical questions to their doctor.',
  ];
  if (t) out.push(`Iron: daily reference ${t} mg; today ${todayMg == null ? 'unknown' : `${Math.round(todayMg * 10) / 10} mg${incomplete ? ' (some foods have no iron value, so it may be higher)' : ''}`}.`);
  if (i.test && (i.test.ferritin != null || i.test.hb != null)) out.push(`Iron: their own blood test${i.test.date ? ` (${i.test.date})` : ''}: ${[i.test.ferritin != null && `ferritin ${i.test.ferritin} µg/L`, i.test.hb != null && `haemoglobin ${i.test.hb} g/dL`].filter(Boolean).join(', ')} — do not interpret it medically.`);
  return out;
}
