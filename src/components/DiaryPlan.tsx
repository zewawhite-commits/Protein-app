import { energy, energyNum, energyUnit } from '@/lib/show';
import { useEffect, useState, useLayoutEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarClock, Check, CheckCircle2, MoreHorizontal, Pencil, Plus, RefreshCw, Scale, Trash2, UtensilsCrossed, XCircle } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { answers } from '@/lib/mealPlan';
import { formatDay, relativeDay, todayKey } from '@/lib/dates';
import { splitName } from '@/lib/foods';
import { useFoodLookup } from '@/lib/hooks';
import { sumEntries } from '@/lib/nutrition';
import { packCode } from '@/lib/packPhotos';
import { cancelReplace, startReplace } from '@/lib/replacePlan';
import type { LogEntry, Meal } from '@/lib/types';
import { PlanAllergy } from './PlannedPlate';
import { confirmAllPlanned, skipAllPlanned } from './PlanCheck';
import { MovePlanSheet } from './MovePlan';
import { FoodVisual } from './FoodIcon';
import { haptic, toast } from './fx';
import { Sheet, cx, fmt } from './ui';

const title = (e: LogEntry) => splitName(e.food.name).title;
const asEaten = (list: LogEntry[]) => sumEntries(list.map((e) => ({ ...e, planned: false })));
/** "Salmon, potatoes and 2 more" */
const names = (list: LogEntry[]) => { const plate = list[0]?.plate?.name; if (plate && list.every((e) => e.plate?.id === list[0].plate?.id)) return plate; const n = list.map((e) => title(e).split(',')[0]); return n.length > 3 ? `${n.slice(0, 2).join(', ')} and ${n.length - 2} more` : n.join(', '); };

/** The day in two numbers that are never added together: what was eaten, and what is only planned. */
export function DayNumbers({ eaten, target, planned, onEaten }: { eaten: number; target?: number; planned: number; onEaten: () => void }) {
  return (
    <div className="grid grid-cols-2 gap-3" data-testid="day-numbers">
      <button onClick={onEaten} className="rounded-3xl bg-surface p-4 text-left" style={{ boxShadow: 'var(--shadow)' }} aria-label="Calories consumed: where they came from">
        <span className="block text-[14px] font-semibold text-silver">Consumed</span>
        <span className="num mt-1.5 block text-[34px] font-extrabold leading-none tracking-tight text-accent" data-testid="day-kcal-eaten">{fmt(energyNum(eaten))}</span>
        <span className="num mt-2 block text-[14px] text-silver">{target ? `of ${energy(target)}` : energyUnit()}</span>
      </button>
      <div className="rounded-3xl bg-surface p-4" style={{ boxShadow: 'var(--shadow)' }}>
        <span className="block text-[14px] font-semibold text-silver">Planned</span>
        <span className="num mt-1.5 block text-[34px] font-extrabold leading-none tracking-tight" data-testid="day-kcal-planned">{fmt(energyNum(planned))}</span>
        <span className="mt-2 block text-[14px] text-silver">{energyUnit()}, not counted yet</span>
      </div>
    </div>
  );
}

/** What of a planned meal was really eaten: every food with its own amount, saved in one go. */
export function EatMealSheet({ list, label, onClose }: { list: LogEntry[] | null; label: string; onClose: () => void }) {
  const today = todayKey();
  const [grams, setGrams] = useState<Record<string, string>>({});
  const [day, setDay] = useState(today);
  // Filled in before the sheet is drawn, and once per meal: nothing typed is ever written over.
  const which = list?.map((e) => e.id).join();
  useLayoutEffect(() => {
    if (!list) return;
    setGrams(Object.fromEntries(list.map((e) => [e.id, String(Math.round(e.planGrams ?? e.grams))])));
    setDay(list[0].date > today ? today : list[0].date);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [which]);
  if (!list) return null;
  const num = (e: LogEntry) => { const v = Number((grams[e.id] ?? '').replace(',', '.')); return Number.isFinite(v) && v > 0 ? Math.min(v, 5000) : 0; };
  const all = (part: number) => { haptic(); setGrams(Object.fromEntries(list.map((e) => [e.id, String(Math.round((e.planGrams ?? e.grams) * part))]))); };
  const t = asEaten(list.map((e) => ({ ...e, grams: num(e) })));
  const some = list.some((e) => num(e) > 0);
  const plannedDay = list[0].date;
  const save = () => {
    const { updateEntry } = useStore.getState();
    const now = useStore.getState().entries;
    // Only food that is still planned: a second tap or another phone can't count it twice.
    const due = list.filter((e) => now.some((x) => x.id === e.id && x.planned));
    const before = due.map((e) => ({ id: e.id, patch: { planned: e.planned, skipped: e.skipped, planGrams: e.planGrams, grams: e.grams, date: e.date } }));
    for (const e of due) updateEntry(e.id, (num(e) > 0 ? answers.ate(e, num(e), today, day) : answers.skipped()) as never);
    haptic(15);
    toast(`${label} added to your diary`, { action: { label: 'Undo', run: () => before.forEach((b) => updateEntry(b.id, b.patch as never)) } });
    onClose();
  };
  return (
    <Sheet open onClose={onClose} title="How much did you eat?">
      <div className="grid grid-cols-4 gap-2" role="group" aria-label="All of it or part">
        {([[0.5, 'Half'], [0.75, '¾'], [1, 'All'], [1.5, '1½×']] as const).map(([v, l]) => <button key={l} onClick={() => all(v)} className="chip !h-11 justify-center text-[14px]">{l}</button>)}
      </div>
      <ul className="mt-3 divide-y divide-line" data-testid="eat-meal-list">
        {list.map((e) => (
          <li key={e.id} className="flex items-center gap-3 py-3">
            <span className="min-w-0 flex-1"><span className="block truncate text-[16px] font-semibold">{title(e)}</span><span className="num block text-[13px] text-silver">{num(e) > 0 ? `${energy(asEaten([{ ...e, grams: num(e) }]).kcal)}` : 'Not eaten'} · planned {fmt(e.planGrams ?? e.grams)} g</span></span>
            <label className="flex h-11 items-center gap-1 rounded-full bg-raised px-4"><input inputMode="decimal" value={grams[e.id] ?? ''} onFocus={(x) => x.target.select()} onChange={(x) => setGrams((g) => ({ ...g, [e.id]: x.target.value.replace(/[^\d.,]/g, '') }))} aria-label={`${title(e)}: grams eaten`} className="num w-14 bg-transparent text-right text-[17px] font-bold outline-none" /><span className="text-[14px] text-silver">g</span></label>
          </li>
        ))}
      </ul>
      {plannedDay < today && (
        <div className="mt-2 grid grid-cols-2 gap-2" role="radiogroup" aria-label="When did you eat it?" data-testid="eat-meal-day">
          {[plannedDay, today].map((d) => <button key={d} role="radio" aria-checked={day === d} onClick={() => setDay(d)} className={cx('chip !h-11 justify-center', day === d && 'chip-on')}>Ate it {d === today ? 'today' : formatDay(d, { weekday: 'short', day: 'numeric', month: 'short' })}</button>)}
        </div>
      )}
      <button onClick={save} disabled={!some} className="btn-primary mt-4 w-full" data-testid="eat-meal-save">Add {energy(t.kcal)} to {day === today ? 'today' : formatDay(day, { weekday: 'long' })}</button>
    </Sheet>
  );
}

/** Meal Planner inside the Diary: what is planned for this day, kept apart from what was eaten until it is marked as eaten. */
export function MealPlanner({ date, entries, order, onEdit, from = 'diary', bare }: { /** Where "Plan a meal" comes back to. */ from?: 'diary' | 'week'; /** The page already has the heading. */ bare?: boolean; date: string; entries: LogEntry[]; order: { value: Meal; label: string }[]; onEdit: (e: LogEntry) => void }) {
  const nav = useNavigate();
  const lookup = useFoodLookup();
  const today = todayKey();
  const [menu, setMenu] = useState<Meal | null>(null);
  const [eat, setEat] = useState<Meal | null>(null);
  const [moving, setMoving] = useState<LogEntry[] | null>(null);
  useEffect(() => cancelReplace(), []);
  const open = entries.filter((e) => e.planned && !e.skipped);
  const skipped = entries.filter((e) => e.skipped);
  const done = entries.filter((e) => !e.planned && e.planGrams != null);
  const of = (m: Meal | null) => open.filter((e) => e.meal === m);
  const label = (m: Meal | null) => order.find((x) => x.value === m)?.label ?? 'Meal';
  const swap = (m: Meal, plan: boolean) => { const l = of(m); startReplace(l.map((e) => e.id), plan || date <= today ? date : today, m); setMenu(null); nav(`/add?date=${plan || date <= today ? date : today}&meal=${m}${plan ? '&plan=1' : ''}&from=${from}`); };
  const remove = (l: LogEntry[], what: string) => {
    const { removeEntry } = useStore.getState();
    for (const e of l) removeEntry(e.id, { keepPhoto: true });
    const ids = new Set(l.map((e) => e.id));
    toast(`Removed ${what} from the plan`, { action: { label: 'Undo', run: () => useStore.setState((s) => ({ entries: [...s.entries, ...l], deleted: Object.fromEntries(Object.entries(s.deleted).filter(([k]) => !ids.has(k))) })) } });
  };
  const when = date === today ? 'Planned for today' : `Planned for ${relativeDay(date).toLowerCase() === relativeDay(date) ? relativeDay(date) : relativeDay(date).replace(/^(Tomorrow|Yesterday)/, (x) => x.toLowerCase())}`;
  const action = (Icon: typeof Check, text: string, run: () => void, id: string, danger?: boolean) => <button key={id} onClick={() => { haptic(); run(); }} className={cx('flex min-h-14 w-full items-center gap-3 text-left text-[16px] font-semibold', danger && 'text-danger')} data-testid={id}><Icon size={20} className={cx('shrink-0', !danger && 'text-accent')} /> {text}</button>;
  const m = menu;
  return (
    <section className={bare ? '' : 'mt-5'} data-testid="day-planned">
      <div className={cx('mb-2 flex items-center gap-2 px-1', bare && 'hidden')}>
        <h2 className="text-[20px] font-extrabold tracking-tight">Planned meals</h2>
        {open.length > 0 && <span className="rounded-full bg-raised px-2.5 py-1 text-[13px] font-semibold text-silver" data-testid="planned-status">Not eaten</span>}
        <Link to={`/add?date=${date}&plan=1&from=${from}`} className="ml-auto flex h-11 items-center gap-1 text-[15px] font-semibold text-accent" data-testid="diary-plan-meal"><Plus size={18} /> Plan a meal</Link>
      </div>
      {open.length > 0 && (
        <div className="card divide-y divide-line px-4">
          {order.filter((x) => of(x.value).length).map((x) => {
            const l = of(x.value), t = asEaten(l);
            return (
              <div key={x.value} className="py-4" data-testid={`planned-${x.value}`}>
                <div className="flex items-center gap-3">
                  <FoodVisual name={l[0].food.name} category={lookup(l[0].foodId)?.category} photoId={l[0].photoId} barcode={packCode(l[0].food)} fdcId={l[0].food.fdcId} size={56} />
                  <button onClick={() => setMenu(x.value)} className="min-w-0 flex-1 text-left">
                    <span className="block text-[17px] font-bold">{x.label}</span>
                    <span className="num line-clamp-2 block text-[14px] leading-snug text-silver">{names(l)} · {energy(t.kcal)}</span>
                    <span className="block text-[13px] text-silver">{when}{l.every((e) => e.cooked) ? ' · cooked' : ''}</span>
                  </button>
                  <button onClick={() => { haptic(); setMenu(x.value); }} className="grid h-11 w-11 shrink-0 place-items-center rounded-full" aria-label={`${x.label}: change, move or remove`} data-testid="plan-menu"><MoreHorizontal size={20} /></button>
                </div>
                {l.map((e) => <PlanAllergy key={e.id} food={e.food} />)}
                <button onClick={() => (date <= today ? confirmAllPlanned(l) : setEat(x.value))} className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-full border-2 border-accent text-[16px] font-bold text-accent transition active:scale-[.98] active:bg-accent/10" data-testid="plan-mark-eaten">{date <= today ? `Mark ${x.label.toLowerCase()} as eaten` : 'I ate it already'}</button>
              </div>
            );
          })}
        </div>
      )}
      {!bare && !open.length && !skipped.length && <p className="px-1 text-[15px] text-silver">{done.length ? 'Everything planned has been eaten.' : 'Nothing planned.'}</p>}
      {skipped.length > 0 && (
        <ul className="mt-2 px-1" data-testid="plan-skipped">
          {skipped.map((e) => <li key={e.id} className="flex min-h-11 items-center gap-2 text-[14px] text-silver"><XCircle size={16} className="shrink-0" /><span className="min-w-0 flex-1 truncate">{title(e)} · skipped</span><button onClick={() => useStore.getState().updateEntry(e.id, { skipped: false })} className="h-11 px-2 font-semibold text-accent">Plan again</button></li>)}
        </ul>
      )}
      <Sheet open={!!m && of(m).length > 0} onClose={() => setMenu(null)} title={`${label(m)}, planned`}>
        {m && (
          <>
            <div className="divide-y divide-line">
              {of(m).map((e) => (
                <div key={e.id} className="flex items-center gap-2">
                  <button onClick={() => { setMenu(null); onEdit(e); }} className="flex min-h-14 min-w-0 flex-1 items-center gap-2 text-left" aria-label={`Change ${title(e)}`} data-testid="plan-food"><span className="min-w-0 flex-1"><span className="block truncate text-[16px] font-semibold">{title(e)}</span><span className="num block text-[13px] text-silver">{fmt(e.grams)} g · {energy(asEaten([e]).kcal)}</span></span><Pencil size={16} className="shrink-0 text-dim" /></button>
                  {of(m).length > 1 && <button onClick={() => { haptic(); remove([e], title(e)); }} className="grid h-11 w-11 shrink-0 place-items-center text-dim" aria-label={`Remove ${title(e)}`}><Trash2 size={17} /></button>}
                </div>
              ))}
            </div>
            <div className="mt-2 divide-y divide-line border-t border-line">
              {date <= today && action(CheckCircle2, 'Mark as eaten', () => { setMenu(null); confirmAllPlanned(of(m)); }, 'plan-sheet-eaten')}
              {action(Scale, 'I ate a different amount', () => { setMenu(null); setEat(m); }, 'plan-other-amount')}
              {action(UtensilsCrossed, 'I ate something else', () => swap(m, false), 'plan-else')}
              {action(RefreshCw, 'Replace', () => swap(m, true), 'plan-replace')}
              {action(CalendarClock, 'Move to another day', () => { setMenu(null); setMoving(of(m)); }, 'plan-reschedule')}
              {action(XCircle, 'Skipped it', () => { setMenu(null); skipAllPlanned(of(m)); }, 'plan-skip')}
              {action(Trash2, 'Remove', () => { setMenu(null); remove(of(m), label(m).toLowerCase()); }, 'plan-remove', true)}
            </div>
          </>
        )}
      </Sheet>
      <EatMealSheet list={eat && of(eat).length ? of(eat) : null} label={label(eat)} onClose={() => setEat(null)} />
      <MovePlanSheet list={moving} onClose={() => setMoving(null)} />
    </section>
  );
}
