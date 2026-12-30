/**
 * Per-day adjustments to the calorie budget, both chosen by the person:
 * - how much of the exercise calories to eat back (0–100 %; burn estimates are rough, so many pick 50 %),
 * - extra calories on chosen training days (e.g. +300 kcal Mon, Wed, Fri).
 * And "where did it come from": which foods gave the day's protein, fibre, sodium…
 */
import { amountOf } from './nutrition.js';
import type { LogEntry, Per100, Profile, Settings } from './types.js';
import { dailyTargets, type Targets } from './energy.js';
import { fromKey } from './dates.js';

/** Share of exercise calories added to the budget (0 when switched off). */
export function burnedShare(s: Pick<Settings, 'addBurned' | 'burnedPct'>): number {
  if (!s.addBurned) return 0;
  const p = s.burnedPct ?? 100;
  return Math.max(0, Math.min(100, p)) / 100;
}

/** Extra calories for a date when it is one of the person's training days. */
export function trainingExtra(s: Pick<Settings, 'trainingDays' | 'trainingExtraKcal'>, date: string): number {
  if (!s.trainingDays?.length || !s.trainingExtraKcal) return 0;
  return s.trainingDays.includes(fromKey(date).getDay()) ? s.trainingExtraKcal : 0;
}

/** The day's targets after the person's own adjustments. */
export function adjustTargets<T extends { kcal: number }>(t: T | null, s: Pick<Settings, 'addBurned' | 'burnedPct' | 'trainingDays' | 'trainingExtraKcal'>, date: string, burned: number): T | null {
  if (!t) return t;
  const add = Math.round(burned * burnedShare(s)) + trainingExtra(s, date);
  return add ? { ...t, kcal: t.kcal + add } : t;
}

/** One day's targets, the way Home shows them. Every screen that compares with a day uses this, so they always agree. */
export function targetsFor(date: string, st: { profile: Profile | null | undefined; settings: Pick<Settings, 'addBurned' | 'burnedPct' | 'trainingDays' | 'trainingExtraKcal'>; exercises: { date: string; kcal: number }[] }, proteinGoal: number): Targets | null {
  const burned = st.exercises.reduce((a, e) => (e.date === date ? a + e.kcal : a), 0);
  return adjustTargets(st.profile ? dailyTargets(st.profile, proteinGoal) : null, st.settings, date, burned);
}

export interface Source { name: string; amount: number; share: number; ids: string[] }

/**
 * Which eaten foods gave a nutrient, biggest first (same food logged twice is added up).
 * Foods with no value for it are counted in `unknown` rather than as zero.
 */
export function nutrientSources(entries: LogEntry[], key: keyof Per100): { list: Source[]; total: number; unknown: number } {
  const by = new Map<string, Source>();
  let total = 0, unknown = 0;
  for (const e of entries) {
    if (e.planned || e.foodId === 'photo-only') continue;
    const v = amountOf(e.food.per100, key, e.grams);
    if (v == null) { unknown++; continue; }
    if (v <= 0) continue;
    total += v;
    const k = e.food.name;
    const cur = by.get(k) ?? { name: k, amount: 0, share: 0, ids: [] };
    cur.amount += v; cur.ids.push(e.id);
    by.set(k, cur);
  }
  const list = [...by.values()].map((s) => ({ ...s, share: total ? s.amount / total : 0 })).sort((a, b) => b.amount - a.amount);
  return { list, total, unknown };
}
