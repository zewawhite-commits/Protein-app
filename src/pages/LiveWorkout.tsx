import type { WorkoutDay } from '@/lib/workout';
import { NumField } from '@/components/NumField';
import { useWakeLock } from '@/lib/useWakeLock';
import { loadOut, useUnits } from '@/lib/useUnits';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BackButton } from '@/components/BackHeader';
import { goBack } from '@/lib/back';
import { ArrowDown, ArrowUp, BookOpen, Check, ChevronLeft, ChevronRight, Disc, Dumbbell, History, Mic, Pause, Play, Plus, RefreshCw, Search, SkipForward, SlidersHorizontal, Timer, Trash2, Trophy, X } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { CATEGORY_NAMES, LIBRARY, findExercise } from '@/data/exerciseLibrary';
import { GuideSheet } from '@/components/ExerciseGuide';
import { SaySets } from '@/components/SaySets';
import { PlateSheet } from '@/components/PlateSheet';
import { LighterWeekRow } from '@/components/LighterWeek';
import { isLighter, makeLighter } from '@/lib/lighterWeek';
import { usesBar } from '@/lib/barPlates';
import { HowToByName } from '@/components/HowTo';
import { CATEGORY_LABEL, SET_TYPES, clock, countsSet, elapsed, est1rm, fillFrom, guideAuto, guideClock, guideMove, guideToggle, nextSetType, paceOf, volumeOf, withSides, type ActiveWorkout, type ExerciseKind, type LiveExercise, type WorkoutLog } from '@/lib/liveWorkout';
import type { Routine } from '@/lib/exercise';
import { WorkoutPlanner, ExerciseProgress } from '@/components/WorkoutPlanner';
import { addDays, fromKey, todayKey } from '@/lib/dates';
import { restExercise } from '@/lib/avoidExercises';
import { Segmented, Sheet, cx, fmt } from '@/components/ui';
import { haptic, toast } from '@/components/fx';
import { seconds as timedSeconds } from '@/lib/exerciseDb';

const RESTS = [30, 45, 60, 90, 120];
const key = () => crypto.randomUUID().slice(0, 8);

/** Every exercise people can pick: built-in guides, the routine library and their own. */
function useCatalogue() {
  const custom = useStore((s) => s.customExercises);
  return useMemo(() => {
    const m = new Map<string, { name: string; muscle: string; kind: ExerciseKind; custom?: boolean; equipment?: string }>();
    for (const e of LIBRARY) m.set(e.name.toLowerCase(), { name: e.name, muscle: CATEGORY_NAMES[e.category], kind: e.kind });
    for (const c of custom) m.set(c.name.toLowerCase(), { name: c.name, muscle: c.muscle, kind: c.category, custom: true, equipment: c.equipment });
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [custom]);
}

export function newExercise(name: string, muscle = '', kind: ExerciseKind = 'strength', sets = 3, reps?: number, weightKg?: number): LiveExercise {
  return { key: key(), name, muscle, kind, sets: kind === 'cardio' ? [] : Array.from({ length: sets }, () => ({ done: false, ...(reps ? { reps } : {}), ...(weightKg ? { weightKg } : {}) })) };
}

/** A saved routine ready to train: keeps its rest times, supersets, warm-up / cool-down and left/right. */
export function routineToLive(r: Routine): LiveExercise[] {
  return r.exercises.map((e) => {
    const kind = e.kind ?? (/^\d+\s*s$/i.test(e.reps) ? 'time' : 'strength');
    const n = parseInt(e.reps, 10) || undefined;
    const base = newExercise(e.name, e.muscle ?? '', kind, e.sets || 3, kind === 'time' ? undefined : n, e.weightKg);
    const x: LiveExercise = {
      ...base, ...(kind === 'time' && n ? { sets: base.sets.map((s) => ({ ...s, seconds: n })) } : {}),
      ...(kind === 'cardio' && n ? { minutes: n } : {}),
      ...(e.rest != null ? { rest: e.rest } : {}), ...(e.group ? { group: e.group } : {}), ...(e.block ? { block: e.block } : {}),
      ...(e.exerciseId ? { exerciseId: e.exerciseId } : {}), ...(e.met ? { met: e.met } : {}),
    };
    return e.sides ? withSides(x, true) : x;
  });
}

/**
 * A gentle next-step suggestion from last time (simple double progression): if every set reached
 * the top of the rep range, try a little more weight; if sets fell short, stay at that weight.
 */
function progression(e: LiveExercise, prev: LiveExercise | null, lb = false): string | null {
  if (e.kind !== 'strength' || !prev) return null;
  const done = prev.sets.filter((s) => countsSet(s) && s.reps);
  if (!done.length) return null;
  const kg = loadOut(Math.max(...done.map((s) => s.weightKg ?? 0)), lb), u = lb ? 'lb' : 'kg';
  const up = lb ? (kg >= 90 ? 5 : 2.5) : kg >= 40 ? 2.5 : 1;
  const lib = findExercise(e.name);
  const top = Number(lib?.rx.reps.match(/(\d+)\D*$/)?.[1] ?? lib?.rx.reps.match(/(\d+)/)?.[1] ?? 12);
  const allTop = done.length >= Math.min(prev.sets.length, 3) && done.every((s) => (s.reps ?? 0) >= top);
  const fell = done.some((s) => (s.reps ?? 0) < Math.max(1, top - 4));
  if (kg > 0 && allTop) return `Last time you did all sets at ${kg} ${u} × ${top}+. If it felt comfortable, try ${Math.round((kg + up) * 2) / 2} ${u} today.`;
  if (kg === 0 && allTop) return `Last time you hit ${top}+ reps on every set — try a harder version or slower reps.`;
  if (fell) return `Last time some sets fell short${kg ? ` at ${kg} ${u}` : ''} — stay there today and aim for clean reps.`;
  return kg ? `Last time: ${kg} ${u}. Aim to match or beat your reps.` : null;
}

/** Live workout: start, track, finish — plus history and personal records. */
export default function LiveWorkout() {
  const active = useStore((s) => s.activeWorkout);
  return active ? <Active w={active} /> : <Start />;
}

function Start() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const setActive = useStore((s) => s.setActiveWorkout);
  const routines = useStore((s) => s.routines);
  const guide = useStore((s) => s.workoutPlan);
  const logs = useStore((s) => s.workoutLogs);
  const start = (name: string, exercises: LiveExercise[], routineId?: string, from?: { planId?: string; planDay?: number }) => { haptic(); setActive({ name, startedAt: Date.now(), pausedMs: 0, rest: 90, exercises, ...(routineId ? { routineId } : {}), ...(from?.planId ? from : {}) }); };
  const startDay = (planId: string | undefined, i: number, d: WorkoutDay) => start(d.name, d.exercises.map((e) => ({ ...newExercise(e.name, '', findExercise(e.name)?.kind ?? 'strength', e.sets || 3, parseInt(String(e.reps), 10) || undefined), ...(e.restSeconds ? { rest: e.restSeconds } : {}) })), undefined, { planId, planDay: i });
  // Started from somewhere else (a routine or the AI guide): ?routine=<id> or ?guideDay=<n>.
  useEffect(() => {
    const r = routines.find((x) => x.id === params.get('routine'));
    if (r) start(r.name, routineToLive(r), r.id);
    // A workout from the weekly plan, with the exercises planned for it.
    const p = useStore.getState().scheduledWorkouts.find((x) => x.id === params.get('planned'));
    if (p?.exercises?.length) start(p.name, p.exercises.map((e) => ({ ...newExercise(e.name, '', findExercise(e.name)?.kind ?? 'strength', e.sets || 3, e.reps, e.kg), ...(e.rest ? { rest: e.rest } : {}) })), p.routineId, { planId: p.planId, planDay: p.planDay });
    const own = useStore.getState().workoutPlans.find((x) => x.id === params.get('plan')) ?? guide, i = Number(params.get('guideDay'));
    const d = params.get('guideDay') != null ? own?.plan.days[i] : undefined;
    if (d) startDay(own?.id, i, d);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const week = logs.filter((l) => Date.now() - l.startedAt < 7 * 864e5);
  const prs = usePRs();
  const { w: wu, load } = useUnits();
  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-16">
      <header className="pt-safe flex items-center gap-3 pb-4">
        <BackButton onClick={() => goBack(nav, '/train')} />
        <h1 className="flex-1 page-title">Workout</h1>
        <Link to="/train" className="chip !h-10"><BookOpen size={15} /> Workouts & exercises</Link>
      </header>

      <WorkoutPlanner onStartRoutine={(r) => start(r.name, routineToLive(r), r.id)} />
      <div className="mb-3"><LighterWeekRow /></div>
      <button onClick={() => start('Workout', [])} className="btn-primary w-full !h-14 text-[17px]"><Play size={20} /> Start an empty workout</button>
      <p className="mt-2 text-center text-sm text-silver">Add exercises as you go — anything you do, gym, home or outdoors.</p>

      {routines.length > 0 && (
        <section className="mt-6">
          <p className="mb-2 px-1 font-semibold">From my routines</p>
          <div className="card divide-y divide-line p-1">
            {routines.map((r) => (
              <button key={r.id} onClick={() => start(r.name, routineToLive(r), r.id)} className="flex w-full items-center gap-3 p-3 text-left">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-accent/10 text-accent"><Dumbbell size={18} /></span>
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{r.name}</span><span className="text-sm text-silver">{r.exercises.length} exercises</span></span>
                <Play size={18} className="text-accent" />
              </button>
            ))}
          </div>
        </section>
      )}
      {guide && (
        <section className="mt-6">
          <p className="mb-2 px-1 font-semibold">From your workout plan</p>
          <div className="card divide-y divide-line p-1">
            {guide.plan.days.map((d, i) => (
              <button key={i} onClick={() => startDay(guide.id, i, d)} className="flex w-full items-center gap-3 p-3 text-left">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-accent/10 text-accent"><Timer size={18} /></span>
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{d.name}</span><span className="text-sm text-silver">{d.minutes} min · {d.exercises.length} exercises — change anything as you go</span></span>
                <Play size={18} className="text-accent" />
              </button>
            ))}
          </div>
        </section>
      )}
      <Link to="/routines" className="mt-3 block text-center text-sm font-semibold text-accent">Build a routine to reuse →</Link>

      <section className="mt-7">
        <p className="mb-2 flex items-center gap-2 px-1 font-semibold"><History size={17} /> History</p>
        <div className="mb-3 grid grid-cols-3 gap-2 text-center">
          <div className="card py-3"><p className="num text-xl font-extrabold">{logs.length}</p><p className="text-xs text-silver">{logs.length === 1 ? 'workout' : 'workouts'}</p></div>
          <div className="card py-3"><p className="num text-xl font-extrabold">{week.length}</p><p className="text-xs text-silver">this week</p></div>
          <div className="card py-3"><p className="num text-xl font-extrabold">{fmt(logs.reduce((a, l) => a + l.minutes, 0) / 60, 1)}</p><p className="text-xs text-silver">hours trained</p></div>
        </div>
        {prs.length > 0 && (
          <div className="card mb-3 p-4">
            <p className="flex items-center gap-2 font-semibold"><Trophy size={16} className="text-accent" /> Personal records</p>
            <ul className="mt-2 space-y-1 text-sm">{prs.slice(0, 8).map((p) => <li key={p.name} className="flex justify-between gap-2"><span>{p.name}</span><span className="num text-silver">{fmt(load(p.kg)!, 1)} {wu} × {p.reps} <span className="text-dim">(~{fmt(load(p.e1rm)!)} {wu} 1RM est.)</span></span></li>)}</ul>
          </div>
        )}
        {logs.length > 0 && <ExerciseProgress />}
        {logs.length === 0 ? <p className="card p-5 text-sm text-silver">Finished workouts show here, with every set, so you can see your progress.</p> : (
          <div className="space-y-2">{[...logs].reverse().slice(0, 30).map((l) => <LogCard key={l.id} log={l} />)}</div>
        )}
      </section>
    </div>
  );
}

function usePRs() {
  const logs = useStore((s) => s.workoutLogs);
  return useMemo(() => {
    const best = new Map<string, { name: string; kg: number; reps: number; e1rm: number }>();
    for (const l of logs) for (const e of l.exercises) for (const s of e.sets) {
      if (!countsSet(s) || s.assistKg || !s.weightKg || !s.reps) continue;
      const v = est1rm(s.weightKg, s.reps);
      const cur = best.get(e.name.toLowerCase());
      if (!cur || v > cur.e1rm) best.set(e.name.toLowerCase(), { name: e.name, kg: s.weightKg, reps: s.reps, e1rm: v });
    }
    return [...best.values()].sort((a, b) => b.e1rm - a.e1rm);
  }, [logs]);
}

function LogCard({ log }: { log: WorkoutLog }) {
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(false);
  const { lb, w: wu, d: du, load, dist } = useUnits();
  const remove = useStore((s) => s.removeWorkoutLog);
  const sets = log.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0);
  const volume = log.exercises.reduce((a, e) => a + volumeOf(e), 0);
  return (
    <div className="card p-4">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-start justify-between gap-2 text-left">
        <span><span className="block font-semibold">{log.name}</span><span className="num text-sm text-silver">{fromKey(log.date).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · {log.minutes} min · {log.exercises.length} exercises · {sets} sets{volume ? ` · ${fmt(load(volume)!)} ${wu} lifted` : ''}</span></span>
      </button>
      {open && (
        <div className="mt-2 space-y-1.5 text-sm">
          {log.exercises.map((e) => (
            <p key={e.key}><b>{e.name}</b> <span className="num text-silver">{e.kind === 'cardio' ? `${e.minutes ?? '–'} min${e.km ? ` · ${dist(e.km)} ${du}` : ''}${paceOf(e.minutes, dist(e.km)) ? ` · ${paceOf(e.minutes, dist(e.km))!.pace} /${du}` : ''}${e.heartRate ? ` · ${e.heartRate} bpm` : ''}` : e.sets.filter((s) => s.done).map((s) => `${s.type && s.type !== 'working' ? `${SET_TYPES[s.type].short} ` : ''}${s.side ? `${s.side[0].toUpperCase()} ` : ''}${s.seconds ? `${s.weightKg ? `${loadOut(s.weightKg, lb)}${wu} ` : ''}${s.seconds}s` : `${s.assistKg ? `−${loadOut(s.assistKg, lb)}${wu} assist ` : ''}${s.weightKg ? `${loadOut(s.weightKg, lb)}${wu}×` : ''}${s.reps ?? ''}`}${s.rpe ? ` @${s.rpe}` : ''}`).join(', ')}</span></p>
          ))}
          {log.note && <p className="text-silver">“{log.note}”</p>}
          <div className="flex gap-5">
            <button onClick={() => setEdit(true)} className="min-h-11 text-[14px] font-semibold text-accent" data-testid="edit-workout">Edit</button>
            <button onClick={() => { if (confirm('Delete this workout? It comes off your Diary too.')) remove(log.id); }} className="min-h-11 text-[14px] font-semibold text-danger">Delete</button>
          </div>
        </div>
      )}
      {edit && <EditLog log={log} onClose={() => setEdit(false)} />}
    </div>
  );
}

/** Correct a finished workout: name, day, length, and every set. Records, charts and the day's activity follow. */
function EditLog({ log, onClose }: { log: WorkoutLog; onClose: () => void }) {
  const save = useStore((s) => s.updateWorkoutLog);
  const { w: wu, d: du, load, toKg, dist, toKm } = useUnits();
  const [name, setName] = useState(log.name), [date, setDate] = useState(log.date), [minutes, setMinutes] = useState<number | undefined>(log.minutes);
  const [list, setList] = useState<LiveExercise[]>(() => structuredClone(log.exercises));
  const ex = (k: string, f: (e: LiveExercise) => LiveExercise) => setList((l) => l.map((e) => (e.key === k ? f(e) : e)));
  const setAt = (k: string, j: number, patch: Partial<LiveExercise['sets'][number]>) => ex(k, (e) => ({ ...e, sets: e.sets.map((x, i) => (i === j ? { ...x, ...patch } : x)) }));
  const box = 'field num !h-11 !px-2 text-center';
  const ok = !!name.trim() && !!minutes && minutes > 0 && date <= todayKey() && list.length > 0;
  return (
    <Sheet open onClose={onClose} title="Edit workout">
      <div className="space-y-5 pb-2" data-testid="edit-log">
        <input value={name} onChange={(e) => setName(e.target.value.slice(0, 50))} className="field" aria-label="Workout name" />
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="label">Day</span><input type="date" value={date} max={todayKey()} onChange={(e) => e.target.value && setDate(e.target.value)} className="field" /></label>
          <label className="block"><span className="label">Minutes</span><NumField value={minutes} onValue={setMinutes} max={4} className="field num" aria-label="Minutes" /></label>
        </div>
        {list.map((e) => (
          <section key={e.key}>
            <div className="flex items-center gap-2"><h3 className="min-w-0 flex-1 truncate text-[16px] font-bold">{e.name}</h3>
              <button onClick={() => setList((l) => l.filter((x) => x.key !== e.key))} className="grid h-11 w-11 place-items-center text-dim" aria-label={`Remove ${e.name}`}><Trash2 size={16} /></button></div>
            {e.kind === 'cardio' ? (
              <div className="grid grid-cols-2 gap-3">
                <label className="block"><span className="label">Minutes</span><NumField value={e.minutes} onValue={(v) => ex(e.key, (y) => ({ ...y, minutes: v || undefined }))} className={box} /></label>
                <label className="block"><span className="label">Distance ({du})</span><NumField value={dist(e.km)} onValue={(v) => ex(e.key, (y) => ({ ...y, km: toKm(v) || undefined }))} className={box} /></label>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-[2rem_1fr_1fr_2.75rem] gap-2 text-center text-[12px] font-semibold text-dim"><span>Set</span><span>{wu === 'lb' ? 'Lb' : 'Kg'}</span><span>{e.kind === 'time' ? 'Secs' : 'Reps'}</span><span /></div>
                {e.sets.map((x, j) => (x.done ? (
                  <div key={j} className="mt-1.5 grid grid-cols-[2rem_1fr_1fr_2.75rem] items-center gap-2">
                    <span className="num text-center text-sm font-bold">{x.type && x.type !== 'working' ? SET_TYPES[x.type].short : j + 1}</span>
                    <NumField value={load(x.weightKg)} onValue={(v) => setAt(e.key, j, { weightKg: toKg(v) || undefined })} className={box} aria-label={`${e.name} set ${j + 1} ${wu}`} />
                    {e.kind === 'time' ? <NumField value={x.seconds} onValue={(v) => setAt(e.key, j, { seconds: v || undefined })} className={box} aria-label={`${e.name} set ${j + 1} seconds`} />
                      : <NumField value={x.reps} onValue={(v) => setAt(e.key, j, { reps: v ? Math.round(v) : undefined })} className={box} aria-label={`${e.name} set ${j + 1} reps`} />}
                    <button onClick={() => ex(e.key, (y) => ({ ...y, sets: y.sets.filter((_, i) => i !== j) }))} className="grid h-11 w-11 place-items-center text-dim" aria-label={`Remove set ${j + 1}`}><X size={15} /></button>
                  </div>
                ) : null))}
                <button onClick={() => ex(e.key, (y) => { const last = [...y.sets].reverse().find((z) => z.done); return { ...y, sets: [...y.sets, { ...(last ?? {}), done: true }] }; })} className="mt-1 min-h-11 text-[14px] font-semibold text-accent">+ Add a set</button>
              </>
            )}
          </section>
        ))}
        <button disabled={!ok} onClick={() => { save(log.id, { name: name.trim(), date, minutes: Math.round(minutes!), exercises: list.filter((e) => e.kind === 'cardio' || e.sets.some((x) => x.done)) }); haptic(); toast('Workout updated'); onClose(); }} className="btn-primary w-full" data-testid="save-log">Save</button>
      </div>
    </Sheet>
  );
}

function Active({ w }: { w: ActiveWorkout }) {
  useWakeLock();
  const { lb, w: wu, d: du, load, toKg, dist, toKm } = useUnits();
  const avoid = useStore((s) => s.settings.avoidExercises) ?? [], updateSettings = useStore((s) => s.updateSettings);
  const nav = useNavigate();
  const set = useStore((s) => s.setActiveWorkout);
  const finish = useStore((s) => s.finishWorkout);
  const logs = useStore((s) => s.workoutLogs);
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  const [adding, setAdding] = useState<{ replace?: string } | null>(null);
  const [saying, setSaying] = useState(false);
  const catalogue = useCatalogue();
  const [guideFor, setGuideFor] = useState<{ name: string; key: string } | null>(null);
  const [rest, setRest] = useState<{ until: number; total: number } | null>(null);
  // List of all exercises, or one at a time — the person chooses; remembered for next time.
  const [view, setViewState] = useState<'list' | 'focus'>(() => { try { return localStorage.getItem('nutivili-workout-view') === 'focus' ? 'focus' : 'list'; } catch { return 'list'; } });
  const setView = (v: 'list' | 'focus') => { setViewState(v); try { localStorage.setItem('nutivili-workout-view', v); } catch { /* storage blocked */ } };
  const [focusIdx, setFocusIdx] = useState(0);
  const [hurt, setHurt] = useState<{ name: string; key: string } | null>(null);
  const [plates, setPlates] = useState<{ kg?: number; ez: boolean } | null>(null);
  const lightWeek = useStore((s) => isLighter(s.settings.lighterWeeks, todayKey()));
  // Exercises showing the extra set fields (RPE, reps in reserve, assistance, set notes).
  const [details, setDetails] = useState<Record<string, boolean>>({});
  const update = (k: string, f: (e: LiveExercise) => LiveExercise) => set((cur) => ({ ...cur, exercises: cur.exercises.map((e) => (e.key === k ? f(e) : e)) }));
  const move = (i: number, d: number) => set((cur) => { const ex = [...cur.exercises]; const j = i + d; if (j < 0 || j >= ex.length) return cur; [ex[i], ex[j]] = [ex[j], ex[i]]; return { ...cur, exercises: ex }; });
  const previous = (name: string) => { for (let i = logs.length - 1; i >= 0; i--) { const e = logs[i].exercises.find((x) => x.name.toLowerCase() === name.toLowerCase()); if (e) return e; } return null; };
  const paused = !!w.pausedAt;
  const doneSets = w.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0);

  function tickSet(e: LiveExercise, i: number) {
    const was = e.sets[i].done;
    const step = w.guide?.steps[w.guide.index];
    const prev = was ? undefined : previous(e.name)?.sets[i];
    if (prev) update(e.key, (x) => ({ ...x, sets: x.sets.map((s, j) => (j === i ? fillFrom(s, prev) : s)) }));
    // Ticking the set the follow-along timer is on moves the timer on too.
    if (!was && step?.type === 'work' && step.key === e.key && step.set === i + 1) { haptic(); set((c) => guideMove(c, 1, true)); return; }
    update(e.key, (x) => ({ ...x, sets: x.sets.map((s, j) => (j === i ? { ...s, done: !s.done } : s)) }));
    if (was || w.guide) return;
    haptic();
    // Left then right: no rest between sides. In a superset, go straight to the next exercise; rest after the last one.
    if (e.sets[i].side === 'left' && e.sets[i + 1]?.side === 'right') return;
    const length = e.rest ?? w.rest;
    if (length === 0 && e.group) {
      const next = w.exercises.find((x, j) => j > w.exercises.indexOf(e) && x.group === e.group);
      if (next) toast(`Superset: now ${next.name}`);
      return;
    }
    setRest({ until: Date.now() + length * 1000, total: length });
  }
  function end() {
    if (!doneSets && !w.exercises.some((e) => e.minutes || e.km)) { if (confirm('Nothing recorded yet. Discard this workout?')) set(null); return; }
    const log = finish();
    if (log) { toast(`Workout saved · ${log.minutes} min`, { tone: 'celebrate' }); nav('/workout'); }
  }

  // One exercise's card (used in both views).
  function card(e: LiveExercise, i: number) {
    const prev = previous(e.name);
    const lib = findExercise(e.name);
    const hint = progression(e, prev, lb);
    return (
            <section key={e.key} className={cx('card p-4', e.skipped && 'opacity-50')}>
              <div className="flex items-start gap-2">
                {e.group && <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent text-[13px] font-bold text-white" title="Superset">{e.group}</span>}
                <button onClick={() => setGuideFor({ name: e.name, key: e.key })} className="min-w-0 flex-1 text-left">
                  {e.block && e.block !== 'main' && <p className="text-[12px] font-bold uppercase tracking-wide text-silver">{e.block === 'warm_up' ? 'Warm-up' : 'Cool-down'}</p>}
                  <p className="truncate text-[17px] font-bold text-accent">{e.name}</p>
                  <p className="text-xs text-silver">{[e.muscle, CATEGORY_LABEL[e.kind], e.tempo && `tempo ${e.tempo}`, e.rest != null && (e.rest ? `rest ${e.rest} s` : e.group ? 'no rest — next exercise' : '')].filter(Boolean).join(' · ')} · tap for how-to</p>
                </button>
                <ExerciseTimer k={e.key} seconds={e.kind === 'time' ? (e.sets.find((x) => !x.done)?.seconds ?? e.sets[0]?.seconds ?? (lib ? timedSeconds({ kind: lib.kind, level: lib.level, guide: lib }) : null) ?? 30) : null} />
                <button onClick={() => move(i, -1)} disabled={i === 0} className="grid h-8 w-8 place-items-center rounded-full bg-raised disabled:opacity-30" aria-label={`Move ${e.name} up`}><ArrowUp size={14} /></button>
                <button onClick={() => move(i, 1)} disabled={i === w.exercises.length - 1} className="grid h-8 w-8 place-items-center rounded-full bg-raised disabled:opacity-30" aria-label={`Move ${e.name} down`}><ArrowDown size={14} /></button>
              </div>
              {lib && (
                <p className="mt-2 text-[13px] text-silver">Suggested: {lib.rx.sets > 1 ? `${lib.rx.sets} × ` : ''}{lib.rx.reps}{lib.rx.rest ? ` · rest ${lib.rx.rest >= 60 ? `${lib.rx.rest / 60} min` : `${lib.rx.rest} s`}` : ''}</p>
              )}
              {hint && <p className="mt-1.5 rounded-xl bg-accent/10 px-3 py-2 text-[13px] font-medium text-accent">{hint}</p>}
              <details className="mt-2 rounded-2xl bg-raised px-3 py-2" open={view === 'focus'}>
                <summary className="cursor-pointer text-[14px] font-semibold">How to do it</summary>
                <HowToByName name={e.name} id={e.exerciseId} compact />
                <button onClick={() => setGuideFor({ name: e.name, key: e.key })} className="mt-2 text-[13px] font-semibold text-accent">Alternatives and safety →</button>
              </details>
              {e.kind === 'cardio' ? (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {(() => { const pc = paceOf(e.minutes, dist(e.km)); return pc ? <p className="col-span-2 num text-[13px] font-semibold text-accent">Pace {pc.pace} /{du} · {fmt(pc.speed, 1)} {lb ? 'mph' : 'km/h'}</p> : null; })()}
                  <label className="rounded-2xl bg-raised px-3 py-2"><span className="block text-xs font-semibold text-silver">Minutes</span><NumField aria-label={`${e.name} minutes`} value={e.minutes} onValue={(v) => update(e.key, (y) => ({ ...y, minutes: v || undefined }))} className="num w-full bg-transparent text-lg font-bold outline-none" /></label>
                  <label className="rounded-2xl bg-raised px-3 py-2"><span className="block text-xs font-semibold text-silver">Distance ({du})</span><NumField aria-label={`${e.name} distance`} value={dist(e.km)} onValue={(v) => update(e.key, (y) => ({ ...y, km: toKm(v) || undefined }))} className="num w-full bg-transparent text-lg font-bold outline-none" /></label>
                  {([['incline', 'Incline (%)'], ['resistance', 'Resistance level'], ['heartRate', 'Avg heart rate (bpm)']] as const).map(([f, l]) => (
                    <label key={f} className="rounded-2xl bg-raised px-3 py-2"><span className="block text-xs font-semibold text-silver">{l}</span><NumField aria-label={`${e.name} ${l}`} value={e[f]} placeholder="optional" onValue={(v) => update(e.key, (y) => ({ ...y, [f]: v || undefined }))} className="num w-full bg-transparent text-lg font-bold outline-none placeholder:text-[14px] placeholder:font-normal placeholder:text-dim" /></label>
                  ))}
                </div>
              ) : (
                <div className="mt-3">
                  <div className="grid grid-cols-[2rem_1fr_4.2rem_4.2rem_2.5rem] gap-2 px-1 text-[12px] font-bold uppercase tracking-wide text-dim">
                    <span>Set</span><span>Previous</span><span>{lb ? 'Lb' : 'Kg'}</span><span>{e.kind === 'time' ? 'Secs' : 'Reps'}</span><span />
                  </div>
                  {e.sets.map((s, j) => {
                    const p = prev?.sets[j];
                    const n = e.sides ? Math.floor(j / 2) + 1 : j + 1;
                    const setFor = (patch: Partial<typeof s>) => update(e.key, (y) => ({ ...y, sets: y.sets.map((z, k) => (k === j ? { ...z, ...patch } : z)) }));
                    const on = w.guide?.steps[w.guide.index]?.key === e.key && w.guide.steps[w.guide.index].set === j + 1;
                    return (
                      <div key={j}>
                      <div className={cx('mt-1.5 grid grid-cols-[2rem_1fr_4.2rem_4.2rem_2.5rem] items-center gap-2 rounded-xl px-1 py-1', s.done && 'bg-accent/10', on && !s.done && 'ring-2 ring-accent')}>
                        <button onClick={() => { haptic(); setFor({ type: nextSetType(s.type) }); }} aria-label={`Set ${j + 1} type: ${SET_TYPES[s.type ?? 'working'].label}. Tap to change`} title="Tap: warm-up, drop set, to failure"
                          className={cx('num h-8 rounded-lg text-sm font-bold', s.type && s.type !== 'working' ? 'bg-accent/15 text-accent' : '')}>{s.type && s.type !== 'working' ? SET_TYPES[s.type].short : n}{s.side ? <span className="text-[12px]">{s.side === 'left' ? 'L' : 'R'}</span> : null}</button>
                        <span className="num truncate text-xs text-silver">{p ? (p.seconds ? `${p.seconds}s` : `${p.weightKg ? `${load(p.weightKg)}×` : ''}${p.reps ?? '–'}`) : '—'}</span>
                        <NumField aria-label={`Set ${j + 1} ${wu}`} value={load(s.weightKg)} placeholder={p?.weightKg ? String(load(p.weightKg)) : '–'} onValue={(v) => setFor({ weightKg: toKg(v) || undefined })} className="field !h-9 !px-2 text-center" />
                        {e.kind === 'time'
                          ? <NumField inputMode="numeric" aria-label={`Set ${j + 1} seconds`} value={s.seconds} placeholder={p?.seconds ? String(p.seconds) : '–'} onValue={(v) => setFor({ seconds: v ? Math.round(v) : undefined })} className="field !h-9 !px-2 text-center" />
                          : <NumField inputMode="numeric" aria-label={`Set ${j + 1} reps`} value={s.reps} placeholder={p?.reps ? String(p.reps) : '–'} onValue={(v) => setFor({ reps: v ? Math.round(v) : undefined })} className="field !h-9 !px-2 text-center" />}
                        <button onClick={() => tickSet(e, j)} className={cx('grid h-9 w-9 place-items-center rounded-xl', s.done ? 'bg-accent text-white' : 'bg-raised text-dim')} aria-label={`Set ${j + 1} done`} aria-pressed={s.done}><Check size={17} strokeWidth={3} /></button>
                      </div>
                      {details[e.key] && (
                        <div className="ml-[2.5rem] mt-1 grid grid-cols-3 gap-1.5" data-testid="set-details">
                          <label className="rounded-lg bg-raised px-2 py-1 text-[12px] font-semibold text-silver">RPE
                            <select value={s.rpe ?? ''} onChange={(x) => setFor({ rpe: Number(x.target.value) || undefined })} aria-label={`Set ${j + 1} RPE`} className="block w-full bg-transparent text-[14px] font-bold text-ink outline-none"><option value="">–</option>{[6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map((v) => <option key={v} value={v}>{v}</option>)}</select>
                          </label>
                          <label className="rounded-lg bg-raised px-2 py-1 text-[12px] font-semibold text-silver">Reps left
                            <select value={s.rir ?? ''} onChange={(x) => setFor({ rir: x.target.value === '' ? undefined : Number(x.target.value) })} aria-label={`Set ${j + 1} reps in reserve`} className="block w-full bg-transparent text-[14px] font-bold text-ink outline-none"><option value="">–</option>{[0, 1, 2, 3, 4, 5].map((v) => <option key={v} value={v}>{v}</option>)}</select>
                          </label>
                          <label className="rounded-lg bg-raised px-2 py-1 text-[12px] font-semibold text-silver">Assist {wu}
                            <NumField value={load(s.assistKg)} placeholder="–" onValue={(v) => setFor({ assistKg: toKg(v) || undefined })} aria-label={`Set ${j + 1} assistance ${wu}`} className="block w-full bg-transparent text-[14px] font-bold text-ink outline-none" />
                          </label>
                          <input value={s.note ?? ''} onChange={(x) => setFor({ note: x.target.value.slice(0, 100) || undefined })} placeholder="Set note" aria-label={`Set ${j + 1} note`} className="col-span-3 rounded-lg bg-raised px-2 py-1.5 text-[13px] outline-none" />
                        </div>
                      )}
                      </div>
                    );
                  })}
                  <button onClick={() => update(e.key, (y) => {
                    const last = y.sets.at(-1);
                    const next = { done: false, ...(last?.weightKg ? { weightKg: last.weightKg } : {}), ...(last?.reps ? { reps: last.reps } : {}), ...(last?.seconds ? { seconds: last.seconds } : {}) };
                    return { ...y, sets: [...y.sets, ...(y.sides ? [{ ...next, side: 'left' as const }, { ...next, side: 'right' as const }] : [next])] };
                  })} className="mt-2 w-full rounded-xl bg-raised py-2 text-sm font-semibold">+ Add set</button>
                  <p className="mt-1.5 text-[13px] text-dim">Tap a set number for warm-up (W), drop set (D) or to failure (F). Warm-ups don’t count towards records.</p>
                </div>
              )}
              <input value={e.note ?? ''} onChange={(x) => update(e.key, (y) => ({ ...y, note: x.target.value.slice(0, 200) }))} placeholder="Note (optional)" aria-label={`${e.name} note`} className="mt-2 w-full bg-transparent text-sm text-silver outline-none" />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {usesBar(e.name, lib?.equipment) && <button onClick={() => { const next = e.sets.find((s) => !s.done) ?? e.sets.at(-1); setPlates({ kg: next?.weightKg ?? prev?.sets[0]?.weightKg, ez: /\bez\b|ez-?bar/i.test(e.name) }); }} className="chip !h-8 !px-3 text-[13px]"><Disc size={13} /> Plates</button>}
                <button onClick={() => setAdding({ replace: e.key })} className="chip !h-8 !px-3 text-[13px]"><RefreshCw size={13} /> Replace</button>
                {e.kind !== 'cardio' && <button onClick={() => setDetails((d) => ({ ...d, [e.key]: !d[e.key] }))} aria-pressed={!!details[e.key]} className={cx('chip !h-8 !px-3 text-[13px]', details[e.key] && 'chip-on')}><SlidersHorizontal size={13} /> RPE & notes</button>}
                {e.kind !== 'cardio' && <button onClick={() => update(e.key, (y) => withSides(y, !y.sides))} aria-pressed={!!e.sides} className={cx('chip !h-8 !px-3 text-[13px]', e.sides && 'chip-on')}>Left & right</button>}
                <button onClick={() => update(e.key, (y) => ({ ...y, skipped: !y.skipped }))} className="chip !h-8 !px-3 text-[13px]"><SkipForward size={13} /> {e.skipped ? 'Unskip' : 'Skip'}</button>
                <button onClick={() => set((c) => ({ ...c, exercises: c.exercises.filter((x) => x.key !== e.key) }))} className="chip !h-8 !px-3 text-[13px]"><Trash2 size={13} /> Remove</button>
                <button onClick={() => setHurt({ name: e.name, key: e.key })} className="chip !h-8 !px-3 text-[13px] !text-danger">This hurts</button>
              </div>
            </section>
    );
  }

  return (
    <div className="mx-auto min-h-dvh max-w-lg px-5 pb-40">
      <header className="pt-safe sticky top-0 z-10 -mx-5 bg-bg/95 px-5 pb-3 backdrop-blur">
        <div className="flex items-center gap-2">
          <input value={w.name} onChange={(e) => set((c) => ({ ...c, name: e.target.value.slice(0, 50) }))} aria-label="Workout name" className="min-w-0 flex-1 bg-transparent text-[22px] font-extrabold outline-none" />
          <button onClick={end} className="btn-primary !h-10 !px-4 text-sm">Finish</button>
        </div>
        <div className="mt-1 flex items-center gap-3">
          <span className={cx('num text-[28px] font-extrabold tabular-nums', paused && 'text-silver')} aria-label="Workout time">{clock(elapsed(w))}</span>
          <button onClick={() => set((c) => (c.pausedAt ? { ...c, pausedMs: c.pausedMs + (Date.now() - c.pausedAt), pausedAt: undefined } : { ...(c.guide?.stepStartedAt != null ? guideToggle(c) : c), pausedAt: Date.now() }))} className="chip !h-9">{paused ? <><Play size={14} /> Resume</> : <><Pause size={14} /> Pause</>}</button>
          <span className="num ml-auto text-sm text-silver">{doneSets} set{doneSets === 1 ? '' : 's'} done</span>
        </div>
        {w.exercises.length > 1 && (
          <div className="mt-2"><Segmented<'list' | 'focus'> full value={view} onChange={(v) => { haptic(); setView(v); }} options={[{ value: 'list', label: 'All exercises' }, { value: 'focus', label: 'One at a time' }]} /></div>
        )}
      </header>

      {lightWeek && !w.lighter && doneSets === 0 && w.exercises.some((e) => e.kind !== 'cardio') && (
        <div className="mt-2 flex items-center gap-3 rounded-2xl bg-accent/10 p-3" data-testid="lighter-offer">
          <p className="flex-1 text-[15px] leading-snug"><b>Lighter week.</b> Fewer sets and about 10% less weight.</p>
          <button onClick={() => { haptic(15); const before = w.exercises; set((c) => ({ ...c, lighter: true, exercises: makeLighter(c.exercises, lb) })); toast('This workout is lighter', { action: { label: 'Undo', run: () => set((c) => ({ ...c, lighter: undefined, exercises: before })) } }); }} className="chip !h-10 shrink-0 !px-3.5">Make it lighter</button>
        </div>
      )}
      {w.exercises.length === 0 && <p className="card mt-2 p-5 text-sm text-silver">Add your first exercise — pick one or create your own.</p>}
      <div className="mt-2 space-y-3">
        {(view === 'list' ? w.exercises : w.exercises.slice(Math.max(0, Math.min(focusIdx, w.exercises.length - 1)), Math.max(0, Math.min(focusIdx, w.exercises.length - 1)) + 1)).map((e) => card(e, w.exercises.indexOf(e)))}
      </div>
      {view === 'focus' && w.exercises.length > 0 && (
        <div className="mt-3 flex items-center gap-2">
          <button disabled={focusIdx === 0} onClick={() => setFocusIdx((x) => Math.max(0, x - 1))} className="btn-ghost flex-1 disabled:opacity-40">Previous</button>
          <span className="num text-sm text-silver">{Math.min(focusIdx, w.exercises.length - 1) + 1} / {w.exercises.length}</span>
          <button disabled={focusIdx >= w.exercises.length - 1} onClick={() => { haptic(); setFocusIdx((x) => Math.min(w.exercises.length - 1, x + 1)); }} className="btn-primary flex-1 disabled:opacity-40">Next exercise</button>
        </div>
      )}
      <div className="mt-4 flex gap-2">
        <button onClick={() => setAdding({})} className="btn-ghost min-w-0 flex-1 !px-3"><Plus size={18} /> Add exercise</button>
        <button onClick={() => setSaying(true)} className="btn-ghost min-w-0 flex-1 !px-3" data-testid="say-sets-open"><Mic size={18} /> Say your sets</button>
      </div>
      <div className="mt-4"><p className="mb-1.5 px-1 text-sm font-semibold">How did it feel? <span className="font-normal text-silver">(optional — helps your next plan)</span></p>
        <Segmented<string> full value={w.feel ?? ''} onChange={(v) => set((c) => ({ ...c, feel: (v || undefined) as ActiveWorkout['feel'] }))} options={[{ value: 'easy', label: 'Too easy' }, { value: 'right', label: 'About right' }, { value: 'hard', label: 'Too hard' }]} />
      </div>
      <textarea value={w.note ?? ''} onChange={(e) => set((c) => ({ ...c, note: e.target.value.slice(0, 500) }))} rows={2} placeholder="How did it feel? (optional)" className="field mt-3 !h-auto py-3" aria-label="Workout note" />
      <button onClick={() => { if (confirm('Discard this workout? Nothing will be saved.')) set(null); }} className="mt-3 w-full text-sm font-semibold text-danger">Discard workout</button>

      {w.guide && w.guide.index < w.guide.steps.length ? <GuidePlayer w={w} /> : <RestBar rest={rest} restLength={w.rest} onLength={(v) => set((c) => ({ ...c, rest: v }))} onAdjust={(d) => setRest((r) => (r ? { until: r.until + d * 1000, total: r.total + d } : r))} onSkip={() => setRest(null)} />}
      <PlateSheet open={!!plates} onClose={() => setPlates(null)} kg={plates?.kg} ez={plates?.ez} />
      <SaySets open={saying} onClose={() => setSaying(false)} now={w.exercises} known={catalogue} make={(r) => newExercise(r.name, r.muscle, r.kind)} onSave={(next) => set((c) => ({ ...c, exercises: next(c.exercises) }))} />
      <AddExercise open={!!adding} onClose={() => setAdding(null)} onPick={(x) => {
        const ex = newExercise(x.name, x.muscle, x.kind);
        set((c) => ({ ...c, exercises: adding?.replace ? c.exercises.map((e) => (e.key === adding.replace ? ex : e)) : [...c.exercises, ex] }));
        setAdding(null);
      }} />
      <Sheet open={!!hurt} onClose={() => setHurt(null)} title="Stop this exercise">
        <div className="space-y-3 pb-2 text-[15px]">
          <p>Pain is a signal to stop — don’t push through it. We can’t tell what’s causing it, so if it’s sharp, doesn’t ease with rest, or you notice swelling, numbness or dizziness, get it checked by a doctor or physiotherapist before training it again.</p>
          <button onClick={() => { if (hurt) { update(hurt.key, (y) => ({ ...y, skipped: true, note: [y.note, 'Stopped: hurt'].filter(Boolean).join(' · ') })); setGuideFor(hurt); } setHurt(null); }} className="btn-primary w-full">Skip it and see gentler alternatives</button>
          <button onClick={() => { if (hurt) update(hurt.key, (y) => ({ ...y, skipped: true, note: [y.note, 'Stopped: hurt'].filter(Boolean).join(' · ') })); setHurt(null); }} className="btn-ghost w-full">Just skip it</button>
          <button onClick={() => { if (hurt) { update(hurt.key, (y) => ({ ...y, skipped: true, note: [y.note, 'Stopped: hurt'].filter(Boolean).join(' · ') })); if (!avoid.includes(hurt.name)) updateSettings({ avoidExercises: [...avoid, hurt.name] }); toast(`${hurt.name} won’t be suggested again`); } setHurt(null); }} className="min-h-11 w-full text-[15px] font-semibold text-danger" data-testid="hurt-avoid">Skip it and don’t suggest it again</button>
          <button onClick={() => { if (hurt) { update(hurt.key, (y) => ({ ...y, skipped: true, note: [y.note, 'Stopped: hurt'].filter(Boolean).join(' · ') })); updateSettings({ restExercises: restExercise(useStore.getState().settings, hurt.name, addDays(todayKey(), 14), todayKey()) }); toast(`${hurt.name} is resting for 2 weeks`); } setHurt(null); }} className="min-h-11 w-full text-[15px] font-semibold text-accent" data-testid="hurt-rest">Skip it and rest it for 2 weeks</button>
        </div>
      </Sheet>
      <GuideSheet name={guideFor?.name ?? null} onClose={() => setGuideFor(null)} onUse={guideFor ? (alt) => { const k = guideFor.key; set((c) => ({ ...c, exercises: c.exercises.map((x) => (x.key === k ? { ...newExercise(alt.name, CATEGORY_NAMES[alt.category], alt.kind, x.sets.length || alt.rx.sets), key: x.key } : x)) })); setGuideFor(null); toast(`Swapped for ${alt.name}`); } : undefined} />
    </div>
  );
}

/** End-of-timer signal: vibration plus a short beep (where the phone allows sound). */
function beep(long = false) {
  try { navigator.vibrate?.(long ? [200, 100, 200] : 120); } catch { /* none */ }
  try { const ctx = new AudioContext(); const o = ctx.createOscillator(); const g = ctx.createGain(); o.frequency.value = 880; o.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(0.2, ctx.currentTime); o.start(); o.stop(ctx.currentTime + (long ? 0.4 : 0.15)); } catch { /* no sound */ }
}

/**
 * Follow-along timer for library workouts: work, rest and the move between exercises, step by step.
 * Rests and timed exercises move on by themselves (with a beep); a set of reps waits for "Done".
 */
function GuidePlayer({ w }: { w: ActiveWorkout }) {
  const set = useStore((s) => s.setActiveWorkout);
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 250); return () => clearInterval(t); }, []);
  const g = w.guide!;
  const step = g.steps[g.index];
  const { left, running } = guideClock(w);
  const auto = guideAuto(w, step);
  const ex = step.key ? w.exercises.find((x) => x.key === step.key) : undefined;
  const nextWork = g.steps.slice(g.index + 1).find((x) => x.type === 'work');
  const nextEx = nextWork?.key ? w.exercises.find((x) => x.key === nextWork.key) : undefined;
  const idx = useRef(-1);
  useEffect(() => {
    if (!running || left > 0 || idx.current === g.index) return;
    if (auto) {
      idx.current = g.index; beep(step.type !== 'work');
      set((c) => (c.guide?.index === g.index ? guideMove(c, 1, true) : c));
    } else if (idx.current !== -g.index - 2) { idx.current = -g.index - 2; beep(); }
  }, [left, running, auto, g.index, step.type, set]);
  const total = g.steps.length;
  const label = step.type === 'work'
    ? `${ex?.name ?? 'Exercise'} · set ${step.set}${ex && ex.sets.length > 1 ? ` of ${ex.sets.length}` : ''}`
    : step.type === 'set_rest' ? 'Rest' : 'Get ready';
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-lg px-5" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1rem)' }} data-testid="guide-player">
      <div className="card p-3">
        <div className="flex items-center justify-between gap-2 text-[13px] font-semibold text-silver">
          <span>Follow-along · step {g.index + 1} of {total}</span>
          <button onClick={() => { if (confirm('Turn off the follow-along timer? You can keep logging sets yourself.')) set((c) => ({ ...c, guide: undefined })); }} aria-label="Turn off follow-along timer" className="grid h-7 w-7 place-items-center rounded-full bg-raised"><X size={14} /></button>
        </div>
        <p className="mt-1 truncate text-[17px] font-bold">{label}</p>
        <p className="text-[13px] text-silver">
          {step.type === 'work' ? (ex?.kind === 'time' || !step.reps ? `${step.seconds} s` : `${step.reps} reps — about ${step.seconds} s${ex?.tempo ? `, tempo ${ex.tempo}` : ''}`) : nextEx ? `Next: ${nextEx.name}${nextWork?.reps ? ` × ${nextWork.reps}` : ''}` : 'Last one done next'}
        </p>
        <div className="mt-2 flex items-center gap-2">
          <span className={cx('num w-16 text-[28px] font-extrabold tabular-nums', !auto && left === 0 && 'text-accent')} aria-label="Step time left">{clock(left)}</span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-accent transition-all" style={{ width: `${Math.min(100, (left / Math.max(1, step.seconds)) * 100)}%` }} /></div>
        </div>
        <div className="mt-2 grid grid-cols-[auto_1fr_auto] gap-2">
          <button onClick={() => { haptic(); set((c) => guideMove(c, -1, false)); }} disabled={g.index === 0} className="chip !h-11 !px-3 disabled:opacity-40" aria-label="Previous step"><ChevronLeft size={18} /></button>
          {!running && g.stepSpent === 0 && g.index === 0
            ? <button onClick={() => { haptic(); set((c) => guideToggle(c)); }} className="btn-primary !h-11"><Play size={17} /> Start follow-along</button>
            : step.type === 'work' && !auto
              ? <button onClick={() => { haptic(); set((c) => guideMove(c, 1, true)); }} className="btn-primary !h-11"><Check size={17} strokeWidth={3} /> Done set</button>
              : <button onClick={() => { haptic(); set((c) => guideToggle(c)); }} className="btn-primary !h-11">{running ? <><Pause size={17} /> Pause</> : <><Play size={17} /> Resume</>}</button>}
          <button onClick={() => { haptic(); set((c) => guideMove(c, 1, false)); }} className="chip !h-11 !px-3" aria-label="Skip this step"><ChevronRight size={18} /></button>
        </div>
      </div>
    </div>
  );
}

/** Rest timer: counts down after each set; beeps and vibrates at the end. */
function RestBar({ rest, restLength, onLength, onAdjust, onSkip }: { rest: { until: number; total: number } | null; restLength: number; onLength: (v: number) => void; onAdjust: (d: number) => void; onSkip: () => void }) {
  const [, tick] = useState(0);
  const rang = useRef(false);
  useEffect(() => { rang.current = false; }, [rest?.until]);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 250); return () => clearInterval(t); }, []);
  const left = rest ? Math.max(0, Math.ceil((rest.until - Date.now()) / 1000)) : 0;
  useEffect(() => {
    if (!rest || left > 0 || rang.current) return;
    rang.current = true;
    beep(true);
    toast('Rest over — next set');
    onSkip();
  }, [left, rest, onSkip]);
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-lg px-5" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1rem)' }}>
      <div className="card p-3">
        {rest ? (
          <div className="flex items-center gap-2">
            <span className="num w-16 text-[22px] font-extrabold tabular-nums" aria-label="Rest left">{clock(left)}</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-accent transition-all" style={{ width: `${Math.min(100, (left / rest.total) * 100)}%` }} /></div>
            <button onClick={() => onAdjust(-15)} className="chip !h-9 !px-2.5 text-xs">−15</button>
            <button onClick={() => onAdjust(15)} className="chip !h-9 !px-2.5 text-xs">+15</button>
            <button onClick={onSkip} className="chip !h-9 !px-3 text-xs" aria-label="Skip rest">Skip</button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-sm font-semibold"><Timer size={15} /> Rest</span>
            <Segmented<string> value={String(restLength)} onChange={(v) => onLength(Number(v))} options={RESTS.map((r) => ({ value: String(r), label: r < 60 ? `${r}s` : `${r / 60}m` }))} />
          </div>
        )}
      </div>
    </div>
  );
}

function AddExercise({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (x: { name: string; muscle: string; kind: ExerciseKind }) => void }) {
  const all = useCatalogue();
  const save = useStore((s) => s.saveCustomExercise);
  const [q, setQ] = useState('');
  const [making, setMaking] = useState(false);
  const [form, setForm] = useState({ name: '', muscle: '', category: 'strength' as ExerciseKind, equipment: '' });
  const list = all.filter((x) => !q.trim() || `${x.name} ${x.muscle}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Sheet open={open} onClose={() => { setMaking(false); onClose(); }} title={making ? 'Create an exercise' : 'Add exercise'}>
      {making ? (
        <div className="space-y-2.5">
          <input className="field" placeholder="Name, e.g. Sandbag carry" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-label="Exercise name" maxLength={50} />
          <input className="field" placeholder="Muscles worked, e.g. Legs, core" value={form.muscle} onChange={(e) => setForm({ ...form, muscle: e.target.value })} aria-label="Muscles" maxLength={50} />
          <input className="field" placeholder="Equipment, e.g. Sandbag (optional)" value={form.equipment} onChange={(e) => setForm({ ...form, equipment: e.target.value })} aria-label="Equipment" maxLength={50} />
          <Segmented<ExerciseKind> full value={form.category} onChange={(v) => setForm({ ...form, category: v })} options={[{ value: 'strength', label: 'Sets & reps' }, { value: 'time', label: 'Timed' }, { value: 'cardio', label: 'Time & distance' }]} />
          <button disabled={form.name.trim().length < 2} onClick={() => { const c = save(form); toast(`${c.name} saved to your exercises`); onPick({ name: c.name, muscle: c.muscle, kind: c.category }); setMaking(false); setForm({ name: '', muscle: '', category: 'strength', equipment: '' }); }} className="btn-primary w-full">Save and add</button>
        </div>
      ) : (
        <>
          <div className="relative"><Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-dim" /><input className="field !pl-11" placeholder="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search exercises" /></div>
          <button onClick={() => { setMaking(true); setForm((f) => ({ ...f, name: q })); }} className="mt-2 w-full rounded-2xl bg-accent/10 py-3 text-sm font-semibold text-accent">+ Create your own exercise{q ? ` “${q}”` : ''}</button>
          <div className="mt-2 max-h-[50dvh] divide-y divide-line overflow-y-auto">
            {list.map((x) => (
              <button key={x.name} onClick={() => onPick(x)} className="flex w-full items-center justify-between gap-2 px-1 py-3 text-left">
                <span><span className="block font-semibold">{x.name}{x.custom && <span className="ml-1.5 text-xs font-normal text-accent">yours</span>}</span><span className="text-xs text-silver">{x.muscle} · {CATEGORY_LABEL[x.kind]}</span></span>
                <Plus size={18} className="text-accent" />
              </button>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}

/** Per-exercise timers live outside React, so they keep exact time while you move between exercises
 * or the phone sleeps (they're worked out from the clock, not counted tick by tick). */
const timers = new Map<string, { total: number; spent: number; startedAt?: number; rang?: boolean }>();

/** Top-right timer on each exercise: a countdown for timed moves (planks, holds), a stopwatch otherwise. */
function ExerciseTimer({ k, seconds }: { k: string; seconds: number | null }) {
  const [, tick] = useState(0);
  const [open, setOpen] = useState(false);
  const t = timers.get(k) ?? { total: seconds ?? 0, spent: 0 };
  if (!timers.has(k)) timers.set(k, t);
  if (seconds != null && !t.startedAt && t.spent === 0 && t.total !== seconds) t.total = seconds;
  const running = t.startedAt != null;
  useEffect(() => { if (!running) return; const i = setInterval(() => tick((n) => n + 1), 250); return () => clearInterval(i); }, [running]);
  const used = t.spent + (t.startedAt ? (Date.now() - t.startedAt) / 1000 : 0);
  const countdown = seconds != null;
  const left = Math.max(0, Math.ceil(t.total - used));
  if (countdown && running && left === 0 && !t.rang) {
    t.rang = true; t.spent = t.total; t.startedAt = undefined;
    try { navigator.vibrate?.([200, 100, 200]); } catch { /* none */ }
    try { const a = new AudioContext(); const o = a.createOscillator(); o.frequency.value = 880; o.connect(a.destination); o.start(); setTimeout(() => { o.stop(); void a.close(); }, 350); } catch { /* none */ }
    toast('Time’s up');
  }
  const shown = countdown ? left : Math.floor(used);
  const toggle = () => { haptic(); if (running) { t.spent = used; t.startedAt = undefined; } else { if (countdown && left === 0) { t.spent = 0; t.rang = false; } t.startedAt = Date.now(); } setOpen(true); tick((n) => n + 1); };
  const adjust = (d: number) => { haptic(); if (countdown) { t.total += d; t.rang = false; } else t.spent = Math.max(0, t.spent - d); tick((n) => n + 1); };
  const reset = () => { haptic(); t.spent = 0; t.startedAt = undefined; t.rang = false; if (seconds != null) t.total = seconds; tick((n) => n + 1); };
  return (
    <div className="relative shrink-0">
      <button onClick={toggle} aria-label={`${countdown ? 'Countdown' : 'Stopwatch'} ${clock(shown)}, ${running ? 'pause' : 'start'}`} className={cx('num flex h-9 items-center gap-1.5 rounded-full px-3 text-[15px] font-bold tabular-nums', running ? 'bg-accent text-white' : countdown && left === 0 ? 'bg-danger/15 text-danger' : 'bg-raised')}>
        {running ? <Pause size={13} /> : <Timer size={14} />} {clock(shown).padStart(5, '0')}
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-20 flex gap-1 rounded-2xl bg-surface p-1.5" style={{ boxShadow: 'var(--shadow)' }}>
          {countdown && <button onClick={() => adjust(15)} className="chip !h-8 !px-2.5 text-[13px]">+15s</button>}
          {countdown && <button onClick={() => adjust(30)} className="chip !h-8 !px-2.5 text-[13px]">+30s</button>}
          <button onClick={reset} className="chip !h-8 !px-2.5 text-[13px]">Reset</button>
          <button onClick={() => setOpen(false)} className="chip !h-8 !px-2.5 text-[13px]" aria-label="Hide timer controls">✕</button>
        </div>
      )}
    </div>
  );
}
