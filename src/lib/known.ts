import { dataQuality } from './foods';
import type { LogEntry } from './types';

export type Sure = ReturnType<typeof dataQuality>['level'];
const ORDER: Sure[] = ['measured', 'label', 'calculated', 'yours'];
/** The share of eaten calories behind each kind of source, in whole percents that add up to 100. */
export function sourceShare(entries: Pick<LogEntry, 'food' | 'grams' | 'planned' | 'skipped'>[]): { level: Sure; pct: number }[] {
  const by = new Map<Sure, number>();
  for (const e of entries) {
    const k = ((e.food.per100.kcal ?? 0) * e.grams) / 100;
    if (e.planned || e.skipped || k <= 0) continue;
    const l = dataQuality(e.food).level; by.set(l, (by.get(l) ?? 0) + k);
  }
  const all = [...by.values()].reduce((a, b) => a + b, 0);
  if (!all) return [];
  const out = ORDER.filter((l) => by.has(l)).map((level) => ({ level, pct: Math.max(1, Math.round((by.get(level)! / all) * 100)) }));
  const top = out.reduce((a, b) => (b.pct > a.pct ? b : a)); top.pct += 100 - out.reduce((a, b) => a + b.pct, 0);
  return out;
}
