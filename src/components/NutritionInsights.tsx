import { energyNum, energyUnit, inUnits } from '@/lib/show';
import { mayOffer } from '@/lib/tastes';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Lightbulb, TriangleAlert } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useFoodDb } from '@/lib/hooks';
import { addDays, todayKey } from '@/lib/dates';
import { dailyGoal, knownTotals, sumEntries } from '@/lib/nutrition';
import { useDetails } from '@/lib/nutrientDetails';
import { NutrientBreakdown, usePriorityNutrients } from './Nutrients';
import { dailyTargets, targetWarnings } from '@/lib/energy';
import { eatingPatterns, foodsRichIn, nutrientGaps , plantNutrients, plantDiversity } from '@/lib/insights';
import { fitsDiet, plantLevel } from '@/lib/goals';
import { foodAllergens } from '@/lib/allergens';
import { splitName } from '@/lib/foods';
import { useAvoid } from './Allergy';
import { fmt } from './ui';

/** Every nutrient as an average day over the chosen range, from the days with food logged. */
export function NutrientAverages({ range }: { range: number }) {
  const entries = useStore((s) => s.entries), profile = useStore((s) => s.profile), mine = usePriorityNutrients();
  const details = useDetails();
  const { days, values, t } = useMemo(() => {
    const from = addDays(todayKey(), 1 - range), today = todayKey();
    const eaten = entries.filter((e) => !e.planned && e.foodId !== 'photo-only' && e.date >= from && e.date <= today), days = new Set(eaten.map((e) => e.date)).size || 1, t = sumEntries(eaten);
    return { days: eaten.length ? days : 0, t, values: Object.fromEntries(Object.entries(knownTotals(t, eaten)).map(([k, v]) => [k, v == null ? null : v / days])) as Record<string, number | null> };
  }, [entries, range, details]); // eslint-disable-line react-hooks/exhaustive-deps
  const goal = profile ? dailyGoal(profile) : 0, targets = profile ? dailyTargets(profile, goal) : null, n = (k: string) => values[k] ?? 0;
  return (
    <section className="card p-5" id="nutrients" aria-label="Nutrients" data-testid="nutrient-averages">
      <div className="flex items-baseline justify-between gap-3"><h2 className="text-lg font-bold tracking-tight">Nutrients</h2>{days > 0 && <span className="text-[13px] font-semibold text-silver">average day · {days} logged</span>}</div>
      {!days ? <p className="mt-1 text-[14px] text-silver">Log food to see your vitamins, minerals and more.</p> : (
        <div className="mt-3">
          <NutrientBreakdown values={values} incomplete={t.incomplete} known={t.known} foods={t.foods} highlight={mine} macros={[
            { key: 'kcal', label: 'Calories', value: n('kcal') == null ? n('kcal') : energyNum(n('kcal')!), target: targets ? energyNum(targets.kcal) : undefined, unit: energyUnit(), incomplete: t.incomplete.kcal },
            { key: 'protein', label: 'Protein', value: n('protein'), target: goal || undefined, unit: 'g' },
            { key: 'carbs', label: 'Carbohydrates', value: n('carbs'), target: targets?.carbs, unit: 'g', incomplete: t.incomplete.carbs },
            { key: 'fat', label: 'Total fat', value: n('fat'), target: targets?.fat, unit: 'g', incomplete: t.incomplete.fat },
            { key: 'fiber', label: 'Fibre', value: n('fiber'), target: targets?.fiber, unit: 'g', incomplete: t.incomplete.fiber },
          ]} />
        </div>
      )}
    </section>
  );
}

/** Nutrients you're often short on this week, with everyday foods that help. */
export function NutrientGaps() {
  const entries = useStore((s) => s.entries);
  const diet = useStore((s) => s.profile?.diet ?? 'all');
  const avoid = useAvoid();
  const { db } = useFoodDb();
  const cuisines = useStore((s) => s.profile?.cuisines);
  const profile = useStore((s) => s.profile);
  const { gaps, loggedDays, unknown, checked } = useMemo(() => nutrientGaps(entries, todayKey(), 7, profile), [entries, profile]);
  const pool = useMemo(() => (db ? [...db.quickPicks, ...db.foods.filter((f) => f.source === 'recipe')].filter((f) => fitsDiet(f, diet) && mayOffer(f.name, cuisines, undefined, f.sourceNote) && !foodAllergens(f, avoid).length) : []), [db, diet, avoid, cuisines]);
  if (loggedDays < 3) return null;
  return (
    <section className="card mt-4 p-5" aria-label="Nutrient gaps">
      <p className="text-[17px] font-bold">Nutrients to watch</p>
      {gaps.length === 0 ? (
        <p className="mt-1 text-[14px] text-silver">{checked < 5
          ? 'Most of the foods you logged don’t list vitamins and minerals, so we can’t tell yet.'
          : `Over your last ${loggedDays} logged days you averaged at least 70% of the daily value for ${unknown ? 'every nutrient we have enough figures for' : 'fibre, vitamins and minerals'}. Nice balance.`}</p>
      ) : (
        <>
          <p className="mt-1 text-[14px] text-silver">Average over your last {loggedDays} logged days, compared with the daily value.</p>
          <ul className="mt-3 space-y-3">
            {gaps.map((g) => {
              const foods = foodsRichIn(g.key, pool);
              return (
                <li key={g.key} className="rounded-2xl bg-raised p-3.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-semibold">{g.label}</p>
                    <p className="num text-[14px] text-silver">{fmt(g.avg, g.avg < 10 ? 1 : 0)} of {fmt(g.dv)} {g.unit} · {g.pct}%</p>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(3, g.pct)}%` }} /></div>
                  {foods.length > 0 && (
                    <p className="mt-2 text-[13px] text-silver">Good sources you could add: {foods.map((f, i) => <span key={f.id}>{i > 0 && ', '}<Link to={`/add?q=${encodeURIComponent(splitName(f.name).title)}`} className="font-semibold text-accent">{splitName(f.name).title.split(',')[0]}</Link></span>)}</p>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      <p className="mt-3 text-[13px] leading-relaxed text-dim">{unknown > 0 && checked >= 5 ? `Left out: ${unknown} nutrient${unknown === 1 ? '' : 's'} most of your foods don’t list. ` : ''}Some foods don’t list every nutrient, so real intake can be higher. General information, not medical advice — if you think you’re deficient, talk to a doctor before taking supplements.</p>
    </section>
  );
}

/** Habits from the last two weeks, in plain words. */
export function EatingPatterns() {
  const entries = useStore((s) => s.entries);
  const profile = useStore((s) => s.profile);
  const goal = profile ? dailyGoal(profile) : 0;
  const items = useMemo(() => eatingPatterns(entries, todayKey(), goal, profile), [entries, goal, profile]);
  if (!items.length) return null;
  return (
    <section className="card mt-4 p-5" aria-label="Your patterns">
      <p className="text-[17px] font-bold">Your patterns</p>
      <p className="mt-1 text-[14px] text-silver">From your last two weeks of logging.</p>
      <ul className="mt-3 space-y-3">
        {items.map((p) => (
          <li key={p.title} className="flex gap-3">
            <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent/10 text-accent"><Lightbulb size={16} /></span>
            <div><p className="font-semibold leading-snug">{p.title}</p><p className="text-[14px] leading-relaxed text-silver">{inUnits(p.body)}</p></div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Flags a target that looks unusual for this person, and explains why. */
export function TargetCheck() {
  const profile = useStore((s) => s.profile);
  const warnings = useMemo(() => {
    if (!profile) return [];
    const goal = dailyGoal(profile);
    return targetWarnings(profile, goal, dailyTargets(profile, goal)?.kcal);
  }, [profile]);
  if (!warnings.length) return null;
  return (
    <section role="note" className="mt-4 rounded-3xl bg-warn/10 p-4 text-ink">
      <p className="flex items-center gap-2 font-semibold text-warn"><TriangleAlert size={17} /> Check your targets</p>
      <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[14px] leading-relaxed">{warnings.map((w) => <li key={w}>{inUnits(w)}</li>)}</ul>
      <Link to="/settings?s=you&edit=1" className="hit mt-2 inline-block text-[14px] font-semibold text-accent">Edit targets</Link>
    </section>
  );
}

/** For vegan / vegetarian / plant-based / flexitarian users: the nutrients plant eaters are told to watch. */
export function PlantNutrients() {
  const entries = useStore((s) => s.entries);
  const profile = useStore((s) => s.profile);
  const goal = profile ? dailyGoal(profile) : 0;
  const level = plantLevel(profile?.diet);
  const show = !!level; // only for people who chose vegetarian, vegan or plant-based
  const { items, loggedDays } = useMemo(() => (show ? plantNutrients(entries, todayKey(), goal, 7, profile) : { items: [], loggedDays: 0 }), [entries, goal, show, profile]);
  if (!show) return null;
  return (
    <section className="card mt-4 p-5" aria-label="Plant-based nutrients" data-testid="plant-nutrients">
      <p className="text-[17px] font-bold">Plant-based nutrients</p>
      {loggedDays < 3 ? (
        <p className="mt-1 text-[14px] text-silver">Log at least 3 days to see your average protein, fibre, iron, calcium, zinc, vitamin D and B12.</p>
      ) : (
        <>
          <p className="mt-1 text-[14px] text-silver">Daily average over your last {loggedDays} logged days, compared with the daily value. Based only on what you logged.</p>
          <ul className="mt-3 space-y-3">
            {items.map((n) => (
              <li key={n.key}>
                <div className="flex items-baseline justify-between gap-3 text-[14px]">
                  <span className="font-semibold">{n.label}</span>
                  <span className="num text-silver">{fmt(n.avg, n.avg < 10 ? 1 : 0)} / {fmt(n.target)} {n.unit} · {n.pct}%{n.known < 0.6 ? ' · partly unknown' : ''}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-raised"><div className={n.pct < 70 ? 'h-full rounded-full bg-amber-500' : 'h-full rounded-full bg-accent'} style={{ width: `${Math.min(100, n.pct)}%` }} /></div>
                {n.key === 'vitB12' && level === 'vegan' && <p className="mt-1 text-[13px] text-dim">B12 comes almost only from animal foods, fortified foods (some plant milks, cereals, nutritional yeast) or supplements.</p>}
              </li>
            ))}
          </ul>
          <p className="mt-4 rounded-2xl bg-raised p-3 text-[13px] leading-relaxed text-silver"><b className="text-ink">Often missing from food tables:</b> iodine (iodised salt, seaweed) and omega-3 (flax, chia, hemp seeds, walnuts). You may be getting more than shown in All nutrients. A food log can’t show a deficiency; for tests or supplements, talk to a doctor or dietitian.</p>
        </>
      )}
    </section>
  );
}

/** How many different plant foods you ate this week and month, to encourage variety. Everyone sees it. */
export function PlantDiversity() {
  const entries = useStore((s) => s.entries);
  const plantDiet = useStore((s) => !!plantLevel(s.profile?.diet));
  const d = useMemo(() => plantDiversity(entries, todayKey()), [entries]);
  const [all, setAll] = useState(false);
  if (!plantDiet || (!d.week.length && !d.month)) return null;
  const diff = d.week.length - d.lastWeek;
  return (
    <section className="card mt-4 p-5" aria-label="Plant variety" data-testid="plant-diversity">
      <p className="text-[17px] font-bold">Plant variety</p>
      <div className="mt-2 flex items-end gap-6">
        <p><span className="num text-[34px] font-extrabold leading-none">{d.week.length}</span> <span className="text-[13px] text-silver">plants this week</span></p>
        <p><span className="num text-[22px] font-bold leading-none">{d.month}</span> <span className="text-[13px] text-silver">in 30 days</span></p>
      </div>
      <p className="mt-2 text-[14px] text-silver">
        Fruit, vegetables, beans, grains, nuts and seeds, including those inside dishes you logged.{d.lastWeek ? ` ${diff >= 0 ? `${diff} more` : `${-diff} fewer`} than last week.` : ''} Many guides suggest aiming for around 30 different plants a week.
      </p>
      {d.newThisWeek.length > 0 && <p className="mt-2 text-[14px]"><b>New this week:</b> {d.newThisWeek.slice(0, 8).join(', ')}{d.newThisWeek.length > 8 ? '…' : ''}</p>}
      <button onClick={() => setAll((v) => !v)} className="mt-2 text-sm font-semibold text-accent">{all ? 'Hide list' : 'See this week’s plants'}</button>
      {all && <p className="mt-2 text-[14px] leading-relaxed text-silver">{d.week.join(', ')}</p>}
    </section>
  );
}
