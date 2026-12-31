/** Finishing, undoing and copying planned items. Finishing writes one real record to the Diary, once. */
import { burnedKcal, type ExerciseEntry } from './exercise';
import { addDays, todayKey, weekOf } from './dates';
import { copyPlan } from './diary';
import { isWorkout, type PlanActual, type PlannedExercise, type ScheduledWorkout } from './schedule';
import { activityOf, repeatDates } from './weekPlan';
import { useStore } from '@/store/useStore';

const patch = (id: string, p: Partial<ScheduledWorkout>) => useStore.setState((s) => ({ scheduledWorkouts: s.scheduledWorkouts.map((x) => (x.id === id ? { ...x, ...p, updatedAt: Date.now() } : x)) }));
const find = (id: string) => useStore.getState().scheduledWorkouts.find((x) => x.id === id);

/** Takes back what finishing it wrote, so it can be finished again without counting twice. */
/** Tracked live in the workout screen: that record is the workout, so it's only changed there. */
export const trackedLive = (w: ScheduledWorkout) => !!w.doneLogId && !w.entryId && useStore.getState().workoutLogs.some((l) => l.id === w.doneLogId);

export function reopen(id: string) {
  const s = useStore.getState(), w = find(id);
  if (!w || trackedLive(w)) return;
  if (w.entryId && !w.matched) s.removeExercise(w.entryId);
  if (w.doneLogId && w.entryId && !w.matched) s.removeWorkoutLog(w.doneLogId);
  patch(id, { status: undefined, actual: undefined, entryId: undefined, matched: undefined, doneLogId: undefined });
}

/** Done, or partly done: what really happened goes in the Diary. A day to come can't have happened yet, so it counts today. */
export function complete(id: string, actual: PlanActual = {}, status: 'done' | 'partial' = 'done') {
  reopen(id);
  const w = find(id);
  if (!w || trackedLive(w)) return;
  const s = useStore.getState(), today = todayKey(), date = w.date > today ? today : w.date;
  const moved = date !== w.date ? { date, movedFrom: w.movedFrom ?? w.date } : {};
  if (w.kind === 'body' && actual.kg) s.logWeight(actual.kg, date);
  if (!isWorkout(w)) { patch(id, { ...moved, status, actual }); return; }
  const minutes = Math.max(0, Math.round(actual.minutes ?? w.minutes ?? 0)), type = activityOf(w), kg = s.profile?.bodyWeightKg ?? 0;
  const done = (actual.exercises ?? w.exercises ?? []).filter((e) => e.name.trim());
  const entry: ExerciseEntry = {
    id: crypto.randomUUID(), date, type, intensity: 'medium', minutes, kcal: burnedKcal(type, 'medium', minutes, kg), source: done.length ? 'workout' : 'manual',
    detail: { name: w.name }, ...(actual.km ? { km: actual.km } : {}), ...(actual.note ? { note: actual.note } : {}), ...(w.time ? { time: w.time } : {}),
  };
  let doneLogId: string | undefined;
  if (done.length) {
    doneLogId = crypto.randomUUID();
    const log = {
      id: doneLogId, date, name: w.name, startedAt: new Date(`${date}T${w.time ?? '12:00'}:00`).getTime(), minutes, createdAt: Date.now(), ...(actual.note ? { note: actual.note } : {}),
      exercises: done.map((e) => ({ key: crypto.randomUUID(), name: e.name, muscle: '', kind: 'strength' as const, sets: Array.from({ length: e.sets || 1 }, () => ({ done: true, ...(e.reps ? { reps: e.reps } : {}), ...(e.kg ? { weightKg: e.kg } : {}) })) })),
    };
    useStore.setState((x) => ({ workoutLogs: [...x.workoutLogs, log] }));
  }
  useStore.setState((x) => ({ exercises: [...x.exercises, entry] }));
  patch(id, { ...moved, status, actual, entryId: entry.id, ...(doneLogId ? { doneLogId } : {}) });
}
/** It's already in the Diary: match it instead of adding it again. */
export const matchTo = (id: string, e: ExerciseEntry) => { reopen(id); patch(id, { status: 'done', entryId: e.id, matched: true, actual: { minutes: e.minutes, ...(e.km ? { km: e.km } : {}) } }); };
export const skip = (id: string) => { const w = find(id); if (!w || trackedLive(w)) return; reopen(id); patch(id, { status: 'skipped' }); };
export function moveItem(id: string, date: string) { const w = find(id); if (!w || w.date === date || trackedLive(w)) return; reopen(id); patch(id, { date, movedFrom: w.movedFrom === date ? undefined : w.movedFrom ?? w.date }); }

/** Only what was planned is copied: a copy always starts as still to do. */
const fresh = (w: ScheduledWorkout, date: string): Omit<ScheduledWorkout, 'id' | 'createdAt'> => ({
  date, name: w.name, ...(w.kind && { kind: w.kind }), ...(w.activity && { activity: w.activity }), ...(w.workoutId && { workoutId: w.workoutId }), ...(w.routineId && { routineId: w.routineId }), ...(w.minutes && { minutes: w.minutes }),
  ...(w.km && { km: w.km }), ...(w.time && { time: w.time }), ...(w.note && { note: w.note }), ...(w.exercises && { exercises: w.exercises.map((e) => ({ ...e })) }),
});
const planned = (list: ScheduledWorkout[], w: Pick<ScheduledWorkout, 'name' | 'kind' | 'time'>, date: string) => list.some((x) => x.date === date && x.name === w.name && (x.kind ?? 'workout') === (w.kind ?? 'workout') && x.time === w.time);
export function copyItem(w: ScheduledWorkout, date: string) { const s = useStore.getState(); if (planned(s.scheduledWorkouts, w, date)) return false; s.scheduleWorkout(fresh(w, date)); return true; }

export function repeatItem(w: ScheduledWorkout, days: number[], weeks: number): number {
  const seriesId = w.seriesId ?? crypto.randomUUID();
  let made = 0;
  for (const d of repeatDates(w.date, days, weeks, weekOf, addDays)) {
    if (planned(useStore.getState().scheduledWorkouts, w, d)) continue;
    useStore.getState().scheduleWorkout({ ...fresh(w, d), seriesId }); made++;
  }
  patch(w.id, { seriesId });
  return made;
}
/** Later ones of the same repeat that haven't been done (the past stays as it was). */
export const laterInSeries = (w: ScheduledWorkout) => (w.seriesId ? useStore.getState().scheduledWorkouts.filter((x) => x.seriesId === w.seriesId && x.date >= w.date && !x.status && !x.doneLogId) : []);

/** A whole day's plan onto another day: planned items, and its meals as planned food. Nothing is copied twice. */
export function copyDay(from: string, to: string): number {
  const s = useStore.getState(), today = todayKey();
  let made = 0;
  for (const w of s.scheduledWorkouts.filter((x) => x.date === from)) if (copyItem(w, to)) made++;
  const food = s.entries.filter((e) => e.date === from && !e.skipped);
  const there = new Set(s.entries.filter((e) => e.date === to).map((e) => `${e.meal}|${e.foodId}|${e.grams}`));
  for (const x of copyPlan(food, to, today)) if (!there.has(`${x.meal}|${x.foodId}|${x.grams}`)) { s.addEntry({ ...x, planned: true, food: { ...x.food, id: x.foodId } as never }); made++; }
  return made;
}
export type { PlannedExercise };
