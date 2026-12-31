import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, Check, ChefHat, ChevronDown, Home as HomeIcon, Minus, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { addDays, formatDay, todayKey, weekOf } from '@/lib/dates';
import { splitName } from '@/lib/foods';
import { useMealOptions } from '@/lib/meals';
import { DEFAULT_STAPLES } from '@/lib/mealPlan';
import { PLAN_OPTS, applyPantry, everyday, grouped, makeItem, newList, planKey, planNeeds, refreshFromNeeds, type GroceryItem, type GroceryList, type GroceryUnit, type ListPeriod, type PlanOpts } from '@/lib/grocery';
import type { LogEntry } from '@/lib/types';
import { Sheet, cx } from '@/components/ui';
import { haptic, toast } from '@/components/fx';
import { GroceryShell, Tick, outline } from './Shell';
import { UNIT_PICK } from './ManualAdd';
import { Amount } from './Amount';

/** A review that isn't saved yet, kept while the app is open so leaving the screen doesn't lose it. */
const DRAFT = 'nutivili-plan-grocery';
interface Draft { f: string; t: string; sel: string; name: string; rows: Row[]; opts: PlanOpts; skipMeals: string[]; /** The planned meals it was made from: a changed plan starts a new review. */ meals: string }
const readDraft = (): Draft | null => { try { const d = JSON.parse(sessionStorage.getItem(DRAFT) ?? 'null') as Draft | null; return d && Array.isArray(d.rows) ? d : null; } catch { return null; } };
const writeDraft = (d: Draft | null) => { try { if (d) sessionStorage.setItem(DRAFT, JSON.stringify(d)); else sessionStorage.removeItem(DRAFT); } catch { /* storage blocked: still works on this screen */ } };

const short = (d: string) => formatDay(d, { day: 'numeric', month: 'short' });
const DEFAULT_NAME = 'My grocery list';
const UNIT_ORDER: GroceryUnit[] = ['pcs', 'g', 'kg', 'ml', 'L', 'dozen', 'tsp', 'tbsp', 'cup', 'pack', 'tin', 'jar', 'bottle', 'bag', 'bunch'];
const plannedIn = (from: string, to: string) => useStore.getState().entries.filter((e) => e.planned && !e.skipped && e.date >= from && e.date <= to);
const madeFromOf = (from: string, to: string, skipMeals: string[] = []) => [...new Set(plannedIn(from, to).filter((e) => !skipMeals.includes(e.id)).map((e) => splitName(e.food.name).title))];
export const staplesOf = () => useStore.getState().settings.groceryStaples ?? DEFAULT_STAPLES;

/** What a Week Plan list's planned meals need now, with the choices the list was made with. */
export function listNeeds(l: Pick<GroceryList, 'from' | 'to' | 'opts' | 'skip' | 'skipMeals'>): GroceryItem[] {
  const st = useStore.getState();
  if (!l.from || !l.to) return [];
  return applyPantry(planNeeds(plannedIn(l.from, l.to), st.customFoods, l.opts ?? PLAN_OPTS, l.skip, staplesOf(), l.skipMeals), st.pantry);
}

/**
 * The Week Plan's list for some dates (a week by default): opened if it exists, otherwise made from
 * the planned meals. Changes to the plan later are offered for review on the list, never applied silently.
 */
export function plannerList(from: string, to?: string, name?: string, period?: ListPeriod): GroceryList {
  const st = useStore.getState();
  const start = to ? from : weekOf(from)[0];
  const end = to ?? weekOf(from)[6];
  const existing = st.groceryLists.find((l) => l.source === 'planner' && l.from === start && l.to === end && l.status === 'active');
  if (existing) return existing;
  const named = name && name.trim() && name.trim() !== DEFAULT_NAME ? name.trim() : undefined;
  const list = newList(named ?? `Week Plan shopping · ${short(start)}`, 'planner', listNeeds({ from: start, to: end, opts: PLAN_OPTS }), { from: start, to: end, madeFrom: madeFromOf(start, end), period: period ?? (to ? 'custom' : 'week'), opts: PLAN_OPTS });
  st.saveGroceryList(list);
  return list;
}

type Plan = { k: string; label: string; f: string; t: string; period: ListPeriod };
type Row = { item: GroceryItem; key0: string; name0: string; on: boolean; have: boolean; touched: boolean; mine?: boolean; /** Removed with the bin: hidden, and not added back by later updates. */ gone?: boolean };

/** Your pantry staples: what "Exclude pantry staples" leaves off. Starts as salt, pepper, cooking oil and basic seasonings. */
function StaplesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const staples = useStore((s) => s.settings.groceryStaples) ?? DEFAULT_STAPLES;
  const update = useStore((s) => s.updateSettings);
  const [v, setV] = useState('');
  const add = () => { const n = v.trim(); if (!n) return; if (!staples.some((s) => s.toLowerCase() === n.toLowerCase())) update({ groceryStaples: [...staples, n.charAt(0).toUpperCase() + n.slice(1)] }); setV(''); };
  return (
    <Sheet open={open} onClose={onClose} title="Your pantry staples">
      <div className="" data-testid="staples-sheet">
        <p className="text-[14px] text-silver">Things you always keep at home. When “Exclude pantry staples” is on, they’re left off lists made from your Week Plan. “Cooking oil” covers every oil, “Basic seasonings” covers dried spices, herbs and stock cubes.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {staples.map((s) => <button key={s} onClick={() => update({ groceryStaples: staples.filter((x) => x !== s) })} className="chip !h-10 text-[14px]" aria-label={`Remove ${s}`} data-testid="staple">{s} <X size={14} /></button>)}
          {staples.length === 0 && <p className="text-[14px] text-dim">No staples: nothing will be left off.</p>}
        </div>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <input value={v} onChange={(e) => setV(e.target.value)} maxLength={40} placeholder="Add a staple, e.g. Rice, Sugar" className="field !h-12 min-w-0 flex-1" data-testid="staple-input" />
          <button disabled={!v.trim()} className="btn-primary !h-12 shrink-0 !px-5" data-testid="staple-add">Add</button>
        </form>
        <button onClick={() => update({ groceryStaples: undefined })} className="mt-3 text-[14px] font-semibold text-accent">Reset to the usual staples</button>
      </div>
    </Sheet>
  );
}

/**
 * "Generate from your planned meals": pick which plan (or any dates) and which meals, how to bring the
 * ingredients in, then preview them: change names and amounts, remove, mark what you have, add more,
 * and save with a title. Updating a list keeps your own items and ticks.
 */
export function WeekPlanList({ draft, week, onSaved, onHelp }: {
  draft?: { name?: string; period?: ListPeriod; from?: string; to?: string };
  /** A day in the week to start on (from the Week Plan). */
  week?: string;
  onSaved: (id: string) => void;
  onHelp: () => void;
}) {
  const nav = useNavigate();
  const entries = useStore((s) => s.entries);
  const lists = useStore((s) => s.groceryLists);
  const custom = useStore((s) => s.customFoods);
  const staples = useStore((s) => s.settings.groceryStaples) ?? DEFAULT_STAPLES;
  const save = useStore((s) => s.saveGroceryList);
  const options = useMealOptions();
  const mealName = (m: string) => options.find((o) => o.value === m)?.label ?? m;
  const thisWeek = weekOf(todayKey()), nextWeek = weekOf(addDays(todayKey(), 7));
  const [range, setRange] = useState(() => ({ f: draft?.from ?? thisWeek[0], t: draft?.to ?? thisWeek[6] }));
  const plans = useMemo(() => {
    const out: Plan[] = [
      { k: 'this', label: 'This week’s plan', f: thisWeek[0], t: thisWeek[6], period: 'week' },
      { k: 'next', label: 'Next week’s plan', f: nextWeek[0], t: nextWeek[6], period: 'week' },
    ];
    if (week) { const w = weekOf(week); if (!out.some((p) => p.f === w[0])) out.push({ k: 'week', label: `Week of ${short(w[0])}`, f: w[0], t: w[6], period: 'week' }); }
    out.push({ k: 'custom', label: 'Choose a week or dates', f: range.f, t: range.t, period: draft?.period && draft.from === range.f && draft.to === range.t ? draft.period : 'custom' });
    return out;
  }, [week, range.f, range.t]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sel, setSel] = useState(() => (draft?.from && draft.to ? plans.find((p) => p.k !== 'custom' && p.f === draft.from && p.t === draft.to)?.k ?? 'custom' : week ? plans.find((p) => p.f === weekOf(week)[0])?.k : undefined) ?? 'this');
  const plan = plans.find((p) => p.k === sel) ?? plans[0];
  const findList = (p: Plan) => lists.find((l) => l.source === 'planner' && l.from === p.f && l.to === p.t && l.status === 'active');
  const existing = findList(plan);
  const [opts, setOpts] = useState<PlanOpts>(existing?.opts ?? PLAN_OPTS);
  const [skipMeals, setSkipMeals] = useState<string[]>(existing?.skipMeals ?? []);
  const [mealsOpen, setMealsOpen] = useState(false);
  const [staplesOpen, setStaplesOpen] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [name, setName] = useState('');
  const [extra, setExtra] = useState('');

  const planned = (p: Plan) => entries.filter((e) => e.planned && !e.skipped && e.date >= p.f && e.date <= p.t).sort((a, b) => a.date.localeCompare(b.date) || options.findIndex((o) => o.value === a.meal) - options.findIndex((o) => o.value === b.meal));
  /** "Breakfast · Lunch · Dinner · Snacks": meals in the person's order, snacks together at the end. */
  const slots = (p: Plan) => {
    const used = options.filter((o) => planned(p).some((e) => e.meal === o.value));
    const snack = (l: string) => /snack/i.test(l);
    return [...used.filter((o) => !snack(o.label)).map((o) => o.label), ...(used.some((o) => snack(o.label)) ? ['Snacks'] : [])];
  };
  const choose = (p: Plan) => { setSel(p.k); const ex = findList(p); setOpts(ex?.opts ?? PLAN_OPTS); setSkipMeals(ex?.skipMeals ?? []); };
  const meals = planned(plan);
  const byDay = meals.reduce<Record<string, LogEntry[]>>((a, e) => ({ ...a, [e.date]: [...(a[e.date] ?? []), e] }), {});
  const inc = meals.filter((e) => !skipMeals.includes(e.id)).length;
  const people = opts.people ?? 1;
  const mealsKey = (list: LogEntry[]) => list.map((e) => `${e.id}:${e.grams}`).join('|');
  // Back on this screen with an unsaved review for the same dates and the same planned meals: carry on with it.
  useEffect(() => {
    const d = readDraft();
    if (!d || (draft?.from && (d.f !== draft.from || d.t !== draft.to)) || (week && !(week >= d.f && week <= d.t))) return;
    if (d.meals !== mealsKey(planned({ k: '', label: '', f: d.f, t: d.t, period: 'custom' }))) { writeDraft(null); return; }
    setRange({ f: d.f, t: d.t }); setSel(plans.some((p) => p.k === d.sel && p.f === d.f) ? d.sel : 'custom'); setOpts(d.opts); setSkipMeals(d.skipMeals); setRows(d.rows); setName(d.name);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (rows) writeDraft({ f: plan.f, t: plan.t, sel, name, rows, opts, skipMeals, meals: mealsKey(meals) }); }, [rows, name]); // eslint-disable-line react-hooks/exhaustive-deps

  const preview = () => {
    haptic();
    const key = planKey(opts);
    const items = applyPantry(planNeeds(meals, custom, opts, existing?.skip, staples, skipMeals), useStore.getState().pantry);
    setRows(items.map((x) => ({ item: x, key0: key(x), name0: x.name, on: true, have: !!x.atHome, touched: false })));
    setName(existing?.name ?? (draft?.name && draft.name !== DEFAULT_NAME ? draft.name : sel === 'this' ? 'This week’s groceries' : sel === 'next' ? 'Next week’s groceries' : `Groceries · ${short(plan.f)} – ${short(plan.t)}`));
  };
  const edit = (r: Row, p: Partial<GroceryItem>, more: Partial<Row> = {}) => setRows((rs) => rs && rs.map((x) => (x === r ? { ...x, item: { ...x.item, ...p }, touched: true, ...more } : x)));
  const addRow = () => {
    const n = extra.trim(); if (!n) return;
    const item = makeItem(n.charAt(0).toUpperCase() + n.slice(1), 1, 'pcs', { manual: true, via: 'typed' });
    setRows((rs) => [...(rs ?? []), { item, key0: '', name0: item.name, on: true, have: false, touched: false, mine: true }]);
    setExtra(''); haptic();
  };
  const finish = () => {
    if (!rows) return;
    const key = planKey(opts);
    const kept = rows.filter((r) => r.on);
    const chosen = kept.map((r) => ({ ...r.item, atHome: r.have || undefined, pantryQty: r.have ? undefined : r.item.pantryQty, ...(r.touched && !r.mine && { edited: true }) }));
    // Left out, or renamed: the original ingredient isn't added back by a later update.
    const left = rows.filter((r) => !r.mine && (!r.on || r.item.name !== r.name0)).map((r) => r.key0);
    const nm = name.trim() || 'This week’s groceries';
    let l: GroceryList;
    if (existing) {
      const skip = [...new Set([...(existing.skip ?? []).filter((k) => !chosen.some((c) => key(c) === k)), ...left])];
      const touched = new Map(chosen.filter((c) => c.edited || c.atHome).map((c) => [key(c), c]));
      const items = refreshFromNeeds(existing.items, chosen, key).map((x) => (touched.has(key(x)) && !x.manual ? { ...x, qty: x.bought ? Math.max(x.qty, touched.get(key(x))!.qty) : touched.get(key(x))!.qty, unit: touched.get(key(x))!.unit, atHome: touched.get(key(x))!.atHome, edited: touched.get(key(x))!.edited } : x));
      l = { ...existing, name: nm, opts, skip, skipMeals, items, madeFrom: madeFromOf(plan.f, plan.t, skipMeals) };
    } else l = newList(nm, 'planner', chosen, { from: plan.f, to: plan.t, period: plan.period, madeFrom: madeFromOf(plan.f, plan.t, skipMeals), opts, skip: left, skipMeals });
    save(l); writeDraft(null); haptic([10, 30, 10]);
    toast(existing ? 'List updated. Your own items and ticks are kept' : 'List saved. It also shows in your Week Plan', { action: { label: 'Week Plan', run: () => nav('/coach?view=plan&sub=week') } });
    onSaved(l.id);
  };

  if (rows) {
    const n = rows.filter((r) => r.on).length;
    const byShelf = grouped(rows.filter((r) => !r.gone).map((r) => r.item));
    const rowOf = (x: GroceryItem) => rows.find((r) => r.item.id === x.id)!;
    return (
      <GroceryShell title="Week Plan" tab="plan" testId="plan-review" hero={false} action={
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <button onClick={() => { setRows(null); writeDraft(null); }} className={`${outline} !h-12 !px-5`} data-testid="plan-back">Back</button>
          <button disabled={!n} onClick={finish} className="btn-primary !h-12" data-testid="plan-save">{`${existing ? 'Update' : 'Save'} list (${n} item${n === 1 ? '' : 's'})`}</button>
        </div>
      }>
        <p className="text-[17px] font-bold">Review ingredients</p>
        <p className="mt-1 text-[15px] text-silver">{plan.label === 'Choose a week or dates' ? 'Your dates' : plan.label} · {short(plan.f)} – {short(plan.t)} · {inc} meal{inc === 1 ? '' : 's'} · {people} {people === 1 ? 'person' : 'people'}. Change names and amounts, remove anything, mark what you already have, or add more.</p>
        <label className="mt-4 block"><span className="text-[17px] font-semibold text-silver">List title</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="field mt-2" data-testid="plan-name" />
        </label>
        {existing && <p className="mt-3 rounded-2xl bg-raised px-4 py-3 text-[14px] text-silver" data-testid="plan-updates">Updates your list “{existing.name}”. Items you added yourself and anything already purchased are kept.</p>}
        {rows.every((r) => r.gone) ? (
          <div className="card mt-4 p-4" data-testid="plan-empty">
            <p className="text-[15px] font-semibold">{meals.length ? 'Nothing to buy for the meals you chose' : 'No meals planned for these dates yet'}</p>
            <p className="mt-1 text-[14px] text-silver">Plan some meals, or let Nutivili help you pick them. You can also add items below.</p>
            <button onClick={() => nav('/coach?view=plan&sub=week')} className="btn-primary mt-3 w-full !h-12 text-[15px]"><CalendarDays size={17} /> Plan meals in Week Plan</button>
            <button onClick={onHelp} className={`${outline} mt-2 w-full !h-12 text-[15px]`}><ChefHat size={17} /> Help me plan my meals</button>
          </div>
        ) : byShelf.map((g) => (
          <section key={g.aisle} className="card mt-3 px-3 py-1" data-testid="plan-shelf">
            <p className="py-2.5 text-[15px] font-bold">{g.aisle}</p>
            <ul className="divide-y divide-line border-t border-line">
              {g.items.map((x) => {
                const r = rowOf(x);
                const ev = opts.qty && x.qty > 0 ? everyday(x) : null;
                return (
                  <li key={x.id} className={cx('py-2.5', !r.on && 'opacity-50')} data-testid="plan-item">
                    <div className="flex items-center gap-2">
                      <button onClick={() => setRows((rs) => rs && rs.map((y) => (y === r ? { ...y, on: !y.on } : y)))} role="checkbox" aria-checked={r.on} aria-label={`Include ${x.name}`} className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-md border-2', r.on ? 'border-accent bg-primary text-on-primary' : 'border-line')} data-testid="plan-item-keep">{r.on && <Check size={15} strokeWidth={3} />}</button>
                      <input value={x.name} onChange={(e) => edit(r, { name: e.target.value })} className={cx('min-w-0 flex-1 bg-transparent text-[15px] font-semibold outline-none', (!r.on || r.have) && 'line-through')} aria-label="Ingredient name" data-testid="plan-item-name" />
                      <button onClick={() => setRows((rs) => rs && (r.mine ? rs.filter((y) => y !== r) : rs.map((y) => (y === r ? { ...y, on: false, gone: true } : y))))} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-dim" aria-label={`Remove ${x.name}`} data-testid="plan-item-remove"><Trash2 size={15} /></button>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 pl-9">
                      <Amount qty={x.qty} placeholder="Amount" onChange={(qty) => edit(r, { qty })} className="field !h-10 !w-20 !px-2 !py-0 text-center text-[14px]" label={`Amount of ${x.name}`} testId="plan-item-qty" />
                      <select value={x.unit} onChange={(e) => edit(r, { unit: e.target.value as GroceryUnit })} className="field !h-10 !w-auto !px-2 !py-0 text-[14px]" aria-label={`Unit for ${x.name}`}>{UNIT_ORDER.map((u) => <option key={u} value={u}>{UNIT_PICK[u]}</option>)}</select>
                      <button onClick={() => setRows((rs) => rs && rs.map((y) => (y === r ? { ...y, have: !y.have } : y)))} aria-pressed={r.have} className={cx('chip !h-10 text-[13px]', r.have && 'chip-on')} data-testid="plan-item-have"><HomeIcon size={13} /> {r.have ? 'I have it' : 'Have it?'}</button>
                    </div>
                    <p className="mt-1 pl-9 text-[13px] text-dim" data-testid="plan-item-for">{ev ? `${ev.charAt(0).toUpperCase()}${ev.slice(1)} · ` : ''}{x.from?.length ? `Used for: ${x.from.join(', ')}` : 'Added by you'}{r.have ? ' · not to buy' : ''}</p>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); addRow(); }}>
          <input value={extra} onChange={(e) => setExtra(e.target.value)} maxLength={60} placeholder="Add an ingredient" className="field !h-12 min-w-0 flex-1" aria-label="Add an ingredient" data-testid="plan-add-input" />
          <button disabled={!extra.trim()} className={`${outline} !h-12 shrink-0 !px-4`} data-testid="plan-add"><Plus size={16} /> Add</button>
        </form>
      </GroceryShell>
    );
  }

  return (
    <GroceryShell title="Week Plan" tab="plan" testId="plan-list">
      <p className="text-[17px] font-bold">Generate from your planned meals</p>
      <p className="mt-1 text-[15px] text-silver">Choose which plan to use. Ingredients can be reviewed before adding.</p>
      <div className="mt-4 space-y-2" role="radiogroup" aria-label="Which plan">
        {plans.map((p) => {
          const on = p.k === sel;
          const s = slots(p), c = planned(p).length;
          return (
            <div key={p.k} className={cx('rounded-3xl transition', on ? 'bg-raised ring-2 ring-accent' : 'border-2 border-line')}>
              <button role="radio" aria-checked={on} onClick={() => choose(p)} className="block w-full p-4 text-left" data-testid={`plan-pick-${p.k}`}>
                <span className="block text-[17px] font-bold">{p.label}</span>
                <span className="mt-0.5 block text-[14px] text-silver">{s.length ? s.join(' · ') : 'No meals planned yet'}</span>
                <span className="block text-[13px] text-dim">{short(p.f)} – {short(p.t)} · {c} planned meal{c === 1 ? '' : 's'}</span>
              </button>
              {p.k === 'custom' && on && (
                <div className="flex gap-2 px-4 pb-4" data-testid="plan-dates">
                  <label className="min-w-0 flex-1 text-[13px] text-silver">From<input type="date" value={range.f} onChange={(e) => e.target.value && setRange((r) => ({ f: e.target.value, t: r.t >= e.target.value ? r.t : addDays(e.target.value, 6) }))} className="field mt-1 !h-10 text-[14px]" aria-label="From date" data-testid="plan-from" /></label>
                  <label className="min-w-0 flex-1 text-[13px] text-silver">To<input type="date" value={range.t} min={range.f} onChange={(e) => e.target.value && e.target.value >= range.f && setRange((r) => ({ ...r, t: e.target.value }))} className="field mt-1 !h-10 text-[14px]" aria-label="To date" data-testid="plan-to" /></label>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {meals.length > 0 && (
        <section className="mt-3 rounded-3xl border-2 border-line" data-testid="plan-meals-pick">
          <button onClick={() => setMealsOpen((o) => !o)} aria-expanded={mealsOpen} className="flex w-full items-center gap-2 p-4 text-left" data-testid="plan-meals-toggle">
            <span className="min-w-0 flex-1"><span className="block text-[17px] font-bold">Meals to include</span><span className="block text-[14px] text-silver" data-testid="plan-meals-count">{inc} of {meals.length} planned meals</span></span>
            <ChevronDown size={18} className={cx('text-dim transition', mealsOpen && 'rotate-180')} />
          </button>
          {mealsOpen && (
            <div className="border-t border-line px-4 pb-3">
              <div className="flex gap-2 pt-3">
                <button onClick={() => setSkipMeals([])} className="chip !h-9 text-[13px]">All</button>
                <button onClick={() => setSkipMeals(meals.map((e) => e.id))} className="chip !h-9 text-[13px]">None</button>
              </div>
              {Object.entries(byDay).map(([d, es]) => (
                <div key={d} className="mt-3">
                  <p className="text-[13px] font-semibold text-dim">{formatDay(d, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
                  {es.map((e) => {
                    const on = !skipMeals.includes(e.id);
                    return (
                      <button key={e.id} onClick={() => setSkipMeals((s) => (on ? [...s, e.id] : s.filter((x) => x !== e.id)))} role="checkbox" aria-checked={on} className="flex w-full items-center gap-3 py-2 text-left" data-testid="plan-meal-row">
                        <span className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-md border-2', on ? 'border-accent bg-primary text-on-primary' : 'border-line')}>{on && <Check size={14} strokeWidth={3} />}</span>
                        <span className="min-w-0 flex-1 truncate text-[15px]"><span className="text-silver">{mealName(e.meal)} · </span>{splitName(e.food.name).title}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="mt-4 flex items-center gap-3">
        <span className="min-w-0 flex-1"><span className="block text-[17px] font-semibold">Cooking for</span><span className="block text-[13px] text-silver">Your plan holds one person’s portions. Amounts are multiplied.</span></span>
        <span className="flex shrink-0 items-center rounded-full bg-raised">
          <button type="button" onClick={() => setOpts((o) => ({ ...o, people: Math.max(1, (o.people ?? 1) - 1) }))} className="grid h-11 w-11 place-items-center" aria-label="Fewer people"><Minus size={15} /></button>
          <span className="num w-20 text-center text-[14px] font-semibold" data-testid="plan-people">{people} {people === 1 ? 'person' : 'people'}</span>
          <button type="button" onClick={() => setOpts((o) => ({ ...o, people: Math.min(20, (o.people ?? 1) + 1) }))} className="grid h-11 w-11 place-items-center" aria-label="More people"><Plus size={15} /></button>
        </span>
      </div>
      <div className="mt-3">
        <Tick on={opts.combine} label="Combine duplicate ingredients" onClick={() => setOpts((o) => ({ ...o, combine: !o.combine }))} testId="opt-combine" />
        <Tick on={opts.qty} label="Include ingredient quantities" onClick={() => setOpts((o) => ({ ...o, qty: !o.qty }))} testId="opt-qty" />
        <div className="flex items-center">
          <div className="min-w-0 flex-1"><Tick on={opts.staples} label="Exclude pantry staples" onClick={() => setOpts((o) => ({ ...o, staples: !o.staples }))} testId="opt-staples" /></div>
          <button onClick={() => setStaplesOpen(true)} className="flex shrink-0 items-center gap-1 text-[14px] font-semibold text-accent" data-testid="staples-edit"><Pencil size={14} /> Edit</button>
        </div>
        {opts.staples && <p className="pl-10 text-[13px] text-dim" data-testid="staples-list">Leaves off: {staples.length ? staples.join(', ') : 'nothing yet'}</p>}
      </div>
      <button disabled={!inc && meals.length > 0} onClick={preview} className="btn-primary mt-4 w-full" data-testid="plan-preview">Preview grocery ingredients</button>
      <button onClick={onHelp} className="mt-3 w-full py-2 text-center text-[14px] font-semibold text-silver" data-testid="help-plan">No meals planned? Help me plan my meals</button>
      <StaplesSheet open={staplesOpen} onClose={() => setStaplesOpen(false)} />
    </GroceryShell>
  );
}
