/**
 * Short reviews worked out from the person's own diary, for Coach's Actions: the whole week, or one
 * thing at a time. Only logged days count, and a nutrient most foods don't list is never called low.
 */
import { addDays, formatDay } from './dates';
import { nutrientsFor } from './nutrition';
import { nutrientGaps } from './insights';
import { reportAdvice } from './reportAdvice';
import { splitName } from './foods';
import type { FitnessGoal, LogEntry, Profile } from './types';

export type ReviewKind = 'week' | 'diary' | 'protein' | 'fiber' | 'nutrients';
export const REVIEW_TITLE: Record<ReviewKind, string> = { week: 'Weekly review', diary: 'Diary review', protein: 'Protein review', fiber: 'Fibre review', nutrients: 'Nutrient review' };
export interface ReviewData {
  entries: LogEntry[]; today: string; profile: Partial<Profile> | null; goal?: FitnessGoal;
  targets: { kcal: number | null; protein: number | null; fiber: number | null };
  workoutDates: string[]; workoutsPerWeek?: number | null; weights: { date: string; kg: number }[]; weight?: (kg: number) => string;
}
export interface Review { kind: ReviewKind; title: string; range: string; days: number; facts: [string, string][]; foods: string[]; next: string[] }

const r0 = (n: number) => `${Math.round(n)}`;
export function buildReview(kind: ReviewKind, d: ReviewData): Review {
  const from = addDays(d.today, -6), eaten = d.entries.filter((e) => !e.planned && !e.skipped && e.date >= from && e.date <= d.today);
  const by = new Map<string, { kcal: number; protein: number; fiber: number }>(), foods = new Map<string, { name: string; protein: number; fiber: number }>();
  let fiberKnown = 0, grams = 0;
  for (const e of eaten) {
    const n = nutrientsFor(e.food.per100, e.grams), day = by.get(e.date) ?? { kcal: 0, protein: 0, fiber: 0 };
    day.kcal += n.kcal ?? 0; day.protein += n.protein ?? 0; day.fiber += n.fiber ?? 0; by.set(e.date, day);
    grams += e.grams; if (e.food.per100.fiber != null) fiberKnown += e.grams;
    const name = splitName(e.food.name).title, f = foods.get(name) ?? { name, protein: 0, fiber: 0 };
    f.protein += n.protein ?? 0; f.fiber += n.fiber ?? 0; foods.set(name, f);
  }
  const days = by.size, avg = (k: 'kcal' | 'protein' | 'fiber') => (days ? [...by.values()].reduce((a, x) => a + x[k], 0) / days : 0);
  const sure = grams > 0 && fiberKnown / grams >= 0.6;
  const short = (k: string) => formatDay(k, { day: 'numeric', month: 'short' });
  const out: Review = { kind, title: REVIEW_TITLE[kind], range: `${short(from)} to ${short(d.today)}`, days, facts: [['Days with food logged', `${days} of 7`]], foods: [], next: [] };
  if (!days) { out.next = ['Log your meals on a few days, then come back. Days you don’t log are left out, not counted as zero.']; return out; }
  const of = (v: number, t: number | null, u: string) => `${r0(v)}${t ? ` of ${r0(t)}` : ''} ${u} a day`;
  const met = (k: 'protein' | 'fiber', t: number | null) => (t ? [...by.values()].filter((x) => x[k] >= t * 0.95).length : 0);
  const top = (k: 'protein' | 'fiber') => [...foods.values()].filter((f) => f[k] > 0).sort((a, b) => b[k] - a[k]).slice(0, 4).map((f) => `${f.name}: ${r0(f[k])} g over the week`);
  const gaps = nutrientGaps(d.entries, d.today, 7, d.profile as never);
  const workouts = new Set(d.workoutDates.filter((x) => x >= from && x <= d.today)).size, w = d.weights.filter((x) => x.date >= from && x.date <= d.today).sort((a, b) => a.date.localeCompare(b.date));
  const gapLines = gaps.gaps.slice(0, 5).map((g): [string, string] => [g.label, `${g.pct}% of the daily amount`]);
  const few = days < 3 ? [`Only ${days} day${days > 1 ? 's' : ''} logged, so take this as a rough look.`] : [];
  if (kind === 'protein') {
    out.facts.push(['Protein', of(avg('protein'), d.targets.protein, 'g')], ...(d.targets.protein ? [['Target met', `${met('protein', d.targets.protein)} of ${days} days`] as [string, string]] : []));
    out.foods = top('protein');
    const gap = (d.targets.protein ?? 0) - avg('protein');
    out.next = !d.targets.protein ? ['Set a daily protein goal to see how close you are.'] : gap > 5 ? [`You’re about ${r0(gap)} g a day under. Having a little more of the foods above is the easiest way to close it.`, 'Spreading protein over your meals is easier than one big portion at dinner.'] : ['You’re reaching your protein target. Keep the same meals.'];
  } else if (kind === 'fiber') {
    out.facts.push(['Fibre', sure ? of(avg('fiber'), d.targets.fiber, 'g') : 'Too many of your foods have no fibre figure to say']);
    out.foods = top('fiber');
    out.next = !sure ? ['Pick foods with full details where you can. We don’t count a missing figure as zero.'] : avg('fiber') < (d.targets.fiber ?? 25) * 0.9 ? ['Beans, lentils, whole grains, fruit, vegetables and nuts raise fibre fastest.', 'Go up a little at a time and drink enough water.'] : ['Your fibre is on target. Keep it up.'];
  } else if (kind === 'nutrients') {
    out.facts.push(...gapLines);
    out.next = days < 3 ? ['Log at least three days to see which vitamins and minerals you’re often short of.'] : [gapLines.length ? 'These were under 70% of the daily amount on the days you logged. Food first; ask a doctor before high-dose supplements.' : 'Nothing we can measure was under 70% of the daily amount.', ...(gaps.unknown ? [`${gaps.unknown} more can’t be judged, because most of your foods don’t list them.`] : [])];
  } else {
    out.facts.push(['Calories', of(avg('kcal'), d.targets.kcal, 'kcal')], ['Protein', of(avg('protein'), d.targets.protein, 'g')], ...(sure ? [['Fibre', of(avg('fiber'), d.targets.fiber, 'g')] as [string, string]] : []));
    if (kind === 'week') {
      out.facts.push(['Workouts', `${workouts} day${workouts === 1 ? '' : 's'}`]);
      if (w.length > 1) out.facts.push(['Weight', `${(d.weight ?? ((k) => `${k} kg`))(w[0].kg)} to ${(d.weight ?? ((k) => `${k} kg`))(w[w.length - 1].kg)}`]);
    }
    if (gapLines.length) out.facts.push(['Often short of', gapLines.slice(0, 3).map(([l]) => l.toLowerCase()).join(', ')]);
    out.foods = kind === 'diary' ? top('protein') : [];
    out.next = reportAdvice({ logged: days, days: 7, kcal: avg('kcal'), protein: avg('protein'), fiber: sure ? avg('fiber') : null, proteinDays: met('protein', d.targets.protein), workouts, weightChange: null, water: null }, null,
      { kcal: d.targets.kcal, protein: d.targets.protein, fiber: d.targets.fiber ?? undefined, workoutsPerWeek: kind === 'week' ? d.workoutsPerWeek : null }, d.goal, 3);
  }
  if (kind !== 'week' && kind !== 'diary' && kind !== 'nutrients') out.next = [...few, ...out.next];
  return out;
}

/** The saved copy, as plain text. */
export const reviewText = (r: Review) => [r.range, '', ...r.facts.map(([a, b]) => `${a}: ${b}`), ...(r.foods.length ? ['', 'Where it came from', ...r.foods] : []), '', 'What to do next', ...r.next].join('\n');
