import { targetsFor } from '@/lib/dayTargets';
import { useStore } from '@/store/useStore';
import { sumEntries, dailyGoal, scale } from './nutrition';
import { dailyTargets } from './energy';
import { ALL_KEYS, isDetail, NUTRIENTS } from './nutrients';
import { loadDetails } from './nutrientDetails';
import { KIND_NAME, reference } from './references';
import { MEAL_LABELS } from './meals';
import { activityName } from './exercise';
import { dayActivity, DEFAULT_MOVE_GOAL, DEFAULT_STEP_GOAL } from './activity';
import { drink } from './show';
import { DAY_PARTS } from './water';
import { hasSleep, napHours, sleepTotal } from './sleep';
import { addDays, formatDay, formatTime, todayKey } from './dates';
import { getPhoto } from './photos';
import type { LogEntry, Meal } from './types';

const r0 = (n: number | null | undefined) => (n == null ? '—' : Math.round(n).toLocaleString());
const r1 = (n: number | null | undefined) => (n == null ? '—' : (Math.round(n * 10) / 10).toLocaleString());
const hm = (h: number) => `${Math.floor(h)}h ${Math.round((h % 1) * 60)}m`;
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export type ReportKind = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

/** "Nutivili_Weekly_Report_2026-12-01_to_2026-12-07.pdf", "Nutivili_Monthly_Report_2026-12.pdf". */
export function reportFileName(kind: ReportKind, from: string, to: string): string {
  const K = kind[0].toUpperCase() + kind.slice(1);
  if (kind === 'daily' || from === to) return `Nutivili_Daily_Report_${from}.pdf`;
  if (kind === 'monthly') return `Nutivili_Monthly_Report_${from.slice(0, 7)}.pdf`;
  if (kind === 'yearly') return `Nutivili_Yearly_Report_${from.slice(0, 4)}.pdf`;
  return `Nutivili_${K}_Report_${from}_to_${to}.pdf`;
}

/** Every date from `from` to `to`, inclusive. */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 400; d = addDays(d, 1)) out.push(d);
  return out;
}

/** A small JPEG (data URL) of a stored food photo, or null when it can't be read. */
async function thumb(id: string, edge = 220): Promise<string | null> {
  try {
    const blob = await getPhoto(id);
    if (!blob) return null;
    const bm = await createImageBitmap(blob);
    const s = Math.min(1, edge / Math.max(bm.width, bm.height));
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(bm.width * s), height: Math.round(bm.height * s) });
    c.getContext('2d')!.drawImage(bm, 0, 0, c.width, c.height);
    bm.close();
    return c.toDataURL('image/jpeg', 0.7);
  } catch { return null; }
}

/** A full daily report (kept for existing callers). */
export function downloadDailyReport(date: string): Promise<void> { return downloadReport(date, date, 'daily'); }

/**
 * A full, printable report for any period, from the same records as Home, Diary, Exercise,
 * Planner and Progress: overview against targets, a calorie chart, a day-by-day table, plan
 * adherence, weight and measurements, then every day in detail (each food with amount and
 * macros by meal, food photos, water with times, sleep, steps and every workout). Values that
 * were never recorded are shown as "not logged", never as zero.
 */
export async function downloadReport(from: string, to: string, kind: ReportKind): Promise<void> {
  const doc = await buildReport(from, to, kind);
  const name = reportFileName(kind, from, to);
  const file = new File([doc.output('blob')], name, { type: 'application/pdf' });
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name.replace(/_/g, ' ').replace('.pdf', '') }); return; }
  } catch (e) { if ((e as Error).name === 'AbortError') return; }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function buildReport(from: string, to: string, kind: ReportKind) {
  await loadDetails(); // amino acids, choline and the rest; without them the report still has everything else
  const st = useStore.getState();
  const days = daysBetween(from, to);
  const inRange = (d: string) => d >= from && d <= to;
  const all = st.entries.filter((e) => inRange(e.date));
  const eaten = all.filter((e) => !e.planned && !e.skipped && e.foodId !== 'photo-only');
  const goal = st.profile ? dailyGoal(st.profile) : null;
  const targets = st.profile && goal ? (days.length === 1 ? targetsFor(from, st, goal) : dailyTargets(st.profile, goal)) : null;
  const kg = st.weights.length ? st.weights[st.weights.length - 1].kg : st.profile?.bodyWeightKg ?? 70;
  const lb = st.settings.bodyUnit === 'lb';
  const wGoal = st.settings.waterGoalMl || (st.profile?.bodyWeightKg ? Math.round(Math.min(4000, Math.max(1500, st.profile.bodyWeightKg * 35)) / 250) * 250 : 2000);
  const stepGoal = st.settings.stepGoal ?? DEFAULT_STEP_GOAL;
  const moveGoal = st.settings.moveGoalKcal ?? DEFAULT_MOVE_GOAL;
  const sleepGoal = st.settings.sleepGoalH ?? 8;
  const single = days.length === 1;

  // One summary per day, shared by the overview, the table and the chart.
  const perDay = days.map((date) => {
    const list = eaten.filter((e) => e.date === date);
    const t = sumEntries(list);
    const act = dayActivity(date, st.steps?.[date], st.exercises, kg);
    return {
      date, list, t, logged: list.length > 0, act,
      water: st.water?.[date] ?? 0,
      sleep: hasSleep(st.sleep?.[date]) ? st.sleep![date] : undefined,
      workouts: st.exercises.filter((x) => x.date === date),
      weight: st.weights.find((w) => w.date === date),
    };
  });
  const logged = perDay.filter((d) => d.logged);
  const periodTotals = sumEntries(eaten);

  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const L = 44, R = 551;
  let y = 54;
  const room = (h = 18) => { if (y + h > 800) { doc.addPage(); y = 54; } };
  const text = (t: string, opts: { size?: number; bold?: boolean; x?: number; gap?: number; color?: number } = {}) => {
    const size = opts.size ?? 10;
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(opts.color ?? 20);
    for (const line of doc.splitTextToSize(t, R - (opts.x ?? L)) as string[]) { room(opts.gap ?? 16); doc.text(line, opts.x ?? L, y); y += opts.gap ?? 16; }
  };
  const heading = (t: string, size = 13) => { y += 8; room(40); doc.setDrawColor(220); doc.line(L, y - 12, R, y - 12); text(t, { size, bold: true, gap: 20 }); };
  const row = (cells: string[], xs: number[], bold = false, color = 20) => {
    room(15);
    doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(9); doc.setTextColor(color);
    cells.forEach((c, i) => {
      const t = doc.splitTextToSize(c, (xs[i + 1] ?? R) - xs[i] - 6)[0] ?? '';
      if (i === 0) doc.text(t, xs[i], y); else doc.text(t, xs[i + 1] ? xs[i + 1] - 8 : R, y, { align: 'right' });
    });
    y += 14;
  };

  // ---- Title
  const title = { daily: 'Daily report', weekly: 'Weekly report', monthly: 'Monthly report', yearly: 'Yearly report', custom: 'Report' }[kind];
  text(`Nutivili AI · ${title}`, { size: 20, bold: true, gap: 24 });
  text(single ? formatDay(from) : `${formatDay(from, { day: 'numeric', month: 'long', year: 'numeric' })} – ${formatDay(to, { day: 'numeric', month: 'long', year: 'numeric' })} (${days.length} days)`, { size: 12 });
  text(`Created ${new Date().toLocaleString()} · times in your device's time zone (${Intl.DateTimeFormat().resolvedOptions().timeZone})`, { size: 8.5, color: 120, gap: 18 });

  // ---- Overview
  heading('Overview');
  const X = [L, 220, 330, 440];
  if (!logged.length) text(single ? 'No food logged on this day.' : 'No food logged in this period. Days without logs are not counted as zero.', { color: 110 });
  else {
    if (!single) text(`Food logged on ${logged.length} of ${days.length} days. Averages use logged days only.`, { size: 9.5, color: 90 });
    row(['', single ? 'Eaten' : 'Daily average', 'Target', single ? 'Left' : 'Days on target'], X, true, 110);
    const nut = (label: string, key: 'kcal' | 'protein' | 'carbs' | 'fat' | 'fiber', target: number | null | undefined, unit: string) => {
      const vals = logged.map((d) => d.t[key]);
      const a = avg(vals)!;
      const hit = target ? vals.filter((v) => (key === 'kcal' ? Math.abs(v - target) <= target * 0.1 : key === 'protein' || key === 'fiber' ? v >= target * 0.9 : v <= target * 1.1)).length : null;
      const star = key !== 'protein' && periodTotals.incomplete[key] ? '*' : '';
      row([label, `${key === 'kcal' ? r0(a) : r1(a)}${unit}${star}`, target ? `${r0(target)}${unit}` : '—', single ? (target ? `${r0(target - a)}${unit}` : '—') : hit == null ? '—' : `${hit} of ${logged.length}`], X);
    };
    nut('Calories', 'kcal', targets?.kcal, ' kcal');
    nut('Protein', 'protein', goal, ' g');
    nut('Carbohydrates', 'carbs', targets?.carbs, ' g');
    nut('Fat', 'fat', targets?.fat, ' g');
    nut('Fibre', 'fiber', targets?.fiber ?? 30, ' g');
    if (Object.values(periodTotals.incomplete).some(Boolean)) text('* At least one food has no value for this nutrient, so the figure is a minimum, not zero-filled.', { size: 8, color: 120 });
    const e = periodTotals.protein * 4 + periodTotals.carbs * 4 + periodTotals.fat * 9;
    if (e > 0) text(`Energy from macros: protein ${Math.round((periodTotals.protein * 4 / e) * 100)}% · carbohydrates ${Math.round((periodTotals.carbs * 4 / e) * 100)}% · fat ${Math.round((periodTotals.fat * 9 / e) * 100)}%`, { size: 9.5 });
    if (!single) text(`Period totals: ${r0(periodTotals.kcal)} kcal · ${r0(periodTotals.protein)} g protein · ${r0(periodTotals.carbs)} g carbohydrates · ${r0(periodTotals.fat)} g fat · ${eaten.length} foods`, { size: 9.5 });
  }
  const wDays = perDay.filter((d) => d.water > 0);
  const sDays = perDay.filter((d) => d.sleep?.hours);
  const stepDays = perDay.filter((d) => d.act.steps != null);
  const workouts = perDay.flatMap((d) => d.workouts);
  y += 4;
  text(`Water: ${wDays.length ? `${drink(avg(wDays.map((d) => d.water))!)} a day on ${wDays.length} logged day${wDays.length > 1 ? 's' : ''} · goal ${drink(wGoal)} met on ${wDays.filter((d) => d.water >= wGoal).length}` : 'not logged'}`, { size: 9.5 });
  text(`Sleep: ${sDays.length ? `${hm(avg(sDays.map((d) => d.sleep!.hours))!)} a night on ${sDays.length} logged night${sDays.length > 1 ? 's' : ''} · goal ${sleepGoal}h met on ${sDays.filter((d) => sleepTotal(d.sleep) >= sleepGoal).length}` : 'not logged'}`, { size: 9.5 });
  text(`Steps: ${stepDays.length ? `${r0(avg(stepDays.map((d) => d.act.steps!)))} a day on ${stepDays.length} day${stepDays.length > 1 ? 's' : ''} · ${r0(stepGoal)} goal met on ${stepDays.filter((d) => d.act.steps! >= stepGoal).length}` : 'not logged'}  ·  Distance: ${perDay.some((d) => d.act.km) ? `${r1(perDay.reduce((a, d) => a + (d.act.km || 0), 0) / (lb ? 1.609344 : 1))} ${lb ? 'mi' : 'km'}` : '—'}`, { size: 9.5 });
  text(`Workouts: ${workouts.length ? `${workouts.length} (${r0(workouts.reduce((a, w) => a + w.minutes, 0))} min, ${workouts.some((w) => !w.manual) ? 'about ' : ''}${r0(workouts.reduce((a, w) => a + w.kcal, 0))} kcal)` : 'none logged'}  ·  Movement goal (${r0(moveGoal)} active kcal) met on ${perDay.filter((d) => d.act.activeKcal >= moveGoal).length} day${days.length > 1 ? 's' : ''}`, { size: 9.5 });

  // ---- Calorie chart (periods only)
  if (!single && logged.length) {
    heading('Calories by day');
    const top = Math.max(targets?.kcal ?? 0, ...perDay.map((d) => d.t.kcal)) * 1.1 || 1;
    const H = 110, W = R - L, n = days.length, bw = Math.max(1.5, (W / n) * 0.7);
    room(H + 30);
    const base = y + H;
    doc.setDrawColor(230); doc.line(L, base, R, base);
    perDay.forEach((d, i) => {
      const x = L + (W / n) * i + ((W / n) - bw) / 2;
      if (d.logged) { const h = (d.t.kcal / top) * H; doc.setFillColor(46, 160, 110); doc.rect(x, base - h, bw, h, 'F'); }
      else { doc.setFillColor(225, 225, 225); doc.rect(x, base - 2, bw, 2, 'F'); }
      if (n <= 31 && (n <= 10 || i % Math.ceil(n / 10) === 0)) { doc.setFontSize(7); doc.setTextColor(120); doc.text(d.date.slice(8), x + bw / 2, base + 10, { align: 'center' }); }
    });
    if (targets?.kcal) { const ty = base - (targets.kcal / top) * H; doc.setDrawColor(220, 90, 130); doc.setLineDashPattern([3, 3], 0); doc.line(L, ty, R, ty); doc.setLineDashPattern([], 0); doc.setFontSize(7); doc.setTextColor(200, 80, 120); doc.text(`target ${r0(targets.kcal)}`, R, ty - 3, { align: 'right' }); }
    y = base + 22;
    text('Grey marks are days with no food logged (not zero).', { size: 8, color: 120 });

    // ---- Day-by-day table
    heading('Day by day');
    const DX = [L, 120, 175, 225, 275, 320, 380, 440, 495];
    row(['Date', 'kcal', 'Protein', 'Carbs', 'Fat', 'Water', 'Steps', 'Sleep', 'Workouts'], DX, true, 110);
    for (const d of perDay) row([formatDay(d.date, { weekday: 'short', day: 'numeric', month: 'short' }), d.logged ? r0(d.t.kcal) : '—', d.logged ? r0(d.t.protein) : '—', d.logged ? r0(d.t.carbs) : '—', d.logged ? r0(d.t.fat) : '—', d.water ? drink(d.water) : '—', d.act.steps != null ? r0(d.act.steps) : '—', d.sleep?.hours ? hm(d.sleep.hours) : '—', d.workouts.length ? `${d.workouts.length} · ${r0(d.workouts.reduce((a, w) => a + w.minutes, 0))}m` : '—'], DX);
    text('“—” means nothing was logged.', { size: 8, color: 120 });
  }

  // ---- Meal plan
  const fromPlan = all.filter((e) => !e.planned && e.planGrams != null);
  const skipped = all.filter((e) => e.skipped);
  const open = all.filter((e) => e.planned && !e.skipped);
  if (fromPlan.length || skipped.length || open.length) {
    heading('Meal plan');
    const done = fromPlan.length + skipped.length;
    text(`Planned foods eaten: ${fromPlan.length} · skipped: ${skipped.length} · not yet marked: ${open.length}${done ? ` · adherence ${Math.round((fromPlan.length / (done + open.filter((e) => e.date < todayKey()).length || 1)) * 100)}% (future plans not counted)` : ''}`, { size: 9.5 });
    const changed = fromPlan.filter((e) => Math.round(e.planGrams!) !== Math.round(e.grams));
    if (changed.length) text(`Eaten in a different amount than planned: ${changed.map((e) => `${e.food.name} (${r0(e.planGrams)} g planned, ${r0(e.grams)} g eaten)`).join('; ')}`, { size: 9 });
    text('Planned foods only count toward totals once marked as eaten.', { size: 8, color: 120 });
  }

  // ---- Weight and body
  const weights = st.weights.filter((w) => inRange(w.date)).sort((a, b) => a.date.localeCompare(b.date));
  const meas = (st.measurements ?? []).filter((m) => inRange(m.date)).sort((a, b) => a.date.localeCompare(b.date));
  if (weights.length || meas.length) {
    heading('Body');
    const W = (k: number) => `${r1(lb ? k / 0.45359237 : k)} ${lb ? 'lb' : 'kg'}`;
    if (weights.length) {
      const ch = weights[weights.length - 1].kg - weights[0].kg;
      text(`Weight: ${weights.length} weigh-in${weights.length > 1 ? 's' : ''}${weights.length > 1 ? ` · ${W(weights[0].kg)} → ${W(weights[weights.length - 1].kg)} (${ch > 0 ? '+' : ''}${r1(lb ? ch / 0.45359237 : ch)} ${lb ? 'lb' : 'kg'})` : ` · ${W(weights[0].kg)}`}`, { size: 9.5 });
      if (weights.length > 1) text(weights.map((w) => `${w.date.slice(5)}: ${W(w.kg)}`).join('  ·  '), { size: 8.5, color: 90 });
    }
    for (const site of [...new Set(meas.map((m) => m.site))]) {
      const list = meas.filter((m) => m.site === site);
      const u = site === 'Body fat' ? '%' : lb ? ' in' : ' cm';
      const v = (m: { cm: number }) => (site === 'Body fat' || !lb ? r1(m.cm) : r1(m.cm / 2.54));
      text(`${site}: ${list.map((m) => `${m.date.slice(5)} ${v(m)}${u}`).join(' · ')}`, { size: 9.5 });
    }
  }

  // ---- Vitamins and minerals: the day, or the daily average over logged days
  if (logged.length) {
    heading(single ? 'Vitamins, minerals and more' : 'Vitamins, minerals and more (daily average)');
    const NX = [L, 260, 360, 450];
    row(['Nutrient', 'Amount', '% of daily amount', 'Note'], NX, true, 110);
    for (const k of ALL_KEYS) {
      if (isDetail(k) && !periodTotals.known[k]) continue; // nothing eaten has a figure for it
      const info = NUTRIENTS[k];
      const v = periodTotals[k] / logged.length;
      if (!periodTotals.known[k]) { row([info.label, 'no data', '—', ''], NX); continue; }
      const ref = reference(k, st.profile), pct = ref.amount ? Math.round((v / ref.amount) * 100) : null;
      const note = periodTotals.incomplete[k] ? 'some foods missing data' : ref.kind === 'limit' && pct != null && pct > 100 ? 'over the limit' : ref.kind ? KIND_NAME[ref.kind].toLowerCase() : '';
      row([info.label, `${info.unit === 'g' ? r1(v) : r0(v)} ${info.unit}`, pct == null ? '—' : `${pct}%`, note], NX);
    }
    text('Daily amounts are the US National Academies’ figures for your age and sex, or US FDA general values when those aren’t known.', { size: 8, color: 120 });
  }

  // ---- Every day in detail
  let photos = 0;
  for (const d of perDay) {
    const anything = d.logged || d.water || d.sleep || d.workouts.length || d.act.steps != null || d.weight || all.some((e) => e.date === d.date);
    if (!single && !anything) continue;
    if (!single) { doc.addPage(); y = 54; text(formatDay(d.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), { size: 15, bold: true, gap: 20 }); }
    if (!single) text(d.logged ? `${r0(d.t.kcal)} kcal${targets?.kcal ? ` of ${r0(targets.kcal)}` : ''} · ${r1(d.t.protein)} g protein${goal ? ` of ${r0(goal)}` : ''} · ${r1(d.t.carbs)} g carbohydrates · ${r1(d.t.fat)} g fat` : 'No food logged.', { size: 10 });

    heading('Food by meal', single ? 13 : 11.5);
    if (!d.logged) text('No food logged on this day.', { color: 110 });
    const FX = [L, 250, 310, 370, 420, 470];
    const byMeal = new Map<Meal, LogEntry[]>();
    for (const e of [...d.list].sort((a, b) => a.loggedAt - b.loggedAt)) byMeal.set(e.meal, [...(byMeal.get(e.meal) ?? []), e]);
    for (const [meal, list] of byMeal) {
      const t = sumEntries(list);
      y += 2; text(`${MEAL_LABELS[meal] ?? meal}  ·  ${r0(t.kcal)} kcal · ${r1(t.protein)} g protein`, { bold: true, size: 10.5, gap: 15 });
      row(['Food', 'Amount', 'kcal', 'Protein', 'Carbs', 'Fat'], FX, true, 110);
      for (const e of list) {
        const p = e.food.per100;
        row([`${e.food.name}${e.food.state && e.food.state !== 'na' ? ` (${e.food.state})` : ''}`, `${r0(e.grams)} g`, r0(scale(p.kcal, e.grams)), `${r1(scale(p.protein, e.grams))} g`, `${r1(scale(p.carbs ?? null, e.grams))} g`, `${r1(scale(p.fat ?? null, e.grams))} g`], FX);
        const src = [e.food.source, e.time ?? formatTime(e.loggedAt), e.planGrams != null ? 'from meal plan' : '', e.note].filter(Boolean).join(' · ');
        if (src) text(src, { size: 7.5, color: 130, x: L + 8, gap: 12 });
      }
    }
    const pl = all.filter((e) => e.date === d.date && (e.planned || e.skipped));
    if (pl.length) { y += 4; text(`Planned, not counted: ${pl.map((e) => `${e.food.name}${e.skipped ? ' (skipped)' : ''}`).join(', ')}`, { size: 8.5, color: 120 }); }
    const shots = all.filter((e) => e.date === d.date && e.photoId);
    if (shots.length && photos < 60) {
      const imgs = (await Promise.all(shots.slice(0, 8).map((e) => thumb(e.photoId!)))).filter(Boolean) as string[];
      if (imgs.length) {
        heading('Food photos', 11.5); room(80);
        imgs.forEach((src, i) => { try { doc.addImage(src, 'JPEG', L + i * 64, y - 6, 58, 58); } catch { /* unreadable image */ } });
        y += 64; photos += imgs.length;
      }
    }

    heading('Water', single ? 13 : 11.5);
    const drinks = st.waterLog?.[d.date] ?? [];
    text(d.water ? `${drink(d.water)} of a ${drink(wGoal)} goal${d.water >= wGoal ? ' (goal met)' : ''}.` : 'Not logged.', { size: 9.5 });
    for (const p of DAY_PARTS) {
      const ml = drinks.filter((x) => x.part === p.v).reduce((a, x) => a + x.ml, 0);
      if (ml) text(`${p.label}: ${drink(ml)} (${drinks.filter((x) => x.part === p.v).map((x) => `${drink(x.ml)} at ${formatTime(x.at)}`).join(', ')})`, { size: 9 });
    }

    heading('Sleep', single ? 13 : 11.5);
    const s = d.sleep;
    text(s ? `${hm(sleepTotal(s))} of a ${sleepGoal}h goal${s.naps?.length ? ` (night ${hm(s.hours)}, naps ${hm(napHours(s))})` : ''}${s.bed && s.wake ? `, ${s.bed} to ${s.wake}` : ''}${s.quality ? ` · felt ${s.quality === 'ok' ? 'okay' : s.quality}` : ''}` : 'Not logged.', { size: 9.5 });

    heading('Activity & movement', single ? 13 : 11.5);
    const a = d.act;
    text(`Steps: ${a.steps != null ? `${r0(a.steps)} of ${r0(stepGoal)}` : 'not logged'}  ·  Distance: ${a.km ? `${r1(lb ? a.km / 1.609344 : a.km)} ${lb ? 'mi' : 'km'}` : '—'}  ·  Active calories: ${a.activeKcal ? `${a.estimated ? 'about ' : ''}${r0(a.activeKcal)} of ${r0(moveGoal)} kcal` : '—'}  ·  Active minutes: ${r0(a.minutes)}`, { size: 9.5 });
    for (const e of d.workouts) {
      text(`• ${activityName(e)}${e.time ? ` at ${e.time}` : ''}: ${e.minutes} min, ${e.manual ? '' : '~'}${r0(e.kcal)} kcal${e.km ? `, ${r1(e.km)} km` : ''}${e.steps ? `, ${r0(e.steps)} steps` : ''}${e.detail?.sets ? `, ${e.detail.sets}×${e.detail.reps ?? '?'}${e.detail.weightKg ? ` @ ${e.detail.weightKg} kg` : ''}` : ''}${e.note ? ` (${e.note})` : ''}`, { size: 9.5, x: L + 6 });
    }
    if (d.weight) { heading('Weight', single ? 13 : 11.5); text(`${r1(lb ? d.weight.kg / 0.45359237 : d.weight.kg)} ${lb ? 'lb' : 'kg'}`); }
  }

  // ---- Summary
  heading('Summary');
  const lines: string[] = [];
  if (logged.length) lines.push(`${single ? 'You ate' : 'On logged days you averaged'} ${r0(avg(logged.map((d) => d.t.kcal)))} kcal and ${r0(avg(logged.map((d) => d.t.protein)))} g protein${targets?.kcal ? ` against targets of ${r0(targets.kcal)} kcal and ${r0(goal)} g` : ''}.`);
  else lines.push('No food was logged in this period.');
  if (!single) lines.push(`Food was logged on ${logged.length} of ${days.length} days; water on ${wDays.length}; sleep on ${sDays.length}; ${workouts.length} workout${workouts.length === 1 ? '' : 's'}.`);
  if (weights.length > 1) lines.push(`Weight changed by ${r1(((weights[weights.length - 1].kg - weights[0].kg) / (lb ? 0.45359237 : 1)))} ${lb ? 'lb' : 'kg'}.`);
  lines.forEach((l) => text(l, { size: 10 }));
  y += 10;
  text('Active calories are movement only, not your total daily energy use; “~” and “about” mean estimated. General wellness information from your own logs, not medical advice. Food values come from official food-composition tables and pack labels; scanned portions are estimates.', { size: 8, color: 120 });

  // Page numbers
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(140); doc.text(`Nutivili AI · ${title} · page ${i} of ${pages}`, R, 826, { align: 'right' }); }
  return doc;
}
