import { bodyW, energy, energyNum, energyUnit } from '@/lib/show';
import { useEffect } from 'react';
import { useMemo, useState } from 'react';
import { ArrowRight, Flag, Flame, Minus, Plus } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { addDays, formatDay, fromKey, lastNDays, todayKey, weekOf } from '@/lib/dates';
import { fromKg, round1, sumEntries, toKg } from '@/lib/nutrition';
import { calorieGoal, maintenanceKcal, measuredBurn, steadyWeight, targetFromBurn } from '@/lib/energy';
import { Segmented, Sheet, cx, fmt } from './ui';
import { CountUp, haptic, toast } from './fx';

/** Consecutive days (ending today or yesterday) with at least one food logged. */
export function useLogStreak() {
  const entries = useStore((s) => s.entries);
  return useMemo(() => {
    const days = new Set(entries.map((e) => e.date));
    let d = todayKey();
    if (!days.has(d)) d = addDays(d, -1);
    let n = 0;
    while (days.has(d) && n < 3650) { n++; d = addDays(d, -1); }
    return { streak: n, days };
  }, [entries]);
}

export function WeightAndStreak() {
  const unit = useStore((s) => s.settings.bodyUnit);
  const profile = useStore((s) => s.profile);
  const weights = useStore((s) => s.weights);
  const [open, setOpen] = useState(false);
  const current = weights.length ? weights[weights.length - 1].kg : profile?.bodyWeightKg ?? null;
  const start = profile?.startWeightKg ?? (weights.length ? weights[0].kg : current);
  const [startOpen, setStartOpen] = useState(false);
  const goal = profile?.goalWeightKg;
  const pct = current && start && goal && start !== goal ? Math.max(0, Math.min(1, (start - current) / (start - goal))) : 0;
  const { streak, days } = useLogStreak();
  const gentle = useStore((s) => !!s.settings.gentle);
  const week = weekOf(todayKey());
  const stone = useStore((s) => s.settings.bodyUnit === 'lb' && !!s.settings.stone);

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <div className="card flex flex-col overflow-hidden">
          <div className="flex-1 p-4 text-center">
            <p className="text-sm font-semibold text-silver">Your weight</p>
            <p className={cx('num mt-1 font-extrabold leading-tight', stone ? 'whitespace-nowrap text-[22px]' : 'text-[28px]')}>{!current ? '—' : stone ? bodyW(current) : <><CountUp value={fromKg(current, unit)} digits={1} /> <span className="text-base text-silver">{unit}</span></>}</p>
            {goal ? (
              <>
                <div className="mx-2 mt-2 h-1.5 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-ink" style={{ width: `${pct * 100}%` }} /></div>
                <p className="num mt-1.5 text-sm text-silver">Goal {bodyW(goal, unit)}</p>
              </>
            ) : <p className="mt-2 text-sm text-silver">Set a goal in Goals</p>}
            {current && !weights.length && <p className="mt-1 text-xs text-dim">From your profile — log today’s weight below</p>}
            <button onClick={() => { haptic(); setStartOpen(true); }} className="hit num mt-1 text-[13px] font-semibold text-silver underline decoration-dotted underline-offset-4" data-testid="start-weight">Start {start ? `${bodyW(start, unit)}` : 'not set'} · Edit</button>
          </div>
          <button onClick={() => { haptic(); setOpen(true); }} className="flex h-12 items-center justify-between bg-primary px-4 text-sm font-bold text-on-primary transition active:opacity-90">
            Log weight <ArrowRight size={17} />
          </button>
        </div>
        <div className="card flex flex-col items-center justify-center p-4 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-[rgb(var(--carbs))]/12 text-[rgb(var(--carbs-ink))]"><Flame size={28} fill="currentColor" fillOpacity={0.25} strokeWidth={2.2} /></span>
          <p className="num -mt-1 text-[22px] font-extrabold text-[rgb(var(--carbs-ink))]">{week.filter((d) => days.has(d)).length}<span className="text-base"> of 7</span></p>
          <p className="text-sm font-bold text-[rgb(var(--carbs-ink))]">days this week</p>
          <p className="num mt-0.5 text-xs font-semibold text-dim">{!gentle && streak > 1 ? `${streak}-day streak` : 'Every logged day counts'}</p>
          <div className="mt-2 grid grid-cols-7 gap-1">
            {week.map((d) => (
              <div key={d} className="flex flex-col items-center gap-1">
                <span className="text-[12px] font-semibold text-dim">{fromKey(d).toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
                <span className={cx('h-3.5 w-3.5 rounded-full', days.has(d) ? 'bg-[rgb(var(--carbs))]' : 'bg-raised')} />
              </div>
            ))}
          </div>
        </div>
      </div>
      <LogWeightSheet open={open} onClose={() => setOpen(false)} current={current} />
      <StartWeightSheet open={startOpen} onClose={() => setStartOpen(false)} start={start} />
    </>
  );
}

function LogWeightSheet({ open, onClose, current }: { open: boolean; onClose: () => void; current: number | null }) {
  const unit = useStore((s) => s.settings.bodyUnit);
  const logWeight = useStore((s) => s.logWeight);
  const [value, setValue] = useState('');
  const v = Number((value || (current ? String(round1(fromKg(current, unit))) : '')).replace(',', '.'));
  const [min, max] = unit === 'kg' ? [25, 300] : [55, 660];
  const ok = v >= min && v <= max;
  const step = (d: number) => { haptic(5); setValue(String(round1((ok ? v : current ? fromKg(current, unit) : 70) + d))); };
  return (
    <Sheet open={open} onClose={() => { setValue(''); onClose(); }} title="Log your weight">
      <p className="text-sm text-silver">{formatDay(todayKey(), { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      <div className="mt-4 flex items-center gap-3">
        <button onClick={() => step(-0.1)} className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-raised" aria-label="Less"><Minus size={20} /></button>
        <div className="relative flex-1">
          <input autoFocus inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d.,]/g, ''))} placeholder={current ? String(round1(fromKg(current, unit))) : '70'} className="field !h-20 text-center text-[36px] font-extrabold" />
          <span className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2 text-lg font-semibold text-silver">{unit}</span>
        </div>
        <button onClick={() => step(0.1)} className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-raised" aria-label="More"><Plus size={20} /></button>
      </div>
      <button disabled={!ok} onClick={() => { logWeight(toKg(v, unit)); haptic([10, 30, 10]); toast('Weight logged'); setValue(''); onClose(); }} className="btn-primary mt-5 w-full">Save</button>
      <p className="mt-2 text-xs text-dim">Weigh at the same time each day (e.g. morning, before eating) for the clearest trend.</p>
    </Sheet>
  );
}

type WRange = '90' | '182' | '365' | 'all';

/** Edit the starting weight used for progress towards the goal. */
function StartWeightSheet({ open, onClose, start }: { open: boolean; onClose: () => void; start: number | null }) {
  const unit = useStore((s) => s.settings.bodyUnit);
  const profile = useStore((s) => s.profile);
  const saveProfile = useStore((s) => s.saveProfile);
  const firstLogged = useStore((s) => s.weights[0]?.kg);
  const [v, setV] = useState('');
  useEffect(() => { if (open) setV(start ? String(round1(fromKg(start, unit))) : ''); }, [open, start, unit]);
  const n = Number(v.replace(',', '.'));
  const valid = v.trim() !== '' && n > 0 && toKg(n, unit) >= 20 && toKg(n, unit) <= 400;
  const save = (kg: number | undefined) => {
    if (!profile) return;
    saveProfile({ ...profile, startWeightKg: kg });
    toast(kg == null ? 'Starting weight reset to your first weigh-in' : 'Starting weight saved');
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title="Starting weight">
      <p className="text-[14px] text-silver">Where you started, used to show progress towards your goal. Your logged weights don’t change.</p>
      <div className="relative mt-3">
        <input inputMode="decimal" className="field num pr-12" value={v} onChange={(e) => setV(e.target.value.replace(/[^\d.,]/g, '').slice(0, 6))} aria-label={`Starting weight in ${unit}`} data-testid="start-weight-input" />
        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-silver">{unit}</span>
      </div>
      {v.trim() !== '' && !valid && <p className="mt-2 text-[13px] text-warn">Enter a weight between {fmt(fromKg(20, unit))} and {fmt(fromKg(400, unit))} {unit}.</p>}
      <button disabled={!valid || !profile} onClick={() => save(round1(toKg(n, unit)))} className="btn-primary mt-4 w-full" data-testid="start-weight-save">Save</button>
      {profile?.startWeightKg != null && firstLogged != null && (
        <button onClick={() => save(undefined)} className="btn-ghost mt-2 w-full" data-testid="start-weight-reset">Use my first weigh-in ({bodyW(firstLogged, unit)})</button>
      )}
    </Sheet>
  );
}

export function WeightChart() {
  const unit = useStore((s) => s.settings.bodyUnit);
  const weights = useStore((s) => s.weights);
  const goalKg = useStore((s) => s.profile?.goalWeightKg);
  const [range, setRange] = useState<WRange>('90');
  const [active, setActive] = useState<number | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const pts = useMemo(() => {
    if (range === 'all') return weights;
    const from = addDays(todayKey(), -Number(range));
    return weights.filter((w) => w.date >= from);
  }, [weights, range]);

  const W = 320, H = 170, P = 10;
  const vals = pts.map((p) => fromKg(p.kg, unit));
  const goal = goalKg ? fromKg(goalKg, unit) : undefined;
  const lo = Math.floor(Math.min(...vals, goal ?? Infinity) - 1);
  const hi = Math.ceil(Math.max(...vals, goal ?? -Infinity) + 1);
  const t0 = pts.length ? fromKey(pts[0].date).getTime() : 0;
  const t1 = pts.length ? fromKey(pts[pts.length - 1].date).getTime() : 1;
  const x = (d: string) => P + (pts.length < 2 ? (W - 2 * P) / 2 : ((fromKey(d).getTime() - t0) / (t1 - t0 || 1)) * (W - 2 * P));
  const y = (v: number) => P + (1 - (v - lo) / (hi - lo || 1)) * (H - 2 * P);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(vals[i]).toFixed(1)}`).join(' ');
  const profile = useStore((s) => s.profile), gentle = useStore((s) => !!s.settings.gentle);
  const steady = useMemo(() => (gentle ? null : steadyWeight(weights, todayKey(), profile)), [gentle, weights, profile]);
  const startKg = profile?.startWeightKg;
  const first = startKg ?? weights[0]?.kg, last = weights[weights.length - 1]?.kg;
  const pct = goalKg && first != null && last != null && first !== goalKg ? Math.round(Math.max(0, Math.min(1, (first - last) / (first - goalKg))) * 100) : null;
  const a = active != null ? pts[active] : null;
  // Rolling averages smooth out day-to-day swings.
  const avg = useMemo(() => {
    const mean = (from: string, to: string) => { const v = weights.filter((w) => w.date > from && w.date <= to).map((w) => w.kg); return v.length ? v.reduce((s, n) => s + n, 0) / v.length : null; };
    const today = todayKey();
    const now = mean(addDays(today, -7), today);
    return now == null ? null : { now, prev: mean(addDays(today, -14), addDays(today, -7)) };
  }, [weights]);

  return (
    <section className="card p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Weight progress</h2>
        {pct != null && <span className="flex items-center gap-1 rounded-full bg-raised px-2.5 py-1 text-xs font-bold"><Flag size={12} /> {pct}% of goal</span>}
      </div>
      {pts.length === 0 ? (
        <div className="mt-3 rounded-2xl bg-raised p-4 text-center">
          <p className="text-sm text-silver">{weights.length ? 'No weigh-ins in this period.' : 'No weigh-ins yet. Your trend line starts after two.'} Weigh yourself at the same time of day for a fair comparison.</p>
          <button onClick={() => { haptic(); setLogOpen(true); }} className="btn-primary mt-3 w-full">{weights.length ? 'Log weight' : 'Log your first weight'}</button>
        </div>
      ) : (
        <div className="relative mt-3">
          {a && (
            <div className="num pointer-events-none absolute z-10 -translate-x-1/2 rounded-xl bg-primary px-2.5 py-1.5 text-center text-xs font-bold text-on-primary" style={{ left: `${(x(a.date) / W) * 100}%`, top: 0 }}>
              {bodyW(a.kg, unit)}<span className="block text-[12px] font-medium opacity-70">{formatDay(a.date, { day: 'numeric', month: 'short' })}</span>
            </div>
          )}
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" onMouseLeave={() => setActive(null)}>
            <defs><linearGradient id="wg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="rgb(var(--accent))" stopOpacity="0.28" /><stop offset="1" stopColor="rgb(var(--accent))" stopOpacity="0.02" /></linearGradient></defs>
            {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={P} x2={W - P} y1={P + f * (H - 2 * P)} y2={P + f * (H - 2 * P)} stroke="rgb(var(--line))" strokeDasharray="3 4" />)}
            {goal != null && <line x1={P} x2={W - P} y1={y(goal)} y2={y(goal)} stroke="rgb(var(--silver))" strokeDasharray="5 5" />}
            {pts.length > 1 && <path d={`${line} L${x(pts[pts.length - 1].date)},${H - P} L${x(pts[0].date)},${H - P} Z`} fill="url(#wg)" />}
            <path d={line} fill="none" stroke="rgb(var(--accent))" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
            {pts.map((p, i) => (
              <g key={p.date} onClick={() => { haptic(); setActive(i); }} onMouseEnter={() => setActive(i)} className="cursor-pointer">
                <circle cx={x(p.date)} cy={y(vals[i])} r={14} fill="transparent" />
                <circle cx={x(p.date)} cy={y(vals[i])} r={active === i ? 5.5 : 3.5} fill="rgb(var(--surface))" stroke="rgb(var(--accent))" strokeWidth="2.2" />
              </g>
            ))}
          </svg>
          <div className="num flex justify-between text-xs font-semibold text-silver"><span>{fmt(lo)} {unit}</span><span>{goal != null ? `Goal ${fmt(goal, 1)}` : ''}</span><span>{fmt(hi)} {unit}</span></div>
        </div>
      )}
      {avg && (
        <div className="mt-3 grid grid-cols-2 gap-2 text-center">
          <div className="rounded-2xl bg-raised py-3">
            <p className="num text-[17px] font-extrabold">{bodyW(avg.now, unit)}</p>
            <p className="text-xs text-silver">7-day average</p>
          </div>
          <div className="rounded-2xl bg-raised py-3">
            <p className="num text-[17px] font-extrabold">{avg.prev == null ? '—' : `${avg.now - avg.prev > 0 ? '+' : ''}${bodyW(avg.now - avg.prev, unit)}`}</p>
            <p className="text-xs text-silver">vs the week before</p>
          </div>
        </div>
      )}
      {weights.length >= 2 && <p className="mt-2 text-xs leading-relaxed text-dim">Weight naturally moves 1–2 kg day to day with water, salt and meals. The average is your real trend — one higher day isn’t a setback.</p>}
      {steady && (
        <details className="mt-3 border-t border-line/60 pt-3 text-[15px]" data-testid="steady-weight">
          <summary className="cursor-pointer font-semibold">Steady for about {steady.weeks} weeks</summary>
          <p className="mt-2 text-silver">This is common, and it isn’t failure. Your body needs {steady.down ? 'less' : 'more'} energy as your weight changes, so the same meals can end up matching what you burn.</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-silver">
            <li>Check oils, drinks, sauces and bites are logged for a week.</li>
            <li>Salt, hard training, poor sleep and periods can hide changes with water.</li>
            <li>{steady.down ? 'Building muscle can hold the scale still while your waist gets smaller. Measure it too.' : 'Add a snack or a larger portion before changing everything.'}</li>
            <li>Keep any change small: {energy(100)} to {energy(200)} a day.</li>
          </ul>
          <p className="mt-2 text-silver">If it’s unexpected or you feel unwell, speak to a doctor.</p>
        </details>
      )}
      <div className="mt-3"><Segmented full value={range} onChange={setRange} options={[{ value: '90', label: '90D' }, { value: '182', label: '6M' }, { value: '365', label: '1Y' }, { value: 'all', label: 'All' }]} /></div>
      {weights.length >= 2 && (
        <p className="mt-3 rounded-2xl bg-accent/10 px-3 py-2 text-center text-sm font-semibold text-accent">
          {Math.abs((last ?? 0) - (first ?? 0)) < 0.2 ? 'Steady — consistency is key.' : `${(last ?? 0) < (first ?? 0) ? 'Down' : 'Up'} ${fmt(Math.abs(fromKg((last ?? 0) - (first ?? 0), unit)), 1)} ${unit} since ${formatDay(weights[0].date, { day: 'numeric', month: 'short' })}. Keep going!`}
        </p>
      )}
      <LogWeightSheet open={logOpen} onClose={() => setLogOpen(false)} current={weights.length ? weights[weights.length - 1].kg : null} />
    </section>
  );
}

/** Average daily calories this week vs last week. */
export function AverageCalories() {
  const entries = useStore((s) => s.entries);
  const { avg, change } = useMemo(() => {
    const avgOf = (days: string[]) => {
      const logged = days.map((d) => entries.filter((e) => e.date === d)).filter((l) => l.length);
      return logged.length ? logged.reduce((a, l) => a + sumEntries(l).kcal, 0) / logged.length : 0;
    };
    const now = avgOf(lastNDays(todayKey(), 7));
    const before = avgOf(lastNDays(addDays(todayKey(), -7), 7));
    return { avg: now, change: before ? (now - before) / before : null };
  }, [entries]);
  return (
    <section className="card p-5">
      <p className="text-lg font-bold">Daily average calories</p>
      <p className="num mt-1 text-[28px] font-extrabold">{fmt(energyNum(avg))} <span className="text-base font-semibold text-silver">{energyUnit()}</span>
        {change != null && <span className={cx('ml-2 text-sm font-bold', change <= 0 ? 'text-accent' : 'text-warn')}>{change > 0 ? '↑' : '↓'} {fmt(Math.abs(change) * 100)}%</span>}
      </p>
      <p className="text-sm text-silver">Last 7 days{change != null ? ', vs the week before' : ''}</p>
    </section>
  );
}

/** Progress that isn't a number on the scale: training, consistency and protein. */
export function BeyondTheScale() {
  const entries = useStore((s) => s.entries);
  const exercises = useStore((s) => s.exercises);
  const goalHistory = useStore((s) => s.goalHistory);
  const profile = useStore((s) => s.profile);
  const stats = useMemo(() => {
    const today = todayKey();
    const from30 = addDays(today, -30);
    const month = entries.filter((e) => e.date > from30);
    const days = new Set(month.map((e) => e.date));
    const protein = new Map<string, number>();
    for (const e of month) if (!e.planned) protein.set(e.date, (protein.get(e.date) ?? 0) + (e.food.per100.protein * e.grams) / 100);
    const goal = profile ? (Object.values(goalHistory).pop() ?? profile.goalGrams ?? 0) : 0;
    const proteinDays = goal > 0 ? [...protein.values()].filter((v) => v >= goal).length : 0;
    const mon = exercises.filter((x) => x.date > from30);
    return { daysLogged: days.size, proteinDays, minutesMonth: mon.reduce((s, x) => s + x.minutes, 0), workoutsMonth: mon.length };
  }, [entries, exercises, goalHistory, profile]);
  const unit = useStore((s) => s.settings.bodyUnit);
  // Heaviest weight logged per named exercise, and how much that is above the first time.
  const bests = useMemo(() => {
    const by = new Map<string, { name: string; first: number; kg: number }>();
    for (const x of [...exercises].sort((a, b) => a.date.localeCompare(b.date))) {
      if (!x.detail?.weightKg) continue;
      const k = x.detail.name.trim().toLowerCase();
      const cur = by.get(k);
      if (!cur) by.set(k, { name: x.detail.name, first: x.detail.weightKg, kg: x.detail.weightKg });
      else cur.kg = Math.max(cur.kg, x.detail.weightKg);
    }
    return [...by.values()].map((b) => ({ ...b, up: b.kg - b.first })).slice(-5);
  }, [exercises]);
  const tiles: [string, string, string][] = [
    [String(stats.workoutsMonth), 'workouts', 'last 30 days'],
    [String(stats.minutesMonth), 'minutes trained', 'last 30 days'],
    [String(stats.daysLogged), 'days logged', 'last 30 days'],
    [String(stats.proteinDays), 'protein-goal days', 'last 30 days'],
  ];
  return (
    <section className="card p-5">
      <h2 className="text-lg font-bold">Beyond the scale</h2>
      <p className="mt-0.5 text-sm text-silver">Progress is more than your weight.</p>
      {bests.length > 0 && (
        <div className="mt-3 rounded-2xl bg-raised p-3.5">
          <p className="text-[14px] font-semibold">Strength bests</p>
          <ul className="mt-1.5 space-y-1">
            {bests.map((b) => (
              <li key={b.name} className="flex items-center justify-between gap-3 text-[14px]">
                <span className="min-w-0 truncate font-medium">{b.name}</span>
                <span className="num shrink-0 font-bold">{fmt(unit === 'lb' ? b.kg * 2.20462 : b.kg, 1)} {unit}{b.up > 0 && <span className="ml-1.5 text-xs font-semibold text-accent">+{fmt(unit === 'lb' ? b.up * 2.20462 : b.up, 1)}</span>}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2">
        {tiles.map(([v, l, sub]) => (
          <div key={l} className="rounded-2xl bg-raised p-3.5">
            <p className="num text-[22px] font-extrabold leading-none">{v}</p>
            <p className="mt-1 text-[14px] font-semibold">{l}</p>
            <p className="text-xs text-silver">{sub}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/**
 * A calorie target that learns from results: compares what they ate with how their weight
 * actually moved, and offers (never forces) an updated target.
 */
export function SmartTarget() {
  const entries = useStore((s) => s.entries);
  const weights = useStore((s) => s.weights);
  const profile = useStore((s) => s.profile);
  const saveProfile = useStore((s) => s.saveProfile);
  const unit = useStore((s) => s.settings.bodyUnit);
  const m = useMemo(() => (profile ? measuredBurn(entries, weights, todayKey(), maintenanceKcal(profile)) : null), [entries, weights, profile]);
  if (!profile) return null;
  const current = calorieGoal(profile)?.kcal;
  if (!m) {
    const from = addDays(todayKey(), -28);
    const w = weights.filter((x) => x.date > from).length;
    const d = new Set(entries.filter((e) => e.date > from).map((e) => e.date)).size;
    return (
      <section className="card p-5">
        <h2 className="text-lg font-bold">Smart calorie target</h2>
        <p className="mt-1 text-sm leading-relaxed text-silver">After about two weeks of logging and a few weigh-ins, Nutivili AI works out what your body really burns and fine-tunes your target, instead of relying on a formula.</p>
        <div className="mt-3 grid grid-cols-2 gap-2 text-center">
          <div className="rounded-2xl bg-raised py-3"><p className="num text-[17px] font-extrabold">{Math.min(d, 10)}<span className="text-sm text-silver"> / 10</span></p><p className="text-xs text-silver">days logged</p></div>
          <div className="rounded-2xl bg-raised py-3"><p className="num text-[17px] font-extrabold">{Math.min(w, 4)}<span className="text-sm text-silver"> / 4</span></p><p className="text-xs text-silver">weigh-ins</p></div>
        </div>
      </section>
    );
  }
  const suggested = targetFromBurn(profile, m.kcal);
  const diff = current ? suggested - current : 0;
  return (
    <section className="card p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Smart calorie target</h2>
        <span className="rounded-full bg-accent/10 px-2.5 py-1 text-xs font-bold text-accent">From your data</span>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-silver">
        Over the last {m.days} days you ate about <b className="num text-ink">{energy(m.avgEaten)}</b> a day and your weight moved <b className="num text-ink">{m.kgPerWeek > 0 ? '+' : ''}{fmt(fromKg(m.kgPerWeek, unit), 2)} {unit}</b> a week. That means you burn about <b className="num text-ink">{energy(m.kcal)}</b> a day.
      </p>
      <div className="mt-3 flex items-center justify-between rounded-2xl bg-raised px-4 py-3">
        <div>
          <p className="num text-[22px] font-extrabold leading-none">{fmt(energyNum(suggested))} <span className="text-sm font-bold text-silver">{energyUnit()}</span></p>
          <p className="mt-1 text-xs text-silver">{Math.abs(diff) < 50 ? 'Your current target is already right' : `Suggested target (${diff > 0 ? '+' : ''}${fmt(diff)} vs now)`}</p>
        </div>
        {Math.abs(diff) >= 50 && (
          <button onClick={() => { haptic([10, 30, 10]); saveProfile({ ...profile, calorieMode: 'fixed', calorieGoal: suggested }); toast('Calorie target updated'); }} className="btn-primary !h-11 !px-5 text-sm">Use this</button>
        )}
      </div>
      <label className="mt-3 flex items-start gap-3 text-[14px] leading-snug">
        <input type="checkbox" checked={!!profile.adaptiveTarget} onChange={(e) => { saveProfile({ ...profile, adaptiveTarget: e.target.checked, adaptiveCheckedAt: Date.now(), ...(e.target.checked ? { calorieMode: 'fixed' as const, calorieGoal: suggested } : {}) }); toast(e.target.checked ? 'Your target will update each week' : 'Weekly updates off'); }} className="mt-0.5 h-5 w-5 shrink-0 accent-[rgb(var(--accent))]" aria-label="Update my target automatically each week" />
        <span>Update my target automatically each week</span>
      </label>
      <p className="mt-2 text-xs leading-relaxed text-dim">Based on {m.loggedDays} logged days and {m.weighIns} weigh-ins. It gets more accurate the more completely you log. You can change your target any time in Settings.</p>
    </section>
  );
}

/** Weekly: if the person chose automatic updates, move their target to match their measured burn. */
export function useAdaptiveTarget() {
  const profile = useStore((s) => s.profile);
  useEffect(() => {
    if (!profile?.adaptiveTarget) return;
    if (Date.now() - (profile.adaptiveCheckedAt ?? 0) < 7 * 864e5) return;
    const { entries, weights, saveProfile } = useStore.getState();
    const m = measuredBurn(entries, weights, todayKey(), maintenanceKcal(profile));
    const current = calorieGoal(profile)?.kcal;
    if (!m) { saveProfile({ ...profile, adaptiveCheckedAt: Date.now() }); return; }
    const next = targetFromBurn(profile, m.kcal);
    const changed = current == null || Math.abs(next - current) >= 50;
    saveProfile({ ...profile, adaptiveCheckedAt: Date.now(), ...(changed ? { calorieMode: 'fixed' as const, calorieGoal: next } : {}) });
    if (changed) toast(`Calorie target updated to ${energy(next)}, from what you really burn (${energy(m.kcal)} a day)`, { ms: 6000 });
  }, [profile]);
}
