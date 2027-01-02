import { energy } from '@/lib/show';
import { createContext, useContext } from 'react';
import { Plus } from 'lucide-react';
import type { Food, Meal } from '@/lib/types';
import { useStore } from '@/store/useStore';
import { dbServing, spooned, servingMeasure, type DbServing } from '@/lib/dbServing';
import { usualServing } from '@/lib/usualServing';
import { avoidSet, foodAllergens } from '@/lib/allergens';
import { splitName } from '@/lib/foods';
import { NO_MEAL, mealLabel, rememberMeal } from '@/lib/meals';
import { nutrientsFor } from '@/lib/nutrition';
import { planDay } from './DiaryOrPlan';
import { todayKey } from '@/lib/dates';
import { haptic, tappedTwice, toast } from './fx';

export interface QuickTo { date: string; meal?: Meal; plan?: boolean; photoId?: string }
/** Why this food opens instead of being added in one tap: it needs a look first. */
export function needsLook(food: Food, avoid: string[], s: DbServing = dbServing(food)): boolean {
  // Nobody eats 100 g of cinnamon: when the record's serving is far more than anyone has, ask how much.
  if (s.unit === 'g' && s.grams >= 50 && spooned(food)) return true;
  return !!food.checkNote || food.per100.kcal == null || foodAllergens(food, avoid).length > 0 || s.grams > usualServing(food).grams * 5;
}

/** Logs one serving exactly as the food's record gives it. False when the food should be opened instead. */
export function quickAdd(food: Food, to: QuickTo): boolean {
  const st = useStore.getState(), s = dbServing(food);
  if (to.photoId || needsLook(food, avoidSet(st.profile), s)) return false;
  if (tappedTwice(`quick:${food.id}`)) return true;
  const planned = !!to.plan || to.date > todayKey(), meal = to.meal ?? NO_MEAL, measure = servingMeasure(food, s);
  st.rememberFood(food);
  const added = st.addEntry({ date: to.date, meal, food, grams: s.grams, ...(measure && { measure }), ...(planned ? { planned: true } : to.date === todayKey() ? { time: new Date().toTimeString().slice(0, 5) } : {}) });
  if (!planned) rememberMeal(meal);
  haptic(12);
  const n = nutrientsFor(food.per100, s.grams), name = splitName(food.name).title;
  toast(`${planned ? `Planned for ${planDay(to.date)}` : 'Added'}: ${name}, ${s.text} · ${energy(n.kcal ?? 0)}${to.meal && !planned ? ` · ${mealLabel(to.meal)}` : ''}`, { ms: 5000, action: { label: 'Undo', run: () => useStore.getState().removeEntry(added.id) } });
  return true;
}

/** What a food row does: add the original serving, or open the portion editor. Set once by the page. */
export const RowActions = createContext<{ add: (f: Food) => void; customise: (f: Food) => void } | null>(null);

/** Quick add, with Customise underneath: the same two choices on every food row. */
export function AddOrCustomise({ food, title }: { food: Food; title: string }) {
  const act = useContext(RowActions);
  if (!act) return null;
  return (
    <div className="flex shrink-0 flex-col items-center">
      <button type="button" onClick={() => act.add(food)} className="grid h-11 w-11 place-items-center rounded-full bg-raised text-accent transition active:scale-90" aria-label={`Quick add ${title}, ${dbServing(food).text}`} data-testid="food-plus"><Plus size={22} strokeWidth={2.5} /></button>
      <button type="button" onClick={() => { haptic(); act.customise(food); }} className="min-h-9 px-1.5 text-[13px] font-semibold text-silver" aria-label={`Customise the portion of ${title}`} data-testid="food-customise">Customise</button>
    </div>
  );
}
