import { energy } from '@/lib/show';
import { useUnits } from '@/lib/useUnits';
import { typed } from '@/lib/typed';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Apple, Bell, Check, ChevronLeft, ChevronRight, Copy, Droplet, Dumbbell, Footprints, Leaf, Moon, MoreHorizontal, Pencil, Pill, Play, Plus, Repeat, Ruler, ShoppingBasket, SlidersHorizontal, Sofa, CalendarClock, RotateCcw, Trash2, XCircle } from 'lucide-react';
import { useStore, goalOn } from '@/store/useStore';
import { addDays, formatDay, fromFirst, fromKey, relativeDay, todayKey, weekOf } from '@/lib/dates';
import { CATS, DEFAULT_CATS, dayCounts, exerciseText, kindOf, planDetail, statusOf, weekProgress, type WeekCat, type WeekRecords } from '@/lib/weekPlan';
import { copyDay, copyItem, complete, laterInSeries, moveItem, reopen, repeatItem, skip, trackedLive } from '@/lib/weekActions';
import { isWorkout, type PlanKind, type ScheduledWorkout } from '@/lib/schedule';
import { DEFAULT_STEP_GOAL } from '@/lib/activity';
import { drink } from '@/lib/show';
import { sleepTotal } from '@/lib/sleep';
import { sumEntries } from '@/lib/nutrition';
import { eatenOf } from '@/lib/diary';
import { mealLabel, useMealOptions } from '@/lib/meals';
import type { LogEntry } from '@/lib/types';
import { Sheet, SubTabs, cx, fmt } from '../ui';
import { haptic, toast } from '../fx';
import { WaterSheet, waterGoal } from '../Water';
import { SleepCard, fmtSleep } from '../Sleep';
import { StepsSheet } from '../Movement';
import { MealPlanner } from '../DiaryPlan';
import { planDay } from '../DiaryOrPlan';
import { PlanSheet } from './PlanSheet';
import { DoneSheet } from './DoneSheet';
import { RemindSheet } from './RemindSheet';

const ICON: Record<WeekCat, typeof Apple> = { meals: Apple, workout: Dumbbell, steps: Footprints, water: Droplet, sleep: Moon, recovery: Sofa, supplement: Pill, wellness: Leaf, body: Ruler, prep: ShoppingBasket };
const SUN_DAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const SUN_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dayNames = () => ({ DAY: fromFirst(SUN_DAY), LONG: fromFirst(SUN_LONG) });
type Tab = 'plan' | 'week' | 'progress';

/**
 * This Week: the whole week's plan next to what really happened. Plans never count; finishing something
 * records it in the Diary once, and progress is added up from the Diary only.
 */
export function WeekView({ date, setDate, onEdit }: { date: string; setDate: (d: string) => void; onEdit: (e: LogEntry) => void }) {
  const { DAY, LONG } = dayNames();
  const nav = useNavigate();
  const today = todayKey(), days = useMemo(() => weekOf(date), [date]);
  const s = useStore();
  const { settings, profile, updateSettings } = s;
  const cats = settings.weekCats?.length ? settings.weekCats : DEFAULT_CATS;
  const order = useMealOptions();
  const [tab, setTab] = useState<Tab>('plan');
  const [adding, setAdding] = useState<PlanKind | null>(null);
  const { lb } = useUnits();
  const [editing, setEditing] = useState<ScheduledWorkout | null>(null);
  const [doneFor, setDoneFor] = useState<ScheduledWorkout | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [repeating, setRepeating] = useState<ScheduledWorkout | null>(null);
  const [sheet, setSheet] = useState<'water' | 'steps' | 'sleep' | 'custom' | 'copy' | 'remind' | null>(null);
  const [picking, setPicking] = useState<{ item: ScheduledWorkout; how: 'move' | 'copy' } | null>(null);

  const rec: WeekRecords = { entries: s.entries, exercises: s.exercises, workoutLogs: s.workoutLogs, water: s.water ?? {}, sleep: s.sleep ?? {}, steps: s.steps ?? {}, plans: s.scheduledWorkouts };
  const goals = { protein: (d: string) => goalOn(d, s.goalHistory, profile), steps: settings.stepGoal ?? DEFAULT_STEP_GOAL, water: waterGoal(profile?.bodyWeightKg, settings.waterGoalMl), sleep: settings.sleepGoalH ?? 8, workouts: settings.workoutsPerWeek };
  const menu = s.scheduledWorkouts.find((w) => w.id === menuId) ?? null;
  const entries = s.entries.filter((e) => e.date === date);
  const eaten = eatenOf(entries), plannedFood = entries.filter((e) => e.planned && !e.skipped);
  const itemsOf = (d: string, c: WeekCat) => rec.plans.filter((p) => p.date === d && kindOf(p) === c).sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99') || a.createdAt - b.createdAt);
  const mealOrder = [...order, ...[...new Set(entries.map((e) => e.meal))].filter((m) => !order.some((o) => o.value === m)).map((m) => ({ value: m, label: mealLabel(m) }))];

  const rank = (m: string) => { const k = mealOrder.findIndex((o) => o.value === m); return k < 0 ? 99 : k; };
  /** A tap finishes simple things straight away; exercise asks what really happened. */
  const tick = (w: ScheduledWorkout) => {
    haptic();
    const st = statusOf(w, rec);
    if (st !== 'open') { if (trackedLive(w)) { nav('/workout'); return; } setMenuId(w.id); return; }
    if (isWorkout(w) || w.kind === 'body') { setDoneFor(w); return; }
    complete(w.id, w.minutes ? { minutes: w.minutes } : {});
    toast(`${w.name} done`, { action: { label: 'Undo', run: () => reopen(w.id) } });
  };
  const start = (w: ScheduledWorkout) => nav(w.routineId && s.routines.some((r) => r.id === w.routineId) ? `/workout?routine=${w.routineId}` : w.workoutId ? `/train?lib=${w.workoutId}` : `/workout?planned=${w.id}`);
  const remove = (list: ScheduledWorkout[]) => {
    for (const w of list) s.removeScheduledWorkout(w.id);
    const ids = new Set(list.map((w) => w.id));
    toast(list.length > 1 ? `${list.length} removed` : `${list[0].name} removed from the plan`, { action: { label: 'Undo', run: () => useStore.setState((x) => ({ scheduledWorkouts: [...x.scheduledWorkouts, ...list], deleted: Object.fromEntries(Object.entries(x.deleted).filter(([k]) => !ids.has(k))) })) } });
  };

  const itemRow = (w: ScheduledWorkout) => {
    const st = statusOf(w, rec), detail = planDetail(w, lb);
    const extra = st === 'partial' ? 'Partly done' : st === 'skipped' ? 'Skipped' : w.movedFrom && st === 'open' ? `Moved from ${formatDay(w.movedFrom, { weekday: 'long' })}` : '';
    return (
      <li key={w.id} className="flex items-center gap-1" data-testid="week-item" data-status={st}>
        <button onClick={() => tick(w)} className="grid h-12 w-10 shrink-0 place-items-center" aria-label={st === 'open' ? `Mark ${w.name} as done` : `${w.name}: ${st}`} data-testid="week-tick">
          <span className={cx('grid h-6 w-6 place-items-center rounded-full border-2', st === 'done' ? 'border-primary bg-primary text-on-primary' : st === 'partial' ? 'border-accent text-accent' : 'border-dim')}>{st === 'done' ? <Check size={14} strokeWidth={3.2} /> : st === 'partial' ? <span className="h-2 w-2 rounded-full bg-accent" /> : null}</span>
        </button>
        <button onClick={() => { haptic(); setMenuId(w.id); }} className="flex min-h-12 min-w-0 flex-1 items-center gap-2 py-1.5 text-left" data-testid="week-item-open">
          <span className="min-w-0 flex-1"><span className={cx('block truncate text-[15px] font-semibold', st === 'skipped' && 'text-silver line-through')}>{w.name}</span>{(detail || extra) && <span className="num block truncate text-[13px] text-silver">{[detail, extra].filter(Boolean).join(' · ')}</span>}</span>
          <MoreHorizontal size={18} className="shrink-0 text-dim" />
        </button>
      </li>
    );
  };

  const goalText: Partial<Record<WeekCat, { now: number; goal: number; text: string }>> = {
    steps: { now: rec.steps[date]?.steps ?? 0, goal: goals.steps, text: date > today ? `${fmt(goals.steps)} steps` : `${fmt(rec.steps[date]?.steps ?? 0)} of ${fmt(goals.steps)}` },
    water: { now: rec.water[date] ?? 0, goal: goals.water, text: date > today ? drink(goals.water) : `${drink(rec.water[date] ?? 0)} of ${drink(goals.water)}` },
    sleep: { now: sleepTotal(rec.sleep[date]), goal: goals.sleep, text: date > today ? `${fmtSleep(goals.sleep)} a night` : sleepTotal(rec.sleep[date]) ? `${fmtSleep(sleepTotal(rec.sleep[date]))} of ${fmtSleep(goals.sleep)}` : `Goal ${fmtSleep(goals.sleep)}` },
  };
  const category = (c: WeekCat) => {
    const Icon = ICON[c], label = CATS.find((x) => x.id === c)!.label, g = goalText[c], items = g || c === 'meals' ? [] : itemsOf(date, c);
    const pct = g ? Math.min(100, (g.now / g.goal) * 100) : 0;
    const add = () => { haptic(); if (c === 'meals') nav(`/add?date=${date}&plan=1&from=week`); else if (g) { if (date > today) setSheet('custom'); else setSheet(c as 'water' | 'steps' | 'sleep'); } else setAdding(c as PlanKind); };
    const sub = c === 'meals' ? [plannedFood.length ? `${energy(sumEntries(plannedFood.map((e) => ({ ...e, planned: false }))).kcal)} planned` : '', eaten.length ? `${energy(sumEntries(eaten).kcal)} eaten` : ''].filter(Boolean).join(' · ') || 'Nothing planned' : g ? g.text : items.length ? '' : 'Nothing planned';
    return (
      <section key={c} className="py-2.5" data-testid={`week-${c}`}>
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent/10 text-accent"><Icon size={19} /></span>
          <div className="min-w-0 flex-1"><p className="text-[16px] font-bold leading-tight">{label}</p>{sub && <p className="num text-[14px] text-silver">{sub}</p>}
            {g && date <= today && <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} /></div>}</div>
          <button onClick={add} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-raised text-accent" aria-label={c === 'meals' ? 'Plan a meal' : g ? (date > today ? `Change your ${label.toLowerCase()} goal` : `Add ${label.toLowerCase()}`) : `Plan ${label.toLowerCase()}`} data-testid={`week-add-${c}`}>{g && date > today ? <Pencil size={17} /> : <Plus size={20} />}</button>
        </div>
        {c === 'meals' && entries.some((e) => e.planned || e.skipped) && <div className="mt-3"><MealPlanner bare from="week" date={date} entries={entries} order={mealOrder} onEdit={onEdit} /></div>}
        {items.length > 0 && <ul className="mt-1">{items.map(itemRow)}</ul>}
      </section>
    );
  };

  const act = (Icon: typeof Check, text: string, run: () => void, id: string, danger?: boolean) => <button key={id} onClick={() => { haptic(); setMenuId(null); run(); }} className={cx('flex min-h-14 w-full items-center gap-3 text-left text-[16px] font-semibold', danger && 'text-danger')} data-testid={id}><Icon size={20} className={danger ? '' : 'text-accent'} /> {text}</button>;
  const range = `${formatDay(days[0], { day: 'numeric', month: 'short' })} – ${formatDay(days[6], { day: 'numeric', month: 'short' })}`;
  const progress = tab === 'progress' ? weekProgress(days, cats, rec, goals) : [];
  const i = days.indexOf(date);
  return (
    <div data-testid="week-view" data-date={date}>
      <div className="flex items-center gap-1">
        <button onClick={() => setDate(addDays(date, -7))} className="grid h-11 w-11 place-items-center rounded-full" aria-label="Week before"><ChevronLeft size={20} /></button>
        <button onClick={() => setDate(today)} className="min-w-0 flex-1 text-center"><span className="block text-[17px] font-bold">{days.includes(today) ? 'This week' : range}</span>{days.includes(today) ? <span className="block text-[13px] text-silver">{range}</span> : <span className="block text-[13px] font-semibold text-accent">Back to this week</span>}</button>
        <button onClick={() => setDate(addDays(date, 7))} className="grid h-11 w-11 place-items-center rounded-full" aria-label="Week after"><ChevronRight size={20} /></button>
      </div>
      <div className="mt-2 grid grid-cols-7" role="radiogroup" aria-label="Day">
        {days.map((d, k) => { const c = dayCounts(d, rec, cats), on = d === date; return (
          <button key={d} role="radio" aria-checked={on} aria-label={`${formatDay(d)}${c.open ? `, ${c.open} to do` : ''}${c.done ? `, ${c.done} done` : ''}`} onClick={() => { haptic(); setDate(d); if (tab === 'progress') setTab('plan'); }} className="flex flex-col items-center gap-1 py-1" data-testid="week-day">
            <span className="text-[13px] font-semibold text-silver">{DAY[k]}</span>
            <span className={cx('num grid h-10 w-10 place-items-center rounded-full text-[16px] font-bold transition', on ? 'bg-primary text-on-primary' : d === today ? 'text-accent ring-2 ring-accent/40' : '')}>{fromKey(d).getDate()}</span>
            <span className={cx('h-1.5 w-1.5 rounded-full', c.open ? 'bg-dim' : c.done ? 'bg-accent' : 'bg-transparent')} aria-hidden />
          </button>
        ); })}
      </div>
      <div className="mt-2 flex items-end gap-2">
        <div className="min-w-0 flex-1"><SubTabs value={tab} onChange={(t) => { haptic(); setTab(t); }} label="This week" testId="week-tabs" options={[{ value: 'plan', label: 'Day plan' }, { value: 'week', label: 'All 7 days' }, { value: 'progress', label: 'Progress' }]} /></div>
        <button onClick={() => { haptic(); setSheet('custom'); }} className="grid h-11 w-11 shrink-0 place-items-center text-accent" aria-label="Choose what to plan" data-testid="week-customise"><SlidersHorizontal size={20} /></button>
      </div>

      {tab === 'plan' && (
        <div className="mt-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[20px] font-extrabold tracking-tight">{date === today ? 'Today' : LONG[i]}</h2>
            <button onClick={() => { haptic(); setSheet('copy'); }} className="flex h-11 items-center gap-1.5 text-[14px] font-semibold text-accent" data-testid="week-copy-day"><Copy size={15} /> Copy day</button>
          </div>
          <div className="divide-y divide-line">{CATS.filter((c) => cats.includes(c.id)).map((c) => category(c.id))}</div>
          <button onClick={() => { haptic(); setSheet('remind'); }} className="mt-3 flex min-h-11 items-center gap-2 text-[14px] font-semibold text-accent" data-testid="week-remind"><Bell size={16} /> Remind me</button>
          <Link to={`/history?date=${date}`} className="flex min-h-11 items-center gap-1 text-[14px] font-semibold text-accent" data-testid="week-to-diary">Open the Diary for {date === today ? 'today' : LONG[i]} <ChevronRight size={16} /></Link>
        </div>
      )}
      {tab === 'week' && (
        <ul className="mt-2 divide-y divide-line" data-testid="week-overview">
          {days.map((d, k) => { const food = rec.entries.filter((e) => e.date === d && !e.skipped), items = rec.plans.filter((p) => p.date === d && cats.includes(kindOf(p) as WeekCat)); const meals = [...new Set(food.map((e) => e.meal))].sort((a, b) => rank(a) - rank(b)).map((m) => mealLabel(m)); return (
            <li key={d}><button onClick={() => { haptic(); setDate(d); setTab('plan'); }} className="flex min-h-16 w-full items-center gap-3 py-3 text-left">
              <span className="w-11 shrink-0 text-center"><span className="block text-[13px] text-silver">{LONG[k].slice(0, 3)}</span><span className={cx('num block text-[18px] font-bold', d === today && 'text-accent')}>{fromKey(d).getDate()}</span></span>
              <span className="min-w-0 flex-1 text-[14px]">
                {cats.includes('meals') && meals.length > 0 && <span className="block truncate"><b>Meals</b> <span className="text-silver">{meals.join(', ')}</span></span>}
                {items.map((w) => { const st = statusOf(w, rec); return <span key={w.id} className="flex items-center gap-1.5">{st === 'done' || st === 'partial' ? <Check size={14} className="shrink-0 text-accent" /> : null}<span className={cx('truncate', st === 'skipped' && 'text-silver line-through')}>{w.name}{w.minutes ? <span className="num text-silver"> · {w.minutes} min</span> : null}</span></span>; })}
                {!meals.length && !items.length && <span className="text-dim">Nothing yet</span>}
              </span>
              <ChevronRight size={17} className="shrink-0 text-dim" />
            </button></li>
          ); })}
        </ul>
      )}
      {tab === 'progress' && (
        <div className="mt-2" data-testid="week-progress">
          <ul className="divide-y divide-line">
            {progress.map((r) => (
              <li key={r.id} className="py-3.5" data-testid={`progress-${r.id}`}>
                <div className="flex items-baseline justify-between gap-3"><span className="text-[15px] font-semibold">{r.label}</span><span className="num text-[15px] font-bold">{r.value}</span></div>
                <div className="mt-2 grid grid-cols-7 gap-1.5" aria-hidden>{r.days.map((x, k) => <span key={k} className={cx('h-1.5 rounded-full', x === 'full' ? 'bg-accent' : x === 'some' ? 'bg-accent/40' : 'bg-raised')} />)}</div>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[13px] text-silver">Counted from your Diary. Plans don’t count until they’re done.</p>
          <Link to="/reports" className="mt-1 flex min-h-11 items-center gap-1 text-[14px] font-semibold text-accent">Full report <ChevronRight size={16} /></Link>
        </div>
      )}

      <PlanSheet open={!!adding || !!editing} kind={editing ? kindOf(editing) : adding ?? 'workout'} date={date} item={editing} onClose={() => { setAdding(null); setEditing(null); }} />
      <RemindSheet open={sheet === 'remind'} days={days} onClose={() => setSheet(null)} />
      <DoneSheet item={doneFor} onClose={() => setDoneFor(null)} />
      <Sheet open={!!menu} onClose={() => setMenuId(null)} title={menu?.name}>
        {menu && (() => { const st = statusOf(menu, rec), live = trackedLive(menu), later = laterInSeries(menu); return (
          <div className="pb-2" data-testid="week-item-menu">
            {[planDetail(menu, lb), menu.actual?.note ?? menu.note].filter(Boolean).map((t) => <p key={t} className="num text-[14px] text-silver">{t}</p>)}
            {(menu.actual?.exercises ?? menu.exercises)?.map((e, k) => <p key={k} className="num mt-1 text-[14px]"><b>{e.name}</b> <span className="text-silver">{exerciseText(e, lb)}</span></p>)}
            <div className="mt-2 divide-y divide-line">
              {st === 'open' && isWorkout(menu) && menu.date === today && act(Play, 'Start now', () => start(menu), 'item-start')}
              {st === 'open' && act(Check, isWorkout(menu) || menu.kind === 'body' ? 'I did it' : 'Done', () => (isWorkout(menu) || menu.kind === 'body' ? setDoneFor(menu) : tick(menu)), 'item-done')}
              {(st === 'done' || st === 'partial') && !live && !menu.matched && isWorkout(menu) && act(Pencil, 'Change what I did', () => setDoneFor(menu), 'item-change-done')}
              {live && act(Dumbbell, 'Open workout history', () => nav('/workout'), 'item-history')}
              {st !== 'open' && !live && act(RotateCcw, 'Not done yet', () => { reopen(menu.id); toast('Back on your plan'); }, 'item-reopen')}
              {st === 'open' && act(Pencil, 'Change the plan', () => setEditing(menu), 'item-edit')}
              {st === 'open' && act(CalendarClock, 'Move to another day', () => setPicking({ item: menu, how: 'move' }), 'item-move')}
              {act(Copy, 'Copy to another day', () => setPicking({ item: menu, how: 'copy' }), 'item-copy')}
              {act(Repeat, 'Repeat every week', () => setRepeating(menu), 'item-repeat')}
              {st === 'open' && act(XCircle, 'Skip it', () => { skip(menu.id); toast(`${menu.name} skipped`, { action: { label: 'Undo', run: () => reopen(menu.id) } }); }, 'item-skip')}
              {act(Trash2, 'Remove from the plan', () => remove([menu]), 'item-remove', true)}
              {later.length > 1 && act(Trash2, `Remove this and ${later.length - 1} later`, () => remove(later), 'item-remove-later', true)}
            </div>
            {(st === 'done' || st === 'partial') && isWorkout(menu) && <p className="mt-2 text-[13px] text-silver">Removing it here keeps the activity in your Diary.</p>}
          </div>
        ); })()}
      </Sheet>
      <DayPicker open={!!picking} from={date} title={picking ? `${picking.how === 'move' ? 'Move' : 'Copy'} ${picking.item.name} to` : ''} onClose={() => setPicking(null)}
        onPick={(d) => { if (!picking) return; const { item, how } = picking; if (how === 'move') { moveItem(item.id, d); toast(`Moved to ${planDay(d)}`, { action: { label: 'Undo', run: () => moveItem(item.id, item.date) } }); } else toast(copyItem(item, d) ? `Copied to ${planDay(d)}` : `Already planned for ${planDay(d)}`); setPicking(null); }} />
      <DayPicker open={sheet === 'copy'} from={date} title={`Copy ${relativeDay(date).toLowerCase() === 'today' ? 'today' : LONG[i]}’s plan to`} onClose={() => setSheet(null)}
        onPick={(d) => { const n = copyDay(date, d); toast(n ? `Copied to ${planDay(d)}` : 'Nothing new to copy'); setSheet(null); }} />
      <RepeatItemSheet item={repeating} onClose={() => setRepeating(null)} />
      <WaterSheet date={date} open={sheet === 'water'} onClose={() => setSheet(null)} />
      <StepsSheet date={date} open={sheet === 'steps'} onClose={() => setSheet(null)} />
      <Sheet open={sheet === 'sleep'} onClose={() => setSheet(null)} title="Sleep">{sheet === 'sleep' && <SleepCard date={date} bare first />}</Sheet>
      <Sheet open={sheet === 'custom'} onClose={() => setSheet(null)} title="Your week">
        <div className="pb-2" data-testid="week-custom">
          <p className="text-[14px] text-silver">Turn on what you want to plan.</p>
          <div className="mt-1 divide-y divide-line">
            {CATS.map((c) => { const on = cats.includes(c.id), Icon = ICON[c.id]; return (
              <button key={c.id} role="switch" aria-checked={on} onClick={() => { haptic(); const next = on ? cats.filter((x) => x !== c.id) : [...cats, c.id]; if (next.length) updateSettings({ weekCats: next }); else toast('Keep at least one'); }} className="flex min-h-14 w-full items-center gap-3 py-2 text-left" data-testid={`cat-${c.id}`}>
                <Icon size={20} className="shrink-0 text-accent" /><span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{c.label}</span><span className="block text-[13px] text-silver">{c.sub}</span></span>
                <span className={cx('flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition', on ? 'justify-end bg-accent' : 'bg-line')}><span className="h-6 w-6 rounded-full bg-white shadow" /></span>
              </button>
            ); })}
          </div>
          <p className="label mt-5">Goals</p>
          <div className="grid grid-cols-2 gap-3">
            <Goal label="Workouts a week" value={goals.workouts} max={14} onSave={(v) => updateSettings({ workoutsPerWeek: v })} />
            <Goal label="Steps a day" value={goals.steps} max={100000} onSave={(v) => updateSettings({ stepGoal: v })} />
            <Goal label="Water a day (ml)" value={goals.water} max={10000} onSave={(v) => updateSettings({ waterGoalMl: v })} />
            <Goal label="Sleep (hours)" value={goals.sleep} max={14} onSave={(v) => updateSettings({ sleepGoalH: v })} />
          </div>
          <button onClick={() => setSheet(null)} className="btn-primary mt-5 w-full">Done</button>
        </div>
      </Sheet>
    </div>
  );
}

function Goal({ label, value, max, onSave }: { label: string; value?: number; max: number; onSave: (v: number) => void }) {
  const [t, setT] = useState(String(value ?? ''));
  return <label className="block"><span className="block text-[13px] text-silver">{label}</span><input inputMode="decimal" value={t} onChange={(e) => { const v = typed(e.target.value).slice(0, 6); setT(v); const x = Number(v); if (x > 0 && x <= max) onSave(x); }} className="field num mt-1" aria-label={label} /></label>;
}

/** The next two weeks as buttons, or any date. */
function DayPicker({ open, title, from, onPick, onClose }: { open: boolean; title: string; from: string; onPick: (d: string) => void; onClose: () => void }) {
  const start = weekOf(from < todayKey() ? todayKey() : from)[0];
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="grid grid-cols-2 gap-2 pb-2" data-testid="day-picker">
        {Array.from({ length: 14 }, (_, k) => addDays(start, k)).filter((d) => d !== from && d >= todayKey()).slice(0, 8).map((d) => <button key={d} onClick={() => { haptic(); onPick(d); }} className="chip !h-12 justify-center text-[14px]" data-date={d}>{relativeDay(d)}</button>)}
        <label className="chip relative col-span-2 !h-12 justify-center text-[14px]">Another day<input type="date" onChange={(e) => e.target.value && e.target.value !== from && onPick(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label="Another day" /></label>
      </div>
    </Sheet>
  );
}

function RepeatItemSheet({ item, onClose }: { item: ScheduledWorkout | null; onClose: () => void }) {
  const { DAY, LONG } = dayNames();
  const own = item ? weekOf(item.date).indexOf(item.date) : 0;
  const [picked, setPicked] = useState<number[] | null>(null);
  const [weeks, setWeeks] = useState(4);
  const on = picked ?? [own];
  const close = () => { setPicked(null); onClose(); };
  return (
    <Sheet open={!!item} onClose={close} title={`Repeat ${item?.name ?? ''}`}>
      <div className="space-y-5 pb-2" data-testid="repeat-item">
        <div className="grid grid-cols-7 gap-1.5">{DAY.map((d, k) => <button key={k} aria-pressed={on.includes(k)} aria-label={LONG[k]} onClick={() => { haptic(); setPicked(on.includes(k) ? on.filter((x) => x !== k) : [...on, k]); }} className={cx('grid h-11 place-items-center rounded-full text-[15px] font-bold', on.includes(k) ? 'bg-primary text-on-primary' : 'bg-raised')}>{d}</button>)}</div>
        <div><p className="label">For how long</p><div className="flex flex-wrap gap-2">{[1, 2, 4, 8, 12].map((w) => <button key={w} aria-pressed={weeks === w} onClick={() => { haptic(); setWeeks(w); }} className={cx('chip !h-11 text-[14px]', weeks === w && 'chip-on')}>{w === 1 ? 'This week' : `${w} weeks`}</button>)}</div></div>
        <button disabled={!on.length} onClick={() => { if (!item) return; const n = repeatItem(item, on, weeks); haptic(); toast(n ? `Planned ${n} more time${n > 1 ? 's' : ''}` : 'Already planned on those days'); close(); }} className="btn-primary w-full" data-testid="repeat-save">Repeat</button>
      </div>
    </Sheet>
  );
}
