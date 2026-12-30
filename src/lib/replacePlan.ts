/**
 * "Replace" for a planned meal: the old plan stays until the new food is really added, so backing out loses
 * nothing. A new planned food takes its place; food eaten instead leaves the old plan marked as skipped.
 */
import { useStore } from '@/store/useStore';
import type { Meal } from './types';

let waiting: { ids: string[]; date: string; meal: Meal; known: Set<string> } | null = null;
let stop: (() => void) | null = null;

export function cancelReplace() { waiting = null; stop?.(); stop = null; }

export function startReplace(ids: string[], date: string, meal: Meal) {
  cancelReplace();
  waiting = { ids, date, meal, known: new Set(useStore.getState().entries.map((e) => e.id)) };
  stop = useStore.subscribe((s) => {
    const w = waiting;
    if (!w) return;
    const fresh = s.entries.find((e) => !w.known.has(e.id) && e.date === w.date && e.meal === w.meal && !e.skipped);
    if (!fresh) return;
    cancelReplace();
    const { removeEntry, updateEntry, entries } = useStore.getState();
    for (const id of w.ids) {
      if (!entries.some((e) => e.id === id && e.planned)) continue; // already answered or removed
      if (fresh.planned) removeEntry(id); else updateEntry(id, { skipped: true });
    }
  });
}
