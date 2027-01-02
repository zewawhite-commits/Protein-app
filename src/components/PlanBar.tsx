import { useState, type ReactNode } from 'react';
import { Archive, ArchiveRestore, CheckCircle2, Copy, History, MoreHorizontal, Pause, Pencil, Play, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '@/store/useStore';
import { useFoodDb } from '@/lib/hooks';
import { addDays, firstDay, formatDay, fromKey, todayKey } from '@/lib/dates';
import { STATUS_LABEL, activeOf, daysOf, endOf, statusOf, type PlanStatus } from '@/lib/planShelf';
import { AHEAD, placeMeals, placeWorkouts } from '@/lib/planPlaces';
import { confirmSaved } from '@/lib/account';
import { sayWhereSaved } from '@/lib/sayWhereSaved';
import type { SavedPlan } from '@/lib/types';
import { Sheet, cx } from './ui';
import { haptic, toast } from './fx';

export const SAVED_PLACE = 'My Plans & Saved';
export type PlanKind = 'meal' | 'workout';
const short = (k: string) => formatDay(k, { day: 'numeric', month: 'short' });
const nDays = (a: string, b: string) => Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 864e5);

export function StatusPill({ status }: { status: PlanStatus }) {
  return <span className={cx('shrink-0 rounded-full px-2.5 py-1 text-[13px] font-semibold', status === 'active' ? 'bg-primary text-on-primary' : status === 'paused' || status === 'draft' ? 'bg-accent/10 text-accent' : 'bg-raised text-silver')} data-testid="plan-status">{STATUS_LABEL[status]}</span>;
}

/** "Day 3 of 7 · ends 9 Jan" for a plan that's been started. */
export function planWhen(p: { startDate?: string; endDate?: string }, status: PlanStatus, today = todayKey()): string {
  if (!p.startDate || status === 'draft' || status === 'saved') return '';
  const end = p.endDate;
  if (status === 'completed') return end ? `Ended ${short(end < today ? end : today)}` : '';
  if (status === 'paused') return 'Paused';
  if (p.startDate > today) return `Starts ${short(p.startDate)}`;
  return end ? `Day ${nDays(p.startDate, today) + 1} of ${nDays(p.startDate, end) + 1}, ends ${short(end)}` : `Since ${short(p.startDate)}`;
}

/** Everything that can be done to a kept plan, the same from the list and from the plan itself. */
export function usePlanActions(kind: PlanKind, id: string | null) {
  const { db } = useFoodDb();
  const plan = useStore((s) => (kind === 'meal' ? s.savedPlans.find((p) => p.id === id) : undefined));
  const workout = useStore((s) => (kind === 'workout' ? s.workoutPlans.find((p) => p.id === id) : undefined));
  const item = plan ?? workout;
  const s = useStore.getState, set = (status: PlanStatus, d?: { startDate?: string; endDate?: string; inPlanner?: boolean }) => (kind === 'meal' ? s().setPlanStatus(id!, status, d) : s().setWorkoutStatus(id!, status, d));
  /** Put the plan's days in the planner, or take the ones not done yet off it. */
  const place = (on: boolean, which = id!): number => {
    if (kind === 'meal') { const p = s().savedPlans.find((x) => x.id === which); return !p ? 0 : on ? placeMeals(p, s().customFoods, db?.byId).meals : s().placePlanMeals(which, []); }
    const w = s().workoutPlans.find((x) => x.id === which); return !w ? 0 : on ? placeWorkouts(w) : s().placePlanWorkouts(w, []);
  };
  const list = () => (kind === 'meal' ? s().savedPlans : s().workoutPlans) as { id: string; status?: PlanStatus; statusAt?: number; title: string; createdAt: number; inPlanner?: boolean }[];
  return {
    item, ready: kind === 'workout' || !!db,
    status: item ? statusOf(item, list(), todayKey()) : ('saved' as PlanStatus),
    other: () => { const a = activeOf(list()); return a && a.id !== id ? a : undefined; },
    save: () => { set('saved'); void sayWhereSaved('Plan', SAVED_PLACE); },
    start: (startDate: string, endDate: string, inPlanner: boolean) => {
      const was = activeOf(list());
      if (was && was.id !== id && was.inPlanner) place(false, was.id);
      set('active', { startDate, endDate, inPlanner });
      const n = place(inPlanner);
const done = n ? `Started. ${n} ${kind === 'meal' ? (n === 1 ? 'meal is' : 'meals are') : n === 1 ? 'workout is' : 'workouts are'} in your planner.` : 'Plan started';
      void confirmSaved().then((w) => toast(w === 'phone' ? `${done} Kept on this phone until the connection is back.` : done));
    },
    pause: () => { set('paused'); if (item?.inPlanner) place(false); toast(item?.inPlanner ? 'Paused. What you haven’t done yet is off your planner.' : 'Paused'); },
    resume: () => {
      // The days missed while it was paused are added to the end.
      const gap = item?.statusAt ? Math.max(0, nDays(new Date(item.statusAt).toLocaleDateString('en-CA'), todayKey())) : 0;
      const was = activeOf(list()); if (was && was.id !== id && was.inPlanner) place(false, was.id);
      set('active', { ...(item?.startDate && { startDate: addDays(item.startDate, gap) }), ...(item?.endDate && { endDate: addDays(item.endDate, gap) }) });
      if (item?.inPlanner) place(true);
      toast('Plan resumed');
    },
    finish: () => { if (item?.inPlanner) place(false); set('completed', item?.endDate && item.endDate > todayKey() ? { endDate: todayKey() } : undefined); toast('Marked as finished. It stays under Finished.'); },
    rename: (title: string) => { if (s().settings.coachCreations?.[id!]?.name) archiveMark(id!, { name: undefined }); if (kind === 'meal') s().patchSavedPlan(id!, { title }); else s().patchWorkoutPlan(id!, { title }); },
    duplicate: (): string | undefined => {
      if (plan) return s().savePlan({ title: `${plan.title} (copy)`, plan: plan.plan, ...(plan.days && { days: plan.days }), status: 'saved' }).id;
      if (workout) return s().saveWorkoutPlan(workout.plan, { title: `${workout.title} (copy)` }).id;
    },
    remove: () => { if (item?.inPlanner) place(false); if (kind === 'meal') s().removeSavedPlan(id!); else s().removeWorkoutPlan(id!); },
    restore: (i: number) => {
      if (plan?.versions?.[i]) { const v = plan.versions[i], now = Date.now(); s().patchSavedPlan(id!, { plan: v.plan, days: v.days, versions: [{ at: now, title: plan.title, plan: plan.plan, ...(plan.days && { days: plan.days }) }, ...plan.versions.filter((_, k) => k !== i)] }); }
      if (workout?.versions?.[i]) s().updateWorkoutPlan(id!, workout.versions[i].plan, { ai: true });
      refresh();
    },
    /** After an edit: the planner follows the plan. */
    refresh,
  };
  function refresh() { const now = list().find((x) => x.id === id); if (now?.inPlanner && activeOf(list())?.id === id) place(true); }
}

export const archiveMark = (id: string, patch: { name?: string; archived?: boolean }) => {
  const s = useStore.getState(), all = { ...(s.settings.coachCreations ?? {}) };
  all[id] = { ...all[id], ...patch, at: Date.now() };
  s.updateSettings({ coachCreations: all });
};

/** Status, dates and the next sensible step for one kept plan. */
export function PlanBar({ kind, id, onGone, onOpen }: { kind: PlanKind; id: string; onGone: () => void; onOpen: (id: string) => void }) {
  const old = useStore((s) => s.settings.coachCreations?.[id]?.name);
  const a = usePlanActions(kind, id), [starting, setStarting] = useState(false), [menu, setMenu] = useState(false);
  if (!a.item) return null;
  const when = planWhen(a.item, a.status);
  return (
    <section className="card p-4" data-testid="plan-bar">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1"><p className="text-[17px] font-bold leading-snug" data-testid="plan-name">{old || a.item.title}</p>{when && a.status !== 'paused' && <p className="num mt-0.5 text-[14px] text-silver" data-testid="plan-when">{when}</p>}</div>
        <StatusPill status={a.status} />
        <button onClick={() => { haptic(); setMenu(true); }} className="grid h-11 w-9 shrink-0 place-items-center text-silver" aria-label="More for this plan" data-testid="plan-menu"><MoreHorizontal size={20} /></button>
      </div>
      {a.status === 'draft' && <p className="mt-2 text-[14px] text-silver">Look it over and change anything you like. It isn’t in use until you start it.</p>}
      <div className="mt-3 flex gap-2">
        {a.status === 'draft' && <button onClick={() => { haptic(); a.save(); }} className="btn-ghost !h-11 flex-1 text-[15px]" data-testid="plan-save">Save for later</button>}
        {(a.status === 'draft' || a.status === 'saved' || a.status === 'completed') && <button onClick={() => { haptic(); setStarting(true); }} className="btn-primary !h-11 flex-1 whitespace-nowrap !px-3 text-[15px]" data-testid="plan-start"><Play size={16} /> {a.status === 'completed' ? 'Use again' : 'Use this plan'}</button>}
        {a.status === 'active' && <><button onClick={() => { haptic(); a.pause(); }} className="btn-ghost !h-11 flex-1 text-[15px]" data-testid="plan-pause"><Pause size={16} /> Pause</button><button onClick={() => { haptic(); a.finish(); }} className="btn-ghost !h-11 flex-1 text-[15px]" data-testid="plan-finish"><CheckCircle2 size={16} /> Finish</button></>}
        {a.status === 'paused' && <button onClick={() => { haptic(); a.resume(); }} className="btn-primary !h-11 flex-1 text-[15px]" data-testid="plan-resume"><Play size={16} /> Resume</button>}
      </div>
      <StartSheet kind={kind} id={id} open={starting} onClose={() => setStarting(false)} />
      <PlanMenu kind={kind} id={id} open={menu} onClose={() => setMenu(false)} onGone={onGone} onOpen={onOpen} />
    </section>
  );
}

/** When it starts, how long for, and whether it goes in the planner. */
export function StartSheet({ kind, id, open, onClose }: { kind: PlanKind; id: string; open: boolean; onClose: () => void }) {
  const a = usePlanActions(kind, id), today = todayKey();
  const first = addDays(today, ((firstDay() + 7 - fromKey(today).getDay()) % 7) || 7), firstName = ({ 0: 'Sunday', 6: 'Saturday' } as Record<number, string>)[firstDay()] ?? 'Monday';
  const [start, setStart] = useState(today), [times, setTimes] = useState<number | null>(null), [inPlanner, setInPlanner] = useState(true);
  const len = kind === 'workout' ? 7 : daysOf(a.item as SavedPlan ?? { plan: { title: '', meals: [], tips: [] } }).length;
  const spans: [number, string][] = kind === 'workout' ? [[1, '1 week'], [4, '4 weeks'], [8, '8 weeks'], [12, '12 weeks']] : len === 1 ? [[1, '1 day'], [3, '3 days'], [7, '7 days'], [14, '14 days']] : [[1, `${len} days`], [2, `${len * 2} days`], [4, `${len * 4} days`]];
  const n = times ?? (kind === 'workout' ? 4 : 1), other = open ? a.other() : undefined, end = endOf(start, len, n);
  const chip = (on: boolean, label: string, pick: () => void) => <button key={label} role="radio" aria-checked={on} onClick={() => { haptic(); pick(); }} className={cx('chip !h-10 text-[14px]', on && 'chip-on')}>{label}</button>;
  return (
    <Sheet open={open} onClose={onClose} title="Use this plan">
      <div data-testid="start-sheet">
        <p className="label">Start</p>
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Start">
          {chip(start === today, 'Today', () => setStart(today))}{chip(start === addDays(today, 1), 'Tomorrow', () => setStart(addDays(today, 1)))}{chip(start === first && first !== addDays(today, 1), `Next ${firstName}`, () => setStart(first))}
          <input type="date" value={start} min={today} onChange={(e) => e.target.value >= today && setStart(e.target.value)} className="h-10 rounded-full bg-raised px-3 text-[14px]" aria-label="Start date" />
        </div>
        <p className="label mt-4">For</p>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="How long">{spans.map(([v, l]) => chip(n === v, l, () => setTimes(v)))}</div>
        <p className="num mt-2 text-[14px] text-silver">{short(start)} to {short(end)}{kind === 'meal' && n > 1 ? '. The days repeat.' : ''}</p>
        <label className="mt-4 flex items-start gap-3 text-[15px]"><input type="checkbox" checked={inPlanner} onChange={(e) => setInPlanner(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[rgb(var(--accent))]" data-testid="start-planner" />
          <span><span className="font-semibold">Put it in my weekly planner</span><span className="block text-[14px] text-silver">{kind === 'meal' ? `Meals aren’t counted until you mark them as eaten.${len * n > AHEAD ? ` The first ${AHEAD} days go in now.` : ''}` : 'Each workout on its day, ready to start.'}</span></span></label>
        {other && <p className="mt-4 text-[14px]" data-testid="start-other">“{other.title}” goes back to Saved{other.inPlanner ? ', and what you haven’t done of it comes off your planner' : ''}.</p>}
        <button disabled={!a.ready} onClick={() => { haptic([10, 30, 10]); a.start(start, end, inPlanner); onClose(); }} className="btn-primary mt-4 w-full" data-testid="start-go">Start</button>
      </div>
    </Sheet>
  );
}

const Row = ({ icon, children, onClick, danger, testId }: { icon: ReactNode; children: ReactNode; onClick: () => void; danger?: boolean; testId?: string }) => (
  <button onClick={onClick} className={cx('flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left text-[15px]', danger && 'text-danger')} data-testid={testId}>{icon} {children}</button>
);

export function PlanMenu({ kind, id, open, onClose, onGone, onOpen }: { kind: PlanKind; id: string; open: boolean; onClose: () => void; onGone: () => void; onOpen: (id: string) => void }) {
  const a = usePlanActions(kind, id), nav = useNavigate();
  const [view, setView] = useState<'menu' | 'name' | 'versions'>('menu'), [name, setName] = useState('');
  const archived = useStore((s) => !!s.settings.coachCreations?.[id]?.archived);
  const close = () => { setView('menu'); onClose(); };
  if (!a.item) return null;
  const versions = (a.item as SavedPlan).versions ?? [];
  return (
    <Sheet open={open} onClose={close} title={view === 'versions' ? 'Earlier versions' : view === 'name' ? 'Rename' : a.item.title}>
      {view === 'menu' && (
        <div data-testid="plan-menu-sheet">
          <Row icon={<Pencil size={17} />} testId="menu-rename" onClick={() => { setName(a.item!.title); setView('name'); }}>Rename</Row>
          <Row icon={<Copy size={17} />} testId="menu-copy" onClick={() => { const n = a.duplicate(); close(); if (n) { toast('Copy made', { action: { label: 'Open', run: () => onOpen(n) } }); } }}>Make a copy</Row>
          <Row icon={<History size={17} />} testId="menu-versions" onClick={() => setView('versions')}>Earlier versions{versions.length ? ` (${versions.length})` : ''}</Row>
          <Row icon={archived ? <ArchiveRestore size={17} /> : <Archive size={17} />} testId="menu-archive" onClick={() => {
            if (!archived && a.status === 'active') a.pause();
            archiveMark(id, { archived: !archived }); close();
            toast(archived ? 'Back in your plans' : 'Archived', archived ? {} : { action: { label: 'See archived', run: () => nav('/my-plans?tab=archived') } });
          }}>{archived ? 'Take out of the archive' : 'Archive'}</Row>
          <Row danger icon={<Trash2 size={17} />} testId="menu-delete" onClick={() => { if (!window.confirm(`Delete “${a.item!.title}”? This can’t be undone.${kind === 'workout' ? ' Workouts you’ve done stay in your history.' : ''}`)) return; close(); a.remove(); toast('Plan deleted'); onGone(); }}>Delete</Row>
        </div>
      )}
      {view === 'name' && <form onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; a.rename(name.trim()); close(); toast('Renamed'); }}><input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="field" aria-label="Plan name" data-testid="rename-input" /><button className="btn-primary mt-3 w-full" disabled={!name.trim()} data-testid="rename-save">Save</button></form>}
      {view === 'versions' && (versions.length ? <ul className="divide-y divide-line" data-testid="versions">{versions.map((v, i) => (
        <li key={v.at} className="flex items-center gap-3 py-3"><span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{kind === 'meal' ? v.plan.meals.map((m) => m.title).slice(0, 2).join(', ') : `${(v.plan as unknown as { days: unknown[] }).days.length} training days`}</span><span className="text-[13px] text-silver">Before the change on {new Date(v.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span></span>
          <button onClick={() => { a.restore(i); close(); toast('Put back. The newer one is under Earlier versions.'); }} className="chip !h-10 text-[14px]" data-testid="version-restore">Use this one</button></li>))}</ul>
        : <p className="text-[15px] text-silver">Nothing yet. When you change this plan, how it was before is kept here.</p>)}
    </Sheet>
  );
}
