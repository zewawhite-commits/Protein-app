import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MealDateSheet } from '@/components/MealDateSheet';
import { toast } from '@/components/fx';
import { useStore } from '@/store/useStore';
import { addDays, formatDay } from '@/lib/dates';
import { splitName } from '@/lib/foods';
import type { Food } from '@/lib/types';

/**
 * Meal prep: cook once, eat over several days. Puts one serving on each of the next days
 * as planned meals (they never count until the person confirms they ate them).
 */
export function MealPrepSheet({ food, servingGrams, maxServings, open, onClose }: {
  food: Food; servingGrams: number; maxServings?: number; open: boolean; onClose: () => void;
}) {
  const nav = useNavigate();
  const [n, setN] = useState(Math.min(3, maxServings ?? 3));
  const add = useStore((s) => s.addEntry);
  const top = Math.max(1, Math.min(14, maxServings ?? 14));
  return (
    <MealDateSheet open={open} onClose={onClose} title="Meal prep" cta={`Plan ${n} ${n === 1 ? 'day' : 'days'}`} future
      onConfirm={(meal, date) => {
        for (let i = 0; i < n; i++) add({ date: addDays(date, i), meal, food, grams: Math.round(servingGrams), planned: true });
        toast(`${splitName(food.name).title}: 1 serving planned for ${n} ${n === 1 ? 'day' : 'days'} from ${formatDay(date, { weekday: 'short', day: 'numeric', month: 'short' })}`, { action: { label: 'View', run: () => nav('/coach?view=plan&sub=week') } });
        onClose();
      }}>
      <p className="mb-3 text-[14px] text-silver">One serving ({Math.round(servingGrams)} g) on each day. Nothing counts until you confirm you ate it.</p>
      <p className="text-[14px] font-semibold">How many days?</p>
      <div className="mb-4 mt-2 flex items-center gap-3" data-testid="prep-days">
        <button onClick={() => setN((v) => Math.max(1, v - 1))} className="grid h-9 w-9 place-items-center rounded-full bg-raised text-[18px] font-bold" aria-label="Fewer days">−</button>
        <span className="num min-w-[70px] text-center text-[15px] font-semibold">{n} {n === 1 ? 'day' : 'days'}</span>
        <button onClick={() => setN((v) => Math.min(top, v + 1))} className="grid h-9 w-9 place-items-center rounded-full bg-raised text-[18px] font-bold" aria-label="More days">+</button>
        {maxServings ? <span className="text-[13px] text-dim">recipe makes {maxServings}</span> : null}
      </div>
    </MealDateSheet>
  );
}
