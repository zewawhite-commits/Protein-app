import { useState } from 'react';
import { ArrowUpDown, Check, Info, SlidersHorizontal, X } from 'lucide-react';
import { Sheet, cx } from '@/components/ui';
import { haptic } from '@/components/fx';
import { fitsDiet } from '@/lib/goals';
import { hasCoreNutrition } from '@/lib/foods';
import { groupOf, type FoodGroup } from '@/lib/units';
import type { Food } from '@/lib/types';
import type { FoodDb } from '@/lib/foods';

/**
 * Food search filters, kept in one bottom sheet instead of a long row of chips.
 * Every option tests the food's own record (preparation state, name, category, source, nutrients):
 * nothing is guessed, and an option only shows when some current result has it.
 */

type Opt = { value: string; label: string; test: (f: Food) => boolean };

export const PREP: Opt[] = [
  { value: 'raw', label: 'Raw', test: (f) => f.state === 'raw' },
  { value: 'cooked', label: 'Cooked', test: (f) => f.state === 'cooked' },
  { value: 'boiled', label: 'Boiled', test: (f) => /\bboil|\bpoach|\bsimmer/i.test(f.name) },
  { value: 'fried', label: 'Fried', test: (f) => /\bfried\b|\bfry\b|\bsaut[ée]/i.test(f.name) },
  { value: 'grilled', label: 'Grilled', test: (f) => /^(?!.*\bfried\b).*(\bgrill|\bbroiled\b|\bbarbecue|\bbbq\b)/i.test(f.name) },
  { value: 'roasted', label: 'Roasted', test: (f) => /\broast/i.test(f.name) },
  { value: 'steamed', label: 'Steamed', test: (f) => /\bsteam/i.test(f.name) },
  { value: 'baked', label: 'Baked', test: (f) => /\bbake/i.test(f.name) },
  { value: 'dried', label: 'Dried', test: (f) => f.state === 'dry' || /\bdried\b|\bdehydrated\b/i.test(f.name) },
  { value: 'canned', label: 'Canned', test: (f) => /\bcanned\b|\btinned\b/i.test(f.name) },
  { value: 'frozen', label: 'Frozen', test: (f) => /\bfrozen\b/i.test(f.name) },
];

const CATS: [string, string, FoodGroup[]][] = [
  ['fruit', 'Fruits', ['fruit']],
  ['veg', 'Vegetables', ['vegetables', 'salads']],
  ['tubers', 'Roots & tubers', ['tubers']],
  ['meat', 'Meat', ['meat']],
  ['poultry', 'Poultry', ['poultry']],
  ['seafood', 'Fish & seafood', ['fish', 'seafood']],
  ['eggs', 'Eggs', ['eggs']],
  ['dairy', 'Dairy', ['dairy']],
  ['grains', 'Grains & rice', ['rice_grains', 'cereals']],
  ['pasta', 'Pasta & noodles', ['pasta']],
  ['legumes', 'Beans & legumes', ['beans']],
  ['nuts', 'Nuts & seeds', ['nuts']],
  ['bakery', 'Bread & bakery', ['bread']],
  ['oils', 'Oils & fats', ['oils']],
  ['sauces', 'Sauces & seasonings', ['sauces', 'spreads']],
  ['soups', 'Soups & stews', ['soups']],
  ['dishes', 'Meals & dishes', ['mixed']],
  ['snacks', 'Snacks & sweets', ['snacks', 'desserts']],
  ['drinks', 'Drinks', ['beverages']],
  ['protein', 'Protein powders', ['protein_powder']],
];
export const CATEGORY: Opt[] = CATS.map(([value, label, groups]) => ({ value, label, test: (f) => groups.includes(groupOf(f)) }));

const BRANDED = new Set(['off', 'usda-branded']);
const restaurant = (f: Food) => /restaurant|fast food/i.test(f.category ?? '');
export const SOURCE: Opt[] = [
  { value: 'generic', label: 'Generic foods', test: (f) => !BRANDED.has(f.source) && f.source !== 'recipe' && f.source !== 'custom' && !restaurant(f) && !f.label },
  { value: 'branded', label: 'Branded products', test: (f) => BRANDED.has(f.source) || !!f.label },
  { value: 'restaurant', label: 'Restaurant foods', test: restaurant },
  { value: 'recipe', label: 'Dishes & recipes', test: (f) => f.source === 'recipe' },
  { value: 'mine', label: 'My foods', test: (f) => f.source === 'custom' },
];

export type Diet = 'all' | 'vegetarian' | 'vegan';
export type SortBy = 'relevance' | 'az' | 'protein' | 'kcal';
export const SORTS: [SortBy, string][] = [['relevance', 'Relevance'], ['az', 'Alphabetical'], ['protein', 'Highest protein'], ['kcal', 'Lowest calories']];

export interface Filters { prep: string[]; cat: string[]; src: string[]; complete: boolean }
export const NO_FILTERS: Filters = { prep: [], cat: [], src: [], complete: false };
export const filterCount = (f: Filters) => f.prep.length + f.cat.length + f.src.length + (f.complete ? 1 : 0);

const passes = (opts: Opt[], picked: string[], food: Food) => !picked.length || opts.some((o) => picked.includes(o.value) && o.test(food));

/** Within a group any ticked option matches; across groups every group must match. */
export function applyFilters(list: Food[], f: Filters): Food[] {
  if (!filterCount(f)) return list;
  return list.filter((food) => (!f.complete || hasCoreNutrition(food)) && passes(PREP, f.prep, food) && passes(CATEGORY, f.cat, food) && passes(SOURCE, f.src, food));
}

export function applySort(list: Food[], by: SortBy): Food[] {
  if (by === 'relevance') return list;
  const out = [...list];
  if (by === 'az') out.sort((a, b) => a.name.localeCompare(b.name));
  // Unknown values go last: a missing number is never treated as 0.
  if (by === 'protein') out.sort((a, b) => b.per100.protein - a.per100.protein);
  if (by === 'kcal') out.sort((a, b) => (a.per100.kcal ?? Infinity) - (b.per100.kcal ?? Infinity));
  return out;
}

export const labelOf = (v: string) => [...PREP, ...CATEGORY, ...SOURCE].find((o) => o.value === v)?.label ?? v;

/** The row under the search box: All foods · Filter · Sort, then the active filters (tap one to remove it). */
export function FilterBar({ pool, filters, setFilters, diet, setDiet, sort, setSort }: {
  pool: Food[]; filters: Filters; setFilters: (f: Filters) => void; diet: Diet; setDiet: (d: Diet) => void; sort: SortBy; setSort: (s: SortBy) => void;
}) {
  const [open, setOpen] = useState<'filter' | 'sort' | null>(null);
  const n = filterCount(filters) + (diet !== 'all' ? 1 : 0);
  const active: [string, () => void][] = [
    ...filters.prep.map((v) => [labelOf(v), () => setFilters({ ...filters, prep: filters.prep.filter((x) => x !== v) })] as [string, () => void]),
    ...filters.cat.map((v) => [labelOf(v), () => setFilters({ ...filters, cat: filters.cat.filter((x) => x !== v) })] as [string, () => void]),
    ...filters.src.map((v) => [labelOf(v), () => setFilters({ ...filters, src: filters.src.filter((x) => x !== v) })] as [string, () => void]),
    ...(diet !== 'all' ? [[diet === 'vegan' ? 'Vegan' : 'Vegetarian', () => setDiet('all')] as [string, () => void]] : []),
    ...(filters.complete ? [['Complete nutrition', () => setFilters({ ...filters, complete: false })] as [string, () => void]] : []),
  ];
  return (
    <>
      <div className="flex items-center gap-2" data-testid="filter-bar">
        <button onClick={() => { haptic(); setFilters(NO_FILTERS); setDiet('all'); }} className={cx('chip shrink-0', n === 0 && 'chip-on')} aria-pressed={n === 0} data-testid="filter-all">All foods</button>
        <button onClick={() => { haptic(); setOpen('filter'); }} className={cx('chip shrink-0', n > 0 && '!bg-accent/10 !text-accent')} data-testid="filter-open">
          <SlidersHorizontal size={15} /> Filter{n > 0 && <span className="num ml-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-bold text-on-primary">{n}</span>}
        </button>
        <button onClick={() => { haptic(); setOpen('sort'); }} className={cx('chip shrink-0', sort !== 'relevance' && '!bg-accent/10 !text-accent')} data-testid="sort-open">
          <ArrowUpDown size={15} /> {sort === 'relevance' ? 'Sort' : SORTS.find(([v]) => v === sort)?.[1]}
        </button>
      </div>
      {active.length > 0 && (
        <div className="-mx-5 mt-2 flex gap-1.5 overflow-x-auto px-5 no-scrollbar" data-testid="active-filters">
          {active.map(([l, off]) => (
            <button key={l} onClick={() => { haptic(); off(); }} className="flex h-8 shrink-0 items-center gap-1 rounded-full bg-raised px-3 text-[13px] font-semibold" aria-label={`Remove filter ${l}`}>{l} <X size={13} strokeWidth={2.6} /></button>
          ))}
        </div>
      )}
      <FilterSheet open={open === 'filter'} onClose={() => setOpen(null)} pool={pool} filters={filters} setFilters={setFilters} diet={diet} setDiet={setDiet} />
      <Sheet open={open === 'sort'} onClose={() => setOpen(null)} title="Sort results">
        <div className="px-5 pb-2" role="radiogroup" aria-label="Sort by" data-testid="sort-sheet">
          {SORTS.map(([v, l]) => (
            <button key={v} role="radio" aria-checked={sort === v} onClick={() => { haptic(); setSort(v); setOpen(null); }} className="flex w-full items-center justify-between border-b border-line py-4 text-left text-[16px] font-semibold last:border-0">
              {l}{sort === v && <Check size={19} className="text-accent" strokeWidth={2.6} />}
            </button>
          ))}
        </div>
      </Sheet>
    </>
  );
}

function FilterSheet({ open, onClose, pool, filters, setFilters, diet, setDiet }: {
  open: boolean; onClose: () => void; pool: Food[]; filters: Filters; setFilters: (f: Filters) => void; diet: Diet; setDiet: (d: Diet) => void;
}) {
  // Options only appear when some current result has them, so no filter can promise foods that aren't there.
  const has = (o: Opt) => pool.some(o.test);
  const toggle = (key: 'prep' | 'cat' | 'src', v: string) => { haptic(); const cur = filters[key]; setFilters({ ...filters, [key]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] }); };
  const group = (title: string, key: 'prep' | 'cat' | 'src', opts: Opt[]) => {
    const shown = opts.filter((o) => has(o) || filters[key].includes(o.value));
    if (!shown.length) return null;
    return (
      <section className="mb-5" data-testid={`filter-group-${key}`}>
        <h3 className="mb-2 text-[14px] font-bold text-silver">{title}</h3>
        <div className="flex flex-wrap gap-2">
          {shown.map((o) => { const on = filters[key].includes(o.value); return <button key={o.value} onClick={() => toggle(key, o.value)} aria-pressed={on} className={cx('chip !h-10 text-[14px]', on && 'chip-on')}>{o.label}</button>; })}
        </div>
      </section>
    );
  };
  const total = filterCount(filters) + (diet !== 'all' ? 1 : 0);
  const matches = applyFilters(pool, filters).filter((f) => diet === 'all' || fitsDiet(f, diet)).length;
  return (
    <Sheet open={open} onClose={onClose} title="Filter foods">
      <div className="px-5" data-testid="filter-sheet">
        {group('Preparation', 'prep', PREP)}
        {group('Food category', 'cat', CATEGORY)}
        <section className="mb-5" data-testid="filter-group-diet">
          <h3 className="mb-2 text-[14px] font-bold text-silver">Dietary</h3>
          <div className="flex flex-wrap gap-2">
            {(['vegetarian', 'vegan'] as const).map((d) => <button key={d} onClick={() => { haptic(); setDiet(diet === d ? 'all' : d); }} aria-pressed={diet === d} className={cx('chip !h-10 text-[14px]', diet === d && 'chip-on')}>{d === 'vegan' ? 'Vegan' : 'Vegetarian'}</button>)}
            <button onClick={() => { haptic(); setFilters({ ...filters, complete: !filters.complete }); }} aria-pressed={filters.complete} className={cx('chip !h-10 text-[14px]', filters.complete && 'chip-on')}>Complete nutrition only</button>
          </div>
        </section>
        {group('Food source', 'src', SOURCE)}
        <div className="sticky bottom-0 -mx-5 flex gap-2 bg-bg/95 px-5 pb-1 pt-3 backdrop-blur-xl">
          <button onClick={() => { haptic(); setFilters(NO_FILTERS); setDiet('all'); }} disabled={!total} className="btn-ghost !h-12 flex-1 text-[15px] disabled:opacity-40" data-testid="filter-clear">Clear all</button>
          <button onClick={onClose} className="btn-primary !h-12 flex-[1.6] text-[15px]" data-testid="filter-apply">Show {matches.toLocaleString()} result{matches === 1 ? '' : 's'}</button>
        </div>
      </div>
    </Sheet>
  );
}

/** A small link that opens the list of food composition tables behind the search. */
export function AboutFoodData({ db }: { db: FoodDb }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="mx-auto mt-6 flex items-center gap-1.5 text-[13px] font-semibold text-silver" data-testid="about-food-data"><Info size={14} /> About our food data</button>
      <Sheet open={open} onClose={() => setOpen(false)} title="About our food data">
        <div className="space-y-3 px-5 pb-2 text-[14px]">
          <p className="text-silver">{db.foods.length.toLocaleString()} foods are built into the app and work offline. “Search for more foods” also looks up packaged, branded and restaurant products from USDA FoodData Central and Open Food Facts.</p>
          {db.sources.map((s) => (
            <div key={s.name} className="rounded-2xl bg-surface p-3.5" style={{ boxShadow: 'var(--shadow)' }}>
              <p className="font-bold">{s.name}</p>
              <p className="mt-0.5 text-[12.5px] text-silver">{s.release ? `Release ${s.release} · ` : ''}{s.citation}</p>
            </div>
          ))}
        </div>
      </Sheet>
    </>
  );
}
