import { energy } from '@/lib/show';
import { NumField } from './NumField';
import { allMeals, mealLabel, useMealOptions } from '@/lib/meals';
import { MealPicker } from './MealPicker';
import { DiaryOrPlan, planDay } from './DiaryOrPlan';
import { useMemo, useState } from 'react';
import { Bookmark, Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import { todayKey } from '@/lib/dates';
import { useStore } from '@/store/useStore';
import { Link } from 'react-router-dom';
import { nutrientsFor } from '@/lib/nutrition';
import { splitName } from '@/lib/foods';
import type { LogEntry, Meal, SavedMeal } from '@/lib/types';
import { FoodVisual } from './FoodIcon';
import { Segmented, Sheet, cx, fmt } from './ui';
import { haptic, tappedTwice, toast } from './fx';


const sum = (items: { food: LogEntry['food']; grams: number }[]) =>
  items.reduce((t, i) => { const n = nutrientsFor(i.food.per100, i.grams); return { kcal: t.kcal + (n.kcal ?? 0), protein: t.protein + n.protein }; }, { kcal: 0, protein: 0 });

/** "Save" button for Today: pick one of today's meals and keep it to log again later. */
export function SaveMealButton({ entries }: { entries: LogEntry[] }) {
  const MEALS = allMeals(entries.map((e) => e.meal)).map((value) => ({ value, label: mealLabel(value) }));
  const saveMeal = useStore((s) => s.saveMeal);
  const meals = MEALS.filter((m) => entries.some((e) => e.meal === m.value));
  const [open, setOpen] = useState(false);
  const [meal, setMeal] = useState<Meal>(meals[0]?.value ?? 'breakfast');
  const [name, setName] = useState('');
  if (!meals.length) return null;
  const items = entries.filter((e) => e.meal === meal);
  const t = sum(items);
  return (
    <>
      <button onClick={() => { haptic(); setMeal(meals[0].value); setName(''); setOpen(true); }} className="hit flex items-center gap-1 text-sm font-semibold text-accent"><Bookmark size={15} /> Save meal</button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Save a meal">
        <p className="mb-3 text-sm text-silver">Keep a meal you eat often and log it again in one tap.</p>
        {meals.length > 1 && <Segmented full value={meal} onChange={setMeal} options={meals} />}
        <div className="card mt-3 p-2">
          {items.map((e) => (
            <div key={e.id} className="flex items-center gap-3 p-2">
              <FoodVisual name={e.food.name} fdcId={e.food.fdcId} size={40} />
              <p className="min-w-0 flex-1 truncate text-sm font-semibold">{splitName(e.food.name).title}</p>
              <span className="num text-sm text-silver">{fmt(e.grams)} g</span>
            </div>
          ))}
          <p className="num px-2 pb-1 text-xs text-silver">{energy(t.kcal)} · {fmt(t.protein, 1)} g protein</p>
        </div>
        <label className="label mt-4" htmlFor="sm-name">Name</label>
        <input id="sm-name" className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={`My ${meal}`} />
        <button onClick={() => { saveMeal(name || `My ${meal}`, items); haptic([10, 30, 10]); toast('Meal saved — find it under Saved when you add food'); setOpen(false); }} className="btn-primary mt-4 w-full">Save meal</button>
      </Sheet>
    </>
  );
}

/** Saved meals list for the food page: log a whole saved meal in one tap. */
export function SavedMealsList({ date: startDate, meal: preMeal, plan: startPlan }: { date: string; meal?: Meal; /** Opened from the planner: added as a plan. */ plan?: boolean }) {
  const saved = useStore((s) => s.savedMeals);
  const addEntry = useStore((s) => s.addEntry);
  const removeEntry = useStore((s) => s.removeEntry);
  const removeSavedMeal = useStore((s) => s.removeSavedMeal);
  const saveMeal = useStore((s) => s.saveMeal);
  const [meal, setMeal] = useState<Meal | undefined>(preMeal);
  const [date, setDate] = useState(startDate);
  const [plan, setPlan] = useState(!!startPlan || startDate > todayKey());
  const [mult, setMult] = useState(1);
  const MEALS = useMealOptions(meal);
  const totals = useMemo(() => new Map(saved.map((m) => [m.id, sum(m.items)])), [saved]);

  // Per-ingredient amounts for this log only (the saved meal itself never changes).
  const [edit, setEdit] = useState<Record<string, number[]>>({});
  const gramsOf = (m: SavedMeal, k: number) => edit[m.id]?.[k] ?? Math.round(m.items[k].grams * mult);
  function logAll(m: SavedMeal) {
    haptic([10, 30, 10]);
    if (!meal) { toast('Choose which meal first'); return; }
    if (tappedTwice(`saved:${m.id}`)) return;
    const id = crypto.randomUUID();
    const added = m.items.map((i, k) => addEntry({ date, meal, ...(plan ? { planned: true } : {}), ...(m.plate && { plate: { id, name: m.name, dish: m.plate.dish, unit: i.unit } }), grams: gramsOf(m, k), food: { id: i.foodId, name: i.food.name, state: i.food.state, per100: i.food.per100, source: i.food.source, fdcId: i.food.fdcId, ref: i.food.ref, sourceNote: i.food.sourceNote, category: '', portions: [] } }));
    toast(`${m.name} ${plan ? `planned for ${planDay(date)}` : `added to ${mealLabel(meal)}`}`, { action: { label: 'Undo', run: () => added.forEach((e) => removeEntry(e.id)) } });
  }

  if (!saved.length) {
    return (
      <div className="card p-5 text-[15px] text-silver" data-testid="saved-empty">
        <p>No saved meals yet. A saved meal is a combination you eat often, like eggs, toast and avocado, logged again in one tap.</p>
        <Link to="/meal" className="btn-primary mt-3 w-full !h-11">Create your own meal</Link>
        <p className="mt-2 text-[13px]">Or on Home, tap <b className="text-ink">Save meal</b> next to a meal you’ve logged.</p>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <DiaryOrPlan plan={plan} date={date} onChange={(p, d) => { setPlan(p); setDate(d); }} />
      <MealPicker value={meal} onChange={(m) => setMeal(m)} options={MEALS} />
      <div className="flex items-center gap-2" role="radiogroup" aria-label="Amount">
        <span className="text-[14px] text-silver">Amount</span>
        {[0.5, 1, 1.5, 2].map((x) => <button key={x} role="radio" aria-checked={mult === x} onClick={() => setMult(x)} className={cx('chip !h-9 text-[14px]', mult === x && 'chip-on')}>{x === 0.5 ? '½' : x === 1.5 ? '1½' : x}×</button>)}
      </div>
      {saved.map((m) => {
        const t = totals.get(m.id)!;
        return (
          <div key={m.id} className="card p-4">
            <div className="flex items-center gap-3">
              <div className="flex -space-x-3">
                {m.items.slice(0, 3).map((i, k) => <FoodVisual key={k} name={i.food.name} fdcId={i.food.fdcId} size={40} className="ring-2 ring-surface" />)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold">{m.name}</p>
                <p className="num text-xs text-silver">{m.items.length} food{m.items.length > 1 ? 's' : ''} · {energy(t.kcal * mult)} · {fmt(t.protein * mult, 1)} g protein</p>
              </div>
              <button onClick={() => { haptic(); const c = saveMeal(`${m.name} (copy)`, m.items.map((i) => ({ foodId: i.foodId, food: i.food, grams: i.grams, ...(i.unit && { plate: { unit: i.unit } }) })) as LogEntry[], m.plate); toast('Copy made', { action: { label: 'Undo', run: () => removeSavedMeal(c.id) } }); }} className="grid h-11 w-11 place-items-center rounded-full bg-raised text-silver" aria-label={`Duplicate ${m.name}`}><Copy size={16} /></button>
              <button onClick={() => { removeSavedMeal(m.id); toast('Saved meal removed'); }} className="grid h-11 w-11 place-items-center rounded-full bg-raised text-silver" aria-label={`Delete ${m.name}`}><Trash2 size={15} /></button>
            </div>
            {edit[m.id] ? (
              <ul className="mt-2 space-y-1.5" data-testid="saved-meal-items">
                {m.items.map((i, k) => (
                  <li key={k} className="flex items-center gap-2 text-[14px]">
                    <span className="min-w-0 flex-1 truncate">{splitName(i.food.name).title}</span>
                    <label className="flex items-center rounded-xl bg-raised px-2"><NumField value={gramsOf(m, k)} onValue={(v) => setEdit((x) => ({ ...x, [m.id]: m.items.map((_, j) => (j === k ? v ?? 0 : gramsOf(m, j))) }))} className="num w-14 bg-transparent py-1 text-center font-bold outline-none" aria-label={`Grams of ${i.food.name}`} /><span className="text-[13px] text-silver">g</span></label>
                  </li>
                ))}
                <li className="text-[13px] text-dim">Only for this time: your saved meal stays as it is.</li>
              </ul>
            ) : (
              <p className="mt-2 line-clamp-2 text-xs text-silver">{m.items.map((i) => `${splitName(i.food.name).title} ${fmt(i.grams * mult)} g`).join(' · ')} · <button onClick={() => setEdit((x) => ({ ...x, [m.id]: m.items.map((_, k) => Math.round(m.items[k].grams * mult)) }))} className="font-semibold text-accent" data-testid="adjust-items">Change amounts</button></p>
            )}
            {m.plate && <Link to={`/meal?saved=${m.id}&date=${date}${meal ? `&meal=${meal}` : ''}`} className="chip mt-3 !h-10 text-[14px]" data-testid="saved-open"><Pencil size={14} /> Open this plate</Link>}
            <button onClick={() => logAll(m)} disabled={!meal} className={cx('btn-primary mt-3 w-full !h-11')}><Plus size={17} /> {meal ? `${plan ? 'Add to Meal Plan' : 'Add to Diary'} · ${MEALS.find((x) => x.value === meal)?.label}` : 'Choose a meal above'}</button>
          </div>
        );
      })}
      <p className="px-1 text-xs text-dim">Logged with the weights you saved — tap an entry on Home to change it.</p>
    </div>
  );
}
