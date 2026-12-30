import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Apple, ChefHat, ChevronDown, Package, ScanBarcode, Soup } from 'lucide-react';
import { DISH_TYPES, KIND_NAME, SIMPLE_GROUPS, type FoodKind } from '@/lib/foodKind';
import { resolve } from '@/lib/searchOrder';
import type { Food } from '@/lib/types';
import { FoodVisual } from './FoodIcon';
import { WorldFoods } from './WorldFoods';
import { haptic } from './fx';
import { cx } from './ui';

const ICON = { simple: Apple, dish: Soup, brand: Package };
const HINT: Record<FoodKind, string> = { simple: 'Fruit, meat, rice, eggs', dish: 'From around the world', brand: 'Packets, drinks, snacks' };

/** The four ways in: a simple food, a dish, a product, or a meal of your own. */
export function CategoryCards({ onKind, mealUrl }: { onKind: (k: FoodKind) => void; mealUrl: string }) {
  const cls = 'card flex min-h-[104px] flex-col items-start justify-between gap-2 p-4 text-left transition active:scale-[.98]';
  const body = (Icon: typeof Apple, title: string, hint: string) => (
    <><span className="grid h-10 w-10 place-items-center rounded-full bg-accent/10 text-accent"><Icon size={20} /></span>
      <span><span className="block text-[16px] font-bold leading-tight">{title}</span><span className="mt-0.5 block text-[13px] leading-tight text-silver">{hint}</span></span></>
  );
  return (
    <div className="mb-5 grid grid-cols-2 gap-3" role="group" aria-label="Food categories" data-testid="food-categories">
      {(['simple', 'dish', 'brand'] as const).map((k) => <button key={k} onClick={() => { haptic(); onKind(k); }} className={cls} data-testid={`kind-${k}`}>{body(ICON[k], KIND_NAME[k], HINT[k])}</button>)}
      <Link to={mealUrl} onClick={() => haptic()} className={cls} data-testid="kind-create">{body(ChefHat, 'Create your own meal', 'Mix any foods and save it')}</Link>
    </div>
  );
}

/** Simple foods, one group open at a time, each with its everyday foods. */
export function SimpleFoods({ row }: { row: (food: Food, label: string) => React.ReactNode }) {
  const [open, setOpen] = useState('fruit');
  const foods = useMemo(() => (SIMPLE_GROUPS.find((g) => g.id === open)?.foods ?? []).map((n) => ({ label: n.split('=')[0], food: resolve(n)?.food })).filter((x): x is { label: string; food: Food } => !!x.food), [open]);
  return (
    <div className="card divide-y divide-line px-4" data-testid="simple-foods">
      {SIMPLE_GROUPS.map((g) => (
        <section key={g.id}>
          <button onClick={() => { haptic(); setOpen((o) => (o === g.id ? '' : g.id)); }} aria-expanded={open === g.id} className="flex min-h-14 w-full items-center gap-3 py-2 text-left">
            <FoodVisual name={g.foods[0].split('=')[0]} size={38} />
            <span className="flex-1 text-[16px] font-semibold">{g.label}</span>
            <ChevronDown size={18} className={cx('text-silver transition', open === g.id && 'rotate-180')} />
          </button>
          {open === g.id && <div className="-mx-2 pb-3">{foods.map((x) => <div key={x.label}>{row(x.food, x.label)}</div>)}</div>}
        </section>
      ))}
    </div>
  );
}

const Tiles = ({ items, onSearch }: { items: [string, string][]; onSearch: (q: string) => void }) => (
  <div className="grid grid-cols-2 gap-2.5">
    {items.map(([label, q]) => <button key={label} onClick={() => { haptic(); onSearch(q); }} className="card min-h-12 px-4 py-3.5 text-left text-[15px] font-semibold transition active:scale-[.98]">{label}</button>)}
  </div>
);

/** Dishes: a few from different countries, then the kinds of dish. */
export function DishPicks({ onSearch }: { onSearch: (q: string) => void }) {
  return <section data-testid="dish-picks"><WorldFoods onSearch={onSearch} /><Tiles items={DISH_TYPES} onSearch={onSearch} /></section>;
}

const PACKS: [string, string][] = [
  ['Breakfast cereal', 'cereal'], ['Protein bars', 'protein bar'], ['Protein powder', 'whey protein'], ['Yogurt', 'yogurt'], ['Milk', 'milk'], ['Plant milk', 'oat milk'], ['Cheese', 'cheese'], ['Bread', 'bread'],
  ['Chocolate', 'chocolate'], ['Biscuits and cookies', 'cookies'], ['Crisps and chips', 'potato chips'], ['Soft drinks', 'soda'], ['Juice', 'juice'], ['Instant noodles', 'instant noodles'],
  ['Ready meals', 'ready meal'], ['Frozen pizza', 'frozen pizza'], ['Frozen foods', 'frozen'], ['Ice cream', 'ice cream'], ['Soup', 'soup'], ['Sauces', 'sauce'],
];
/** Products before anything is typed: scan the pack, or start from a kind of product. */
export function BrandPicks({ scanUrl, onSearch }: { scanUrl: string; onSearch: (q: string) => void }) {
  return (
    <section data-testid="packaged-picks">
      <Link to={scanUrl} onClick={() => haptic()} className="card mb-4 flex items-center gap-4 p-4 transition active:scale-[.99]">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-on-primary"><ScanBarcode size={22} /></span>
        <span className="min-w-0 flex-1"><span className="block text-[17px] font-bold">Scan the barcode</span><span className="block text-sm text-silver">Or type a brand or product above</span></span>
      </Link>
      <Tiles items={PACKS} onSearch={onSearch} />
    </section>
  );
}
