import { MILE_KM, useUnits } from '@/lib/useUnits';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, Play, TrendingUp, X } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { Segmented, Sheet, cx, fmt } from '@/components/ui';
import { haptic, toast } from '@/components/fx';
import { addDays, formatDay, todayKey } from '@/lib/dates';
import { isOpen, isWorkout, missed, nextFreeDay, weeklyDates, type ScheduledWorkout } from '@/lib/schedule';
import type { Routine } from '@/lib/exercise';
import { cardioSeries, chartable, muscleWeeks, strengthSeries, weeklyCount } from '@/lib/workoutStats';

const day = (d: string) => (d === todayKey() ? 'Today' : d === addDays(todayKey(), 1) ? 'Tomorrow' : formatDay(d, { weekday: 'short', day: 'numeric', month: 'short' }));

/**
 * Planned workouts: today's, the next week, and any that were missed — offered kindly to move to the next
 * free day, never counted against anyone.
 */
export function WorkoutPlanner({ onStartRoutine }: { onStartRoutine: (r: Routine) => void }) {
  const nav = useNavigate();
  const list = useStore((s) => s.scheduledWorkouts);
  const routines = useStore((s) => s.routines);
  const schedule = useStore((s) => s.scheduleWorkout);
  const remove = useStore((s) => s.removeScheduledWorkout);
  const [adding, setAdding] = useState(false);
  const today = todayKey();
  const upcoming = list.filter((w) => isWorkout(w) && isOpen(w) && w.date >= today && w.date <= addDays(today, 7)).sort((a, b) => a.date.localeCompare(b.date));
  const late = missed(list, today);
  const lastMissed = late[late.length - 1];
  const open = (w: ScheduledWorkout) => {
    haptic();
    const r = w.routineId ? routines.find((x) => x.id === w.routineId) : undefined;
    if (r) onStartRoutine(r);
    else if (w.workoutId) nav(`/train?lib=${w.workoutId}`);
    else if (w.exercises?.length) nav(`/workout?planned=${w.id}`);
    else nav('/train');
  };
  return (
    <section className="mb-5 space-y-2" aria-label="My workout plan" data-testid="workout-planner">
      {lastMissed && (
        <div className="card p-4" data-testid="missed-workout">
          <p className="text-[15px]">No worries — <b>{lastMissed.name}</b> was planned for {day(lastMissed.date)}. Want to do it another day?</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button onClick={() => { const d = nextFreeDay(list, today); schedule({ ...lastMissed, date: d }); haptic(); toast(`Moved to ${day(d)}`); }} className="btn-primary !h-10 text-sm">Move to {day(nextFreeDay(list, today))}</button>
            <button onClick={() => { remove(lastMissed.id); haptic(); }} className="btn-ghost !h-10 text-sm">Skip it</button>
          </div>
          {late.length > 1 && <p className="mt-2 text-xs text-silver">{late.length - 1} more from the last two weeks — no need to catch up on all of them.</p>}
        </div>
      )}
      <div className="card p-4">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-2 font-semibold"><CalendarDays size={16} /> My plan</p>
          <button onClick={() => setAdding(true)} className="text-sm font-semibold text-accent">+ Plan a workout</button>
        </div>
        {upcoming.length === 0 ? <p className="mt-2 text-sm text-silver">Nothing planned this week. Plan one from your routines here, or from any workout in the library.</p> : (
          <ul className="mt-2 divide-y divide-line">
            {upcoming.map((w) => (
              <li key={w.id} className="flex items-center gap-2 py-2">
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{w.name}</span><span className="text-[13px] text-silver">{day(w.date)}{w.minutes ? ` · ${w.minutes} min` : ''}</span></span>
                {w.date === today && <button onClick={() => open(w)} className="chip !h-9 chip-on"><Play size={14} /> Start</button>}
                <button onClick={() => { remove(w.id); haptic(); }} aria-label={`Remove ${w.name} on ${day(w.date)}`} className="grid h-8 w-8 place-items-center rounded-full bg-raised"><X size={14} /></button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <PlanRoutineSheet open={adding} onClose={() => setAdding(false)} />
    </section>
  );
}

/** Put one of my routines on a day, optionally every week. */
function PlanRoutineSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const nav = useNavigate();
  const routines = useStore((s) => s.routines);
  const schedule = useStore((s) => s.scheduleWorkout);
  const [id, setId] = useState('');
  const [date, setDate] = useState(todayKey());
  const [weeks, setWeeks] = useState(1);
  const r = routines.find((x) => x.id === id) ?? routines[0];
  return (
    <Sheet open={open} onClose={onClose} title="Plan a workout">
      {routines.length === 0 ? (
        <div className="space-y-3 pb-2">
          <p className="text-[15px] text-silver">Save a workout first — build your own, or pick one from the library and tap Save. Library workouts can also be planned straight from their page.</p>
          <button onClick={() => { onClose(); nav('/train'); }} className="btn-primary w-full">Browse workouts</button>
        </div>
      ) : (
        <div className="space-y-3 pb-2">
          <label className="block text-sm font-semibold">Workout
            <select value={r?.id} onChange={(e) => setId(e.target.value)} className="field mt-1" aria-label="Which workout">{routines.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          </label>
          <label className="block text-sm font-semibold">Day <input type="date" value={date} min={todayKey()} onChange={(e) => setDate(e.target.value)} className="field mt-1" aria-label="Day" /></label>
          <label className="block text-sm font-semibold">Repeat every week for
            <select value={weeks} onChange={(e) => setWeeks(Number(e.target.value))} className="field mt-1" aria-label="Weeks">{[1, 2, 3, 4, 6, 8, 12].map((w) => <option key={w} value={w}>{w === 1 ? 'just this day' : `${w} weeks`}</option>)}</select>
          </label>
          <button onClick={() => { if (!r) return; for (const d of weeklyDates(date, weeks)) schedule({ date: d, name: r.name, routineId: r.id }); haptic(); toast(weeks > 1 ? `Planned for ${weeks} weeks` : 'Planned'); onClose(); }} className="btn-primary w-full">Add to my plan</button>
        </div>
      )}
    </Sheet>
  );
}

/** A small line chart in the app's style: accent line, dashed guides, tap a point for its value. */
function Line({ pts, label, invert = false }: { pts: { date: string; v: number }[]; label: (v: number) => string; invert?: boolean }) {
  const [active, setActive] = useState<number | null>(null);
  const W = 320, H = 140, P = 12;
  const vals = pts.map((p) => p.v);
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const pad = (hi - lo) * 0.15 || 1;
  const x = (i: number) => P + (pts.length < 2 ? (W - 2 * P) / 2 : (i / (pts.length - 1)) * (W - 2 * P));
  const y = (v: number) => { const t = (v - (lo - pad)) / (hi - lo + 2 * pad); return P + (invert ? t : 1 - t) * (H - 2 * P); };
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const a = active != null ? pts[active] : null;
  return (
    <div className="relative">
      {a && <div className="num pointer-events-none absolute z-10 -translate-x-1/2 rounded-xl bg-primary px-2.5 py-1.5 text-center text-xs font-bold text-on-primary" style={{ left: `${(x(active!) / W) * 100}%`, top: 0 }}>{label(a.v)}<span className="block text-[12px] font-medium opacity-70">{formatDay(a.date, { day: 'numeric', month: 'short' })}</span></div>}
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" onMouseLeave={() => setActive(null)} role="img" aria-label="Progress chart">
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={P} x2={W - P} y1={P + f * (H - 2 * P)} y2={P + f * (H - 2 * P)} stroke="rgb(var(--line))" strokeDasharray="3 4" />)}
        <path d={d} fill="none" stroke="rgb(var(--accent))" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
        {pts.map((p, i) => (
          <g key={i} onClick={() => { haptic(); setActive(i); }} onMouseEnter={() => setActive(i)} className="cursor-pointer">
            <circle cx={x(i)} cy={y(p.v)} r={14} fill="transparent" />
            <circle cx={x(i)} cy={y(p.v)} r={active === i ? 5.5 : 3.5} fill="rgb(var(--surface))" stroke="rgb(var(--accent))" strokeWidth="2.2" />
          </g>
        ))}
      </svg>
    </div>
  );
}

const paceIn = (d: string) => (secPerKm: number) => { const s = Math.round(d === 'mi' ? secPerKm * MILE_KM : secPerKm); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} /${d}`; };

/** Progress from history: strength (estimated 1-rep max) or cardio pace per exercise, sets per muscle group, weekly consistency. */
export function ExerciseProgress() {
  const { w, d, load, dist } = useUnits(), paceText = paceIn(d);
  const logs = useStore((s) => s.workoutLogs);
  const options = useMemo(() => chartable(logs), [logs]);
  const [pick, setPick] = useState('');
  const [view, setView] = useState<'exercise' | 'muscles'>('exercise');
  const cur = options.find((o) => o.name === pick) ?? options[0];
  const strength = useMemo(() => (cur?.kind === 'strength' ? strengthSeries(logs, cur.name) : []), [logs, cur]);
  const cardio = useMemo(() => (cur?.kind === 'cardio' ? cardioSeries(logs, cur.name) : []), [logs, cur]);
  const muscles = useMemo(() => muscleWeeks(logs, 6), [logs]);
  const weeks = useMemo(() => weeklyCount(logs, 8), [logs]);
  const maxSets = Math.max(1, ...muscles.rows.flatMap((r) => r.sets));
  return (
    <section className="card mb-3 p-4" data-testid="exercise-progress">
      <p className="flex items-center gap-2 font-semibold"><TrendingUp size={16} className="text-accent" /> Progress</p>
      <div className="mt-2"><Segmented full value={view} onChange={setView} options={[{ value: 'exercise', label: 'By exercise' }, { value: 'muscles', label: 'Muscles & weeks' }]} /></div>
      {view === 'exercise' ? (
        !cur ? <p className="mt-3 text-sm text-silver">Log weights and reps (or cardio time and distance) and your progress chart shows here.</p> : (
          <div className="mt-3">
            <select value={cur.name} onChange={(e) => setPick(e.target.value)} className="field" aria-label="Exercise to chart">{options.map((o) => <option key={o.name} value={o.name}>{o.name} ({o.count})</option>)}</select>
            {cur.kind === 'strength' && strength.length > 0 && (
              <div className="mt-3">
                <Line pts={strength.map((p) => ({ date: p.date, v: load(p.e1rm)! }))} label={(v) => `~${fmt(v, 1)} ${w} 1RM`} />
                <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-2xl bg-raised py-2"><p className="num font-extrabold">{fmt(load(Math.max(...strength.map((p) => p.e1rm)))!, 1)} {w}</p><p className="text-[12px] text-silver">best est. 1RM</p></div>
                  <div className="rounded-2xl bg-raised py-2"><p className="num font-extrabold">{load(strength.at(-1)!.kg)} {w} × {strength.at(-1)!.reps}</p><p className="text-[12px] text-silver">last best set</p></div>
                  <div className="rounded-2xl bg-raised py-2"><p className="num font-extrabold">{fmt(load(strength.at(-1)!.volume)!)} {w}</p><p className="text-[12px] text-silver">last volume</p></div>
                </div>
                <p className="mt-2 text-xs text-dim">1RM is estimated from your best set each time (Epley formula). Warm-up and assisted sets aren’t counted.</p>
              </div>
            )}
            {cur.kind === 'cardio' && cardio.length > 0 && (
              <div className="mt-3">
                <Line pts={cardio.map((p) => ({ date: p.date, v: p.secPerKm }))} label={paceText} invert />
                <p className="mt-1 text-[13px] text-silver">Pace per {d === 'mi' ? 'mile' : 'km'} — higher on the chart is faster. Last: {paceText(cardio.at(-1)!.secPerKm)} over {fmt(dist(cardio.at(-1)!.km)!, 1)} {d}.</p>
              </div>
            )}
          </div>
        )
      ) : (
        <div className="mt-3">
          <p className="text-[13px] font-semibold">Workouts per week</p>
          <div className="mt-1 flex h-16 items-end gap-1.5" role="img" aria-label={`Workouts per week, last 8 weeks: ${weeks.join(', ')}`}>
            {weeks.map((n, i) => <div key={i} className="flex flex-1 flex-col items-center gap-1"><div className={cx('w-full rounded-md', n ? 'bg-accent' : 'bg-raised')} style={{ height: `${Math.max(6, (n / Math.max(1, ...weeks)) * 48)}px` }} /><span className="num text-[12px] text-silver">{n}</span></div>)}
          </div>
          <p className="mt-3 text-[13px] font-semibold">Working sets per muscle group (last 6 weeks)</p>
          {muscles.rows.length === 0 ? <p className="text-sm text-silver">Nothing logged in the last 6 weeks.</p> : (
            <table className="mt-1 w-full text-[13px]">
              <thead><tr className="text-left text-[12px] text-dim"><th className="font-semibold">Muscle</th>{muscles.weeks.map((w) => <th key={w} className="text-center font-semibold">{formatDay(w, { day: 'numeric', month: 'numeric' })}</th>)}</tr></thead>
              <tbody>{muscles.rows.slice(0, 12).map((r) => (
                <tr key={r.muscle}><td className="py-0.5 pr-2">{r.muscle}</td>{r.sets.map((n, i) => <td key={i} className="py-0.5 text-center"><span className="num inline-block min-w-[1.6rem] rounded-md px-1" style={{ background: n ? `rgb(var(--accent) / ${0.12 + 0.6 * (n / maxSets)})` : undefined, color: n / maxSets > 0.6 ? 'white' : undefined }}>{n || '·'}</span></td>)}</tr>
              ))}</tbody>
            </table>
          )}
          <p className="mt-2 text-xs text-dim">Counts sets you ticked as done, by each exercise’s main muscle. Warm-ups don’t count; a left + right pair counts once.</p>
        </div>
      )}
    </section>
  );
}
