import { energy, energyNum, energyUnit } from '@/lib/show';
import { targetsFor } from '@/lib/dayTargets';
import { FastingCard } from '@/components/Fasting';
import { GoalsSummary } from './Goals';
import { allMeals, mealLabel } from '@/lib/meals';
import { Link, useSearchParams } from 'react-router-dom';
import { Suspense, lazy } from 'react';
import { EverythingElse } from './History';
const ReportsEmbedded = lazy(() => import('./Reports'));
import { ActivitySummary } from '@/components/ActivitySummary';
import { MovementWeek } from '@/components/Movement';
import { WeightHistory } from '@/components/WeightHistory';
import { Measurements } from '@/components/Measurements';
import { ProMore } from '@/components/ProOnly';
import { WeeklyReport } from '@/components/WeeklyReport';
import { EatingPatterns, NutrientAverages, NutrientGaps, PlantDiversity, PlantNutrients, TargetCheck } from '@/components/NutritionInsights';
import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, MessageCircle } from 'lucide-react';
import { useStore, goalOn } from '@/store/useStore';
import { lastNDays, todayKey, fromKey, formatDay } from '@/lib/dates';
import { nutrientsFor } from '@/lib/nutrition';
import { dailyTargets, maintenanceKcal, measuredBurn } from '@/lib/energy';
import { splitName } from '@/lib/foods';
import type { Meal } from '@/lib/types';
import { PageHeader, Fold, Segmented, fmt } from '@/components/ui';
import { FoodVisual } from '@/components/FoodIcon';
import { PlanFollowed } from '@/components/PlanFollowed';
import { useStreak } from './Today';
import { WeightAndStreak, WeightChart, BeyondTheScale, SmartTarget } from '@/components/ProgressTop';
import { ProgressPhotos } from '@/components/ProgressPhotos';

type Range = '7' | '30' | '90';
type Metric = 'kcal' | 'protein' | 'carbs' | 'fat';
const METRICS: { value: Metric; label: string; unit: string }[] = [
  { value: 'kcal', label: 'Calories', unit: 'kcal' },
  { value: 'protein', label: 'Protein', unit: 'g' },
  { value: 'carbs', label: 'Carbs', unit: 'g' },
  { value: 'fat', label: 'Fat', unit: 'g' },
];

export default function Insights() {
  const [fastParams, setFastParams] = useSearchParams();
  const openFast = fastParams.get('fast') === '1';
  useEffect(() => {
    if (!openFast) return;
    // After the page's own scroll to the top.
    const t = setTimeout(() => document.getElementById('fasting')?.scrollIntoView({ block: 'center' }), 200);
    return () => clearTimeout(t);
  }, [openFast]);
  const [range, setRange] = useState<Range>('7');
  const [metric, setMetric] = useState<Metric>('kcal');
  const unit = metric === 'kcal' ? energyUnit() : METRICS.find((m) => m.value === metric)!.unit;
  /** Calories are drawn in the person's own energy unit. */
  const own = (n: number) => (metric === 'kcal' ? energyNum(n) : n);
  const label = METRICS.find((m) => m.value === metric)!.label;
  const entries = useStore((s) => s.entries);
  const goalHistory = useStore((s) => s.goalHistory);
  const profile = useStore((s) => s.profile);
  const settings = useStore((s) => s.settings);
  const exercises = useStore((s) => s.exercises);
  const streak = useStreak();

  const rangeDays = useMemo(() => lastNDays(todayKey(), Number(range)), [range]);
  const data = useMemo(() => {
    const days = lastNDays(todayKey(), Number(range));
    const set = new Set(days);
    const inRange = entries.filter((e) => set.has(e.date));
    const perDay = new Map<string, number>();
    const perFood = new Map<string, { name: string; protein: number; count: number }>();
    const perMeal = Object.fromEntries(allMeals(inRange.map((e) => e.meal)).map((m) => [m, 0])) as Record<Meal, number>;
    for (const e of inRange) {
      const p = e.planned ? 0 : nutrientsFor(e.food.per100, e.grams)[metric] ?? 0;
      perDay.set(e.date, (perDay.get(e.date) ?? 0) + p);
      perMeal[e.meal] = (perMeal[e.meal] ?? 0) + p;
      const f = perFood.get(e.foodId) ?? { name: e.food.name, protein: 0, count: 0 };
      f.protein += p;
      f.count++;
      perFood.set(e.foodId, f);
    }
    const goalFor = (d: string) => {
      const pg = goalOn(d, goalHistory, profile);
      if (metric === 'protein') return pg;
      const t = targetsFor(d, { profile, settings, exercises }, pg);
      return t ? t[metric] : 0;
    };
    const loggedDates = new Set(inRange.map((e) => e.date));
    const series = days.map((d) => ({ date: d, protein: own(perDay.get(d) ?? 0), goal: own(goalFor(d)) }));
    const logged = series.filter((s) => loggedDates.has(s.date));
    const total = logged.reduce((a, s) => a + s.protein, 0);
    return {
      series,
      loggedDays: logged.length,
      avg: logged.length ? total / logged.length : 0,
      hit: logged.filter((s) => s.goal > 0 && s.protein >= s.goal).length,
      within: logged.filter((s) => s.goal > 0 && Math.abs(s.protein - s.goal) <= s.goal * 0.1).length,
      goalNow: own(goalFor(todayKey())),
      best: logged.reduce<(typeof series)[number] | null>((b, s) => (!b || s.protein > b.protein ? s : b), null),
      top: [...perFood.values()].sort((a, b) => b.protein - a.protein).slice(0, 5),
      perMeal,
      total,
    };
  }, [entries, goalHistory, profile, settings, exercises, range, metric]);

  const progressTab = fastParams.get('tab') === 'reports' ? 'reports' : fastParams.get('tab') === 'history' ? 'history' : 'overview';
  const focus = fastParams.get('focus');
  useEffect(() => {
    if (focus !== 'insights') return;
    const t = window.setTimeout(() => document.getElementById('insights')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 400);
    return () => window.clearTimeout(t);
  }, [focus]);
  const tabs = (
    <div className="mb-4"><Segmented full value={progressTab} onChange={(t) => setFastParams(t === 'overview' ? {} : { tab: t }, { replace: true })} options={[{ value: 'overview', label: 'Overview' }, { value: 'reports', label: 'Reports' }, { value: 'history', label: 'History' }]} /></div>
  );
  if (progressTab !== 'overview') return (
    <div className="animate-fade-up">
      <PageHeader title="Progress" />
      {tabs}
      {progressTab === 'reports' ? <Suspense fallback={null}><ReportsEmbedded embedded /></Suspense> : <EverythingElse title="" onProgress />}
    </div>
  );
  return (
    <div className="animate-fade-up">
      <PageHeader title="Progress" />
      {tabs}
      <GoalsSummary />

      {/* 1. Weight */}
      <div className="mb-8 space-y-4">
        <WeightAndStreak />
        <WeightChart />
        <Fold title="Weight history and target" testId="fold-weight"><WeightHistory /><SmartTarget /></Fold>
      </div>

      <div className="mb-3 flex items-center justify-between px-1">
        <h2 className="text-xl font-bold">What you ate</h2>
        <Segmented value={range} onChange={setRange} options={[{ value: '7', label: '7D' }, { value: '30', label: '30D' }, { value: '90', label: '90D' }]} />
      </div>
      <PlanFollowed dates={rangeDays} />
      <div className="mb-4"><Segmented full value={metric} onChange={setMetric} options={METRICS.map(({ value, label }) => ({ value, label }))} /></div>
      {metric !== 'kcal' && <MacroAverages range={Number(range)} />}
      {metric === 'kcal' && <EnergyBalance range={Number(range)} />}
      {metric === 'kcal' && <div className="mb-4" />}

      {data.loggedDays === 0 ? (
        <section className="card p-5">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-lg font-semibold tracking-tight">Daily {label.toLowerCase()}</h2>
            <span className="text-xs font-semibold text-silver">no food logged yet</span>
          </div>
          <BarChart series={data.series} unit={unit} highlight={false} />
          <p className="mt-3 text-sm text-silver">Nothing logged in the last {range} days yet.</p>
          <Link to="/add" className="btn-primary mt-4 w-full">Log a meal</Link>
        </section>
      ) : (
        <div className="space-y-4">
          {/* Never let a few logged days look like a full record: say what the numbers are based on. */}
          {data.loggedDays < Number(range) && (
            <p className="rounded-2xl bg-raised px-4 py-3 text-[14px] leading-snug text-silver">
              Based on the <b className="text-ink">{data.loggedDays} of {range} days</b> you logged.
            </p>
          )}
          <div className="card divide-y divide-line px-5 py-1">
            <Kpi label="Average per logged day" value={fmt(data.avg)} unit={unit} sub={`${label} · ${data.loggedDays} ${data.loggedDays === 1 ? 'day' : 'days'} logged`} />
            {metric === 'protein' ? (
              <Kpi label="Days you hit your goal" value={`${data.hit}`} unit={`of ${data.loggedDays}`} sub={data.goalNow ? `reached ${fmt(data.goalNow)} g protein` : 'set a protein goal in Goals'} />
            ) : (
              <Kpi label="Days on target" value={`${data.within}`} unit={`of ${data.loggedDays}`} sub={data.goalNow ? `ate ${fmt(data.goalNow * 0.9)}–${fmt(data.goalNow * 1.1)} ${unit} (within 10% of your ${fmt(data.goalNow)} ${unit} target)` : `set a ${label.toLowerCase()} target in Goals`} />
            )}
            {metric === 'protein' && <Kpi label="Protein goal streak" value={`${streak}`} unit={streak === 1 ? 'day' : 'days'} sub={streak ? 'days in a row you reached your protein goal' : 'starts the first day you reach your protein goal'} />}
            {metric !== 'protein' && <Kpi label="Highest day" value={fmt(data.best?.protein)} unit={unit} sub={data.best ? formatDay(data.best.date, { day: 'numeric', month: 'short' }) : ''} />}
          </div>

          <section className="card p-5">
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="text-lg font-semibold tracking-tight">Daily {label.toLowerCase()}</h2>
              <span className="flex items-center gap-1.5 text-xs font-semibold text-silver"><span className="inline-block h-0 w-4 border-t-2 border-dashed border-silver" /> goal</span>
            </div>
            <BarChart series={data.series} unit={unit} highlight={metric === 'protein'} />
            <Link to={`/coach?ask=${encodeURIComponent(`My ${label.toLowerCase()} over the last ${range} days: average ${fmt(data.avg)} ${unit} on ${data.loggedDays} logged days${metric === 'protein' ? `, goal hit on ${data.hit}` : `, within target on ${data.within}`}. What does this chart say about me, and what should I change?`)}`} className="mt-4 flex items-center justify-center gap-2 rounded-2xl bg-accent/10 py-3 text-sm font-semibold text-accent"><MessageCircle size={16} /> Ask the coach about this chart</Link>
          </section>

          <Fold title="By meal and food" testId="fold-by-meal">
          <section className="card p-5">
            <h2 className="mb-4 text-lg font-semibold tracking-tight">By meal</h2>
            <div className="space-y-3">
              {(Object.entries(data.perMeal) as [Meal, number][]).filter(([m, p]) => p > 0 || ['breakfast', 'lunch', 'dinner', 'snack'].includes(m)).map(([meal, p]) => {
                const share = data.total ? p / data.total : 0;
                return (
                  <div key={meal}>
                    <div className="mb-1.5 flex justify-between text-sm">
                      <span className="font-semibold">{mealLabel(meal)}</span>
                      <span className="tabular-nums">{fmt(share * 100)}% <span className="text-dim">· {fmt(p)} {unit}</span></span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-raised">
                      <div className="h-full rounded-full bg-accent" style={{ width: `${share * 100}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="card p-5">
            <h2 className="mb-3 text-lg font-semibold tracking-tight">Top sources of {label.toLowerCase()}</h2>
            <ol>
              {data.top.map((f, i) => (
                <li key={f.name + i} className="flex items-center gap-3 py-2.5">
                  <FoodVisual name={f.name} size={40} />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{splitName(f.name).title}</span>
                  <span className="text-xs text-dim">{f.count}×</span>
                  <span className="num w-20 text-right font-bold">{fmt(f.protein)} {unit}</span>
                </li>
              ))}
            </ol>
          </section>
          </Fold>
        </div>
      )}
      {/* 3. How you're eating, beyond the chart. Home's "View all" opens here. */}
      <div id="insights" className="mt-4 scroll-mt-4 space-y-4">
        <WeeklyReport />
        <Link to="/my-plans?type=review&tab=saved" className="card flex items-center justify-between p-4 text-[15px] font-semibold" data-testid="saved-reviews">Saved reviews <ChevronRight size={18} className="text-silver" /></Link>
        <NutrientAverages range={Number(range)} />
        <NutrientGaps />
        <PlantNutrients />
        <Fold title="Eating habits" testId="fold-nutrients">
          <TargetCheck />
          <PlantDiversity />
          <EatingPatterns />
        </Fold>
      </div>

      {/* 4. Body and activity */}
      <div className="mt-4 space-y-4">
        <Fold title="Steps and workouts" testId="fold-activity"><MovementWeek end={todayKey()} /><ActivitySummary /></Fold>
        <Fold title="Measurements and photos" testId="fold-body"><Measurements /><ProgressPhotos /><BeyondTheScale /></Fold>
        <div id="fasting"><FastingCard /></div>
      </div>

      {/* Plus extras: one quiet line instead of a teaser card in every section. */}
      <ProMore />

      {/* Everything they've ever logged or saved, kept for every plan — one tap from the graphs. */}
    </div>
  );
}

function Kpi({ label, value, unit, sub }: { label: string; value: string; unit: string; sub: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <span className="min-w-0"><span className="block text-[15px] font-semibold">{label}</span><span className="block text-[13px] leading-snug text-silver">{sub}</span></span>
      <p className="num shrink-0 text-[22px] font-extrabold leading-none">{value}<span className="ml-1 text-[13px] font-medium text-silver">{unit}</span></p>
    </div>
  );
}

function BarChart({ series, unit, highlight }: { series: { date: string; protein: number; goal: number }[]; unit: string; highlight: boolean }) {
  const [active, setActive] = useState<number | null>(null);
  // Same look as the weight chart: a clean line over a soft fill, a dot on each logged day.
  // Days with nothing logged are skipped (never drawn as zero).
  const W = 320, H = 160, P = 10;
  const n = series.length;
  const max = Math.max(1, ...series.map((s) => Math.max(s.protein, s.goal))) * 1.1;
  const x = (i: number) => P + (n < 2 ? (W - 2 * P) / 2 : (i / (n - 1)) * (W - 2 * P));
  const y = (v: number) => P + (1 - v / max) * (H - 2 * P);
  const pts = series.map((s, i) => ({ ...s, i })).filter((s) => s.protein > 0);
  const line = pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)},${y(p.protein).toFixed(1)}`).join(' ');
  const goalLine = series.map((s, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(s.goal).toFixed(1)}`).join(' ');
  const showLabel = (i: number) => n <= 7 || i === 0 || i === n - 1 || (n <= 30 ? i % 7 === 0 : i % 15 === 0);
  const a = active != null ? series[active] : null;
  return (
    <div>
      <p className="num mb-3 h-5 text-sm font-semibold text-silver">
        {a ? <>{formatDay(a.date, { weekday: 'short', day: 'numeric', month: 'short' })} · <span className="font-semibold text-ink">{a.protein ? `${fmt(a.protein)} ${unit}` : 'nothing logged'}</span>{a.goal && a.protein ? <> of {fmt(a.goal)} {unit}</> : null}</> : 'Tap a day for details'}
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" onMouseLeave={() => setActive(null)} role="img" aria-label={`Daily ${unit} chart`}>
        <defs><linearGradient id="ag" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="rgb(var(--accent))" stopOpacity="0.28" /><stop offset="1" stopColor="rgb(var(--accent))" stopOpacity="0.02" /></linearGradient></defs>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={P} x2={W - P} y1={P + f * (H - 2 * P)} y2={P + f * (H - 2 * P)} stroke="rgb(var(--line))" strokeDasharray="3 4" />)}
        {series.some((s) => s.goal > 0) && <path d={goalLine} fill="none" stroke="rgb(var(--silver))" strokeWidth="1.5" strokeDasharray="5 5" />}
        {pts.length > 1 && <path d={`${line} L${x(pts[pts.length - 1].i)},${H - P} L${x(pts[0].i)},${H - P} Z`} fill="url(#ag)" />}
        {pts.length > 1 && <path d={line} fill="none" stroke="rgb(var(--accent))" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />}
        {series.map((s, i) => <rect key={s.date} x={x(i) - (W / Math.max(n, 1)) / 2} y={0} width={W / Math.max(n, 1)} height={H} fill="transparent" onMouseEnter={() => setActive(i)} onClick={() => setActive(i)} role="img" aria-label={`${s.date}: ${Math.round(s.protein)} ${unit}`} />)}
        {pts.map((p) => {
          const hit = highlight && p.goal > 0 && p.protein >= p.goal;
          return <circle key={p.date} className="pointer-events-none" cx={x(p.i)} cy={y(p.protein)} r={active === p.i ? 5.5 : n > 30 ? 2.5 : 4} fill={hit ? 'rgb(var(--accent))' : 'rgb(var(--surface))'} stroke="rgb(var(--accent))" strokeWidth="2.2" />;
        })}
      </svg>
      <div className="mt-1 flex text-[13px] font-semibold text-dim">
        {series.map((s, i) => (
          <span key={s.date} className="flex-1 text-center">
            {showLabel(i) ? (n <= 7 ? fromKey(s.date).toLocaleDateString(undefined, { weekday: 'narrow' }) : fromKey(s.date).getDate()) : ''}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Energy balance: what they ate on average against what they burn (measured from their own
 * weigh-ins when there's enough data, otherwise the estimate from their details), as a daily
 * surplus or deficit and the weight change that would mean. Hidden in gentle mode.
 */
function EnergyBalance({ range }: { range: number }) {
  const entries = useStore((s) => s.entries);
  const weights = useStore((s) => s.weights);
  const profile = useStore((s) => s.profile);
  const quiet = useStore((s) => !!s.settings.gentle);
  const unit = useStore((s) => s.settings.bodyUnit);
  const v = useMemo(() => {
    if (!profile) return null;
    const today = todayKey();
    const set = new Set(lastNDays(today, range));
    const perDay = new Map<string, number>();
    let unknown = 0;
    for (const e of entries) {
      // Today isn't finished yet, so it would make the average look low.
      if (!set.has(e.date) || e.planned || e.date === today) continue;
      if (e.food.per100.kcal == null) { unknown++; continue; }
      perDay.set(e.date, (perDay.get(e.date) ?? 0) + (e.food.per100.kcal * e.grams) / 100);
    }
    const days = [...perDay.values()];
    if (days.length < 3) return { days: days.length } as const;
    const eaten = days.reduce((a, b) => a + b, 0) / days.length;
    const measured = measuredBurn(entries, weights, today, maintenanceKcal(profile));
    const burn = measured?.kcal ?? maintenanceKcal(profile);
    if (!burn) return { days: days.length } as const;
    const diff = eaten - burn;
    return { days: days.length, eaten, burn, diff, measured: !!measured, kgWeek: (diff * 7) / 7700, unknown };
  }, [entries, weights, profile, range]);
  if (quiet || !v) return null;
  if (!('diff' in v)) {
    return <section className="card mb-3 p-5" data-testid="energy-balance"><p className="text-[15px] font-bold">Energy balance</p><p className="mt-1 text-sm text-silver">Log at least 3 full days to see whether you’re eating above or below what you burn (today counts once it’s over). {v.days ? `${v.days} so far.` : ''}</p></section>;
  }
  const even = Math.abs(v.diff!) < 100;
  const kgW = Math.abs(v.kgWeek!);
  const perWeek = unit === 'lb' ? `${fmt(kgW * 2.20462, 1)} lb` : `${fmt(kgW, 2)} kg`;
  return (
    <section className="card mb-3 p-5" data-testid="energy-balance" aria-label="Energy balance">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[15px] font-bold">Energy balance</p>
        <p className="text-[13px] text-silver">{v.days} logged {v.days === 1 ? 'day' : 'days'}</p>
      </div>
      <p className="num mt-2 text-[28px] font-extrabold leading-tight" data-testid="energy-balance-value">
        {even ? 'About even' : `${energy(Math.abs(v.diff!))}`}
        {!even && <span className="ml-1.5 text-[15px] font-semibold text-silver">{v.diff! < 0 ? 'deficit' : 'surplus'} a day</span>}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2 text-[14px]">
        <div className="rounded-2xl bg-raised p-3"><p className="text-[13px] text-silver">Eaten, average</p><p className="num font-bold">{energy(v.eaten!)}</p></div>
        <div className="rounded-2xl bg-raised p-3"><p className="text-[13px] text-silver">{v.measured ? 'You burn (measured)' : 'You burn (estimate)'}</p><p className="num font-bold">{energy(v.burn!)}</p></div>
      </div>
      <p className="mt-3 text-sm text-silver">
        {even ? 'That’s close to maintenance: your weight should stay about the same.' : `If this continues, about ${perWeek} ${v.diff! < 0 ? 'down' : 'up'} a week.`}
                {v.unknown ? ` ${v.unknown} ${v.unknown === 1 ? 'food has' : 'foods have'} no calorie value and ${v.unknown === 1 ? 'isn’t' : 'aren’t'} counted.` : ''}
      </p>
    </section>
  );
}

/** Protein, carbs and fat side by side: average per logged day against each target. */
function MacroAverages({ range }: { range: number }) {
  const entries = useStore((s) => s.entries);
  const goalHistory = useStore((s) => s.goalHistory);
  const profile = useStore((s) => s.profile);
  const v = useMemo(() => {
    const set = new Set(lastNDays(todayKey(), range));
    const days = new Map<string, { protein: number; carbs: number; fat: number }>();
    for (const e of entries) {
      if (!set.has(e.date) || e.planned) continue;
      const n = nutrientsFor(e.food.per100, e.grams);
      const d = days.get(e.date) ?? { protein: 0, carbs: 0, fat: 0 };
      d.protein += n.protein ?? 0; d.carbs += n.carbs ?? 0; d.fat += n.fat ?? 0;
      days.set(e.date, d);
    }
    const k = days.size;
    if (!k) return null;
    const sum = [...days.values()].reduce((a, d) => ({ protein: a.protein + d.protein, carbs: a.carbs + d.carbs, fat: a.fat + d.fat }), { protein: 0, carbs: 0, fat: 0 });
    const pg = goalOn(todayKey(), goalHistory, profile);
    const t = profile ? dailyTargets(profile, pg) : null;
    return { days: k, rows: [
      { name: 'Protein', avg: sum.protein / k, target: pg, color: 'rgb(var(--accent))' },
      { name: 'Carbs', avg: sum.carbs / k, target: t?.carbs ?? 0, color: 'rgb(var(--carbs))' },
      { name: 'Fat', avg: sum.fat / k, target: t?.fat ?? 0, color: 'rgb(var(--fat))' },
    ] };
  }, [entries, goalHistory, profile, range]);
  if (!v) return null;
  return (
    <section className="card mb-4 p-5" aria-label="Average macros">
      <p className="text-sm font-semibold text-silver">Average per logged day · {v.days} {v.days === 1 ? 'day' : 'days'}</p>
      <div className="mt-3 space-y-3">
        {v.rows.map((r) => (
          <div key={r.name}>
            <div className="flex justify-between text-sm"><span className="font-semibold">{r.name}</span><span className="num">{fmt(r.avg)} g{r.target ? <span className="text-silver"> of {fmt(r.target)} g</span> : ''}</span></div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full" style={{ width: `${r.target ? Math.min(100, (r.avg / r.target) * 100) : 0}%`, background: r.color }} /></div>
          </div>
        ))}
      </div>
    </section>
  );
}
