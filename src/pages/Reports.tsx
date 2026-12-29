import { waterGoal } from '@/components/Water';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { goBack } from '@/lib/back';
import { ArrowLeft, ChevronLeft, ChevronRight, Copy, Download, MessageCircle } from 'lucide-react';
import { reportAdvice } from '@/lib/reportAdvice';
import { MEAL_ORDER as MEALS, mealLabel } from '@/lib/meals';
import { useStore } from '@/store/useStore';
import { addDays, fromKey, toKey, todayKey } from '@/lib/dates';
import { sumEntries, dailyGoal } from '@/lib/nutrition';
import { dailyTargets } from '@/lib/energy';
import { splitName } from '@/lib/foods';
import { Segmented, cx, fmt } from '@/components/ui';
import { downloadReport, reportFileName } from '@/lib/dailyReport';
import { activityName } from '@/lib/exercise';
import { fmtSleep } from '@/components/Sleep';
import { NutrientList, fmtAmount, usePriorityNutrients } from '@/components/Nutrients';
import { toast } from '@/components/fx';
import { EXTRA_KEYS, NUTRIENTS, type ExtraKey } from '@/lib/nutrients';

type Period = 'day' | 'week' | 'month' | 'year' | 'custom';

/** Start and end (inclusive) of the week (Mon–Sun) or month that is `offset` periods back. */
function range(period: Exclude<Period, 'custom' | 'day'>, offset: number): { from: string; to: string; label: string } {
  const now = fromKey(todayKey());
  if (period === 'week') {
    const monday = addDays(todayKey(), -((now.getDay() + 6) % 7) - offset * 7);
    const to = addDays(monday, 6);
    const f = (k: string) => fromKey(k).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    return { from: monday, to, label: `${f(monday)} – ${f(to)}` };
  }
  if (period === 'year') {
    const y = now.getFullYear() - offset;
    return { from: `${y}-01-01`, to: `${y}-12-31`, label: String(y) };
  }
  const first = new Date(now.getFullYear(), now.getMonth() - offset, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  return { from: toKey(first), to: toKey(last), label: first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) };
}

/**
 * Weekly, monthly and yearly reports, worked out from your own logs (any past period, so they are
 * always there to revisit). Averages use only days with food logged; missing days are not zero.
 */
export default function Reports({ embedded = false }: { embedded?: boolean }) {
  const nav = useNavigate();
  const [period, setPeriod] = useState<Period>('week');
  const [day, setDay] = useState(todayKey());
  const [offset, setOffset] = useState(0);
  const st = useStore();
  const priority = usePriorityNutrients();
  const myExtra = priority.filter((k): k is ExtraKey => (EXTRA_KEYS as readonly string[]).includes(k));
  // Custom: any dates they pick (defaults to the last 14 days); compared with the same number of days before.
  const [from, setFrom] = useState(addDays(todayKey(), -13));
  const [to, setTo] = useState(todayKey());
  const fmtDay = (k: string) => fromKey(k).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  const span = Math.max(1, Math.round((fromKey(to).getTime() - fromKey(from).getTime()) / 864e5) + 1);
  const r = period === 'custom' ? { from, to, label: `${fmtDay(from)} – ${fmtDay(to)}` } : period === 'day' ? { from: day, to: day, label: fmtDay(day) } : range(period, offset);
  const prev = period === 'custom' ? { from: addDays(from, -span), to: addDays(from, -1), label: '' } : period === 'day' ? { from: addDays(day, -1), to: addDays(day, -1), label: '' } : range(period, offset + 1);

  const report = useMemo(() => {
    const stats = (from: string, to: string) => {
      const days = new Map<string, typeof st.entries>();
      for (const e of st.entries) if (e.date >= from && e.date <= to && !e.planned) days.set(e.date, [...(days.get(e.date) ?? []), e]);
      const totals = [...days.values()].map(sumEntries);
      const n = totals.length;
      const avg = (k: 'kcal' | 'protein' | 'carbs' | 'fat' | 'fiber') => (n ? totals.reduce((a, t) => a + (t[k] ?? 0), 0) / n : null);
      const water = Object.entries(st.water ?? {}).filter(([d]) => d >= from && d <= to).map(([, ml]) => ml).filter((ml) => ml > 0);
      const workouts = st.exercises.filter((e) => e.date >= from && e.date <= to);
      const nights = Object.entries(st.sleep ?? {}).filter(([d]) => d >= from && d <= to).map(([, v]) => v.hours);
      const stepDays = Object.entries(st.steps ?? {}).filter(([d]) => d >= from && d <= to).map(([, v]) => v.steps);
      const w = st.weights.filter((x) => x.date >= from && x.date <= to);
      const foods = new Map<string, number>();
      for (const list of days.values()) for (const e of list) foods.set(splitName(e.food.name).title, (foods.get(splitName(e.food.name).title) ?? 0) + 1);
      return {
        extra: Object.fromEntries(EXTRA_KEYS.map((k) => [k, n ? totals.reduce((a, t) => a + (t[k] ?? 0), 0) / n : null])) as Partial<Record<ExtraKey, number | null>>,
        extraGaps: Object.fromEntries(EXTRA_KEYS.map((k) => [k, totals.some((t) => t.incomplete[k])])) as Partial<Record<ExtraKey, boolean>>,
        logged: n, kcal: avg('kcal'), protein: avg('protein'), carbs: avg('carbs'), fat: avg('fat'), fiber: avg('fiber'),
        water: water.length ? water.reduce((a, b) => a + b, 0) / water.length : null,
        sleep: nights.length ? nights.reduce((a, b) => a + b, 0) / nights.length : null,
        steps: stepDays.length ? stepDays.reduce((a, b) => a + b, 0) / stepDays.length : null,
        workouts: workouts.length, minutes: workouts.reduce((a, e) => a + e.minutes, 0), km: workouts.reduce((a, e) => a + (e.km ?? 0), 0),
        weightChange: w.length >= 2 ? w[w.length - 1].kg - w[0].kg : null, lastWeight: w.length ? w[w.length - 1].kg : null,
        top: [...foods.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
        activities: [...workouts.reduce((m, e) => { const k = activityName(e); const c = m.get(k) ?? { n: 0, min: 0, km: 0, kcal: 0, est: false }; m.set(k, { n: c.n + 1, min: c.min + e.minutes, km: c.km + (e.km ?? 0), kcal: c.kcal + e.kcal, est: c.est || !e.manual }); return m; }, new Map<string, { n: number; min: number; km: number; kcal: number; est: boolean }>()).entries()].sort((a, b) => b[1].min - a[1].min),
        proteinDays: st.profile ? totals.filter((t) => t.protein >= dailyGoal(st.profile!) * 0.9).length : 0,
        byDay: days,
        meals: MEALS.map((m) => { const per = [...days.values()].map((l) => l.filter((e) => e.meal === m)).filter((l) => l.length); return { meal: m, days: per.length, kcal: per.length ? per.reduce((a, l) => a + (sumEntries(l).kcal ?? 0), 0) / per.length : null }; }),
        streak: (() => { let best = 0, cur = 0; for (let d = from; d <= to; d = addDays(d, 1)) { if (days.has(d)) { cur++; best = Math.max(best, cur); } else cur = 0; } return best; })(),
      };
    };
    return { now: stats(r.from, r.to), before: stats(prev.from, prev.to) };
  }, [st.entries, st.water, st.sleep, st.steps, st.exercises, st.weights, st.profile, r.from, r.to, prev.from, prev.to]);

  const targets = st.profile ? dailyTargets(st.profile, dailyGoal(st.profile)) : null;
  const length = Math.round((fromKey(r.to).getTime() - fromKey(r.from).getTime()) / 864e5) + 1;
  const lb = st.settings.bodyUnit === 'lb';
  const w = (kg: number) => `${fmt(lb ? kg * 2.20462 : kg, 1)} ${lb ? 'lb' : 'kg'}`;
  const { now, before } = report;
  const delta = (a: number | null, b: number | null, unit = '') => (a == null || b == null ? null : `${a - b >= 0 ? '+' : '−'}${fmt(Math.abs(a - b))}${unit}`);

  const rows: [string, string, string | null, number | null][] = [
    ['Calories', now.kcal == null ? '—' : `${fmt(now.kcal)} kcal`, delta(now.kcal, before.kcal), targets?.kcal && now.kcal ? now.kcal / targets.kcal : null],
    ['Protein', now.protein == null ? '—' : `${fmt(now.protein)} g`, delta(now.protein, before.protein, ' g'), st.profile && now.protein ? now.protein / dailyGoal(st.profile) : null],
    ['Carbs', now.carbs == null ? '—' : `${fmt(now.carbs)} g`, delta(now.carbs, before.carbs, ' g'), targets?.carbs && now.carbs ? now.carbs / targets.carbs : null],
    ['Fat', now.fat == null ? '—' : `${fmt(now.fat)} g`, delta(now.fat, before.fat, ' g'), targets?.fat && now.fat ? now.fat / targets.fat : null],
    ['Fiber', now.fiber == null ? '—' : `${fmt(now.fiber)} g`, delta(now.fiber, before.fiber, ' g'), now.fiber ? now.fiber / 30 : null],
    ['Water', now.water == null ? '—' : `${fmt(now.water / 1000, 1)} L`, null, now.water ? now.water / waterGoal(st.profile?.bodyWeightKg, st.settings.waterGoalMl) : null],
    ['Sleep', now.sleep == null ? '—' : fmtSleep(now.sleep), null, now.sleep ? now.sleep / (st.settings.sleepGoalH ?? 8) : null],
    ['Steps', now.steps == null ? '—' : fmt(now.steps), null, now.steps ? now.steps / (st.settings.stepGoal ?? 8000) : null],
  ];

  const periodWord = period === 'custom' ? `${span} days` : period;
  /** A plain-text summary they can paste into any AI assistant (nothing is sent anywhere by this). */
  const copyForAi = async () => {
    const lines = [
      `My nutrition summary from Nutivili, ${r.label}.`,
      `Days logged: ${now.logged} of ${length} (days not logged are left out, not counted as zero).`,
      'Daily averages on logged days:',
      ...rows.filter(([, v]) => v !== '—').map(([l, v]) => `- ${l}: ${v}`),
      ...myExtra.filter((k) => now.extra[k] != null).map((k) => `- ${NUTRIENTS[k].label}: ${fmtAmount(now.extra[k]!, NUTRIENTS[k].unit)}${now.extraGaps[k] ? ' (some foods have no value, so it may be higher)' : ''}`),
      targets && st.profile ? `My daily targets: ${fmt(targets.kcal)} kcal, ${fmt(dailyGoal(st.profile))} g protein, ${fmt(targets.carbs)} g carbs, ${fmt(targets.fat)} g fat.` : '',
      now.top.length ? `Foods I logged most: ${now.top.map(([n, c]) => `${n} (${c}×)`).join(', ')}.` : '',
      now.workouts ? `Workouts: ${now.workouts} (${now.minutes} minutes).` : '',
      now.weightChange != null ? `Weight change: ${now.weightChange >= 0 ? '+' : '−'}${w(Math.abs(now.weightChange))}.` : '',
      'These are numbers from my own food diary, not medical data.',
    ].filter(Boolean);
    try { await navigator.clipboard.writeText(lines.join('\n')); toast('Copied. Paste it into any AI assistant.'); }
    catch { toast('Couldn’t copy on this device.'); }
  };
  const advice = reportAdvice(
    { logged: now.logged, days: length, kcal: now.kcal, protein: now.protein, fiber: now.fiber, proteinDays: now.proteinDays, workouts: now.workouts, weightChange: now.weightChange, water: now.water },
    before.logged ? { logged: before.logged, days: length, kcal: before.kcal, protein: before.protein, fiber: before.fiber, proteinDays: before.proteinDays, workouts: before.workouts, weightChange: before.weightChange, water: before.water } : null,
    { kcal: targets?.kcal ?? null, protein: st.profile ? dailyGoal(st.profile) : null, waterMl: waterGoal(st.profile?.bodyWeightKg, st.settings.waterGoalMl), workoutsPerWeek: st.settings.workoutsPerWeek ?? null },
    st.profile?.goal, period === 'day' ? 1 : 3,
  );
  const [picked, setPicked] = useState<string | null>(null);
  const pickedEntries = picked ? now.byDay.get(picked) ?? [] : [];
  const showBars = period !== 'day' && length <= 62;
  const bars = showBars ? Array.from({ length }, (_, i) => { const d = addDays(r.from, i); const l = now.byDay.get(d); return { d, kcal: l ? sumEntries(l).kcal ?? 0 : null }; }) : [];
  const maxBar = Math.max(targets?.kcal ?? 0, ...bars.map((b) => b.kcal ?? 0), 1);
  const askReport = () => nav(`/coach?ask=${encodeURIComponent(`About my ${period === 'day' ? 'day' : period} (${r.label}): I logged ${now.logged} of ${length} days, averaging ${now.kcal == null ? '?' : Math.round(now.kcal)} kcal and ${now.protein == null ? '?' : Math.round(now.protein)} g protein. `)}`);
  const kind = period === 'day' ? 'daily' : period === 'week' ? 'weekly' : period === 'month' ? 'monthly' : period === 'year' ? 'yearly' : 'custom';
  /** The full report for the chosen period (overview, chart, day-by-day table, every day in detail) as a PDF. */
  const savePdf = () => downloadReport(r.from, r.to, kind);

  /** Every month with food logged, one summary each, in a single PDF. */
  const saveAllPdf = async () => {
    const months = [...new Set(st.entries.filter((e) => !e.planned).map((e) => e.date.slice(0, 7)))].sort();
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    let y = 56;
    const line = (t: string, size = 11, bold = false, gap = 18) => { if (y > 790) { doc.addPage(); y = 56; } doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.text(t, 48, y); y += gap; };
    line('Nutivili AI — all reports', 20, true, 30);
    if (!months.length) line('Nothing logged yet.');
    for (const m of months) {
      const from = `${m}-01`; const last = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate(); const to = `${m}-${String(last).padStart(2, '0')}`;
      const days = new Map<string, typeof st.entries>();
      for (const e of st.entries) if (e.date >= from && e.date <= to && !e.planned) days.set(e.date, [...(days.get(e.date) ?? []), e]);
      const t = [...days.values()].map(sumEntries); const n = t.length;
      const avg = (k: 'kcal' | 'protein' | 'carbs' | 'fat' | 'fiber') => fmt(t.reduce((a, x) => a + (x[k] ?? 0), 0) / n);
      const wk = st.exercises.filter((e) => e.date >= from && e.date <= to);
      line(fromKey(from).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), 13, true, 20);
      line(`Logged ${n} of ${last} days · averages: ${avg('kcal')} kcal, ${avg('protein')} g protein, ${avg('carbs')} g carbs, ${avg('fat')} g fat, ${avg('fiber')} g fibre`, 10, false, 15);
      line(`Workouts: ${wk.length} · ${wk.reduce((a, e) => a + e.minutes, 0)} min`, 10, false, 22);
    }
    line('Averages use only days with food logged; missing days are not zero. Not medical advice.', 9);
    const name = `Nutivili_All_Reports_${todayKey()}.pdf`;
    const file = new File([doc.output('blob')], name, { type: 'application/pdf' });
    try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Nutivili reports' }); return; } } catch (e) { if ((e as Error).name === 'AbortError') return; }
    const url = URL.createObjectURL(file); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  return (
    <div className={embedded ? 'print:max-w-none' : 'mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-16 print:max-w-none'}>
      <header className={embedded ? 'flex flex-wrap items-center justify-end gap-2 pb-3 print:hidden' : 'pt-safe flex flex-wrap items-center gap-2 pb-4 print:hidden'}>
        {!embedded && <button onClick={() => goBack(nav, '/insights')} className="grid h-11 w-11 place-items-center rounded-full bg-surface" style={{ boxShadow: 'var(--shadow)' }} aria-label="Back"><ArrowLeft size={20} /></button>}
        {!embedded && <h1 className="min-w-[60%] flex-1 text-[26px] font-extrabold tracking-tight">Reports</h1>}
        <button onClick={() => void copyForAi()} className="chip !h-10" data-testid="report-copy-ai" aria-label="Copy a text summary for an AI assistant"><Copy size={15} /> Copy for AI</button>
        <button onClick={() => void savePdf()} className="chip !h-10" data-testid="report-pdf"><Download size={15} /> PDF</button>
        <button onClick={() => void saveAllPdf()} className="chip !h-10" data-testid="report-all"><Download size={15} /> All</button>
      </header>
      <div className="print:hidden"><Segmented full value={period} onChange={(p) => { setPeriod(p); setOffset(0); }} options={[{ value: 'day', label: 'Daily' }, { value: 'week', label: 'Weekly' }, { value: 'month', label: 'Monthly' }, { value: 'year', label: 'Yearly' }, { value: 'custom', label: 'Custom' }]} /></div>

      {period === 'day' && (
        <div className="mt-4 print:hidden">
          <label className="text-xs font-semibold text-silver">Day<input type="date" aria-label="Day" className="field mt-1" value={day} max={todayKey()} onChange={(e) => e.target.value && setDay(e.target.value)} /></label>
        </div>
      )}
      {period === 'custom' && (
        <div className="mt-4 grid grid-cols-2 gap-2 print:hidden">
          <label className="text-xs font-semibold text-silver">From<input type="date" aria-label="From" className="field mt-1" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
          <label className="text-xs font-semibold text-silver">To<input type="date" aria-label="To" className="field mt-1" value={to} min={from} max={todayKey()} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
        </div>
      )}
      <div className="mt-4 flex items-center justify-between">
        <button disabled={period === 'custom'} onClick={() => (period === 'day' ? setDay((d) => addDays(d, -1)) : setOffset((o) => o + 1))} className="grid h-10 w-10 place-items-center rounded-full bg-surface print:hidden" aria-label="Previous"><ChevronLeft size={18} /></button>
        <p className="text-center font-bold">Nutivili AI {kind} report · {r.label}</p>
        <button disabled={period === 'day' ? day >= todayKey() : offset === 0 || period === 'custom'} onClick={() => (period === 'day' ? setDay((d) => addDays(d, 1)) : setOffset((o) => Math.max(0, o - 1)))} className="grid h-10 w-10 place-items-center rounded-full bg-surface disabled:opacity-30 print:hidden" aria-label="Next"><ChevronRight size={18} /></button>
      </div>
      <button onClick={() => void savePdf()} className="btn-primary mt-3 w-full print:hidden" data-testid="report-download"><Download size={17} /> Download {kind} report (PDF)</button>
      <p className="mt-1.5 text-center text-xs text-dim print:hidden">{reportFileName(kind, r.from, r.to)} · overview, charts, every day’s food, water, sleep, activity, plan and weight</p>

      {now.logged === 0 ? (
        <p className="card mt-4 p-5 text-sm text-silver">No food logged in this {periodWord}. Missing days aren’t counted as zero, so there’s nothing to report yet.</p>
      ) : (
        <>
          <section className="card mt-4 p-5">
            <p className="text-sm text-silver">Daily average on the {now.logged} of {length} days you logged · vs previous {periodWord}</p>
            <div className="mt-3 space-y-3">
              {rows.map(([label, value, change, pct]) => (
                <div key={label}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-semibold">{label}</span>
                    <span className="num font-bold">{value} {change && <span className="ml-1 text-xs font-semibold text-silver">{change}</span>}</span>
                  </div>
                  {pct != null && (
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-raised"><div className={cx('h-full rounded-full', pct > 1.15 ? 'bg-warn' : 'bg-accent')} style={{ width: `${Math.min(100, pct * 100)}%` }} /></div>
                  )}
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-dim">Bars show the average against your daily target (fibre vs 30 g, water vs your water goal).</p>
          </section>

          {myExtra.length > 0 && (
            <section className="card mt-4 p-5" data-testid="report-my-nutrients">
              <p className="font-bold">Your nutrients</p>
              <p className="text-xs text-silver">Daily average on the days you logged. Change which ones in Profile → Nutrients I track.</p>
              <NutrientList values={now.extra} incomplete={now.extraGaps} keys={myExtra} />
            </section>
          )}

          {showBars && (
            <section className="card mt-4 p-5" data-testid="report-days">
              <p className="font-bold">Day by day</p>
              <p className="text-xs text-silver">Calories each day. Tap a day to see what you logged. Grey = not logged (not zero).</p>
              <div className="mt-3 flex h-28 items-end gap-[3px]">
                {bars.map((b) => (
                  <button key={b.d} onClick={() => setPicked(b.kcal == null ? null : b.d === picked ? null : b.d)} className="flex h-full flex-1 flex-col justify-end" aria-label={`${fmtDay(b.d)}: ${b.kcal == null ? 'not logged' : `${fmt(b.kcal)} kcal`}`}>
                    <span className={cx('block w-full rounded-t-md', b.kcal == null ? 'h-1.5 bg-line' : picked === b.d ? 'bg-primary' : 'bg-accent/70')} style={b.kcal == null ? undefined : { height: `${Math.max(4, (b.kcal / maxBar) * 100)}%` }} />
                  </button>
                ))}
              </div>
              {picked && (
                <div className="mt-3 rounded-2xl bg-raised p-3" data-testid="report-day-detail">
                  <div className="flex items-center justify-between"><p className="font-semibold">{fmtDay(picked)}</p><button onClick={() => nav(`/history?date=${picked}`)} className="text-sm font-semibold text-accent">Open in Diary</button></div>
                  <ul className="mt-1.5 space-y-1 text-[13px]">{pickedEntries.map((e) => <li key={e.id} className="flex justify-between gap-2"><span className="min-w-0 truncate">{splitName(e.food.name).title} <span className="text-silver">· {fmt(e.grams)} g</span></span><span className="num shrink-0 text-silver">{e.food.per100.kcal == null ? '—' : `${fmt((e.food.per100.kcal * e.grams) / 100)} kcal`}</span></li>)}</ul>
                </div>
              )}
            </section>
          )}

          <section className="card mt-4 p-5" data-testid="report-advice">
            <p className="font-bold">{period === 'day' ? 'For tomorrow' : period === 'month' ? 'Three priorities for next month' : `For the next ${period === 'week' ? 'week' : 'period'}`}</p>
            <ul className="mt-2 space-y-2 text-[14px]">{advice.map((a) => <li key={a} className="flex gap-2"><span className="text-accent">•</span><span>{a}</span></li>)}</ul>
            <button onClick={askReport} className="btn-ghost mt-3 w-full" data-testid="ask-report"><MessageCircle size={16} /> Ask about this report</button>
          </section>

          {period !== 'day' && now.meals.some((m) => m.days) && (
            <section className="card mt-4 p-5">
              <p className="font-bold">Meal patterns</p>
              <ul className="mt-2 space-y-1.5 text-sm">{now.meals.filter((m) => m.days).map((m) => <li key={m.meal} className="flex justify-between gap-2"><span>{mealLabel(m.meal)} <span className="text-silver">· {m.days} of {now.logged} days</span></span><span className="num text-silver">{m.kcal == null ? '—' : `~${fmt(m.kcal)} kcal`}</span></li>)}</ul>
            </section>
          )}

          {(period === 'month' || period === 'year') && (
            <section className="card mt-4 p-5">
              <p className="font-bold">Milestones this {period}</p>
              <ul className="mt-2 space-y-1.5 text-sm">
                <li>Longest logging run: <b className="num">{now.streak} day{now.streak === 1 ? '' : 's'}</b></li>
                <li>Days hitting protein: <b className="num">{now.proteinDays}</b></li>
                <li>Workouts: <b className="num">{now.workouts}</b>{before.logged ? <span className="text-silver"> (previous {period}: {before.workouts})</span> : null}</li>
              </ul>
            </section>
          )}

          <section className="card mt-4 grid grid-cols-2 gap-3 p-5 text-center">
            <div className="rounded-2xl bg-raised py-3"><p className="num text-[22px] font-extrabold">{now.proteinDays}/{now.logged}</p><p className="text-xs text-silver">days hitting protein</p></div>
            <div className="rounded-2xl bg-raised py-3"><p className="num text-[22px] font-extrabold">{now.workouts}</p><p className="text-xs text-silver">workouts · {now.minutes} min{now.km ? ` · ${fmt(now.km, 1)} km` : ''}{st.settings.workoutsPerWeek ? ` · goal ${fmt(st.settings.workoutsPerWeek * length / 7)} days` : ''}</p></div>
            <div className="rounded-2xl bg-raised py-3"><p className="num text-[22px] font-extrabold">{now.lastWeight ? w(now.lastWeight) : '—'}</p><p className="text-xs text-silver">latest weight</p></div>
            <div className="rounded-2xl bg-raised py-3"><p className="num text-[22px] font-extrabold">{now.weightChange == null ? '—' : `${now.weightChange >= 0 ? '+' : '−'}${w(Math.abs(now.weightChange))}`}</p><p className="text-xs text-silver">weight change</p></div>
          </section>

          {now.activities.length > 0 && (
            <section className="card mt-4 p-5">
              <p className="font-bold">Activities</p>
              <ul className="mt-2 space-y-1.5 text-sm">{now.activities.map(([name, a]) => <li key={name} className="flex justify-between gap-2"><span>{name} <span className="text-silver">× {a.n}</span></span><span className="num text-silver">{a.min} min{a.km ? ` · ${fmt(a.km, 1)} km` : ''} · {a.est ? '~' : ''}{fmt(a.kcal)} kcal</span></li>)}</ul>
              <p className="mt-2 text-xs text-dim">Includes activities you added yourself. “~” calories are estimates from the activity, time and your weight.</p>
            </section>
          )}
          {now.top.length > 0 && (
            <section className="card mt-4 p-5">
              <p className="font-bold">Most logged foods</p>
              <ol className="mt-2 space-y-1 text-sm">{now.top.map(([f, n], i) => <li key={f} className="flex justify-between"><span>{i + 1}. {f}</span><span className="text-silver">{n}×</span></li>)}</ol>
            </section>
          )}
          <p className="mt-4 text-xs text-dim">General wellness information from your own logs, not medical advice. Nutrition values come from food-composition databases; scanned portions are estimates.</p>
        </>
      )}
    </div>
  );
}
