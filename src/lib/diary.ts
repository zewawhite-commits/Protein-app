/**
 * Shared diary rules for the Day, Calendar, All days and Photos views, so all four agree.
 * An empty day is "not logged", never "0 kcal eaten".
 */
import { freshPlates } from './plates';
import type { LogEntry, Meal } from './types.js';

export type DayStatus = 'complete' | 'partial' | 'planned' | 'empty';

const MAIN: Meal[][] = [['breakfast', 'brunch'], ['lunch', 'brunch'], ['dinner']];
export const isPhotoOnly = (e: LogEntry) => e.foodId === 'photo-only';
/** Food the person actually ate (planned, skipped and photo-only entries don't count). */
export const eatenOf = (list: LogEntry[]) => list.filter((e) => !e.planned && !isPhotoOnly(e));

/**
 * Complete when the person marked the day done, or breakfast, lunch and dinner all have food.
 * Partial when something was eaten; planned when only planned meals exist; else empty.
 */
export function dayStatus(list: LogEntry[], markedDone?: boolean): DayStatus {
  const eaten = eatenOf(list);
  if (markedDone && eaten.length) return 'complete';
  if (eaten.length && MAIN.every((ms) => eaten.some((e) => ms.includes(e.meal)))) return 'complete';
  if (eaten.length) return 'partial';
  if (list.some((e) => e.planned && !e.skipped)) return 'planned';
  return 'empty';
}

export const STATUS_LABEL: Record<DayStatus, string> = { complete: 'Complete', partial: 'Partly logged', planned: 'Planned only', empty: 'Not logged' };

/**
 * Copy entries to another day (and optionally another meal). Food copied to a day in the
 * future is a plan, not food eaten. The copies are new entries; the originals stay.
 */
export function copyPlan(list: LogEntry[], date: string, today: string, meal?: Meal) {
  const plate = freshPlates();
  return list.map((e) => ({ date, meal: meal ?? e.meal, food: e.food, foodId: e.foodId, grams: e.grams, measure: e.measure, time: e.time, plate: plate(e.plate), planned: date > today ? true : undefined }));
}

/** Days grouped by ISO week (Monday start) or by month, newest first. */
export function groupKey(date: string, by: 'week' | 'month'): string {
  if (by === 'month') return date.slice(0, 7);
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
