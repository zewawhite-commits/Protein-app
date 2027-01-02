/** Small records the app keeps and syncs: saved library recipes, recipe collections and workouts put on a day. */
import { addDays, todayKey } from './dates';
import type { ExerciseType } from './exercise';

/** Still to do: not finished, partly done or skipped. */
export const isOpen = (w: ScheduledWorkout) => !w.doneLogId && !w.status;
export const isWorkout = (w: ScheduledWorkout) => !w.kind || w.kind === 'workout';

/** A library recipe someone saved (id like "nutivili:123"), with enough to show it offline. */
export interface CookSave {
  id: string; name: string; kcal?: number | null; protein?: number | null; minutes?: number | null; createdAt: number;
  /** A measured dish (its id is a food id), one of the person's own recipes, or, with nothing set, a full recipe with steps. */
  kind?: 'dish' | 'mine';
  /** What the recipe's row shows. */
  meal?: string; servings?: number | null; image?: string | null; plus?: boolean; source?: string; whole?: boolean;
}

/** The person's own collection of recipes: library ids ("nutivili:123") or their own saved recipe ids. */
export interface RecipeCollection { id: string; name: string; recipeIds: string[]; /** Name and numbers of each, so a collection also opens offline and on another phone. */ cards?: CookSave[]; createdAt: number; updatedAt: number }

/** What a planned item is about. Nothing set = a workout (how they were saved before the weekly planner). */
export type PlanKind = 'workout' | 'recovery' | 'supplement' | 'wellness' | 'body' | 'prep';
export interface PlannedExercise { name: string; sets?: number; reps?: number; kg?: number; /** Rest after each set, seconds. */ rest?: number }
/** What really happened, as the person said it. */
export interface PlanActual { minutes?: number; km?: number; kg?: number; exercises?: PlannedExercise[]; note?: string }

/** Something put on a day in the weekly planner. A workout comes from the library (workoutId), the person's routines (routineId) or their own words. */
export interface ScheduledWorkout {
  id: string; date: string; name: string; workoutId?: number; routineId?: string; /** From a workout programme: which one, and which day of it. */ planId?: string; planDay?: number; minutes?: number;
  kind?: PlanKind;
  /** Which activity a workout is (run, swim, weights…), so it's logged as the right one. */
  activity?: ExerciseType;
  time?: string; note?: string; km?: number; exercises?: PlannedExercise[];
  /** What the person said about it. No status = still to do. */
  status?: 'done' | 'partial' | 'skipped';
  actual?: PlanActual;
  /** The activity entry in the Diary that completing it made (or was matched to). */
  entryId?: string;
  /** The entry was already in the Diary and only matched, so undoing never deletes it. */
  matched?: boolean;
  /** Items made together by "repeat". */
  seriesId?: string;
  /** The day it was first planned for, when it was moved. */
  movedFrom?: string;
  /** Set when it was done (the workout log's id). */
  doneLogId?: string;
  createdAt: number; updatedAt?: number;
}

/** Scheduled workouts from before today that weren't done: offered kindly to move, never counted against anyone. */
export const missed = (list: ScheduledWorkout[], today = todayKey()) =>
  list.filter((w) => isWorkout(w) && isOpen(w) && w.date < today && w.date >= addDays(today, -14)).sort((a, b) => a.date.localeCompare(b.date));

/** The next day from `from` (inclusive) that has no workout on it, within two weeks; else `from`. */
export function nextFreeDay(list: ScheduledWorkout[], from = todayKey()): string {
  const busy = new Set(list.filter((w) => isWorkout(w) && isOpen(w)).map((w) => w.date));
  for (let i = 0; i < 14; i++) { const d = addDays(from, i); if (!busy.has(d)) return d; }
  return from;
}

/** Weekly repeat: the same workout on the same weekday for `weeks` weeks from `start`. */
export const weeklyDates = (start: string, weeks: number) => Array.from({ length: Math.max(1, Math.min(12, weeks)) }, (_, i) => addDays(start, i * 7));
