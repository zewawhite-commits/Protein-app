import type { Meal } from '@/lib/types';
import { AddMealChip } from './AddMeal';
import { cx } from './ui';

/** Four meals fit as a segmented control; more slots wrap as chips so nothing gets squashed. */
export function MealPicker({ value, onChange, options }: { value: Meal | undefined; onChange: (m: Meal, time?: string) => void; options: { value: Meal; label: string }[] }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Meal">
      {options.map((o) => <button key={o.value} role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)} className={cx('chip !h-10', value === o.value && 'chip-on')}>{o.label}</button>)}
      <AddMealChip onAdded={onChange} />
    </div>
  );
}
