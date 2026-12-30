import type { SleepEntry } from './types.js';

/** A night can be empty (0 hours) on a day that only has naps, or after the night was removed. */
export const napHours = (e?: SleepEntry): number => (e?.naps ?? []).reduce((a, n) => a + n.minutes, 0) / 60;
/** Night plus naps, in hours. */
export const sleepTotal = (e?: SleepEntry): number => (e?.hours ?? 0) + napHours(e);
export const hasSleep = (e?: SleepEntry): e is SleepEntry => sleepTotal(e) > 0;

/** Average hours a night over the last 7 days up to `date`. Days with only a nap aren't counted as a night. */
export function sleepAverage(sleep: Record<string, SleepEntry>, date: string, days = 7): { avg: number; nights: number } | null {
  const d0 = new Date(`${date}T12:00:00`);
  const hs: number[] = [];
  for (let i = 0; i < days; i++) { const h = sleep[new Date(d0.getTime() - i * 864e5).toISOString().slice(0, 10)]?.hours; if (h) hs.push(h); }
  return hs.length ? { avg: hs.reduce((a, b) => a + b, 0) / hs.length, nights: hs.length } : null;
}

/**
 * One day's sleep from two devices: the later edit of the night wins, and naps from both are kept
 * unless they were removed on either.
 */
export function mergeSleepDay(a: SleepEntry, b: SleepEntry, deleted: Record<string, number> = {}): SleepEntry {
  const [newer, older] = (b.updatedAt ?? 0) > (a.updatedAt ?? 0) ? [b, a] : [a, b];
  const naps = [...new Map([...(older.naps ?? []), ...(newer.naps ?? [])].map((n) => [n.id, n])).values()].filter((n) => !deleted[n.id]);
  const { naps: _drop, ...night } = newer;
  return naps.length ? { ...night, naps } : night;
}
