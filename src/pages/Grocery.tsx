import { MealPrepSheet } from '@/components/MealPrep';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Archive, ArrowLeft, CalendarPlus, Check, ChevronRight, Copy, Home as HomeIcon, Minus, Pencil, Plus, RotateCcw, Search, Share2, ShoppingBasket, Trash2 } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useFoodDb } from '@/lib/hooks';
import { searchFoods, splitName } from '@/lib/foods';
import { formatDay, todayKey, weekOf } from '@/lib/dates';
import { applyPantry, fmtQty, grouped, listText, makeItem, mergeItems, needsFromPlanned, newList, outstanding, refreshFromNeeds, type GroceryItem, type GroceryList, type GroceryUnit } from '@/lib/grocery';
import { Sheet, cx } from '@/components/ui';
import { haptic, toast } from '@/components/fx';
import type { CustomFood } from '@/lib/types';

const short = (d: string) => formatDay(d, { day: 'numeric', month: 'short' });
const period = (l: GroceryList) => (l.from && l.to ? `${short(l.from)} – ${short(l.to)}` : null);

/** The planner's list for a week: made once, then kept up to date with the plan. */
export function plannerList(weekStart: string): GroceryList {
  const st = useStore.getState();
  const days = weekOf(weekStart);
  const from = days[0], to = days[6];
  const needs = applyPantry(needsFromPlanned(st.entries.filter((e) => e.date >= from && e.date <= to), st.customFoods), st.pantry);
  const existing = st.groceryLists.find((l) => l.source === 'planner' && l.from === from && l.status === 'active');
  const madeFrom = [...new Set(st.entries.filter((e) => e.planned && !e.skipped && e.date >= from && e.date <= to).map((e) => splitName(e.food.name).title))];
  const list = existing
    ? { ...existing, items: applyPantry(refreshFromNeeds(existing.items, needs), st.pantry), madeFrom }
    : newList(`Meal plan shopping · ${short(from)}`, 'planner', needs, { from, to, madeFrom });
  st.saveGroceryList(list);
  return list;
}

/** Grocery list: saved shopping lists (active and history), the pantry, and ways to make a new one. */
export default function Grocery() {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const lists = useStore((s) => s.groceryLists);
  const save = useStore((s) => s.saveGroceryList);
  const [pantryOpen, setPantryOpen] = useState(() => params.get('pantry') === '1');
  const [recipesOpen, setRecipesOpen] = useState(false);
  const openId = params.get('list');

  // From the Meal Planner: build or refresh this week's list and open it.
  useEffect(() => {
    if (params.get('from') !== 'planner') return;
    const l = plannerList(params.get('week') ?? todayKey());
    setParams({ list: l.id }, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const open = lists.find((l) => l.id === openId);
  if (open) return <ListView list={open} onBack={() => setParams({})} onPantry={() => setPantryOpen(true)} pantryOpen={pantryOpen} closePantry={() => setPantryOpen(false)} />;

  const active = lists.filter((l) => l.status === 'active');
  const history = lists.filter((l) => l.status !== 'active');
  const start = (name: string, items: GroceryItem[], source: GroceryList['source'], extra: Partial<GroceryList> = {}) => {
    const l = newList(name, source, applyPantry(items, useStore.getState().pantry), extra);
    save(l); haptic(); setParams({ list: l.id });
  };

  return (
    <div className="mx-auto max-w-lg animate-fade-up px-5 pb-28" data-testid="grocery">
      <header className="pt-safe flex items-center gap-3 pb-4">
        <button onClick={() => (window.history.length > 1 ? nav(-1) : nav('/'))} className="grid h-11 w-11 place-items-center rounded-full bg-surface" aria-label="Back"><ArrowLeft size={20} /></button>
        <h1 className="flex-1 text-[26px] font-extrabold tracking-tight">Grocery list</h1>
        <button onClick={() => setPantryOpen(true)} className="chip !h-10" data-testid="pantry-open"><HomeIcon size={15} /> Pantry</button>
      </header>

      <Link to="/coach?view=plan" className="card flex items-center gap-4 p-4" data-testid="help-plan">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent/12 text-accent"><ShoppingBasket size={22} /></span>
        <span className="min-w-0 flex-1"><span className="block text-[16px] font-bold">Help me plan my shopping</span><span className="block text-[13px] text-silver">Make a meal plan with your diet and allergies, then save its shopping list here.</span></span>
        <ChevronRight size={18} className="text-dim" />
      </Link>
      <div className="mt-2.5 grid grid-cols-3 gap-2">
        <button onClick={() => { const l = plannerList(todayKey()); setParams({ list: l.id }); }} className="card p-3 text-left text-[14px] font-semibold" data-testid="from-planner">From Meal Planner<span className="block text-[12px] font-normal text-silver">This week</span></button>
        <button onClick={() => setRecipesOpen(true)} className="card p-3 text-left text-[14px] font-semibold" data-testid="from-recipes">Choose recipes<span className="block text-[12px] font-normal text-silver">Combine several</span></button>
        <button onClick={() => start(`Shopping · ${short(todayKey())}`, [], 'manual')} className="card p-3 text-left text-[14px] font-semibold" data-testid="new-manual">Add manually<span className="block text-[12px] font-normal text-silver">Any food or item</span></button>
      </div>

      <p className="mb-2 mt-6 px-1 text-[15px] font-semibold">Active lists</p>
      {active.length === 0 ? <p className="card p-4 text-[14px] text-silver">No lists yet. Make one from your meal plan, recipes, or add items yourself.</p> : (
        <div className="space-y-2">{active.map((l) => <ListRow key={l.id} l={l} onOpen={() => setParams({ list: l.id })} />)}</div>
      )}
      {history.length > 0 && (
        <>
          <p className="mb-2 mt-6 px-1 text-[15px] font-semibold">History</p>
          <div className="space-y-2" data-testid="grocery-history">{history.map((l) => <ListRow key={l.id} l={l} onOpen={() => setParams({ list: l.id })} />)}</div>
        </>
      )}
      <p className="mt-6 text-center text-[12px] text-dim">Shopping lists never count as food eaten. Log meals in your diary when you have them.</p>
      <PantrySheet open={pantryOpen} onClose={() => setPantryOpen(false)} />
      <RecipePicker open={recipesOpen} onClose={() => setRecipesOpen(false)} onDone={(items, names) => { setRecipesOpen(false); start(names.length === 1 ? `${names[0]} shopping` : `${names.length} recipes · ${short(todayKey())}`, items, 'recipes', { madeFrom: names }); }} />
    </div>
  );
}

function ListRow({ l, onOpen }: { l: GroceryList; onOpen: () => void }) {
  const left = outstanding(l);
  return (
    <button onClick={onOpen} className="card flex w-full items-center gap-3 p-4 text-left" data-testid="grocery-row">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{l.name}</span>
        <span className="block text-[12px] text-silver">Created {short(new Date(l.createdAt).toISOString().slice(0, 10))}{period(l) ? ` · ${period(l)}` : ''} · {l.items.length} item{l.items.length === 1 ? '' : 's'}</span>
      </span>
      <span className={cx('shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold', l.status === 'active' ? (left ? 'bg-accent/12 text-accent' : 'bg-raised text-silver') : 'bg-raised text-silver')}>
        {l.status === 'completed' ? 'Completed' : l.status === 'archived' ? 'Archived' : left ? `${left} to buy` : 'All bought'}
      </span>
    </button>
  );
}

function ListView({ list, onBack, onPantry, pantryOpen, closePantry }: { list: GroceryList; onBack: () => void; onPantry: () => void; pantryOpen: boolean; closePantry: () => void }) {
  const save = useStore((s) => s.saveGroceryList);
  const remove = useStore((s) => s.removeGroceryList);
  const [filter, setFilter] = useState<'needed' | 'bought' | 'all'>('needed');
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(list.name);
  const set = (items: GroceryItem[]) => save({ ...list, items });
  const patch = (id: string, p: Partial<GroceryItem>) => set(list.items.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const shown = list.items.filter((x) => (filter === 'needed' ? !x.bought && !x.atHome : filter === 'bought' ? x.bought || x.atHome : true) && (!q.trim() || x.name.toLowerCase().includes(q.trim().toLowerCase())));
  const left = outstanding(list);
  const share = async () => {
    const text = listText(list);
    try { if (navigator.share) { await navigator.share({ title: list.name, text }); return; } } catch (e) { if ((e as Error).name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text); toast('List copied'); } catch { toast('Couldn’t copy the list'); }
  };
  const complete = () => {
    save({ ...list, status: 'completed' }); haptic([10, 30, 10]);
    const bought = list.items.filter((x) => x.bought);
    toast('List completed and moved to history', bought.length ? { action: { label: 'Add to pantry', run: () => { const st = useStore.getState(); const have = new Set(st.pantry.map((p) => p.name.toLowerCase())); st.setPantry([...st.pantry, ...bought.filter((b) => !have.has(b.name.toLowerCase())).map((b) => ({ id: crypto.randomUUID(), name: b.name, updatedAt: Date.now() }))]); toast('Added to your pantry'); } }, ms: 6000 } : undefined);
    onBack();
  };
  return (
    <div className="mx-auto max-w-lg animate-fade-up px-5 pb-28" data-testid="grocery-list">
      <header className="pt-safe flex items-center gap-3 pb-3">
        <button onClick={onBack} className="grid h-11 w-11 place-items-center rounded-full bg-surface" aria-label="All lists"><ArrowLeft size={20} /></button>
        {renaming ? (
          <form className="flex min-w-0 flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); save({ ...list, name: name.trim() || list.name }); setRenaming(false); }}>
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="field !h-11 min-w-0 flex-1" aria-label="List name" />
            <button className="btn-primary !h-11 !px-4">Save</button>
          </form>
        ) : (
          <button onClick={() => setRenaming(true)} className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-label="Rename list"><span className="truncate text-[22px] font-extrabold tracking-tight">{list.name}</span><Pencil size={15} className="shrink-0 text-dim" /></button>
        )}
      </header>
      <p className="px-1 text-[13px] text-silver">
        Created {short(new Date(list.createdAt).toISOString().slice(0, 10))} · updated {short(new Date(list.updatedAt).toISOString().slice(0, 10))}{period(list) ? ` · for ${period(list)}` : ''}
        {list.madeFrom?.length ? <span className="block truncate">From: {list.madeFrom.slice(0, 6).join(', ')}{list.madeFrom.length > 6 ? '…' : ''}</span> : null}
      </p>
      {list.status !== 'active' && <p className="mt-2 rounded-2xl bg-raised px-4 py-2.5 text-[13px] text-silver">This list is {list.status}. Changes are saved; reopen it to shop again.</p>}

      <div className="mt-3 flex items-center gap-2">
        {(['needed', 'bought', 'all'] as const).map((f) => <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f} className={cx('chip !h-9 text-[13px]', filter === f && 'chip-on')}>{f === 'needed' ? `Needed (${left})` : f === 'bought' ? 'Purchased' : 'All'}</button>)}
      </div>
      <label className="mt-2 flex items-center gap-2 rounded-full bg-surface px-4" style={{ boxShadow: 'var(--shadow)' }}><Search size={16} className="text-dim" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search this list" className="h-11 min-w-0 flex-1 bg-transparent text-[15px] outline-none" /></label>

      {shown.length === 0 ? <p className="card mt-3 p-4 text-[14px] text-silver">{list.items.length ? (filter === 'needed' ? 'Nothing left to buy.' : 'Nothing here.') : 'No items yet. Add foods and ingredients below.'}</p> : grouped(shown).map((g) => (
        <section key={g.aisle} className="mt-4">
          <p className="px-1 text-[13px] font-semibold uppercase tracking-wide text-silver">{g.aisle}</p>
          <ul className="card mt-1.5 divide-y divide-line px-3">
            {g.items.map((x) => (
              <li key={x.id} className="flex items-center gap-3 py-2.5" data-testid="grocery-item">
                <button onClick={() => { haptic(); patch(x.id, { bought: !x.bought }); }} role="checkbox" aria-checked={!!x.bought} aria-label={`Bought ${x.name}`} className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-full border-2', x.bought ? 'border-accent bg-accent text-black' : 'border-line')}>{x.bought && <Check size={15} strokeWidth={3} />}</button>
                <span className="min-w-0 flex-1">
                  <span className={cx('block truncate text-[15px] font-semibold', (x.bought || x.atHome) && 'text-silver line-through')}>{x.name}</span>
                  {x.atHome ? <span className="block text-[12px] text-silver">At home</span> : x.from?.length ? <span className="block truncate text-[12px] text-dim">For {x.from.slice(0, 3).join(', ')}</span> : null}
                </span>
                <QtyEdit item={x} onChange={(qty) => patch(x.id, { qty })} />
                <button onClick={() => patch(x.id, { atHome: !x.atHome })} className={cx('grid h-8 w-8 shrink-0 place-items-center rounded-full', x.atHome ? 'bg-accent/15 text-accent' : 'text-dim')} aria-label={x.atHome ? `${x.name}: need to buy` : `${x.name}: already at home`}><HomeIcon size={15} /></button>
                <button onClick={() => set(list.items.filter((y) => y.id !== x.id))} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-dim" aria-label={`Remove ${x.name}`}><Trash2 size={15} /></button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <button onClick={() => setAdding(true)} className="btn-primary mt-4 w-full" data-testid="grocery-add"><Plus size={18} /> Search foods and ingredients</button>
      <div className="mt-3 grid grid-cols-2 gap-2 text-[14px]">
        <button onClick={share} className="btn-ghost !h-11"><Share2 size={16} /> Share</button>
        <button onClick={() => { const c = newList(`${list.name} (copy)`, list.source, list.items.map((x) => ({ ...x, id: crypto.randomUUID(), bought: false })), { madeFrom: list.madeFrom }); save(c); toast('List duplicated'); }} className="btn-ghost !h-11"><Copy size={16} /> Duplicate</button>
        {list.status === 'active'
          ? <button onClick={complete} className="btn-ghost !h-11" data-testid="grocery-complete"><Check size={16} /> Complete</button>
          : <button onClick={() => save({ ...list, status: 'active' })} className="btn-ghost !h-11"><RotateCcw size={16} /> Reopen</button>}
        {list.status !== 'archived' && <button onClick={() => { save({ ...list, status: 'archived' }); toast('Archived'); onBack(); }} className="btn-ghost !h-11"><Archive size={16} /> Archive</button>}
        <button onClick={() => { if (confirm(`Delete “${list.name}”?`)) { remove(list.id); onBack(); } }} className="btn-ghost !h-11 text-warn"><Trash2 size={16} /> Delete</button>
        <button onClick={onPantry} className="btn-ghost !h-11"><HomeIcon size={16} /> Pantry</button>
      </div>
      <PlanFromList list={list} />
      <AddItems open={adding} onClose={() => setAdding(false)} onAdd={(items) => { set(applyPantry(mergeItems(list.items, items), useStore.getState().pantry)); setAdding(false); toast(`Added ${items.length} item${items.length > 1 ? 's' : ''}`); }} />
      <PantrySheet open={pantryOpen} onClose={() => { closePantry(); set(applyPantry(list.items, useStore.getState().pantry)); }} />
    </div>
  );
}

/**
 * After shopping: put the recipes this list was made for into the meal plan (one serving per
 * day, as planned meals). They show in the diary as planned and count only once confirmed eaten.
 */
function PlanFromList({ list }: { list: GroceryList }) {
  const nav = useNavigate();
  const custom = useStore((s) => s.customFoods);
  const [prep, setPrep] = useState<CustomFood | null>(null);
  if (list.source === 'planner') return <button onClick={() => nav('/coach?view=plan&sub=week')} className="btn-ghost mt-2 w-full !h-11 text-[14px]" data-testid="grocery-to-plan"><CalendarPlus size={16} /> See these meals in your plan</button>;
  const names = new Set((list.madeFrom ?? []).map((n) => n.toLowerCase()));
  const recipes = custom.filter((c) => c.recipe && !c.archived && names.has(splitName(c.name).title.toLowerCase()));
  return (
    <section className="card mt-3 p-4" data-testid="grocery-to-plan">
      <p className="text-[15px] font-bold">Plan meals with this shopping</p>
      <p className="mt-0.5 text-[13px] text-silver">Planned meals appear in your diary and count only when you confirm you ate them.</p>
      {recipes.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{recipes.map((r) => <button key={r.id} onClick={() => setPrep(r)} className="chip !h-9 text-[13px]" data-testid="grocery-plan-recipe"><CalendarPlus size={14} /> {splitName(r.name).title}</button>)}</div>}
      <button onClick={() => nav('/coach?view=plan&sub=week')} className="mt-3 text-[14px] font-semibold text-accent">Open the meal planner</button>
      {prep && <MealPrepSheet food={prep} servingGrams={prep.portions?.[0]?.grams ?? 300} maxServings={prep.recipe?.servings} open onClose={() => setPrep(null)} />}
    </section>
  );
}

function QtyEdit({ item, onChange }: { item: GroceryItem; onChange: (q: number) => void }) {
  const step = item.unit === 'pcs' ? 1 : item.qty >= 500 ? 100 : item.qty >= 100 ? 50 : 10;
  return (
    <span className="flex shrink-0 items-center rounded-full bg-raised">
      <button onClick={() => onChange(Math.max(0, item.qty - step))} className="grid h-8 w-7 place-items-center" aria-label={`Less ${item.name}`}><Minus size={13} /></button>
      <span className="num min-w-[3.4rem] text-center text-[13px] font-semibold">{fmtQty(item)}</span>
      <button onClick={() => onChange(item.qty + step)} className="grid h-8 w-7 place-items-center" aria-label={`More ${item.name}`}><Plus size={13} /></button>
    </span>
  );
}

/** Add foods and ingredients from Nutivili's own database (several at once), with amount and unit. */
function AddItems({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (items: GroceryItem[]) => void }) {
  const { db } = useFoodDb();
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<{ name: string; qty: string; unit: GroceryUnit }[]>([]);
  useEffect(() => { if (open) { setQ(''); setPicked([]); } }, [open]);
  const custom = useStore((s) => s.customFoods);
  const results = useMemo(() => (db && q.trim().length > 1 ? searchFoods(q, { limit: 12, custom: custom.filter((c) => !c.archived) }) : []), [db, q, custom]);
  const names = [...new Set(results.map((f) => splitName(f.name).title))];
  const toggle = (n: string) => setPicked((p) => (p.some((x) => x.name === n) ? p.filter((x) => x.name !== n) : [...p, { name: n, qty: '', unit: 'g' }]));
  return (
    <Sheet open={open} onClose={onClose} title="Add to list">
      <div className="px-5" data-testid="grocery-search">
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tomatoes, chicken, thyme, rice…" className="field" aria-label="Search foods and ingredients" />
        {q.trim().length > 1 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {names.map((n) => <button key={n} onClick={() => toggle(n)} aria-pressed={picked.some((x) => x.name === n)} className={cx('chip !h-10 text-[14px]', picked.some((x) => x.name === n) && 'chip-on')}>{picked.some((x) => x.name === n) ? <Check size={14} /> : <Plus size={14} />} {n}</button>)}
            <button onClick={() => toggle(q.trim().replace(/^./, (c) => c.toUpperCase()))} className="chip !h-10 text-[14px]"><Plus size={14} /> “{q.trim()}”</button>
          </div>
        )}
        {picked.length > 0 && (
          <ul className="mt-4 space-y-2">
            {picked.map((p, i) => (
              <li key={p.name} className="flex items-center gap-2 rounded-2xl bg-raised px-3 py-2">
                <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{p.name}</span>
                <input inputMode="decimal" value={p.qty} onChange={(e) => setPicked((x) => x.map((y, j) => (j === i ? { ...y, qty: e.target.value.replace(/[^\d.]/g, '') } : y)))} placeholder="Amount" className="field !h-9 !w-20 !py-0 text-center text-[14px]" aria-label={`Amount of ${p.name}`} />
                <select value={p.unit} onChange={(e) => setPicked((x) => x.map((y, j) => (j === i ? { ...y, unit: e.target.value as GroceryUnit } : y)))} className="field !h-9 !w-auto !py-0 text-[14px]" aria-label={`Unit for ${p.name}`}><option value="g">g</option><option value="ml">ml</option><option value="pcs">pieces</option></select>
              </li>
            ))}
          </ul>
        )}
        <button disabled={!picked.length} onClick={() => onAdd(picked.map((p) => makeItem(p.name, Number(p.qty) || (p.unit === 'pcs' ? 1 : 0), p.unit, { manual: true })))} className="btn-primary mt-4 w-full" data-testid="grocery-add-confirm">{picked.length ? `Add ${picked.length} to list` : 'Pick items above'}</button>
      </div>
    </Sheet>
  );
}

/** What's already at home: marked on every list so it isn't bought twice. */
function PantrySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pantry = useStore((s) => s.pantry);
  const setPantry = useStore((s) => s.setPantry);
  const [v, setV] = useState('');
  const add = () => { const n = v.trim(); if (!n || pantry.some((p) => p.name.toLowerCase() === n.toLowerCase())) return; setPantry([...pantry, { id: crypto.randomUUID(), name: n.replace(/^./, (c) => c.toUpperCase()), updatedAt: Date.now() }]); setV(''); };
  return (
    <Sheet open={open} onClose={onClose} title="Pantry">
      <div className="px-5" data-testid="pantry">
        <p className="text-[13px] text-silver">Things you already have. They’re marked “at home” on your lists so you don’t buy them again.</p>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <input value={v} onChange={(e) => setV(e.target.value)} placeholder="e.g. Salt, rice, olive oil" className="field min-w-0 flex-1" aria-label="Add to pantry" />
          <button className="btn-primary !h-14 !px-5">Add</button>
        </form>
        {pantry.length === 0 ? <p className="mt-4 text-[14px] text-dim">Nothing in your pantry yet.</p> : (
          <div className="mt-4 flex flex-wrap gap-2">{pantry.map((p) => <button key={p.id} onClick={() => setPantry(pantry.filter((x) => x.id !== p.id))} className="chip !h-10 text-[14px]" aria-label={`Remove ${p.name} from pantry`}>{p.name} <Trash2 size={13} /></button>)}</div>
        )}
      </div>
    </Sheet>
  );
}

/** Pick several recipes (yours and saved ones), set servings, and combine their ingredients. */
function RecipePicker({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (items: GroceryItem[], names: string[]) => void }) {
  const custom = useStore((s) => s.customFoods);
  const saved = useStore((s) => s.savedRecipes);
  const options = useMemo(() => [
    ...custom.filter((c) => c.recipe && !c.archived).map((c) => ({ id: c.id, name: splitName(c.name).title, base: c.recipe!.servings || 1, items: c.recipe!.ingredients.map((i) => ({ name: i.name, grams: i.grams })) })),
    ...saved.map((r) => ({ id: r.id, name: r.recipe.title, base: r.recipe.servings || 1, items: r.recipe.ingredients.map((i) => ({ name: i.name, grams: i.grams })) })),
  ], [custom, saved]);
  const [serv, setServ] = useState<Record<string, number>>({});
  useEffect(() => { if (open) setServ({}); }, [open]);
  const chosen = options.filter((o) => serv[o.id] > 0);
  return (
    <Sheet open={open} onClose={onClose} title="Choose recipes">
      <div className="px-5" data-testid="recipe-picker">
        {options.length === 0 ? <p className="text-[14px] text-silver">No recipes yet. <Link to="/recipes" className="font-semibold text-accent">Explore recipes</Link> or create your own, then come back.</p> : (
          <ul className="space-y-2">
            {options.map((o) => (
              <li key={o.id} className="flex items-center gap-3 rounded-2xl bg-raised px-3 py-2.5">
                <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{o.name}</span><span className="block text-[12px] text-silver">{o.items.length} ingredients · makes {o.base}</span></span>
                <span className="flex items-center rounded-full bg-surface">
                  <button onClick={() => setServ((s) => ({ ...s, [o.id]: Math.max(0, (s[o.id] ?? 0) - 1) }))} className="grid h-9 w-9 place-items-center" aria-label={`Fewer servings of ${o.name}`}><Minus size={14} /></button>
                  <span className="num w-14 text-center text-[13px] font-semibold">{serv[o.id] ? `${serv[o.id]} serv.` : 'Add'}</span>
                  <button onClick={() => setServ((s) => ({ ...s, [o.id]: (s[o.id] ?? 0) + (s[o.id] ? 1 : o.base) }))} className="grid h-9 w-9 place-items-center" aria-label={`More servings of ${o.name}`}><Plus size={14} /></button>
                </span>
              </li>
            ))}
          </ul>
        )}
        <button disabled={!chosen.length} onClick={() => {
          let items: GroceryItem[] = [];
          for (const o of chosen) { const f = serv[o.id] / o.base; items = mergeItems(items, o.items.map((i) => makeItem(i.name, i.grams * f, 'g', { from: [o.name] }))); }
          onDone(items, chosen.map((o) => o.name));
        }} className="btn-primary mt-4 w-full" data-testid="recipes-make-list">{chosen.length ? `Make a list from ${chosen.length} recipe${chosen.length > 1 ? 's' : ''}` : 'Choose recipes above'}</button>
      </div>
    </Sheet>
  );
}

