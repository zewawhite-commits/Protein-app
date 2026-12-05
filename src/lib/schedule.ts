/** Small records the app keeps and syncs: saved library recipes, recipe collections and workouts put on a day. */
import { addDays, todayKey } from './dates';

/** A library recipe someone saved (id like "nutivili:123"), with enough to show it offline. */
export interface CookSave { id: string; name: string; kcal?: number | null; protein?: number | null; minutes?: number | null; createdAt: number }

/** The person's own collection of recipes: library ids ("nutivili:123") or their own saved recipe ids. */
export interface RecipeCollection { id: string; name: string; recipeIds: string[]; createdAt: number; updatedAt: number }

/** A workout put on a day: from the library (workoutId), the person's routines (routineId) or a typed name. */
export interface ScheduledWorkout {
  id: string; date: string; name: string; workoutId?: number; routineId?: string; minutes?: number;
  /** Set when it was done (the workout log's id). */
  doneLogId?: string;
  createdAt: number; updatedAt?: number;
}

/** Scheduled workouts from before today that weren't done: offered kindly to move, never counted against anyone. */
export const missed = (list: ScheduledWorkout[], today = todayKey()) =>
  list.filter((w) => !w.doneLogId && w.date < today && w.date >= addDays(today, -14)).sort((a, b) => a.date.localeCompare(b.date));

/** The next day from `from` (inclusive) that has no workout on it, within two weeks; else `from`. */
export function nextFreeDay(list: ScheduledWorkout[], from = todayKey()): string {
  const busy = new Set(list.filter((w) => !w.doneLogId).map((w) => w.date));
  for (let i = 0; i < 14; i++) { const d = addDays(from, i); if (!busy.has(d)) return d; }
  return from;
}

/** Weekly repeat: the same workout on the same weekday for `weeks` weeks from `start`. */
export const weeklyDates = (start: string, weeks: number) => Array.from({ length: Math.max(1, Math.min(12, weeks)) }, (_, i) => addDays(start, i * 7));
