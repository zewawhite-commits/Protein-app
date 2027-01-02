import { inUnits } from '@/lib/show';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, BarChart3, BookOpen, CalendarDays, ChefHat, ChevronRight, ClipboardList, Droplet, Dumbbell, GraduationCap, ImagePlus, Leaf, LineChart, PersonStanding, RefreshCw, Refrigerator, Repeat, Scale, Search, Shuffle, SlidersHorizontal, UtensilsCrossed, Wallet, Wand2, X } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { todayKey, fromFirst } from '@/lib/dates';
import { useDayTargets } from '@/lib/hooks';
import { dailyGoal } from '@/lib/nutrition';
import { useUnits } from '@/lib/useUnits';
import { buildReview, reviewText, type ReviewKind } from '@/lib/review';
import { HABITS, KIND_TITLE, MOVES, drinks } from '@/lib/wellnessPlan';
import { sayWhereSaved } from '@/lib/sayWhereSaved';
import { activeOf, type WellnessKind, type WellnessPlan } from '@/lib/planShelf';
import { waterGoal } from './Water';
import { SAVED_PLACE } from './PlanBar';
import { Sheet, cx, fmt } from './ui';
import { haptic } from './fx';

/** What an action does: open a guided screen, show a review, build a routine, or put a question to Coach. */
type Act = { to: string } | { review: ReviewKind } | { make: WellnessKind } | { ask: string } | { start: string } | { plan: true } | { photo: true };
interface Action { id: string; title: string; icon: typeof Search; act: Act }
const AI = (a: Act) => ('to' in a && a.to.endsWith('new=1')) || 'ask' in a || 'start' in a || 'photo' in a;

function groups(mealPlan?: string, workout?: string): { title: string; items: Action[] }[] {
  const plan = (d: string): Act => (mealPlan ? { to: `/coach?view=plan&sub=ai&open=${mealPlan}&do=${d}` } : { plan: true });
  return [
    { title: 'Meal planning', items: [
      { id: 'meal-plan', title: 'Make a meal plan', icon: CalendarDays, act: { plan: true } },
      { id: 'swap', title: 'Replace a meal', icon: Shuffle, act: plan('swap') },
      { id: 'portions', title: 'Change portions', icon: SlidersHorizontal, act: plan('portions') },
      { id: 'day', title: 'Plan the rest of my day', icon: Wand2, act: { ask: 'Plan the rest of my day: what should I eat for my next meals so I hit my targets?' } },
      { id: 'rescue', title: 'Rescue an off day', icon: RefreshCw, act: { ask: 'Today went off track — help me rescue the rest of the day.' } },
      { id: 'out', title: 'Eating out', icon: UtensilsCrossed, act: { start: 'I’m eating out at ' } },
      { id: 'budget', title: 'Budget meal ideas', icon: Wallet, act: { start: 'Give me budget meal ideas that fit my goal. My budget is ' } },
      { id: 'leftovers', title: 'Use up leftovers', icon: Refrigerator, act: { start: 'I have these leftovers: ' } },
      { id: 'remix', title: 'Remix a recipe', icon: ChefHat, act: { start: 'Remix this recipe to fit my goal: ' } },
    ] },
    { title: 'Nutrition', items: [
      { id: 'diary', title: 'Review my diary', icon: ClipboardList, act: { review: 'diary' } },
      { id: 'nutrients', title: 'Review my nutrients', icon: Search, act: { review: 'nutrients' } },
      { id: 'protein', title: 'Improve my protein', icon: BarChart3, act: { review: 'protein' } },
      { id: 'fiber', title: 'Review my fibre', icon: Leaf, act: { review: 'fiber' } },
      { id: 'photo', title: 'Send a photo of a meal', icon: ImagePlus, act: { photo: true } },
      { id: 'learn', title: 'Learn about a food', icon: GraduationCap, act: { start: 'Teach me about ' } },
    ] },
    { title: 'Fitness', items: [
      { id: 'week', title: 'Make a weekly workout plan', icon: Dumbbell, act: { to: '/coach?view=workouts&new=1' } },
      { id: 'workout', title: 'Make one workout', icon: PersonStanding, act: { to: '/routines' } },
      { id: 'adjust', title: 'Change my workout plan', icon: SlidersHorizontal, act: { to: workout ? `/coach?view=workouts&open=${workout}` : '/coach?view=workouts&new=1' } },
      { id: 'adjust-today', title: 'Adjust today’s workout', icon: RefreshCw, act: { start: 'Adjust my workout today because ' } },
    ] },
    { title: 'Wellness', items: [
      { id: 'habit', title: 'Habit routine', icon: Repeat, act: { make: 'habit' } },
      { id: 'hydration', title: 'Hydration plan', icon: Droplet, act: { make: 'hydration' } },
      { id: 'mobility', title: 'Mobility routine', icon: Activity, act: { make: 'mobility' } },
      { id: 'library', title: 'Routines from the library', icon: BookOpen, act: { to: '/library?view=routines' } },
    ] },
    { title: 'Progress', items: [
      { id: 'week-review', title: 'Weekly review', icon: CalendarDays, act: { review: 'week' } },
      { id: 'trends', title: 'Nutrition trends', icon: LineChart, act: { to: '/insights' } },
      { id: 'workout-progress', title: 'Workout progress', icon: Dumbbell, act: { to: '/train?tab=history' } },
      { id: 'why', title: 'Why has my weight moved?', icon: Scale, act: { ask: 'Review my progress over the last few weeks: what’s going well, why have my weight and intake moved, and what should I change?' } },
    ] },
  ];
}

/** Everything Coach can do, by what it's for. */
export function ActionsSheet({ open, onClose, locked, onAsk, onStart, onPhoto, onPlan, onReview, onMake }: { open: boolean; onClose: () => void; locked: boolean; onAsk: (q: string) => void; onStart: (q: string) => void; onPhoto: () => void; onPlan: () => void; onReview: (k: ReviewKind) => void; onMake: (k: WellnessKind) => void }) {
  const nav = useNavigate(), plans = useStore((s) => s.savedPlans), workouts = useStore((s) => s.workoutPlans);
  const list = groups((activeOf(plans) ?? plans[0])?.id, (activeOf(workouts) ?? workouts[0])?.id);
  const run = (a: Act) => {
    haptic(); onClose();
    if ('to' in a) nav(a.to); else if ('review' in a) onReview(a.review); else if ('make' in a) onMake(a.make); else if ('plan' in a) onPlan(); else if ('photo' in a) onPhoto(); else if ('ask' in a) onAsk(a.ask); else onStart(a.start);
  };
  return (
    <Sheet open={open} onClose={onClose} title="Actions">
      <div data-testid="actions-sheet">
        {list.map((g) => (
          <section key={g.title} className="mb-5">
            <h3 className="mb-1 text-[16px] font-bold">{g.title}</h3>
            <ul className="divide-y divide-line">{g.items.map((i) => (
              <li key={i.id}><button onClick={() => run(i.act)} className="flex min-h-12 w-full items-center gap-3 py-2 text-left text-[15px]" data-testid={`action-${i.id}`}><i.icon size={18} className="shrink-0 text-accent" /><span className="min-w-0 flex-1">{i.title}</span>{locked && AI(i.act) ? <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[12px] font-bold text-accent">PLUS</span> : <ChevronRight size={17} className="shrink-0 text-dim" />}</button></li>
            ))}</ul>
          </section>
        ))}
        <Link to="/my-plans" className="btn-ghost w-full !h-11 text-[15px]" data-testid="actions-saved">{SAVED_PLACE}</Link>
      </div>
    </Sheet>
  );
}

/** A short review worked out from the diary: read it, keep it, or take it to Coach. */
export function ReviewSheet({ kind, onClose, onAsk }: { kind: ReviewKind | null; onClose: () => void; onAsk?: (q: string) => void }) {
  const s = useStore(), nav = useNavigate(), today = todayKey(), { w: wu, load } = useUnits();
  const goal = s.profile ? dailyGoal(s.profile) : 0, t = useDayTargets(today, goal);
  const r = useMemo(() => kind && buildReview(kind, { entries: s.entries, today, profile: s.profile, goal: s.profile?.goal, targets: { kcal: t?.kcal ?? null, protein: goal || null, fiber: t?.fiber ?? null }, workoutDates: s.exercises.map((e) => e.date), workoutsPerWeek: s.settings.workoutsPerWeek, weights: s.weights, weight: (kg) => `${fmt(load(kg)!, 1)} ${wu}` }),
    [kind, s.entries, s.profile, s.exercises, s.weights, s.settings.workoutsPerWeek, t, goal, today, load, wu]);
  function keep() {
    if (!r) return;
    haptic();
    const title = `${r.title}, ${r.range}`, all = s.settings.coachSaved ?? [], old = all.find((x) => x.kind === 'review' && x.title === title), now = Date.now();
    // The same review saved twice is updated, never doubled.
    const item = { id: old?.id ?? crypto.randomUUID(), title, text: reviewText(r), kind: 'review' as const, createdAt: old?.createdAt ?? now, updatedAt: now };
    s.updateSettings({ coachSaved: [item, ...all.filter((x) => x.id !== item.id)].slice(0, 300) });
    onClose();
    void sayWhereSaved('Review', SAVED_PLACE, () => nav(`/my-plans?open=${item.id}`));
  }
  return (
    <Sheet open={!!r} onClose={onClose} title={r?.title}>
      {r && <div data-testid="review-sheet">
        <p className="num text-[14px] text-silver">{r.range}</p>
        <dl className="mt-2 divide-y divide-line">{r.facts.map(([a, b]) => <div key={a} className="flex justify-between gap-4 py-2.5 text-[15px]"><dt className="text-silver">{a}</dt><dd className="num text-right font-semibold">{inUnits(b)}</dd></div>)}</dl>
        {r.foods.length > 0 && <><h3 className="mt-4 text-[16px] font-bold">Where it came from</h3><ul className="num mt-1 space-y-1 text-[15px]">{r.foods.map((f) => <li key={f}>{f}</li>)}</ul></>}
        <h3 className="mt-4 text-[16px] font-bold">What to do next</h3>
        <ul className="mt-1 space-y-1.5 text-[15px] leading-relaxed" data-testid="review-next">{r.next.map((n) => <li key={n}>{n}</li>)}</ul>
        {r.days > 0 && <button onClick={keep} className="btn-primary mt-5 w-full" data-testid="review-save">Save this review</button>}
        {onAsk && r.days > 0 && <button onClick={() => { onClose(); onAsk(`Here is my ${r.title.toLowerCase()} for ${r.range}. ${r.facts.map(([a, b]) => `${a}: ${b}`).join('. ')}. What should I change first?`); }} className="btn-ghost mt-2 w-full" data-testid="review-ask">Talk it over with Coach</button>}
      </div>}
    </Sheet>
  );
}

const WEEK = [1, 2, 3, 4, 5, 6, 0], LETTER = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SECS = [30, 45, 60, 90];

/** The reminder follows the routine: on while it's in use, gone when it's paused, finished or deleted. */
export function syncReminder(p: WellnessPlan | undefined, id: string) {
  const s = useStore.getState(), next = { ...s.settings.routineTimes };
  if (p && p.status === 'active' && p.time) next[id] = { time: p.time, title: p.title, link: `/my-plans?open=${id}`, ...(p.weekdays?.length && p.weekdays.length < 7 && { days: p.weekdays }) };
  else delete next[id];
  s.updateSettings({ routineTimes: next });
}

/** Build or change a habit, drinking or mobility routine. What you see is exactly what's saved. */
export function WellnessForm({ kind, edit, onClose }: { kind: WellnessKind | null; edit?: WellnessPlan; onClose: () => void }) {
  return <Sheet open={!!kind} onClose={onClose} title={edit ? 'Change routine' : kind ? KIND_TITLE[kind] : undefined}>{kind && <Form key={edit?.id ?? kind} kind={kind} edit={edit} onClose={onClose} />}</Sheet>;
}
function Form({ kind, edit, onClose }: { kind: WellnessKind; edit?: WellnessPlan; onClose: () => void }) {
  const nav = useNavigate(), kg = useStore((s) => s.profile?.bodyWeightKg), chosen = useStore((s) => s.settings.waterGoalMl), usual = waterGoal(kg, chosen);
  const [title, setTitle] = useState(edit?.title ?? { habit: 'My habits', hydration: 'Drink through the day', mobility: 'Daily mobility' }[kind]);
  const [steps, setSteps] = useState<string[]>(edit?.steps ?? (kind === 'mobility' ? MOVES.slice(0, 5).map((m) => `${m.name}, 60 seconds`) : []));
  const [days, setDays] = useState<number[]>(edit?.weekdays ?? []), [time, setTime] = useState(edit?.time ?? ''), [own, setOwn] = useState('');
  const [goal, setGoal] = useState(edit?.goalMl ?? usual), [times, setTimes] = useState(edit && kind === 'hydration' ? edit.steps.length : 6), [secs, setSecs] = useState(60), [asGoal, setAsGoal] = useState(true);
  const list = kind === 'hydration' ? drinks(goal, times) : steps, ok = title.trim() && list.length > 0;
  const add = (x: string) => { const t = x.trim(); if (t && !steps.includes(t) && steps.length < 10) setSteps([...steps, t]); setOwn(''); };
  const moves = MOVES.filter((m) => !steps.some((x) => x.startsWith(`${m.name},`)) && (!own.trim() || m.name.toLowerCase().includes(own.trim().toLowerCase()))).slice(0, own.trim() ? 8 : 6);
  const chip = (on: boolean, label: ReactNode, pick: () => void, key: string | number) => <button key={key} type="button" aria-pressed={on} onClick={() => { haptic(); pick(); }} className={cx('chip !h-10 text-[14px]', on && 'chip-on')}>{label}</button>;
  function save(status: 'active' | 'saved') {
    const s = useStore.getState(), now = Date.now();
    if (kind === 'hydration' && asGoal) s.updateSettings({ waterGoalMl: goal });
    const p = s.saveWellness({ ...(edit && { id: edit.id }), kind, title: title.trim(), steps: list, weekdays: days.length && days.length < 7 ? days : undefined, time: time || undefined, ...(kind === 'hydration' && { goalMl: goal }), status: edit ? edit.status : status, statusAt: edit ? edit.statusAt : now });
    syncReminder(p, p.id); onClose();
    void sayWhereSaved('Routine', SAVED_PLACE, edit ? undefined : () => nav(`/my-plans?open=${p.id}`));
  }
  return (
    <div data-testid="wellness-form">
      <label className="label" htmlFor="w-name">Name</label>
      <input id="w-name" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} className="field" data-testid="wellness-name" />
      {kind === 'hydration' ? <>
        <p className="label mt-4">How much a day</p>
        <div className="flex flex-wrap gap-2">{[...new Set([1500, 2000, 2500, 3000, usual])].sort((a, b) => a - b).map((g) => chip(goal === g, `${fmt(g / 1000, 2)} L`, () => setGoal(g), g))}</div>
        <p className="label mt-4">Drinks</p>
        <div className="flex flex-wrap gap-2">{[4, 5, 6, 7, 8].map((n) => chip(times === n, n, () => setTimes(n), n))}</div>
        <label className="mt-4 flex items-center gap-3 text-[15px]"><input type="checkbox" checked={asGoal} onChange={(e) => setAsGoal(e.target.checked)} className="h-5 w-5 accent-[rgb(var(--accent))]" /> Use this as my daily water goal</label>
      </> : kind === 'habit' ? <>
        <p className="label mt-4">Pick one or more small habits</p>
        <div className="flex flex-wrap gap-2">{HABITS.filter((h) => !steps.includes(h)).map((h) => chip(false, h, () => add(h), h))}</div>
        <form onSubmit={(e) => { e.preventDefault(); add(own); }} className="mt-3 flex gap-2"><input value={own} onChange={(e) => setOwn(e.target.value)} maxLength={80} placeholder="Or write your own" className="field min-w-0 flex-1" aria-label="Your own habit" data-testid="habit-own" /><button className="btn-ghost !h-auto shrink-0 px-4 text-[15px]" disabled={!own.trim()}>Add</button></form>
      </> : <>
        <p className="label mt-4">Hold each for</p>
        <div className="flex flex-wrap gap-2">{SECS.map((n) => chip(secs === n, `${n} s`, () => { setSecs(n); setSteps(steps.map((x) => x.replace(/, \d+ seconds$/, `, ${n} seconds`))); }, n))}</div>
        <input value={own} onChange={(e) => setOwn(e.target.value)} placeholder="Search stretches and mobility" className="field mt-3" aria-label="Search stretches" />
        <div className="mt-2 flex flex-wrap gap-2">{moves.map((m) => chip(false, m.name, () => add(`${m.name}, ${secs} seconds`), m.id))}</div>
      </>}
      {list.length > 0 && <ol className="mt-4 divide-y divide-line" data-testid="wellness-steps">{list.map((x, i) => <li key={x} className="flex min-h-11 items-center gap-3 text-[15px]"><span className="num w-5 text-silver">{i + 1}</span><span className="min-w-0 flex-1 py-2">{x}</span>{kind !== 'hydration' && <button type="button" onClick={() => setSteps(steps.filter((y) => y !== x))} className="grid h-11 w-9 place-items-center text-silver" aria-label={`Take out ${x}`}><X size={16} /></button>}</li>)}</ol>}
      <p className="label mt-4">Days</p>
      <div className="flex flex-wrap gap-2">{fromFirst([0, 1, 2, 3, 4, 5, 6]).map((d) => chip(!days.length || days.includes(d), LETTER[d], () => { const all = days.length ? days : WEEK; const next = all.includes(d) ? all.filter((x) => x !== d) : [...all, d]; setDays(next.length === 7 || !next.length ? [] : next); }, d))}</div>
      <label className="mt-4 flex items-center justify-between gap-3 text-[15px]">Remind me at<input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="h-11 rounded-full bg-raised px-4" aria-label="Reminder time" data-testid="wellness-time" /></label>
      <p className="mt-1 text-[13px] text-silver">{time ? 'You can turn this off any time.' : 'Leave empty for no reminder.'}</p>
      <div className="mt-5 flex gap-2">
        {edit ? <button disabled={!ok} onClick={() => save('saved')} className="btn-primary flex-1" data-testid="wellness-save">Save changes</button>
          : <><button disabled={!ok} onClick={() => save('saved')} className="btn-ghost flex-1" data-testid="wellness-later">Save for later</button><button disabled={!ok} onClick={() => save('active')} className="btn-primary flex-1" data-testid="wellness-start">Save and start</button></>}
      </div>
    </div>
  );
}
