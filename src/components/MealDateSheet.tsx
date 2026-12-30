import { useEffect, useState, type ReactNode } from 'react';
import { Sheet, cx } from '@/components/ui';
import { haptic } from '@/components/fx';
import { isMeal, useMealOptions } from '@/lib/meals';
import { AddMealChip } from './AddMeal';
import { addDays, formatDay, todayKey } from '@/lib/dates';
import type { Meal } from '@/lib/types';

export const MEAL_PARAM = (v: string | null): Meal | undefined => (isMeal(v) ? v : undefined);

/**
 * Where a food goes: which meal and which day. Nothing is picked for the person from the
 * time of day; they choose (a meal passed in from the page they came from is kept).
 */
export function MealDateSheet({ open, onClose, title, cta, date: date0, meal: meal0, future, anyDay, days: choices, onConfirm, children }: {
  open: boolean; onClose: () => void; title: string; cta: string;
  date?: string; meal?: Meal; future?: boolean; anyDay?: boolean;
  /** Days to offer as buttons (the week planner passes its week). */
  days?: { k: string; l: string }[];
  onConfirm: (meal: Meal, date: string) => void; children?: ReactNode;
}) {
  const today = todayKey();
  const [meal, setMeal] = useState<Meal | undefined>(meal0);
  const [date, setDate] = useState(date0 ?? today);
  useEffect(() => { if (open) { setMeal(meal0); setDate(date0 ?? (future ? addDays(today, 1) : today)); } }, [open, meal0, date0, future, today]);
  const meals = useMealOptions(meal);
  const days = choices ? choices : anyDay
    ? [{ k: addDays(today, -1), l: 'Yesterday' }, { k: today, l: 'Today' }, { k: addDays(today, 1), l: 'Tomorrow' }]
    : future
    ? [{ k: today, l: 'Today' }, { k: addDays(today, 1), l: 'Tomorrow' }, { k: addDays(today, 2), l: formatDay(addDays(today, 2), { weekday: 'short' }) }]
    : [{ k: addDays(today, -1), l: 'Yesterday' }, { k: today, l: 'Today' }];
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="" data-testid="meal-date-sheet">
        {children}
        <p className="text-[14px] font-semibold">Which meal?</p>
        <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Meal">
          {meals.map((m) => (
            <button key={m.value} role="radio" aria-checked={meal === m.value} onClick={() => { haptic(); setMeal(m.value); }} className={cx('chip !h-10 text-[14px]', meal === m.value && 'chip-on')}>{m.label}</button>
          ))}
          <AddMealChip onAdded={setMeal} />
        </div>
        <p className="mt-4 text-[14px] font-semibold">Which day?</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {days.map((d) => (
            <button key={d.k} aria-pressed={date === d.k} onClick={() => { haptic(); setDate(d.k); }} className={cx('chip !h-10 text-[14px]', date === d.k && 'chip-on')}>{d.l}</button>
          ))}
          <input type="date" value={date} max={future || anyDay ? undefined : today} onChange={(e) => e.target.value && setDate(e.target.value)} className="field !h-10 !w-auto !py-0 text-[14px]" aria-label="Pick a date" />
        </div>
        <button disabled={!meal} onClick={() => { if (!meal) return; haptic([10, 30, 10]); onConfirm(meal, date); }} className="btn-primary mt-5 w-full" data-testid="meal-date-confirm">
          {meal ? cta : 'Choose a meal'}
        </button>
      </div>
    </Sheet>
  );
}
