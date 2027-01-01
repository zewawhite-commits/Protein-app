import { useEffect, useMemo, useRef, useState } from 'react';
import { MoveDemo } from './MoveDemo';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Bookmark, CalendarDays, ChevronRight, Clock, Dumbbell, Flame, Lock, Play, RefreshCw, Timer } from 'lucide-react';
import { SearchAndFilter, type FilterGroup } from '@/components/FilterMenu';
import { useStore } from '@/store/useStore';
import { useHasTier } from '@/lib/perks';
import { getJson as readJson, rowsOf } from '@/lib/getJson';
import { LoadError, Segmented, Sheet, cx, fmt } from '@/components/ui';
import { haptic, toast } from '@/components/fx';
import { HeartButton } from '@/components/HeartButton';
import { easier, minutesOf, shorten, toActive, type PlanRow } from '@/lib/adaptWorkout';
import { metKcal, totalSeconds } from '@/lib/workoutTimeline';
import { clock } from '@/lib/liveWorkout';
import { todayKey } from '@/lib/dates';
import { weeklyDates } from '@/lib/schedule';

export const GOALS: [string, string][] = [['', 'Any goal'], ['strength', 'Strength'], ['muscle', 'Build muscle'], ['fat_loss', 'Fat burn'], ['endurance', 'Endurance'], ['hiit', 'HIIT'], ['mobility', 'Mobility & stretch']];
export const PLACES: [string, string][] = [['', 'Anywhere'], ['home_bodyweight', 'Home, no equipment'], ['home_equipment', 'Home with equipment'], ['gym', 'Gym'], ['outdoor', 'Outdoors']];
const LEVELS: [string, string][] = [['', 'Any level'], ['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['expert', 'Advanced']];
const FOCI: [string, string][] = [['', 'Whole body or part'], ['full_body', 'Full body'], ['upper', 'Upper body'], ['lower', 'Lower body'], ['push', 'Push'], ['pull', 'Pull'], ['core', 'Core']];
/** What someone has. Only workouts that need nothing else are shown; the names are the library's own. */
const KIT: [string, string][] = [['dumbbell', 'Dumbbells'], ['bands', 'Bands'], ['kettlebells', 'Kettlebell'], ['barbell', 'Barbell'], ['exercise ball', 'Exercise ball'], ['medicine ball', 'Medicine ball'], ['foam roll', 'Foam roller'], ['pull-up bar', 'Pull-up bar'], ['dip bars', 'Dip bars'], ['cable', 'Cable machine'], ['machine', 'Gym machines'], ['e-z curl bar', 'EZ bar']];
const TIMES: [string, string][] = [['', 'Any length'], ['10-15', '10–15 min'], ['20-30', '20–30 min'], ['35-45', '35–45 min'], ['50-60', '50–60 min']];
export const label = (list: [string, string][], v: string) => list.find(([k]) => k === v)?.[1] ?? v;
const LEVEL_NAME: Record<string, string> = { beginner: 'Beginner', intermediate: 'Intermediate', expert: 'Advanced' };
const BLOCK: Record<string, string> = { warm_up: 'Warm-up', main: 'Main workout', cool_down: 'Cool-down' };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export interface LibCard {
  id: number; name: string; description: string; goal: string; level: string; place: string; focus: string;
  duration_minutes: number; exact_seconds: number; equipment: string[]; is_plus: boolean; est_kcal: number;
}
interface LibRow extends PlanRow { variation: string | null; level: string; instructions?: string[]; secondary_muscles: string[]; tempo: string | null }
interface LibDetail extends LibCard { exact_timer_seconds: number; exercise_count: number; locked: boolean; exercises: LibRow[]; message?: string }

/** Headers that tell the server who is asking (for Plus), without failing when offline or signed out. */
async function who(): Promise<Record<string, string>> {
  try { const { aiHeaders } = await import('@/lib/premium'); return await aiHeaders(); } catch { return {}; }
}
export const getJson = <T,>(url: string, auth = false) => readJson<T>(url, auth ? who : undefined);

/** A photo that disappears (instead of showing a broken box) when it can't load. */
function Img({ src, className, alt = '' }: { src: string; className: string; alt?: string }) {
  const [bad, setBad] = useState(false);
  return bad ? null : <img src={src} alt={alt} loading="lazy" onError={() => setBad(true)} className={className} />;
}

/** Options without the "any" choice (no pick means any), and a single value as a list, for the filter panel. */
const some = (o: [string, string][]) => o.filter(([v]) => v);
const one = (v: string) => (v ? [v] : []);

const favOf = (w: LibCard) => ({ id: `lib-${w.id}`, name: w.name, detail: `${w.duration_minutes} min · ${LEVEL_NAME[w.level]} · ${label(PLACES, w.place)}` });

/** 35,000 ready-made workouts: filter by goal, place, length, level and body part. Free workouts first. */
export function WorkoutLibrary({ extra = [], onOffline }: { extra?: FilterGroup[]; onOffline?: () => void }) {
  const plus = useHasTier('plus');
  const kg = useStore((s) => s.profile?.bodyWeightKg) || 70;
  const [f, setF] = useState({ goal: '', place: '', time: '', level: '', focus: '', kit: [] as string[], q: '' });
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [list, setList] = useState<LibCard[] | null>(null);
  const [more, setMore] = useState(false);
  const [err, setErr] = useState(false);
  const [turn, setTurn] = useState(0);
  const [params] = useSearchParams();
  // ?lib=<id> opens that workout (e.g. from a planned workout).
  const [open, setOpen] = useState<number | null>(() => Number(params.get('lib')) || null);
  const [busy, setBusy] = useState(true);
  const seq = useRef(0);
  useEffect(() => { const t = setTimeout(() => setF((x) => (x.q === q ? x : { ...x, q })), 350); return () => clearTimeout(t); }, [q]);
  useEffect(() => setPage(1), [f]);
  useEffect(() => {
    const n = ++seq.current;
    const [min, max] = f.time ? f.time.split('-') : ['', ''];
    const p = new URLSearchParams({ page: String(page), size: '20', kg: String(kg) });
    for (const [k, v] of Object.entries({ goal: f.goal, place: f.place, level: f.level, focus: f.focus, have: f.kit.join(','), uses: f.kit.length ? '1' : '', q: f.q, min, max })) if (v) p.set(k, v);
    setErr(false); setBusy(true);
    getJson<{ workouts: LibCard[]; hasMore: boolean }>(`/api/workouts?${p}`)
      .finally(() => { if (n === seq.current) setBusy(false); })
      .then((d) => { if (n !== seq.current) return; const got = rowsOf<LibCard>(d?.workouts); setList((l) => (page === 1 ? got : [...(l ?? []), ...got])); setMore(!!d.hasMore); })
      .catch(() => { if (n === seq.current) { setErr(true); if (page === 1) setList([]); } });
  }, [f, page, kg, turn]);
  const pick = (k: Exclude<keyof typeof f, 'kit'>) => (v: string[]) => setF((x) => ({ ...x, [k]: v[0] ?? '' }));
  return (
    <section aria-label="Workout library" className="space-y-3" data-testid="workout-library">
      <SearchAndFilter q={q} setQ={setQ} placeholder="Search workouts" label="Search workouts" title="Filter workouts" quick={[['Goal', 'strength'], ['Goal', 'fat_loss'], ['Where', 'home_bodyweight'], ['Length', '10-15'], ['Level', 'beginner'], ['Goal', 'mobility'], ['Where', 'gym']]} groups={[
        ...extra,
        { title: 'Goal', options: some(GOALS), value: one(f.goal), onChange: pick('goal') },
        { title: 'Body part', options: some(FOCI), value: one(f.focus), onChange: pick('focus') },
        { title: 'Length', options: some(TIMES), value: one(f.time), onChange: pick('time') },
        { title: 'Level', options: some(LEVELS), value: one(f.level), onChange: pick('level') },
        { title: 'Where', options: some(PLACES), value: one(f.place), onChange: pick('place') },
        { title: 'Equipment I have', multi: true, options: KIT, value: f.kit, onChange: (kit) => setF((x) => ({ ...x, kit })), note: 'Workouts that use these and need nothing else.' },
      ]} />
      {err && <div className="card p-4 text-center"><LoadError what="workouts" onRetry={() => setTurn((t) => t + 1)} className="!text-[15px]" />{onOffline && <button onClick={() => { haptic(); onOffline(); }} className="btn-ghost mt-3 w-full !h-12" data-testid="offline-workouts">Show workouts that work offline</button>}</div>}
      {!list && !err && <p className="text-sm text-silver">Loading workouts…</p>}
      <ul className={cx('grid grid-cols-1 gap-2.5 transition-opacity', busy && list && 'opacity-50')} aria-busy={busy}>
        {(list ?? []).map((w) => (
          <li key={w.id} className="card flex items-center pr-1.5">
            <button onClick={() => { haptic(); setOpen(w.id); }} className="flex min-w-0 flex-1 items-center gap-3 p-3 pr-1 text-left transition active:scale-[.99]">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-accent/10 text-accent"><Dumbbell size={22} /></span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5"><span className="min-w-0 truncate text-[17px] font-bold">{w.name}</span>{w.is_plus && <span className="shrink-0 rounded-full bg-accent/10 px-2 py-0.5 text-[12px] font-bold text-accent">{plus ? 'PLUS' : <span className="flex items-center gap-1"><Lock size={10} /> PLUS</span>}</span>}</span>
                <span className="block text-[13px] text-silver">{w.duration_minutes} min · {LEVEL_NAME[w.level]} · {label(PLACES, w.place)}</span>
                <span className="block text-[13px] text-silver">{label(GOALS, w.goal)} · about {fmt(w.est_kcal)} kcal</span>
              </span>
            </button>
            <HeartButton w={favOf(w)} />
          </li>
        ))}
      </ul>
      {list && !list.length && !err && <p className="text-sm text-silver">No workouts match. Try fewer filters.</p>}
      {more && <button onClick={() => setPage((p) => p + 1)} className="btn-ghost w-full">Show more workouts</button>}
      <p className="px-1 text-xs text-dim">Calories are estimates for {fmt(kg)} kg from standard MET values (Compendium of Physical Activities).</p>
      <LibraryWorkoutSheet id={open} onClose={() => setOpen(null)} />
    </section>
  );
}

type Mode = 'plan' | 'short' | 'easy';

/** One library workout: the exact plan, shorter or easier versions, swaps for missing equipment, schedule, start. */
export function LibraryWorkoutSheet({ id, onClose }: { id: number | null; onClose: () => void }) {
  const nav = useNavigate();
  const kg = useStore((s) => s.profile?.bodyWeightKg) || 70;
  const active = useStore((s) => s.activeWorkout);
  const setActive = useStore((s) => s.setActiveWorkout);
  const saveRoutine = useStore((s) => s.saveRoutine);
  const schedule = useStore((s) => s.scheduleWorkout);
  const [d, setD] = useState<LibDetail | null>(null);
  const [err, setErr] = useState(false);
  const [turn, setTurn] = useState(0);
  const [mode, setMode] = useState<Mode>('plan');
  const [minutes, setMinutes] = useState(0);
  const [swapped, setSwapped] = useState<Record<number, LibRow>>({});
  const [swapping, setSwapping] = useState(false);
  const [guided, setGuided] = useState(true);
  const [planOpen, setPlanOpen] = useState(false);
  const [day, setDay] = useState(todayKey());
  const [weeks, setWeeks] = useState(1);
  const [info, setInfo] = useState<number | null>(null);
  useEffect(() => {
    setD(null); setErr(false); setMode('plan'); setSwapped({}); setPlanOpen(false);
    if (id == null) return;
    let live = true;
    getJson<LibDetail>(`/api/workouts?id=${id}&kg=${kg}`, true).then((x) => { if (!Array.isArray(x?.exercises) && !x?.locked) throw new Error('Not a workout'); if (!live) return; setD(x); setMinutes(Math.max(10, Math.round(x.exact_timer_seconds / 60) - 10)); }).catch(() => live && setErr(true));
    return () => { live = false; };
  }, [id, kg, turn]);
  const rows: LibRow[] = useMemo(() => {
    if (!d || d.locked) return d?.exercises ?? [];
    const base = d.exercises.map((r) => swapped[r.position] ?? r);
    return (mode === 'short' ? shorten(base, minutes) : mode === 'easy' ? easier(base) : base) as LibRow[];
  }, [d, mode, minutes, swapped]);
  if (id == null) return null;
  const secs = d && !d.locked ? totalSeconds(rows) : d?.exact_timer_seconds ?? 0;
  const kcal = d && !d.locked ? rows.reduce((a, r) => a + metKcal(r.met, kg, (r.work_seconds * r.sets) / 60), 0) : d?.est_kcal ?? 0;
  const groupSize = new Map<number, number>();
  rows.forEach((r) => groupSize.set(r.group_no, (groupSize.get(r.group_no) ?? 0) + 1));
  const letters = new Map<number, string>();
  for (const [g, n] of groupSize) if (n > 1) letters.set(g, String.fromCharCode(65 + letters.size));
  const name = d ? `${d.name}${mode === 'short' ? ` (${minutesOf(rows)} min)` : mode === 'easy' ? ' (easier)' : ''}` : '';

  const start = () => {
    if (!d) return;
    if (active && !confirm('You have a workout in progress. Replace it with this one?')) return;
    haptic([10, 30, 10]);
    const w = toActive(name, d.id, rows);
    setActive(guided ? w : { ...w, guide: undefined });
    onClose(); nav('/workout');
  };
  const save = () => {
    if (!d) return;
    haptic();
    saveRoutine({ name, exercises: rows.map((r) => ({
      name: r.name, sets: r.sets, reps: r.tracking === 'time' || r.tracking === 'hold' ? `${r.work_seconds}s` : r.tracking === 'distance_time' ? `${Math.round(r.work_seconds / 60)} min` : String(r.reps ?? 10),
      muscle: cap(r.primary_muscles[0] ?? ''), rest: r.rest_seconds, block: r.block as 'main', ...(letters.has(r.group_no) ? { group: letters.get(r.group_no) } : {}),
      kind: r.tracking === 'distance_time' ? 'cardio' as const : r.tracking === 'time' || r.tracking === 'hold' ? 'time' as const : 'strength' as const, exerciseId: r.exercise_id, met: r.met,
    })) });
    toast('Saved to My workouts. Edit, copy or reorder it there.');
  };
  const plan = () => {
    if (!d) return;
    for (const date of weeklyDates(day, weeks)) schedule({ date, name, workoutId: d.id, minutes: Math.round(secs / 60) });
    haptic(); toast(weeks > 1 ? `Planned for ${weeks} weeks` : 'Planned'); setPlanOpen(false);
  };
  // No equipment today: swap each move that needs kit for a bodyweight one that works the same muscles.
  const noKit = async () => {
    if (!d) return;
    setSwapping(true);
    const next: Record<number, LibRow> = { ...swapped };
    let n = 0;
    for (const r of d.exercises) {
      if (!r.equipment || r.equipment === 'body only') continue;
      try {
        const a = await getJson<{ alternatives: (LibRow & { id: number })[] }>(`/api/workouts?alternatives=${r.exercise_id}&have=body%20only`);
        const fam = (t: string) => (t === 'time' || t === 'hold' ? 't' : t === 'distance_time' ? 'c' : 'r');
        const alt = a.alternatives.find((x) => fam(x.tracking) === fam(r.tracking)) ?? a.alternatives[0];
        if (alt) { next[r.position] = { ...r, ...alt, exercise_id: alt.id, name: alt.name, equipment: alt.equipment, met: alt.met, primary_muscles: alt.primary_muscles, tracking: alt.tracking }; n++; }
      } catch { /* keep it */ }
    }
    setSwapped(next); setSwapping(false);
    toast(n ? `Swapped ${n} exercise${n === 1 ? '' : 's'} for no-equipment ones` : 'Nothing to swap — this workout needs no equipment, or none was found');
  };

  return (
    <>
      <Sheet open onClose={onClose} title={d?.name ?? 'Workout'}>
        {err && <LoadError what="this workout" onRetry={() => setTurn((t) => t + 1)} />}
        {!d && !err && <p className="text-sm text-silver">Loading…</p>}
        {d && (
          <div data-testid="library-workout">
            <p className="text-[15px] text-silver">{d.description}</p>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="card py-2.5"><p className="num text-[17px] font-extrabold" data-testid="exact-time">{clock(secs)}</p><p className="flex items-center justify-center gap-1 text-[13px] text-silver"><Clock size={12} /> exact time</p></div>
              <div className="card py-2.5"><p className="num text-[17px] font-extrabold">{fmt(kcal)}</p><p className="flex items-center justify-center gap-1 text-[13px] text-silver"><Flame size={12} /> kcal est.</p></div>
              <div className="card py-2.5"><p className="num text-[17px] font-extrabold">{d.exercise_count}</p><p className="text-[13px] text-silver">exercises</p></div>
            </div>
            <p className="mt-2 text-[13px] text-silver">{LEVEL_NAME[d.level]} · {label(PLACES, d.place)} · {label(GOALS, d.goal)}{d.equipment.length ? ` · ${d.equipment.map(cap).join(', ')}` : ''}</p>
            {d.locked ? (
              <div className="mt-4 rounded-2xl bg-accent/10 p-4">
                <p className="flex items-center gap-2 font-semibold"><Lock size={16} /> {d.message}</p>
                <button onClick={() => { onClose(); nav('/premium'); }} className="btn-primary mt-3 w-full">See Plus</button>
              </div>
            ) : (
              <>
                <div className="mt-4"><Segmented<Mode> full value={mode} onChange={(v) => { haptic(); setMode(v); }} options={[{ value: 'plan', label: 'As planned' }, { value: 'short', label: 'Less time' }, { value: 'easy', label: 'Easier' }]} /></div>
                {mode === 'short' && (
                  <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Minutes I have">
                    {[10, 15, 20, 25, 30, 40, 45].filter((m) => m * 60 < d.exact_timer_seconds).map((m) => <button key={m} aria-pressed={minutes === m} onClick={() => setMinutes(m)} className={cx('chip !h-9', minutes === m && 'chip-on')}>{m} min</button>)}
                  </div>
                )}
                {mode !== 'plan' && <p className="mt-2 text-[13px] text-silver">{mode === 'short' ? 'Fewer sets and shorter rests first, then the last exercises go. The warm-up and main lifts stay.' : 'One set fewer, fewer reps and 30 s more rest on the main part.'}</p>}
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button onClick={noKit} disabled={swapping} className="chip !h-10 justify-center"><RefreshCw size={14} /> {swapping ? 'Finding swaps…' : 'No equipment today'}</button>
                  <button onClick={() => setPlanOpen((v) => !v)} className="chip !h-10 justify-center"><CalendarDays size={14} /> Plan for a day</button>
                </div>
                {planOpen && (
                  <div className="mt-2 rounded-2xl bg-raised p-3" data-testid="plan-day">
                    <label className="block text-sm font-semibold">Day <input type="date" value={day} min={todayKey()} onChange={(e) => setDay(e.target.value)} className="field mt-1" aria-label="Day to do this workout" /></label>
                    <label className="mt-2 block text-sm font-semibold">Repeat every week for
                      <select value={weeks} onChange={(e) => setWeeks(Number(e.target.value))} className="field mt-1" aria-label="Weeks">{[1, 2, 3, 4, 6, 8, 12].map((w) => <option key={w} value={w}>{w === 1 ? 'just this day' : `${w} weeks`}</option>)}</select>
                    </label>
                    <button onClick={plan} className="btn-primary mt-3 w-full">Add to my plan</button>
                  </div>
                )}
              </>
            )}
            {(['warm_up', 'main', 'cool_down'] as const).map((b) => {
              const part = rows.filter((r) => r.block === b);
              if (!part.length) return null;
              return (
                <section key={b} className="mt-4">
                  <p className="text-[13px] font-bold uppercase tracking-wide text-silver">{BLOCK[b]}</p>
                  <ol className="mt-1 divide-y divide-line">
                    {part.map((r) => (
                      <li key={r.position}>
                        <button onClick={() => setInfo(r.exercise_id)} className="flex w-full items-center gap-3 py-2.5 text-left">
                          <span className={cx('grid h-8 w-8 shrink-0 place-items-center rounded-full text-[13px] font-bold', letters.has(r.group_no) ? 'bg-accent text-white' : 'bg-raised text-silver')}>{letters.get(r.group_no) ?? r.position}</span>
                          {(r.image_url || r.photo_urls?.[0]) ? <Img src={(r.image_url || r.photo_urls![0])!} className="h-12 w-12 shrink-0 rounded-xl object-cover" /> : null}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold">{r.name}{swapped[r.position] ? <span className="ml-1.5 text-xs font-normal text-accent">swapped</span> : null}</span>
                            <span className="block text-[13px] text-silver">
                              {r.tracking === 'distance_time' ? `${Math.round((r.work_seconds * r.sets) / 60)} min` : r.tracking === 'time' || r.tracking === 'hold' ? `${r.sets > 1 ? `${r.sets} × ` : ''}${r.work_seconds} s` : `${r.sets} × ${r.reps ?? '—'} reps`}
                              {r.rest_seconds ? ` · rest ${r.rest_seconds} s` : letters.has(r.group_no) ? ' · straight into the next' : ''}{r.row_tempo ? ` · tempo ${r.row_tempo}` : ''}
                            </span>
                          </span>
                          <ChevronRight size={16} className="shrink-0 text-dim" />
                        </button>
                      </li>
                    ))}
                  </ol>
                </section>
              );
            })}
            {d.locked && <p className="mt-2 text-sm text-silver">+ {d.exercise_count - rows.length} more exercises with Plus.</p>}
            {letters.size > 0 && !d.locked && <p className="mt-2 text-[13px] text-silver">Same letter = superset: one set of each in turn, then rest.</p>}
            {!d.locked && (
              <>
                <label className="mt-4 flex items-center gap-2 text-[15px]"><input type="checkbox" checked={guided} onChange={(e) => setGuided(e.target.checked)} className="h-5 w-5 accent-[var(--accent)]" /> <Timer size={16} /> Follow-along timer (work, rest, next)</label>
                <div className="mt-3 grid grid-cols-[1fr_auto_auto] gap-2">
                  <button onClick={start} className="btn-primary w-full" data-testid="start-library-workout"><Play size={18} /> Start workout</button>
                  <button onClick={save} className="btn-ghost !px-4" aria-label="Save to My workouts"><Bookmark size={18} /> Save</button>
                  <HeartButton w={favOf(d)} className="!h-auto !w-12 bg-raised" />
                </div>
              </>
            )}
            <p className="mt-3 text-xs text-dim">Warm up first. Stop if you feel pain, dizziness or numbness. General fitness information, not medical advice.</p>
          </div>
        )}
      </Sheet>
      <ExerciseInfoSheet id={info} onClose={() => setInfo(null)} />
    </>
  );
}

interface ExInfo { id: number; name: string; variation: string | null; category: string; equipment: string | null; level: string; primary_muscles: string[]; secondary_muscles: string[]; tempo: string | null; instructions: string[]; photo_urls: string[]; image_url: string | null; met: number; met_source?: string; locked: boolean; message?: string; versions: { id: number; name: string; variation: string | null; is_plus: boolean }[]; mechanic: string | null; force: string | null }

/** One exercise from the 5,000: photos, muscles, steps, its other versions (tempo, grip, intervals…). */
export function ExerciseInfoSheet({ id, onClose }: { id: number | null; onClose: () => void }) {
  const nav = useNavigate();
  const [e, setE] = useState<ExInfo | null>(null);
  const [cur, setCur] = useState<number | null>(id);
  useEffect(() => setCur(id), [id]);
  const [err, setErr] = useState(false);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    setE(null); setErr(false);
    if (cur == null) return;
    let live = true;
    getJson<ExInfo>(`/api/workouts?exercise=${cur}`, true).then((x) => { if (!x?.name || !Array.isArray(x.primary_muscles)) throw new Error('Not an exercise'); if (live) setE({ ...x, photo_urls: x.photo_urls ?? [], secondary_muscles: x.secondary_muscles ?? [] }); }).catch(() => live && setErr(true));
    return () => { live = false; };
  }, [cur, turn]);
  if (id == null) return null;
  const photos = e ? [e.image_url, ...e.photo_urls].filter(Boolean) as string[] : [];
  return (
    <Sheet open onClose={onClose} title={e?.name ?? 'Exercise'}>
      {err ? <LoadError what="this exercise" onRetry={() => setTurn((t) => t + 1)} /> : !e ? <p className="text-sm text-silver">Loading…</p> : (
        <div className="space-y-3 text-[15px]" data-testid="exercise-info">
          {photos.length === 2 ? <MoveDemo key={e.id} name={e.name} photos={photos} /> : photos.length > 0 && <div className="-mx-5 flex gap-2 overflow-x-auto px-5 no-scrollbar">{photos.slice(0, 3).map((u) => <Img key={u} src={u} alt={e.name} className="h-40 w-40 shrink-0 rounded-2xl object-cover" />)}</div>}
          <p className="text-silver">{[cap(e.level === 'expert' ? 'advanced' : e.level), e.equipment ? cap(e.equipment) : 'No equipment', e.mechanic && cap(e.mechanic), movementPattern(e)].filter(Boolean).join(' · ')}</p>
          <p><b>Main muscles:</b> {e.primary_muscles.map(cap).join(', ') || '—'}{e.secondary_muscles.length ? <><br /><b>Also works:</b> {e.secondary_muscles.map(cap).join(', ')}</> : null}</p>
          {e.variation && <p className="rounded-2xl bg-raised p-3 text-[14px]"><b>This version:</b> {e.variation}{e.tempo ? ` — tempo ${e.tempo} (seconds down, pause, up, pause)` : ''}</p>}
          <ol className="list-decimal space-y-1.5 pl-5">{e.instructions.map((s, i) => <li key={i}>{s}</li>)}</ol>
          {e.locked && <div className="rounded-2xl bg-accent/10 p-3"><p className="font-semibold">{e.message}</p><button onClick={() => { onClose(); nav('/premium'); }} className="btn-primary mt-2 w-full">See Plus</button></div>}
          {e.versions.length > 0 && (
            <div><p className="font-semibold">Other versions</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">{e.versions.map((v) => <button key={v.id} onClick={() => setCur(v.id)} className="chip !h-8 text-[13px]">{v.variation ?? 'Original'}{v.is_plus ? ' · Plus' : ''}</button>)}</div>
            </div>
          )}
          <p className="text-xs text-dim">Steps and photos: free-exercise-db (public domain). Calories use MET {e.met}{e.met_source ? ` (${e.met_source})` : ''}.</p>
        </div>
      )}
    </Sheet>
  );
}

/** Movement pattern from the exercise's own data (name, force and muscles): squat, hinge, push, pull, carry, rotation, locomotion. */
export function movementPattern(e: { name: string; force: string | null; category: string; primary_muscles: string[] }): string | null {
  const n = e.name.toLowerCase();
  if (e.category === 'cardio') return 'Locomotion';
  if (e.category === 'stretching') return 'Stretch';
  if (/carry|farmer|walk(?!out)/.test(n)) return 'Carry';
  if (/twist|rotation|woodchop|russian/.test(n)) return 'Rotation';
  if (/squat|lunge|step.?up|leg press|split/.test(n)) return 'Squat';
  if (/deadlift|good morning|hip thrust|bridge|swing|hyperextension|back extension/.test(n)) return 'Hinge';
  if (e.force === 'push') return 'Push';
  if (e.force === 'pull') return 'Pull';
  if (e.force === 'static') return 'Hold';
  return null;
}

interface ExCard { id: number; name: string; variation: string | null; category: string; equipment: string | null; level: string; primary_muscles: string[]; photo_urls: string[]; image_url: string | null; is_plus: boolean }
const EX_CATS: [string, string][] = [['', 'Any type'], ['strength', 'Strength'], ['cardio', 'Cardio'], ['stretching', 'Stretching'], ['plyometrics', 'Jumps'], ['powerlifting', 'Powerlifting'], ['olympic weightlifting', 'Olympic lifts'], ['strongman', 'Strongman']];
const MUSCLES = ['', 'chest', 'shoulders', 'triceps', 'biceps', 'forearms', 'lats', 'middle back', 'lower back', 'traps', 'abdominals', 'quadriceps', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors', 'neck'];

/** Search all 5,000 exercises on the server: main movements first, their versions (tempo, grip, intervals) after. */
export function ExerciseSearchAll({ extra = [] }: { extra?: FilterGroup[] }) {
  const [q, setQ] = useState('');
  const [key, setKey] = useState('');
  const [cat, setCat] = useState('');
  const [muscle, setMuscle] = useState('');
  const [originals, setOriginals] = useState(true);
  const [page, setPage] = useState(1);
  const [list, setList] = useState<ExCard[] | null>(null);
  const [more, setMore] = useState(false);
  const [err, setErr] = useState(false);
  const [turn, setTurn] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const seq = useRef(0);
  useEffect(() => { const t = setTimeout(() => setKey(q.trim()), 350); return () => clearTimeout(t); }, [q]);
  useEffect(() => setPage(1), [key, cat, muscle, originals]);
  useEffect(() => {
    const n = ++seq.current;
    const p = new URLSearchParams({ exercises: '1', page: String(page), size: '30' });
    if (key) p.set('q', key); if (cat) p.set('category', cat); if (muscle) p.set('muscle', muscle); if (originals) p.set('originals', '1');
    setErr(false);
    getJson<{ exercises: ExCard[]; hasMore: boolean }>(`/api/workouts?${p}`)
      .then((d) => { if (n !== seq.current) return; const got = rowsOf<ExCard>(d?.exercises); setList((l) => (page === 1 ? got : [...(l ?? []), ...got])); setMore(!!d.hasMore); })
      .catch(() => { if (n === seq.current) { setErr(true); setList([]); } });
  }, [key, cat, muscle, originals, page, turn]);
  return (
    <section aria-label="All exercises" className="space-y-3" data-testid="exercise-search-all">
      <SearchAndFilter q={q} setQ={setQ} placeholder="Search exercises" label="Search all exercises" title="Filter exercises" groups={[
        ...extra,
        { title: 'Type', options: some(EX_CATS), value: one(cat), onChange: (v) => setCat(v[0] ?? '') },
        { title: 'Muscle', options: MUSCLES.filter(Boolean).map((m) => [m, cap(m)] as [string, string]), value: one(muscle), onChange: (v) => setMuscle(v[0] ?? '') },
        { title: 'Show', options: [['versions', 'Versions too (tempo, grip, intervals)']], value: originals ? [] : ['versions'], onChange: (v) => setOriginals(!v.length) },
      ]} />
      {err && <LoadError what="exercises" onRetry={() => setTurn((t) => t + 1)} />}
      {!list && !err && <p className="text-sm text-silver">Loading…</p>}
      <ul className="divide-y divide-line">
        {(list ?? []).map((e) => (
          <li key={e.id}>
            <button onClick={() => { haptic(); setOpen(e.id); }} className="flex w-full items-center gap-3 py-2.5 text-left">
              <span className="grid h-[60px] w-[60px] shrink-0 place-items-center overflow-hidden rounded-2xl bg-raised">{e.image_url || e.photo_urls[0] ? <Img src={(e.image_url || e.photo_urls[0])!} className="h-full w-full object-cover" /> : <Dumbbell size={20} className="text-dim" />}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5"><span className="min-w-0 truncate font-semibold">{e.name}</span>{e.is_plus && <span className="shrink-0 rounded-full bg-accent/10 px-1.5 text-[12px] font-bold text-accent">PLUS</span>}</span>
                <span className="block truncate text-[13px] text-silver">{e.variation ?? (e.primary_muscles.map(cap).join(', ') || cap(e.category))} · {e.equipment ? cap(e.equipment) : 'No equipment'} · {LEVEL_NAME[e.level]}</span>
              </span>
              <ChevronRight size={16} className="shrink-0 text-dim" />
            </button>
          </li>
        ))}
      </ul>
      {list && !list.length && !err && <p className="text-sm text-silver">No exercises match.</p>}
      {more && <button onClick={() => setPage((p) => p + 1)} className="btn-ghost w-full">Show more</button>}
      <ExerciseInfoSheet id={open} onClose={() => setOpen(null)} />
    </section>
  );
}
