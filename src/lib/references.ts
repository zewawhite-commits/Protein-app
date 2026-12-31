/**
 * Daily reference amounts for this person, from the US National Academies' Dietary Reference Intakes
 * (the tables NIH's Office of Dietary Supplements publishes), by age, sex and pregnancy.
 *
 *  RDA  = recommended daily amount: enough for nearly all healthy people in the group.
 *  AI   = adequate intake: used where there isn't enough evidence for an RDA.
 *  DV   = US FDA daily value: the general adult figure, used when we don't know the person's age or sex.
 *  limit = stay under this. guide = general advice, not a requirement.
 *  upper = the most that's unlikely to cause harm. `upperFrom` says when it only counts supplements or added forms.
 *
 * A nutrient with no official figure has none here either (EPA, DHA, lutein, single sugars…): nothing is made up.
 */
import { ironTarget } from './iron';
import { NUTRIENTS, type ExtraKey } from './nutrients';
import type { Profile } from './types';

export type RefKind = 'RDA' | 'AI' | 'DV' | 'limit' | 'guide';
export interface Reference { amount: number | null; kind: RefKind | null; upper?: number; upperFrom?: 'supplements' }

/** Age bands: 9–13, 14–18, 19–30, 31–50, 51–70, 71+. One number means the same from there on. */
type Six = [number, number, number, number, number, number];
interface Row { kind: 'RDA' | 'AI'; m: Six; f: Six; /** pregnant: up to 18, then 19+ */ p: [number, number]; upper?: Six; upperP?: [number, number]; supp?: true }
const T: Partial<Record<ExtraKey, Row>> = {
  vitA: { kind: 'RDA', m: [600, 900, 900, 900, 900, 900], f: [600, 700, 700, 700, 700, 700], p: [750, 770] },
  vitC: { kind: 'RDA', m: [45, 75, 90, 90, 90, 90], f: [45, 65, 75, 75, 75, 75], p: [80, 85], upper: [1200, 1800, 2000, 2000, 2000, 2000], upperP: [1800, 2000] },
  vitD: { kind: 'RDA', m: [15, 15, 15, 15, 15, 20], f: [15, 15, 15, 15, 15, 20], p: [15, 15], upper: [100, 100, 100, 100, 100, 100], upperP: [100, 100] },
  vitE: { kind: 'RDA', m: [11, 15, 15, 15, 15, 15], f: [11, 15, 15, 15, 15, 15], p: [15, 15], upper: [600, 800, 1000, 1000, 1000, 1000], upperP: [800, 1000], supp: true },
  vitK: { kind: 'AI', m: [60, 75, 120, 120, 120, 120], f: [60, 75, 90, 90, 90, 90], p: [75, 90] },
  thiamin: { kind: 'RDA', m: [0.9, 1.2, 1.2, 1.2, 1.2, 1.2], f: [0.9, 1, 1.1, 1.1, 1.1, 1.1], p: [1.4, 1.4] },
  riboflavin: { kind: 'RDA', m: [0.9, 1.3, 1.3, 1.3, 1.3, 1.3], f: [0.9, 1, 1.1, 1.1, 1.1, 1.1], p: [1.4, 1.4] },
  niacin: { kind: 'RDA', m: [12, 16, 16, 16, 16, 16], f: [12, 14, 14, 14, 14, 14], p: [18, 18], upper: [20, 30, 35, 35, 35, 35], upperP: [30, 35], supp: true },
  pantothenic: { kind: 'AI', m: [4, 5, 5, 5, 5, 5], f: [4, 5, 5, 5, 5, 5], p: [6, 6] },
  vitB6: { kind: 'RDA', m: [1, 1.3, 1.3, 1.3, 1.7, 1.7], f: [1, 1.2, 1.3, 1.3, 1.5, 1.5], p: [1.9, 1.9], upper: [60, 80, 100, 100, 100, 100], upperP: [80, 100] },
  biotin: { kind: 'AI', m: [20, 25, 30, 30, 30, 30], f: [20, 25, 30, 30, 30, 30], p: [30, 30] },
  folate: { kind: 'RDA', m: [300, 400, 400, 400, 400, 400], f: [300, 400, 400, 400, 400, 400], p: [600, 600] },
  vitB12: { kind: 'RDA', m: [1.8, 2.4, 2.4, 2.4, 2.4, 2.4], f: [1.8, 2.4, 2.4, 2.4, 2.4, 2.4], p: [2.6, 2.6] },
  choline: { kind: 'AI', m: [375, 550, 550, 550, 550, 550], f: [375, 400, 425, 425, 425, 425], p: [450, 450], upper: [2000, 3000, 3500, 3500, 3500, 3500], upperP: [3000, 3500] },
  calcium: { kind: 'RDA', m: [1300, 1300, 1000, 1000, 1000, 1200], f: [1300, 1300, 1000, 1000, 1200, 1200], p: [1300, 1000], upper: [3000, 3000, 2500, 2500, 2000, 2000], upperP: [3000, 2500] },
  chloride: { kind: 'AI', m: [2300, 2300, 2300, 2300, 2000, 1800], f: [2300, 2300, 2300, 2300, 2000, 1800], p: [2300, 2300], upper: [3400, 3600, 3600, 3600, 3600, 3600], upperP: [3600, 3600] },
  chromium: { kind: 'AI', m: [25, 35, 35, 35, 30, 30], f: [21, 24, 25, 25, 20, 20], p: [29, 30] },
  copper: { kind: 'RDA', m: [0.7, 0.89, 0.9, 0.9, 0.9, 0.9], f: [0.7, 0.89, 0.9, 0.9, 0.9, 0.9], p: [1, 1], upper: [5, 8, 10, 10, 10, 10], upperP: [8, 10] },
  fluoride: { kind: 'AI', m: [2000, 3000, 4000, 4000, 4000, 4000], f: [2000, 3000, 3000, 3000, 3000, 3000], p: [3000, 3000], upper: [10000, 10000, 10000, 10000, 10000, 10000], upperP: [10000, 10000] },
  iodine: { kind: 'RDA', m: [120, 150, 150, 150, 150, 150], f: [120, 150, 150, 150, 150, 150], p: [220, 220], upper: [600, 900, 1100, 1100, 1100, 1100], upperP: [900, 1100] },
  magnesium: { kind: 'RDA', m: [240, 410, 400, 420, 420, 420], f: [240, 360, 310, 320, 320, 320], p: [400, 350], upper: [350, 350, 350, 350, 350, 350], upperP: [350, 350], supp: true },
  manganese: { kind: 'AI', m: [1.9, 2.2, 2.3, 2.3, 2.3, 2.3], f: [1.6, 1.6, 1.8, 1.8, 1.8, 1.8], p: [2, 2], upper: [6, 9, 11, 11, 11, 11], upperP: [9, 11] },
  molybdenum: { kind: 'RDA', m: [34, 43, 45, 45, 45, 45], f: [34, 43, 45, 45, 45, 45], p: [50, 50], upper: [1100, 1700, 2000, 2000, 2000, 2000], upperP: [1700, 2000] },
  phosphorus: { kind: 'RDA', m: [1250, 1250, 700, 700, 700, 700], f: [1250, 1250, 700, 700, 700, 700], p: [1250, 700], upper: [4000, 4000, 4000, 4000, 4000, 3000], upperP: [3500, 3500] },
  potassium: { kind: 'AI', m: [2500, 3000, 3400, 3400, 3400, 3400], f: [2300, 2300, 2600, 2600, 2600, 2600], p: [2600, 2900] },
  selenium: { kind: 'RDA', m: [40, 55, 55, 55, 55, 55], f: [40, 55, 55, 55, 55, 55], p: [60, 60], upper: [280, 400, 400, 400, 400, 400], upperP: [400, 400] },
  zinc: { kind: 'RDA', m: [8, 11, 11, 11, 11, 11], f: [8, 9, 8, 8, 8, 8], p: [12, 11], upper: [23, 34, 40, 40, 40, 40], upperP: [34, 40] },
  ala: { kind: 'AI', m: [1.2, 1.6, 1.6, 1.6, 1.6, 1.6], f: [1, 1.1, 1.1, 1.1, 1.1, 1.1], p: [1.4, 1.4] },
  linoleic: { kind: 'AI', m: [12, 16, 17, 17, 14, 14], f: [10, 11, 12, 12, 11, 11], p: [13, 13] },
};
/** Upper limits that count only the preformed or added form, so they sit on that form, not on the total. */
const FORM_UPPER: Partial<Record<ExtraKey, Six>> = { retinol: [1700, 2800, 3000, 3000, 3000, 3000], folicAcid: [600, 800, 1000, 1000, 1000, 1000] };
/** Adult RDA per kg of body weight (essential amino acids that have their own figure). */
const AMINO: Partial<Record<ExtraKey, number>> = { histidine: 14, isoleucine: 19, leucine: 42, lysine: 38, threonine: 20, tryptophan: 5, valine: 24 };

const band = (age: number) => (age >= 71 ? 5 : age >= 51 ? 4 : age >= 31 ? 3 : age >= 19 ? 2 : age >= 14 ? 1 : 0);

export type Person = Pick<Profile, 'age' | 'sex' | 'pregnant' | 'bodyWeightKg' | 'diet' | 'iron'>;

export function reference(k: ExtraKey, p: Partial<Person> | null | undefined): Reference {
  const info = NUTRIENTS[k];
  const age = p?.age, adult = age == null || age >= 19;
  if (k === 'caffeine') return adult ? { amount: p?.pregnant ? 200 : 400, kind: 'limit' } : { amount: null, kind: null };
  if (info.limit) return info.dv ? { amount: k === 'sodium' && age != null && age < 14 ? 1800 : info.dv, kind: 'limit' } : { amount: null, kind: null };
  const i = age == null ? null : band(age), known = i != null && (p?.sex === 'male' || p?.sex === 'female');
  const upperBand = i ?? 2;
  if (k === 'iron') {
    const mine = ironTarget(p as Profile);
    return { amount: mine ?? info.dv, kind: mine ? 'RDA' : 'DV', upper: i === 0 ? 40 : 45 };
  }
  const form = FORM_UPPER[k];
  if (form) return { amount: null, kind: null, upper: form[upperBand] };
  const perKg = AMINO[k];
  // The amino acid figures are for adults who aren't pregnant, and need a body weight.
  if (perKg) return p?.bodyWeightKg && age != null && age >= 19 && !p.pregnant ? { amount: Math.round(perKg * p.bodyWeightKg), kind: 'RDA' } : { amount: null, kind: null };
  const row = T[k];
  if (!row) return { amount: info.dv, kind: info.dv ? 'DV' : null };
  const young = i != null && i < 2;
  const upper = (p?.pregnant ? row.upperP?.[young ? 0 : 1] : row.upper?.[upperBand]) ?? undefined;
  const top = upper ? { upper, ...(row.supp && { upperFrom: 'supplements' as const }) } : {};
  if (p?.pregnant) return { amount: row.p[young ? 0 : 1], kind: row.kind, ...top };
  if (known) return { amount: (p!.sex === 'male' ? row.m : row.f)[i!], kind: row.kind, ...top };
  return { amount: info.dv, kind: info.dv ? 'DV' : null, ...top };
}

export const KIND_NAME: Record<RefKind, string> = { RDA: 'Recommended', AI: 'Adequate intake', DV: 'Daily value', limit: 'Limit', guide: 'Guide' };
