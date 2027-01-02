/** Where a plan's meals and workouts land in the weekly planner. */
import type { CustomFood, Food, LogEntry, SavedPlan } from './types';
import { confidentMatch } from './foods';
import { todayKey, addDays } from './dates';
import { daysOf, planDayOn, workoutDates, type SavedWorkout } from './planShelf';
import { useStore } from '@/store/useStore';
import type { PlanItem } from './plan';

/** Our food record for something in a plan: the exact one the person picked, else the closest confident match. */
export function planFood(it: PlanItem, custom: CustomFood[], byId?: Map<string, Food>): Food | undefined {
  const own = it.foodId && ((custom.find((c) => c.id === it.foodId) as Food | undefined) ?? byId?.get(it.foodId));
  return own || confidentMatch([...it.searchQueries, it.localName, it.name].filter(Boolean), { custom });
}

/** At most two weeks of meals are put in the planner at once, so it stays readable. */
export const AHEAD = 14;
export type PlannedFood = { date: string; meal: LogEntry['meal']; food: Food; grams: number };

/** The plan's meals from `from` on. Foods we have no record for are counted, never guessed. */
export function mealsAhead(p: SavedPlan, from: string, custom: CustomFood[], byId?: Map<string, Food>): { rows: PlannedFood[]; missing: number } {
  const rows: PlannedFood[] = []; let missing = 0;
  const days = daysOf(p);
  for (let i = 0; i < AHEAD; i++) {
    const date = addDays(from, i), n = planDayOn(p, date);
    if (n == null) continue;
    for (const m of days[n].meals) for (const it of m.items) {
      const food = planFood(it, custom, byId);
      if (food) rows.push({ date, meal: m.meal, food, grams: Math.round(it.grams * (m.scale ?? 1)) }); else missing++;
    }
  }
  return { rows, missing };
}

/** Put (or refresh) the plan's meals in the planner. Meals already eaten, cooked or skipped stay as they are. */
export function placeMeals(p: SavedPlan, custom: CustomFood[], byId?: Map<string, Food>): { meals: number; missing: number } {
  const from = p.startDate && p.startDate > todayKey() ? p.startDate : todayKey();
  const { rows, missing } = mealsAhead(p, from, custom, byId);
  const meals = useStore.getState().placePlanMeals(p.id, rows);
  return { meals, missing };
}

/** Put (or refresh) a programme's workouts in the planner until its last day (12 weeks at most). */
export function placeWorkouts(p: SavedWorkout): number {
  if (!p.startDate) return 0;
  const today = todayKey(), end = p.endDate ?? addDays(p.startDate, 27);
  const weeks = Math.min(12, Math.max(1, Math.ceil(((Date.parse(end) - Date.parse(p.startDate)) / 864e5 + 1) / 7)));
  return useStore.getState().placePlanWorkouts(p, workoutDates(p.plan, p.startDate, weeks).filter((x) => x.date >= today && x.date <= end));
}

/** After a change made outside the plan's own screen: the planner follows the plan in use. */
export function refreshMeals(id: string): void {
  const s = useStore.getState(), p = s.savedPlans.find((x) => x.id === id);
  if (p?.inPlanner && p.status === 'active') placeMeals(p, s.customFoods);
}
