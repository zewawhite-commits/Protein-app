/**
 * The weekly planner. One list of planned items (store.scheduledWorkouts) plus the food entries marked as planned.
 * Progress is only ever counted from real records (food eaten, activities, water, sleep, steps), never from plans.
 */
import type { ExerciseEntry, ExerciseType } from './exercise';
import type { WorkoutLog } from './liveWorkout';
import type { LogEntry, SleepEntry, WeekCat } from './types';
import type { StepDay } from './activity';
import { isOpen, isWorkout, type PlanKind, type PlannedExercise, type ScheduledWorkout } from './schedule';
import { sleepTotal } from './sleep';
import { nutrientsFor } from './nutrition';

export type { WeekCat };
export const CATS: { id: WeekCat; label: string; sub: string }[] = [
  { id: 'meals', label: 'Meals', sub: 'Meals and recipes' },
  { id: 'workout', label: 'Exercise', sub: 'Gym, running, yoga and more' },
  { id: 'steps', label: 'Steps', sub: 'Your daily step goal' },
  { id: 'water', label: 'Water', sub: 'Your daily water goal' },
  { id: 'sleep', label: 'Sleep', sub: 'Your sleep goal' },
  { id: 'recovery', label: 'Rest & recovery', sub: 'Rest days and stretching' },
  { id: 'supplement', label: 'Supplements', sub: 'What you already take' },
  { id: 'wellness', label: 'Wellness', sub: 'Meditation, breathing, habits' },
  { id: 'body', label: 'Body check-ins', sub: 'Weigh-ins, photos, weekly review' },
  { id: 'prep', label: 'Food prep', sub: 'Shopping and cooking ahead' },
];
export const DEFAULT_CATS: WeekCat[] = ['meals', 'workout', 'steps', 'water', 'sleep'];

/** Quick picks for each kind. Supplements have none: the app never suggests what to take. */
export const IDEAS: Record<PlanKind, { name: string; activity?: ExerciseType }[]> = {
  workout: [
    { name: 'Strength training', activity: 'weights' }, { name: 'Gym', activity: 'weights' }, { name: 'Home workout', activity: 'hiit' }, { name: 'Running', activity: 'run' },
    { name: 'Jogging', activity: 'run' }, { name: 'Walking', activity: 'walk' }, { name: 'Cycling', activity: 'cycle' }, { name: 'Swimming', activity: 'swim' },
    { name: 'Yoga', activity: 'yoga' }, { name: 'Pilates', activity: 'yoga' }, { name: 'Cardio', activity: 'hiit' }, { name: 'Mobility', activity: 'yoga' }, { name: 'Dancing', activity: 'dance' }, { name: 'Sport', activity: 'sport' },
  ],
  recovery: [{ name: 'Rest day' }, { name: 'Stretching' }, { name: 'Foam rolling' }, { name: 'Early night' }],
  supplement: [],
  wellness: [{ name: 'Meditation' }, { name: 'Breathing exercise' }, { name: 'Journaling' }, { name: 'Reading' }, { name: 'Time outside' }, { name: 'No phone before bed' }],
  body: [{ name: 'Weigh-in' }, { name: 'Measurements' }, { name: 'Progress photo' }, { name: 'Weekly review' }],
  prep: [{ name: 'Grocery shopping' }, { name: 'Meal prep' }, { name: 'Batch cooking' }],
};
export const kindOf = (w: ScheduledWorkout): PlanKind => w.kind ?? 'workout';
export const activityOf = (w: Pick<ScheduledWorkout, 'activity' | 'name' | 'exercises'>): ExerciseType =>
  w.activity ?? IDEAS.workout.find((i) => i.name.toLowerCase() === w.name.toLowerCase())?.activity ?? (/run|jog/i.test(w.name) ? 'run' : /walk/i.test(w.name) ? 'walk' : /cycl|bike/i.test(w.name) ? 'cycle' : /swim/i.test(w.name) ? 'swim' : /yoga|pilates|stretch|mobility/i.test(w.name) ? 'yoga' : /hiit|cardio|circuit/i.test(w.name) ? 'hiit' : 'weights');

export type PlanStatus = 'open' | 'done' | 'partial' | 'skipped';
/** Where an item stands. If its Diary record was deleted later, it's to do again: the Diary is the truth. */
export function statusOf(w: ScheduledWorkout, rec: { exercises: ExerciseEntry[]; workoutLogs: WorkoutLog[] }): PlanStatus {
  if (w.status === 'skipped') return 'skipped';
  if (w.doneLogId && !rec.workoutLogs.some((l) => l.id === w.doneLogId)) return 'open';
  if (w.entryId && !rec.exercises.some((e) => e.id === w.entryId)) return 'open';
  return w.status ?? (w.doneLogId ? 'done' : 'open');
}
/** "45 min · 5 km · 4 exercises" */
export function planDetail(w: ScheduledWorkout, lb = false): string {
  const x = w.actual && w.status !== 'skipped' ? { ...w, ...w.actual } : w;
  const same = !w.actual?.minutes || w.actual.minutes === w.minutes;
  return [w.time, x.minutes ? `${x.minutes}${same || !w.minutes ? '' : ` of ${w.minutes}`} min` : '', x.km ? `${lb ? Math.round(x.km / 1.609344 * 10) / 10 : x.km} ${lb ? 'mi' : 'km'}` : '', w.actual?.kg ? load(w.actual.kg, lb) : '', x.exercises?.length ? `${x.exercises.length} exercise${x.exercises.length > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ');
}
const load = (kg: number, lb: boolean) => (lb ? `${Math.round(kg / 0.45359237 * 10) / 10} lb` : `${Math.round(kg * 10) / 10} kg`);
export const exerciseText = (e: PlannedExercise, lb = false) => [e.sets && e.reps ? `${e.sets} × ${e.reps}` : e.sets ? `${e.sets} sets` : e.reps ? `${e.reps} reps` : '', e.kg ? load(e.kg, lb) : '', e.rest ? `${e.rest} s rest` : ''].filter(Boolean).join(' · ');

/** An activity already in the Diary that is probably this planned workout, so it isn't added a second time. */
export function alreadyLogged(w: ScheduledWorkout, exercises: ExerciseEntry[], plans: ScheduledWorkout[]): ExerciseEntry | undefined {
  if (!isWorkout(w)) return undefined;
  const used = new Set(plans.filter((p) => p.id !== w.id).map((p) => p.entryId));
  return exercises.find((e) => e.date === w.date && !!e.source && e.source !== 'workout' && !used.has(e.id) && e.type === activityOf(w));
}

/** The dates a repeat falls on: the chosen weekdays (0 = Monday) for `weeks` weeks, from `start` on. */
export function repeatDates(start: string, days: number[], weeks: number, week: (d: string) => string[], add: (d: string, n: number) => string): string[] {
  const out: string[] = [];
  for (let w = 0; w < Math.min(12, Math.max(1, weeks)); w++) for (const [i, d] of week(add(start, w * 7)).entries()) if (days.includes(i) && d >= start) out.push(d);
  return out;
}

export interface WeekRecords { entries: LogEntry[]; exercises: ExerciseEntry[]; workoutLogs: WorkoutLog[]; water: Record<string, number>; sleep: Record<string, SleepEntry>; steps: Record<string, StepDay>; plans: ScheduledWorkout[] }
export interface WeekGoals { protein: (d: string) => number; steps: number; water: number; sleep: number; workouts?: number }
export interface ProgressRow { id: string; label: string; value: string; /** Each day: reached, some of it, nothing. */ days: ('full' | 'some' | 'none')[] }

const n = (v: number) => Math.round(v).toLocaleString();
/** The week so far, only for what the person tracks. */
export function weekProgress(days: string[], cats: WeekCat[], r: WeekRecords, g: WeekGoals): ProgressRow[] {
  const inWeek = new Set(days), rows: ProgressRow[] = [];
  const row = (id: string, label: string, value: string, of: (d: string) => number, goal: (d: string) => number) =>
    rows.push({ id, label, value, days: days.map((d) => { const v = of(d); return v <= 0 ? 'none' : v >= goal(d) ? 'full' : 'some'; }) });
  const count = (of: (d: string) => number, goal: (d: string) => number) => days.filter((d) => of(d) > 0 && of(d) >= goal(d)).length;
  if (cats.includes('meals')) {
    const eaten = r.entries.filter((e) => inWeek.has(e.date) && !e.planned && !e.skipped);
    const meals = new Set(eaten.map((e) => `${e.date}|${e.meal}`));
    row('meals', 'Meals logged', String(meals.size), (d) => [...meals].filter((k) => k.startsWith(d)).length, () => 1);
    const protein = (d: string) => eaten.filter((e) => e.date === d).reduce((a, e) => a + (nutrientsFor(e.food.per100, e.grams).protein ?? 0), 0);
    const goal = (d: string) => g.protein(d) || Infinity;
    if (days.some((d) => g.protein(d) > 0)) row('protein', 'Protein goal', `${count(protein, goal)} of 7 days`, protein, goal);
  }
  if (cats.includes('workout')) {
    const ex = r.exercises.filter((e) => inWeek.has(e.date)), minutes = ex.reduce((a, e) => a + e.minutes, 0);
    // A tracked workout writes one entry per exercise (no source), so it counts once, as its workout.
    const logs = r.workoutLogs.filter((l) => inWeek.has(l.date)), own = ex.filter((e) => e.source && e.source !== 'workout');
    const sessions = logs.length + own.length;
    row('workout', 'Workouts done', g.workouts ? `${sessions} of ${g.workouts}` : String(sessions), (d) => ex.filter((e) => e.date === d).length + logs.filter((l) => l.date === d).length, () => 1);
    row('minutes', 'Active minutes', `${n(minutes)} min`, (d) => ex.filter((e) => e.date === d).reduce((a, e) => a + e.minutes, 0), () => 1);
  }
  if (cats.includes('steps')) { const s = (d: string) => r.steps[d]?.steps ?? 0; row('steps', 'Steps', n(days.reduce((a, d) => a + s(d), 0)), s, () => g.steps); }
  if (cats.includes('water')) { const w = (d: string) => r.water[d] ?? 0; row('water', 'Water goal', `${count(w, () => g.water)} of 7 days`, w, () => g.water); }
  if (cats.includes('sleep')) { const s = (d: string) => sleepTotal(r.sleep[d]); row('sleep', 'Sleep goal', `${count(s, () => g.sleep)} of 7 nights`, s, () => g.sleep); }
  const habits = r.plans.filter((p) => inWeek.has(p.date) && ['recovery', 'supplement', 'wellness', 'body', 'prep'].includes(kindOf(p)) && cats.includes(kindOf(p) as WeekCat));
  if (habits.length) {
    const did = (p: ScheduledWorkout) => ['done', 'partial'].includes(statusOf(p, r));
    row('habits', 'Habits & check-ins', `${habits.filter(did).length} done`, (d) => habits.filter((p) => p.date === d && did(p)).length, (d) => habits.filter((p) => p.date === d).length);
  }
  return rows;
}

/** What's left and what's done on a day, for the overview (plans and planned meals). */
export function dayCounts(d: string, r: Pick<WeekRecords, 'entries' | 'plans' | 'exercises' | 'workoutLogs'>, cats: WeekCat[]) {
  const items = r.plans.filter((p) => p.date === d && cats.includes(kindOf(p) as WeekCat));
  const meals = cats.includes('meals') ? r.entries.filter((e) => e.date === d) : [];
  return {
    open: items.filter((p) => statusOf(p, r) === 'open').length + new Set(meals.filter((e) => e.planned && !e.skipped).map((e) => e.meal)).size,
    done: items.filter((p) => ['done', 'partial'].includes(statusOf(p, r))).length + new Set(meals.filter((e) => !e.planned && !e.skipped).map((e) => e.meal)).size,
  };
}
export { isOpen };
