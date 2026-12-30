import { useState } from 'react';
import { Check, ChevronRight, Plus } from 'lucide-react';
import type { Meal } from '@/lib/types';
import { AddMealSheet } from './AddMeal';
import { haptic } from './fx';
import { Sheet, cx } from './ui';

/** 24-hour "17:05" the way this phone writes times. */
export const clock = (t: string) => { const [h, m] = t.split(':').map(Number); return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };

/** One quiet row, "Meal: Lunch", that opens the list. However many meals someone has, the screen stays the same size. */
export function MealPicker({ value, onChange, options, label = 'Meal', placeholder = 'Choose', className }: {
  value: Meal | undefined; onChange: (m: Meal, time?: string) => void; options: { value: Meal; label: string; time?: string }[]; label?: string; placeholder?: string; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const now = options.find((o) => o.value === value);
  return (
    <>
      <button type="button" onClick={() => { haptic(); setOpen(true); }} aria-haspopup="dialog" className={cx('flex min-h-[52px] w-full items-center gap-2 px-4 text-left text-[15px]', className ?? 'rounded-2xl bg-raised')} data-testid="meal-field">
        <span className="font-semibold">{label}</span>
        <span className={cx('ml-auto min-w-0 truncate font-semibold', now ? 'text-ink' : 'text-accent')}>{now?.label ?? placeholder}</span>
        <ChevronRight size={17} className="shrink-0 text-dim" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Choose a meal">
        <div className="card divide-y divide-line overflow-hidden" role="radiogroup" aria-label="Meal" data-testid="meal-list">
          {options.map((o) => (
            <button key={o.value} type="button" role="radio" aria-checked={value === o.value} aria-label={o.label} onClick={() => { haptic(); onChange(o.value); setOpen(false); }} className="flex min-h-[52px] w-full items-center gap-3 px-4 text-left text-[16px] active:bg-raised">
              <span className={cx('min-w-0 flex-1 truncate', value === o.value ? 'font-bold text-accent' : 'font-medium')}>{o.label}</span>
              {o.time && <span className="num text-[14px] text-silver">{clock(o.time)}</span>}
              <Check size={18} strokeWidth={2.6} className={cx('shrink-0 text-accent', value !== o.value && 'invisible')} />
            </button>
          ))}
        </div>
        <button type="button" onClick={() => { haptic(); setOpen(false); setAdding(true); }} className="mt-3 flex min-h-12 w-full items-center justify-center gap-1.5 text-[15px] font-semibold text-accent" data-testid="add-meal"><Plus size={17} /> Add custom meal</button>
      </Sheet>
      <AddMealSheet open={adding} onClose={() => setAdding(false)} onAdded={onChange} />
    </>
  );
}
