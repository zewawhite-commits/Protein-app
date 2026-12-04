import { MealPrepSheet } from '@/components/MealPrep';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Archive, ArrowLeft, CalendarPlus, Check, ChevronRight, Copy, Home as HomeIcon, Minus, Pencil, Plus, RefreshCw, RotateCcw, Search, Share2, ShoppingBasket, Trash2 } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useAllFoods, useFoodDb } from '@/lib/hooks';
import { searchFoods, splitName } from '@/lib/foods';
import { addDays, formatDay, todayKey, weekOf } from '@/lib/dates';
import { buildIndex, cuisinesOf, mealTypeOf, type IndexedRecipe } from '@/lib/recipeIndex';
import { fitsPrefs } from '@/lib/goals';
import { useMealOptions } from '@/lib/meals';
import { AllergyGuard } from '@/components/Allergy';
import type { Meal } from '@/lib/types';
import { SOURCE_LABEL, applyPantry, fmtQty, grouped, listText, makeItem, mergeItems, needsFromPlanned, newList, outstanding, recipeNeeds, refreshFromNeeds, reuseList, sourcesOf, type GroceryItem, type GroceryList, type GroceryUnit, type ListMeal } from '@/lib/grocery';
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
  const helping = params.get('help') === '1';
  // A new list waits here until it has a name (the "Save your shopping list" step).
  const [pending, setPending] = useState<{ name: string; items: GroceryItem[]; source: GroceryList['source']; extra: Partial<GroceryList> } | null>(null);

  // From the Meal Planner: build or refresh this week's list and open it.
  useEffect(() => {
    if (params.get('from') !== 'planner') return;
    const l = plannerList(params.get('week') ?? todayKey());
    setParams({ list: l.id }, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // A Meal Planner list is brought up to date with the plan whenever it's opened.
  useEffect(() => {
    const l = useStore.getState().groceryLists.find((x) => x.id === openId);
    if (l?.source === 'planner' && l.status === 'active' && l.from) plannerList(l.from);
  }, [openId]);

  const saveSheet = <SaveListSheet pending={pending} onClose={() => setPending(null)} onSave={(name, from, to) => {
    if (!pending) return;
    const { from: _f, to: _t, ...extra } = pending.extra; // eslint-disable-line @typescript-eslint/no-unused-vars
    const l = newList(name, pending.source, applyPantry(pending.items, useStore.getState().pantry), { ...extra, ...(from && to ? { from, to } : {}) });
    save(l); haptic([10, 30, 10]); setPending(null); setParams({ list: l.id }); toast('Shopping list saved');
  }} />;
  if (helping) return <>{<HelpPlan onBack={() => setParams({})} onDone={(items, meals) => setPending({ name: 'High protein weekly shopping', items, source: 'help', extra: { madeFrom: meals.map((m) => m.name), meals, from: todayKey(), to: addDays(todayKey(), 6) } })} />}{saveSheet}</>;

  const open = lists.find((l) => l.id === openId);
  if (open) return <ListView list={open} onBack={() => setParams({})} onPantry={() => setPantryOpen(true)} pantryOpen={pantryOpen} closePantry={() => setPantryOpen(false)} />;

  const active = lists.filter((l) => l.status === 'active');
  const history = lists.filter((l) => l.status !== 'active');
  const start = (name: string, items: GroceryItem[], source: GroceryList['source'], extra: Partial<GroceryList> = {}) => { haptic(); setPending({ name, items, source, extra }); };

  return (
    <div className="mx-auto max-w-lg animate-fade-up px-5 pb-28" data-testid="grocery">
      <header className="pt-safe flex items-center gap-3 pb-4">
        <button onClick={() => (window.history.length > 1 ? nav(-1) : nav('/'))} className="grid h-11 w-11 place-items-center rounded-full bg-surface" aria-label="Back"><ArrowLeft size={20} /></button>
        <h1 className="flex-1 text-[26px] font-extrabold tracking-tight">Grocery list</h1>
        <button onClick={() => setPantryOpen(true)} className="chip !h-10" data-testid="pantry-open"><HomeIcon size={15} /> Pantry</button>
      </header>

      <button onClick={() => setParams({ help: '1' })} className="card flex w-full items-center gap-4 p-4 text-left" data-testid="help-plan">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent/12 text-accent"><ShoppingBasket size={22} /></span>
        <span className="min-w-0 flex-1"><span className="block text-[16px] font-bold">Help me plan my shopping</span><span className="block text-[13px] text-silver">Pick meals we suggest for your diet and allergies. We list every ingredient, and you can add the meals to your planner.</span></span>
        <ChevronRight size={18} className="text-dim" />
      </button>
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
      {saveSheet}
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
  const [detail, setDetail] = useState<string | null>(null);
  const nav = useNavigate();
  // Completed and archived lists are a record: shop from a fresh copy instead of changing them.
  const ro = list.status !== 'active';
  const set = (items: GroceryItem[]) => { if (!ro) save({ ...list, items }); };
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
        <span className="block font-semibold text-accent" data-testid="list-source">{SOURCE_LABEL[list.source]}</span>
        Created {short(new Date(list.createdAt).toISOString().slice(0, 10))} · updated {short(new Date(list.updatedAt).toISOString().slice(0, 10))}{period(list) ? ` · for ${period(list)}` : ''}
        {list.madeFrom?.length ? <span className="block truncate">From: {list.madeFrom.slice(0, 6).join(', ')}{list.madeFrom.length > 6 ? '…' : ''}</span> : null}
      </p>
      {ro && (
        <div className="mt-2 rounded-2xl bg-raised px-4 py-3" data-testid="list-readonly">
          <p className="text-[13px] text-silver">This list is {list.status} and kept as it was. To shop from it again, use a fresh copy.</p>
          <button onClick={() => { const c = reuseList(list); save(c); haptic(); toast('New list ready to shop'); nav(`/grocery?list=${c.id}`, { replace: true }); }} className="btn-primary mt-2.5 w-full !h-11 text-[14px]" data-testid="list-reuse"><RefreshCw size={16} /> Shop with this list again</button>
        </div>
      )}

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
                <button disabled={ro} onClick={() => { haptic(); patch(x.id, { bought: !x.bought }); }} role="checkbox" aria-checked={!!x.bought} aria-label={`Bought ${x.name}`} className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-full border-2', x.bought ? 'border-accent bg-accent text-black' : 'border-line')}>{x.bought && <Check size={15} strokeWidth={3} />}</button>
                <button onClick={() => setDetail(x.id)} className="min-w-0 flex-1 text-left" data-testid="grocery-item-open">
                  <span className={cx('block truncate text-[15px] font-semibold', (x.bought || x.atHome) && 'text-silver line-through')}>{x.name}</span>
                  {x.atHome ? <span className="block text-[12px] text-silver">At home</span> : <span className="block truncate text-[12px] text-dim">{x.from?.length ? `For ${x.from.slice(0, 2).join(', ')}${x.from.length > 2 ? ` +${x.from.length - 2} more` : ''}` : sourcesOf(x, list)[0]}</span>}
                </button>
                {ro ? <span className="num shrink-0 text-[13px] font-semibold text-silver">{fmtQty(x)}</span> : <QtyEdit item={x} onChange={(qty) => patch(x.id, { qty })} />}
                {!ro && <><button onClick={() => patch(x.id, { atHome: !x.atHome })} className={cx('grid h-8 w-8 shrink-0 place-items-center rounded-full', x.atHome ? 'bg-accent/15 text-accent' : 'text-dim')} aria-label={x.atHome ? `${x.name}: need to buy` : `${x.name}: already at home`}><HomeIcon size={15} /></button>
                <button onClick={() => set(list.items.filter((y) => y.id !== x.id))} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-dim" aria-label={`Remove ${x.name}`}><Trash2 size={15} /></button></>}
              </li>
            ))}
          </ul>
        </section>
      ))}

      {!ro && <button onClick={() => setAdding(true)} className="btn-primary mt-4 w-full" data-testid="grocery-add"><Plus size={18} /> Search foods and ingredients</button>}
      <div className="mt-3 grid grid-cols-2 gap-2 text-[14px]">
        <button onClick={share} className="btn-ghost !h-11"><Share2 size={16} /> Share</button>
        <button onClick={() => { const c = newList(`${list.name} (copy)`, list.source, list.items.map((x) => ({ ...x, id: crypto.randomUUID(), bought: false })), { madeFrom: list.madeFrom }); save(c); toast('List duplicated'); }} className="btn-ghost !h-11"><Copy size={16} /> Duplicate</button>
        {list.status === 'active'
          ? <button onClick={complete} className="btn-ghost !h-11" data-testid="grocery-complete"><Check size={16} /> Complete</button>
          : list.status === 'archived' ? <button onClick={() => save({ ...list, status: 'active' })} className="btn-ghost !h-11"><RotateCcw size={16} /> Unarchive</button> : null}
        {list.status !== 'archived' && <button onClick={() => { save({ ...list, status: 'archived' }); toast('Archived'); onBack(); }} className="btn-ghost !h-11"><Archive size={16} /> Archive</button>}
        <button onClick={() => { if (confirm(`Delete “${list.name}”?`)) { remove(list.id); onBack(); } }} className="btn-ghost !h-11 text-warn"><Trash2 size={16} /> Delete</button>
        <button onClick={onPantry} className="btn-ghost !h-11"><HomeIcon size={16} /> Pantry</button>
      </div>
      <PlanFromList list={list} />
      <ItemSheet list={list} id={detail} ro={ro} onClose={() => setDetail(null)} onPatch={patch} onRemove={(id) => { set(list.items.filter((y) => y.id !== id)); setDetail(null); }} />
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
  const recipes = custom.filter((c) => c.recipe && !c.archived && names.has(splitName(c.name).title.toLowerCase()) && !list.meals?.some((m) => m.food.id === c.id));
  return (
    <section className="card mt-3 p-4" data-testid="grocery-to-plan">
      <p className="text-[15px] font-bold">Plan meals with this shopping</p>
      <p className="mt-0.5 text-[13px] text-silver">Planned meals appear in your diary and count only when you confirm you ate them.</p>
      {list.meals?.length ? <PlanMeals list={list} /> : null}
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
  const [picked, setPicked] = useState<{ name: string; qty: string; unit: GroceryUnit; via?: 'db' | 'typed' }[]>([]);
  const [cat, setCat] = useState<string | null>(null);
  useEffect(() => { if (open) { setQ(''); setPicked([]); setCat(null); } }, [open]);
  const custom = useStore((s) => s.customFoods);
  const results = useMemo(() => (db && q.trim().length > 1 ? searchFoods(q, { limit: 12, custom: custom.filter((c) => !c.archived) }) : []), [db, q, custom]);
  const names = [...new Set(results.map((f) => splitName(f.name).title))];
  const toggle = (n: string, via?: 'db' | 'typed') => setPicked((p) => (p.some((x) => x.name === n) ? p.filter((x) => x.name !== n) : [...p, { name: n, qty: '', unit: BY_PIECE.test(n) ? 'pcs' : 'g', via }]));
  const chip = (n: string, via?: 'db' | 'typed') => <button key={n} onClick={() => toggle(n, via)} aria-pressed={picked.some((x) => x.name === n)} className={cx('chip !h-10 text-[14px]', picked.some((x) => x.name === n) && 'chip-on')}>{picked.some((x) => x.name === n) ? <Check size={14} /> : <Plus size={14} />} {n}</button>;
  return (
    <Sheet open={open} onClose={onClose} title="Add to list">
      <div className="px-5" data-testid="grocery-search">
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tomatoes, chicken, thyme, rice…" className="field" aria-label="Search foods and ingredients" />
        {q.trim().length > 1 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {names.map((n) => chip(n, 'db'))}
            <button onClick={() => toggle(q.trim().replace(/^./, (c) => c.toUpperCase()), 'typed')} className="chip !h-10 text-[14px]"><Plus size={14} /> “{q.trim()}”</button>
          </div>
        )}
        {q.trim().length <= 1 && (
          <div className="mt-3" data-testid="grocery-browse">
            <p className="text-[13px] font-semibold text-silver">Or browse</p>
            <div className="no-scrollbar -mx-5 mt-2 flex gap-2 overflow-x-auto px-5">
              {Object.keys(BROWSE).map((c) => <button key={c} onClick={() => setCat(cat === c ? null : c)} aria-pressed={cat === c} className={cx('chip !h-9 shrink-0 text-[13px]', cat === c && 'chip-on')} data-testid={`browse-${c}`}>{c}</button>)}
            </div>
            {cat && <div className="mt-3 flex flex-wrap gap-2">{BROWSE[cat].map((n) => chip(n))}</div>}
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
        <button disabled={!picked.length} onClick={() => onAdd(picked.map((p) => makeItem(p.name, Number(p.qty) || (p.unit === 'pcs' ? 1 : 0), p.unit, { manual: true, ...(p.via && { via: p.via }) })))} className="btn-primary mt-4 w-full" data-testid="grocery-add-confirm">{picked.length ? `Add ${picked.length} to list` : 'Pick items above'}</button>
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


/** Counted in pieces by default when added by hand. */
const BY_PIECE = /^(eggs?|bananas?|apples?|oranges?|lemons?|limes?|avocados?|mangoes|plantains?|bread|tortillas|onions?|garlic|bell peppers?|cucumbers?|cabbage|lettuce|pineapple|watermelon|stock cubes)$/i;

/** The main protein of a dish, so ideas aren't all shrimp or all chicken. */
const PROTEIN_RE = /\b(shrimps?|prawns?|chicken|beef|pork|lamb|mutton|goat|turkey|duck|salmon|tuna|cod|tilapia|sardines?|mackerel|fish|crab|lobster|squid|octopus|mussels?|clams?|eggs?|tofu|tempeh|lentils?|chickpeas?|beans?|paneer|cheese|yogh?urt|seitan)\b/;
const MAIN_ALIAS: Record<string, string> = { shrimp: 'shellfish', shrimps: 'shellfish', prawn: 'shellfish', prawns: 'shellfish', crab: 'shellfish', lobster: 'shellfish', squid: 'shellfish', octopus: 'shellfish', mussel: 'shellfish', mussels: 'shellfish', clam: 'shellfish', clams: 'shellfish', salmon: 'fish', tuna: 'fish', cod: 'fish', tilapia: 'fish', sardine: 'fish', sardines: 'fish', mackerel: 'fish', egg: 'eggs', lentil: 'lentils', chickpea: 'beans', chickpeas: 'beans', bean: 'beans', mutton: 'lamb', yoghurt: 'yogurt' };

/** Common ingredients to browse, by shelf. Picking one adds it by name; amounts are up to the person. */
const BROWSE: Record<string, string[]> = {
  Vegetables: ['Tomatoes', 'Onions', 'Spinach', 'Carrots', 'Bell peppers', 'Broccoli', 'Cabbage', 'Cucumber', 'Lettuce', 'Garlic', 'Ginger', 'Potatoes', 'Sweet potatoes', 'Mushrooms', 'Courgettes', 'Green beans', 'Okra', 'Scotch bonnet peppers'],
  Fruits: ['Bananas', 'Apples', 'Oranges', 'Lemons', 'Avocados', 'Berries', 'Grapes', 'Mangoes', 'Pineapple', 'Watermelon', 'Plantains'],
  'Meat & poultry': ['Chicken breast', 'Chicken thighs', 'Whole chicken', 'Beef mince', 'Beef steak', 'Turkey mince', 'Lamb', 'Goat meat'],
  'Fish & seafood': ['Salmon', 'Tuna, canned', 'Cod', 'Tilapia', 'Mackerel', 'Sardines, canned', 'Prawns', 'Catfish'],
  'Grains & cereals': ['Rice', 'Oats', 'Pasta', 'Bread', 'Quinoa', 'Couscous', 'Flour', 'Tortillas', 'Noodles'],
  'Dairy & alternatives': ['Milk', 'Greek yogurt', 'Eggs', 'Cheddar cheese', 'Cottage cheese', 'Butter', 'Soy milk', 'Oat milk'],
  'Spices & herbs': ['Salt', 'Black pepper', 'Curry powder', 'Thyme', 'Paprika', 'Cumin', 'Turmeric', 'Chilli flakes', 'Oregano', 'Basil', 'Bay leaves', 'Cinnamon'],
  'Oils & sauces': ['Olive oil', 'Vegetable oil', 'Soy sauce', 'Tomato paste', 'Vinegar', 'Mustard', 'Hot sauce', 'Palm oil'],
  'Nuts & seeds': ['Almonds', 'Peanuts', 'Peanut butter', 'Cashews', 'Walnuts', 'Chia seeds', 'Sesame seeds', 'Sunflower seeds'],
  'Legumes & beans': ['Lentils', 'Chickpeas', 'Black beans', 'Kidney beans', 'Black-eyed beans', 'Tofu', 'Edamame'],
  Other: ['Stock cubes', 'Honey', 'Sugar', 'Baking powder', 'Coffee', 'Tea'],
};

/** Liked cuisines (from onboarding) → what to look for in a dish's country or style. */
const LIKE_RE: Record<string, RegExp> = {
  British: /United Kingdom|England|Scotland|Wales|Ireland|British|Irish/, American: /United States|Canada|American/, Italian: /Ital/, Mediterranean: /Mediterranean|Italy|Greece|Spain|Lebanon|Cyprus/,
  Mexican: /Mexic/, Chinese: /China|Chinese/, Indian: /India/, Japanese: /Japan/, Thai: /Thai/, 'Middle Eastern': /Middle Eastern/, French: /France|French/, Spanish: /Spain|Spanish/,
  Korean: /Korea/, Caribbean: /Caribbean|Jamaica|Trinidad/, Turkish: /Türkiye|Turk/, Greek: /Gree/, Vietnamese: /Vietnam/, 'Latin American': /Latin American/,
  'West African': /Nigeria|Ghana|Senegal|West African|Benin|Togo|Sierra|Liberia|Gambia|Mali|Burkina|Ivory|Côte/, 'East African': /Kenya|Tanzania|Uganda|Ethiopia|East African|Rwanda|Somalia/,
  'North African': /Morocco|Tunisia|Algeria|Egypt|Libya|North African/, 'Southern African': /South Africa|Zimbabwe|Botswana|Namibia|Southern African|Zambia|Mozambique/,
  Pakistani: /Pakistan/, 'Eastern European': /Poland|Russia|Ukraine|Hungary|Romania|Czech|Eastern European/, Filipino: /Philippin|Filipino/, Indonesian: /Indonesia/, 'Fast food': /burger|pizza|fries|hot dog|nuggets/i,
};

interface Option { key: string; name: string; sub: string; food: import('@/lib/types').Food; servingGrams: number; needs: (servings: number) => GroceryItem[] }

const TABS = ['For you', 'Breakfast', 'Mains', 'Soups & stews', 'Salads & sides', 'Snacks & street food', 'Your recipes'] as const;

/**
 * "Help me plan my shopping": suggests measured dishes that fit the person's diet, allergies and
 * favourite cuisines; they choose meals and servings, and every ingredient goes on a saved list.
 * Nothing goes into the planner or diary unless they choose to add it afterwards.
 */
function HelpPlan({ onBack, onDone }: { onBack: () => void; onDone: (items: GroceryItem[], meals: ListMeal[]) => void }) {
  const foods = useAllFoods();
  const profile = useStore((s) => s.profile);
  const custom = useStore((s) => s.customFoods);
  const hideKcal = useStore((s) => !!s.settings.hideCalories);
  const [tab, setTab] = useState<(typeof TABS)[number]>('For you');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [chosen, setChosen] = useState<Record<string, { opt: Option; servings: number }>>({});
  const likes = profile?.cuisines ?? [];
  const index = useMemo(() => (foods ? buildIndex(foods).filter((r) => r.type !== 'Drinks' && r.type !== 'Desserts' && fitsPrefs(r.food, profile)) : null), [foods, profile]);
  const libOpt = (r: IndexedRecipe): Option => {
    const g = r.food.portions?.[0]?.grams ?? 300;
    const p = r.food.per100;
    const per = (v: number | null | undefined) => (v == null ? null : Math.round((v * g) / 100));
    const kcal = per(p.kcal), protein = per(p.protein);
    return {
      key: r.food.id, name: r.name, food: r.food, servingGrams: g,
      sub: [r.country, `1 serving ${Math.round(g)} g`, !hideKcal ? (kcal == null ? 'kcal unknown' : `${kcal} kcal`) : '', protein == null ? 'protein unknown' : `${protein} g protein`].filter(Boolean).join(' · '),
      needs: (n) => recipeNeeds(r.name, r.ingredients, g, n, r.yieldGrams),
    };
  };
  const mine = useMemo<Option[]>(() => custom.filter((c) => c.recipe && !c.archived && fitsPrefs(c, profile)).map((c) => {
    const base = c.recipe!.servings || 1;
    const g = c.portions?.[0]?.grams ?? 300;
    const name = splitName(c.name).title;
    return { key: c.id, name, food: c, servingGrams: g, sub: `Your recipe · makes ${base}`, needs: (n: number) => mergeItems([], c.recipe!.ingredients.map((i) => makeItem(i.name, (i.grams * n) / base, 'g', { from: [name] }))) };
  }), [custom, profile]);
  const ranked = useMemo(() => {
    if (!index) return [];
    const liked = likes.map((l) => LIKE_RE[l]).filter(Boolean);
    const info = (r: IndexedRecipe) => {
      const g = r.food.portions?.[0]?.grams ?? 300;
      const p = r.food.per100.protein ?? 0, k = r.food.per100.kcal ?? 0;
      const text = `${r.country ?? ''} ${r.cuisine} ${cuisinesOf(r.country, r.cuisine).join(' ')} ${r.name}`;
      const like = liked.some((re) => re.test(text));
      const perServing = (p * g) / 100;
      // A meal worth shopping for: some energy and protein per serving (no teas, broths or garnishes).
      const meal = k >= 40 && (k * g) / 100 >= 150 && perServing >= 8;
      // Protein for the energy (capped so lean seafood doesn't win every time), protein per serving,
      // and the person's favourite cuisines. International first: Nigerian dishes sit lower unless
      // West African food is a favourite.
      const score = Math.min(k ? (p * 100) / k : 0, 12) + Math.min(perServing, 45) / 6 + (like ? 8 : 0) - (!like && r.country === 'Nigeria' ? 4 : 0);
      const main = PROTEIN_RE.exec(`${r.name} ${r.ingredients.map((i) => i.name).join(' ')}`.toLowerCase())?.[1] ?? 'other';
      return { meal, score, main: MAIN_ALIAS[main] ?? main };
    };
    const scored = index.map((r) => ({ r, ...info(r) })).filter((x) => x.meal).sort((a, b) => b.score - a.score);
    // Variety: at most two dishes per country and per main protein in the first ideas.
    const out: IndexedRecipe[] = [], rest: IndexedRecipe[] = [];
    const byCountry = new Map<string, number>(), byMain = new Map<string, number>();
    for (const x of scored) {
      const c = x.r.country ?? x.r.cuisine;
      const okC = (byCountry.get(c) ?? 0) < 2, okM = (byMain.get(x.main) ?? 0) < Math.max(2, Math.floor(out.length / 8));
      if (out.length > 160 || (okC && okM)) { out.push(x.r); byCountry.set(c, (byCountry.get(c) ?? 0) + 1); byMain.set(x.main, (byMain.get(x.main) ?? 0) + 1); } else rest.push(x.r);
    }
    return [...out, ...rest];
  }, [index, likes]);
  const shown = useMemo<Option[]>(() => {
    if (tab === 'Your recipes') return mine.filter((o) => !q.trim() || o.name.toLowerCase().includes(q.trim().toLowerCase()));
    const term = q.trim().toLowerCase();
    const pool = ranked.filter((r) => (tab === 'For you' || r.type === tab) && (!term || r.name.toLowerCase().includes(term)));
    return pool.slice(page * 8, page * 8 + 8).map(libOpt);
  }, [tab, q, page, ranked, mine]); // eslint-disable-line react-hooks/exhaustive-deps
  const picks = Object.values(chosen);
  const servingsTotal = picks.reduce((a, p) => a + p.servings, 0);
  const setServ = (o: Option, d: number) => { haptic(); setChosen((c) => { const n = Math.max(0, (c[o.key]?.servings ?? 0) + d); const { [o.key]: _, ...rest } = c; return n ? { ...rest, [o.key]: { opt: o, servings: n } } : rest; }); };
  const finish = () => {
    let items: GroceryItem[] = [];
    for (const p of picks) items = mergeItems(items, p.opt.needs(p.servings));
    onDone(items, picks.map((p) => ({ name: p.opt.name, food: p.opt.food, servingGrams: p.opt.servingGrams, servings: p.servings })));
  };
  return (
    <div className="mx-auto max-w-lg animate-fade-up px-5 pb-40" data-testid="help-flow">
      <header className="pt-safe flex items-center gap-3 pb-2">
        <button onClick={onBack} className="grid h-11 w-11 place-items-center rounded-full bg-surface" aria-label="Back"><ArrowLeft size={20} /></button>
        <h1 className="flex-1 text-[22px] font-extrabold tracking-tight">Help me plan my shopping</h1>
      </header>
      <p className="px-1 text-[14px] text-silver">Choose the meals you’d like to cook and how many servings. Every ingredient goes on your list; you can add the meals to your planner afterwards if you want.</p>
      <AllergyGuard className="mt-2" />
      <label className="mt-3 flex items-center gap-2 rounded-full bg-surface px-4" style={{ boxShadow: 'var(--shadow)' }}><Search size={16} className="text-dim" /><input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Search dishes" className="h-11 min-w-0 flex-1 bg-transparent text-[15px] outline-none" aria-label="Search dishes" /></label>
      <div className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5">
        {TABS.map((t) => <button key={t} onClick={() => { setTab(t); setPage(0); }} aria-pressed={tab === t} className={cx('chip !h-9 shrink-0 text-[13px]', tab === t && 'chip-on')}>{t === 'Snacks & street food' ? 'Snacks' : t}</button>)}
      </div>
      {!index && tab !== 'Your recipes' ? <p className="card mt-3 p-4 text-[14px] text-silver">Loading dishes…</p> : shown.length === 0 ? (
        <p className="card mt-3 p-4 text-[14px] text-silver">{tab === 'Your recipes' ? 'No recipes of your own yet. Build or import one in Recipes.' : 'No dishes match. Try another word or tab.'}</p>
      ) : (
        <ul className="mt-3 space-y-2" data-testid="help-options">
          {shown.map((o) => {
            const n = chosen[o.key]?.servings ?? 0;
            return (
              <li key={o.key} className={cx('card flex items-center gap-3 p-3.5', n > 0 && 'ring-2 ring-accent/60')} data-testid="help-option">
                <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold leading-snug">{o.name}</span><span className="mt-0.5 block text-[12px] text-silver">{o.sub}</span></span>
                {n === 0 ? <button onClick={() => setServ(o, 2)} className="chip !h-9 shrink-0 text-[13px]" data-testid="help-add"><Plus size={14} /> Add</button> : (
                  <span className="flex shrink-0 items-center rounded-full bg-raised">
                    <button onClick={() => setServ(o, -1)} className="grid h-9 w-9 place-items-center" aria-label={`Fewer servings of ${o.name}`}><Minus size={14} /></button>
                    <span className="num w-[4.2rem] text-center text-[13px] font-semibold">{n} serv.</span>
                    <button onClick={() => setServ(o, 1)} className="grid h-9 w-9 place-items-center" aria-label={`More servings of ${o.name}`}><Plus size={14} /></button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {tab !== 'Your recipes' && shown.length === 8 && <button onClick={() => { haptic(); setPage((p) => p + 1); }} className="btn-ghost mt-3 w-full !h-11 text-[14px]" data-testid="help-more"><RefreshCw size={15} /> Show other ideas</button>}
      <Link to="/coach?view=plan" className="mt-4 block text-center text-[13px] font-semibold text-accent">Prefer a full day-by-day plan? Make a meal plan in Coach</Link>
      <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-lg px-5 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-3" style={{ background: 'linear-gradient(to top, var(--bg) 70%, transparent)' }}>
        {picks.length > 0 && <p className="mb-2 truncate text-center text-[13px] text-silver" data-testid="help-summary">{picks.length} meal{picks.length > 1 ? 's' : ''} · {servingsTotal} serving{servingsTotal > 1 ? 's' : ''}: {picks.map((p) => p.opt.name).join(', ')}</p>}
        <button disabled={!picks.length} onClick={() => { haptic([10, 30, 10]); finish(); }} className="btn-primary w-full" data-testid="help-make-list">{picks.length ? 'Make my shopping list' : 'Add meals above'}</button>
      </div>
    </div>
  );
}

/** "Save your shopping list": an editable name, an optional shopping period, and when it was made. */
function SaveListSheet({ pending, onClose, onSave }: { pending: { name: string; items: GroceryItem[]; extra: Partial<GroceryList> } | null; onClose: () => void; onSave: (name: string, from?: string, to?: string) => void }) {
  const [name, setName] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  useEffect(() => { if (pending) { setName(pending.name); setFrom(pending.extra.from ?? ''); setTo(pending.extra.to ?? ''); } }, [pending]);
  const n = pending?.items.length ?? 0;
  return (
    <Sheet open={!!pending} onClose={onClose} title="Save your shopping list">
      <form className="px-5" data-testid="save-list" onSubmit={(e) => { e.preventDefault(); onSave(name.trim() || 'Shopping list', from && to && to >= from ? from : undefined, from && to && to >= from ? to : undefined); }}>
        <label className="block text-[14px] font-semibold">List name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="field mt-1.5" data-testid="save-list-name" />
        </label>
        <p className="mt-4 text-[14px] font-semibold">Shopping period <span className="font-normal text-dim">(optional)</span></p>
        <div className="mt-1.5 flex items-center gap-2">
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="field !h-11 min-w-0 flex-1 text-[14px]" aria-label="Shopping from" />
          <span className="text-silver">–</span>
          <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className="field !h-11 min-w-0 flex-1 text-[14px]" aria-label="Shopping to" />
        </div>
        <p className="mt-4 text-[13px] text-silver">Created on {formatDay(todayKey(), { day: 'numeric', month: 'long', year: 'numeric' })} · {n ? `${n} ingredient${n === 1 ? '' : 's'}` : 'empty list: add items next'}</p>
        {pending?.extra.madeFrom?.length ? <p className="mt-1 text-[13px] text-silver">From: {pending.extra.madeFrom.join(', ')}</p> : null}
        <button className="btn-primary mt-5 w-full" data-testid="save-list-confirm">Save to Grocery List</button>
      </form>
    </Sheet>
  );
}

/**
 * Put the meals chosen in "Help me plan my shopping" into the Meal Planner, on the days the person
 * picks. They show in the diary as planned and only count once confirmed eaten.
 */
function PlanMeals({ list }: { list: GroceryList }) {
  const nav = useNavigate();
  const add = useStore((s) => s.addEntry);
  const options = useMealOptions();
  const [open, setOpen] = useState(false);
  const today = todayKey();
  const start = list.from && list.from > today ? list.from : today;
  const end = list.to && list.to >= start ? list.to : addDays(start, 7);
  const days: string[] = [];
  for (let d = start; d <= end && days.length < 14; d = addDays(d, 1)) days.push(d);
  const slotFor = (name: string): Meal => { const t = mealTypeOf(name); return t === 'Breakfast' ? 'breakfast' : t === 'Snacks & street food' ? 'snack' : 'lunch'; };
  const [pick, setPick] = useState<Record<number, { meal: Meal; days: string[] }>>({});
  useEffect(() => { if (open) setPick(Object.fromEntries((list.meals ?? []).map((m, i) => [i, { meal: slotFor(m.name), days: [] }]))); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = Object.values(pick).reduce((a, p) => a + p.days.length, 0);
  const confirm = () => {
    (list.meals ?? []).forEach((m, i) => { for (const d of pick[i]?.days ?? []) add({ date: d, meal: pick[i].meal, food: m.food, grams: Math.round(m.servingGrams), planned: true }); });
    haptic([10, 30, 10]); setOpen(false);
    toast(`${total} meal${total === 1 ? '' : 's'} added to your planner`, { action: { label: 'View', run: () => nav('/coach?view=plan&sub=week') } });
  };
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-primary mt-3 w-full !h-11 text-[14px]" data-testid="list-plan-meals"><CalendarPlus size={16} /> Add these meals to my Meal Planner</button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Add to Meal Planner">
        <div className="px-5" data-testid="plan-meals">
          <p className="text-[14px] text-silver">Pick the days for each meal. One serving goes on each day you pick, as a planned meal: it shows in your diary and counts only when you confirm you ate it.</p>
          {(list.meals ?? []).map((m, i) => {
            const p = pick[i] ?? { meal: slotFor(m.name), days: [] };
            const toggle = (d: string) => setPick((x) => ({ ...x, [i]: { ...p, days: p.days.includes(d) ? p.days.filter((y) => y !== d) : [...p.days, d] } }));
            return (
              <section key={i} className="mt-4 rounded-2xl bg-raised p-3.5" data-testid="plan-meal">
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{m.name}</span><span className="block text-[12px] text-silver">{p.days.length} of {m.servings} serving{m.servings === 1 ? '' : 's'} planned</span></span>
                  <select value={p.meal} onChange={(e) => setPick((x) => ({ ...x, [i]: { ...p, meal: e.target.value as Meal } }))} className="field !h-9 !w-auto !py-0 text-[13px]" aria-label={`Meal for ${m.name}`}>
                    {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
                <div className="no-scrollbar mt-2.5 flex gap-1.5 overflow-x-auto">
                  {days.map((d) => (
                    <button key={d} onClick={() => toggle(d)} aria-pressed={p.days.includes(d)} className={cx('chip !h-12 shrink-0 flex-col !gap-0 !px-2.5 text-[12px]', p.days.includes(d) && 'chip-on')} data-testid={`plan-day-${i}-${d}`}>
                      <span className="font-semibold">{d === today ? 'Today' : formatDay(d, { weekday: 'short' })}</span><span className="opacity-80">{formatDay(d, { day: 'numeric', month: 'short' })}</span>
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
          <button disabled={!total} onClick={confirm} className="btn-primary mt-5 w-full" data-testid="plan-meals-confirm">{total ? `Plan ${total} meal${total === 1 ? '' : 's'}` : 'Pick days above'}</button>
        </div>
      </Sheet>
    </>
  );
}

/** One item: amount, where it came from (every meal that needs it), and its status. */
function ItemSheet({ list, id, ro, onClose, onPatch, onRemove }: { list: GroceryList; id: string | null; ro: boolean; onClose: () => void; onPatch: (id: string, p: Partial<GroceryItem>) => void; onRemove: (id: string) => void }) {
  const x = list.items.find((i) => i.id === id);
  return (
    <Sheet open={!!x} onClose={onClose} title={x?.name ?? ''}>
      {x && (
        <div className="px-5" data-testid="item-sheet">
          <div className="flex items-center justify-between rounded-2xl bg-raised px-4 py-3">
            <span className="text-[14px] text-silver">{x.aisle}</span>
            {ro ? <span className="num text-[15px] font-semibold">{fmtQty(x)}</span> : <QtyEdit item={x} onChange={(qty) => onPatch(x.id, { qty })} />}
          </div>
          <p className="mt-4 text-[14px] font-semibold">Where it’s from</p>
          <ul className="mt-1.5 space-y-1.5" data-testid="item-sources">{sourcesOf(x, list).map((s) => <li key={s} className="rounded-xl bg-raised px-3 py-2 text-[14px]">{s}</li>)}</ul>
          {!x.manual && x.from && x.from.length > 1 && <p className="mt-2 text-[12px] text-dim">Amounts for all {x.from.length} meals are added together.</p>}
          {!ro && (
            <div className="mt-4 grid grid-cols-3 gap-2 text-[13px]">
              <button onClick={() => onPatch(x.id, { bought: !x.bought })} className={cx('btn-ghost !h-11', x.bought && 'text-accent')}><Check size={15} /> {x.bought ? 'Bought' : 'Mark bought'}</button>
              <button onClick={() => onPatch(x.id, { atHome: !x.atHome })} className={cx('btn-ghost !h-11', x.atHome && 'text-accent')}><HomeIcon size={15} /> {x.atHome ? 'At home' : 'Have it'}</button>
              <button onClick={() => onRemove(x.id)} className="btn-ghost !h-11 text-warn"><Trash2 size={15} /> Remove</button>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
