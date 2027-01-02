import { energy } from '@/lib/show';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BackButton } from '@/components/BackHeader';
import { goBack } from '@/lib/back';
import { BookOpen, Check, ChevronLeft, ChevronRight, Copy, Layers, Lock, MoveRight, Plus, Repeat, ShoppingBasket, Trash2, Utensils } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useHasTier } from '@/lib/perks';
import { addDays, fromKey, todayKey, weekOf } from '@/lib/dates';
import { dailyGoal } from '@/lib/nutrition';
import { splitName } from '@/lib/foods';
import { freshPlates, planBlocks } from '@/lib/plates';
import { MovePlanSheet } from '@/components/MovePlan';
import { PlanAllergy, PlannedPlate } from '@/components/PlannedPlate';
import type { LogEntry } from '@/lib/types';
import { Sheet, cx, fmt } from '@/components/ui';
import { PlanCheckSheet, confirmAllPlanned, skipAllPlanned } from '@/components/PlanCheck';
import { FoodSheet } from '@/components/FoodSheet';
import { useDayTargets, useFoodLookup } from '@/lib/hooks';
import { mealLabel, useMealOptions } from '@/lib/meals';
import { AddMealChip } from '@/components/AddMeal';
import { entryAsFood } from './Today';
import { planStatus, plannedVsActual } from '@/lib/mealPlan';
import { PlanFollowed } from '@/components/PlanFollowed';
import { haptic, tappedTwice, toast } from '@/components/fx';
import { WeekGrocery } from '@/components/grocery/WeekGrocery';


/**
 * Weekly meal planner (Plus). Plan breakfast, lunch, dinner and snacks for seven days from the
 * food database or your own meals. Planned food never counts as eaten: tap "Log as eaten" when
 * you actually have it, and if you eat something else, the plan simply stays a plan.
 */
const ADD = 'flex h-16 flex-col items-center justify-center gap-1 rounded-2xl bg-raised text-[13px] font-semibold transition active:scale-95';

export default function Planner({ embedded = false }: { embedded?: boolean }) {
  const nav = useNavigate();
  const plus = useHasTier('plus');
  const today = todayKey();
  // Coming back from adding food: the same day and meal as before (?day=, ?slot=).
  const [params] = useSearchParams();
  const dayParam = params.get('day'), slot = params.get('slot');
  const [day, setDay] = useState(dayParam && /^\d{4}-\d{2}-\d{2}$/.test(dayParam) ? dayParam : today);
  useEffect(() => {
    if (!slot) return;
    // After the page's own scroll to the top.
    const t = setTimeout(() => document.getElementById(`plan-${slot}`)?.scrollIntoView({ block: 'center' }), 120);
    return () => clearTimeout(t);
  }, [slot]);
  /** The meal whose ways to add food are open. */
  const [adding, setAdding] = useState<string | null>(null);
  const [copyFrom, setCopyFrom] = useState<string | null>(null);
  const entries = useStore((s) => s.entries);
  const profile = useStore((s) => s.profile);
  const remove = useStore((s) => s.removeEntry);
  const addEntry = useStore((s) => s.addEntry);
  const week = weekOf(day);
  const planned = useMemo(() => entries.filter((e) => (e.planned || e.planGrams != null) && week.includes(e.date)), [entries, week]);
  const dayPlan = planned.filter((e) => e.date === day);
  const pva = plannedVsActual(entries, day);
  const [moving, setMoving] = useState<LogEntry[] | null>(null);
  const [checking, setChecking] = useState<LogEntry | null>(null);
  const goal = profile ? dailyGoal(profile) : null;
  const targets = useDayTargets(day, goal ?? 0);
  const t = pva.planned;
  // The same sections as the Diary (including the person's own), so a plan lands exactly where it shows there.
  const sections = useMealOptions();
  const SLOTS = [...sections.map((m) => ({ meal: m.value, label: m.label })), ...[...new Set(dayPlan.map((e) => e.meal))].filter((m) => !sections.some((x) => x.value === m)).map((m) => ({ meal: m, label: mealLabel(m) }))];
  const [editing, setEditing] = useState<LogEntry | null>(null);
  const lookup = useFoodLookup();

  if (!plus) {
    return (
      <div className={embedded ? '' : 'mx-auto max-w-lg animate-fade-up px-5 pb-16'}>
        {!embedded && <Header onBack={() => goBack(nav, '/coach?view=plan&sub=week')} />}
        <div className="card p-6 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-primary/12 text-primary"><Lock size={24} /></span>
          <p className="mt-3 text-[17px] font-bold">Plan your whole week with Plus</p>
          <p className="mt-1 text-[15px] text-silver">Seven days of meals with totals and a grocery list.</p>
          <Link to="/premium" className="btn-primary mt-5 w-full">Explore Plus</Link>
          <p className="mt-3 text-[13px] text-dim">Free: tap a future day on Home to plan it.</p>
        </div>
        <WeekGrocery from={week[0]} to={week[6]} />
      </div>
    );
  }

  const copy = (from: string, to: string) => {
    if (tappedTwice(`copy:${from}:${to}`)) return;
    const src = planned.filter((e) => e.date === from && e.planned && !e.skipped);
    const plate = freshPlates();
    for (const e of src) addEntry({ date: to, meal: e.meal, food: { ...e.food, id: e.foodId } as never, grams: e.grams, planned: true, plate: plate(e.plate) });
    toast(`Copied ${src.length} item${src.length === 1 ? '' : 's'} to ${fromKey(to).toLocaleDateString(undefined, { weekday: 'long' })}`);
  };
  const repeat = (e: LogEntry) => {
    if (tappedTwice(`repeat:${e.id}`)) return;
    let n = 0;
    for (let i = 1; i <= 6; i++) { const d = addDays(e.date, i); if (week.includes(d)) { addEntry({ date: d, meal: e.meal, food: { ...e.food, id: e.foodId } as never, grams: e.grams, planned: true }); n++; } }
    toast(n ? `Repeated on the next ${n} day${n === 1 ? '' : 's'} this week` : 'Nothing left this week to repeat on');
  };

  /** Cook once, eat twice: the same dish for lunch the next day. */
  const leftovers = (e: LogEntry) => {
    if (tappedTwice(`left:${e.id}`)) return;
    const d = addDays(e.date, 1), made = addEntry({ date: d, meal: 'lunch', food: { ...e.food, id: e.foodId } as never, grams: e.grams, planned: true });
    toast(`Leftovers planned for ${fromKey(d).toLocaleDateString(undefined, { weekday: 'long' })} lunch`, { action: { label: 'Undo', run: () => remove(made.id) } });
  };

  return (
    <div className={embedded ? '' : 'mx-auto max-w-lg animate-fade-up px-5 pb-16'}>
      {embedded
        ? <div className="mb-3 flex items-center justify-between"><p className="text-[17px] font-bold">This week’s planned meals</p><button onClick={() => nav(`/grocery?from=planner&week=${week[0]}`)} className="chip !h-10" data-testid="planner-grocery"><ShoppingBasket size={15} /> Grocery list</button></div>
        : <Header onBack={() => goBack(nav, '/coach?view=plan&sub=week')} onShop={() => nav(`/grocery?from=planner&week=${week[0]}`)} />}
      <div className="flex items-center justify-between">
        <button onClick={() => setDay(addDays(day, -7))} className="grid h-10 w-10 place-items-center rounded-full bg-surface" aria-label="Previous week"><ChevronLeft size={18} /></button>
        <p className="font-semibold">{fromKey(week[0]).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} – {fromKey(week[6]).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</p>
        <button onClick={() => setDay(addDays(day, 7))} className="grid h-10 w-10 place-items-center rounded-full bg-surface" aria-label="Next week"><ChevronRight size={18} /></button>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1.5" role="tablist" aria-label="Days">
        {week.map((d) => {
          const n = planned.filter((e) => e.date === d).length;
          return (
            <button key={d} role="tab" aria-selected={d === day} onClick={() => { haptic(); setDay(d); }} className={cx('flex flex-col items-center rounded-2xl py-2 text-[13px] font-semibold', d === day ? 'bg-primary text-on-primary' : 'bg-surface')}>
              {fromKey(d).toLocaleDateString(undefined, { weekday: 'short' })}
              <span className="num text-[17px] font-extrabold">{fromKey(d).getDate()}</span>
              <span className={cx('mt-0.5 h-1.5 w-1.5 rounded-full', n ? (d === day ? 'bg-on-primary' : 'bg-primary') : 'bg-transparent')} />
            </button>
          );
        })}
      </div>

      <section className="card mt-4 p-4">
        <p className="text-[13px] font-semibold text-silver">{fromKey(day).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })} · planned</p>
        <div className="mt-2 grid grid-cols-4 gap-2 text-center">
          {([['kcal', t.kcal, targets?.kcal], ['Protein', t.protein, goal], ['Carbs', t.carbs, targets?.carbs], ['Fat', t.fat, targets?.fat]] as const).map(([l, v, tg]) => (
            <div key={l} className="rounded-2xl bg-raised py-2"><p className="num text-[17px] font-extrabold">{fmt(v)}{l === 'kcal' ? '' : 'g'}</p><p className="text-[12px] text-silver">{l}{tg ? ` / ${fmt(tg)}` : ''}</p></div>
          ))}
        </div>
        {pva.hasPlan && (
          <p className="num mt-2 text-[13px] text-silver" data-testid="plan-vs-actual">Planned {energy(pva.planned.kcal)} · {fmt(pva.planned.protein)} g protein · Actually eaten {energy(pva.actual.kcal)} · {fmt(pva.actual.protein)} g protein{pva.counts.skipped ? ` · ${pva.counts.skipped} skipped` : ''}</p>
        )}
        <div className="mt-3 flex gap-2">
          <button onClick={() => setCopyFrom(day)} disabled={!dayPlan.length} className="chip !h-9 flex-1 justify-center text-[13px]"><Copy size={14} /> Copy this day</button>
        </div>
      </section>

      {SLOTS.map((s) => {
        const items = dayPlan.filter((e) => e.meal === s.meal);
        const open = items.filter((e) => e.planned && !e.skipped);
        return (
          <section key={s.meal} id={`plan-${s.meal}`} className={cx('mt-2.5', adding === s.meal && 'card pb-3')}>
            <button onClick={() => { haptic(); setAdding((m) => (m === s.meal ? null : s.meal)); }} aria-expanded={adding === s.meal} className={cx('flex h-14 w-full items-center justify-between pl-4 pr-3 text-left', adding !== s.meal && 'card')} data-testid={`plan-open-${s.meal}`}>
              <span className="text-[16px] font-bold">{s.label}</span>
              <span className="flex items-center gap-1 text-[14px] font-semibold text-accent"><Plus size={16} className={cx('transition', adding === s.meal && 'rotate-45')} /> {adding === s.meal ? 'Close' : 'Add'}</span>
            </button>
            {adding === s.meal && <div className="grid grid-cols-3 gap-2 px-3" data-testid={`plan-add-${s.meal}`}>
              <Link to={`/add?date=${day}&meal=${s.meal}&plan=1&from=planner`} className={ADD}><Utensils size={18} /> Food</Link>
              <Link to={`/add?date=${day}&meal=${s.meal}&plan=1&from=planner&recipe=1`} className={ADD}><BookOpen size={18} /> Recipe</Link>
              <Link to={`/meal?date=${day}&meal=${s.meal}&from=planner`} className={ADD}><Layers size={18} /> Build a plate</Link>
            </div>}
            {open.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5 px-1">
                {day <= today && <button onClick={() => confirmAllPlanned(open)} className="chip chip-on !h-8 !px-3 text-[13px]" data-testid="plan-meal-ate"><Check size={14} /> Ate this meal as planned</button>}
                <button onClick={() => skipAllPlanned(open)} className="chip !h-8 !px-3 text-[13px]" data-testid="plan-meal-skip">Skipped it</button>
              </div>
            )}
            {items.length > 0 && (
              <ul className="mt-2 space-y-2">
                {planBlocks(items).map((x) => { if (x.kind === 'plate') return <PlannedPlate key={x.plate.id} plate={x.plate} entries={x.entries} week={week} />; const e = x.entry; const st = planStatus(e); return (
                  <li key={e.id} className={cx('card p-3.5', st === 'skipped' && 'opacity-60')}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <button onClick={() => st !== 'eaten' && setEditing(e)} className="block max-w-full truncate text-left font-semibold" aria-label={`Change ${splitName(e.food.name).title}`}>{splitName(e.food.name).title}</button>
                        <PlanAllergy food={e.food} />
                        <p className="num text-[13px] text-silver">{fmt(e.grams)} g · {energy(((e.food.per100.kcal ?? 0) * e.grams) / 100)} · {fmt((e.food.per100.protein * e.grams) / 100)} g protein · <span className={cx('font-semibold', st === 'eaten' ? 'text-good' : st === 'skipped' ? 'text-dim' : 'text-primary')}>{st === 'eaten' ? `Eaten ${fmt(e.grams)} g of ${fmt(e.planGrams ?? e.grams)} g planned` : st === 'cooked' ? 'Cooked · not eaten yet' : st === 'skipped' ? 'Skipped' : 'Planned'}</span></p>
                      </div>
                      <button onClick={() => { remove(e.id); toast('Removed from plan'); }} className="grid h-8 w-8 shrink-0 place-items-center text-silver" aria-label="Remove from plan"><Trash2 size={15} /></button>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {st !== 'eaten' && <button onClick={() => setChecking(e)} className="chip chip-on !h-8 !px-3 text-[13px]"><Check size={14} /> {st === 'skipped' ? 'Actually, I had it' : 'Did you make it?'}</button>}
                      <button onClick={() => repeat(e)} className="chip !h-8 !px-3 text-[13px]"><Repeat size={13} /> Repeat this week</button>
                      {(e.meal === 'dinner' || e.meal === 'lunch') && e.food.source === 'recipe' && <button onClick={() => leftovers(e)} className="chip !h-8 !px-3 text-[13px]" data-testid="plan-leftovers"><Utensils size={13} /> Leftovers next day</button>}
                      <button onClick={() => setMoving([e])} className="chip !h-8 !px-3 text-[13px]" data-testid="plan-move"><MoveRight size={13} /> Move or copy</button>
                    </div>
                  </li>
                ); })}
              </ul>
            )}
          </section>
        );
      })}
      <div className="mt-4"><AddMealChip onAdded={(m) => setTimeout(() => document.getElementById(`plan-${m}`)?.scrollIntoView({ block: 'center' }), 50)} /></div>
      <WeekGrocery from={week[0]} to={week[6]} />
      <div className="mt-4"><PlanFollowed dates={week} title="This week, planned and eaten" /></div>
      <p className="mt-6 text-[13px] leading-relaxed text-dim">Planned food isn’t counted as eaten. When you have it, tap “Did you make it?” and enter how much you ate: your diary gets what you actually ate, and the plan keeps what you planned.</p>

      <Sheet open={!!copyFrom} onClose={() => setCopyFrom(null)} title="Copy this day to…">
        <div className="grid gap-2">
          {week.filter((d) => d !== copyFrom).map((d) => <button key={d} onClick={() => { copy(copyFrom!, d); setCopyFrom(null); }} className="btn-ghost w-full">{fromKey(d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })}</button>)}
        </div>
      </Sheet>
      <MovePlanSheet list={moving} onClose={() => setMoving(null)} />
      <PlanCheckSheet entry={checking} onClose={() => setChecking(null)} />
      <FoodSheet food={editing ? entryAsFood(editing, lookup) : null} entry={editing ?? undefined} date={editing?.date ?? day} preset={{ plan: true }} onClose={() => setEditing(null)} />
    </div>
  );
}

function Header({ onBack, onShop }: { onBack: () => void; onShop?: () => void }) {
  return (
    <header className="pt-safe flex items-center gap-3 pb-4">
      <BackButton onClick={onBack} />
      <h1 className="flex-1 page-title">Meal planner</h1>
      {onShop && <button onClick={onShop} className="chip !h-10"><ShoppingBasket size={15} /> Grocery list</button>}
    </header>
  );
}


