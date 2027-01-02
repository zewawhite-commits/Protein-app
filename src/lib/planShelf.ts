/**
 * Meal plans and workout programmes a person keeps: which one is in use, which are waiting, paused
 * or finished, and earlier versions of each. Saving never starts a plan, and only one of each kind
 * is in use at a time. Pure and tested.
 */
import type { DayPlan } from './plan.js';
import type { SavedPlan } from './types.js';
import type { WorkoutPlan } from './workout.js';
import { addDays, fromKey } from './dates.js';

export type PlanStatus = 'draft' | 'saved' | 'active' | 'paused' | 'completed';
export interface Shelved {
  id: string; title: string; createdAt: number; updatedAt?: number;
  /** What the person set. None = saved (plans from before statuses existed). */
  status?: PlanStatus;
  statusAt?: number;
  /** First and last day, once it's been started (YYYY-MM-DD). */
  startDate?: string; endDate?: string;
  /** Its days were put in the weekly planner. */
  inPlanner?: boolean;
}
export interface MealVersion { at: number; title: string; plan: DayPlan; days?: DayPlan[] }
export interface WorkoutVersion { at: number; title: string; plan: WorkoutPlan }
export interface SavedWorkout extends Shelved { plan: WorkoutPlan; versions?: WorkoutVersion[] }

/** The one in use: two phones can each start one, so the latest start wins. */
export function activeOf<T extends Shelved>(list: T[]): T | undefined {
  return list.reduce<T | undefined>((a, x) => (x.status === 'active' && (!a || (x.statusAt ?? 0) > (a.statusAt ?? 0)) ? x : a), undefined);
}

/** What to show: a plan whose days are over is finished, and it stays in the list. */
export function statusOf<T extends Shelved>(x: T, list: T[], today: string): PlanStatus {
  if (x.status !== 'active') return x.status ?? 'saved';
  if (activeOf(list)?.id !== x.id) return 'saved';
  return x.endDate && x.endDate < today ? 'completed' : 'active';
}
export const STATUS_LABEL: Record<PlanStatus, string> = { draft: 'Draft', saved: 'Saved', active: 'In use', paused: 'Paused', completed: 'Finished' };

/** Give one plan a status. Starting it puts the one that was in use back under Saved. */
export function withStatus<T extends Shelved>(list: T[], id: string, status: PlanStatus, dates: { startDate?: string; endDate?: string; inPlanner?: boolean } = {}, now = Date.now(), one = true): T[] {
  return list.map((x) => {
    if (x.id === id) return { ...x, ...dates, status, statusAt: now, updatedAt: now };
    return one && status === 'active' && x.status === 'active' ? { ...x, status: 'saved' as const, statusAt: now, updatedAt: now } : x;
  });
}

const GAP = 10 * 60_000, KEEP = 5;
/**
 * Keep the plan as it was before a change. Small changes made in one sitting count as one version;
 * a change made by AI always gets its own. The very first version is never dropped.
 */
export function keepVersion<V extends { at: number }>(versions: V[] | undefined, before: V, always = false): V[] {
  const v = versions ?? [];
  if (!always && v[0] && before.at - v[0].at < GAP) return v;
  const all = [before, ...v];
  return all.length <= KEEP ? all : [...all.slice(0, KEEP - 1), all[all.length - 1]];
}

export const daysOf = (p: { plan: DayPlan; days?: DayPlan[] }): DayPlan[] => (p.days?.length ? p.days : [p.plan]);

/** Last day of a plan that runs `times` times over. */
export const endOf = (start: string, days: number, times = 1) => addDays(start, Math.max(1, days * times) - 1);

/** Which day of the plan a date is (0-based), or null outside it. */
export function planDayOn(p: Shelved & { plan: DayPlan; days?: DayPlan[] }, date: string): number | null {
  if (!p.startDate || date < p.startDate || (p.endDate && date > p.endDate)) return null;
  const n = Math.round((Date.parse(`${date}T12:00:00Z`) - Date.parse(`${p.startDate}T12:00:00Z`)) / 864e5);
  return n % daysOf(p).length;
}

/** A routine the person made with Coach: habits, drinking or mobility. Several can run at once. */
export type WellnessKind = 'habit' | 'hydration' | 'mobility';
export interface WellnessPlan extends Shelved {
  kind: WellnessKind;
  steps: string[];
  /** Days it's for (0 = Sunday). None = every day. */
  weekdays?: number[];
  /** Reminder time, HH:MM. */
  time?: string;
  /** Hydration: the day's goal. */
  goalMl?: number;
}

type OldWorkout = { plan: WorkoutPlan; createdAt: number; id?: string } | null | undefined;
/** The single workout guide from before programmes were a list: file it once, still in use. */
export function fileWorkout(list: SavedWorkout[] | undefined, old: OldWorkout, deleted: Record<string, number> = {}, name?: string): SavedWorkout[] {
  const all = list ?? [];
  if (!old?.plan?.days || old.id) return all;
  const id = `wp-${old.createdAt}`;
  if (all.some((x) => x.id === id) || deleted[id]) return all;
  return [{ id, title: name || old.plan.title || 'Workout plan', createdAt: old.createdAt, plan: old.plan, status: 'active', statusAt: old.createdAt }, ...all];
}
/** The programme in use, in the shape the rest of the app reads. */
export function inUse(list: SavedWorkout[]): { plan: WorkoutPlan; createdAt: number; id: string } | null {
  const a = activeOf(list);
  return a ? { plan: a.plan, createdAt: a.createdAt, id: a.id } : null;
}

const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
/** The dates a weekly programme falls on: its own weekdays, or spread over the week when it has none. */
export function workoutDates(plan: WorkoutPlan, start: string, weeks: number): { date: string; day: number }[] {
  const first = (new Date(`${start}T12:00:00Z`).getUTCDay() + 6) % 7;
  const out: { date: string; day: number }[] = [];
  plan.days.forEach((d, i) => {
    const w = WEEK.indexOf((d.weekday ?? '').slice(0, 3).toLowerCase());
    const at = w >= 0 ? (w - first + 7) % 7 : Math.floor((i * 7) / plan.days.length);
    for (let k = 0; k < weeks; k++) out.push({ date: addDays(start, at + k * 7), day: i });
  });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

const WEEKDAY = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
/** Which day of a plan "swap Thursday's lunch" is about: the one named, else today's, else the first. */
export function askedDay(q: string, p: SavedPlan, today: string): number {
  const t = q.toLowerCase(), days = daysOf(p), n = Number(/\bday (\d+)\b/.exec(t)?.[1]);
  if (n >= 1 && n <= days.length) return n - 1;
  const named = WEEKDAY.findIndex((d) => t.includes(d)), ahead = /\btomorrow\b/.test(t) ? 1 : named < 0 ? 0 : (named - fromKey(today).getDay() + 7) % 7;
  // A plan that isn't running yet counts from its own first day.
  return planDayOn(p, addDays(today, ahead)) ?? (named >= 0 && p.startDate ? Array.from({ length: Math.min(7, days.length) }, (_, i) => i).find((i) => fromKey(addDays(p.startDate!, i)).getDay() === named) : undefined) ?? 0;
}
