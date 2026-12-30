import { useState } from 'react';
import { Plus } from 'lucide-react';
import { addMealSection, useMealOptions } from '@/lib/meals';
import { useStore } from '@/store/useStore';
import type { Meal } from '@/lib/types';
import { haptic, toast } from './fx';
import { Sheet, cx } from './ui';

const IDEAS = ['Second breakfast', 'Morning snack', 'Pre-workout', 'Post-workout', 'Supper'];

/** Name a meal and give it a time. There is no limit on how many a day can have. */
export function AddMealSheet({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded?: (m: Meal, time?: string) => void }) {
  const settings = useStore((s) => s.settings);
  const update = useStore((s) => s.updateSettings);
  const have = useMealOptions();
  const [name, setName] = useState('');
  const [time, setTime] = useState('');
  const close = () => { setName(''); setTime(''); onClose(); };
  const add = () => {
    if (!name.trim()) return;
    const used = new Set(useStore.getState().entries.map((e) => e.meal));
    const r = addMealSection(settings.mealSetup, settings.mealsPerDay ?? 4, name, time || undefined, used);
    update({ mealSetup: r.setup });
    haptic();
    toast(r.existed ? `You already have ${name.trim()}` : `${name.trim()} added`);
    onAdded?.(r.meal, time || undefined);
    close();
  };
  return (
    <Sheet open={open} onClose={close} title="Add custom meal">
      <form className="space-y-4 pb-2" data-testid="add-meal-sheet" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); add(); }}>
        <div>
          <label className="label" htmlFor="new-meal-name">Name</label>
          <input id="new-meal-name" autoFocus className="field" placeholder="Meal 5, Pre-workout…" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {IDEAS.filter((x) => !have.some((m) => m.label.toLowerCase() === x.toLowerCase())).map((x) => <button key={x} type="button" onClick={() => setName(x)} aria-pressed={name === x} className={cx('chip !h-10 !px-3 text-[14px]', name === x && 'chip-on')}>{x}</button>)}
          </div>
        </div>
        <label className="flex items-center justify-between gap-3 rounded-2xl bg-raised px-4 py-2.5 text-[15px]">
          <span className="font-semibold">Time <span className="font-normal text-silver">(optional)</span></span>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="min-h-9 bg-transparent text-right font-semibold outline-none" aria-label="Meal time" />
        </label>
        <button type="submit" disabled={!name.trim()} className="btn-primary w-full" data-testid="add-meal-save">Add meal</button>
      </form>
    </Sheet>
  );
}

/** "+ Add meal", to sit with the meal buttons. The new meal is picked straight away. */
export function AddMealChip({ onAdded, className }: { onAdded: (m: Meal, time?: string) => void; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => { haptic(); setOpen(true); }} className={cx('inline-flex items-center gap-1 border border-dashed border-line !bg-transparent text-accent', className ?? 'chip !h-10 text-[14px]')} data-testid="add-meal"><Plus size={15} /> Add meal</button>
      <AddMealSheet open={open} onClose={() => setOpen(false)} onAdded={onAdded} />
    </>
  );
}
