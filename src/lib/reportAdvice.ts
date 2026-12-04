/**
 * Recommendations for a report, worked out only from the person's own logs. Adapts to their goal
 * (never assumes weight loss), says nothing when there isn't enough data, and never invents numbers.
 */
import type { FitnessGoal } from './types.js';

export interface PeriodStats {
  logged: number; days: number;
  kcal: number | null; protein: number | null; fiber: number | null;
  proteinDays: number; workouts: number;
  weightChange: number | null;
  water: number | null;
}
export interface Targets { kcal: number | null; protein: number | null; fiber?: number; waterMl?: number | null; workoutsPerWeek?: number | null }

export function reportAdvice(now: PeriodStats, before: PeriodStats | null, t: Targets, goal: FitnessGoal | undefined, max: number): string[] {
  const out: string[] = [];
  if (now.logged === 0) return ['Log your meals on a few days and this report will fill in. Days you don’t log are left out, not counted as zero.'];
  if (now.logged < Math.min(3, now.days)) out.push(`You logged ${now.logged} of ${now.days} days. Logging most days makes these numbers far more reliable.`);
  if (t.protein && now.protein != null && now.proteinDays < now.logged * 0.6) out.push(`Protein reached your target on ${now.proteinDays} of ${now.logged} logged days (average ${Math.round(now.protein)} g of ${Math.round(t.protein)} g). Adding a protein food to the meal where you eat least could close the gap.`);
  if (t.kcal && now.kcal != null) {
    const r = now.kcal / t.kcal;
    if (goal === 'fatloss' && r > 1.1) out.push(`Calories averaged ${Math.round(now.kcal)} against your ${Math.round(t.kcal)} kcal target. Check the largest meals first — that’s usually where the difference is.`);
    else if (goal === 'muscle' && r < 0.9) out.push(`Calories averaged ${Math.round(now.kcal)} of ${Math.round(t.kcal)} kcal. Building muscle is easier with enough energy — a snack between meals could help.`);
    else if ((goal === 'maintain' || goal === 'health' || goal === 'performance' || !goal) && (r < 0.8 || r > 1.2)) out.push(`Calories averaged ${Math.round(now.kcal)} kcal against a ${Math.round(t.kcal)} kcal target. If that wasn’t on purpose, aim to land closer to it.`);
  }
  if (now.fiber != null && now.fiber < (t.fiber ?? 30) * 0.6) out.push(`Fibre averaged ${Math.round(now.fiber)} g. Beans, lentils, whole grains, fruit and vegetables are the easiest ways to raise it.`);
  if (t.waterMl && now.water != null && now.water < t.waterMl * 0.7) out.push(`Water averaged ${(now.water / 1000).toFixed(1)} L on the days you logged it, below your ${(t.waterMl / 1000).toFixed(1)} L goal.`);
  if (t.workoutsPerWeek && now.days >= 7) {
    const want = Math.round((t.workoutsPerWeek * now.days) / 7);
    if (now.workouts < want) out.push(`${now.workouts} workout${now.workouts === 1 ? '' : 's'} logged against a goal of about ${want} for this period. Planning them into your week helps.`);
  }
  if (before && before.logged && now.protein != null && before.protein != null && now.protein - before.protein >= 10) out.push(`Protein is up ${Math.round(now.protein - before.protein)} g a day compared with the period before — keep doing what changed.`);
  if (!out.length) out.push('You were close to your targets on the days you logged. Keep the same routine.');
  return out.slice(0, max);
}
