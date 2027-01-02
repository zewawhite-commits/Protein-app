import { toast } from '@/components/fx';
import { allFoods, foodById, loadAllFoods } from './foods';
import type { Food } from './types';

/**
 * Corrections the owner has approved after a report. They're fetched quietly, kept on the phone so they also work offline,
 * and laid over the food's record wherever it comes from. Food already in the diary keeps the numbers it was logged with.
 */
export interface FoodFix { name: string; at: string; per100?: Partial<Record<string, number>> }
export interface MyReport { id: string; name: string; at: string; told?: boolean }
const KEY = 'nutivili-food-fixes', MINE = 'nutivili-food-reports', EVERY = 3 * 3600e3;
const read = <T,>(k: string, none: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? none; } catch { return none; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or off */ } };
let fixes: Record<string, FoodFix> | null = null;
const all = () => (fixes ??= read<{ fixes?: Record<string, FoodFix> }>(KEY, {}).fixes ?? {});

/** The food with its approved correction, or as it was. */
export function corrected<T extends Food>(f: T): T {
  const x = all()[f.id];
  return x?.per100 && f.corrected !== x.at ? { ...f, per100: { ...f.per100, ...x.per100 }, corrected: x.at, checkNote: undefined } : f;
}
/** The foods kept in the app are changed where they are, so search, recipes and Coach all see the same numbers. */
function patchLoaded() {
  if (!allFoods().length) return;
  for (const id of Object.keys(all())) { const f = foodById(id); if (f) Object.assign(f, corrected(f)); }
}

export const myReports = (): MyReport[] => read<MyReport[]>(MINE, []);
export type ReportState = 'waiting' | 'corrected' | 'checked';
export const stateOf = (r: MyReport): ReportState => { const x = all()[r.id]; return !x || x.at <= r.at ? 'waiting' : x.per100 ? 'corrected' : 'checked'; };
export const rememberReport = (id: string, name: string) => write(MINE, [{ id, name, at: new Date().toISOString() }, ...myReports().filter((r) => r.id !== id)].slice(0, 50));

/** Tells someone once that a food they reported has been dealt with. */
function tell() {
  const list = myReports(), news = list.filter((r) => !r.told && stateOf(r) !== 'waiting');
  if (!news.length) return;
  write(MINE, list.map((r) => (news.includes(r) ? { ...r, told: true } : r)));
  const [r] = news;
  toast(news.length > 1 ? `${news.length} foods you reported have been checked` : stateOf(r) === 'corrected' ? `${r.name} is corrected. Thank you for telling us.` : `We checked ${r.name}: the numbers match its source.`, { ms: 6000 });
}

/** Gets the newest corrections when the ones on the phone are old, or something reported is still waiting. */
export async function fetchFixes(now = Date.now(), force = false): Promise<void> {
  const had = read<{ at?: number }>(KEY, {});
  if (force || !had.at || now - had.at > EVERY || myReports().some((r) => stateOf(r) === 'waiting')) {
    try {
      const r = await fetch('/api/feedback');
      const d = r.ok ? ((await r.json()) as { fixes?: Record<string, FoodFix> }) : null;
      if (d?.fixes) { fixes = d.fixes; write(KEY, { at: now, fixes }); }
    } catch { /* offline: the ones on the phone are used */ }
  }
}
export async function loadFixes(): Promise<void> {
  await fetchFixes();
  if (Object.keys(all()).length) { await loadAllFoods().catch(() => undefined); patchLoaded(); }
  tell();
}
