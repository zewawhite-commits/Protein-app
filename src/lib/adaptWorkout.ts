/**
 * Fit a library workout to real life: shorter when time is tight, easier on a low day. Works on the
 * workout's rows and keeps its shape — warm-up first, the main lifts in order, supersets together —
 * and the timer is re-added from the new rows, so the minutes shown are exact.
 */
import { timeline, totalSeconds, type TimelineRow } from './workoutTimeline';
import type { ActiveWorkout, ExerciseKind, GuideStep, LiveExercise } from './liveWorkout';

export interface PlanRow extends TimelineRow {
  block: string; name: string; tracking: string; category: string; met: number; equipment: string | null;
  primary_muscles: string[]; row_tempo?: string | null; photo_urls?: string[]; image_url?: string | null;
}

const clone = (rows: PlanRow[]) => rows.map((r) => ({ ...r }));
const groupsOf = (rows: PlanRow[]) => {
  const m = new Map<number, PlanRow[]>();
  for (const r of rows) m.set(r.group_no, [...(m.get(r.group_no) ?? []), r]);
  return m;
};

/**
 * A shorter version that fits `minutes`. In order, stopping as soon as it fits:
 * 1) fewer sets on the main exercises (never below 2), biggest first; 2) shorter rests (never below 30 s, or
 * 15 s between moves); 3) a shorter cool-down; 4) the last main exercises dropped (the first two always stay).
 */
export function shorten(input: PlanRow[], minutes: number): PlanRow[] {
  const target = minutes * 60;
  let rows = clone(input);
  if (totalSeconds(rows) <= target) return rows;
  // 1) one set fewer at a time on the main part, the exercise with the most sets first
  for (;;) {
    const main = rows.filter((r) => r.block === 'main' && r.sets > 2).sort((a, b) => b.sets - a.sets);
    if (!main.length || totalSeconds(rows) <= target) break;
    const g = main[0].group_no;
    for (const r of rows) if (r.group_no === g && r.sets > 2) r.sets -= 1; // a superset keeps its rounds equal
  }
  if (totalSeconds(rows) <= target) return rows;
  // 2) shorter rests
  for (const r of rows) {
    if (r.rest_seconds > 30) r.rest_seconds = Math.max(30, Math.round(r.rest_seconds * 0.6 / 5) * 5);
    if (r.transition_seconds > 15) r.transition_seconds = 15;
  }
  if (totalSeconds(rows) <= target) return rows;
  // 3) cool-down: keep the first stretch only
  const cool = rows.filter((r) => r.block === 'cool_down');
  if (cool.length > 1) rows = rows.filter((r) => r.block !== 'cool_down' || r === cool[0]);
  // 4) drop the last main groups, keeping at least two
  for (;;) {
    if (totalSeconds(rows) <= target) break;
    const mainGroups = [...new Set(rows.filter((r) => r.block === 'main').map((r) => r.group_no))];
    if (mainGroups.length <= 2) break;
    const last = mainGroups[mainGroups.length - 1];
    rows = rows.filter((r) => r.group_no !== last);
  }
  const sorted = rows.sort((a, b) => a.position - b.position);
  sorted.forEach((r, i) => { r.position = i + 1; });
  return sorted;
}

/** An easier session: one set fewer (never below 1), fewer reps (never below 5), 30 s more rest. */
export function easier(input: PlanRow[]): PlanRow[] {
  return clone(input).map((r) => {
    if (r.block !== 'main') return r;
    const reps = r.reps ? Math.max(5, r.reps - 2) : r.reps;
    const work = r.reps && reps ? Math.round(r.work_seconds * reps / r.reps) : Math.max(5, Math.round(r.work_seconds * 0.8));
    return { ...r, sets: Math.max(1, r.sets - 1), reps, work_seconds: work, rest_seconds: Math.min(600, r.rest_seconds + 30) };
  });
}

const KIND: Record<string, ExerciseKind> = { weight_reps: 'strength', reps: 'strength', time: 'time', hold: 'time', distance_time: 'cardio' };
const title = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

/** A library workout ready to train: live exercises with planned sets, supersets lettered A, B…, and the follow-along steps. */
export function toActive(name: string, workoutId: number, rows: PlanRow[], restDefault = 60): ActiveWorkout {
  const sorted = [...rows].sort((a, b) => a.position - b.position);
  const counts = groupsOf(sorted);
  const letters = new Map<number, string>();
  for (const [g, members] of counts) if (members.length > 1) letters.set(g, String.fromCharCode(65 + letters.size));
  const keyOf = new Map<number, string>();
  const exercises: LiveExercise[] = sorted.map((r) => {
    const key = crypto.randomUUID().slice(0, 8);
    keyOf.set(r.position, key);
    const kind = KIND[r.tracking] ?? 'strength';
    const group = counts.get(r.group_no)!;
    const restAfter = group.length > 1 && group[group.length - 1] !== r ? 0 : r.rest_seconds;
    const sets = kind === 'cardio' ? [] : Array.from({ length: r.sets }, () => ({ done: false, ...(kind === 'time' ? { seconds: r.work_seconds } : r.reps ? { reps: r.reps } : {}) }));
    return {
      key, name: r.name, muscle: title(r.primary_muscles.slice(0, 2).join(', ')), kind, sets,
      ...(kind === 'cardio' ? { minutes: Math.round((r.work_seconds * r.sets) / 60) } : {}),
      rest: restAfter, block: r.block as LiveExercise['block'], ...(letters.has(r.group_no) ? { group: letters.get(r.group_no) } : {}),
      exerciseId: r.exercise_id, met: r.met, ...(r.row_tempo ? { tempo: r.row_tempo } : {}), ...(r.equipment ? { equipment: r.equipment } : {}),
      ...(r.image_url || r.photo_urls?.[0] ? { photo: r.image_url || r.photo_urls![0] } : {}),
    };
  });
  const steps: GuideStep[] = timeline(sorted).map((s) => ({ type: s.type, seconds: s.seconds, ...(s.type === 'work' ? { key: keyOf.get(s.position), set: s.set_no, reps: s.reps ?? null } : {}) }));
  return { name, workoutId, startedAt: Date.now(), pausedMs: 0, rest: restDefault, exercises, guide: { steps, index: 0, stepStartedAt: null, stepSpent: 0 } };
}

export const minutesOf = (rows: PlanRow[]) => Math.round(totalSeconds(rows) / 60);
