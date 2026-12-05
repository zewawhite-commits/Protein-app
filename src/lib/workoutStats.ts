/** Progress from workout history: strength over time, cardio pace, sets per muscle group and weekly consistency. */
import { addDays, fromKey, todayKey } from './dates';
import { countsSet, est1rm, volumeOf, type WorkoutLog } from './liveWorkout';

export interface StrengthPoint { date: string; e1rm: number; kg: number; reps: number; volume: number }
export interface CardioPoint { date: string; minutes: number; km: number; secPerKm: number }

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Exercises worth charting: weighted lifts and cardio with distance, most often done first. */
export function chartable(logs: WorkoutLog[]): { name: string; kind: 'strength' | 'cardio'; count: number }[] {
  const m = new Map<string, { name: string; kind: 'strength' | 'cardio'; count: number }>();
  for (const l of logs) for (const e of l.exercises) {
    const k = e.name.trim().toLowerCase();
    const ok = e.kind === 'cardio' ? !!(e.minutes && e.km) : e.sets.some((s) => countsSet(s) && !s.assistKg && s.weightKg && s.reps);
    if (!ok) continue;
    const cur = m.get(k) ?? { name: e.name, kind: e.kind === 'cardio' ? 'cardio' as const : 'strength' as const, count: 0 };
    cur.count++; m.set(k, cur);
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** One point per workout: the best estimated 1-rep max (Epley) from sets that count, plus that day's volume. */
export function strengthSeries(logs: WorkoutLog[], name: string): StrengthPoint[] {
  const out: StrengthPoint[] = [];
  for (const l of [...logs].sort((a, b) => a.startedAt - b.startedAt)) {
    const ex = l.exercises.filter((e) => same(e.name, name) && e.kind !== 'cardio');
    let best: StrengthPoint | null = null;
    for (const e of ex) for (const s of e.sets) {
      if (!countsSet(s) || s.assistKg || !s.weightKg || !s.reps) continue;
      const v = est1rm(s.weightKg, s.reps);
      if (!best || v > best.e1rm) best = { date: l.date, e1rm: Math.round(v * 10) / 10, kg: s.weightKg, reps: s.reps, volume: 0 };
    }
    if (best) out.push({ ...best, volume: ex.reduce((a, e) => a + volumeOf(e), 0) });
  }
  return out;
}

/** One point per session with both time and distance: pace in seconds per km. */
export function cardioSeries(logs: WorkoutLog[], name: string): CardioPoint[] {
  return [...logs].sort((a, b) => a.startedAt - b.startedAt).flatMap((l) => l.exercises
    .filter((e) => same(e.name, name) && e.kind === 'cardio' && e.minutes && e.km)
    .map((e) => ({ date: l.date, minutes: e.minutes!, km: e.km!, secPerKm: Math.round((e.minutes! * 60) / e.km!) })));
}

/** Monday of the week a date falls in. */
export const weekStart = (date: string) => { const d = fromKey(date).getDay(); return addDays(date, -((d + 6) % 7)); };

/** Working sets per muscle group for each of the last `weeks` weeks (oldest first). Warm-ups don't count. */
export function muscleWeeks(logs: WorkoutLog[], weeks = 8, today = todayKey()): { weeks: string[]; rows: { muscle: string; sets: number[] }[] } {
  const starts = Array.from({ length: weeks }, (_, i) => addDays(weekStart(today), -7 * (weeks - 1 - i)));
  const m = new Map<string, number[]>();
  for (const l of logs) {
    const w = starts.indexOf(weekStart(l.date));
    if (w < 0) continue;
    for (const e of l.exercises) {
      if (e.kind === 'cardio' || e.skipped) continue;
      const muscle = (e.muscle || 'Other').split(',')[0].trim() || 'Other';
      const n = e.sets.filter((s) => countsSet(s) && s.side !== 'right').length;
      if (!n) continue;
      const row = m.get(muscle) ?? Array(weeks).fill(0);
      row[w] += n; m.set(muscle, row);
    }
  }
  return { weeks: starts, rows: [...m.entries()].map(([muscle, sets]) => ({ muscle, sets })).sort((a, b) => b.sets.reduce((x, y) => x + y, 0) - a.sets.reduce((x, y) => x + y, 0)) };
}

/** Workouts finished in each of the last `weeks` weeks (oldest first). */
export function weeklyCount(logs: WorkoutLog[], weeks = 8, today = todayKey()): number[] {
  const starts = Array.from({ length: weeks }, (_, i) => addDays(weekStart(today), -7 * (weeks - 1 - i)));
  const out = Array(weeks).fill(0);
  for (const l of logs) { const i = starts.indexOf(weekStart(l.date)); if (i >= 0) out[i]++; }
  return out;
}
