import { energy } from '@/lib/show';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, MoveRight, Pencil, Repeat, Trash2, TriangleAlert } from 'lucide-react';
import { todayKey } from '@/lib/dates';
import { sumEntries } from '@/lib/nutrition';
import { splitName } from '@/lib/foods';
import { freshPlates } from '@/lib/plates';
import type { LogEntry, PlateRef } from '@/lib/types';
import { useStore } from '@/store/useStore';
import { useAllergens } from './Allergy';
import { confirmAllPlanned, skipAllPlanned } from './PlanCheck';
import { MovePlanSheet } from './MovePlan';
import { removePlate } from './PlateRow';
import { tappedTwice, toast } from './fx';
import { fmt } from './ui';

/** A planned food that hits the avoid list (planned before the allergy was added, or confirmed anyway). */
export function PlanAllergy({ food }: { food: { name: string; sourceNote?: string; recipe?: unknown } }) {
  const hits = useAllergens(food as never);
  if (!hits.length) return null;
  return <p className="mt-0.5 flex items-center gap-1 text-[13px] font-semibold text-danger" data-testid="plan-allergy"><TriangleAlert size={13} /> Contains {hits.join(', ').toLowerCase()} · on your avoid list</p>;
}

/** A planned plate in the week plan: one meal, confirmed, moved, repeated or removed as a whole. */
export function PlannedPlate({ plate, entries, week }: { plate: PlateRef; entries: LogEntry[]; week: string[] }) {
  const { addEntry } = useStore.getState();
  const [moving, setMoving] = useState(false);
  const { date, meal } = entries[0];
  const t = sumEntries(entries.map((e) => ({ ...e, planned: false })));
  const repeat = () => {
    if (tappedTwice(`repeat:${plate.id}`)) return;
    const days = week.filter((d) => d > date);
    for (const d of days) {
      const ref = freshPlates();
      for (const e of entries) addEntry({ date: d, meal, food: { ...e.food, id: e.foodId } as never, grams: e.grams, measure: e.measure, planned: true, plate: ref(e.plate) });
    }
    toast(days.length ? `Repeated on the next ${days.length} day${days.length === 1 ? '' : 's'} this week` : 'Nothing left this week to repeat on');
  };
  return (
    <li className="card p-3.5" data-testid="planned-plate">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold">{plate.name}</p>
          <p className="text-[13px] text-silver">{entries.map((e) => splitName(e.food.name).title).join(', ')}</p>
          {entries.map((e) => <PlanAllergy key={e.id} food={e.food} />)}
          <p className="num text-[13px] text-silver">{energy(t.kcal)} · {fmt(t.protein)} g protein · <span className="font-semibold text-primary">Planned</span></p>
        </div>
        <button onClick={() => removePlate(plate, entries)} className="grid h-10 w-10 shrink-0 place-items-center text-silver" aria-label={`Remove ${plate.name} from plan`}><Trash2 size={15} /></button>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {date <= todayKey() && <button onClick={() => confirmAllPlanned(entries)} className="chip chip-on !h-9 !px-3 text-[13px]"><Check size={14} /> Ate it</button>}
        {date <= todayKey() && <button onClick={() => skipAllPlanned(entries)} className="chip !h-9 !px-3 text-[13px]">Skipped</button>}
        <Link to={`/meal?edit=${plate.id}&date=${date}&meal=${meal}&plan=1&from=planner`} className="chip !h-9 !px-3 text-[13px]"><Pencil size={13} /> Change</Link>
        <button onClick={repeat} className="chip !h-9 !px-3 text-[13px]"><Repeat size={13} /> Repeat this week</button>
        <button onClick={() => setMoving(true)} className="chip !h-9 !px-3 text-[13px]" data-testid="plan-move"><MoveRight size={13} /> Move or copy</button>
      </div>
      <MovePlanSheet list={moving ? entries : null} onClose={() => setMoving(false)} />
    </li>
  );
}
