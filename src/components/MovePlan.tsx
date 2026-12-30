import { useEffect, useState } from 'react';
import { formatDay, relativeDay, weekOf } from '@/lib/dates';
import { splitName } from '@/lib/foods';
import { mealLabel } from '@/lib/meals';
import { freshPlates } from '@/lib/plates';
import type { LogEntry, Meal } from '@/lib/types';
import { useStore } from '@/store/useStore';
import { MealDateSheet } from './MealDateSheet';
import { tappedTwice, toast } from './fx';
import { Segmented } from './ui';

const food = (e: LogEntry) => ({ ...e.food, id: e.foodId }) as never;

/** Copy planned food (or a whole plate) to a day and meal. It stays a plan, never counted as eaten. */
export function copyPlanned(list: LogEntry[], date: string, meal: Meal) {
  const { addEntry, removeEntry } = useStore.getState();
  const plate = freshPlates();
  const made = list.map((e) => addEntry({ date, meal, food: food(e), grams: e.planGrams ?? e.grams, planned: true, plate: plate(e.plate) }));
  toast(`Copied to ${mealLabel(meal)}, ${relativeDay(date)}`, { action: { label: 'Undo', run: () => made.forEach((x) => removeEntry(x.id)) } });
}

/** Move planned food to another day or meal. */
export function movePlanned(list: LogEntry[], date: string, meal: Meal) {
  const { updateEntry } = useStore.getState();
  const before = list.map((e) => ({ id: e.id, date: e.date, meal: e.meal, skipped: e.skipped }));
  // A skipped meal moved to another day is planned again.
  for (const e of list) updateEntry(e.id, { date, meal, skipped: false });
  toast(`Moved to ${mealLabel(meal)}, ${relativeDay(date)}`, { action: { label: 'Undo', run: () => before.forEach(({ id, ...was }) => updateEntry(id, was)) } });
}

/** "Move or copy": put one planned food or plate on any day and any meal. Food already eaten can only be copied. */
export function MovePlanSheet({ list, onClose }: { list: LogEntry[] | null; onClose: () => void }) {
  const [shown, setShown] = useState<LogEntry[]>(list ?? []);
  const [mode, setMode] = useState<'move' | 'copy'>('move');
  const eaten = shown.some((e) => !e.planned);
  useEffect(() => { if (list) { setShown(list); setMode(list.some((e) => !e.planned) ? 'copy' : 'move'); } }, [list]);
  const first = shown[0];
  // The planned week as buttons; any other day through the date field.
  const days = first ? weekOf(first.date).map((k) => ({ k, l: formatDay(k, { weekday: 'short', day: 'numeric' }) })) : [];
  return (
    <MealDateSheet open={!!list} onClose={onClose} anyDay days={days} date={first?.date} meal={first?.meal}
      title={eaten ? 'Copy to…' : 'Move or copy'} cta={mode === 'copy' ? 'Copy here' : 'Move here'}
      onConfirm={(meal, date) => {
        if (tappedTwice(`plan-${mode}:${first?.id}:${date}:${meal}`)) return;
        if (mode === 'copy') copyPlanned(shown, date, meal); else if (date !== first?.date || meal !== first?.meal) movePlanned(shown, date, meal);
        onClose();
      }}>
      <p className="mb-3 text-[15px] font-semibold">{first?.plate?.name ?? (first ? splitName(first.food.name).title : '')}</p>
      {!eaten && <div className="mb-4"><Segmented full value={mode} onChange={setMode} options={[{ value: 'move', label: 'Move' }, { value: 'copy', label: 'Copy' }]} /></div>}
    </MealDateSheet>
  );
}
