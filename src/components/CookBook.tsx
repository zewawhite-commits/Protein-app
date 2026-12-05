import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Flame, Lock, Minus, Plus, Search, Thermometer, Users } from 'lucide-react';
import { useHasTier } from '@/lib/perks';
import { todayKey } from '@/lib/dates';
import type { Food } from '@/lib/types';
import { FoodVisual } from './FoodIcon';
import { FoodSheet } from './FoodSheet';
import { Sheet, cx, fmt } from './ui';
import { haptic } from './fx';

/** Recipes with full steps, served from the food database (/api/recipes). */
export interface CookCard { id: string; name: string; meal: string; minutes: number | null; servings: number | null; kcal: number | null; protein: number | null; image: string | null; plus: boolean; source: string }
export interface CookStep { text: string; minutes?: number; heat?: string; oven_c?: number }
export interface CookRecipe extends CookCard {
  servingGrams: number | null; totalGrams: number | null; difficulty: number | null;
  per100: { kcal: number | null; protein: number | null; carbs: number | null; fat: number | null; fiber: number | null };
  ingredients: { text: string; grams: number | null }[]; steps: CookStep[];
  imageCredit: string | null; sourceUrl: string | null; note: string | null;
}

const MEALS: [string, string][] = [['', 'All'], ['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner'], ['snack', 'Snacks'], ['starter', 'Starters'], ['dessert', 'Desserts'], ['drink', 'Drinks']];
const HEAT: Record<string, [number, string]> = { low: [1, 'Low heat'], 'medium-low': [2, 'Medium-low heat'], medium: [3, 'Medium heat'], 'medium-high': [4, 'Medium-high heat'], high: [5, 'High heat'] };

const api = (path: string) => fetch(path).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));

const FRAC: Record<string, number> = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
const NICE: [number, string][] = [[0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']];

/** "1½ tbsp olive oil" × 2 → "3 tbsp olive oil". Grams and ml are rounded like a cook would; spoons and pieces keep fractions. */
export function scaleLine(text: string, k: number): string {
  if (k === 1) return text;
  const m = /^(\d+(?:\.\d+)?)?([¼½¾⅓⅔⅛])?\s*(g|ml|tsp|tbsp)?\b/.exec(text);
  if (!m || (!m[1] && !m[2])) return text;
  const q = (m[1] ? Number(m[1]) : 0) + (m[2] ? FRAC[m[2]] : 0);
  const v = q * k;
  let out: string;
  if (m[3] === 'g' || m[3] === 'ml') out = String(v < 10 ? Math.max(1, Math.round(v)) : v < 100 ? Math.round(v / 5) * 5 : Math.round(v / 10) * 10);
  else {
    const whole = Math.floor(v);
    const rest = v - whole;
    const f = NICE.find(([x]) => Math.abs(x - rest) < 0.07);
    out = rest < 0.07 ? String(whole || 1) : rest > 0.93 ? String(whole + 1) : f ? `${whole || ''}${f[1]}` : String(Math.round(v * 10) / 10);
  }
  return out + text.slice((m[1] ?? '').length + (m[2] ?? '').length);
}

function HeatBadge({ heat }: { heat: string }) {
  const h = HEAT[heat];
  if (!h) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-raised px-2 py-0.5 text-[12px] font-semibold" aria-label={h[1]}>
      <span className="flex">{Array.from({ length: 5 }, (_, i) => <Flame key={i} size={12} className={i < h[0] ? 'text-[#f97316]' : 'text-line'} fill={i < h[0] ? 'currentColor' : 'none'} />)}</span>
      {h[1]}
    </span>
  );
}

export function CookBook() {
  const [meal, setMeal] = useState('');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [list, setList] = useState<CookCard[] | null>(null);
  const [more, setMore] = useState(false);
  const [page, setPage] = useState(1);
  const [err, setErr] = useState(false);
  const [open, setOpen] = useState<CookCard | null>(null);
  const plus = useHasTier('plus');
  const seq = useRef(0);
  useEffect(() => { const t = setTimeout(() => setQuery(q.trim()), 350); return () => clearTimeout(t); }, [q]);
  useEffect(() => {
    const n = ++seq.current;
    setErr(false);
    if (page === 1) setList(null);
    api(`/api/recipes?meal=${meal}&q=${encodeURIComponent(query)}&page=${page}&size=20`)
      .then((d: { recipes: CookCard[]; hasMore: boolean }) => { if (n !== seq.current) return; setList((l) => (page === 1 ? d.recipes : [...(l ?? []), ...d.recipes])); setMore(d.hasMore); })
      .catch(() => { if (n === seq.current) { setErr(true); if (page === 1) setList([]); } });
  }, [meal, query, page]);
  useEffect(() => setPage(1), [meal, query]);

  return (
    <section aria-label="Recipes with steps" className="mt-4">
      <label className="relative block">
        <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-silver" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search recipes, e.g. salmon, oats, curry" className="field !pl-11" aria-label="Search recipes" />
      </label>
      <div className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-0.5 no-scrollbar" role="group" aria-label="Meals">
        {MEALS.map(([v, l]) => <button key={v} onClick={() => { haptic(); setMeal(v); }} className={cx('chip !h-9 shrink-0 text-[14px]', meal === v && 'chip-on')}>{l}</button>)}
      </div>
      {err && <p className="mt-4 text-sm text-silver">Couldn’t load recipes. Check your connection and try again.</p>}
      {!list && !err && <p className="mt-4 text-sm text-silver">Loading recipes…</p>}
      <ul className="mt-3 grid gap-2.5" data-testid="cook-list">
        {(list ?? []).map((r) => (
          <li key={r.id}>
            <button onClick={() => { haptic(); setOpen(r); }} className="card flex w-full items-center gap-3 p-3 text-left transition active:scale-[.99]">
              {r.image ? <img src={r.image} alt="" loading="lazy" className="h-16 w-16 shrink-0 rounded-2xl object-cover" /> : <FoodVisual name={r.name} size={64} />}
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[15px] font-bold leading-snug">{r.name}</span>
                <span className="num mt-0.5 block text-[13px] font-semibold">{r.kcal != null ? `${fmt(r.kcal)} kcal` : ''}{r.protein != null ? ` · ${fmt(r.protein)} g protein` : ''}</span>
                <span className="block text-[12px] text-silver">{[r.minutes ? `${r.minutes} min` : '', r.servings ? `Serves ${r.servings}` : ''].filter(Boolean).join(' · ')}</span>
              </span>
              {r.plus && !plus && <Lock size={15} className="shrink-0 text-silver" aria-label="Plus" />}
            </button>
          </li>
        ))}
      </ul>
      {list && !list.length && !err && <p className="mt-4 text-sm text-silver">No recipes match.</p>}
      {more && <button onClick={() => { haptic(); setPage((p) => p + 1); }} className="btn-ghost mt-3 w-full">Show more</button>}
      <CookSheet card={open} locked={!!open?.plus && !plus} onClose={() => setOpen(null)} />
    </section>
  );
}

export function CookSheet({ card, locked, onClose }: { card: CookCard | null; locked: boolean; onClose: () => void }) {
  const [r, setR] = useState<CookRecipe | null>(null);
  const [err, setErr] = useState(false);
  const [servings, setServings] = useState(1);
  const [logFood, setLogFood] = useState<Food | null>(null);
  useEffect(() => {
    setR(null); setErr(false);
    if (!card || locked) return;
    let live = true;
    api(`/api/recipes?id=${encodeURIComponent(card.id)}`).then((d: { recipe: CookRecipe }) => { if (live) { setR(d.recipe); setServings(d.recipe.servings ?? 1); } }).catch(() => live && setErr(true));
    return () => { live = false; };
  }, [card, locked]);
  if (!card) return <FoodSheet food={logFood} date={todayKey()} onClose={() => setLogFood(null)} />;
  const base = r?.servings ?? 1;
  const k = servings / base;
  const g = r?.servingGrams ?? null;
  const per = (v: number | null | undefined) => (v != null && g != null ? (v * g) / 100 : null);
  const food: Food | null = r && g ? {
    id: `cook:${r.id}`, name: r.name, category: 'Recipe', state: 'na', source: 'recipe',
    per100: { kcal: r.per100.kcal, protein: r.per100.protein ?? 0, carbs: r.per100.carbs, fat: r.per100.fat, fiber: r.per100.fiber },
    portions: [{ label: '1 serving', grams: Math.round(g) }], sourceNote: r.ingredients.map((i) => i.text).join('; '),
  } as Food : null;
  return (
    <Sheet open onClose={onClose} title={card.name}>
      {locked ? (
        <div className="py-4 text-center">
          <Lock className="mx-auto text-silver" />
          <p className="mt-2 text-[15px] font-semibold">This recipe is part of Plus</p>
          <Link to="/premium" className="btn-primary mt-4 inline-flex !h-12 px-6">See Plus</Link>
        </div>
      ) : err ? <p className="text-sm text-silver">Couldn’t load this recipe. Try again.</p> : !r ? <p className="text-sm text-silver">Loading…</p> : (
        <>
          {r.image && (
            <figure className="-mx-1 mb-3">
              <img src={r.image} alt={r.name} className="max-h-64 w-full rounded-2xl object-cover" />
              {r.imageCredit && <figcaption className="mt-1 text-[11px] text-dim">Photo: {r.imageCredit}</figcaption>}
            </figure>
          )}
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-silver">
            {r.minutes ? <span className="flex items-center gap-1.5"><Clock size={14} /> {r.minutes} min</span> : null}
            {r.servings ? <span className="flex items-center gap-1.5"><Users size={14} /> Serves {r.servings}</span> : null}
          </div>
          <div className="mt-4 grid grid-cols-4 gap-2 text-center">
            {([['Calories', per(r.per100.kcal), ''], ['Protein', per(r.per100.protein), 'g'], ['Carbs', per(r.per100.carbs), 'g'], ['Fat', per(r.per100.fat), 'g']] as const).map(([l, v, u]) => (
              <div key={l} className="rounded-2xl bg-raised py-2.5"><p className="num text-[17px] font-extrabold">{v == null ? '–' : `${fmt(v)}${u}`}</p><p className="text-[11px] text-silver">{l}</p></div>
            ))}
          </div>
          <p className="mt-1.5 text-center text-xs text-silver">Per serving</p>
          <button disabled={!food} onClick={() => { haptic(); setLogFood(food); onClose(); }} className="btn-primary mt-4 !h-12 w-full text-[15px]">Log a serving</button>

          <div className="mt-6 flex items-center justify-between">
            <p className="text-[17px] font-bold">Ingredients</p>
            <div className="flex items-center rounded-full border-2 border-line" role="group" aria-label="Servings">
              <button onClick={() => setServings((s) => Math.max(1, s - 1))} className="grid h-9 w-9 place-items-center" aria-label="Fewer servings"><Minus size={15} /></button>
              <span className="num min-w-[5.5rem] text-center text-[14px] font-semibold" data-testid="cook-servings">Serves {servings}</span>
              <button onClick={() => setServings((s) => Math.min(24, s + 1))} className="grid h-9 w-9 place-items-center" aria-label="More servings"><Plus size={15} /></button>
            </div>
          </div>
          <ul className="mt-2 divide-y divide-line">
            {r.ingredients.map((i, n) => (
              <li key={n} className="flex justify-between gap-3 py-2 text-[15px]">
                <span>{scaleLine(i.text, k)}</span>
                {i.grams ? <span className="num shrink-0 text-[13px] text-silver">{fmt(i.grams * k)} g</span> : null}
              </li>
            ))}
          </ul>

          <p className="mt-6 text-[17px] font-bold">Method</p>
          <ol className="mt-2 space-y-4">
            {r.steps.map((s, i) => (
              <li key={i} className="flex gap-3">
                <span className="num grid h-7 w-7 shrink-0 place-items-center rounded-full bg-raised text-[13px] font-bold">{i + 1}</span>
                <span className="min-w-0">
                  <span className="block text-[15px] leading-relaxed">{s.text}</span>
                  {(s.minutes || s.heat || s.oven_c) && (
                    <span className="mt-1.5 flex flex-wrap gap-1.5">
                      {s.minutes ? <span className="inline-flex items-center gap-1 rounded-full bg-raised px-2 py-0.5 text-[12px] font-semibold"><Clock size={12} /> {s.minutes < 1 ? `${Math.round(s.minutes * 60)} sec` : `${s.minutes} min`}</span> : null}
                      {s.heat ? <HeatBadge heat={s.heat} /> : null}
                      {s.oven_c ? <span className="inline-flex items-center gap-1 rounded-full bg-raised px-2 py-0.5 text-[12px] font-semibold"><Thermometer size={12} /> Oven {s.oven_c}°C</span> : null}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ol>
          {r.source === 'wikibooks' && (
            <p className="mt-5 text-xs leading-relaxed text-dim">
              Recipe adapted from the <a href={r.sourceUrl ?? 'https://en.wikibooks.org/wiki/Cookbook:Recipes'} target="_blank" rel="noreferrer" className="underline">Wikibooks Cookbook</a>, CC BY-SA 4.0.
            </p>
          )}
        </>
      )}
    </Sheet>
  );
}
