/**
 * Lighter training weeks: after a few hard weeks, one with fewer sets and a little less weight.
 * The person chooses how often (or starts one now); nothing in a workout changes until they tap.
 */
import { addDays, weekOf } from './dates';
import type { LiveExercise } from './liveWorkout';

export interface LighterWeeks { /** Every 4th, 5th, 6th or 8th week; 0 = only when they start one. */ every: number; /** First day of a week that is light; the others are counted from it. */ from: string }
const weeksApart = (a: string, b: string) => Math.round((Date.parse(`${weekOf(b)[0]}T12:00:00Z`) - Date.parse(`${weekOf(a)[0]}T12:00:00Z`)) / (7 * 864e5));

export function isLighter(l: LighterWeeks | undefined, day: string): boolean {
  if (!l?.from) return false;
  const n = weeksApart(l.from, day);
  return n === 0 || (n > 0 && l.every > 0 && n % l.every === 0);
}
/** First day of the next light week after this one, or null when none is planned. */
export function nextLighter(l: LighterWeeks | undefined, day: string): string | null {
  if (!l?.from) return null;
  const n = weeksApart(l.from, day), start = weekOf(day)[0];
  if (n < 0) return weekOf(l.from)[0];
  return l.every > 0 ? addDays(start, 7 * (l.every - (n % l.every))) : null;
}
/** About 60% of the sets (never fewer than one) at about 10% less weight, for sets not done yet. Time, cardio and warm-ups stay. */
export function makeLighter(list: LiveExercise[], lb = false): LiveExercise[] {
  const step = lb ? 2.5 * 0.45359237 : 1.25;
  const cut = (kg?: number) => (kg ? Math.max(step, Math.round((kg * 0.9) / step) * step) : kg);
  return list.map((e) => {
    if (e.kind === 'cardio' || (e.block && e.block !== 'main') || e.sets.some((s) => s.done)) return e;
    const work = e.sets.filter((s) => s.type !== 'warmup'), pair = e.sides ? 2 : 1;
    const keep = Math.max(1, Math.round((work.length / pair) * 0.6)) * pair;
    let n = 0;
    return { ...e, sets: e.sets.filter((s) => s.type === 'warmup' || n++ < keep).map((s) => (s.weightKg && s.type !== 'warmup' ? { ...s, weightKg: cut(s.weightKg) } : s)) };
  });
}
