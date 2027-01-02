import { aiAllowed } from '@/lib/aiOk';
import { here } from '@/lib/sayWhereSaved';
import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, Dumbbell, Lightbulb, Loader2, Pencil, Plus, RotateCcw, Timer, Trash2 } from 'lucide-react';
import { activeOf } from '@/lib/planShelf';
import { lastDone } from '@/lib/liveWorkout';
import { useUnits } from '@/lib/useUnits';
import { PlanBar, usePlanActions } from './PlanBar';
import { useStore } from '@/store/useStore';
import { aiHeaders } from '@/lib/premium';
import { todayKey, fromFirst } from '@/lib/dates';
import { avoidedExercises } from '@/lib/avoidExercises';
import { burnedKcal } from '@/lib/exercise';
import type { Goal, WorkoutDay, WorkoutExercise, WorkoutPlan, WorkoutRequest } from '@/lib/workout';
import { CATEGORY_NAMES, EQUIP_NAMES, LIBRARY, alternativesFor, findExercise } from '@/data/exerciseLibrary';
import { useCoachContext } from '@/pages/Coach';
import { SignInButtons } from './SignIn';
import { GuideSheet, usePrefs } from './ExerciseGuide';
import { PlanBadge } from './PlanBadge';
import { WORKOUTS, KIT_NAMES } from '@/data/workouts';
import { Fold, Sheet, cx, fmt } from './ui';
import { haptic, toast } from './fx';

const DAYS_FOR: Record<string, number> = { sedentary: 2, light: 3, active: 4, athlete: 5 };
const PLACES: [WorkoutRequest['place'], string][] = [['gym', 'Gym'], ['home', 'Home'], ['outdoors', 'Outdoors']];
const ADJUST: [string, Partial<WorkoutRequest>][] = [
  ['Missed a session', { focus: 'I missed a session this week — rebuild the remaining days so nothing important is lost, without cramming' }],
  ['Travelling, no equipment', { place: 'home', focus: 'travelling this week with no equipment, hotel-room friendly' }],
  ['Only 20 minutes', { minutes: 20, focus: 'very short on time, keep the most effective moves' }],
  ['Lighter week', { focus: 'tired or sore — make this a lighter recovery week with lower volume and intensity' }],
];
const GOALS: [Goal, string][] = [['muscle', 'Build muscle'], ['strength', 'Get stronger'], ['fat_loss', 'Lose fat'], ['endurance', 'Endurance'], ['general', 'General fitness'], ['flexibility', 'Flexibility']];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const KIT: [string, string][] = [['dumbbells', 'Dumbbells'], ['barbell', 'Barbell'], ['rack', 'Squat rack'], ['bench', 'Bench'], ['kettlebell', 'Kettlebell'], ['band', 'Bands'], ['bar', 'Pull-up bar'], ['cable', 'Cable machine'], ['machine', 'Gym machines'], ['bike', 'Bike'], ['rower', 'Rower'], ['rope', 'Skipping rope']];
const LEVELS: [WorkoutRequest['level'], string][] = [['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']];

/** The last two weeks of training, briefly, so the plan avoids tired muscles and repeats. */
function recentTraining(): string[] {
  const st = useStore.getState();
  const since = Date.now() - 14 * 864e5;
  return st.workoutLogs.filter((w) => w.startedAt >= since).sort((a, b) => b.startedAt - a.startedAt).slice(0, 14).map((w) => {
    const muscles = [...new Set(w.exercises.map((e) => findExercise(e.name)).filter(Boolean).map((e) => CATEGORY_NAMES[e!.category].toLowerCase()))];
    const day = new Date(w.startedAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    return `${day}: ${w.name} — ${w.exercises.map((e) => e.name).slice(0, 8).join(', ')}${muscles.length ? ` (${muscles.join(', ')})` : ''}${w.feel ? `; felt ${w.feel === 'right' ? 'about right' : `too ${w.feel}`}` : ''}`;
  });
}

/** AI workout guide for the week (Plus). */
export function WorkoutView({ aiOnly = false }: { aiOnly?: boolean } = {}) {
  const context = useCoachContext();
  const profile = useStore((s) => s.profile);
  const plans = useStore((s) => s.workoutPlans), marks = useStore((s) => s.settings.coachCreations);
  const url = new URLSearchParams(location.search);
  // Opened from somewhere (?open=id): that one; otherwise the one in use, else the latest.
  const [openId, setOpenId] = useState<string | null>(() => (plans.find((p) => p.id === url.get('open')) ?? activeOf(plans) ?? plans.find((p) => !marks?.[p.id]?.archived))?.id ?? null);
  const saved = plans.find((p) => p.id === openId) ?? null, acts = usePlanActions('workout', openId);
  const save = (plan: WorkoutPlan, ai = false) => { if (!openId) return; useStore.getState().updateWorkoutPlan(openId, plan, { ai }); acts.refresh(); };
  // Your choices are remembered for next time (and used by the coach).
  const [req, setReqState] = useState<WorkoutRequest>(() => { try { const r = JSON.parse(localStorage.getItem('nutivili-workout-prefs') ?? 'null'); if (r?.daysPerWeek) return r as WorkoutRequest; } catch { /* none */ } return ({
    daysPerWeek: DAYS_FOR[profile?.activity ?? ''] ?? 3,
    minutes: 45,
    place: profile?.training?.some((t) => /home/i.test(t)) && !profile.training.some((t) => /gym/i.test(t)) ? 'home' : 'gym',
    level: profile?.activity === 'athlete' ? 'advanced' : profile?.activity === 'active' ? 'intermediate' : 'beginner',
    focus: '',
  }); });
  const setReq = (r: WorkoutRequest) => { setReqState(r); try { localStorage.setItem('nutivili-workout-prefs', JSON.stringify(r)); } catch { /* ignore */ } };
  const [editing, setEditing] = useState(!saved || url.get('new') === '1');
  const [state, setState] = useState<{ busy: boolean; error?: string; premium?: boolean; signIn?: boolean }>({ busy: false });

  /** `adjust`: change the programme that's open; how it was stays under Earlier versions. Otherwise a new draft. */
  async function make(r: WorkoutRequest = req, adjust = false) {
    haptic();
    setState({ busy: true });
    try {
      await aiAllowed();
      const res = await fetch('/api/workout', { method: 'POST', headers: await aiHeaders(), body: JSON.stringify({ context, request: { ...r, recent: recentTraining(), avoid: avoidedExercises(useStore.getState().settings, todayKey()) } }) });
      const isJson = res.headers.get('content-type')?.includes('application/json');
      if (!isJson || res.status === 404 || res.status === 501) throw new Error('Workout guides aren’t switched on yet. They work once the AI key is added on the server.');
      const data = (await res.json()) as WorkoutPlan & { error?: string };
      if (res.status === 401) return setState({ busy: false, error: data.error, signIn: true });
      if (res.status === 402) return setState({ busy: false, error: data.error, premium: true });
      if (!res.ok) throw new Error(data.error || 'Could not make a workout guide.');
      const plan: WorkoutPlan = { title: data.title, daysPerWeek: data.daysPerWeek, days: data.days, tips: data.tips };
      if (adjust && openId) { save(plan, true); toast('Changed. How it was before is under Earlier versions.'); } else { const made = useStore.getState().saveWorkoutPlan(plan, { status: 'draft' }); setOpenId(made.id); here('workouts', made.id); }
      setEditing(false);
      setState({ busy: false });
    } catch (e) {
      setState({ busy: false, error: (e as Error).message });
    }
  }

  return (
    <div className="space-y-4 pb-6">
      {!aiOnly && <FreeWorkouts />}
      {!aiOnly && <h2 className="px-1 pt-2 text-[17px] font-bold">Personalised AI plan</h2>}
      <PlanBadge needs="plus" what="Personalised AI workout plans" />
      {editing ? (
        <section className="card p-5">
          <p className="flex items-center gap-2 text-[17px] font-bold"><Dumbbell size={18} className="text-accent" /> Your workout guide</p>
          <p className="mt-1 text-sm text-silver">A week of training built around your goals{profile?.training?.length ? ` and ${profile.training.slice(0, 2).join(' & ').toLowerCase()}` : ''}.</p>

          <p className="label mt-5">Days a week</p>
          <div className="flex gap-2">
            {[2, 3, 4, 5, 6].map((d) => <button key={d} onClick={() => setReq({ ...req, daysPerWeek: d })} className={cx('chip !h-11 flex-1 justify-center', req.daysPerWeek === d && 'chip-on')}>{d}</button>)}
          </div>
          <p className="label mt-4">Minutes per session</p>
          <div className="flex gap-2">
            {[20, 30, 45, 60].map((m) => <button key={m} onClick={() => setReq({ ...req, minutes: m })} className={cx('chip !h-11 flex-1 justify-center', req.minutes === m && 'chip-on')}>{m}</button>)}
          </div>
          <p className="label mt-4">Where</p>
          <div className="flex gap-2">
            {PLACES.map(([v, l]) => <button key={v} onClick={() => setReq({ ...req, place: v })} className={cx('chip !h-11 flex-1 justify-center', req.place === v && 'chip-on')}>{l}</button>)}
          </div>
          <p className="label mt-4">Level</p>
          <div className="flex gap-2">
            {LEVELS.map(([v, l]) => <button key={v} onClick={() => setReq({ ...req, level: v })} className={cx('chip !h-11 flex-1 justify-center !px-2 text-[14px]', req.level === v && 'chip-on')}>{l}</button>)}
          </div>
          <div className="mt-4"><Fold title="More options" testId="workout-more"><div>
          <p className="label">Main goal</p>
          <div className="flex flex-wrap gap-2">
            {GOALS.map(([v, l]) => <button key={v} onClick={() => setReq({ ...req, goal: req.goal === v ? undefined : v })} className={cx('chip !h-10', req.goal === v && 'chip-on')}>{l}</button>)}
          </div>
          <p className="label mt-4">Days you can train</p>
          <div className="flex gap-1.5">
            {fromFirst(['Sun', ...WEEKDAYS.slice(0, 6)]).map((d) => { const on = req.weekdays?.includes(d); return <button key={d} onClick={() => { const w = on ? (req.weekdays ?? []).filter((x) => x !== d) : [...(req.weekdays ?? []), d].sort((a, b) => WEEKDAYS.indexOf(a) - WEEKDAYS.indexOf(b)); setReq({ ...req, weekdays: w, ...(w.length >= 2 ? { daysPerWeek: w.length } : {}) }); }} className={cx('chip !h-10 flex-1 justify-center !px-0 text-[13px]', on && 'chip-on')}>{d}</button>; })}
          </div>
          <p className="label mt-4">Equipment you have</p>
          <div className="flex flex-wrap gap-2">
            {KIT.map(([v, l]) => { const on = req.equipment?.includes(v); return <button key={v} onClick={() => setReq({ ...req, equipment: on ? (req.equipment ?? []).filter((x) => x !== v) : [...(req.equipment ?? []), v] })} className={cx('chip !h-10', on && 'chip-on')}>{l}</button>; })}
          </div>
          <input value={req.otherKit ?? ''} onChange={(e) => setReq({ ...req, otherKit: e.target.value })} maxLength={120} placeholder="Something else, e.g. sandbag" className="field mt-2" aria-label="Other equipment you have" />
          <input value={req.likes ?? ''} onChange={(e) => setReq({ ...req, likes: e.target.value })} maxLength={200} placeholder="Exercises you enjoy" className="field mt-4" aria-label="Exercises you enjoy" />
          <input value={req.dislikes ?? ''} onChange={(e) => setReq({ ...req, dislikes: e.target.value })} maxLength={200} placeholder="Exercises to leave out" className="field mt-2" aria-label="Exercises to leave out" />
          <input value={req.limits ?? ''} onChange={(e) => setReq({ ...req, limits: e.target.value })} maxLength={300} placeholder="Injuries or limits, e.g. ‘bad knee, no jumping’" className="field mt-2" aria-label="Injuries or limits" />
          <input value={req.focus} onChange={(e) => setReq({ ...req, focus: e.target.value })} maxLength={200} placeholder="Anything else?" className="field mt-2" aria-label="Anything else" />
          </div></Fold></div>

          <button onClick={() => void make()} disabled={state.busy} className="btn-primary mt-4 w-full">
            {state.busy ? <><Loader2 size={18} className="animate-spin" /> Building your week…</> : 'Build my workout guide'}
          </button>
          {saved && !state.busy && <button onClick={() => setEditing(false)} className="mt-2 w-full text-sm font-semibold text-silver">Back to my plan</button>}
          {state.error && (
            <p className="mt-3 rounded-2xl bg-raised px-3 py-2 text-sm text-silver">
              {state.error} {state.premium && <Link to="/premium" className="font-semibold text-accent">Get Plus</Link>}
            </p>
          )}
          {state.signIn && <div className="mt-3"><SignInButtons /></div>}
        </section>
      ) : saved && (
        <>
          <div className="flex items-center justify-between gap-3">
            <button onClick={() => setEditing(true)} className="btn-ghost !h-11 flex-1 text-[15px]" data-testid="workout-another"><RotateCcw size={15} /> Make another plan</button>
            {plans.length > 1 && <Link to="/my-plans?type=workout" className="px-2 text-[14px] font-semibold text-accent">See all</Link>}
          </div>
          <PlanBar kind="workout" id={saved.id} onGone={() => { setOpenId(null); setEditing(true); }} onOpen={setOpenId} />
          <section className="card p-4">
            <p className="text-[14px] font-semibold">Life changed? Adjust this week</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {ADJUST.map(([label, patch]) => (
                <button key={label} disabled={state.busy} onClick={() => { const next = { ...req, ...patch }; setReq(next); void make(next, true); }} className="chip !h-9 text-[14px]">{label}</button>
              ))}
            </div>
            {state.busy && <p className="mt-2 flex items-center gap-2 text-sm text-silver"><Loader2 size={15} className="animate-spin" /> Rebuilding your week…</p>}
            {state.error && <p className="mt-2 text-sm text-silver">{state.error} {state.premium && <Link to="/premium" className="font-semibold text-accent">Get Plus</Link>}</p>}
          </section>
          {saved.plan.days.map((d, i) => <DayCard key={`${saved.id}:${i}`} day={d} index={i} planId={saved.id} defaultOpen={i === 0} onChange={(day) => save({ ...saved.plan, days: saved.plan.days.map((x, k) => (k === i ? day : x)) })} />)}
          {saved.plan.tips.length > 0 && (
            <div className="card p-5">
              <p className="flex items-center gap-2 font-semibold"><Lightbulb size={16} className="text-accent" /> Tips</p>
              <ul className="mt-2 space-y-1.5 text-sm text-silver">{saved.plan.tips.map((t, i) => <li key={i}>• {t}</li>)}</ul>
            </div>
          )}
          <p className="px-1 text-xs text-dim">General fitness guidance, not medical advice. Stop if anything hurts and check with a doctor if you have a health condition or are pregnant.</p>
        </>
      )}
    </div>
  );
}

function DayCard({ day, defaultOpen, index, planId, onChange }: { day: WorkoutDay; defaultOpen: boolean; index: number; planId: string; onChange: (d: WorkoutDay) => void }) {
  const logs = useStore((s) => s.workoutLogs), times = logs.filter((l) => l.planId === planId && l.planDay === index);
  const [editing, setEditing] = useState<number | null>(null), { w: wu, load } = useUnits();
  /** What they did last time, from any finished workout. */
  const last = (name: string) => lastDone(logs, name, (kg) => `${fmt(load(kg)!, 1)} ${wu}`);
  const [open, setOpen] = useState(defaultOpen);
  const addExercise = useStore((s) => s.addExercise);
  const kg = useStore((s) => s.profile?.bodyWeightKg ?? 0);
  const [done, setDone] = useState(false);
  const [guide, setGuide] = useState<string | null>(null);

  function logDone() {
    haptic();
    const type = /run|cardio|hiit|interval/i.test(day.focus + day.name) ? 'hiit' : /yoga|mobility|stretch/i.test(day.focus) ? 'yoga' : 'weights';
    addExercise({ date: todayKey(), type, intensity: 'medium', minutes: day.minutes, kcal: burnedKcal(type, 'medium', day.minutes, kg) });
    setDone(true);
    toast('Workout logged');
  }

  return (
    <section className="card overflow-hidden">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 p-5 text-left">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent/10 text-accent"><Dumbbell size={19} /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[17px] font-bold">{day.weekday ? `${day.weekday} · ` : ''}{day.name}</p>
          <p className="flex items-center gap-1.5 text-sm text-silver"><Timer size={14} /> {day.minutes} min · {day.exercises.length} exercises{times.length ? ` · done ${times.length}×` : ''}</p>
        </div>
        <ChevronDown size={18} className={cx('shrink-0 text-dim transition', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="px-5 pb-5">
          <label className="mb-3 flex items-center justify-between gap-3 text-[14px] text-silver">Training day<select value={day.weekday ? WEEKDAYS.find((w) => day.weekday!.startsWith(w)) ?? '' : ''} onChange={(e) => onChange({ ...day, weekday: e.target.value || undefined })} className="h-10 rounded-full bg-raised px-3 text-[14px] font-semibold text-ink" aria-label={`Day for ${day.name}`} data-testid="day-weekday"><option value="">Any day</option>{WEEKDAYS.map((w) => <option key={w}>{w}</option>)}</select></label>
          {day.warmup && <p className="rounded-2xl bg-raised px-4 py-3 text-sm"><b>Warm-up:</b> {day.warmup}</p>}
          <ol className="mt-3 space-y-3">
            {day.exercises.map((e, i) => (
              <li key={i} className="flex gap-3">
                <span className="num grid h-7 w-7 shrink-0 place-items-center rounded-full bg-raised text-xs font-bold">{i + 1}</span>
                <div className="min-w-0 flex-1" data-testid="plan-exercise">
                  <button onClick={() => setGuide(e.name)} className="text-left text-[15px] font-semibold">{e.name}{findExercise(e.name) && <span className="ml-1.5 text-xs font-semibold text-accent">How to</span>}</button>
                  <p className="num text-sm text-silver">{e.sets} × {e.reps}{e.restSeconds ? ` · rest ${e.restSeconds >= 60 ? `${Math.round(e.restSeconds / 6) / 10} min` : `${e.restSeconds} s`}` : ''}</p>
                  {e.how && <p className="text-sm text-dim">{e.how}</p>}
                  {last(e.name) && <p className="num text-sm text-accent" data-testid="last-time">Last time: {last(e.name)}</p>}
                </div>
                <button onClick={() => { haptic(); setEditing(i); }} className="grid h-11 w-9 shrink-0 place-items-center text-silver" aria-label={`Change ${e.name}`} data-testid="exercise-edit"><Pencil size={16} /></button>
              </li>
            ))}
          </ol>
          <button onClick={() => setEditing(-1)} className="chip mt-3 !h-10 text-[14px]" data-testid="exercise-add"><Plus size={15} /> Add an exercise</button>
          <EditExercise day={day} at={editing} onClose={() => setEditing(null)} onChange={onChange} />
          <GuideSheet name={guide} onClose={() => setGuide(null)} />
          <Link to={`/workout?guideDay=${index}&plan=${planId}`} className="btn-primary mt-5 w-full">Start it live — change anything as you go</Link>
          <button onClick={logDone} disabled={done} className="btn-ghost mt-2 w-full">
            {done ? <><Check size={18} /> Logged for today</> : 'Already did it? Log it'}
          </button>
        </div>
      )}
    </section>
  );
}

/** Change, swap, add or take out one exercise. Finished workouts are a separate history and never change. */
function EditExercise({ day, at, onClose, onChange }: { day: WorkoutDay; at: number | null; onClose: () => void; onChange: (d: WorkoutDay) => void }) {
  const e = at != null && at >= 0 ? day.exercises[at] : null, adding = at === -1;
  const [q, setQ] = useState(''), prefs = usePrefs(), settings = useStore((s) => s.settings);
  const put = (x: WorkoutExercise | null) => onChange({ ...day, exercises: adding ? (x ? [...day.exercises, x] : day.exercises) : day.exercises.flatMap((y, i) => (i === at ? (x ? [x] : []) : [y])) });
  const from = e && findExercise(e.name), avoid = avoidedExercises(settings, todayKey());
  const t = q.trim().toLowerCase();
  const list = t.length > 1 ? LIBRARY.filter((x) => x.name.toLowerCase().includes(t)).slice(0, 12) : from ? alternativesFor(from, { ...prefs, avoid }) : adding ? LIBRARY.filter((x) => x.kind === 'strength' && !avoid.includes(x.name) && !day.exercises.some((y) => y.name === x.name)).slice(0, 12) : [];
  const close = () => { setQ(''); onClose(); };
  const num = (v: string, max: number) => Math.min(max, Number(v.replace(/\D/g, '')) || 0);
  const box = 'field mt-1 !h-11 text-center text-base font-bold';
  return (
    <Sheet open={at != null} onClose={close} title={e ? e.name : 'Add an exercise'}>
      <div data-testid="exercise-sheet">
        {e && <div className="grid grid-cols-3 gap-2 text-center text-[13px] text-silver">
          <label>Sets<input inputMode="numeric" className={box} value={e.sets || ''} onChange={(x) => put({ ...e, sets: num(x.target.value, 20) })} data-testid="edit-sets" /></label>
          <label>Reps or time<input maxLength={12} className={box} value={e.reps} onChange={(x) => put({ ...e, reps: x.target.value })} data-testid="edit-reps" /></label>
          <label>Rest (s)<input inputMode="numeric" className={box} value={e.restSeconds || ''} onChange={(x) => put({ ...e, restSeconds: num(x.target.value, 900) })} /></label>
        </div>}
        {e && <p className="label mt-5">Swap it for</p>}
        <input value={q} onChange={(x) => setQ(x.target.value)} placeholder="Search exercises" className="field" aria-label="Search exercises" data-testid="exercise-search" />
        <ul className="mt-1 divide-y divide-line">{list.map((x) => <li key={x.id}><button onClick={() => { haptic(); put({ name: x.name, sets: e?.sets || x.rx.sets || 3, reps: e?.reps || String(x.rx.reps), restSeconds: e?.restSeconds || x.rx.rest || 60, how: '' }); close(); toast(e ? `${e.name} swapped for ${x.name}` : `${x.name} added`); }} className="w-full py-3 text-left" data-testid="exercise-pick"><span className="block text-[15px] font-semibold">{x.name}</span><span className="block text-[13px] text-silver">{x.primary.join(', ')} · {x.equipment.map((k) => EQUIP_NAMES[k]).join(', ')}</span></button></li>)}</ul>
        {t.length > 1 && !list.length && <p className="py-3 text-[14px] text-silver">No exercise with that name.</p>}
        {e && day.exercises.length > 1 && <button onClick={() => { put(null); close(); toast(`${e.name} taken out`); }} className="mt-3 flex items-center gap-2 py-2 text-[15px] font-semibold text-danger" data-testid="exercise-remove"><Trash2 size={16} /> Take it out</button>}
      </div>
    </Sheet>
  );
}

/** Free for everyone: ready-made workouts that say exactly what to do, saved workouts, and the full library. */
function FreeWorkouts() {
  const routines = useStore((s) => s.routines);
  const picks = ['starter_full', 'home_full_20', 'core_15', 'cardio_easy_10', 'lower_body_25', 'upper_home'].map((id) => WORKOUTS.find((w) => w.id === id)).filter((w): w is (typeof WORKOUTS)[number] => !!w);
  return (
    <section data-testid="free-workouts">
      <h2 className="px-1 text-[17px] font-bold">Workouts</h2>
      <div className="mt-3 grid gap-2">
        {picks.map((w) => (
          <Link key={w.id} to={`/train?tab=workouts&w=${w.id}`} className="card flex items-center gap-3 p-3.5 transition active:scale-[.99]">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-accent/10 text-accent"><Dumbbell size={20} /></span>
            <span className="min-w-0 flex-1"><span className="block truncate font-bold">{w.name}</span><span className="block text-[13px] text-silver">{w.minutes} min · {w.level === 1 ? 'Beginner' : w.level === 2 ? 'Intermediate' : 'Advanced'} · {KIT_NAMES[w.kit]} · {w.moves.length} exercises</span></span>
            <ChevronRight size={18} className="shrink-0 text-dim" />
          </Link>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Link to="/train?tab=workouts" className="btn-ghost !h-11 text-[14px]">All {WORKOUTS.length} workouts</Link>
        <Link to="/train?tab=exercises" className="btn-ghost !h-11 text-[14px]">Exercise library</Link>
        <Link to="/train?tab=saved" className="btn-ghost !h-11 text-[14px]">My workouts{routines.length ? ` (${routines.length})` : ''}</Link>
        <Link to="/workout" className="btn-ghost !h-11 text-[14px]">Start empty workout</Link>
      </div>
    </section>
  );
}

