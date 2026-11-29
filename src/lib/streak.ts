/** Logging streaks: counted from the days the person actually logged food (planned meals don't count). */
import { addDays } from './dates';
import type { LogEntry } from './types';

export const MILESTONES = [3, 7, 14, 30, 60, 100, 180, 365];

export function loggedDays(entries: LogEntry[]): Set<string> {
  return new Set(entries.filter((e) => !e.planned).map((e) => e.date));
}

/** Current streak (today counts if logged; if today isn't logged yet the streak up to yesterday still stands), longest, total. */
export function loggingStreak(entries: LogEntry[], today: string): { current: number; longest: number; total: number; loggedToday: boolean } {
  const days = loggedDays(entries);
  const loggedToday = days.has(today);
  let current = 0;
  for (let d = loggedToday ? today : addDays(today, -1); days.has(d); d = addDays(d, -1)) current++;
  const sorted = [...days].sort();
  let longest = 0, run = 0, prev = '';
  for (const d of sorted) { run = prev && addDays(prev, 1) === d ? run + 1 : 1; longest = Math.max(longest, run); prev = d; }
  return { current, longest, total: days.size, loggedToday };
}
