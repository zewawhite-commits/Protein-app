import { MealPrepSheet } from '@/components/MealPrep';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Apple, Archive, ArrowLeft, Bean, CalendarDays, CalendarPlus, Carrot, Check, ChefHat, ChevronDown, ChevronRight, Copy, Droplet, Drumstick, Eraser, Home as HomeIcon, Leaf, ListChecks, Lightbulb, Milk, Minus, MoreHorizontal, Package, Pencil, Plus, RefreshCw, RotateCcw, Search, Share2, ShoppingBasket, SlidersHorizontal, Trash2, Wheat, type LucideIcon } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useFoodDb } from '@/lib/hooks';
import { searchFoods, splitName } from '@/lib/foods';
import { addDays, formatDay, todayKey, weekOf } from '@/lib/dates';
import { mealTypeOf } from '@/lib/recipeIndex';
import { useMealOptions } from '@/lib/meals';
import { AISLE_ORDER, type Aisle } from '@/lib/mealPlan';
import { PERIOD_LABEL, SOURCE_LABEL, UNIT_LABEL, UNITS, applyPantry, copyList, everyday, fmtQty, frequentItems, grouped, listText, makeItem, mergeItems, needsFromPlanned, newList, outstanding, periodRange, periodText, purchased, refreshFromNeeds, reuseList, sourcesOf, toBuy, type GroceryItem, type GroceryList, type GroceryUnit, type ListPeriod } from '@/lib/grocery';
import { HelpPlan } from '@/components/grocery/HelpPlan';
import { AiList } from '@/components/grocery/AiList';
import { Sheet, cx } from '@/components/ui';
import { haptic, toast } from '@/components/fx';
import type { CustomFood, Meal } from '@/lib/types';

const short = (d: string) => formatDay(d, { day: 'numeric', month: 'short' });
const dayOf = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const SHELF_ICON: Record<Aisle, LucideIcon> = {
  Vegetables: Carrot, Fruits: Apple, 'Meat, poultry & fish': Drumstick, 'Dairy & alternatives': Milk, 'Grains & carbohydrates': Wheat,
  'Beans, nuts & seeds': Bean, 'Spices & herbs': Leaf, 'Oils, sauces & condiments': Droplet, 'Pantry essentials': Package, Other: ShoppingBasket,
};
const DEFAULT_NAME = 'My grocery list';

/**
 * The Week Plan's list for some dates (a week by default): made once, then kept up to date with the
 * plan. Items the person added, bought or has at home are never removed by an update.
 */
export function plannerList(from: string, to?: string, name?: string, period?: ListPeriod): GroceryList {
  const st = useStore.getState();
  const start = to ? from : weekOf(from)[0];
  const end = to ?? weekOf(from)[6];
  const needs = applyPantry(needsFromPlanned(st.entries.filter((e) => e.date >= start && e.date <= end), st.customFoods), st.pantry);
  const existing = st.groceryLists.find((l) => l.source === 'planner' && l.from === start && l.to === end && l.status === 'active');
  const madeFrom = [...new Set(st.entries.filter((e) => e.planned && !e.skipped && e.date >= start && e.date <= end).map((e) => splitName(e.food.name).title))];
  const named = name && name.trim() && name.trim() !== DEFAULT_NAME ? name.trim() : undefined;
  const list = existing
    ? { ...existing, ...(named && { name: named }), items: applyPantry(refreshFromNeeds(existing.items, needs), st.pantry), madeFrom }
    : newList(named ?? `Week Plan shopping · ${short(start)}`, 'planner', needs, { from: start, to: end, madeFrom, period: period ?? (to ? 'custom' : 'week') });
  st.saveGroceryList(list);
  return list;
}

/** Grocery list: create lists your way (by hand, from the Week Plan, or with optional AI), keep them, shop from them. */
export default function Grocery() {
  const [params, setParams] = useSearchParams();
  const lists = useStore((s) => s.groceryLists);
  const save = useStore((s) => s.saveGroceryList);
  const [pantryOpen, setPantryOpen] = useState(() => params.get('pantry') === '1');
  const [recipesOpen, setRecipesOpen] = useState(false);
  const openId = params.get('list');
  // A list made from recipes waits here until it has a name and dates.
  const [pending, setPending] = useState<{ name: string; items: GroceryItem[]; source: GroceryList['source']; extra: Partial<GroceryList> } | null>(null);

  // From the Week Plan: build or refresh this week's list and open it.
  useEffect(() => {
    if (params.get('from') !== 'planner') return;
    const l = plannerList(params.get('week') ?? todayKey());
    setParams({ list: l.id }, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // A Week Plan list is brought up to date with the plan whenever it's opened.
  useEffect(() => {
    const l = useStore.getState().groceryLists.find((x) => x.id === openId);
    if (l?.source === 'planner' && l.status === 'active' && l.from) plannerList(l.from, l.to);
  }, [openId]);

  if (params.get('help') === '1') return <HelpPlan onBack={() => setParams({})} onView={(id) => setParams({ list: id })} />;
  const open = lists.find((l) => l.id === openId);
  if (params.get('ai') === '1') {
    return <AiList list={open} draft={open ? undefined : { name: params.get('name') ?? DEFAULT_NAME, period: (params.get('period') as ListPeriod) || undefined, from: params.get('from') ?? undefined, to: params.get('to') ?? undefined }}
      onBack={() => (open ? setParams({ list: open.id }) : window.history.back())} onDone={(id) => setParams({ list: id }, { replace: true })} />;
  }
  if (open) return <ListView key={open.id} list={open} onBack={() => setParams({})} pantryOpen={pantryOpen} setPantryOpen={setPantryOpen} startAdding={params.get('add') === '1'} />;
  if (params.get('new') === '1') return <CreateList onBack={() => setParams({})} onRecipes={() => setRecipesOpen(true)} recipes={<RecipePicker open={recipesOpen} onClose={() => setRecipesOpen(false)} onMore={() => { setRecipesOpen(false); setParams({ help: '1' }); }} onDone={(items, names) => { setRecipesOpen(false); setPending({ name: names.length === 1 ? `${names[0]} shopping` : `${names.length} recipes · ${short(todayKey())}`, items, source: 'recipes', extra: { madeFrom: names } }); }} />} saveSheet={<SaveListSheet pending={pending} onClose={() => setPending(null)} onSave={(name, p) => { if (!pending) return; const l = newList(name, pending.source, applyPantry(pending.items, useStore.getState().pantry), { ...pending.extra, ...p }); save(l); haptic([10, 30, 10]); setPending(null); setParams({ list: l.id }); toast('Shopping list saved'); }} />} />;

  return <GroceryHome lists={lists} onOpen={(id) => setParams({ list: id })} onNew={(extra) => setParams({ new: '1', ...extra })} onHelp={() => setParams({ help: '1' })} onPantry={() => setPantryOpen(true)}>
    <PantrySheet open={pantryOpen} onClose={() => setPantryOpen(false)} />
  </GroceryHome>;
}

function GroceryHome({ lists, onOpen, onNew, onHelp, onPantry, children }: { lists: GroceryList[]; onOpen: (id: string) => void; onNew: (extra?: Record<string, string>) => void; onHelp: () => void; onPantry: () => void; children: ReactNode }) {
  const nav = useNavigate();
  const [show, setShow] = useState<'all' | 'active' | 'completed' | 'archived'>('all');
  const sorted = [...lists].sort((a, b) => (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1) || b.updatedAt - a.updatedAt);
  const shown = sorted.filter((l) => show === 'all' || l.status === show);
  const current = sorted.find((l) => l.status === 'active');
  return (
    <div className="mx-auto max-w-lg animate-fade-up px-5 pb-28" data-testid="grocery">
      <header className="pt-safe flex items-center gap-3 pb-4">
        <button onClick={() => (window.history.length > 1 ? nav(-1) : nav('/'))} className="grid h-11 w-11 place-items-center rounded-full bg-surface" aria-label="Back"><ArrowLeft size={20} /></button>
        <h1 className="flex-1 text-[24px] font-extrabold tracking-tight">Grocery lists</h1>
        <Link to="/" className="flex items-center gap-1.5 text-[14px] font-semibold text-silver"><HomeIcon size={17} /> Home</Link>
      </header>

      <section className="rounded-[28px] bg-gradient-to-br from-accent/20 via-surface to-surface p-5" style={{ boxShadow: 'var(--shadow)' }} data-testid="grocery-hero">
        <p className="flex items-center gap-2 text-[14px] font-bold text-accent"><ShoppingBasket size={18} /> Nutivili Grocery</p>
        <p className="mt-2 text-[28px] font-extrabold leading-[1.1] tracking-tight">Your groceries, your way.</p>
        <p className="mt-2 text-[15px] text-silver">Create a list around what you actually want to eat and buy.</p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {([['Manual', 'Always available', () => onNew({ start: 'manual' })], ['AI assisted', 'Optional', () => onNew({ start: 'ai' })], ['Week Plan', 'Auto ingredients', () => onNew({ start: 'plan' })]] as const).map(([t, s, go]) => (
            <button key={t} onClick={() => { haptic(); go(); }} className="rounded-2xl bg-raised/80 p-3 text-left" data-testid={`hero-${t.split(' ')[0].toLowerCase()}`}><span className="block text-[15px] font-bold">{t}</span><span className="block text-[12px] leading-tight text-silver">{s}</span></button>
          ))}
        </div>
      </section>

      <section className="card mt-4 p-5">
        <p className="text-[20px] font-extrabold">Create a new list</p>
        <p className="mt-1 text-[14px] text-silver">Choose how you want to get started. You can always edit and save your list.</p>
        <button onClick={() => { haptic(); onNew(); }} className="btn-primary mt-4 w-full" data-testid="new-list"><Plus size={18} /> Create new list</button>
      </section>

      {current && (
        <button onClick={() => onOpen(current.id)} className="card mt-4 block w-full p-4 text-left" data-testid="your-shopping">
          <span className="flex items-center gap-2"><span className="flex-1 text-[13px] font-semibold text-silver">Current shopping list</span><ChevronRight size={16} className="text-dim" /></span>
          <span className="mt-0.5 block truncate text-[17px] font-bold">{current.name}</span>
          <span className="block text-[13px] text-silver">{purchased(current)} of {current.items.length} purchased{periodText(current) ? ` · ${periodText(current)}` : ''}</span>
          <span className="mt-2 block h-2 overflow-hidden rounded-full bg-raised"><span className="block h-full rounded-full bg-accent" style={{ width: `${current.items.length ? (purchased(current) / current.items.length) * 100 : 0}%` }} /></span>
        </button>
      )}

      <div className="mb-2 mt-6 flex items-center justify-between px-1">
        <p className="text-[18px] font-bold">Your saved lists</p>
        <span className="text-[13px] text-dim">{lists.length}</span>
      </div>
      {lists.length > 0 && (
        <div className="no-scrollbar -mx-5 mb-2 flex gap-2 overflow-x-auto px-5" data-testid="saved-filter">
          {(['all', 'active', 'completed', 'archived'] as const).map((k) => <button key={k} onClick={() => setShow(k)} aria-pressed={show === k} className={cx('chip !h-9 shrink-0 text-[13px] capitalize', show === k && 'chip-on')}>{k === 'all' ? 'All' : k}</button>)}
        </div>
      )}
      {lists.length === 0 ? <p className="card p-4 text-[14px] text-silver" data-testid="your-shopping-empty">No saved lists yet. Lists you make are kept here until you delete them.</p>
        : shown.length === 0 ? <p className="card p-4 text-[14px] text-silver">No {show} lists.</p>
          : <div className="space-y-2" data-testid="grocery-history">{shown.map((l) => <ListRow key={l.id} l={l} onOpen={() => onOpen(l.id)} />)}</div>}

      <p className="mb-2 mt-6 px-1 text-[15px] font-semibold">More ways to start</p>
      <div className="space-y-2">
        <Row testId="help-plan" icon={ChefHat} title="Help me plan my shopping" sub="Pick meals for your diet and allergies, then get every ingredient. No AI needed." onClick={onHelp} />
        <Row testId="pantry-open" icon={Package} title="My pantry" sub="What you already have at home, so you don’t buy it twice." onClick={onPantry} />
      </div>
      <p className="mt-6 text-center text-[12px] text-dim">Shopping lists never count as food eaten. Log meals in your diary when you have them.</p>
      {children}
    </div>
  );
}

function Row({ icon: Icon, title, sub, onClick, testId }: { icon: LucideIcon; title: string; sub: string; onClick: () => void; testId: string }) {
  return (
    <button onClick={onClick} className="card flex w-full items-center gap-3.5 p-4 text-left" data-testid={testId}>
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-accent/12 text-accent"><Icon size={20} /></span>
      <span className="min-w-0 flex-1"><span className="block text-[16px] font-bold">{title}</span><span className="block text-[13px] text-silver">{sub}</span></span>
      <ChevronRight size={18} className="text-dim" />
    </button>
  );
}

function ListRow({ l, onOpen }: { l: GroceryList; onOpen: () => void }) {
  const left = outstanding(l);
  return (
    <button onClick={onOpen} className="card flex w-full items-center gap-3 p-4 text-left" data-testid="grocery-row">
      <ListChecks size={22} className="shrink-0 text-accent" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-bold">{l.name}</span>
        <span className="block text-[13px] text-silver">{l.items.length} item{l.items.length === 1 ? '' : 's'} · {purchased(l)} purchased{periodText(l) ? ` · ${periodText(l)}` : ''}</span>
        <span className="block text-[12px] text-dim">Created {short(dayOf(l.createdAt))} · updated {short(dayOf(l.updatedAt))}</span>
      </span>
      <span className={cx('shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold', l.status === 'active' && left ? 'bg-accent/12 text-accent' : 'bg-raised text-silver')}>
        {l.status === 'completed' ? 'Completed' : l.status === 'archived' ? 'Archived' : left ? `${left} to buy` : 'All bought'}
      </span>
    </button>
  );
}

/** Daily, weekly, monthly or your own dates; with the start date. */
function PeriodPicker({ value, onChange, optional }: { value: { period?: ListPeriod; from?: string; to?: string }; onChange: (v: { period?: ListPeriod; from?: string; to?: string }) => void; optional?: boolean }) {
  const start = value.from ?? todayKey();
  const pick = (period: ListPeriod | undefined, from = start, to = value.to) => onChange(period ? { period, ...periodRange(period, from, to) } : {});
  return (
    <div data-testid="period-picker">
      <div className="grid grid-cols-4 gap-1 rounded-full bg-surface p-1" style={{ boxShadow: 'var(--shadow)' }}>
        {(['day', 'week', 'month', 'custom'] as const).map((p) => <button key={p} type="button" onClick={() => pick(value.period === p && optional ? undefined : p, start, p === 'custom' ? value.to ?? addDays(start, 2) : undefined)} aria-pressed={value.period === p} className={cx('h-9 rounded-full text-[13px] font-semibold', value.period === p ? 'bg-accent text-black' : 'text-silver')} data-testid={`period-${p}`}>{p === 'custom' ? 'Custom' : PERIOD_LABEL[p]}</button>)}
      </div>
      {value.period && (
        <div className="mt-2.5 flex items-center gap-2">
          <label className="min-w-0 flex-1 text-[12px] text-silver">{value.period === 'custom' ? 'From' : 'Starting'}<input type="date" value={start} onChange={(e) => e.target.value && pick(value.period, e.target.value, value.to && value.to >= e.target.value ? value.to : e.target.value)} className="field mt-1 !h-10 text-[14px]" aria-label="Start date" /></label>
          {value.period === 'custom' && <label className="min-w-0 flex-1 text-[12px] text-silver">To<input type="date" value={value.to ?? start} min={start} onChange={(e) => e.target.value && pick('custom', start, e.target.value)} className="field mt-1 !h-10 text-[14px]" aria-label="End date" /></label>}
        </div>
      )}
      {value.period && value.from && value.to && <p className="mt-2 text-[13px] text-silver" data-testid="period-text">{periodText(value)}</p>}
    </div>
  );
}

/** "Create a list": a name and dates, then from the Week Plan, with optional AI, or by hand. */
function CreateList({ onBack, onRecipes, recipes, saveSheet }: { onBack: () => void; onRecipes: () => void; recipes: ReactNode; saveSheet: ReactNode }) {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const entries = useStore((s) => s.entries);
  const save = useStore((s) => s.saveGroceryList);
  const [name, setName] = useState(DEFAULT_NAME);
  const [p, setP] = useState<{ period?: ListPeriod; from?: string; to?: string }>(() => ({ period: 'week', ...periodRange('week', params.get('start') && /^\d{4}-/.test(params.get('start')!) ? params.get('start')! : todayKey()) }));
  const [weeks, setWeeks] = useState(false);
  const focus = params.get('start');
  const count = (f: string, t: string) => entries.filter((e) => e.planned && !e.skipped && e.date >= f && e.date <= t).length;
  const thisWeek = weekOf(todayKey()), nextWeek = weekOf(addDays(todayKey(), 7));
  const fromPlan = (f: string, t: string, period: ListPeriod) => {
    const n = count(f, t);
    const l = plannerList(f, t, name, period);
    haptic([10, 30, 10]); setWeeks(false);
    toast(n ? `${l.items.length} ingredient${l.items.length === 1 ? '' : 's'} from ${n} planned meal${n === 1 ? '' : 's'}` : 'No meals planned for these dates yet: the list fills in as you plan', n ? {} : { action: { label: 'Plan meals', run: () => nav('/coach?view=plan&sub=week') } });
    nav(`/grocery?list=${l.id}`, { replace: true });
  };
  const manual = () => { const l = newList(name.trim() || DEFAULT_NAME, 'manual', [], p.period ? { ...p } : {}); save(l); haptic(); nav(`/grocery?list=${l.id}&add=1`, { replace: true }); };
  const ai = () => nav(`/grocery?${new URLSearchParams({ ai: '1', name: name.trim() || DEFAULT_NAME, ...(p.period && { period: p.period }), ...(p.from && { from: p.from }), ...(p.to && { to: p.to }) })}`);
  const Card = ({ icon: Icon, title, sub, cta, onClick, testId, hl, children }: { icon: LucideIcon; title: string; sub: string; cta: string; onClick: () => void; testId: string; hl?: boolean; children?: ReactNode }) => (
    <section className={cx('card mt-3 p-4', hl && 'ring-2 ring-accent/70')}>
      <p className="flex items-center gap-2.5 text-[18px] font-bold"><Icon size={20} className="text-accent" />{title}</p>
      <p className="mt-1 text-[14px] text-silver">{sub}</p>
      {children}
      <button onClick={onClick} className={cx('mt-3 w-full', hl ? 'btn-primary' : 'btn-ghost')} data-testid={testId}>{cta}</button>
    </section>
  );
  return (
    <div className="mx-auto max-w-lg animate-fade-up px-5 pb-28" data-testid="create-list">
      <header className="pt-safe flex items-center gap-3 pb-3">
        <button onClick={onBack} className="grid h-11 w-11 place-items-center rounded-full bg-surface" aria-label="Back"><ArrowLeft size={20} /></button>
        <h1 className="flex-1 text-[24px] font-extrabold tracking-tight">Create a list</h1>
        <Link to="/" className="flex items-center gap-1.5 text-[14px] font-semibold text-silver"><HomeIcon size={17} /> Home</Link>
      </header>
      <label className="block text-[15px] font-semibold text-silver" htmlFor="new-name">Give your list a name</label>
      <input id="new-name" value={name} onChange={(e) => setName(e.target.value)} onFocus={(e) => name === DEFAULT_NAME && e.target.select()} maxLength={60} className="field mt-2" data-testid="new-list-name" />
      <p className="mb-2 mt-4 text-[15px] font-semibold text-silver">How long is it for?</p>
      <PeriodPicker value={p} onChange={setP} optional />

      <Card icon={CalendarDays} title="Generate from Week Plan" sub="Use ingredients from the meals you’ve already planned. Amounts are added up, and it updates when your plan changes." cta="Choose a Week Plan" onClick={() => setWeeks(true)} testId="create-from-plan" hl={focus === 'plan'}>
        {p.from && p.to && <p className="mt-2 text-[13px] text-dim">{count(p.from, p.to)} planned meal{count(p.from, p.to) === 1 ? '' : 's'} in {periodText(p)}</p>}
      </Card>
      <Card icon={Lightbulb} title="Create with AI (optional)" sub="Describe what you want. AI suggests a shopping list for you to review, change or reject." cta="Personalise with AI" onClick={ai} testId="create-ai" hl={focus === 'ai'} />
      <Card icon={Pencil} title="Start manually" sub="Create a blank list and add exactly what you want." cta="Add items myself" onClick={manual} testId="create-manual" hl={focus === 'manual'} />
      <button onClick={onRecipes} className="card mt-3 flex w-full items-center gap-3 p-4 text-left" data-testid="from-recipes"><ChefHat size={20} className="text-accent" /><span className="min-w-0 flex-1"><span className="block text-[15px] font-bold">Choose recipes</span><span className="block text-[13px] text-silver">Shop for recipes you’ve saved or made.</span></span><ChevronRight size={18} className="text-dim" /></button>

      <Sheet open={weeks} onClose={() => setWeeks(false)} title="Choose a Week Plan">
        <div className="space-y-2 px-5" data-testid="choose-week">
          {[
            ...(p.from && p.to ? [{ k: 'dates', label: `Your dates · ${periodText(p)}`, f: p.from, t: p.to, period: p.period ?? 'custom' }] : []),
            { k: 'this', label: `This week · ${short(thisWeek[0])} – ${short(thisWeek[6])}`, f: thisWeek[0], t: thisWeek[6], period: 'week' as ListPeriod },
            { k: 'next', label: `Next week · ${short(nextWeek[0])} – ${short(nextWeek[6])}`, f: nextWeek[0], t: nextWeek[6], period: 'week' as ListPeriod },
          ].map((w) => (
            <button key={w.k} onClick={() => fromPlan(w.f, w.t, w.period)} className="flex w-full items-center gap-3 rounded-2xl bg-raised px-4 py-3.5 text-left" data-testid={`week-pick-${w.k}`}>
              <CalendarDays size={18} className="text-accent" /><span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{w.label}</span><span className="block text-[13px] text-silver">{count(w.f, w.t)} planned meal{count(w.f, w.t) === 1 ? '' : 's'}</span></span><ChevronRight size={16} className="text-dim" />
            </button>
          ))}
          <button onClick={() => nav('/coach?view=plan&sub=week')} className="btn-ghost w-full !h-11 text-[14px]">Open Week Plan to plan meals</button>
        </div>
      </Sheet>
      {recipes}
      {saveSheet}
    </div>
  );
}

function ListView({ list, onBack, pantryOpen, setPantryOpen, startAdding }: { list: GroceryList; onBack: () => void; pantryOpen: boolean; setPantryOpen: (v: boolean) => void; startAdding?: boolean }) {
  const nav = useNavigate();
  const save = useStore((s) => s.saveGroceryList);
  const remove = useStore((s) => s.removeGroceryList);
  const [filter, setFilter] = useState<'all' | 'needed' | 'bought'>('all');
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(!!startAdding);
  const [renaming, setRenaming] = useState(false);
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [dates, setDates] = useState(false);
  const [closed, setClosed] = useState<string[]>([]);
  const [name, setName] = useState(list.name);
  const [detail, setDetail] = useState<string | null>(null);
  useEffect(() => setName(list.name), [list.name]);
  // Every saved list can be changed: completed and archived ones too.
  const set = (items: GroceryItem[]) => save({ ...list, items });
  const patch = (id: string, p: Partial<GroceryItem>) => set(list.items.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const shown = list.items.filter((x) => (filter === 'needed' ? !x.bought && !x.atHome : filter === 'bought' ? x.bought : true) && (!q.trim() || x.name.toLowerCase().includes(q.trim().toLowerCase())));
  const left = outstanding(list), got = purchased(list), n = list.items.length;
  const thisWeek = weekOf(todayKey())[0], nextWeek = addDays(thisWeek, 7);
  const tab = list.source !== 'planner' ? null : list.from === thisWeek && list.to === addDays(thisWeek, 6) ? 'this' : list.from === nextWeek && list.to === addDays(nextWeek, 6) ? 'next' : 'custom';
  const share = async () => {
    const text = listText(list);
    try { if (navigator.share) { await navigator.share({ title: list.name, text }); return; } } catch (e) { if ((e as Error).name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text); toast('List copied: paste it anywhere'); } catch { toast('Couldn’t copy the list'); }
  };
  const complete = () => {
    save({ ...list, status: 'completed', completedAt: Date.now() }); haptic([10, 30, 10]);
    const bought = list.items.filter((x) => x.bought);
    toast('List completed. It stays in your saved lists', bought.length ? { action: { label: 'Add to pantry', run: () => { const st = useStore.getState(); const have = new Set(st.pantry.map((p) => p.name.toLowerCase())); st.setPantry([...st.pantry, ...bought.filter((b) => !have.has(b.name.toLowerCase())).map((b) => ({ id: crypto.randomUUID(), name: b.name, updatedAt: Date.now() }))]); toast('Added to your pantry'); } }, ms: 6000 } : {});
  };
  // "From Week Plan": what the planned meals in this list's dates need, merged in (nothing removed).
  const fromPlan = () => {
    if (list.source === 'planner' && list.from) { plannerList(list.from, list.to); toast('Updated from your Week Plan'); return; }
    const st = useStore.getState();
    const from = list.from ?? todayKey(), to = list.to ?? addDays(from, 6);
    const needs = needsFromPlanned(st.entries.filter((e) => e.date >= from && e.date <= to), st.customFoods);
    if (!needs.length) { toast(`No planned meals ${short(from)} – ${short(to)} yet`, { action: { label: 'Plan meals', run: () => nav('/coach?view=plan&sub=week') } }); return; }
    set(applyPantry(mergeItems(list.items, needs), st.pantry)); haptic(); toast(`Added ingredients for planned meals, ${short(from)} – ${short(to)}`);
  };
  const clearAll = () => { const before = list.items; set([]); setClearing(false); toast('List cleared', { action: { label: 'Undo', run: () => save({ ...useStore.getState().groceryLists.find((x) => x.id === list.id)!, items: before }) } }); };
  const goWeek = (from: string, to?: string) => { const l = plannerList(from, to); nav(`/grocery?list=${l.id}`, { replace: true }); };

  return (
    <div className="mx-auto max-w-lg animate-fade-up px-5 pb-32" data-testid="grocery-list">
      <header className="pt-safe flex items-start gap-3 pb-3">
        <button onClick={onBack} className="mt-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface" aria-label="All lists"><ArrowLeft size={20} /></button>
        <div className="min-w-0 flex-1">
          {renaming ? (
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); save({ ...list, name: name.trim() || list.name }); setRenaming(false); }}>
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="field !h-11 min-w-0 flex-1" aria-label="List name" data-testid="rename-input" />
              <button className="btn-primary !h-11 !px-4">Save</button>
            </form>
          ) : <button onClick={() => setRenaming(true)} className="flex max-w-full items-center gap-2 text-left" aria-label="Rename list" data-testid="list-title"><h1 className="truncate text-[22px] font-extrabold leading-tight tracking-tight">{list.name}</h1><Pencil size={14} className="shrink-0 text-dim" /></button>}
          <button onClick={() => setDates(true)} className="block max-w-full truncate text-left text-[13px] text-silver" data-testid="list-source">{SOURCE_LABEL[list.source]}{periodText(list) ? ` · ${periodText(list)}` : ' · Add dates'}</button>
        </div>
        <button onClick={share} className="chip !h-10 shrink-0" aria-label="Share list"><Share2 size={15} /> Share</button>
        <button onClick={() => setMenu(true)} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface" aria-label="List options" data-testid="list-menu"><MoreHorizontal size={18} /></button>
      </header>

      {tab && list.status === 'active' && (
        <div className="mb-3 grid grid-cols-3 gap-1 rounded-full bg-surface p-1" style={{ boxShadow: 'var(--shadow)' }} data-testid="week-tabs">
          {([['this', 'This week'], ['next', 'Next week'], ['custom', 'Custom']] as const).map(([k, label]) => (
            <button key={k} onClick={() => (k === 'this' ? goWeek(thisWeek) : k === 'next' ? goWeek(nextWeek) : setDates(true))} aria-pressed={tab === k} className={cx('h-9 rounded-full text-[14px] font-semibold', tab === k ? 'bg-accent text-black' : 'text-silver')} data-testid={`week-${k}`}>{label}</button>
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

      <section className="card flex items-center gap-3 p-4" data-testid="list-progress">
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-bold">{list.period ? `${PERIOD_LABEL[list.period]} shop` : 'Shopping'}</p>
          <p className="text-[13px] text-silver">{got} of {n} item{n === 1 ? '' : 's'}</p>
          <span className="mt-2 block h-2 overflow-hidden rounded-full bg-raised"><span className="block h-full rounded-full bg-accent transition-all" style={{ width: `${n ? (got / n) * 100 : 0}%` }} /></span>
        </div>
        <div className="border-l border-line pl-3 text-[13px]"><p className="font-semibold">{left} needed</p><p className="text-silver">{got} purchased</p></div>
        {list.status === 'active' && <button onClick={complete} className="grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 border-line" aria-label="Complete list" data-testid="grocery-complete"><Check size={18} /></button>}
      </section>

      <div className="mt-3 grid grid-cols-4 gap-2" data-testid="list-actions">
        <Tile icon={CalendarDays} label={list.source === 'planner' ? 'Update from Week Plan' : 'From Week Plan'} onClick={fromPlan} testId="list-from-plan" />
        <Tile icon={Package} label="My pantry" onClick={() => setPantryOpen(true)} testId="list-pantry" />
        <Tile icon={SlidersHorizontal} label={editing ? 'Done editing' : 'Edit quantities'} on={editing} onClick={() => setEditing((e) => !e)} testId="list-edit" />
        <Tile icon={Eraser} label="Clear list" onClick={() => n && setClearing(true)} testId="list-clear" />
      </div>

      <div className="mt-3 flex gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-full bg-surface px-4" style={{ boxShadow: 'var(--shadow)' }}><Search size={16} className="text-dim" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find an item…" className="h-11 min-w-0 flex-1 bg-transparent text-[15px] outline-none" /></label>
        <button onClick={() => setAdding(true)} className="btn-primary !h-11 shrink-0 !px-4 text-[14px]" data-testid="grocery-add"><Plus size={17} /> Add item</button>
      </div>

      {shown.length === 0 ? (
        <div className="card mt-3 p-4 text-[14px] text-silver">
          {n ? (filter === 'needed' ? 'Nothing left to buy.' : 'Nothing here.') : 'No items yet. Add them yourself, bring in your Week Plan, or ask AI for suggestions (optional).'}
          {!n && <button onClick={() => nav(`/grocery?list=${list.id}&ai=1`)} className="btn-ghost mt-3 w-full !h-11 text-[14px]" data-testid="list-ai-empty"><Lightbulb size={16} /> Suggest items with AI (optional)</button>}
        </div>
      ) : grouped(shown).map((g) => {
        const Icon = SHELF_ICON[g.aisle];
        const isClosed = closed.includes(g.aisle);
        return (
          <section key={g.aisle} className="card mt-3 px-3" data-testid="grocery-shelf">
            <button onClick={() => setClosed((c) => (isClosed ? c.filter((x) => x !== g.aisle) : [...c, g.aisle]))} aria-expanded={!isClosed} className="flex w-full items-center gap-2.5 py-3 text-left">
              <Icon size={18} className="text-accent" /><span className="flex-1 text-[15px] font-bold">{g.aisle} ({g.items.length})</span><ChevronDown size={18} className={cx('text-dim transition', !isClosed && 'rotate-180')} />
            </button>
            {!isClosed && (
              <ul className="divide-y divide-line border-t border-line">
                {g.items.map((x) => {
                  const ev = everyday(x);
                  return (
                    <li key={x.id} className="flex items-center gap-3 py-2.5" data-testid="grocery-item">
                      <button onClick={() => { haptic(); patch(x.id, { bought: !x.bought }); }} role="checkbox" aria-checked={!!x.bought} aria-label={`Bought ${x.name}`} className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-md border-2', x.bought ? 'border-accent bg-accent text-black' : 'border-line')}>{x.bought && <Check size={14} strokeWidth={3} />}</button>
                      <button onClick={() => setDetail(x.id)} className="min-w-0 flex-1 text-left" data-testid="grocery-item-open">
                        <span className={cx('block truncate text-[15px] font-semibold', (x.bought || x.atHome) && 'text-silver line-through')}>{x.name}</span>
                        <span className="block truncate text-[12px] text-dim">{x.from?.length ? `${x.from[0]}${x.from.length > 1 ? ` +${x.from.length - 1} more` : ''}` : sourcesOf(x, list)[0]}</span>
                      </button>
                      {editing ? <QtyEdit item={x} onChange={(qty) => patch(x.id, { qty })} />
                        : x.atHome ? <span className="shrink-0 rounded-full bg-accent/15 px-2.5 py-1 text-[12px] font-semibold text-accent" data-testid="in-pantry">In pantry ✓</span>
                          : <span className="num shrink-0 text-right text-[13px]"><span className="block font-semibold">{ev ? ev.replace(/^about /, '') : fmtQty({ qty: toBuy(x), unit: x.unit })}</span><span className="block text-[11px] text-dim">{x.pantryQty ? `have ${fmtQty({ qty: x.pantryQty, unit: x.unit })}` : ev ? fmtQty({ qty: toBuy(x), unit: x.unit }) : ''}</span></span>}
                      <button onClick={() => setDetail(x.id)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-dim" aria-label={`${x.name} options`}><MoreHorizontal size={16} /></button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}

      <PlanFromList list={list} />

      <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-lg px-5 pb-[calc(env(safe-area-inset-bottom)+14px)] pt-3" style={{ background: 'linear-gradient(to top, var(--bg) 70%, transparent)' }}>
        <div className="grid grid-cols-3 gap-1 rounded-full bg-surface p-1" style={{ boxShadow: 'var(--shadow)' }} data-testid="list-filter">
          {([['all', `All items (${n})`], ['needed', `Needed (${left})`], ['bought', `Purchased (${got})`]] as const).map(([k, label]) => <button key={k} onClick={() => setFilter(k)} aria-pressed={filter === k} className={cx('h-10 rounded-full text-[13px] font-semibold', filter === k ? 'bg-accent text-black' : 'text-silver')} data-testid={`filter-${k}`}>{label}</button>)}
        </div>
      </div>

      <Sheet open={menu} onClose={() => setMenu(false)} title={list.name}>
        <div className="px-3 pb-2" data-testid="list-menu-sheet">
          <MenuItem icon={Pencil} label="Rename" onClick={() => { setMenu(false); setRenaming(true); }} />
          <MenuItem icon={CalendarDays} label="Change dates (daily, weekly, monthly…)" onClick={() => { setMenu(false); setDates(true); }} />
          <MenuItem icon={Lightbulb} label="Organise with AI (optional)" onClick={() => { setMenu(false); nav(`/grocery?list=${list.id}&ai=1`); }} testId="menu-ai" />
          <MenuItem icon={Copy} label="Make a copy" testId="menu-copy" onClick={() => { const c = copyList(list); save(c); setMenu(false); toast('Copy saved', { action: { label: 'Open', run: () => nav(`/grocery?list=${c.id}`) } }); }} />
          <MenuItem icon={Share2} label="Share" onClick={() => { setMenu(false); share(); }} />
          {list.status === 'active' ? <MenuItem icon={Check} label="Mark as completed" onClick={() => { setMenu(false); complete(); }} /> : <MenuItem icon={RotateCcw} label="Reopen" onClick={() => { save({ ...list, status: 'active' }); setMenu(false); }} />}
          {list.status !== 'archived' && <MenuItem icon={Archive} label="Archive" onClick={() => { save({ ...list, status: 'archived' }); setMenu(false); toast('Archived. Find it under Your saved lists'); onBack(); }} />}
          <MenuItem icon={Trash2} label="Delete list" danger testId="menu-delete" onClick={() => { if (confirm(`Delete “${list.name}”? This can’t be undone.`)) { remove(list.id); setMenu(false); toast('List deleted'); onBack(); } }} />
        </div>
      </Sheet>
      <Sheet open={clearing} onClose={() => setClearing(false)} title="Clear this list?">
        <div className="px-5">
          <p className="text-[14px] text-silver">All {n} items are removed from “{list.name}”. You can undo straight after.</p>
          <button onClick={clearAll} className="btn-primary mt-4 w-full !bg-danger" data-testid="clear-confirm">Clear list</button>
        </div>
      </Sheet>
      <DatesSheet open={dates} list={list} onClose={() => setDates(false)} onSave={(v) => {
        setDates(false);
        // A Week Plan list follows its dates: the ingredients for the new dates come in.
        if (list.source === 'planner' && v.from && v.to) { save({ ...list, ...v }); plannerList(v.from, v.to); } else save({ ...list, period: v.period, from: v.from, to: v.to });
        toast(v.from ? `Dates set: ${periodText(v)}` : 'Dates removed');
      }} />
      <ItemSheet list={list} id={detail} onClose={() => setDetail(null)} onPatch={patch} onRemove={(id) => { const before = list.items; set(list.items.filter((y) => y.id !== id)); setDetail(null); toast('Item removed', { action: { label: 'Undo', run: () => save({ ...useStore.getState().groceryLists.find((x) => x.id === list.id)!, items: before }) } }); }} />
      <AddItems open={adding} onClose={() => setAdding(false)} onAdd={(items) => { set(applyPantry(mergeItems(list.items, items), useStore.getState().pantry)); setAdding(false); toast(`Added ${items.length} item${items.length > 1 ? 's' : ''}`); }} />
      <PantrySheet open={pantryOpen} onClose={() => { setPantryOpen(false); set(applyPantry(list.items, useStore.getState().pantry)); }} />
    </div>
  );
}

function Tile({ icon: Icon, label, onClick, on, testId }: { icon: LucideIcon; label: string; onClick: () => void; on?: boolean; testId: string }) {
  return <button onClick={() => { haptic(); onClick(); }} className={cx('card flex flex-col items-center gap-1.5 px-1 py-3 text-center text-[12px] font-semibold leading-tight', on && 'ring-2 ring-accent')} data-testid={testId}><Icon size={19} className="text-accent" />{label}</button>;
}
function MenuItem({ icon: Icon, label, onClick, danger, testId }: { icon: LucideIcon; label: string; onClick: () => void; danger?: boolean; testId?: string }) {
  return <button onClick={onClick} className={cx('flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left text-[15px] font-semibold active:bg-raised', danger && 'text-danger')} data-testid={testId}><Icon size={18} />{label}</button>;
}

/** Change how long a list is for (or remove its dates). */
function DatesSheet({ open, list, onClose, onSave }: { open: boolean; list: GroceryList; onClose: () => void; onSave: (v: { period?: ListPeriod; from?: string; to?: string }) => void }) {
  const [v, setV] = useState<{ period?: ListPeriod; from?: string; to?: string }>({});
  useEffect(() => { if (open) setV(list.from ? { period: list.period ?? 'custom', from: list.from, to: list.to } : { period: 'week', ...periodRange('week', todayKey()) }); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Sheet open={open} onClose={onClose} title="List dates">
      <div className="px-5" data-testid="dates-sheet">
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
      <p className="mt-0.5 text-[13px] text-silver">Planned meals appear in your diary and count only when you confirm you ate them.</p>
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
        <div className="px-5" data-testid="plan-meals">
          <p className="text-[14px] text-silver">Pick the days for each meal. One serving goes on each day you pick, as a planned meal: it shows in your diary and counts only when you confirm you ate it.</p>
          {(list.meals ?? []).map((m, i) => {
            const p = pick[i] ?? { meal: slotFor(m.name), days: [] };
            const toggle = (d: string) => setPick((x) => ({ ...x, [i]: { ...p, days: p.days.includes(d) ? p.days.filter((y) => y !== d) : [...p.days, d] } }));
            return (
              <section key={i} className="mt-4 rounded-2xl bg-raised p-3.5" data-testid="plan-meal">
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{m.name}</span><span className="block text-[12px] text-silver">{p.days.length} day{p.days.length === 1 ? '' : 's'} picked</span></span>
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

function QtyEdit({ item, onChange }: { item: GroceryItem; onChange: (q: number) => void }) {
  const step = item.unit === 'g' || item.unit === 'ml' ? (item.qty >= 500 ? 100 : item.qty >= 100 ? 50 : 10) : item.unit === 'kg' || item.unit === 'L' ? 0.25 : item.unit === 'tsp' || item.unit === 'tbsp' || item.unit === 'cup' ? 0.5 : 1;
  return (
    <span className="flex shrink-0 items-center rounded-full bg-raised">
      <button onClick={() => onChange(Math.max(0, Math.round((item.qty - step) * 100) / 100))} className="grid h-8 w-7 place-items-center" aria-label={`Less ${item.name}`}><Minus size={13} /></button>
      <span className="num min-w-[3.4rem] text-center text-[13px] font-semibold">{fmtQty(item)}</span>
      <button onClick={() => onChange(Math.round((item.qty + step) * 100) / 100)} className="grid h-8 w-7 place-items-center" aria-label={`More ${item.name}`}><Plus size={13} /></button>
    </span>
  );
}

/** Counted in pieces, packs, tins or bunches by default when added by hand. */
const BY_UNIT: [RegExp, GroceryUnit][] = [
  [/^(eggs?|bananas?|apples?|oranges?|lemons?|limes?|avocados?|mangoes|plantains?|onions?|garlic|bell peppers?|cucumbers?|cabbage|lettuce|pineapple|watermelon)$/i, 'pcs'],
  [/^(bread|tortillas|stock cubes|tea|coffee|pasta|noodles)$/i, 'pack'], [/^(tuna, canned|sardines, canned|tomatoes, canned|beans, canned|chickpeas, canned)$/i, 'tin'],
  [/^(spinach|basil|coriander|parsley|spring onions|mint)$/i, 'bunch'], [/^(milk|soy milk|oat milk|olive oil|vegetable oil|soy sauce|vinegar)$/i, 'bottle'], [/^(honey|peanut butter|jam|mustard)$/i, 'jar'],
];

/** Common ingredients to browse, by shelf. Picking one adds it by name; amounts are up to the person. */
const BROWSE: Record<string, string[]> = {
  Vegetables: ['Tomatoes', 'Onions', 'Spinach', 'Carrots', 'Bell peppers', 'Broccoli', 'Cabbage', 'Cucumber', 'Lettuce', 'Garlic', 'Ginger', 'Potatoes', 'Sweet potatoes', 'Mushrooms', 'Courgettes', 'Green beans', 'Okra'],
  Fruits: ['Bananas', 'Apples', 'Oranges', 'Lemons', 'Avocados', 'Berries', 'Grapes', 'Mangoes', 'Pineapple', 'Watermelon', 'Plantains'],
  'Meat & poultry': ['Chicken breast', 'Chicken thighs', 'Whole chicken', 'Beef mince', 'Beef steak', 'Turkey mince', 'Lamb', 'Goat meat'],
  'Fish & seafood': ['Salmon', 'Tuna, canned', 'Cod', 'Tilapia', 'Mackerel', 'Sardines, canned', 'Prawns'],
  'Grains & cereals': ['Rice', 'Oats', 'Pasta', 'Bread', 'Quinoa', 'Couscous', 'Flour', 'Tortillas', 'Noodles'],
  'Dairy & alternatives': ['Milk', 'Greek yogurt', 'Eggs', 'Cheddar cheese', 'Cottage cheese', 'Butter', 'Soy milk', 'Oat milk'],
  'Spices & herbs': ['Salt', 'Black pepper', 'Curry powder', 'Thyme', 'Paprika', 'Cumin', 'Turmeric', 'Chilli flakes', 'Oregano', 'Basil', 'Bay leaves', 'Cinnamon'],
  'Oils & sauces': ['Olive oil', 'Vegetable oil', 'Soy sauce', 'Tomato paste', 'Vinegar', 'Mustard', 'Hot sauce'],
  'Nuts & seeds': ['Almonds', 'Peanuts', 'Peanut butter', 'Cashews', 'Walnuts', 'Chia seeds', 'Sesame seeds'],
  'Legumes & beans': ['Lentils', 'Chickpeas', 'Black beans', 'Kidney beans', 'Black-eyed beans', 'Tofu', 'Edamame'],
  Other: ['Stock cubes', 'Honey', 'Sugar', 'Baking powder', 'Coffee', 'Tea'],
};

/** Add items: search Nutivili's database (autocomplete), things you often buy, browse, or type your own; with amount and unit. */
function AddItems({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (items: GroceryItem[]) => void }) {
  const { db } = useFoodDb();
  const pantry = useStore((s) => s.pantry);
  const lists = useStore((s) => s.groceryLists);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<{ name: string; qty: string; unit: GroceryUnit; via?: 'db' | 'typed' }[]>([]);
  const [cat, setCat] = useState<string | null>(null);
  useEffect(() => { if (open) { setQ(''); setPicked([]); setCat(null); } }, [open]);
  const custom = useStore((s) => s.customFoods);
  const results = useMemo(() => (db && q.trim().length > 1 ? searchFoods(q, { limit: 12, custom: custom.filter((c) => !c.archived) }) : []), [db, q, custom]);
  const often = useMemo(() => frequentItems(lists), [lists]);
  const oftenMatch = q.trim().length > 0 ? often.filter((n) => n.toLowerCase().includes(q.trim().toLowerCase())) : [];
  const names = [...new Set([...oftenMatch, ...results.map((f) => splitName(f.name).title)])];
  const inPantry = (n: string) => pantry.find((p) => p.name.toLowerCase() === n.toLowerCase() || n.toLowerCase().startsWith(p.name.toLowerCase()));
  const toggle = (n: string, via?: 'db' | 'typed') => setPicked((p) => (p.some((x) => x.name === n) ? p.filter((x) => x.name !== n) : [...p, { name: n, qty: '', unit: BY_UNIT.find(([re]) => re.test(n))?.[1] ?? 'g', via }]));
  const chip = (n: string, via?: 'db' | 'typed') => <button key={n} onClick={() => toggle(n, via)} aria-pressed={picked.some((x) => x.name === n)} className={cx('chip !h-10 text-[14px]', picked.some((x) => x.name === n) && 'chip-on')} data-testid="add-suggestion">{picked.some((x) => x.name === n) ? <Check size={14} /> : <Plus size={14} />} {n}</button>;
  const typed = q.trim().replace(/^./, (c) => c.toUpperCase());
  return (
    <Sheet open={open} onClose={onClose} title="Add items">
      <div className="px-5" data-testid="grocery-search">
        <form onSubmit={(e) => { e.preventDefault(); if (typed && !picked.some((x) => x.name === typed)) { toggle(typed, names.includes(typed) ? 'db' : 'typed'); setQ(''); } }}>
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type an item, e.g. rice, eggs, milk" className="field" aria-label="Search foods and ingredients" data-testid="add-input" />
        </form>
        {q.trim().length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {names.slice(0, 14).map((n) => chip(n, 'db'))}
            {typed && !names.some((n) => n.toLowerCase() === typed.toLowerCase()) && <button onClick={() => { toggle(typed, 'typed'); setQ(''); }} className="chip !h-10 text-[14px]" data-testid="add-typed"><Plus size={14} /> Add “{q.trim()}”</button>}
          </div>
        )}
        {q.trim().length === 0 && (
          <>
            {often.length > 0 && <div className="mt-3" data-testid="add-often"><p className="text-[13px] font-semibold text-silver">You often buy</p><div className="mt-2 flex flex-wrap gap-2">{often.map((n) => chip(n))}</div></div>}
            <div className="mt-3" data-testid="grocery-browse">
              <p className="text-[13px] font-semibold text-silver">Or browse</p>
              <div className="no-scrollbar -mx-5 mt-2 flex gap-2 overflow-x-auto px-5">
                {Object.keys(BROWSE).map((c) => <button key={c} onClick={() => setCat(cat === c ? null : c)} aria-pressed={cat === c} className={cx('chip !h-9 shrink-0 text-[13px]', cat === c && 'chip-on')} data-testid={`browse-${c}`}>{c}</button>)}
              </div>
              {cat && <div className="mt-3 flex flex-wrap gap-2">{BROWSE[cat].map((n) => chip(n))}</div>}
            </div>
          </>
        )}
        {picked.length > 0 && (
          <ul className="mt-4 space-y-2" data-testid="add-picked">
            {picked.map((p, i) => {
              const have = inPantry(p.name);
              return (
                <li key={p.name} className="rounded-2xl bg-raised px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{p.name}</span>
                    <input inputMode="decimal" value={p.qty} onChange={(e) => setPicked((x) => x.map((y, j) => (j === i ? { ...y, qty: e.target.value.replace(/[^\d.]/g, '') } : y)))} placeholder="Amount" className="field !h-9 !w-20 !py-0 text-center text-[14px]" aria-label={`Amount of ${p.name}`} />
                    <select value={p.unit} onChange={(e) => setPicked((x) => x.map((y, j) => (j === i ? { ...y, unit: e.target.value as GroceryUnit } : y)))} className="field !h-9 !w-auto !py-0 text-[14px]" aria-label={`Unit for ${p.name}`}>
                      {UNITS.map((u) => <option key={u} value={u}>{UNIT_LABEL[u]}</option>)}
                    </select>
                    <button onClick={() => setPicked((x) => x.filter((_, j) => j !== i))} className="grid h-8 w-8 place-items-center rounded-full text-dim" aria-label={`Remove ${p.name}`}><Trash2 size={14} /></button>
                  </div>
                  {have && <p className="mt-1 text-[12px] text-accent">In your pantry{have.qty ? ` (${fmtQty({ qty: have.qty, unit: have.unit ?? 'g' })})` : ''}: we’ll only list what’s missing.</p>}
                </li>
              );
            })}
          </ul>
        )}
        <button disabled={!picked.length} onClick={() => onAdd(picked.map((p) => { const n = Number(p.qty) || 0; return makeItem(p.name, n || (p.unit === 'g' || p.unit === 'ml' ? 0 : 1), p.unit, { manual: true, ...(p.via && { via: p.via }) }); }))} className="btn-primary mt-4 w-full" data-testid="grocery-add-confirm">{picked.length ? `Add ${picked.length} to list` : 'Pick or type items above'}</button>
      </div>
    </Sheet>
  );
}

/** What's already at home (optionally how much): marked on every list so it isn't bought twice. */
function PantrySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pantry = useStore((s) => s.pantry);
  const setPantry = useStore((s) => s.setPantry);
  const [v, setV] = useState('');
  const [qty, setQty] = useState('');
  const [unit, setUnit] = useState<GroceryUnit>('g');
  const add = () => {
    const n = v.trim(); if (!n) return;
    const amount = Number(qty) > 0 ? { qty: Number(qty), unit } : {};
    const cur = pantry.find((p) => p.name.toLowerCase() === n.toLowerCase());
    setPantry(cur ? pantry.map((p) => (p.id === cur.id ? { ...p, ...amount, updatedAt: Date.now() } : p)) : [...pantry, { id: crypto.randomUUID(), name: n.replace(/^./, (c) => c.toUpperCase()), updatedAt: Date.now(), ...amount }]);
    setV(''); setQty('');
  };
  return (
    <Sheet open={open} onClose={onClose} title="My pantry">
      <div className="px-5" data-testid="pantry">
        <p className="text-[13px] text-silver">Things you already have. They’re marked “In pantry” on your lists. Add an amount and we’ll only list what’s missing.</p>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <input value={v} onChange={(e) => setV(e.target.value)} placeholder="e.g. Rice, olive oil" className="field min-w-0 flex-1" aria-label="Add to pantry" />
          <input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d.]/g, ''))} placeholder="Amount" className="field !w-20 text-center" aria-label="Amount at home" />
          <select value={unit} onChange={(e) => setUnit(e.target.value as GroceryUnit)} className="field !w-auto !px-2" aria-label="Unit">{UNITS.map((u) => <option key={u} value={u}>{u === 'pcs' ? 'pcs' : UNIT_LABEL[u]}</option>)}</select>
          <button className="btn-primary !h-14 !px-4">Add</button>
        </form>
        {pantry.length === 0 ? <p className="mt-4 text-[14px] text-dim">Nothing in your pantry yet.</p> : (
          <div className="mt-4 flex flex-wrap gap-2">{pantry.map((p) => <button key={p.id} onClick={() => setPantry(pantry.filter((x) => x.id !== p.id))} className="chip !h-10 text-[14px]" aria-label={`Remove ${p.name} from pantry`}>{p.name}{p.qty ? ` · ${fmtQty({ qty: p.qty, unit: p.unit ?? 'g' })}` : ''} <Trash2 size={13} /></button>)}</div>
        )}
      </div>
    </Sheet>
  );
}

/** Pick several recipes (yours and saved ones), set servings, and combine their ingredients. */
function RecipePicker({ open, onClose, onDone, onMore }: { open: boolean; onClose: () => void; onDone: (items: GroceryItem[], names: string[]) => void; onMore: () => void }) {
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
        {options.length === 0 ? <p className="text-[14px] text-silver">No recipes of your own yet. <Link to="/recipes" className="font-semibold text-accent">Explore recipes</Link> or create your own, then come back.</p> : (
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
        <button onClick={onMore} className="mt-3 flex w-full items-center gap-2 rounded-2xl bg-raised px-3 py-3 text-left text-[14px] font-semibold" data-testid="recipes-more"><Search size={16} className="text-accent" /> Pick meals from 12,000+ recipes <ChevronRight size={16} className="ml-auto text-dim" /></button>
        <button disabled={!chosen.length} onClick={() => {
          let items: GroceryItem[] = [];
          for (const o of chosen) { const f = serv[o.id] / o.base; items = mergeItems(items, o.items.map((i) => makeItem(i.name, i.grams * f, 'g', { from: [o.name] }))); }
          onDone(items, chosen.map((o) => o.name));
        }} className="btn-primary mt-4 w-full" data-testid="recipes-make-list">{chosen.length ? `Make a list from ${chosen.length} recipe${chosen.length > 1 ? 's' : ''}` : 'Choose recipes above'}</button>
      </div>
    </Sheet>
  );
}

/** "Save your shopping list": an editable name and how long it's for. */
function SaveListSheet({ pending, onClose, onSave }: { pending: { name: string; items: GroceryItem[]; extra: Partial<GroceryList> } | null; onClose: () => void; onSave: (name: string, p: { period?: ListPeriod; from?: string; to?: string }) => void }) {
  const [name, setName] = useState('');
  const [p, setP] = useState<{ period?: ListPeriod; from?: string; to?: string }>({});
  useEffect(() => { if (pending) { setName(pending.name); setP(pending.extra.from ? { period: pending.extra.period ?? 'custom', from: pending.extra.from, to: pending.extra.to } : { period: 'week', ...periodRange('week', todayKey()) }); } }, [pending]);
  const n = pending?.items.length ?? 0;
  return (
    <Sheet open={!!pending} onClose={onClose} title="Save your shopping list">
      <form className="px-5" data-testid="save-list" onSubmit={(e) => { e.preventDefault(); onSave(name.trim() || 'Shopping list', p); }}>
        <label className="block text-[14px] font-semibold">List name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="field mt-1.5" data-testid="save-list-name" />
        </label>
        <p className="mb-1.5 mt-4 text-[14px] font-semibold">How long is it for? <span className="font-normal text-dim">(optional)</span></p>
        <PeriodPicker value={p} onChange={setP} optional />
        <p className="mt-4 text-[13px] text-silver">Created on {formatDay(todayKey(), { day: 'numeric', month: 'long', year: 'numeric' })} · {n ? `${n} ingredient${n === 1 ? '' : 's'}` : 'empty list: add items next'}</p>
        {pending?.extra.madeFrom?.length ? <p className="mt-1 text-[13px] text-silver">From: {pending.extra.madeFrom.join(', ')}</p> : null}
        <button className="btn-primary mt-5 w-full" data-testid="save-list-confirm">Save to Grocery List</button>
      </form>
    </Sheet>
  );
}

/** One item: rename it, change amount, unit and shelf, see where it's from, mark it, or remove it. */
function ItemSheet({ list, id, onClose, onPatch, onRemove }: { list: GroceryList; id: string | null; onClose: () => void; onPatch: (id: string, p: Partial<GroceryItem>) => void; onRemove: (id: string) => void }) {
  const x = list.items.find((i) => i.id === id);
  const setPantry = useStore((s) => s.setPantry);
  const [nm, setNm] = useState('');
  useEffect(() => { if (x) setNm(x.name); }, [x?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const ev = x ? everyday(x) : null;
  const row = (k: string, v: ReactNode) => <div className="flex items-center justify-between gap-3 py-2.5"><span className="text-[14px] text-silver">{k}</span><span className="text-right text-[14px] font-semibold">{v}</span></div>;
  return (
    <Sheet open={!!x} onClose={() => { if (x && nm.trim() && nm.trim() !== x.name) onPatch(x.id, { name: nm.trim() }); onClose(); }} title={x?.name ?? ''}>
      {x && (
        <div className="px-5" data-testid="item-sheet">
          <label className="block text-[13px] font-semibold text-silver">Name
            <input value={nm} onChange={(e) => setNm(e.target.value)} onBlur={() => nm.trim() && nm.trim() !== x.name && onPatch(x.id, { name: nm.trim() })} maxLength={60} className="field mt-1 !h-11" data-testid="item-name" />
          </label>
          <div className="mt-3 divide-y divide-line rounded-2xl bg-raised px-4">
            {row('Amount', (
              <span className="flex items-center gap-2"><QtyEdit item={x} onChange={(qty) => onPatch(x.id, { qty })} />
                <select value={x.unit} onChange={(e) => onPatch(x.id, { unit: e.target.value as GroceryUnit })} className="field !h-8 !w-auto !px-2 !py-0 text-[13px]" aria-label="Unit" data-testid="item-unit">{UNITS.map((u) => <option key={u} value={u}>{UNIT_LABEL[u]}</option>)}</select></span>
            ))}
            {row('Category', <select value={x.aisle} onChange={(e) => onPatch(x.id, { aisle: e.target.value as Aisle })} className="field !h-8 !w-auto !px-2 !py-0 text-[13px]" aria-label="Category" data-testid="item-aisle">{AISLE_ORDER.map((a) => <option key={a} value={a}>{a}</option>)}</select>)}
            {ev && row('In the shop', ev)}
            {x.pantryQty ? row('At home', `${fmtQty({ qty: x.pantryQty, unit: x.unit })} · buy ${fmtQty({ qty: toBuy(x), unit: x.unit })}`) : null}
          </div>
          <p className="mt-4 text-[14px] font-semibold">Where it’s from</p>
          <ul className="mt-1.5 space-y-1.5" data-testid="item-sources">{sourcesOf(x, list).map((s) => <li key={s} className="rounded-xl bg-raised px-3 py-2 text-[14px]">{s}</li>)}</ul>
          {!x.manual && x.from && x.from.length > 1 && <p className="mt-2 text-[12px] text-dim">Amounts for all {x.from.length} meals are added together.</p>}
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
