import { typed } from '@/lib/typed';
import { PickProduct } from '@/components/grocery/PickProduct';
import { MealPrepSheet } from '@/components/MealPrep';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { EatLeftover } from '@/components/Leftovers';
import { useSoon } from '@/lib/leftovers';
import { BackButton } from '@/components/BackHeader';
import { goBack } from '@/lib/back';
import { BookOpen, MessageCircle, X, Download, LayoutList, Leaf, Apple, Archive, CalendarDays, CalendarPlus, Carrot, Check, ChevronDown, ChevronRight, Copy, CupSoda, Cookie, Drumstick, Eraser, Fish, Home as HomeIcon, Lightbulb, ListChecks, Milk, Minus, MoreHorizontal, Package, Pencil, Plus, RefreshCw, RotateCcw, Search, Share2, ShoppingBasket, SlidersHorizontal, Trash2, UtensilsCrossed, Wheat, type LucideIcon } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { splitName } from '@/lib/foods';
import { addDays, formatDay, todayKey, weekOf } from '@/lib/dates';
import { mealTypeOf } from '@/lib/recipeIndex';
import { useMealOptions } from '@/lib/meals';
import { AISLE_ORDER, type Aisle } from '@/lib/mealPlan';
import { BrowseSheet, SeasoningTips, useListEdits } from '@/components/grocery/Browse';
import { PERIOD_LABEL, SOURCE_LABEL, UNITS, groupedByMeal, workedOut, lineCost, applyDiff, applyPantry, pantryOrder, useByNote, planDiff, planKey, type PlanDiff, type PantryItem, copyList, everyday, fmtQty, grouped, listText, mergeItems, needsFromPlanned, newList, outstanding, periodRange, periodText, purchased, reuseList, sourcesOf, toBuy, type GroceryItem, type GroceryList, type GroceryUnit, type ListPeriod, REPEAT_LABEL, repeatAfter, type RepeatEvery } from '@/lib/grocery';
import { HelpPlan } from '@/components/grocery/HelpPlan';
import { AiList } from '@/components/grocery/AiList';
import { ManualAdd, UNIT_PICK } from '@/components/grocery/ManualAdd';
import { WeekPlanList, listNeeds, plannerList } from '@/components/grocery/WeekPlanList';
import { GroceryShell, outline } from '@/components/grocery/Shell';
import { Amount } from '@/components/grocery/Amount';
import { Packs } from '@/components/grocery/Packs';
import { costWith, estimate, useShopPrices } from '@/lib/shopPrices';
import type { ShopPrice } from '@/lib/priceTags';
import { PRICED_COUNTRIES, inCountry, money, moneySign, perText, pricesFor, type ShopCountry, CURRENCIES, inCurrency } from '@/lib/shopCountry';
import { Empty, Sheet, cx } from '@/components/ui';
import { haptic, toast } from '@/components/fx';
import type { CustomFood, Meal } from '@/lib/types';

const short = (d: string) => formatDay(d, { day: 'numeric', month: 'short' });
const dayOf = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const SHELF_ICON: Record<Aisle, LucideIcon> = {
  Fruits: Apple, Vegetables: Carrot, Meat: Drumstick, 'Fish and seafood': Fish, Dairy: Milk, Grains: Wheat, 'Herbs and spices': Leaf, Pantry: Package, Snacks: Cookie, Beverages: CupSoda, Other: ShoppingBasket,
};
const DEFAULT_NAME = 'My grocery list';
type Dates = { period?: ListPeriod; from?: string; to?: string };
/** Query string for a new list's name and dates, passed between the create screens. */
const draftQuery = (name: string, p: Dates) => ({ name: name.trim() || DEFAULT_NAME, ...(p.period && { period: p.period }), ...(p.from && { dfrom: p.from }), ...(p.to && { dto: p.to }) });

/**
 * Grocery: one set of saved lists, reached from Home, the + menu and the Week Plan. Lists are made
 * three ways (by hand, from the Week Plan, or with optional AI), kept until deleted, and shopped as
 * a checklist.
 */
export default function Grocery() {
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const lists = useStore((s) => s.groceryLists);
  const [pantryOpen, setPantryOpen] = useState(() => params.get('pantry') === '1');
  const openId = params.get('list');
  const open = lists.find((l) => l.id === openId);
  const draft = { name: params.get('name') ?? DEFAULT_NAME, period: (params.get('period') as ListPeriod) || undefined, from: params.get('dfrom') ?? undefined, to: params.get('dto') ?? undefined };

  // Older links from the Week Plan: open that week's list, or make one (with a review first).
  useEffect(() => {
    if (params.get('from') !== 'planner') return;
    const w = weekOf(params.get('week') ?? todayKey());
    const ex = useStore.getState().groceryLists.find((l) => l.source === 'planner' && l.from === w[0] && l.to === w[6] && l.status === 'active');
    setParams(ex ? { list: ex.id } : { plan: '1', week: w[0] }, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (params.get('help') === '1') return <HelpPlan onBack={() => goBack(nav, '/grocery')} onView={(id) => setParams({ list: id })} />;
  if (params.get('ai') === '1') {
    return <AiList list={open} draft={open ? undefined : draft}
      onSkip={() => setParams(open ? { list: open.id, add: '1' } : { add: '1', ...draftQuery(draft.name, draft) })} onDone={(id) => setParams({ list: id }, { replace: true })} />;
  }
  if (params.get('plan') === '1') {
    return <WeekPlanList draft={params.get('name') || draft.from ? draft : undefined} week={params.get('week') ?? undefined} onSaved={(id) => setParams({ list: id }, { replace: true })} onHelp={() => setParams({ help: '1' })} />;
  }
  if (params.get('add') === '1') {
    return <ManualAdd list={open} draft={open ? undefined : draft} onList={(id) => setParams({ add: '1', list: id }, { replace: true })} onView={(id) => setParams({ list: id })} />;
  }
  if (open) return <ListView key={open.id} list={open} onBack={() => setParams({})} pantryOpen={pantryOpen} setPantryOpen={setPantryOpen} />;
  if (params.get('new') === '1') return <CreateList />;
  return <GroceryHome lists={lists} onOpen={(id) => setParams({ list: id })}><PantrySheet open={pantryOpen} onClose={() => setPantryOpen(false)} /></GroceryHome>;
}

/** Grocery lists: create a new list, your saved lists (open, rename, copy, share, delete) and the current one. */
function GroceryHome({ lists, onOpen, children }: { lists: GroceryList[]; onOpen: (id: string) => void; children: ReactNode }) {
  const nav = useNavigate();
  const [older, setOlder] = useState(false);
  const [menu, setMenu] = useState<GroceryList | null>(null);
  const byNew = [...lists].sort((a, b) => b.updatedAt - a.updatedAt);
  const active = byNew.filter((l) => l.status === 'active');
  const done = byNew.filter((l) => l.status !== 'active');
  return (
    <GroceryShell title="Grocery" tab="lists" testId="grocery" right={lists.length > 0 && <button onClick={() => { haptic(); nav('/grocery?new=1'); }} className="btn-primary !h-11 !px-4 text-[15px]" data-testid="new-list"><Plus size={18} /> New list</button>}>
      {lists.length === 0 ? <Empty icon={<ListChecks size={24} />} title="No lists yet" action={<button onClick={() => { haptic(); nav('/grocery?new=1'); }} className="btn-primary !h-12" data-testid="new-list"><Plus size={18} /> New list</button>} /> : (
        <div className="space-y-2" data-testid="grocery-history">
          {active.map((l) => <ListRow key={l.id} l={l} onOpen={() => onOpen(l.id)} onMenu={() => setMenu(l)} />)}
          {active.length === 0 && <p className="px-1 text-[14px] text-silver">No lists in use right now.</p>}
        </div>
      )}
      {done.length > 0 && (
        <>
          <button onClick={() => setOlder((o) => !o)} aria-expanded={older} className="mt-5 flex w-full items-center gap-2 px-1 text-left text-[15px] font-semibold text-silver" data-testid="older-lists">
            <span className="flex-1">Completed and archived ({done.length})</span><ChevronDown size={18} className={cx('transition', older && 'rotate-180')} />
          </button>
          {older && <div className="mt-2 space-y-2">{done.map((l) => <ListRow key={l.id} l={l} onOpen={() => onOpen(l.id)} onMenu={() => setMenu(l)} />)}</div>}
        </>
      )}
      <ListMenu list={menu} onClose={() => setMenu(null)} />
      {children}
    </GroceryShell>
  );
}

function ListRow({ l, onOpen, onMenu }: { l: GroceryList; onOpen: () => void; onMenu: () => void }) {
  const when = periodText(l);
  return (
    <div className="card flex items-center" data-testid="grocery-row">
      <button onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3.5 py-3.5 pl-4 text-left" data-testid="grocery-row-open">
        <ListChecks size={24} className="shrink-0 text-accent" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[17px] font-bold">{l.name}</span>
          <span className="block text-[15px] text-silver" data-testid="grocery-row-count">{l.items.length} item{l.items.length === 1 ? '' : 's'} · {purchased(l)} purchased{l.status === 'completed' ? ' · Completed' : l.status === 'archived' ? ' · Archived' : ''}</span>
          {(when || l.repeat) && <span className="block truncate text-[13px] text-dim">{[when, l.repeat && `${REPEAT_LABEL[l.repeat.every]}, next ${short(l.repeat.next)}`].filter(Boolean).join(' · ')}</span>}
        </span>
      </button>
      <button onClick={onMenu} className="grid h-11 w-10 shrink-0 place-items-center text-dim" aria-label={`Options for ${l.name}`} data-testid="grocery-row-menu"><MoreHorizontal size={18} /></button>
      <button onClick={onOpen} className="grid h-11 w-10 shrink-0 place-items-center pr-2 text-silver" aria-label={`Open ${l.name}`}><ChevronRight size={20} /></button>
    </div>
  );
}

/** Rename, copy, share or delete a saved list without opening it. */
function ListMenu({ list, onClose }: { list: GroceryList | null; onClose: () => void }) {
  const save = useStore((s) => s.saveGroceryList);
  const remove = useStore((s) => s.removeGroceryList);
  const [name, setName] = useState('');
  const [sure, setSure] = useState(false);
  useEffect(() => { if (list) { setName(list.name); setSure(false); } }, [list]);
  if (!list) return null;
  const rename = () => { const n = name.trim(); if (n && n !== list.name) { save({ ...list, name: n }); toast('List renamed'); } };
  return (
    <Sheet open={!!list} onClose={() => { rename(); onClose(); }} title={list.name}>
      <div className="pb-2" data-testid="row-menu">
        <label className="block text-[14px] font-semibold text-silver">List name
          <span className="mt-1.5 flex gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="field !h-12 min-w-0 flex-1" data-testid="row-rename" />
            <button onClick={() => { rename(); onClose(); }} className="btn-primary !h-12 shrink-0 !px-5" data-testid="row-rename-save">Save</button>
          </span>
        </label>
        <div className="mt-3 -mx-2">
          <MenuItem icon={Copy} label="Duplicate list" testId="row-copy" onClick={() => { const c = copyList(list); save(c); onClose(); toast('Copy saved to your lists'); }} />
          <MenuItem icon={Share2} label="Share" onClick={() => { shareList(list); onClose(); }} />
          {sure
            ? <button onClick={() => { remove(list.id); onClose(); toast('List deleted'); }} className="btn-primary mt-1 w-full !bg-danger" data-testid="row-delete-confirm">Delete “{list.name}” for good</button>
            : <MenuItem icon={Trash2} label="Delete list" danger testId="row-delete" onClick={() => setSure(true)} />}
        </div>
      </div>
    </Sheet>
  );
}

/** The list as a plain text file, for printing or keeping. */
function saveListFile(list: GroceryList) {
  const url = URL.createObjectURL(new Blob(['\ufeff', listText(list)], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = `${list.name.replace(/[^\p{L}\d -]+/gu, '').trim() || 'Shopping list'}.txt`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  toast('Saved to your downloads');
}
async function shareList(list: GroceryList) {
  const text = listText(list);
  try { if (navigator.share) { await navigator.share({ title: list.name, text }); return; } } catch (e) { if ((e as Error).name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast('List copied: paste it anywhere'); } catch { toast('Couldn’t copy the list'); }
}

/** "Create a list": give it a name, then Generate from Week Plan, Create with AI (optional) or Start manually. */
function CreateList() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const save = useStore((s) => s.saveGroceryList);
  const startDay = params.get('start') && /^\d{4}-\d{2}-\d{2}$/.test(params.get('start')!) ? params.get('start')! : null;
  const [name, setName] = useState(DEFAULT_NAME);
  const [dates, setDates] = useState(!!startDay);
  const [p, setP] = useState<Dates>(() => (startDay ? { period: 'week', ...periodRange('week', startDay) } : {}));
  const q = () => new URLSearchParams(draftQuery(name, p)).toString();
  const manual = () => { const l = newList(name.trim() || DEFAULT_NAME, 'manual', [], p.period ? { ...p } : {}); save(l); haptic(); nav(`/grocery?add=1&list=${l.id}`, { replace: true }); };
  const Card = ({ icon: Icon, title, cta, onClick, testId, main }: { icon: LucideIcon; title: string; cta: string; onClick: () => void; testId: string; main?: boolean }) => (
    <section className="mt-3 rounded-3xl border-2 border-line p-5">
      <p className="flex items-center gap-3 text-[22px] font-bold leading-tight"><Icon size={24} className={main ? 'text-accent' : ''} />{title}</p>
      <button onClick={() => { haptic(); onClick(); }} className={cx('mt-4 w-full', main ? 'btn-primary' : outline)} data-testid={testId}>{cta}</button>
    </section>
  );
  return (
    <GroceryShell title="Create a list" tab="new" testId="create-list">
      <label className="block text-[17px] font-semibold text-silver" htmlFor="new-name">Give your list a name</label>
      <input id="new-name" value={name} onChange={(e) => setName(e.target.value)} onFocus={(e) => name === DEFAULT_NAME && e.target.select()} maxLength={60} className="field mt-2" data-testid="new-list-name" />
      {dates ? (
        <div className="mt-3" data-testid="new-dates">
          <p className="mb-2 text-[14px] font-semibold text-silver">How long is it for? <span className="font-normal text-dim">(optional)</span></p>
          <PeriodPicker value={p} onChange={setP} optional />
        </div>
      ) : <button onClick={() => setDates(true)} className="mt-2 px-1 text-[14px] font-semibold text-accent" data-testid="new-add-dates"><CalendarDays size={15} className="mr-1.5 inline align-[-2px]" />Daily, weekly or monthly? Add dates (optional)</button>}

      <Card icon={CalendarDays} title="Generate from Week Plan" cta="Choose a Week Plan" onClick={() => nav(`/grocery?plan=1&${q()}`)} testId="create-from-plan" />
      <Card icon={Lightbulb} title="Create with AI (optional)" cta="Personalise with AI" onClick={() => nav(`/grocery?ai=1&${q()}`)} testId="create-ai" main />
      <Card icon={Pencil} title="Start manually" cta="Add items myself" onClick={manual} testId="create-manual" />
    </GroceryShell>
  );
}

/** One list as a shopping checklist: tick what you buy, change anything, add more. */
function ListView({ list, onBack, pantryOpen, setPantryOpen }: { list: GroceryList; onBack: () => void; pantryOpen: boolean; setPantryOpen: (v: boolean) => void }) {
  const nav = useNavigate();
  const save = useStore((s) => s.saveGroceryList);
  const remove = useStore((s) => s.removeGroceryList);
  const [filter, setFilter] = useState<'all' | 'needed' | 'bought'>('all');
  const [browsing, setBrowsing] = useState(false);
  const edits = useListEdits(list);
  const [q, setQ] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [dates, setDates] = useState(false);
  const [repeating, setRepeating] = useState(false);
  const [closed, setClosed] = useState<string[]>([]);
  const [by, setBy] = useState<'section' | 'meal' | 'az'>('section');
  const country = inCurrency(pricesFor(useStore((s) => s.settings.shopCountry), useStore((s) => s.profile?.country)), useStore((s) => s.settings.currency));
  const priceOk = !!useStore((s) => s.settings.priceNoteAt);
  // Shop prices are estimates: they show once the person has confirmed they understand that.
  const found = useShopPrices(list.items, country);
  const shop = useMemo(() => (priceOk ? found : new Map<string, ShopPrice>()), [priceOk, found]);
  const cost = country ? costWith(list.items, country.cur, shop) : null;
  const [name, setName] = useState(list.name);
  const [detail, setDetail] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const entries = useStore((s) => s.entries);
  const pantry = useStore((s) => s.pantry);
  const staples = useStore((s) => s.settings.groceryStaples);
  useEffect(() => setName(list.name), [list.name]);
  // A Week Plan list: what changed in the plan since, offered for review (never applied silently).
  const diff = useMemo(() => (list.source === 'planner' && list.status === 'active' && list.from ? planDiff(list.items, listNeeds(list), planKey(list.opts)) : null), [list, entries, pantry, staples]); // eslint-disable-line react-hooks/exhaustive-deps
  // Every saved list can be changed: completed and archived ones too.
  const set = (items: GroceryItem[]) => save({ ...list, items });
  const patch = (id: string, p: Partial<GroceryItem>) => {
    const x = list.items.find((y) => y.id === id);
    if (!x) return;
    // A name or amount you change stays as you set it when the list updates from the Week Plan.
    const changes = p.qty !== undefined || p.unit !== undefined || (p.name !== undefined && p.name !== x.name);
    const renamed = p.name !== undefined && p.name !== x.name && !x.manual && list.source === 'planner';
    save({ ...list, items: list.items.map((y) => (y.id === id ? { ...y, ...p, ...(changes && !y.manual && { edited: true }) } : y)), ...(renamed && { skip: [...new Set([...(list.skip ?? []), planKey(list.opts)(x)])] }) });
  };
  const shown = list.items.filter((x) => (filter === 'needed' ? !x.bought && !x.atHome : filter === 'bought' ? x.bought : true) && (!q.trim() || x.name.toLowerCase().includes(q.trim().toLowerCase())));
  const groups: { key: string; icon: LucideIcon; items: GroceryItem[] }[] = by === 'section' ? grouped(shown).map((g) => ({ key: g.aisle, icon: SHELF_ICON[g.aisle], items: g.items }))
    : by === 'meal' ? groupedByMeal(shown).map((g) => ({ key: g.title, icon: UtensilsCrossed, items: g.items }))
      : shown.length ? [{ key: 'All items, A to Z', icon: ListChecks, items: [...shown].sort((a, b) => a.name.localeCompare(b.name)) }] : [];
  const left = outstanding(list), got = purchased(list), n = list.items.length;
  const thisWeek = weekOf(todayKey())[0], nextWeek = addDays(thisWeek, 7);
  const tab = list.source !== 'planner' ? null : list.from === thisWeek && list.to === addDays(thisWeek, 6) ? 'this' : list.from === nextWeek && list.to === addDays(nextWeek, 6) ? 'next' : 'custom';
  const addMore = () => nav(`/grocery?list=${list.id}&add=1`);
  const complete = () => {
    save({ ...list, status: 'completed', completedAt: Date.now() }); haptic([10, 30, 10]);
    const bought = list.items.filter((x) => x.bought);
    toast('List completed. It stays in your saved lists', bought.length ? { action: { label: 'Add to pantry', run: () => { const st = useStore.getState(); const have = new Set(st.pantry.map((p) => p.name.toLowerCase())); st.setPantry([...st.pantry, ...bought.filter((b) => !have.has(b.name.toLowerCase())).map((b) => ({ id: crypto.randomUUID(), name: b.name, updatedAt: Date.now() }))]); toast('Added to your pantry'); } }, ms: 6000 } : {});
  };
  // "From Week Plan": what the planned meals in this list's dates need, merged in (nothing removed, ticks kept).
  const fromPlan = () => {
    if (list.source === 'planner' && list.from) { if (diff?.count) setReviewing(true); else toast('Already up to date with your Week Plan'); return; }
    const st = useStore.getState();
    const from = list.from ?? todayKey(), to = list.to ?? addDays(from, 6);
    const needs = needsFromPlanned(st.entries.filter((e) => e.date >= from && e.date <= to), st.customFoods, list.people);
    if (!needs.length) { toast(`No planned meals ${short(from)} – ${short(to)} yet`, { action: { label: 'Plan meals', run: () => nav('/coach?view=plan&sub=week') } }); return; }
    set(applyPantry(mergeItems(list.items, needs), st.pantry)); haptic(); toast(`Added ingredients for planned meals, ${short(from)} – ${short(to)}`);
  };
  const clearAll = () => { const before = list.items; set([]); setClearing(false); toast('List cleared', { action: { label: 'Undo', run: () => save({ ...useStore.getState().groceryLists.find((x) => x.id === list.id)!, items: before }) } }); };
  const goWeek = (from: string, to?: string) => { const l = plannerList(from, to); nav(`/grocery?list=${l.id}`, { replace: true }); };

  return (
    <div className="mx-auto max-w-lg animate-fade-up px-5 pb-32" data-testid="grocery-list">
      <header className="pt-safe flex items-start gap-3 pb-3">
        <BackButton onClick={onBack} label="All lists" testId="list-back" />
        <div className="min-w-0 flex-1">
          {renaming ? (
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); save({ ...list, name: name.trim() || list.name }); setRenaming(false); }}>
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="field !h-11 min-w-0 flex-1" aria-label="List name" data-testid="rename-input" />
              <button className="btn-primary !h-11 !px-4">Save</button>
            </form>
          ) : <button onClick={() => setRenaming(true)} className="flex max-w-full items-center gap-2 text-left" aria-label="Rename list" data-testid="list-title"><h1 className="truncate text-[22px] font-extrabold leading-tight tracking-tight">{list.name}</h1><Pencil size={14} className="shrink-0 text-dim" /></button>}
          <button onClick={() => setDates(true)} className="block max-w-full truncate text-left text-[13px] text-silver" data-testid="list-source">{SOURCE_LABEL[list.source]}{periodText(list) ? ` · ${periodText(list)}` : ' · Add dates'}</button>
        </div>
        <button onClick={() => shareList(list)} className="chip !h-10 shrink-0" aria-label="Share list"><Share2 size={15} /> Share</button>
        <button onClick={() => setMenu(true)} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface" aria-label="List options" data-testid="list-menu"><MoreHorizontal size={18} /></button>
      </header>

      {tab && list.status === 'active' && (
        <div className="mb-3 grid grid-cols-3 gap-1 rounded-full bg-surface p-1" style={{ boxShadow: 'var(--shadow)' }} data-testid="week-tabs">
          {([['this', 'This week'], ['next', 'Next week'], ['custom', 'Custom']] as const).map(([k, label]) => (
            <button key={k} onClick={() => (k === 'this' ? goWeek(thisWeek) : k === 'next' ? goWeek(nextWeek) : setDates(true))} aria-pressed={tab === k} className={cx('h-9 rounded-full text-[14px] font-semibold', tab === k ? 'bg-primary text-on-primary' : 'text-silver')} data-testid={`week-${k}`}>{label}</button>
          ))}
        </div>
      )}

      {list.status !== 'active' && (
        <div className="mb-3 flex items-center gap-2 rounded-2xl bg-raised px-4 py-3" data-testid="list-status">
          <p className="min-w-0 flex-1 text-[13px] text-silver">{list.status === 'completed' ? `Completed${list.completedAt ? ` on ${short(dayOf(list.completedAt))}` : ''}` : 'Archived'}. You can still change it.</p>
          <button onClick={() => { save({ ...list, status: 'active' }); toast('List reopened'); }} className="chip !h-9 shrink-0 text-[13px]" data-testid="list-reopen"><RotateCcw size={14} /> Reopen</button>
          <button onClick={() => { const c = reuseList(list); save(c); haptic(); toast('Fresh copy ready to shop'); nav(`/grocery?list=${c.id}`, { replace: true }); }} className="chip !h-9 shrink-0 text-[13px]" data-testid="list-reuse"><RefreshCw size={14} /> Shop again</button>
        </div>
      )}

      {!!diff?.count && (
        <button onClick={() => setReviewing(true)} className="mb-3 flex w-full items-center gap-3 rounded-2xl bg-accent/12 px-4 py-3 text-left" data-testid="plan-diff-banner">
          <CalendarDays size={20} className="shrink-0 text-accent" />
          <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">Your Week Plan changed</span><span className="block text-[13px] text-silver">{[diff.added.length && `${diff.added.length} new`, diff.changed.length && `${diff.changed.length} amount${diff.changed.length === 1 ? '' : 's'} changed`, diff.removed.length && `${diff.removed.length} no longer needed`].filter(Boolean).join(' · ')}</span></span>
          <span className="shrink-0 text-[14px] font-bold text-accent">Review</span>
        </button>
      )}

      <section className="card flex items-center gap-3 p-4" data-testid="list-progress">
        <div className="min-w-0 flex-1">
          <p className="text-[17px] font-bold">{list.period ? `${PERIOD_LABEL[list.period]} shop` : 'Shopping'}</p>
          <p className="text-[13px] text-silver" data-testid="list-progress-text">{got} of {n} item{n === 1 ? '' : 's'} purchased</p>
          <span className="mt-2 block h-2 overflow-hidden rounded-full bg-raised"><span className="block h-full rounded-full bg-accent transition-all" style={{ width: `${n ? (got / n) * 100 : 0}%` }} data-testid="list-progress-bar" /></span>
        </div>
        <div className="border-l border-line pl-3 text-[13px]"><p className="font-semibold">{left} needed</p><p className="text-silver">{got} purchased</p></div>
        {list.status === 'active' && <button onClick={complete} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 border-line" aria-label="Complete list" data-testid="grocery-complete"><Check size={18} /></button>}
      </section>

      {!!cost && cost.mine + cost.shop > 0 && (
        <div className="card mt-3 flex items-baseline justify-between gap-3 px-4 py-3" data-testid="list-cost">
          <span className="min-w-0"><span className="block text-[15px] font-semibold">Estimated total</span><span className="block text-[13px] text-silver">{[cost.mine && `${cost.mine} price${cost.mine === 1 ? '' : 's'} you added`, cost.shop && `${cost.shop} average shop price${cost.shop === 1 ? '' : 's'}`, cost.of > cost.mine + cost.shop && `${cost.of - cost.mine - cost.shop} without a price`].filter(Boolean).join(' · ')}</span>{cost.shop > 0 && <span className="mt-1 block text-[13px] text-silver" data-testid="price-estimate-note"><b>Prices are estimates</b>, from averages in {inCountry(country!)}. Your shop may charge more or less. Tap a food to see where its price comes from.</span>}</span>
          <b className="num shrink-0 text-[17px]">{cost.shop ? '≈ ' : ''}{money(cost.total, country!.cur)}</b>
        </div>
      )}
      {country && !priceOk && found.size > 0 && <PriceNotice country={country} />}
      {n > 0 && left === 0 && list.status === 'active' && (
        <div className="mt-3 flex items-center gap-3 rounded-2xl bg-accent/12 px-4 py-3" data-testid="all-bought">
          <Check size={20} className="shrink-0 text-accent" /><p className="min-w-0 flex-1 text-[15px] font-semibold">You’ve got everything on this list.</p>
          <button onClick={complete} className="btn-primary !h-10 shrink-0 !px-4 text-[14px]">Finish list</button>
        </div>
      )}

      <div className="mt-3 grid grid-cols-4 gap-2" data-testid="list-actions">
        <Tile icon={CalendarDays} label={list.source === 'planner' ? 'Update from Week Plan' : 'From Week Plan'} onClick={fromPlan} testId="list-from-plan" />
        <Tile icon={Package} label="My pantry" onClick={() => setPantryOpen(true)} testId="list-pantry" />
        <Tile icon={SlidersHorizontal} label={editing ? 'Done editing' : 'Edit quantities'} on={editing} onClick={() => setEditing((e) => !e)} testId="list-edit" />
        <Tile icon={Eraser} label="Clear list" onClick={() => n && setClearing(true)} testId="list-clear" />
      </div>

      <div className="mt-3 flex gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-full bg-surface px-4" style={{ boxShadow: 'var(--shadow)' }}><Search size={16} className="text-dim" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find an item…" className="h-11 min-w-0 flex-1 bg-transparent text-[15px] outline-none" /></label>
        <button onClick={addMore} className="btn-primary !h-11 shrink-0 !px-4 text-[14px]" data-testid="grocery-add"><Plus size={17} /> Add item</button>
      </div>

      <button onClick={() => setBrowsing(true)} className="mt-1 flex min-h-11 items-center gap-1.5 text-[14px] font-semibold text-accent" data-testid="list-browse"><LayoutList size={16} /> Browse ingredients and seasonings</button>
      <BrowseSheet open={browsing} onClose={() => setBrowsing(false)} names={list.items.map((x) => x.name)} onAdd={edits.add} onRemove={edits.remove} />
      <SeasoningTips list={list} />

      {n > 1 && (
        <label className="mt-2 flex items-center justify-end gap-1 text-[14px] text-silver">Show by
          <select value={by} onChange={(e) => { setBy(e.target.value as typeof by); setClosed([]); }} className="h-11 bg-transparent font-semibold text-ink outline-none" data-testid="list-by"><option value="section">store section</option><option value="meal">meal</option><option value="az">name, A to Z</option></select>
        </label>
      )}

      {shown.length === 0 ? (
        <div className="card mt-3 p-4 text-[14px] text-silver">
          {n ? (filter === 'needed' ? 'Nothing left to buy.' : 'Nothing here.') : 'No items yet. Add them yourself, bring in your Week Plan, or ask AI for suggestions (optional).'}
          {!n && <button onClick={() => nav(`/grocery?list=${list.id}&ai=1`)} className="btn-ghost mt-3 w-full !h-11 text-[14px]" data-testid="list-ai-empty"><Lightbulb size={16} /> Suggest items with AI (optional)</button>}
        </div>
      ) : groups.map((g) => {
        const Icon = g.icon;
        const isClosed = closed.includes(g.key);
        const sum = country ? costWith(g.items, country.cur, shop) : null;
        return (
          <section key={g.key} className="card mt-3 px-3" data-testid="grocery-shelf">
            <button onClick={() => setClosed((c) => (isClosed ? c.filter((x) => x !== g.key) : [...c, g.key]))} aria-expanded={!isClosed} className="flex min-h-12 w-full items-center gap-2.5 py-3 text-left">
              <Icon size={18} className="shrink-0 text-accent" /><span className="min-w-0 flex-1 text-[15px] font-bold" data-testid="grocery-shelf-name">{g.key} ({g.items.length})</span>
              <span className="num shrink-0 text-[13px] text-silver">{sum?.total ? `${sum.shop ? '≈ ' : ''}${money(sum.total, country!.cur)} · ` : ''}{g.items.filter((x) => x.bought || x.atHome).length} done</span>
              <ChevronDown size={18} className={cx('shrink-0 text-dim transition', !isClosed && 'rotate-180')} />
            </button>
            {!isClosed && (
              <ul className="divide-y divide-line border-t border-line">
                {g.items.map((x) => {
                  const ev = everyday(x);
                  const own = country ? lineCost(x, country.cur) : null, sp = shop.get(x.id);
                  const c = own ?? (sp && sp.cur === country?.cur ? estimate(x, sp) : null);
                  return (
                    <li key={x.id} className="flex items-center gap-1 py-1" data-testid="grocery-item">
                      <button onClick={() => { haptic(); patch(x.id, { bought: !x.bought }); }} role="checkbox" aria-checked={!!x.bought} aria-label={`Bought ${x.name}`} className="-ml-2 grid h-11 w-11 shrink-0 place-items-center" data-testid="grocery-tick"><span className={cx('grid h-7 w-7 place-items-center rounded-md border-2', x.bought ? 'border-accent bg-primary text-on-primary' : 'border-line')}>{x.bought && <Check size={15} strokeWidth={3} />}</span></button>
                      <button onClick={() => setDetail(x.id)} className="min-h-11 min-w-0 flex-1 py-1 text-left" aria-label={`${x.name}: change or see details`} data-testid="grocery-item-open">
                        <span className={cx('block text-[15px] font-semibold leading-snug', (x.bought || x.atHome) && 'text-silver line-through')}>{x.name}{x.brand && <span className="font-normal text-silver"> · {x.brand}</span>}</span>
                        <span className="line-clamp-2 block text-[13px] text-silver" data-testid="grocery-item-for">{x.from?.length ? `Used for: ${x.from.join(', ')}` : sourcesOf(x, list)[0]}</span>
                      </button>
                      {editing ? <QtyEdit item={x} onChange={(qty) => patch(x.id, { qty })} />
                        : x.atHome ? <span className="shrink-0 rounded-full bg-accent/15 px-2.5 py-1 text-[13px] font-semibold text-accent" data-testid="in-pantry">Have it ✓</span>
                          : <span className="num shrink-0 pl-2 text-right text-[14px]" data-testid="grocery-qty"><span className="block font-semibold">{ev ? ev.replace(/^about /, '') : fmtQty({ qty: toBuy(x), unit: x.unit })}{x.unit === 'pcs' && x.qty > 0 && !ev ? ` ${x.qty === 1 ? 'item' : 'items'}` : ''}</span><span className="block text-[13px] text-silver">{[x.pantryQty ? `have ${fmtQty({ qty: x.pantryQty, unit: x.unit })}` : ev ? fmtQty({ qty: toBuy(x), unit: x.unit }) : '', c != null && `${own == null ? '≈ ' : ''}${money(c, country!.cur)}`].filter(Boolean).join(' · ')}</span></span>}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}

      <PlanFromList list={list} />

      <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-lg px-5 pb-[calc(env(safe-area-inset-bottom)+14px)] pt-3" style={{ background: 'linear-gradient(to top, rgb(var(--bg)) 70%, transparent)' }}>
        <div className="grid grid-cols-3 gap-1 rounded-full bg-surface p-1" style={{ boxShadow: 'var(--shadow)' }} data-testid="list-filter">
          {([['all', `All items (${n})`], ['needed', `Needed (${left})`], ['bought', `Purchased (${got})`]] as const).map(([k, label]) => <button key={k} onClick={() => setFilter(k)} aria-pressed={filter === k} className={cx('h-10 rounded-full text-[13px] font-semibold', filter === k ? 'bg-primary text-on-primary' : 'text-silver')} data-testid={`filter-${k}`}>{label}</button>)}
        </div>
      </div>

      <RepeatListSheet open={repeating} list={list} onClose={() => setRepeating(false)} onSave={(repeat) => { save({ ...list, repeat }); setRepeating(false); toast(repeat ? `A fresh list comes on ${short(repeat.next)}` : 'It won’t repeat any more'); }} />
      <Sheet open={menu} onClose={() => setMenu(false)} title={list.name}>
        <div className="pb-2" data-testid="list-menu-sheet">
          <MenuItem icon={Pencil} label="Rename" onClick={() => { setMenu(false); setRenaming(true); }} />
          <MenuItem icon={Plus} label="Add items" onClick={() => { setMenu(false); addMore(); }} />
          <MenuItem icon={CalendarDays} label="Change dates (daily, weekly, monthly…)" onClick={() => { setMenu(false); setDates(true); }} />
          {list.source !== 'planner' && <MenuItem icon={RefreshCw} label={list.repeat ? `${REPEAT_LABEL[list.repeat.every]}: change or stop` : 'Repeat this list'} testId="menu-repeat" onClick={() => { setMenu(false); setRepeating(true); }} />}
          <MenuItem icon={Lightbulb} label="Organise with AI (optional)" onClick={() => { setMenu(false); nav(`/grocery?list=${list.id}&ai=1`); }} testId="menu-ai" />
          <MenuItem icon={Copy} label="Duplicate list" testId="menu-copy" onClick={() => { const c = copyList(list); save(c); setMenu(false); toast('Copy saved', { action: { label: 'Open', run: () => nav(`/grocery?list=${c.id}`) } }); }} />
          <MenuItem icon={Share2} label="Share" onClick={() => { setMenu(false); shareList(list); }} />
          <MenuItem icon={Download} label="Save as a file" testId="menu-file" onClick={() => { setMenu(false); saveListFile(list); }} />
          {list.status === 'active' ? <MenuItem icon={Check} label="Mark as completed" onClick={() => { setMenu(false); complete(); }} /> : <MenuItem icon={RotateCcw} label="Reopen" onClick={() => { save({ ...list, status: 'active' }); setMenu(false); }} />}
          {list.status !== 'archived' && <MenuItem icon={Archive} label="Archive" onClick={() => { save({ ...list, status: 'archived' }); setMenu(false); toast('Archived. Find it under Your saved lists'); onBack(); }} />}
          <MenuItem icon={Trash2} label="Delete list" danger testId="menu-delete" onClick={() => { setMenu(false); setDeleting(true); }} />
        </div>
      </Sheet>
      <Sheet open={deleting} onClose={() => setDeleting(false)} title="Delete this list?">
        <div className="">
          <p className="text-[14px] text-silver">“{list.name}” and its {n} item{n === 1 ? '' : 's'} are deleted. This can’t be undone.</p>
          <button onClick={() => { remove(list.id); setDeleting(false); toast('List deleted'); onBack(); }} className="btn-primary mt-4 w-full !bg-danger" data-testid="delete-confirm">Delete list</button>
        </div>
      </Sheet>
      <Sheet open={clearing} onClose={() => setClearing(false)} title="Clear this list?">
        <div className="">
          <p className="text-[14px] text-silver">All {n} items are removed from “{list.name}”. You can undo straight after.</p>
          <button onClick={clearAll} className="btn-primary mt-4 w-full !bg-danger" data-testid="clear-confirm">Clear list</button>
        </div>
      </Sheet>
      <DatesSheet open={dates} list={list} onClose={() => setDates(false)} onSave={(v) => {
        setDates(false);
        // A Week Plan list follows its dates: what the new dates need is offered for review on the list.
        save({ ...list, period: v.period, from: v.from, to: v.to });
        toast(v.from ? `Dates set: ${periodText(v)}` : 'Dates removed');
      }} />
      <ItemSheet list={list} shop={shop} id={detail} onClose={() => setDetail(null)} onPatch={patch} onRemove={(id) => { const before = list.items; set(list.items.filter((y) => y.id !== id)); setDetail(null); toast('Item removed', { action: { label: 'Undo', run: () => save({ ...useStore.getState().groceryLists.find((x) => x.id === list.id)!, items: before }) } }); }} />
      <PantrySheet open={pantryOpen} onClose={() => { setPantryOpen(false); set(applyPantry(list.items, useStore.getState().pantry)); }} />
      {diff && <PlanDiffSheet open={reviewing} list={list} diff={diff} onClose={() => setReviewing(false)} />}
    </div>
  );
}

/** "Your Week Plan changed": new ingredients, changed amounts and ones no longer needed, each to accept or not. */
function PlanDiffSheet({ open, list, diff, onClose }: { open: boolean; list: GroceryList; diff: PlanDiff; onClose: () => void }) {
  const save = useStore((s) => s.saveGroceryList);
  const [off, setOff] = useState<Set<string>>(new Set());
  useEffect(() => { if (open) setOff(new Set()); }, [open]);
  const flip = (id: string) => setOff((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const row = (id: string, name: string, detail: string, testId: string) => (
    <li key={id}>
      <button onClick={() => flip(id)} role="checkbox" aria-checked={!off.has(id)} className="flex w-full items-center gap-3 py-2.5 text-left" data-testid={testId}>
        <span className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-md border-2', !off.has(id) ? 'border-accent bg-primary text-on-primary' : 'border-line')}>{!off.has(id) && <Check size={14} strokeWidth={3} />}</span>
        <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{name}</span><span className="block truncate text-[13px] text-silver">{detail}</span></span>
      </button>
    </li>
  );
  const amt = (q: number, u: GroceryItem['unit']) => fmtQty({ qty: q, unit: u }) || 'no amount';
  const n = diff.count - off.size;
  return (
    <Sheet open={open} onClose={onClose} title="Your Week Plan changed">
      <div className="" data-testid="plan-diff">
        <p className="text-[14px] text-silver">Choose which changes to make. Items you added yourself, amounts you changed and anything already purchased stay as they are.</p>
        {diff.added.length > 0 && <><p className="mt-4 text-[14px] font-bold">New ingredients ({diff.added.length})</p><ul className="divide-y divide-line">{diff.added.map((x) => row(x.id, x.name, `${amt(x.qty, x.unit)}${x.from?.[0] ? ` · ${x.from[0]}` : ''}`, 'diff-added'))}</ul></>}
        {diff.changed.length > 0 && <><p className="mt-4 text-[14px] font-bold">Amounts changed ({diff.changed.length})</p><ul className="divide-y divide-line">{diff.changed.map((c) => row(c.item.id, c.item.name, `${amt(c.item.qty, c.item.unit)} → ${amt(c.qty, c.item.unit)}${c.item.bought ? ' · purchased stays ticked' : ''}`, 'diff-changed'))}</ul></>}
        {diff.removed.length > 0 && <><p className="mt-4 text-[14px] font-bold">No longer needed ({diff.removed.length})</p><ul className="divide-y divide-line">{diff.removed.map((x) => row(x.id, x.name, `${amt(x.qty, x.unit)} · remove from the list`, 'diff-removed'))}</ul></>}
        <button disabled={!n} onClick={() => { save(applyDiff(list, diff, off, planKey(list.opts))); haptic([10, 30, 10]); toast(`List updated: ${n} change${n === 1 ? '' : 's'}`); onClose(); }} className="btn-primary mt-5 w-full" data-testid="diff-apply">{n ? `Update list (${n} change${n === 1 ? '' : 's'})` : 'Nothing chosen'}</button>
        <button onClick={onClose} className="mt-2 w-full py-2 text-center text-[14px] font-semibold text-silver">Not now</button>
      </div>
    </Sheet>
  );
}

/** Daily, weekly, monthly or your own dates; with the start date. */
function PeriodPicker({ value, onChange, optional }: { value: { period?: ListPeriod; from?: string; to?: string }; onChange: (v: { period?: ListPeriod; from?: string; to?: string }) => void; optional?: boolean }) {
  const start = value.from ?? todayKey();
  const pick = (period: ListPeriod | undefined, from = start, to = value.to) => onChange(period ? { period, ...periodRange(period, from, to) } : {});
  return (
    <div data-testid="period-picker">
      <div className="grid grid-cols-4 gap-1 rounded-full bg-surface p-1" style={{ boxShadow: 'var(--shadow)' }}>
        {(['day', 'week', 'month', 'custom'] as const).map((p) => <button key={p} type="button" onClick={() => pick(value.period === p && optional ? undefined : p, start, p === 'custom' ? value.to ?? addDays(start, 2) : undefined)} aria-pressed={value.period === p} className={cx('h-9 rounded-full text-[13px] font-semibold', value.period === p ? 'bg-primary text-on-primary' : 'text-silver')} data-testid={`period-${p}`}>{p === 'custom' ? 'Custom' : PERIOD_LABEL[p]}</button>)}
      </div>
      {value.period && (
        <div className="mt-2.5 flex items-center gap-2">
          <label className="min-w-0 flex-1 text-[13px] text-silver">{value.period === 'custom' ? 'From' : 'Starting'}<input type="date" value={start} onChange={(e) => e.target.value && pick(value.period, e.target.value, value.to && value.to >= e.target.value ? value.to : e.target.value)} className="field mt-1 !h-10 text-[14px]" aria-label="Start date" /></label>
          {value.period === 'custom' && <label className="min-w-0 flex-1 text-[13px] text-silver">To<input type="date" value={value.to ?? start} min={start} onChange={(e) => e.target.value && pick('custom', start, e.target.value)} className="field mt-1 !h-10 text-[14px]" aria-label="End date" /></label>}
        </div>
      )}
      {value.period && value.from && value.to && <p className="mt-2 text-[13px] text-silver" data-testid="period-text">{periodText(value)}</p>}
    </div>
  );
}

function Tile({ icon: Icon, label, onClick, on, testId }: { icon: LucideIcon; label: string; onClick: () => void; on?: boolean; testId: string }) {
  return <button onClick={() => { haptic(); onClick(); }} className={cx('card flex flex-col items-center gap-1.5 px-1 py-3 text-center text-[13px] font-semibold leading-tight', on && 'ring-2 ring-accent')} data-testid={testId}><Icon size={19} className="text-accent" />{label}</button>;
}
function MenuItem({ icon: Icon, label, onClick, danger, testId }: { icon: LucideIcon; label: string; onClick: () => void; danger?: boolean; testId?: string }) {
  return <button onClick={onClick} className={cx('flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left text-[15px] font-semibold active:bg-raised', danger && 'text-danger')} data-testid={testId}><Icon size={18} />{label}</button>;
}

/** A list that comes back by itself, unticked, every week, two weeks or month. */
function RepeatListSheet({ open, list, onClose, onSave }: { open: boolean; list: GroceryList; onClose: () => void; onSave: (r: GroceryList['repeat']) => void }) {
  const today = todayKey(), first = (e: RepeatEvery) => repeatAfter({ every: e, next: today });
  const [every, setEvery] = useState<RepeatEvery>('week'), [next, setNext] = useState(today);
  useEffect(() => { if (open) { const e = list.repeat?.every ?? (list.period === 'month' ? 'month' : 'week'); setEvery(e); setNext(list.repeat?.next ?? first(e)); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Sheet open={open} onClose={onClose} title="Repeat this list">
      <div data-testid="repeat-sheet">
        <p className="text-[14px] text-silver">You get a fresh copy with the same items, nothing ticked.</p>
        <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="How often">
          {(Object.keys(REPEAT_LABEL) as RepeatEvery[]).map((e) => <button key={e} role="radio" aria-checked={every === e} onClick={() => { haptic(); setEvery(e); setNext(first(e)); }} className={cx('chip', every === e && 'chip-on')} data-testid={`repeat-${e}`}>{REPEAT_LABEL[e]}</button>)}
        </div>
        <label className="mt-4 block text-[14px] font-semibold text-silver">Next list on
          <input type="date" value={next} min={addDays(today, 1)} onChange={(e) => e.target.value && setNext(e.target.value)} className="field mt-1 !h-12" data-testid="repeat-next" />
        </label>
        <button disabled={next <= today} onClick={() => onSave({ every, next, ...(every === 'month' && { dom: Number(next.slice(8)) }) })} className="btn-primary mt-5 w-full" data-testid="repeat-save">Repeat it</button>
        {list.repeat && <button onClick={() => onSave(undefined)} className="mt-2 w-full py-2 text-center text-[14px] font-semibold text-danger" data-testid="repeat-stop">Stop repeating</button>}
      </div>
    </Sheet>
  );
}

/** Change how long a list is for (or remove its dates). */
function DatesSheet({ open, list, onClose, onSave }: { open: boolean; list: GroceryList; onClose: () => void; onSave: (v: { period?: ListPeriod; from?: string; to?: string }) => void }) {
  const [v, setV] = useState<{ period?: ListPeriod; from?: string; to?: string }>({});
  useEffect(() => { if (open) setV(list.from ? { period: list.period ?? 'custom', from: list.from, to: list.to } : { period: 'week', ...periodRange('week', todayKey()) }); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Sheet open={open} onClose={onClose} title="List dates">
      <div className="" data-testid="dates-sheet">
        <PeriodPicker value={v} onChange={setV} optional={list.source !== 'planner'} />
        <button onClick={() => onSave(v)} className="btn-primary mt-4 w-full" data-testid="dates-save">Save dates</button>
      </div>
    </Sheet>
  );
}

/**
 * After shopping: put the meals this list was made for into the Week Plan. They show in the
 * diary as planned and count only once confirmed eaten.
 */
function PlanFromList({ list }: { list: GroceryList }) {
  const nav = useNavigate();
  const custom = useStore((s) => s.customFoods);
  const [prep, setPrep] = useState<CustomFood | null>(null);
  if (list.source === 'planner') return <button onClick={() => nav('/coach?view=plan&sub=week')} className="btn-ghost mt-3 w-full !h-11 text-[14px]" data-testid="grocery-to-plan"><CalendarPlus size={16} /> See these meals in your Week Plan</button>;
  const names = new Set((list.madeFrom ?? []).map((n) => n.toLowerCase()));
  const recipes = custom.filter((c) => c.recipe && !c.archived && names.has(splitName(c.name).title.toLowerCase()) && !list.meals?.some((m) => m.food.id === c.id));
  if (!list.meals?.length && !recipes.length) return null;
  return (
    <section className="card mt-3 p-4" data-testid="grocery-to-plan">
      <p className="text-[15px] font-bold">Put these meals in your Week Plan</p>
      {list.meals?.length ? <PlanMeals list={list} /> : null}
      {recipes.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{recipes.map((r) => <button key={r.id} onClick={() => setPrep(r)} className="chip !h-9 text-[13px]" data-testid="grocery-plan-recipe"><CalendarPlus size={14} /> {splitName(r.name).title}</button>)}</div>}
      {prep && <MealPrepSheet food={prep} servingGrams={prep.portions?.[0]?.grams ?? 300} maxServings={prep.recipe?.servings} open onClose={() => setPrep(null)} />}
    </section>
  );
}

/** Put a list's meals into the Week Plan, on the days the person picks (prefilled from Help me plan). */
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
  useEffect(() => { if (open) setPick(Object.fromEntries((list.meals ?? []).map((m, i) => [i, { meal: (m.meal as Meal) ?? slotFor(m.name), days: m.day && m.day >= today ? [m.day] : [] }]))); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = Object.values(pick).reduce((a, p) => a + p.days.length, 0);
  const confirm = () => {
    (list.meals ?? []).forEach((m, i) => { for (const d of pick[i]?.days ?? []) add({ date: d, meal: pick[i].meal, food: m.food, grams: Math.round(m.servingGrams), planned: true }); });
    haptic([10, 30, 10]); setOpen(false);
    toast(`${total} meal${total === 1 ? '' : 's'} added to your Week Plan`, { action: { label: 'View', run: () => nav('/coach?view=plan&sub=week') } });
  };
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-primary mt-3 w-full !h-11 text-[14px]" data-testid="list-plan-meals"><CalendarPlus size={16} /> Add these meals to my Week Plan</button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Add to Week Plan">
        <div className="" data-testid="plan-meals">
          <p className="text-[14px] text-silver">Pick the days for each meal. One serving goes on each day you pick, as a planned meal: it shows in your diary and counts only when you confirm you ate it.</p>
          {(list.meals ?? []).map((m, i) => {
            const p = pick[i] ?? { meal: slotFor(m.name), days: [] };
            const toggle = (d: string) => setPick((x) => ({ ...x, [i]: { ...p, days: p.days.includes(d) ? p.days.filter((y) => y !== d) : [...p.days, d] } }));
            return (
              <section key={i} className="mt-4 rounded-2xl bg-raised p-3.5" data-testid="plan-meal">
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{m.name}</span><span className="block text-[13px] text-silver">{p.days.length} day{p.days.length === 1 ? '' : 's'} picked</span></span>
                  <select value={p.meal} onChange={(e) => setPick((x) => ({ ...x, [i]: { ...p, meal: e.target.value as Meal } }))} className="field !h-9 !w-auto !py-0 text-[13px]" aria-label={`Meal for ${m.name}`}>
                    {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
                <div className="no-scrollbar mt-2.5 flex gap-1.5 overflow-x-auto">
                  {days.map((d) => (
                    <button key={d} onClick={() => toggle(d)} aria-pressed={p.days.includes(d)} className={cx('chip !h-12 shrink-0 flex-col !gap-0 !px-2.5 text-[13px]', p.days.includes(d) && 'chip-on')} data-testid={`plan-day-${i}-${d}`}>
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

function QtyEdit({ item, onChange, typed }: { item: GroceryItem; onChange: (q: number) => void; /** An amount box to type in, instead of just showing it. */ typed?: boolean }) {
  const step = item.unit === 'g' || item.unit === 'ml' ? (item.qty >= 500 ? 100 : item.qty >= 100 ? 50 : 10) : item.unit === 'kg' || item.unit === 'L' ? 0.25 : item.unit === 'tsp' || item.unit === 'tbsp' || item.unit === 'cup' ? 0.5 : 1;
  return (
    <span className="flex shrink-0 items-center rounded-full bg-raised">
      <button onClick={() => onChange(Math.max(0, Math.round((item.qty - step) * 100) / 100))} className="grid h-11 w-9 place-items-center" aria-label={`Less ${item.name}`}><Minus size={13} /></button>
      {typed ? <Amount qty={item.qty} placeholder="–" onChange={onChange} label={`Amount of ${item.name}`} className="num h-11 w-14 bg-transparent text-center text-[15px] font-semibold outline-none" testId="item-qty" /> : <span className="num min-w-[3.4rem] text-center text-[13px] font-semibold">{fmtQty(item)}</span>}
      <button onClick={() => onChange(Math.round((item.qty + step) * 100) / 100)} className="grid h-11 w-9 place-items-center" aria-label={`More ${item.name}`}><Plus size={13} /></button>
    </span>
  );
}

/** What's already at home (optionally how much): marked on every list so it isn't bought twice. */
function PantrySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pantry = useStore((s) => s.pantry);
  const setPantry = useStore((s) => s.setPantry);
  const [v, setV] = useState('');
  const [qty, setQty] = useState('');
  const [unit, setUnit] = useState<GroceryUnit>('g');
  const [eat, setEat] = useState<PantryItem | null>(null);
  const { soon } = useSoon(pantry, todayKey());
  const add = () => {
    const n = v.trim(); if (!n) return;
    const amount = Number(qty) > 0 ? { qty: Number(qty), unit } : {};
    const cur = pantry.find((p) => p.name.toLowerCase() === n.toLowerCase());
    setPantry(cur ? pantry.map((p) => (p.id === cur.id ? { ...p, ...amount, updatedAt: Date.now() } : p)) : [...pantry, { id: crypto.randomUUID(), name: n.replace(/^./, (c) => c.toUpperCase()), updatedAt: Date.now(), ...amount }]);
    setV(''); setQty('');
  };
  return (
    <Sheet open={open} onClose={onClose} title="My pantry">
      <div className="" data-testid="pantry">
        <p className="text-[13px] text-silver">Things you already have. They’re marked “In pantry” on your lists. Add an amount and we’ll only list what’s missing.</p>
        <form className="mt-3 grid grid-cols-[1fr_auto_auto] gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <input value={v} onChange={(e) => setV(e.target.value)} placeholder="e.g. Rice, olive oil" className="field col-span-3" aria-label="Add to pantry" />
          <input inputMode="decimal" value={qty} onChange={(e) => setQty(typed(e.target.value))} placeholder="Amount (optional)" className="field min-w-0" aria-label="Amount at home" />
          <select value={unit} onChange={(e) => setUnit(e.target.value as GroceryUnit)} className="field !w-auto !px-2" aria-label="Unit">{UNITS.map((u) => <option key={u} value={u}>{UNIT_PICK[u]}</option>)}</select>
          <button className="btn-primary !h-14 !px-4">Add</button>
        </form>
        {pantry.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Link to={`/search?q=${encodeURIComponent('recipes with what’s in my pantry'.replace('’', "'"))}`} className="chip !h-11" data-testid="pantry-recipes"><BookOpen size={16} /> Recipes I can make</Link>
            <Link to={`/coach?ask=${encodeURIComponent(soon.length ? `What can I cook with what I have at home? Please use ${soon.slice(0, 4).map((p) => p.name.toLowerCase()).join(', ')} first.` : 'What can I cook with what I have at home?')}`} className="chip !h-11" data-testid="pantry-coach"><MessageCircle size={16} /> Ask Coach</Link>
          </div>
        )}
        {pantry.length === 0 ? <p className="mt-4 text-[14px] text-dim">Nothing in your pantry yet.</p> : (
          <ul className="mt-3 divide-y divide-line">{pantryOrder(pantry).map((p) => {
            const note = useByNote(p.useBy, todayKey());
            return (
              <li key={p.id} className="flex min-h-14 items-center gap-2 py-1.5">
                <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{p.name}</span>
                  {p.left && <span className="block text-[13px] text-silver">Leftovers</span>}
                  <span className={cx('block text-[13px]', note?.past ? 'text-danger' : note ? 'font-semibold text-accent' : 'text-silver')}>{[p.qty ? fmtQty({ qty: p.qty, unit: p.unit ?? 'g' }) : '', note?.text ?? (p.useBy ? `Use by ${short(p.useBy)}` : '')].filter(Boolean).join(' · ')}</span></span>
                {p.left && !note?.past && <button onClick={() => { haptic(); setEat(p); }} className="chip !h-10 shrink-0" data-testid="pantry-eat">Eat</button>}
                <label className="relative grid h-11 min-w-11 place-items-center rounded-full text-silver"><CalendarDays size={18} /><input type="date" value={p.useBy ?? ''} onChange={(e) => setPantry(pantry.map((x) => (x.id === p.id ? { ...x, useBy: e.target.value || undefined, updatedAt: Date.now() } : x)))} onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* the phone opens its own */ } }} className="absolute inset-0 opacity-0" aria-label={`Use-by date for ${p.name}`} /></label>
                <button onClick={() => { const was = pantry; setPantry(pantry.filter((x) => x.id !== p.id)); toast(`${p.name} removed`, { action: { label: 'Undo', run: () => setPantry(was) } }); }} className="grid h-11 w-11 place-items-center rounded-full text-dim" aria-label={`Remove ${p.name} from pantry`}><X size={17} /></button>
              </li>
            );
          })}</ul>
        )}
      </div>
      <EatLeftover item={eat} onClose={() => setEat(null)} />
    </Sheet>
  );
}

/** Shown before any shop price: they're estimates, and the person confirms they know that. */
function PriceNotice({ country }: { country: ShopCountry }) {
  const updateSettings = useStore((s) => s.updateSettings);
  return (
    <section className="card mt-3 p-4" data-testid="price-notice" aria-labelledby="price-notice-title">
      <h2 id="price-notice-title" className="text-[17px] font-bold">Prices are estimates</h2>
      <p className="mt-1 text-[14px] text-silver">We can show about what these foods cost, using average prices in {inCountry(country)}. They aren’t live prices or offers from a shop. What you pay may be more or less, so check the price in your shop.</p>
      <button onClick={() => { haptic(); updateSettings({ priceNoteAt: Date.now() }); }} className="btn-primary mt-3 w-full" data-testid="price-notice-ok">I understand, show prices</button>
    </section>
  );
}

const monthOf = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
/** One item: rename it, change amount, unit and shelf, see where it's from, mark it, or remove it. */
function ItemSheet({ list, id, shop, onClose, onPatch, onRemove }: { list: GroceryList; id: string | null; shop: Map<string, ShopPrice>; onClose: () => void; onPatch: (id: string, p: Partial<GroceryItem>) => void; onRemove: (id: string) => void }) {
  const x = list.items.find((i) => i.id === id);
  const setPantry = useStore((s) => s.setPantry);
  const [nm, setNm] = useState('');
  const [note, setNote] = useState('');
  const chosen = useStore((s) => s.settings.shopCountry), home = useStore((s) => s.profile?.country);
  const updateSettings = useStore((s) => s.updateSettings);
  const priceOk = !!useStore((s) => s.settings.priceNoteAt);
  const currency = useStore((s) => s.settings.currency);
  const country = inCurrency(pricesFor(chosen, home), currency);
  useEffect(() => { if (x) { setNm(x.name); setNote(x.note ?? ''); } }, [x?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const ev = x ? everyday(x) : null, sp = x ? shop.get(x.id) : undefined;
  const row = (k: string, v: ReactNode) => <div className="flex items-center justify-between gap-3 py-2.5"><span className="text-[14px] text-silver">{k}</span><span className="text-right text-[14px] font-semibold">{v}</span></div>;
  return (
    <Sheet open={!!x} onClose={() => { if (x) { const p = { ...(nm.trim() && nm.trim() !== x.name && { name: nm.trim() }), ...(note.trim() !== (x.note ?? '') && { note: note.trim() || undefined }) }; if (Object.keys(p).length) onPatch(x.id, p); } onClose(); }} title={x?.name ?? ''}>
      {x && (
        <div className="" data-testid="item-sheet">
          <label className="block text-[13px] font-semibold text-silver">Name
            <input value={nm} onChange={(e) => setNm(e.target.value)} onBlur={() => nm.trim() && nm.trim() !== x.name && onPatch(x.id, { name: nm.trim() })} maxLength={60} className="field mt-1 !h-11" data-testid="item-name" />
          </label>
          <label className="mt-3 block text-[13px] font-semibold text-silver">Brand or type (optional)
            <input value={x.brand ?? ''} onChange={(e) => onPatch(x.id, { brand: e.target.value.slice(0, 40) || undefined })} placeholder="The one you like to buy" className="field mt-1 !h-11" data-testid="item-brand" />
          </label>
          <PickProduct item={x} onPatch={(p) => onPatch(x.id, p)} />
          <div className="mt-3 divide-y divide-line rounded-2xl bg-raised px-4">
            {row('Amount', (
              <span className="flex flex-wrap items-center justify-end gap-2"><QtyEdit typed item={x} onChange={(qty) => onPatch(x.id, { qty })} />
                <select value={x.unit} onChange={(e) => onPatch(x.id, { unit: e.target.value as GroceryUnit })} className="field !h-11 !w-auto !px-2 !py-0 text-[14px]" aria-label="Unit" data-testid="item-unit">{UNITS.map((u) => <option key={u} value={u}>{UNIT_PICK[u]}</option>)}</select></span>
            ))}
            {row('Category', <select value={x.aisle} onChange={(e) => onPatch(x.id, { aisle: e.target.value as Aisle })} className="field !h-11 !w-auto !px-2 !py-0 text-[14px]" aria-label="Category" data-testid="item-aisle">{AISLE_ORDER.map((a) => <option key={a} value={a}>{a}</option>)}</select>)}
            {country && row('Price', (
              <span className="flex items-center gap-1.5"><span className="text-silver">{moneySign(country.cur)}</span>
                <Amount key={`${x.id}${country.cur}`} qty={x.price?.cur === country.cur ? Math.round((lineCost({ ...x, pantryQty: undefined }, country.cur) ?? 0) * 100) / 100 : 0} placeholder="None yet" onChange={(amount) => onPatch(x.id, { price: amount > 0 ? { amount, qty: x.qty, cur: country.cur, at: Date.now() } : undefined })} label={`Price of ${x.name}`} className="field !h-11 !w-24 !px-2 !py-0 text-center text-[14px]" testId="item-price" /></span>
            ))}
            {ev && row('In the shop', ev)}
            {x.pantryQty ? row('At home', `${fmtQty({ qty: x.pantryQty, unit: x.unit })} · buy ${fmtQty({ qty: toBuy(x), unit: x.unit })}`) : null}
          </div>
          {country && <label className="mt-2 flex items-center justify-between gap-2 px-1 text-[13px] text-silver">
            <span>Price is what you paid or expect to pay for this amount.</span>
            <select value={country.code} onChange={(e) => updateSettings({ shopCountry: e.target.value, currency: undefined })} className="field !h-11 !w-32 shrink-0 !px-2 !py-0 text-[13px]" aria-label="Country you shop in" data-testid="shop-country">{PRICED_COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select>
          </label>}
          {country && (sp && sp.cur === country.cur
            ? <p className="mt-2 rounded-xl bg-raised px-3 py-2 text-[13px] text-silver" data-testid="shop-price">{sp.official ? <><b>Estimate.</b> Average price in {inCountry(country)}: about <b>{perText(sp)}</b> ({sp.basis}). {sp.official}, {monthOf(sp.to)}. Your shop may charge more or less. A price you type is used instead.</> : <><b>Estimate.</b> Recent shop price: about <b>{perText(sp)}</b>, most between {money(sp.low, sp.cur)} and {money(sp.high, sp.cur)}. From {sp.count} prices shoppers in {inCountry(country)} recorded ({monthOf(sp.from)} to {monthOf(sp.to)}, <a className="underline" href="https://prices.openfoodfacts.org" target="_blank" rel="noreferrer">Open Prices</a>). Your shop may charge more or less. A price you type is used instead.</>}</p>
            : !x.price && priceOk && <p className="mt-2 px-1 text-[13px] text-silver" data-testid="no-shop-price">No reliable shop price for this in {inCountry(country)} yet, so we don’t guess one.</p>)}
          {country && <label className="mt-2 flex items-center justify-between gap-2 px-1 text-[13px] text-silver">
            <span>Currency{country.cur !== pricesFor(chosen, home)?.cur ? '. Average shop prices only show in your country’s own money.' : ''}</span>
            <select value={country.cur} onChange={(e) => updateSettings({ currency: e.target.value })} className="field !h-11 !w-32 shrink-0 !px-2 !py-0 text-[13px]" aria-label="Currency" data-testid="shop-currency">{CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}</select>
          </label>}
          {country && <Packs key={`${x.id}${country.cur}`} x={x} cur={country.cur} onPatch={(p) => onPatch(x.id, p)} />}
          {x.price && country && x.price.cur !== country.cur && <p className="mt-1 px-1 text-[13px] text-silver">You saved {money(x.price.amount, x.price.cur)} for this before. It isn’t converted.</p>}
          <label className="mt-4 block text-[13px] font-semibold text-silver">What’s it for?
            <input value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => note.trim() !== (x.note ?? '') && onPatch(x.id, { note: note.trim() || undefined })} maxLength={60} placeholder="e.g. Sunday dinner" className="field mt-1 !h-11" data-testid="item-note" />
          </label>
          <p className="mt-4 text-[14px] font-semibold">Where it’s from</p>
          <ul className="mt-1.5 space-y-1.5" data-testid="item-sources">{workedOut(x) ? workedOut(x)!.map((p) => <li key={p.from} className="flex justify-between gap-3 rounded-xl bg-raised px-3 py-2 text-[14px]"><span className="min-w-0">{p.from}</span><b className="num shrink-0">{fmtQty({ qty: p.qty, unit: x.unit })}</b></li>) : sourcesOf(x, list).map((s) => <li key={s} className="rounded-xl bg-raised px-3 py-2 text-[14px]">{s}</li>)}</ul>
          {!x.manual && x.from && x.from.length > 1 && <p className="mt-2 text-[13px] text-dim" data-testid="worked-out">{workedOut(x) ? `Added together: ${fmtQty({ qty: x.qty, unit: x.unit })}.` : x.edited ? 'You changed this amount yourself.' : `Amounts for all ${x.from.length} meals are added together.`}</p>}
          <div className="mt-4 grid grid-cols-2 gap-2 text-[13px]">
            <button onClick={() => onPatch(x.id, { bought: !x.bought })} className={cx('btn-ghost !h-11', x.bought && 'text-accent')}><Check size={15} /> {x.bought ? 'Purchased' : 'Mark purchased'}</button>
            <button onClick={() => onPatch(x.id, { atHome: !x.atHome })} className={cx('btn-ghost !h-11', x.atHome && 'text-accent')} data-testid="item-have"><HomeIcon size={15} /> {x.atHome ? 'Have it' : 'Already have it'}</button>
            <button onClick={() => { const st = useStore.getState(); if (!st.pantry.some((p) => p.name.toLowerCase() === x.name.toLowerCase())) setPantry([...st.pantry, { id: crypto.randomUUID(), name: x.name, updatedAt: Date.now() }]); onPatch(x.id, { atHome: true }); toast(`${x.name} added to your pantry`); }} className="btn-ghost !h-11"><Package size={15} /> Add to pantry</button>
            <button onClick={() => onRemove(x.id)} className="btn-ghost !h-11 text-warn" data-testid="item-remove"><Trash2 size={15} /> Delete item</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
