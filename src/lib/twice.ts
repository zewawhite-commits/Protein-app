import { useStore } from '@/store/useStore';
import { mealLabel } from './meals';
import type { LogEntry } from './types';

const SOON = 10 * 60_000;
/** The same food, amount, meal and day added again within ten minutes: probably a second tap. Adding several foods at once is on purpose. */
export function loggedTwice(before: LogEntry[], after: LogEntry[]): LogEntry | null {
  if (after.length !== before.length + 1) return null;
  const e = after[after.length - 1];
  if (e.planned || e.plate || before.includes(e)) return null;
  return before.some((x) => !x.planned && !x.skipped && !x.plate && x.foodId === e.foodId && x.date === e.date && x.meal === e.meal && x.grams === e.grams && Math.abs(e.loggedAt - x.loggedAt) < SOON) ? e : null;
}

/** Says so, with Undo, when something was logged twice. */
export function watchTwice(say: (text: string, undo: () => void) => void): () => void {
  return useStore.subscribe((s, was) => {
    if (s.entries === was.entries) return;
    const e = loggedTwice(was.entries, s.entries);
    // After the screen's own "Added" message.
    if (e) setTimeout(() => { if (useStore.getState().entries.some((x) => x.id === e.id)) say(`That’s in ${mealLabel(e.meal).toLowerCase()} twice now`, () => useStore.getState().removeEntry(e.id)); }, 350);
  });
}
