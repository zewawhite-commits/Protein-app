import { aiAllowed } from '@/lib/aiOk';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, Loader2, Minus, Plus, RotateCcw, Trash2, TriangleAlert, X } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useCoachContext } from '@/pages/Coach';
import { aiHeaders } from '@/lib/premium';
import { applyPantry, makeItem, mergeItems, newList, unitWord, type GroceryItem, type GroceryList, type GroceryUnit, type ListPeriod } from '@/lib/grocery';
import { AISLE_ORDER, aisleOf, type Aisle } from '@/lib/mealPlan';
import { AI_GOALS, dishName, mealGroups, type AiGoal, type GroceryAiItem, type GroceryAiResult } from '@/lib/groceryAi';
import { Sheet, cx } from '@/components/ui';
import { haptic, toast } from '@/components/fx';
import { GroceryShell, Radio, outline } from './Shell';
import { Amount } from './Amount';

const DIETS = ['Vegetarian', 'Vegan', 'Pescatarian', 'Halal', 'Kosher', 'Gluten-free', 'Dairy-free', 'Lactose-free', 'Nut-free', 'Low carb'];
const UNIT_ORDER: GroceryUnit[] = ['pcs', 'g', 'kg', 'ml', 'L', 'dozen', 'tsp', 'tbsp', 'cup', 'pack', 'tin', 'jar', 'bottle', 'bag', 'bunch'];
type Row = Omit<GroceryAiItem, 'unit' | 'shelf'> & { unit: GroceryUnit; shelf: Aisle; on: boolean; key: number; mine?: boolean; /** Changed by the person: kept when suggestions are regenerated. */ touched?: boolean };
type Result = GroceryAiResult & { allergens?: string[] };

/** Suggestions not saved yet, kept while the app is open so leaving the screen doesn't lose them. */
const DRAFT = 'nutivili-ai-grocery';
interface Draft { listId?: string; name: string; text: string; res: Result; rows: Row[]; ask?: { goal: AiGoal; diet: string; budget: string; people: number; days: number; exclude: string } }
function readDraft(listId?: string): Draft | null {
  try { const d = JSON.parse(sessionStorage.getItem(DRAFT) ?? 'null') as Draft | null; return d && d.listId === listId && Array.isArray(d.res?.meals) && Array.isArray(d.res.notes) && Array.isArray(d.rows) ? d : null; } catch { return null; }
}
const writeDraft = (d: Draft | null) => { try { if (d) sessionStorage.setItem(DRAFT, JSON.stringify(d)); else sessionStorage.removeItem(DRAFT); } catch { /* storage blocked: the list still works */ } };

/** New suggestions, with the person's own and changed items kept and anything they unticked left unticked. */
export function mergeSuggestions(old: Row[], next: Row[]): { rows: Row[]; added: number; removed: number; kept: number } {
  const id = (r: Row) => r.name.trim().toLowerCase();
  const keep = old.filter((r) => r.mine || r.touched);
  const kept = new Set(keep.map(id));
  const off = new Set(old.filter((r) => !r.on).map(id));
  const before = new Set(old.map(id));
  const fresh = next.filter((r) => !kept.has(id(r))).map((r) => (off.has(id(r)) ? { ...r, on: false } : r));
  const now = new Set([...keep, ...fresh].map(id));
  return { rows: [...keep, ...fresh], added: fresh.filter((r) => !before.has(id(r))).length, removed: [...before].filter((n) => !now.has(n)).length, kept: keep.length };
}

/**
 * AI grocery assistant (optional). Describe what you want; choose a goal, diet and (if you like) a
 * budget in your own words. Suggestions come back as an editable preview: accept, reject, rename,
 * change amounts, add or remove items, regenerate, then save. Nothing is added by itself. With an
 * existing list it organises that list and suggests what's missing. Every other part of Grocery
 * works without AI.
 */
export function AiList({ list, draft, onSkip, onDone }: {
  list?: GroceryList;
  draft?: { name: string; period?: ListPeriod; from?: string; to?: string };
  /** "Skip AI and add manually". */
  onSkip: () => void;
  onDone: (id: string) => void;
}) {
  const context = useCoachContext();
  const profile = useStore((s) => s.profile);
  const save = useStore((s) => s.saveGroceryList);
  const organise = !!list;
  const span = (f?: string, t?: string) => (f && t ? Math.round((Date.parse(t) - Date.parse(f)) / 864e5) + 1 : undefined);
  const [saved] = useState(() => readDraft(list?.id));
  const [text, setText] = useState(saved?.text ?? '');
  const [goal, setGoal] = useState<AiGoal>(saved?.ask?.goal ?? 'balanced');
  const [diet, setDiet] = useState(() => saved?.ask?.diet ?? DIETS.find((d) => d.toLowerCase() === String(profile?.diet ?? '').toLowerCase()) ?? '');
  const [budget, setBudget] = useState(saved?.ask?.budget ?? '');
  const [more, setMore] = useState(false);
  const [people, setPeople] = useState(saved?.ask?.people ?? list?.people ?? 1);
  const [days, setDays] = useState(saved?.ask?.days ?? span(list?.from ?? draft?.from, list?.to ?? draft?.to) ?? 7);
  const [exclude, setExclude] = useState(saved?.ask?.exclude ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ msg: string; plus?: boolean } | null>(null);
  const [res, setRes] = useState<Result | null>(saved?.res ?? null);
  const [rows, setRows] = useState<Row[]>(saved?.rows ?? []);
  const [name, setName] = useState(saved?.name ?? draft?.name ?? '');
  const [extra, setExtra] = useState('');
  const [asking, setAsking] = useState(!saved);
  const [confirm, setConfirm] = useState(false);
  const [changed, setChanged] = useState('');
  const [mealsOpen, setMealsOpen] = useState(true);
  const [closed, setClosed] = useState<string[]>([]);
  const top = useRef<HTMLDivElement>(null);
  const showing = !!res && !asking;
  useEffect(() => { if (res) writeDraft({ listId: list?.id, name, text, res, rows, ask: { goal, diet, budget, people, days, exclude } }); }, [res, rows, name, text, list?.id, goal, diet, budget, people, days, exclude]);
  // Start at the top of the suggestions (or the request), not wherever the last screen was scrolled to.
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } top.current?.scrollIntoView({ block: 'start' }); }, [showing]);

  const ask = async (fresh = false) => {
    if (busy) return;
    setConfirm(false); setBusy(true); setErr(null); haptic();
    try {
      await aiAllowed();
      const r = await fetch('/api/plan', {
        method: 'POST', headers: await aiHeaders(), signal: AbortSignal.timeout(90_000),
        body: JSON.stringify({ context, grocery: { request: text.trim(), goal, people, days, budget: budget.trim() || undefined, diet: diet ? [diet] : [], exclude: exclude.trim() || undefined, current: list?.items.map((x) => x.name) } }),
      });
      const isJson = r.headers.get('content-type')?.includes('application/json');
      if (!isJson || r.status === 404 || r.status === 501) throw new Error('AI suggestions aren’t switched on yet.');
      const data = (await r.json()) as GroceryAiResult & { error?: string; allergens?: string[] };
      if (r.status === 401) throw new Error('Sign in to use AI suggestions.');
      if (r.status === 402) throw Object.assign(new Error(data.error || 'AI suggestions come with Plus.'), { plus: true });
      if (!r.ok) throw new Error(data.error || 'Couldn’t get suggestions. Try again.');
      // An answer with parts missing is treated as no answer: it never replaces what's on screen.
      if (!Array.isArray(data.items) || !data.items.length) throw new Error('Couldn’t get suggestions. Try again.');
      data.meals = Array.isArray(data.meals) ? data.meals : []; data.notes = Array.isArray(data.notes) ? data.notes : [];
      setRes(data);
      const stamp = Date.now();
      const next: Row[] = data.items.map((x, i) => ({ ...x, unit: x.unit as GroceryUnit, shelf: x.shelf as Aisle, on: true, key: stamp + i }));
      const m = mergeSuggestions(fresh ? [] : rows, next);
      setRows(m.rows);
      setChanged(res && !fresh ? [`${m.added} new`, `${m.removed} removed`, m.kept ? `${m.kept} of yours kept` : ''].filter(Boolean).join(' · ') : '');
      setAsking(false);
      if (!name || name === 'My grocery list') setName(data.title || 'My grocery list');
    } catch (e) {
      setErr({ msg: (e as Error).name === 'TimeoutError' ? 'That took too long. Try again.' : (e as Error).message, plus: !!(e as { plus?: boolean }).plus });
    } finally { setBusy(false); }
  };

  const edit = (key: number, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const change = (key: number, p: Partial<Row>) => edit(key, { ...p, touched: true });
  const yours = rows.filter((r) => r.mine || r.touched).length;
  const picked = rows.filter((r) => r.on && r.name.trim());
  const shelves = AISLE_ORDER.map((a) => ({ a, rows: rows.filter((r) => r.shelf === a) })).filter((g) => g.rows.length);
  const fresh = rows.filter((r) => !r.onList);
  const addRow = () => {
    const n = extra.trim(); if (!n) return;
    const nm = n.charAt(0).toUpperCase() + n.slice(1);
    setRows((rs) => [...rs, { name: nm, qty: 1, unit: 'pcs', shelf: aisleOf(nm), why: '', onList: false, on: true, key: Date.now() + Math.random(), mine: true }]);
    setExtra(''); haptic();
  };

  const apply = () => {
    const st = useStore.getState();
    const toItem = (r: Row): GroceryItem => makeItem(r.name, r.qty, r.unit, { aisle: r.shelf, manual: true, via: r.mine ? 'typed' : 'ai', ...(r.why && { note: r.why }) });
    if (list) {
      // Your own items keep their amounts; only the category you accepted changes. Accepted suggestions are added.
      const moved = new Map(picked.filter((r) => r.onList).map((r) => [r.name.toLowerCase(), r.shelf]));
      const items = list.items.map((x) => (moved.has(x.name.toLowerCase()) ? { ...x, aisle: moved.get(x.name.toLowerCase())! } : x));
      const add = picked.filter((r) => !r.onList).map(toItem);
      save({ ...list, items: applyPantry(mergeItems(items, add), st.pantry) });
      toast(add.length ? `List organised · ${add.length} item${add.length === 1 ? '' : 's'} added` : 'List organised');
      writeDraft(null);
      onDone(list.id);
      return;
    }
    const l = newList(name.trim() || 'My grocery list', 'ai', applyPantry(mergeItems([], picked.map(toItem)), st.pantry), {
      ...(draft?.period && { period: draft.period }), ...(draft?.from && { from: draft.from, to: draft.to }), people, days, goal: AI_GOALS[goal], madeFrom: res?.meals.length ? res.meals.map(dishName) : undefined,
    });
    save(l); writeDraft(null); haptic([10, 30, 10]); toast('Shopping list saved');
    onDone(l.id);
  };

  const stepper = (label: string, v: string, dec: () => void, inc: () => void, testId: string) => (
    <div className="flex items-center gap-3 py-2">
      <span className="flex-1 text-[15px] font-semibold">{label}</span>
      <span className="flex items-center rounded-full bg-raised">
        <button type="button" onClick={dec} className="grid h-10 w-10 place-items-center" aria-label={`Less: ${label}`}><Minus size={15} /></button>
        <span className="num w-24 text-center text-[14px] font-semibold" data-testid={testId}>{v}</span>
        <button type="button" onClick={inc} className="grid h-10 w-10 place-items-center" aria-label={`More: ${label}`}><Plus size={15} /></button>
      </span>
    </div>
  );

  const problem = err && (
    <div className="mt-4 rounded-2xl bg-raised p-4" role="alert" data-testid="ai-error">
      <p className="text-[15px] font-semibold">{err.msg}</p>
      <p className="mt-1 text-[14px] text-silver">{showing ? 'Your list below hasn’t changed.' : err.plus ? 'Everything else in Grocery is free: add items yourself or use your Week Plan.' : 'You can still make the list yourself.'}</p>
      {(err.plus || !showing) && <div className="mt-3 flex flex-wrap gap-2">
        {err.plus && <Link to="/premium" className="btn-primary !h-11 !px-4 text-[14px]">Explore Plus</Link>}
        {!showing && <button onClick={onSkip} className={`${outline} !h-11 !px-4 text-[14px]`}>Add items myself</button>}
      </div>}
    </div>
  );
  const saveButton = <button disabled={!picked.length || busy} onClick={apply} className="btn-primary !h-12 w-full" data-testid="ai-save">{organise ? `Apply to my list (${picked.length})` : picked.length ? `Save list (${picked.length} item${picked.length === 1 ? '' : 's'})` : 'Tick items to keep'}</button>;

  return (
    <GroceryShell title={organise ? 'Organise with AI' : 'AI grocery assistant'} tab="ai" testId="ai-list" hero={!showing} action={showing ? saveButton : undefined}>
      <div ref={top} className="scroll-mt-24" />
      {!res || asking ? (
        <>
          {res && <button onClick={() => { setErr(null); setAsking(false); }} className="mb-3 text-[15px] font-semibold text-accent" data-testid="ai-back">← Back to my suggestions</button>}
          <p className="text-[22px] font-extrabold leading-tight">{organise ? `Organise “${list!.name}”` : 'What would you like to shop for?'}</p>
          {organise && <p className="mt-2 text-[17px] text-silver">AI sorts your items into categories and suggests anything missing. You decide what changes.</p>}

          <label className="mt-4 block text-[17px] font-semibold text-silver" htmlFor="ai-ask">{organise ? 'Anything it should know? (optional)' : 'Describe your shopping needs'}</label>
          <textarea id="ai-ask" value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={600}
            placeholder={organise ? 'For example: I’m cooking a curry and pasta this week…' : 'For example: create a week’s shopping list with quick breakfasts, high-protein meals and plenty of vegetables…'}
            className="field mt-2 !h-auto py-3 text-[17px]" data-testid="ai-text" />

          <p className="mt-4 text-[17px] font-semibold text-silver">What’s your goal?</p>
          <div className="mt-1" role="radiogroup" aria-label="What's your goal?">
            {(Object.keys(AI_GOALS) as AiGoal[]).map((g) => <Radio key={g} on={goal === g} label={AI_GOALS[g]} onClick={() => setGoal(g)} testId={`ai-goal-${g}`} />)}
          </div>

          <label className="mt-3 block"><span className="text-[17px] font-semibold text-silver">Dietary preferences</span>
            <select value={diet} onChange={(e) => setDiet(e.target.value)} className="field mt-2" data-testid="ai-diet">
              <option value="">No specific preference</option>
              {DIETS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label className="mt-4 block"><span className="text-[17px] font-semibold text-silver">Optional budget</span>
            <input value={budget} onChange={(e) => setBudget(e.target.value)} maxLength={60} placeholder="Enter your budget and currency (optional)" className="field mt-2" data-testid="ai-budget" />
          </label>

          <button type="button" onClick={() => setMore((m) => !m)} aria-expanded={more} className="mt-4 flex w-full items-center gap-2 text-left text-[15px] font-semibold text-silver" data-testid="ai-more">
            <span className="flex-1">Household, days and foods to leave out <span className="font-normal text-dim">(optional)</span></span><ChevronDown size={18} className={cx('transition', more && 'rotate-180')} />
          </button>
          {more && (
            <div className="card mt-2 px-4 py-2" data-testid="ai-more-panel">
              {stepper('Household size', `${people} ${people === 1 ? 'person' : 'people'}`, () => setPeople((p) => Math.max(1, p - 1)), () => setPeople((p) => Math.min(20, p + 1)), 'ai-people')}
              {stepper('Shopping for', `${days} day${days === 1 ? '' : 's'}`, () => setDays((d) => Math.max(1, d - 1)), () => setDays((d) => Math.min(31, d + 1)), 'ai-days')}
              <label className="block py-2"><span className="text-[15px] font-semibold">Foods you dislike or want left out</span>
                <input value={exclude} onChange={(e) => setExclude(e.target.value)} maxLength={200} placeholder="e.g. mushrooms, pork" className="field mt-2 !h-12" data-testid="ai-exclude" />
              </label>
              {(profile?.avoid ?? []).length > 0 && <p className="pb-2 text-[13px] text-silver">Always left out (your allergies): {(profile?.avoid ?? []).join(', ')}. <Link to="/settings?s=you&edit=1" className="font-semibold text-accent">Change</Link></p>}
            </div>
          )}

          {problem}
          {res && yours > 0 && <p className="mt-4 text-[14px] text-silver">Items you added or changed stay on the list.</p>}
          <button disabled={busy || (!organise && !text.trim())} onClick={() => void ask()} className="btn-primary mt-5 w-full" data-testid="ai-suggest">
            {busy ? <><Loader2 size={18} className="animate-spin" /> Thinking…</> : organise ? 'Organise my list' : 'Generate suggestions'}
          </button>
          <button onClick={onSkip} className="mt-3 w-full py-2 text-center text-[17px] font-semibold text-silver" data-testid="ai-skip">Skip AI and add manually</button>
        </>
      ) : (
        <div data-testid="ai-preview">
          {!organise && (
            <label className="block"><span className="text-[17px] font-semibold text-silver">List name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="field mt-2" data-testid="ai-name" />
            </label>
          )}
          {!organise && <p className="mt-3 px-1 text-[14px] text-silver" data-testid="ai-plan-summary">{[`${people} ${people === 1 ? 'person' : 'people'}`, `${days} day${days === 1 ? '' : 's'}`, AI_GOALS[goal], diet, budget.trim() && `Budget: ${budget.trim()}`, exclude.trim() && `Without ${exclude.trim()}`].filter(Boolean).join(' · ')}</p>}
          {res.meals.length > 0 && (
            <section className="card mt-3 px-4 py-1" data-testid="ai-meals">
              <button onClick={() => setMealsOpen((o) => !o)} aria-expanded={mealsOpen} className="flex min-h-11 w-full items-center gap-2 text-left text-[15px] font-bold" data-testid="ai-meals-toggle">
                <span className="flex-1">Meals this list is for</span><ChevronDown size={18} className={cx('text-silver transition', mealsOpen && 'rotate-180')} />
              </button>
              {mealsOpen && <dl className="pb-3">{mealGroups(res.meals).map((g) => (
                <div key={g.meal} className="flex gap-3 py-1 text-[14px]" data-testid="ai-meal-group">
                  <dt className="w-20 shrink-0 font-semibold text-silver">{g.meal}</dt>
                  <dd className="min-w-0 flex-1">{g.dishes.map((d) => <span key={d} className="block">{d}</span>)}</dd>
                </div>
              ))}</dl>}
            </section>
          )}
          {problem}
          {!!res.allergens?.length && <p className="mt-2 flex items-start gap-2 rounded-2xl bg-warn/10 px-3 py-2 text-[14px] text-warn"><TriangleAlert size={15} className="mt-0.5 shrink-0" />Contains {res.allergens.join(', ')}, which you avoid. Check those items.</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={() => setRows((r) => r.map((x) => ({ ...x, on: true })))} className="chip !h-10 text-[14px]" data-testid="ai-accept-all"><Check size={14} /> Accept all</button>
            <button onClick={() => setRows((r) => r.map((x) => ({ ...x, on: false })))} className="chip !h-10 text-[14px]" data-testid="ai-reject-all"><X size={14} /> Reject all</button>
            <button disabled={busy} onClick={() => (yours ? setConfirm(true) : void ask())} className="chip !h-10 text-[14px]" data-testid="ai-regenerate">{busy ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />} Regenerate</button>
            <button disabled={busy} onClick={() => { setErr(null); setAsking(true); }} className="chip !h-10 text-[14px]" data-testid="ai-change">Change request</button>
          </div>
          <p className="mt-3 text-[14px] text-silver" data-testid="ai-summary"><b className="text-ink">{picked.length} of {rows.length} selected.</b> Nothing is saved until you tap {organise ? 'Apply' : 'Save'}.</p>
          {changed && <p className="mt-1 text-[14px] font-semibold text-accent" role="status" data-testid="ai-changed">Updated: {changed}</p>}
          {organise && <p className="mt-3 text-[14px] text-silver">{rows.length - fresh.length} of your items sorted into categories{fresh.length ? ` · ${fresh.length} suggested additions (marked New)` : ''}.</p>}
          {shelves.map(({ a, rows: rs }) => (
            <section key={a} className="card mt-3 px-3 py-1">
              <button onClick={() => setClosed((c) => (c.includes(a) ? c.filter((x) => x !== a) : [...c, a]))} aria-expanded={!closed.includes(a)} className="flex min-h-11 w-full items-center gap-2 text-left" data-testid="ai-shelf">
                <span className="flex-1 text-[15px] font-bold">{a}</span>
                <span className="num text-[13px] text-silver">{rs.filter((r) => r.on).length} of {rs.length}</span>
                <ChevronDown size={18} className={cx('text-silver transition', !closed.includes(a) && 'rotate-180')} />
              </button>
              <ul className={cx('divide-y divide-line', closed.includes(a) && 'hidden')}>
                {rs.map((r) => (
                  <li key={r.key} className={cx('py-2.5', !r.on && 'opacity-50')} data-testid="ai-row">
                    <div className="flex items-center gap-2">
                      <button onClick={() => edit(r.key, { on: !r.on })} role="checkbox" aria-checked={r.on} aria-label={`Keep ${r.name}`} className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-md border-2', r.on ? 'border-accent bg-primary text-on-primary' : 'border-line')} data-testid="ai-keep">{r.on && <Check size={15} strokeWidth={3} />}</button>
                      <input value={r.name} disabled={organise && r.onList} onChange={(e) => change(r.key, { name: e.target.value })} className="min-w-0 flex-1 bg-transparent text-[15px] font-semibold outline-none" aria-label="Item name" data-testid="ai-row-name" />
                      {organise && !r.onList && <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[13px] font-semibold text-accent">New</span>}
                      {!(organise && r.onList) && <button onClick={() => { const before = rows; setRows((rs2) => rs2.filter((x) => x.key !== r.key)); toast(`${r.name} removed`, { action: { label: 'Undo', run: () => setRows(before) } }); }} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-dim" aria-label={`Remove ${r.name}`} data-testid="ai-remove"><Trash2 size={15} /></button>}
                    </div>
                    <div className="mt-1.5 flex items-center gap-2 pl-9">
                      {!(organise && r.onList) && <>
                        <Amount testId="ai-qty" qty={r.qty} label={`Amount of ${r.name}`} onChange={(qty) => change(r.key, { qty })} />
                        <select value={r.unit} onChange={(e) => change(r.key, { unit: e.target.value as GroceryUnit })} className="field !h-10 !w-auto !px-2 !py-0 text-[14px]" aria-label={`Unit for ${r.name}`}>{UNIT_ORDER.map((u) => <option key={u} value={u}>{unitWord(u, r.qty)}</option>)}</select>
                      </>}
                      <select value={r.shelf} onChange={(e) => change(r.key, { shelf: e.target.value as Aisle })} className="field !h-10 !w-auto min-w-0 !px-2 !py-0 text-[13px]" aria-label={`Category for ${r.name}`}>{AISLE_ORDER.map((s) => <option key={s} value={s}>{s}</option>)}</select>
                    </div>
                    {r.why && <p className="mt-1 pl-9 text-[13px] text-dim" data-testid="ai-why">Used for: {r.why}</p>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); addRow(); }}>
            <input value={extra} onChange={(e) => setExtra(e.target.value)} maxLength={60} placeholder="Add another item" className="field min-w-0 flex-1 !h-12" aria-label="Add another item" data-testid="ai-add-input" />
            <button disabled={!extra.trim()} className={`${outline} !h-12 shrink-0 !px-4`} data-testid="ai-add"><Plus size={16} /> Add</button>
          </form>
          {res.notes.length > 0 && <ul className="mt-3 space-y-1 text-[14px] text-silver">{res.notes.map((n) => <li key={n}>• {n}</li>)}</ul>}
          <Sheet open={confirm} onClose={() => setConfirm(false)} title="Regenerate suggestions?">
            <div data-testid="ai-confirm">
              <p className="text-[15px] text-silver">New suggestions replace the current ones. You’ve added or changed {yours} item{yours === 1 ? '' : 's'}.</p>
              <button onClick={() => void ask()} className="btn-primary mt-4 w-full" data-testid="ai-regen-keep">Keep my items</button>
              <button onClick={() => void ask(true)} className={`${outline} mt-2 w-full`} data-testid="ai-regen-fresh">Replace everything</button>
            </div>
          </Sheet>
        </div>
      )}
    </GroceryShell>
  );
}
