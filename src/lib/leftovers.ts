import { addDays, todayKey } from './dates';
import type { PantryItem } from './grocery';
import type { Food, LogEntry } from './types';
import { useStore } from '@/store/useStore';

/** Cooked food keeps 3 to 4 days in the fridge (US food-safety advice). The earlier day is filled in, and can be changed. */
export const LEFTOVER_DAYS = 3;
export type LeftoverFood = LogEntry['food'] & { id: string };

export const snapshot = (f: Pick<Food, 'id' | 'name' | 'state' | 'per100' | 'source' | 'fdcId' | 'ref' | 'sourceNote'>): LeftoverFood => ({ id: f.id, name: f.name, state: f.state, per100: { ...f.per100 }, source: f.source, fdcId: f.fdcId, ref: f.ref, sourceNote: f.sourceNote });

/** Puts cooked food that's left over in the pantry. More of the same dish with the same date is added together. */
export function addLeftover(pantry: PantryItem[], food: LeftoverFood, name: string, grams: number, useBy: string, now: number, id: string): PantryItem[] {
  const same = pantry.find((p) => p.left?.id === food.id && p.useBy === useBy);
  if (same) return pantry.map((p) => (p === same ? { ...p, qty: (p.qty ?? 0) + grams, updatedAt: now } : p));
  return [...pantry, { id, name, qty: grams, unit: 'g', useBy, left: food, updatedAt: now }];
}
/** What's in the pantry once some of it has been eaten. Under 5 g left counts as finished. */
export const eatFrom = (pantry: PantryItem[], id: string, grams: number, now: number): PantryItem[] =>
  pantry.flatMap((p) => (p.id !== id ? [p] : (p.qty ?? 0) - grams < 5 ? [] : [{ ...p, qty: Math.round((p.qty ?? 0) - grams), updatedAt: now }]));

export function keepLeftovers(food: LeftoverFood, name: string, grams: number, useBy = addDays(todayKey(), LEFTOVER_DAYS)) {
  const st = useStore.getState();
  st.setPantry(addLeftover(st.pantry, food, name, Math.round(grams), useBy, Date.now(), crypto.randomUUID()));
}

/** What needs using in the next two days (today and dates just passed included, older than a week forgotten). */
export function useSoon(pantry: PantryItem[], today: string): { soon: PantryItem[]; past: PantryItem[] } {
  const dated = pantry.filter((p) => p.useBy && p.useBy >= addDays(today, -7));
  return { soon: dated.filter((p) => p.useBy! >= today && p.useBy! <= addDays(today, 2)), past: dated.filter((p) => p.useBy! < today) };
}

/** Names of raw food at home that's still in date, the soonest to go off first. */
export const toCookWith = (pantry: PantryItem[], today: string): string[] =>
  [...pantry].filter((p) => !p.left && (!p.useBy || p.useBy >= today)).sort((a, b) => (a.useBy ?? '9999').localeCompare(b.useBy ?? '9999')).map((p) => p.name);

/** One plain line for Coach: what's at home, soonest to use first. */
export function pantryForCoach(pantry: PantryItem[], today: string): string[] {
  if (!pantry.length) return [];
  const day = (d: string) => (d < today ? `past its date (${d}), do not suggest eating it` : d === today ? 'use today' : `use by ${d}`);
  const list = [...pantry].sort((a, b) => (a.useBy ?? '9999').localeCompare(b.useBy ?? '9999')).slice(0, 40)
    .map((p) => `${p.name.slice(0, 60)}${p.left ? ' (cooked leftovers)' : ''}${p.qty ? ` ${p.qty} ${p.unit ?? 'g'}` : ''}${p.useBy ? `, ${day(p.useBy)}` : ''}`);
  return [`Food they have at home: ${list.join('; ')}. When they ask what to eat or cook, use these first, starting with the soonest date.`];
}
