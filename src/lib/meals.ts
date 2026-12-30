/**
 * Meal slots. Everyone has the four main ones; people who eat more often can switch on up
 * to three more in Settings (Meals per day: 4–7).
 */
import { useMemo } from 'react';
import { useStore } from '@/store/useStore';
import type { BaseMeal, Meal } from './types';

const DEFAULT_LABELS: Record<BaseMeal, string> = {
  breakfast: 'Breakfast', brunch: 'Brunch', snack: 'Snack', lunch: 'Lunch', snack2: 'Afternoon snack', dinner: 'Dinner', snack3: 'Evening snack', extra: 'Late meal', other: 'Other food',
};
/** Meal names, including the person's own names for their sections (kept in step with Settings). */
export const MEAL_LABELS: Record<string, string> = { ...DEFAULT_LABELS };
export const defaultMealName = (m: Meal) => (DEFAULT_LABELS as Record<string, string>)[m] ?? 'Meal';
/** A section the person added themselves (no limit on how many). */
export const isCustomMeal = (m: string): m is `m-${string}` => /^m-[a-z0-9]+$/.test(m);
export const isMeal = (m: string | null | undefined): m is Meal => !!m && (m in DEFAULT_LABELS || isCustomMeal(m));

/**
 * The person's own Diary sections: which of the eight slots they use, in their order, with their
 * own names ("Pre-workout", "Morning snack") and usual times. Unset = the standard sections.
 */
export interface MealSetup { order: Meal[]; names?: Partial<Record<Meal, string>>; times?: Partial<Record<Meal, string>>; /** Made with "Add meal" only: the standard sections still hide when empty, as before. */ quick?: boolean }
export function applyMealSetup(setup?: MealSetup) {
  for (const k of Object.keys(DEFAULT_LABELS) as BaseMeal[]) MEAL_LABELS[k] = setup?.names?.[k]?.trim() || DEFAULT_LABELS[k];
  for (const k of Object.keys(setup?.names ?? {})) if (isCustomMeal(k)) MEAL_LABELS[k] = setup?.names?.[k as Meal]?.trim() || 'Meal';
}
applyMealSetup(useStore.getState().settings.mealSetup);
useStore.subscribe((s, prev) => { if (s.settings.mealSetup !== prev.settings.mealSetup) applyMealSetup(s.settings.mealSetup); });
/** Slots not in use yet, for a new section. */
export const freeSlots = (order: Meal[]) => MEAL_ORDER.filter((m) => m !== NO_MEAL && !order.includes(m));
/** A slot for a new section: a free standard one first, then a new one of their own — never a limit. */
export const newSlot = (order: Meal[]): Meal => freeSlots(order)[0] ?? `m-${Date.now().toString(36)}${Math.floor(Math.random() * 36).toString(36)}`;
/** Roughly when each standard section is, to put a new meal in its place in the day. */
const AROUND: Partial<Record<Meal, string>> = { breakfast: '08:00', brunch: '10:30', snack: '11:00', lunch: '13:00', snack2: '16:00', dinner: '19:00', snack3: '21:00', extra: '22:30' };
/** Adds a meal with its own name and time, in time order. A name they already have gives that meal back. */
export function addMealSection(setup: MealSetup | undefined, perDay: number, rawName: string, time?: string, used: Set<Meal> = new Set()): { setup: MealSetup; meal: Meal; existed: boolean } {
  const name = rawName.trim().slice(0, 30);
  const order = [...sectionsFor(setup, perDay)];
  const label = (m: Meal) => setup?.names?.[m]?.trim() || defaultMealName(m);
  const base: MealSetup = setup ?? { order, quick: true };
  const same = order.find((m) => label(m).toLowerCase() === name.toLowerCase());
  if (same) return { setup: time ? { ...base, order, times: { ...setup?.times, [same]: time } } : base, meal: same, existed: true };
  // Always a slot of its own: one that already has food in it would rename that food's meal.
  const taken = new Set<string>([...order, ...used, ...Object.keys(setup?.names ?? {})]);
  let meal: Meal, n = Date.now();
  do meal = `m-${(n++).toString(36)}`; while (taken.has(meal));
  const at = (m: Meal) => setup?.times?.[m] || AROUND[m];
  let i = time ? order.findIndex((m) => { const t = at(m); return !!t && t > time; }) : -1;
  if (!time) {
    const after = /morning|brunch|second breakfast/i.test(name) ? 'breakfast' : /afternoon|workout/i.test(name) ? 'lunch' : /evening|supper|late/i.test(name) ? 'dinner' : null;
    i = after && order.includes(after) ? order.indexOf(after) + 1 : -1;
  }
  order.splice(i < 0 ? order.length : i, 0, meal);
  return { setup: { ...base, order, names: { ...setup?.names, [meal]: name }, ...(time ? { times: { ...setup?.times, [meal]: time } } : {}) }, meal, existed: false };
}
/** The usual time the person gave a meal. */
export const mealTime = (m: Meal): string | undefined => useStore.getState().settings.mealSetup?.times?.[m] || undefined;
/** Every meal that can have food in it, in the person's order: their sections, the rest of the standard ones, then any they removed. */
export function allMeals(used: Iterable<Meal> = []): Meal[] {
  const { mealSetup, mealsPerDay } = useStore.getState().settings;
  return [...new Set<Meal>([...sectionsFor(mealSetup, mealsPerDay ?? 4), ...MEAL_ORDER.filter((m) => m !== NO_MEAL), ...used].filter((m) => m !== NO_MEAL)), NO_MEAL];
}
/** Sections in the person's order (their own setup, or the standard list for their meals per day). */
export function sectionsFor(setup: MealSetup | undefined, perDay = 4): Meal[] {
  return setup?.order?.length ? setup.order : mealsFor(perDay);
}
/** Day order. */
export const MEAL_ORDER: Meal[] = ['breakfast', 'brunch', 'snack', 'lunch', 'snack2', 'dinner', 'snack3', 'extra', 'other'];
/** Food added without a meal ("Add to food"). Meals are optional: it is its own section, shown only when used. */
export const NO_MEAL = 'other' as const;
export const EXTRA_MEALS: Meal[] = ['snack2', 'snack3', 'extra'];
export const mealLabel = (m: string) => MEAL_LABELS[m] ?? (isCustomMeal(m) ? 'Meal' : m);
/** The feed only knows the four main meals. */
export const feedMeal = (m: Meal): 'breakfast' | 'lunch' | 'dinner' | 'snack' => (m === 'brunch' ? 'breakfast' : m === 'breakfast' || m === 'lunch' || m === 'dinner' ? m : 'snack');

/** The slots to offer, in day order: the four main ones, plus any extras switched on. */
export function mealsFor(perDay = 4): Meal[] {
  const extras = EXTRA_MEALS.slice(0, Math.max(0, Math.min(3, perDay - 4)));
  return MEAL_ORDER.filter((m) => m !== NO_MEAL && (!EXTRA_MEALS.includes(m) || extras.includes(m)));
  // (Brunch is always offered: it's a main meal for many people.)
}

export function useMealOptions(current?: Meal) {
  const perDay = useStore((s) => s.settings.mealsPerDay ?? 4);
  const setup = useStore((s) => s.settings.mealSetup);
  return useMemo(() => {
    const list = [...sectionsFor(setup, perDay)];
    if (current && !list.includes(current)) list.push(current);
    return list.map((value) => ({ value, label: setup?.names?.[value]?.trim() || defaultMealName(value), time: setup?.times?.[value] }));
  }, [perDay, current, setup]);
}

/** "two eggs for pre-workout": the person's own meal, and the words without it. The standard meals are understood elsewhere. */
export function saidOwnMeal(text: string, meals: { value: Meal; label: string }[]): { meal: Meal; rest: string } | null {
  const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const t = plain(text);
  for (const m of [...meals].sort((a, b) => b.label.length - a.label.length)) {
    const l = plain(m.label);
    if (!l || (!isCustomMeal(m.value) && m.label === defaultMealName(m.value))) continue;
    const hit = new RegExp(`(^| )(for|as|at) (my |the )?${l}( |$)`, 'u').exec(t);
    if (!hit) continue;
    const words = l.split(' ').join('[^\\p{L}\\p{N}]+');
    return { meal: m.value, rest: text.replace(new RegExp(`(^|[^\\p{L}])(for|as|at)\\s+(my\\s+|the\\s+)?${words}(?![\\p{L}\\p{N}])`, 'iu'), '$1').replace(/\s+/g, ' ').trim() };
  }
  return null;
}

const LAST = 'nutivili-last-meal';
/** The meal to start with: the one just picked (within 45 minutes), so adding several foods keeps it; otherwise by the time of day. */
export function defaultMeal(byTime: Meal): Meal {
  try { const v = JSON.parse(localStorage.getItem(LAST) ?? 'null') as { meal: Meal; at: number } | null; if (v && Date.now() - v.at < 45 * 60e3) return v.meal; } catch { /* storage blocked */ }
  return byTime;
}
export function rememberMeal(meal: Meal) { try { localStorage.setItem(LAST, JSON.stringify({ meal, at: Date.now() })); } catch { /* storage blocked */ } }
