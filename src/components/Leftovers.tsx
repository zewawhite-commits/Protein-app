import { energy } from '@/lib/show';
import { useEffect, useState } from 'react';
import { addDays, todayKey } from '@/lib/dates';
import { splitName } from '@/lib/foods';
import type { PantryItem } from '@/lib/grocery';
import { LEFTOVER_DAYS, eatFrom, keepLeftovers, type LeftoverFood } from '@/lib/leftovers';
import { mealLabel, useMealOptions } from '@/lib/meals';
import type { Food, Meal } from '@/lib/types';
import { useStore } from '@/store/useStore';
import { MealPicker } from './MealPicker';
import { NumField } from './NumField';
import { Sheet, fmt } from './ui';
import { haptic, tappedTwice, toast } from './fx';

/** "How much is left?": keeps the rest of a cooked dish in the pantry, with a day to eat it by. */
export function SaveLeftover({ food, grams, open, onClose }: { food: LeftoverFood; grams: number; open: boolean; onClose: () => void }) {
  const [g, setG] = useState<number | undefined>(grams), [by, setBy] = useState(addDays(todayKey(), LEFTOVER_DAYS));
  useEffect(() => { if (open) { setG(Math.round(grams)); setBy(addDays(todayKey(), LEFTOVER_DAYS)); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const name = splitName(food.name).title;
  return (
    <Sheet open={open} onClose={onClose} title="Keep leftovers">
      <div data-testid="leftover-sheet">
        <p className="text-[15px] font-semibold">{name}</p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block text-[14px] font-semibold">How much is left? (g)<NumField value={g} onValue={setG} className="field mt-1" aria-label="Grams left over" /></label>
          <label className="block text-[14px] font-semibold">Eat by<input type="date" value={by} min={todayKey()} onChange={(e) => e.target.value && setBy(e.target.value)} className="field mt-1" aria-label="Eat by" /></label>
        </div>
        <p className="mt-2 text-[13px] text-silver">Most cooked food keeps 3 to 4 days in the fridge. Rice and seafood are best sooner.</p>
        <button disabled={!g} onClick={() => { if (!g) return; haptic([10, 30, 10]); keepLeftovers(food, name, g, by); toast(`${fmt(g)} g of ${name.toLowerCase()} kept in your pantry`); onClose(); }} className="btn-primary mt-5 w-full" data-testid="leftover-save">Keep {g ? `${fmt(g)} g` : ''}</button>
      </div>
    </Sheet>
  );
}

/** Eat from what's left: logs it with the dish's own numbers and takes it off the pantry. */
export function EatLeftover({ item, onClose }: { item: PantryItem | null; onClose: () => void }) {
  const [g, setG] = useState<number | undefined>(), [meal, setMeal] = useState<Meal | undefined>();
  const meals = useMealOptions(meal);
  useEffect(() => { setG(item?.qty); setMeal(undefined); }, [item]);
  const left = item?.left, kcal = left?.per100.kcal;
  const eat = () => {
    if (!item || !left || !g || !meal || tappedTwice(`left:${item.id}`)) return;
    const st = useStore.getState(), was = st.pantry, amount = Math.min(g, item.qty ?? g);
    haptic([10, 30, 10]);
    const made = st.addEntry({ date: todayKey(), meal, food: { ...left, category: '', portions: [] } as unknown as Food, grams: amount });
    st.setPantry(eatFrom(was, item.id, amount, Date.now()));
    toast(`${item.name} added to ${mealLabel(meal).toLowerCase()}`, { action: { label: 'Undo', run: () => { const s = useStore.getState(); s.removeEntry(made.id); s.setPantry([...s.pantry.filter((p) => p.id !== item.id), { ...item, updatedAt: Date.now() }]); } } });
    onClose();
  };
  return (
    <Sheet open={!!item} onClose={onClose} title={item ? `Eat ${item.name.toLowerCase()}` : ''}>
      {item && (
        <div data-testid="eat-leftover">
          <label className="block text-[14px] font-semibold">How much? You have {fmt(item.qty ?? 0)} g<NumField value={g} onValue={setG} className="field mt-1" aria-label="Grams to eat" /></label>
          {!!g && g > (item.qty ?? 0) && <p className="mt-1 text-[13px] text-silver">That’s more than you have, so {fmt(item.qty ?? 0)} g will be added.</p>}
          {kcal != null && !!g && <p className="num mt-2 text-[15px]">{energy((kcal * Math.min(g, item.qty ?? g)) / 100)}</p>}
          <div className="mt-4"><MealPicker value={meal} onChange={(m) => setMeal(m)} options={meals} /></div>
          <button disabled={!g || !meal} onClick={eat} className="btn-primary mt-5 w-full" data-testid="eat-confirm">{meal ? 'Add to diary' : 'Choose a meal'}</button>
        </div>
      )}
    </Sheet>
  );
}
