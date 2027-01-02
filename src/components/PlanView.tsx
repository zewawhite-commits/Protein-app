import { aiAllowed } from '@/lib/aiOk';
import { energy, energyNum } from '@/lib/show';
import { activeOf, daysOf, planDayOn } from '@/lib/planShelf';
import { planFood } from '@/lib/planPlaces';
import { here, sayWhereSaved } from '@/lib/sayWhereSaved';
import { PlanBar, usePlanActions } from './PlanBar';
import { applyPantry, makeItem, mergeItems, newList } from '@/lib/grocery';
import { AllergyTextBanner } from './Allergy';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookmarkCheck, CalendarDays, ChevronRight, Download, Lightbulb, Loader2, RefreshCw, Share2, ShoppingCart } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useAllFoods, useDay, useFoodDb } from '@/lib/hooks';
import { buildIndex } from '@/lib/recipeIndex';
import { fitsDiet } from '@/lib/goals';
import { splitName } from '@/lib/foods';
import { dailyTargets } from '@/lib/energy';
import { nutrientsFor } from '@/lib/nutrition';
import { addDays, fromKey, todayKey } from '@/lib/dates';
import { toCookWith } from '@/lib/leftovers';
import { FOCUS, MINUTES, dailyBudget, planAsk, planCost, repeats, type FocusKey } from '@/lib/planChoices';
import { useDetails, valueOf } from '@/lib/nutrientDetails';
import { NUTRIENTS } from '@/lib/nutrients';
import { reference } from '@/lib/references';
import { money, pricesFor } from '@/lib/shopCountry';
import { planFloor, raisePlan, type DayPlan, type PlanItem } from '@/lib/plan';
import type { Food } from '@/lib/types';
import { useCoachContext } from '@/pages/Coach';
import { aiHeaders } from '@/lib/premium';
import { useHasTier } from '@/lib/perks';
import type { CoachContext } from '@/lib/coach';
import { SignInButtons } from './SignIn';
import { PlanBadge } from './PlanBadge';
import { FoodVisual } from './FoodIcon';
import { FoodSheet } from './FoodSheet';
import { MacroBar } from './Nutrients';
import { Sheet, cx, fmt } from './ui';
import { haptic, tappedTwice, toast } from './fx';

/**
 * Change a plan with AI (Plus): `only` = replace that one meal; otherwise `ask` says what to change.
 * Used by "New idea" on a meal and by the coach chat. Throws with `premium`/`signIn` set when relevant.
 */
export async function editPlanAI(context: CoachContext, current: DayPlan, ask: string, only?: number): Promise<DayPlan> {
  await aiAllowed();
  const res = await fetch('/api/plan', { method: 'POST', headers: await aiHeaders(), signal: AbortSignal.timeout(90_000), body: JSON.stringify({ context, current, request: ask, only }) });
  const isJson = res.headers.get('content-type')?.includes('application/json');
  if (!isJson || res.status === 404 || res.status === 501) throw new Error('Plan changes aren’t switched on yet.');
  const data = (await res.json()) as DayPlan & { error?: string };
  if (res.status === 401) throw Object.assign(new Error(data.error || 'Sign in first.'), { signIn: true });
  if (res.status === 402) throw Object.assign(new Error(data.error || 'AI meal ideas come with Plus.'), { premium: true });
  if (!res.ok) throw new Error(data.error || 'Could not change the plan.');
  return { title: data.title, meals: data.meals, tips: data.tips };
}

const MEAL_LABEL = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' } as const;
const IDEAS = ['Cheap and simple', 'High protein', 'Vegetarian day', 'Vegan day', 'Training day', 'Mix of world foods'];

/** An AI eating plan for today: foods and portions picked by AI, every number calculated from the database. */
export function PlanView() {
  const context = useCoachContext();
  const saved = useStore((s) => s.savedPlans);
  const savePlan = useStore((s) => s.savePlan);
  const updateSavedPlan = useStore((s) => s.updateSavedPlan);
  // Opened from somewhere (?open=id): that one; otherwise the one in use, else the latest.
  const opened = new URLSearchParams(location.search).get('open');
  const [savedId, setSavedId] = useState<string | null>(() => (saved.find((x) => x.id === opened) ?? activeOf(saved) ?? saved.find((x) => !useStore.getState().settings.coachCreations?.[x.id]?.archived))?.id ?? null);
  const kept = saved.find((x) => x.id === savedId) ?? null;
  // A plan is kept as a draft the moment it's made, so closing the app never loses it.
  const week = useMemo(() => (kept?.days && kept.days.length > 1 ? kept.days : null), [kept]), plan = kept && !week ? kept.plan : null;
  const marks = useStore((s) => s.settings.coachCreations);
  const [making, setMaking] = useState(!opened || !kept);
  const acts = usePlanActions('meal', savedId);
  const doing = new URLSearchParams(location.search).get('do');
  // Coach's "Let's personalise it" opens this with ?ask=…&days=N&go=1 (go = start straight away).
  const url = new URLSearchParams(location.search);
  const [ask, setAsk] = useState(() => url.get('ask') ?? '');
  const budget = useStore((s) => s.settings.planBudget ?? '');
  const updateSettings = useStore((s) => s.updateSettings);
  const [focus, setFocus] = useState<FocusKey[]>([]);
  const [minutes, setMinutes] = useState(0);
  /** Their choices and budget in words for the AI. No prices or currencies are written. */
  const pantryAll = useStore((st) => st.pantry), atHome = useMemo(() => toCookWith(pantryAll, todayKey()), [pantryAll]);
  const [useHome, setUseHome] = useState(true);
  const withBudget = (extra: string, notAgain?: string[]) => planAsk(extra, { budget, focus, minutes, notAgain, pantry: useHome ? atHome : undefined });
  const [state, setState] = useState<{ busy: boolean; error?: string; premium?: boolean; signIn?: boolean }>({ busy: false });
  const [span, setSpanDays] = useState<number>(() => { const n = Number(url.get('days')); return [1, 3, 7, 14].includes(n) ? n : 1; });
  const todayIdx = (p: typeof kept) => { const n = p && activeOf(saved)?.id === p.id ? planDayOn(p, todayKey()) : null; return n ?? 0; };
  const [dayIdx, setDayIdx] = useState(() => todayIdx(kept));
  const at = Math.min(dayIdx, (week?.length ?? 1) - 1);
  /** "Thu 2" once it has dates, otherwise "Day 2". */
  const dayName = (i: number, long = false) => (kept?.startDate ? fromKey(addDays(kept.startDate, i)).toLocaleDateString(undefined, long ? { weekday: 'long' } : { weekday: 'short', day: 'numeric' }) : `Day ${i + 1}`);
  const change = (next: DayPlan, i = 0, ai = false) => { if (!savedId) return; updateSavedPlan(savedId, next, { day: i, ai }); acts.refresh(); };

  /** Several days (3, 7 or 14) made at the same time, each a little different. */
  async function makeWeek(extra0 = ask, n = span) {
    const extra = withBudget(extra0);
    haptic();
    setState({ busy: true });
    const days = Array.from({ length: n }, (_, i) => addDays(todayKey(), i));
    const THEMES = ['a familiar favourite', 'something from a different cuisine', 'quick and simple', 'a hearty one', 'light and fresh', 'a weekend treat that still fits', 'batch-cook friendly'];
    try { await aiAllowed(); } catch (e) { return setState({ busy: false, error: (e as Error).message }); }
    const headers = await aiHeaders(), tastes = context.cuisines ?? [];
    const results = await Promise.allSettled(days.map((d, i) => fetch('/api/plan', {
      method: 'POST', headers, signal: AbortSignal.timeout(90_000),
      body: JSON.stringify({ context, request: `${extra ? `${extra}. ` : ''}This is ${fromKey(d).toLocaleDateString('en-GB', { weekday: 'long' })}, day ${i + 1} of a ${n}-day plan — make it ${THEMES[i % THEMES.length]} and different from the other days.${tastes.length > 1 ? ` Lead with ${tastes[i % tastes.length]} food.` : ''}` }),
    }).then(async (res) => {
      const data = (await res.json().catch(() => ({}))) as DayPlan & { error?: string };
      if (res.status === 401) throw Object.assign(new Error(data.error || 'Sign in first.'), { signIn: true });
      if (res.status === 402) throw Object.assign(new Error(data.error || 'Weekly plans are part of Plus.'), { premium: true });
      if (!res.ok) throw new Error(data.error || 'Could not make that day.');
      return { date: d, plan: data };
    })));
    const ok = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
    const firstErr = results.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
    if (!ok.length) {
      const e = firstErr?.reason as Error & { signIn?: boolean; premium?: boolean };
      setState({ busy: false, error: e?.name === 'TimeoutError' ? 'That took too long — tap to try again.' : e?.message, signIn: e?.signIn, premium: e?.premium });
      return;
    }
    const made = savePlan({ title: `${ok.length}-day plan: ${ok[0].plan.title}`.slice(0, 80), plan: ok[0].plan, days: ok.map((d) => d.plan), startDate: days[0], status: 'draft' });
    setDayIdx(0); setSavedId(made.id); setMaking(false); here('plan&sub=ai', made.id);
    setState({ busy: false, error: ok.length < n ? `${n - ok.length} day${n - ok.length > 1 ? 's' : ''} didn’t come through — tap Make again to fill them.` : undefined });
  }

  /** One tap makes just this day again, different from the days around it. */
  const [renewDay, setRenewDay] = useState(false);
  async function newDay(i: number) {
    if (!week || renewDay) return;
    haptic(); setRenewDay(true);
    try {
      const others = week.flatMap((d) => d.meals.map((m) => m.title));
      await aiAllowed();
      const res = await fetch('/api/plan', { method: 'POST', headers: await aiHeaders(), signal: AbortSignal.timeout(90_000), body: JSON.stringify({ context, request: withBudget(ask, [...new Set(others)]) }) });
      const d = (await res.json().catch(() => ({}))) as DayPlan & { error?: string };
      if (!res.ok || !Array.isArray(d.meals)) throw new Error(d.error || 'Could not make that day.');
      change(d, i, true);
      toast('New day ready');
    } catch (e) { toast((e as Error).name === 'TimeoutError' ? 'That took too long. Try again.' : (e as Error).message); } finally { setRenewDay(false); }
  }

  async function make(extra0 = ask) {
    const extra = withBudget(extra0);
    haptic();
    setState({ busy: true });
    try {
      await aiAllowed();
      const res = await fetch('/api/plan', {
        method: 'POST',
        headers: await aiHeaders(),
        body: JSON.stringify({ context, request: extra }),
        signal: AbortSignal.timeout(90_000),
      });
      const isJson = res.headers.get('content-type')?.includes('application/json');
      if (!isJson || res.status === 404 || res.status === 501) throw new Error('Eating plans aren’t switched on yet. They will work once the AI key is added on the server.');
      const data = (await res.json()) as DayPlan & { error?: string; premium?: boolean };
      if (res.status === 401) return setState({ busy: false, error: data.error, signIn: true });
      if (res.status === 402) return setState({ busy: false, error: data.error, premium: true });
      if (!res.ok) throw new Error(data.error || 'Could not make a plan.');
      const made = savePlan({ title: data.title || 'Meal plan', plan: { title: data.title, meals: data.meals, tips: data.tips }, startDate: todayKey(), status: 'draft' });
      setSavedId(made.id); setMaking(false); here('plan&sub=ai', made.id);
      setState({ busy: false });
    } catch (e) {
      const slow = (e as Error).name === 'TimeoutError' || (e as Error).name === 'AbortError';
      setState({ busy: false, error: slow ? 'That took too long — tap to try again. Simpler requests are quicker.' : (e as Error).message });
    }
  }

  // Every plan is added up from the food records: a day below the person's minimum gets bigger portions.
  const { db } = useFoodDb();
  const custom = useStore((s) => s.customFoods);
  const floor = planFloor(context);
  useEffect(() => {
    if (!db) return;
    if (!kept) return;
    const check = (p: DayPlan) => raisePlan(p, floor, (it) => planFood(it, custom, db.byId)?.per100.kcal);
    const days = daysOf(kept), next = days.map(check);
    // Part of making the plan, not a change to keep a version of.
    if (next.some((d, i) => d !== days[i])) useStore.getState().patchSavedPlan(kept.id, { plan: next[0], ...(kept.days && { days: next }) });
  }, [db, custom, floor, kept]);

  // Started from Coach's "Let's personalise it" → Continue: make the plan straight away, once.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || url.get('go') !== '1' || !context) return;
    started.current = true;
    // Gone from the address at once: opening the app again must not make (and pay for) the plan twice.
    here('plan&sub=ai');
    void (span > 1 ? makeWeek() : make());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [context]);

  return (
    <div className="space-y-4 pb-6">
      <PlanBadge needs="plus" what="Personalised meal plans" free="1 a month on Free" />
      {!making && <button onClick={() => { haptic(); setMaking(true); }} className="btn-ghost w-full !h-11 text-[15px]" data-testid="plan-another"><CalendarDays size={16} /> Make another plan</button>}
      {making && <section className="card p-5">
        <p className="flex items-center gap-2 text-[17px] font-semibold"><CalendarDays size={17} className="text-accent" /> Your eating plan</p>
        <p className="mt-1 text-sm text-silver">Meals built around your goals, targets, the cuisines you enjoy and anything you avoid.</p>
        <div className="mt-3 flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Plan for">
          <span className="w-full text-[14px] text-silver">Plan for</span>
          {([[1, 'Today'], [3, '3 days'], [7, '7 days'], [14, '14 days']] as const).map(([v, l]) => <button key={v} role="radio" aria-checked={span === v} onClick={() => setSpanDays(v)} className={cx('chip !h-9 text-[14px]', span === v && 'chip-on')} data-testid={`plan-days-${v}`}>{l}</button>)}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {IDEAS.map((i) => <button key={i} onClick={() => setAsk((a) => (a === i ? '' : i))} className={cx('chip !h-9', ask === i && 'chip-on')}>{i}</button>)}
        </div>
        {atHome.length > 0 && <button type="button" aria-pressed={useHome} onClick={() => { haptic(); setUseHome((x) => !x); }} className={cx('chip mt-3 !h-10', useHome && 'chip-on')} data-testid="plan-pantry">Use what I have at home ({atHome.length})</button>}
        <details className="mt-3" data-testid="plan-more">
          <summary className="cursor-pointer py-1 text-[14px] font-semibold text-accent">Nutrients and cooking time{focus.length || minutes ? ` (${focus.length + (minutes ? 1 : 0)})` : ''}</summary>
          <p className="mt-2 text-[14px] text-silver">Rich in (up to 3)</p>
          <div className="mt-1.5 flex flex-wrap gap-2" role="group" aria-label="Nutrients to focus on">
            {FOCUS.map(([k, l]) => <button key={k} aria-pressed={focus.includes(k)} onClick={() => setFocus((f) => (f.includes(k) ? f.filter((x) => x !== k) : f.length < 3 ? [...f, k] : f))} className={cx('chip !h-9', focus.includes(k) && 'chip-on')} data-testid={`plan-focus-${k}`}>{l}</button>)}
          </div>
          <p className="mt-3 text-[14px] text-silver">Time for each meal</p>
          <div className="mt-1.5 flex flex-wrap gap-2" role="group" aria-label="Time for each meal">
            {MINUTES.map((m) => <button key={m} aria-pressed={minutes === m} onClick={() => setMinutes((x) => (x === m ? 0 : m))} className={cx('chip !h-9', minutes === m && 'chip-on')} data-testid={`plan-minutes-${m}`}>{m} min or less</button>)}
          </div>
        </details>
        <input value={ask} onChange={(e) => setAsk(e.target.value)} maxLength={300} placeholder="Anything else? e.g. ‘no cooking at lunch’" className="field mt-3" />
        <label className="mt-3 block"><span className="text-[14px] font-semibold text-silver">Budget (optional)</span>
          <input value={budget} onChange={(e) => updateSettings({ planBudget: e.target.value.slice(0, 60) })} maxLength={60} placeholder="Your budget and currency, or e.g. ‘tight this week’" className="field mt-1" data-testid="plan-budget" />
        </label>
        <button onClick={() => (span > 1 ? makeWeek() : make())} disabled={state.busy} className="btn-primary mt-3 w-full" data-testid="plan-make">
          {state.busy ? <><Loader2 size={18} className="animate-spin" /> {span > 1 ? `Building your ${span} days…` : 'Building your day…'}</> : span > 1 ? (week ? `Make a new ${span}-day plan` : `Make my ${span}-day plan`) : plan ? 'Make a new plan' : 'Make my plan for today'}
        </button>
        <Link to={`/?date=${addDays(todayKey(), 1)}`} className="mt-2 block text-center text-sm font-semibold text-accent">Prefer to plan it yourself? Add foods to any future day →</Link>
        {state.error && (
          <p className="mt-3 rounded-2xl bg-raised px-3 py-2 text-sm text-silver">
            {state.error} {state.premium && <Link to="/premium" className="font-semibold text-accent">See plans</Link>}
          </p>
        )}
        {state.signIn && (
          <div className="mt-3"><SignInButtons /></div>
        )}
      </section>}

      {making && saved.length > 0 && (
        <section>
          <div className="mb-2 flex items-baseline justify-between px-1"><p className="text-[15px] font-semibold">Your plans</p><Link to="/my-plans?type=plan" className="text-[14px] font-semibold text-accent" data-testid="all-plans">See all</Link></div>
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 no-scrollbar">
            {saved.filter((p) => !marks?.[p.id]?.archived).slice(0, 12).map((p) => (
              <button key={p.id} onClick={() => { haptic(); setSavedId(p.id); setDayIdx(todayIdx(p)); }} className={cx('chip shrink-0', savedId === p.id && 'chip-on')}>
                <BookmarkCheck size={15} /> {p.title}
              </button>
            ))}
          </div>
        </section>
      )}

      {kept && <PlanBar kind="meal" id={kept.id} onGone={() => { setSavedId(null); setMaking(true); }} onOpen={(id) => { setSavedId(id); setDayIdx(0); }} />}
      {doing && kept && <p className="px-1 text-[15px]" data-testid="plan-hint">{doing === 'portions' ? 'Pick ½, 1 or 1½ under a meal to change its portion.' : 'On the meal you want to change, tap Swap, Choose a recipe or New idea.'}</p>}
      {week && (
        <section className="space-y-3">
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 no-scrollbar">
            {week.map((_, i) => <button key={i} onClick={() => { haptic(); setDayIdx(i); }} aria-pressed={i === at} className={cx('chip shrink-0', i === at && 'chip-on')} data-testid="plan-day">{dayName(i)}</button>)}
          </div>
          <PlanTools plans={week.map((d, i) => ({ label: dayName(i, true), plan: d }))} />
          {repeats(week).filter((r) => r.days.includes(at)).map((r) => (
            <p key={r.title} className="px-1 text-[14px] text-silver" data-testid="plan-repeat">{r.title} is also planned on {r.days.filter((x) => x !== at).map((x) => dayName(x, true)).join(' and ')}. “New idea” changes just that meal.</p>
          ))}
          <button onClick={() => void newDay(at)} disabled={renewDay} className="btn-ghost w-full !h-11 text-[14px]" data-testid="plan-new-day">{renewDay ? <><Loader2 size={15} className="animate-spin" /> Making a new day…</> : <><RefreshCw size={15} /> Make a new {dayName(at, true)}</>}</button>
          <PlanCard focus={focus} minutes={minutes} key={`${kept!.id}:${at}`} planId={kept!.id} date={kept?.startDate ? [addDays(kept.startDate, at), todayKey()].sort()[1] : todayKey()} plan={week[at]} onChange={(next, ai) => change(next, at, ai)} />
        </section>
      )}

      {plan && <PlanTools plans={[{ label: 'Today', plan }]} />}
      {plan && <PlanCard key={kept!.id} planId={kept!.id} focus={focus} minutes={minutes} plan={plan} onChange={(next, ai) => change(next, 0, ai)} />}
    </div>
  );
}

function PlanCard({ plan, planId, onChange, date = todayKey(), focus, minutes }: { focus: FocusKey[]; minutes: number; plan: DayPlan; planId: string; onChange: (p: DayPlan, ai?: boolean) => void; date?: string }) {
  const nav = useNavigate();
  const context = useCoachContext();
  const plus = useHasTier('plus');
  const [renewing, setRenewing] = useState<number | null>(null);
  /** A new AI idea for just this meal (Plus); the rest of the day stays as it is. */
  async function newIdea(i: number) {
    if (!plus) { toast('New AI meal ideas come with Plus. Swap and Choose a recipe are free.'); nav('/premium'); return; }
    haptic();
    setRenewing(i);
    try {
      const next = await editPlanAI(context, plan, '', i);
      onChange(next, true);
      undone(i);
      toast(`New ${MEAL_LABEL[next.meals[i]?.meal ?? 'lunch'].toLowerCase()}: ${next.meals[i]?.title ?? ''}`);
    } catch (e) {
      const err = e as Error & { premium?: boolean };
      toast(err.name === 'TimeoutError' ? 'That took too long — try again.' : err.message);
      if (err.premium) nav('/premium');
    } finally { setRenewing(null); }
  }
  const { db } = useFoodDb();
  const custom = useStore((s) => s.customFoods);
  const profile = useStore((s) => s.profile);
  const { goal } = useDay(todayKey());
  const targets = profile ? dailyTargets(profile, goal) : null;
  const [open, setOpen] = useState<{ food: Food; grams: number } | null>(null);
  // Portions and swapped meals are saved with the plan. `done`: what was already added (no double logging).
  const undone = (i: number) => setDone((x) => { const n = { ...x }; delete n[i]; return n; });
  const setMeal = (i: number, m: Partial<DayPlan['meals'][number]>) => onChange({ ...plan, meals: plan.meals.map((x, k) => (k === i ? { ...x, ...m } : x)) });
  const putDish = (i: number, name: string, food: Food) => { setMeal(i, { title: name, mine: true, scale: undefined, minutes: undefined, items: [{ name, localName: '', searchQueries: [name], grams: food.portions?.[0]?.grams ?? 300, foodId: food.id }] }); undone(i); haptic(); };
  const [done, setDone] = useState<Record<number, 'plan' | 'log'>>({});
  const [picking, setPicking] = useState<number | null>(null);
  const [pq, setPq] = useState('');
  const addEntry = useStore((s) => s.addEntry);
  const saveMeal = useStore((s) => s.saveMeal);
  const foods = useAllFoods();
  const library = useMemo(() => (foods ? buildIndex(foods) : []), [foods]);

  const matched = useMemo(
    () => (db ? plan.meals.map((m, i) => {
      const k = m.scale ?? 1, rows = m.items.map((it) => ({ it: { ...it, grams: Math.round(it.grams * k) }, food: planFood(it, custom, db.byId) }));
      return { ...m, rows, n: i };
    }) : []),
    [db, plan, custom],
  );
  /** Another dish for this meal from the recipe library: same kind of meal, similar calories. */
  function swapMeal(i: number) {
    const m = matched[i];
    const kcal = m.rows.reduce((t, r) => t + (r.food ? (r.food.per100.kcal ?? 0) * r.it.grams / 100 : 0), 0) || 500;
    const want = m.meal === 'breakfast' ? 'Breakfast' : m.meal === 'snack' ? 'Snacks & street food' : null;
    const pool = library.filter((r) => (want ? r.type === want : r.type === 'Mains' || r.type === 'Soups & stews') && fitsDiet(r.food, profile?.diet ?? 'all'));
    const fits = pool.filter((r) => { const g = r.food.portions?.[0]?.grams ?? 300; const k = (r.food.per100.kcal ?? 0) * g / 100; return k > kcal * 0.7 && k < kcal * 1.3; });
    const list = fits.length ? fits : pool;
    if (!list.length) { toast('No other dish found yet'); return; }
    const r = list[Math.floor(Math.random() * list.length)];
    putDish(i, r.name, r.food);
  }
  function addMeal(i: number, how: 'plan' | 'log') {
    if (tappedTwice(`planmeal:${i}`)) return;
    const m = matched[i];
    const rows = m.rows.filter((r) => r.food);
    for (const r of rows) addEntry({ date: how === 'log' && date > todayKey() ? todayKey() : date, meal: m.meal, food: r.food!, grams: r.it.grams, planned: how === 'plan', fromPlan: planId });
    setDone((x) => ({ ...x, [i]: how }));
    haptic(15);
    toast(how === 'plan' ? `${MEAL_LABEL[m.meal]} added to your meal plan (not counted until eaten)` : `${MEAL_LABEL[m.meal]} logged to your diary`);
  }
  // Plan totals, calculated from the matched database records (unmatched items are left out).
  const totals = useMemo(() => {
    const t = { kcal: 0, protein: 0, carbs: 0, fat: 0, missing: 0 };
    for (const m of matched) for (const r of m.rows) {
      if (!r.food) { t.missing++; continue; }
      const n = nutrientsFor(r.food.per100, r.it.grams);
      t.kcal += n.kcal ?? 0; t.protein += n.protein; t.carbs += n.carbs ?? 0; t.fat += n.fat ?? 0;
    }
    return t;
  }, [matched]);

  // The nutrients they asked for, added up from the same records. A food with no value is said, not guessed.
  useDetails(focus.length > 0);
  const rich = focus.map((k) => {
    let sum = 0, unknown = 0;
    for (const m of matched) for (const r of m.rows) { const v = r.food && (k === 'fiber' ? r.food.per100.fiber : valueOf(r.food, k)); if (v == null) unknown++; else sum += (v * r.it.grams) / 100; }
    return { k, label: FOCUS.find(([x]) => x === k)![1], sum, unknown, target: k === 'fiber' ? targets?.fiber ?? null : reference(k, profile).amount, unit: k === 'fiber' ? 'g' : NUTRIENTS[k].unit };
  });
  const chosen = useStore((s) => s.settings.shopCountry), budgetText = useStore((s) => s.settings.planBudget ?? '');
  const shop = pricesFor(chosen, profile?.country), cost = shop ? planCost(matched.flatMap((m) => m.rows.map((r) => r.it)), shop.code) : null;
  const dayMoney = dailyBudget(budgetText);
  const floor = planFloor(context), low = matched.length > 0 && totals.kcal > 0 && totals.kcal < floor - 5;

  return (
    <section className="space-y-3">
      <AllergyTextBanner what="plan" texts={plan.meals.flatMap((m) => [m.title, ...m.items.map((i) => `${i.name} ${i.localName}`)]).concat(plan.tips)} />
      <div className="card p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="text-[17px] font-bold leading-snug">{plan.title}</p>
        </div>
        <p className="num mt-1 text-sm text-silver">
          About <b className="text-ink">{energy(totals.kcal)}</b>{targets ? ` of ${fmt(energyNum(targets.kcal))}` : ''} · calculated from the food database
        </p>
        <div className="mt-3 space-y-2.5">
          <MacroBar label="Protein" value={totals.protein} target={goal || undefined} color="protein" />
          <MacroBar label="Carbs" value={totals.carbs} target={targets?.carbs} color="carbs" />
          <MacroBar label="Fat" value={totals.fat} target={targets?.fat} color="fat" />
        </div>
        {rich.length > 0 && (
          <ul className="num mt-3 space-y-1 text-[14px]" data-testid="plan-rich">{rich.map((r) => <li key={r.k} className="flex justify-between"><span className="font-medium">{r.label}</span><span><b>{fmt(r.sum, r.sum < 10 ? 1 : 0)}{r.unknown ? '+' : ''} {r.unit}</b>{r.target ? ` of ${fmt(r.target, r.target < 10 ? 1 : 0)}` : ''}</span></li>)}</ul>
        )}
        {cost && shop && cost.priced > 0 && (
          <p className="num mt-3 text-[13px] text-silver" data-testid="plan-cost">About {money(cost.total, shop.cur)} for {cost.priced} of {cost.of} foods, at national average prices. An estimate; your shop may differ.{dayMoney != null && cost.total > dayMoney ? <b className="text-ink"> That’s over your {money(dayMoney, shop.cur)} a day.</b> : ''}</p>
        )}
        {low
          ? <p className="mt-3 rounded-2xl bg-danger/10 px-3 py-2 text-sm" role="status" data-testid="plan-low">{totals.missing ? 'The foods we could count come' : 'This day comes'} to {energy(totals.kcal)}. We don’t suggest eating under {energy(floor)} a day without a doctor. Choose bigger portions or add a snack.</p>
          : plan.raised && <p className="mt-2 text-[13px] text-silver" data-testid="plan-raised">Portions are a little bigger so the day reaches {energy(plan.raised)}.</p>}
        {totals.missing > 0 && <p className="mt-2 text-xs text-dim">{totals.missing} item{totals.missing > 1 ? 's' : ''} not in our database yet — not counted.</p>}
      </div>

      <div className="grid grid-cols-2 gap-2" data-testid="plan-day-actions">
        <button onClick={() => matched.forEach((_, i) => !done[i] && addMeal(i, 'plan'))} className="btn-ghost !h-11 text-[14px]">Add whole day to plan</button>
        <button onClick={() => { if (confirm('Log every meal in this plan as eaten?')) matched.forEach((_, i) => done[i] !== 'log' && addMeal(i, 'log')); }} className="btn-ghost !h-11 text-[14px]">I ate the whole day</button>
      </div>
      {matched.map((m, i) => (
        <div key={i} className="card p-2" data-testid="plan-meal">
          <p className="px-3 pb-1 pt-2.5 text-sm font-semibold text-silver">{MEAL_LABEL[m.meal]} · <span className="text-ink">{m.title}</span>{m.minutes ? <span className={cx('ml-1 text-[13px]', minutes > 0 && m.minutes > minutes && 'text-danger')}>about {m.minutes} min</span> : null}{m.mine && <span className="ml-1 text-[13px] text-accent">swapped</span>}</p>
          {m.rows.map(({ it, food }, j) => <PlanRow key={j} item={it} food={food} onOpen={(f) => setOpen({ food: f, grams: it.grams })} />)}
          <div className="flex flex-wrap items-center gap-1.5 px-2 pb-2 pt-1">
            {[0.5, 1, 1.5].map((k) => <button key={k} onClick={() => { haptic(); setMeal(i, { scale: k === 1 ? undefined : k }); }} aria-pressed={(m.scale ?? 1) === k} className={cx('chip !h-8 !px-2.5 text-[13px]', (m.scale ?? 1) === k && 'chip-on')}>{k === 0.5 ? '½' : k === 1.5 ? '1½' : '1'}×</button>)}
            <button onClick={() => void newIdea(i)} disabled={renewing !== null} className="chip !h-8 !px-2.5 text-[13px]" data-testid="plan-new-idea">{renewing === i ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} New idea{!plus && <span className="text-[12px] font-bold text-accent">PLUS</span>}</button>
            <button onClick={() => swapMeal(i)} className="chip !h-8 !px-2.5 text-[13px]">Swap</button>
            <button onClick={() => { setPq(''); setPicking(i); }} className="chip !h-8 !px-2.5 text-[13px]">Choose a recipe</button>
            <button onClick={() => { const rows = m.rows.filter((r) => r.food); saveMeal(m.title, rows.map((r) => ({ foodId: r.food!.id, food: r.food!, grams: r.it.grams })) as never); void sayWhereSaved('Meal', 'Saved meals', () => nav('/add?tab=saved')); }} className="chip !h-8 !px-2.5 text-[13px]">Save meal</button>
            {done[i] ? <span className="ml-auto text-[13px] font-semibold text-good">{done[i] === 'log' ? 'Logged ✓' : 'In your plan ✓'}</span> : (
              <>
                <button onClick={() => addMeal(i, 'plan')} className="chip !h-8 !px-2.5 text-[13px]">Plan</button>
                <button onClick={() => addMeal(i, 'log')} className="chip chip-on !h-8 !px-2.5 text-[13px]">I ate this</button>
              </>
            )}
          </div>
        </div>
      ))}

      <Sheet open={picking !== null} onClose={() => setPicking(null)} title={picking !== null ? `Choose ${MEAL_LABEL[matched[picking]?.meal] ?? 'a meal'}` : 'Choose a recipe'}>
        <input autoFocus value={pq} onChange={(e) => setPq(e.target.value)} placeholder="Search recipes or your own" className="field" aria-label="Search recipes for this meal" />
        <ul className="mt-2 divide-y divide-line">
          {[...custom.filter((c) => c.recipe && !c.archived).map((c) => ({ name: c.name, food: c as unknown as Food, mine: true })), ...library.map((r) => ({ name: r.name, food: r.food, mine: false }))]
            .filter((r) => pq.trim().length < 2 ? r.mine : r.name.toLowerCase().includes(pq.trim().toLowerCase()))
            .slice(0, 25)
            .map((r) => (
              <li key={r.food.id}><button onClick={() => { putDish(picking!, r.name, r.food); setPicking(null); }} className="flex w-full items-center justify-between gap-3 py-3 text-left">
                <span className="min-w-0"><span className="block truncate font-semibold">{r.name}</span>{r.mine && <span className="text-[13px] text-accent">My recipe</span>}</span>
                <span className="num shrink-0 text-[13px] text-silver">{energy(((r.food.per100.kcal ?? 0) * (r.food.portions?.[0]?.grams ?? 300)) / 100)}</span>
              </button></li>
            ))}
        </ul>
      </Sheet>

      {plan.tips.length > 0 && (
        <div className="card p-5">
          <p className="flex items-center gap-2 font-semibold"><Lightbulb size={16} className="text-accent" /> Tips</p>
          <ul className="mt-2 space-y-1.5 text-sm text-silver">{plan.tips.map((t, i) => <li key={i}>• {t}</li>)}</ul>
        </div>
      )}
      <p className="px-1 text-xs text-dim">Portions are suggestions — tap a food to weigh and log what you actually eat. General guidance, not medical advice.</p>

      <FoodSheet food={open?.food ?? null} date={todayKey()} preset={{ grams: open?.grams }} onClose={() => setOpen(null)} />
    </section>
  );
}

function PlanRow({ item, food, onOpen }: { item: PlanItem; food?: Food; onOpen: (f: Food) => void }) {
  const title = item.localName && item.localName !== item.name ? item.localName : item.name;
  const visualName = `${item.localName} ${item.name}`;
  if (!food) {
    return (
      <Link to={`/add?q=${encodeURIComponent(item.searchQueries[0] ?? item.name)}`} className="flex items-center gap-3 rounded-2xl p-2.5">
        <FoodVisual name={visualName} size={46} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold">{title}</p>
          <p className="text-xs text-dim">~{item.grams} g · not in our database yet — tap to search</p>
        </div>
        <ChevronRight size={16} className="shrink-0 text-dim" />
      </Link>
    );
  }
  const n = nutrientsFor(food.per100, item.grams);
  return (
    <button onClick={() => { haptic(); onOpen(food); }} className="flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition active:bg-raised/60">
      <FoodVisual name={visualName} category={food.category} size={48} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold">{title}{title !== item.name && <span className="font-normal text-silver"> · {item.name}</span>}</p>
        <p className="num text-xs text-silver">~{item.grams} g · {n.kcal != null ? `${energy(n.kcal)} · ` : ''}<span className="text-accent">{fmt(n.protein, 1)} g protein</span></p>
        <p className="truncate text-xs text-dim">Matched: {splitName(food.name).title}</p>
      </div>
      <ChevronRight size={16} className="shrink-0 text-dim" />
    </button>
  );
}

/** Shopping list (everything in the plan, added up) and a PDF of the plan to keep or share. */
function PlanTools({ plans }: { plans: { label: string; plan: DayPlan }[] }) {
  const nav = useNavigate();
  const [list, setList] = useState(false);
  const [got, setGot] = useState<Record<string, boolean>>({});
  const items = useMemo(() => {
    const m = new Map<string, number>();
    for (const { plan } of plans) for (const meal of plan.meals) for (const it of meal.items) {
      const k = (it.name || it.localName).trim();
      m.set(k, (m.get(k) ?? 0) + it.grams);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [plans]);
  const asText = () => [
    ...plans.flatMap(({ label, plan }) => [`${label}: ${plan.title}`, ...plan.meals.map((m) => `  ${MEAL_LABEL[m.meal]} — ${m.title}: ${m.items.map((i) => `${i.name} ~${i.grams} g`).join(', ')}`), '']),
    'Shopping list:', ...items.map(([n, g]) => `  ☐ ${n} — about ${g >= 1000 ? `${fmt(g / 1000, 1)} kg` : `${fmt(g)} g`} (as eaten)`),
  ].join('\n');
  async function pdf() {
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    let y = 52;
    const line = (t: string, size = 10, bold = false) => { for (const part of doc.splitTextToSize(t, 500) as string[]) { if (y > 800) { doc.addPage(); y = 52; } doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.text(part, 48, y); y += size + 6; } };
    line(`Nutivili AI meal plan${plans.length > 1 ? ' — week' : ''}`, 18, true); y += 6;
    for (const { label, plan } of plans) { line(`${label}: ${plan.title}`, 13, true); for (const m of plan.meals) line(`${MEAL_LABEL[m.meal]} — ${m.title}: ${m.items.map((i) => `${i.name} (~${i.grams} g)`).join(', ')}`); y += 6; }
    line('Shopping list', 13, true);
    for (const [n, g] of items) line(`[ ] ${n} — about ${g >= 1000 ? `${fmt(g / 1000, 1)} kg` : `${fmt(g)} g`} as eaten`);
    y += 8; line('Portions are suggestions. Weights are as eaten (cooked where it applies), so buy a little more of raw foods. General guidance, not medical advice.', 8);
    const file = new File([doc.output('blob')], `nutivili-meal-plan.pdf`, { type: 'application/pdf' });
    try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'My meal plan' }); return; } } catch (e) { if ((e as Error).name === 'AbortError') return; }
    const url = URL.createObjectURL(file); const a = document.createElement('a'); a.href = url; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  return (
    <div className="card p-4">
      <div className="flex flex-wrap gap-2">
        <button onClick={() => setList((v) => !v)} className={cx('chip !h-10', list && 'chip-on')}><ShoppingCart size={15} /> Shopping list</button>
        <button onClick={() => void pdf()} className="chip !h-10"><Download size={15} /> PDF</button>
        <button onClick={async () => { const text = asText(); try { if (navigator.share) { await navigator.share({ title: 'My meal plan', text }); return; } } catch (e) { if ((e as Error).name === 'AbortError') return; } await navigator.clipboard.writeText(text); toast('Plan copied — paste it anywhere'); }} className="chip !h-10"><Share2 size={15} /> Share</button>
        <button onClick={() => {
          const st = useStore.getState();
          const l = newList(`${plans.length > 1 ? 'Week plan' : plans[0]?.plan.title ?? 'Meal plan'} shopping`, 'plan', applyPantry(mergeItems([], items.map(([n, g]) => makeItem(n, g, 'g'))), st.pantry), { madeFrom: plans.flatMap((p) => p.plan.meals.map((m) => m.title)).slice(0, 20) });
          st.saveGroceryList(l); haptic();
          void sayWhereSaved('Shopping list', 'Grocery', () => nav(`/grocery?list=${l.id}`));
        }} className="chip !h-10" data-testid="plan-save-grocery"><ShoppingCart size={15} /> Save to Grocery list</button>
      </div>
      {list && (
        <ul className="mt-3 space-y-1">
          {items.map(([n, g]) => (
            <li key={n}><label className="flex items-center gap-3 rounded-xl px-1 py-1.5 text-[15px]">
              <input type="checkbox" checked={!!got[n]} onChange={(e) => setGot((x) => ({ ...x, [n]: e.target.checked }))} className="h-5 w-5 accent-[rgb(var(--accent))]" />
              <span className={cx('flex-1', got[n] && 'text-dim line-through')}>{n}</span>
              <span className="num text-sm text-silver">{g >= 1000 ? `${fmt(g / 1000, 1)} kg` : `${fmt(g)} g`}</span>
            </label></li>
          ))}
          <li className="px-1 pt-1 text-xs text-dim">Amounts are as eaten (cooked where it applies) — buy a little extra of raw foods.</li>
        </ul>
      )}
    </div>
  );
}
