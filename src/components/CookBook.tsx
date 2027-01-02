import { energy } from '@/lib/show';
import { RecipeCost } from './RecipeCost';
import { ResultBar, SearchAndFilter } from '@/components/FilterMenu';
import { AllergyGuard, useAvoid } from './Allergy';
import { useStore } from '@/store/useStore';
import { DIET_INFO } from '@/lib/goals';
import { safetyNotes, swapsFor, timeSplit } from '@/lib/recipeFacts';
import { COOK, CUISINE, DIETS, KCAL, LIMITS_NOTE, NO_FILTERS, NUTRITION, SORTS, LEVELS, TIME, WITHOUT, dietFilter, filterQuery, type RecipeFilters } from '@/lib/recipeFilters';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CookSave } from '@/lib/schedule';
import { AddToCollection } from './Collections';
import { Link } from 'react-router-dom';
import { CalendarPlus, ChefHat, Clock, Flame, Heart, Lock, ShoppingBasket, Minus, Plus, Thermometer, Users } from 'lucide-react';
import { useHasTier } from '@/lib/perks';
import { todayKey } from '@/lib/dates';
import type { Food, Meal, RecipeDef } from '@/lib/types';
import { makeItem } from '@/lib/grocery';
import { useAddToGrocery } from './grocery/AddToGrocery';
import { MealPrepSheet } from './MealPrep';
import { CookMode } from './CookMode';
import { FoodVisual, RecipePhoto } from './FoodIcon';
import { FoodSheet } from './FoodSheet';
import { LoadError, Sheet, fmt } from './ui';
import { getJson, rowsOf } from '@/lib/getJson';
import { haptic, toast } from './fx';
import { HEAT, heatText } from '@/lib/heat';
import { ALL_KEYS, EXTRA_KEYS, type ExtraKey } from '@/lib/nutrients';
import { useDetails, valueOf } from '@/lib/nutrientDetails';
import { GroupedNutrientList, usePriorityNutrients } from './Nutrients';

/** Recipes with full steps, served from the food database (/api/recipes). */
export interface CookCard { level?: string | null; id: string; name: string; meal: string; minutes: number | null; servings: number | null; kcal: number | null; protein: number | null; carbs?: number | null; fiber?: number | null; /** At least this much: one ingredient has no fibre value. */ fiberMin?: boolean; /** Numbers are for the whole recipe: it doesn't say how many it serves. */ whole?: boolean; image: string | null; plus: boolean; source: string }
/** One ingredient; `per100` is the matched USDA food's values, so amounts can be changed and the dish recounted. */
export interface CookIngredient { text: string; grams: number | null; food?: string; per100?: { kcal: number | null; protein: number | null; carbs: number | null; fat: number | null; fiber: number | null } & Partial<Record<ExtraKey, number | null>> }
export interface CookStep { text: string; minutes?: number; heat?: string; oven_c?: number }
export interface CookRecipe extends CookCard {
  servingGrams: number | null; totalGrams: number | null; difficulty: number | null;
  /** The five main values plus sugars, fats, minerals and vitamins when every ingredient has them (per 100 g of the dish). */
  per100: { kcal: number | null; protein: number | null; carbs: number | null; fat: number | null; fiber: number | null } & Partial<Record<ExtraKey, number | null>>;
  ingredients: CookIngredient[]; steps: CookStep[];
  imageCredit: string | null; sourceUrl: string | null; note: string | null;
}

const MEALS: [string, string][] = [['', 'All'], ['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner'], ['snack', 'Snacks'], ['starter', 'Starters'], ['dessert', 'Desserts'], ['drink', 'Drinks']];
/** The filters most people want, one tap away. */
const QUICK: [string, string][] = [['Nutrition', 'high_protein'], ['Nutrition', 'low_carb'], ['Nutrition', 'high_fibre'], ['Calories', '400'], ['Total time', '15'], ['Diet', 'vegetarian'], ['Diet', 'vegan'], ['Nutrition', 'low_fat']];
/** Where a logged serving goes: the day and meal the person came from (Diary → Add food → Choose recipe). */
export interface LogTo { date: string; meal?: Meal; /** Opened from the planner: the recipe is planned, not logged. */ plan?: boolean }

const api = <T,>(path: string) => getJson<T>(path);

const FRAC: Record<string, number> = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
const NICE: [number, string][] = [[0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']];

/** "1½ tbsp olive oil" × 2 → "3 tbsp olive oil". Grams and ml are rounded like a cook would; spoons and pieces keep fractions. */
export function scaleLine(text: string, k: number): string {
  if (k === 1) return text;
  const m = /^(\d+(?:\.\d+)?)?([¼½¾⅓⅔⅛])?\s*(g|ml|tsp|tbsp)?\b/.exec(text);
  if (!m || (!m[1] && !m[2])) return text;
  let v = ((m[1] ? Number(m[1]) : 0) + (m[2] ? FRAC[m[2]] : 0)) * k;
  let unit = m[3] ?? '';
  // 3 tsp = 1 tbsp: 6 tsp reads better as 2 tbsp, 3¾ tsp as 1¼ tbsp; 4 tsp stays as it is.
  if (unit === 'tsp' && (v >= 6 || (v >= 3 && Math.abs(v / 0.75 - Math.round(v / 0.75)) < 0.01))) { v /= 3; unit = 'tbsp'; }
  let out: string;
  if (unit === 'g' || unit === 'ml') out = String(v < 10 ? Math.max(1, Math.round(v)) : v < 100 ? Math.round(v / 5) * 5 : Math.round(v / 10) * 10);
  else {
    const whole = Math.floor(v);
    const rest = v - whole;
    const f = NICE.find(([x]) => Math.abs(x - rest) < 0.07);
    out = rest < 0.07 ? String(whole || 1) : rest > 0.93 ? String(whole + 1) : f ? `${whole || ''}${f[1]}` : String(Math.round(v * 10) / 10);
  }
  return m[3] ? `${out} ${unit}${text.slice(m[0].length)}` : out + text.slice((m[1] ?? '').length + (m[2] ?? '').length);
}

function HeatBadge({ heat }: { heat: string }) {
  const h = HEAT[heat];
  if (!h) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-raised px-2 py-0.5 text-[13px] font-semibold" aria-label={heatText(h)}>
      <span className="flex">{Array.from({ length: 5 }, (_, i) => <Flame key={i} size={12} className={i < h.level ? 'text-[#f97316]' : 'text-line'} fill={i < h.level ? 'currentColor' : 'none'} />)}</span>
      {h.name} · dial {h.dial} of 9 · pan ~{h.panC}°C
    </span>
  );
}

/** Recipes the person saved. They're part of the account's data, so they follow the person to another phone. */
export const saveOf = (c: CookCard): Omit<CookSave, 'createdAt'> => ({ id: c.id, name: c.name, kcal: c.kcal, protein: c.protein, minutes: c.minutes, meal: c.meal, servings: c.servings, image: c.image, plus: c.plus, source: c.source, ...(c.whole && { whole: true }) });
export const cardOf = (s: CookSave): CookCard => ({ id: s.id, name: s.name, meal: s.meal ?? '', minutes: s.minutes ?? null, servings: s.servings ?? null, kcal: s.kcal ?? null, protein: s.protein ?? null, image: s.image ?? null, plus: !!s.plus, source: s.source ?? '', ...(s.whole && { whole: true }) });
export function toggleSavedCook(card: CookCard) {
  const st = useStore.getState();
  const has = st.savedCooks.some((c) => c.id === card.id);
  st.toggleSavedCook(saveOf(card));
  toast(has ? 'Removed from saved recipes' : 'Saved. Find it under Saved.');
}
export function useSavedCook(): CookCard[] {
  const saved = useStore((s) => s.savedCooks);
  return useMemo(() => saved.filter((s) => !s.kind).map(cardOf), [saved]);
}

const RECENT = 'nutivili-recent-cook';
export function rememberViewed(card: CookCard) {
  try {
    const now = JSON.parse(localStorage.getItem(RECENT) ?? '[]') as CookCard[];
    localStorage.setItem(RECENT, JSON.stringify([card, ...now.filter((c) => c.id !== card.id)].slice(0, 20)));
  } catch { /* storage blocked */ }
}
export function recentlyViewed(): CookCard[] { try { return JSON.parse(localStorage.getItem(RECENT) ?? '[]'); } catch { return []; } }

/** Ingredient name for the grocery list: "200 g onion, finely chopped" → "onion". */
export function groceryName(text: string): string {
  return text.replace(/^[\d.¼½¾⅓⅔⅛]+\s*(g|ml|tsp|tbsp|cloves?|large|medium|small)?\s+/i, '').replace(/^(a few pinches|a pinch) of\s+/i, '').split(',')[0].replace(/\s*\(.*?\)/g, '').trim();
}

const levelName = (l?: string | null) => LEVELS.find(([k]) => k === l)?.[1] ?? '';
/** `show` adds the number a filter is about ("6 g carbs"), so people can see why the recipe is there. */
export function CookRow({ r, onOpen, locked, show = [] }: { r: CookCard; onOpen: () => void; locked: boolean; show?: string[] }) {
  const extra = [show.includes('low_carb') && r.carbs != null ? `${fmt(r.carbs)} g carbs` : '', show.includes('high_fibre') && r.fiber != null ? `${fmt(r.fiber)}${r.fiberMin ? '+' : ''} g fibre` : ''].filter(Boolean);
  return (
    <button onClick={() => { haptic(); onOpen(); }} className="card flex w-full items-center gap-3 p-3 text-left transition active:scale-[.99]">
      {r.image ? <img src={r.image} alt="" loading="lazy" className="h-16 w-16 shrink-0 rounded-2xl object-cover" /> : <FoodVisual name={r.name} size={64} recipe />}
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[15px] font-bold leading-snug">{r.name}</span>
        <span className="num mt-0.5 block text-[13px] font-semibold">{r.kcal != null ? `${energy(r.kcal)}` : ''}{r.protein != null ? ` · ${fmt(r.protein)} g protein` : ''}</span>
        <span className="block text-[13px] text-silver">{[...extra, r.minutes ? `${r.minutes} min` : '', levelName(r.level), r.whole ? 'whole recipe' : r.servings ? `Serves ${r.servings}` : ''].filter(Boolean).join(' · ')}</span>
      </span>
      {locked && <Lock size={15} className="shrink-0 text-silver" aria-label="Plus" />}
    </button>
  );
}

export function CookBook({ logTo }: { logTo?: LogTo } = {}) {
  const profileDiet = useStore((s) => s.profile?.diet), mine = dietFilter(profileDiet);
  const avoid = useAvoid();
  const [f, setF] = useState<RecipeFilters>(() => ({ ...NO_FILTERS, diet: mine, meal: logTo?.meal && ['breakfast', 'lunch', 'dinner', 'snack'].includes(logTo.meal) ? logTo.meal : '' }));
  const [count, setCount] = useState<{ key: string; total: number; more: boolean } | null>(null);
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [list, setList] = useState<CookCard[] | null>(null);
  const [more, setMore] = useState(false);
  const [page, setPage] = useState(1);
  const [err, setErr] = useState(false);
  const [turn, setTurn] = useState(0);
  const [open, setOpen] = useState<CookCard | null>(null);
  const plus = useHasTier('plus');
  const seq = useRef(0);
  useEffect(() => { const t = setTimeout(() => setQuery(q.trim()), 350); return () => clearTimeout(t); }, [q]);
  const key = (() => { const p = filterQuery(f, avoid); if (query) p.set('q', query); return p.toString(); })();
  const sortless = (() => { const p = new URLSearchParams(key); p.delete('sort'); return p.toString(); })();
  const [asked, setAsked] = useState(key);
  // A new search starts from its first page.
  if (asked !== key) { setAsked(key); setPage(1); }
  useEffect(() => {
    const n = ++seq.current;
    setErr(false);
    if (page === 1) setList(null);
    api<{ recipes: CookCard[]; hasMore: boolean }>(`/api/recipes?${key}${key ? '&' : ''}page=${page}&size=20`)
      .then((d) => { if (n !== seq.current) return; const got = rowsOf<CookCard>(d?.recipes); setList((l) => (page === 1 ? got : [...(l ?? []), ...got])); setMore(!!d.hasMore); })
      .catch(() => { if (n === seq.current) { setErr(true); if (page === 1) setList([]); } });
  }, [key, page, turn]);
  // The count is a nicety: without it the list still works.
  useEffect(() => {
    let live = true;
    api<{ total?: number; more?: boolean }>(`/api/recipes?${sortless}${sortless ? '&' : ''}count=1`).then((d) => { if (live && typeof d.total === 'number') setCount({ key: sortless, total: d.total, more: !!d.more }); }).catch(() => undefined);
    return () => { live = false; };
  }, [sortless]);
  const total = count?.key === sortless ? `${count.total.toLocaleString()}${count.more ? '+' : ''} recipe${count.total === 1 ? '' : 's'}` : '';
  const set = (x: Partial<RecipeFilters>) => setF((v) => ({ ...v, ...x }));
  // Someone who is, say, lacto-vegetarian also sees their own way of eating as a choice.
  const diets = mine && !DIETS.some(([d]) => d === mine) ? [[mine, DIET_INFO[mine as keyof typeof DIET_INFO].label] as [string, string], ...DIETS] : DIETS;
  const one = (v: string) => (v ? [v] : []);

  return (
    <section aria-label="Recipes with steps" className="mt-4">
      <SearchAndFilter q={q} setQ={setQ} placeholder="Search recipes" label="Search recipes" title="Filter recipes" quick={QUICK} result={!total ? undefined : count?.total ? `Show ${total}` : 'No matches'} groups={[
        { title: 'Nutrition', multi: true, options: NUTRITION, value: f.nutrition, onChange: (nutrition) => set({ nutrition }), note: LIMITS_NOTE },
        { title: 'Calories', options: KCAL, value: one(f.kcal), onChange: (v) => set({ kcal: v[0] ?? '' }) },
        { title: 'Total time', options: TIME, value: one(f.time), onChange: (v) => set({ time: v[0] ?? '' }) },
        { title: 'Cooking time', options: COOK, value: one(f.cook), onChange: (v) => set({ cook: v[0] ?? '' }) },
        { title: 'Cuisine', options: CUISINE, value: one(f.cuisine), onChange: (v) => set({ cuisine: v[0] ?? '' }) },
        { title: 'Difficulty', options: LEVELS, value: one(f.level), onChange: (v) => set({ level: v[0] ?? '' }) },
        { title: 'Diet', options: diets, value: one(f.diet), onChange: (v) => set({ diet: v[0] ?? '' }) },
        { title: 'Leave out', multi: true, options: WITHOUT, value: f.without, onChange: (without) => set({ without }), note: 'Checked against the ingredient list. Always read the pack if you have an allergy.' },
        { title: 'Meal', options: MEALS.filter(([v]) => v), value: one(f.meal), onChange: (v) => set({ meal: v[0] ?? '' }) },
      ]} />
      <AllergyGuard className="mt-2" />
      <ResultBar text={err ? '' : !list ? 'Loading recipes…' : total} sort={f.sort} setSort={(sort) => set({ sort })} options={SORTS} />
      {err && <LoadError what="recipes" onRetry={() => setTurn((t) => t + 1)} className="mt-4" />}
      <ul className="mt-1 grid gap-2.5" data-testid="cook-list">
        {(list ?? []).map((r) => (
          <li key={r.id}>
            <CookRow r={r} show={f.nutrition} onOpen={() => setOpen(r)} locked={r.plus && !plus} />
          </li>
        ))}
      </ul>
      {list && !list.length && !err && <p className="mt-4 text-sm text-silver">No recipes match. Try fewer filters.</p>}
      {more && <button onClick={() => { haptic(); setPage((p) => p + 1); }} className="btn-ghost mt-3 w-full">Show more</button>}
      <CookSheet card={open} locked={!!open?.plus && !plus} logTo={logTo} onClose={() => setOpen(null)} />
    </section>
  );
}

/**
 * The recipe's ingredients with their USDA values, so the log screen can change amounts for this entry only
 * (the saved recipe never changes). Only when the weighed ingredients with values cover at least 90% of the dish.
 */
export function editableRecipe(r: CookRecipe): RecipeDef | undefined {
  const ings = r.ingredients.filter((i) => i.grams && i.per100);
  const sum = ings.reduce((s, i) => s + (i.grams ?? 0), 0);
  const total = r.totalGrams ?? sum;
  if (ings.length < 2 || !total || sum / total < 0.9) return undefined;
  return {
    ingredients: ings.map((i, n) => ({ foodId: `usda:${i.food ?? n}`, name: groceryName(i.text) || i.text, grams: i.grams!, per100: { ...i.per100!, protein: i.per100!.protein ?? 0 } })),
    cookedGrams: total, servings: r.servings ?? 1,
  };
}

export function CookSheet({ card, locked, onClose, logTo }: { card: CookCard | null; locked: boolean; onClose: () => void; logTo?: LogTo }) {
  const [turn, setTurn] = useState(0);
  const [r, setR] = useState<CookRecipe | null>(null);
  const [err, setErr] = useState(false);
  const [servings, setServings] = useState(1);
  const [log, setLog] = useState<{ food: Food; plan: boolean } | null>(null);
  const [cooking, setCooking] = useState(false);
  const [prep, setPrep] = useState(false);
  const [full, setFull] = useState(false);
  const [swaps, setSwaps] = useState(false);
  const diet = useStore((s) => s.profile?.diet), avoid = useAvoid();
  const priority = usePriorityNutrients();
  useDetails(!!card);
  const [toGrocery, grocerySheet] = useAddToGrocery();
  const saved = useSavedCook();
  useEffect(() => {
    setR(null); setErr(false);
    if (!card) return;
    rememberViewed(card);
    if (locked) return;
    let live = true;
    api<{ recipe: CookRecipe }>(`/api/recipes?id=${encodeURIComponent(card.id)}`).then((d) => { if (!Array.isArray(d?.recipe?.ingredients) || !Array.isArray(d.recipe.steps) || !d.recipe.per100) throw new Error('Not a recipe'); if (live) { setR(d.recipe); setServings(d.recipe.servings ?? 1); } }).catch(() => live && setErr(true));
    return () => { live = false; };
  }, [card, locked, turn]);
  if (!card) return <FoodSheet food={log?.food ?? null} date={logTo?.date ?? todayKey()} preset={log ? { grams: log.food.portions?.[0]?.grams, meal: logTo?.meal, plan: log.plan || logTo?.plan } : undefined} onClose={() => setLog(null)} />;
  const isSaved = saved.some((c) => c.id === card.id);
  const base = r?.servings ?? 1;
  const split = r ? timeSplit(r.steps, r.minutes) : null, safety = r ? safetyNotes(r.ingredients.map((i) => i.text)) : [];
  const k = servings / base;
  const g = r?.servingGrams ?? null;
  const per = (v: number | null | undefined) => (v != null && g != null ? (v * g) / 100 : null);
  const food: Food | null = r && g ? {
    id: `cook:${r.id}`, name: r.name, category: 'Recipe', state: 'na', source: 'recipe',
    per100: { ...Object.fromEntries(EXTRA_KEYS.map((x) => [x, r.per100[x] ?? null])), kcal: r.per100.kcal, protein: r.per100.protein ?? 0, carbs: r.per100.carbs, fat: r.per100.fat, fiber: r.per100.fiber },
    portions: r.whole ? [{ label: '100 g', grams: 100 }, { label: 'whole recipe', grams: Math.round(g) }] : [{ label: '1 serving', grams: Math.round(g) }], sourceNote: r.ingredients.map((i) => i.text).join('; '),
    recipe: editableRecipe(r),
  } as Food : null;
  return (
    <Sheet open onClose={onClose} title={card.name}>
      {locked ? (
        <div className="py-4 text-center">
          <Lock className="mx-auto text-silver" />
          <p className="mt-2 text-[15px] font-semibold">This recipe is part of Plus</p>
          <Link to="/premium" className="btn-primary mt-4 inline-flex !h-12 px-6">See Plus</Link>
        </div>
      ) : err ? <LoadError what="this recipe" onRetry={() => setTurn((t) => t + 1)} /> : !r ? <p className="text-sm text-silver">Loading…</p> : (
        <>
          {r.image ? (
            <figure className="-mx-1 mb-3">
              <img src={r.image} alt={r.name} className="max-h-64 w-full rounded-2xl object-cover" />
              {r.imageCredit && <figcaption className="mt-1 text-[12px] text-dim">Photo: {r.imageCredit}</figcaption>}
            </figure>
          ) : <RecipePhoto name={r.name} />}
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-silver">
            {r.minutes ? <span className="flex items-center gap-1.5"><Clock size={14} /> {r.minutes} min</span> : null}
            {split && <span data-testid="cook-split">{split.cook ? `Prep ${split.prep} min · Cook ${split.cook} min` : 'No cooking'}</span>}
            {levelName(r.level) && <span className="flex items-center gap-1.5" data-testid="cook-level"><ChefHat size={14} /> {levelName(r.level)}</span>}
            {r.servings ? <span className="flex items-center gap-1.5"><Users size={14} /> Serves {r.servings}</span> : null}
          </div>
          <div className="mt-4 grid grid-cols-4 gap-2 text-center">
            {([['Calories', per(r.per100.kcal), ''], ['Protein', per(r.per100.protein), 'g'], ['Carbs', per(r.per100.carbs), 'g'], ['Fat', per(r.per100.fat), 'g']] as const).map(([l, v, u]) => (
              <div key={l} className="rounded-2xl bg-raised py-2.5"><p className="num text-[17px] font-extrabold">{v == null ? '–' : `${fmt(v)}${u}`}</p><p className="text-[12px] text-silver">{l}</p></div>
            ))}
          </div>
          <div className="mt-1.5 flex items-center justify-center gap-3 text-xs text-silver">
            <span>{r.whole ? 'Whole recipe' : 'Per serving'}{g ? ` (${fmt(g)} g)` : ''}</span>
            <button onClick={() => { haptic(); setFull((f) => !f); }} className="font-semibold text-accent" aria-expanded={full} data-testid="cook-full-nutrition">{full ? 'Hide full nutrition' : 'Full nutrition'}</button>
          </div>
          {full && (
            <section className="mt-3 rounded-2xl border border-line p-3" data-testid="cook-nutrition">
              <p className="text-[15px] font-bold">{r.whole ? 'Nutrition for the whole recipe' : 'Nutrition per serving'}</p>
              <ul className="mt-1 divide-y divide-line text-[14px]">
                {([['Calories', r.per100.kcal, 'kcal'], ['Protein', r.per100.protein, 'g'], ['Carbs', r.per100.carbs, 'g'], ['Fibre', r.per100.fiber, 'g'], ['Fat', r.per100.fat, 'g']] as const).map(([l, v, u]) => (
                  <li key={l} className="flex justify-between py-2"><span className="font-medium">{l}</span><b className="num">{per(v) == null ? <span className="font-normal text-dim">no data</span> : `${fmt(per(v)!, per(v)! < 10 ? 1 : 0)} ${u}`}</b></li>
                ))}
              </ul>
              {EXTRA_KEYS.some((x) => r.per100[x] != null) ? (
                <div className="mt-2"><GroupedNutrientList compact priority={priority} values={Object.fromEntries(ALL_KEYS.map((x) => [x, per(food ? valueOf(food, x) : r.per100[x] ?? null)]))} /></div>
              ) : <p className="mt-2 text-[13px] text-silver">Vitamins and minerals aren’t available for this recipe yet.</p>}
              <p className="mt-2 text-[13px] text-dim">Added up from each ingredient. “No data” means at least one ingredient has no value for it, so we don’t guess.</p>
            </section>
          )}
          <div className="mt-4 grid grid-cols-3 gap-2">
            <button disabled={!food} onClick={() => { haptic(); setLog({ food: food!, plan: false }); onClose(); }} className="btn-primary !h-12 !px-2 text-[14px]">{logTo?.plan ? 'Add to plan' : 'Add to diary'}</button>
            <button hidden={logTo?.plan} disabled={!food} onClick={() => { haptic(); setLog({ food: food!, plan: true }); onClose(); }} className="btn-ghost !h-12 !px-2 text-[14px]"><CalendarPlus size={16} /> Plan</button>
            <button onClick={() => { haptic(); toggleSavedCook(card); }} className="btn-ghost !h-12 !px-2 text-[14px]" aria-pressed={isSaved} aria-label={isSaved ? 'Saved' : 'Save recipe'}><Heart size={16} className={isSaved ? 'text-[#e11d48]' : ''} fill={isSaved ? 'currentColor' : 'none'} /> {isSaved ? 'Saved' : 'Save'}</button>
          </div>
          <AddToCollection card={saveOf(card)} />
          {r.steps.length > 0 && <button onClick={() => { haptic(); setCooking(true); }} className="btn-ghost mt-2 w-full !h-12 text-[15px]" data-testid="start-cooking"><ChefHat size={17} /> Cooking mode</button>}

          <div className="mt-6 flex items-center justify-between">
            <p className="text-[17px] font-bold">Ingredients</p>
            <div className="flex items-center rounded-full border-2 border-line" role="group" aria-label="Servings">
              <button onClick={() => setServings((s) => Math.max(1, s - 1))} className="grid h-9 w-9 place-items-center" aria-label="Fewer servings"><Minus size={15} /></button>
              <span className="num min-w-[5.5rem] text-center text-[14px] font-semibold" data-testid="cook-servings">{r.whole ? `${servings} × recipe` : `Serves ${servings}`}</span>
              <button onClick={() => setServings((s) => Math.min(24, s + 1))} className="grid h-9 w-9 place-items-center" aria-label="More servings"><Plus size={15} /></button>
            </div>
          </div>
          <ul className="mt-2 divide-y divide-line">
            {r.ingredients.map((i, n) => (
              <li key={n} className="flex justify-between gap-3 py-2 text-[15px]">
                <span>{scaleLine(i.text, k)}{swaps && swapsFor(i.text, diet, avoid).length > 0 && <span className="mt-0.5 block text-[13px] text-accent">Or: {swapsFor(i.text, diet, avoid).join(' · ')}</span>}</span>
                {i.grams && !/^[\d.¼½¾⅓⅔⅛]+\s*g\b/.test(i.text) ? <span className="num shrink-0 text-[13px] text-silver">{fmt(i.grams * k)} g</span> : null}
              </li>
            ))}
          </ul>
          {!r.whole && r.ingredients.every((i) => i.grams) && <RecipeCost ingredients={r.ingredients.map((i) => ({ name: `${groceryName(i.text)}${/\bcooked\b/i.test(i.text) ? ' (cooked weight)' : ''}`, grams: i.grams! * k }))} servings={servings} />}
          {r.ingredients.some((i) => swapsFor(i.text, diet, avoid).length > 0) && <button onClick={() => { haptic(); setSwaps((v) => !v); }} aria-expanded={swaps} className="mt-1 h-10 text-[14px] font-semibold text-accent" data-testid="cook-swaps">{swaps ? 'Hide swaps' : 'Missing something? See swaps'}</button>}
          {swaps && <p className="text-[13px] text-silver">A swap changes the taste and the numbers. The nutrition above is for the recipe as written.</p>}

          <button onClick={() => {
            haptic();
            const items = r.ingredients.filter((i) => i.grams).map((i) => makeItem(groceryName(i.text), Math.round((i.grams ?? 0) * k), 'g', { from: [r.name] }));
            toGrocery(items, r.name, (n) => `Ingredients ${r.whole ? '' : `for ${servings} serving${servings === 1 ? '' : 's'} `}added to “${n}”`);
          }} className="btn-ghost mt-3 w-full !h-11 text-sm" data-testid="cook-to-grocery"><ShoppingBasket size={16} /> Add ingredients to grocery list</button>
          {food && g && !r.whole && <button onClick={() => setPrep(true)} className="btn-ghost mt-2 w-full !h-11 text-sm"><CalendarPlus size={16} /> Meal prep: plan over several days</button>}
          {food && g && !r.whole && <MealPrepSheet food={food} servingGrams={Math.round(g)} maxServings={base} open={prep} onClose={() => setPrep(false)} />}
          {grocerySheet}
          {cooking && <CookMode title={r.name} servings={servings} ingredients={r.ingredients.map((i) => scaleLine(i.text, k))} steps={r.steps} onClose={() => setCooking(false)} />}

          <p className="mt-6 text-[17px] font-bold">Method</p>
          <ol className="mt-2 space-y-4">
            {r.steps.map((s, i) => (
              <li key={i} className="flex gap-3">
                <span className="num grid h-7 w-7 shrink-0 place-items-center rounded-full bg-raised text-[13px] font-bold">{i + 1}</span>
                <span className="min-w-0">
                  <span className="block text-[15px] leading-relaxed">{s.text}</span>
                  {(s.minutes || s.heat || s.oven_c) && (
                    <span className="mt-1.5 flex flex-wrap gap-1.5">
                      {s.minutes ? <span className="inline-flex items-center gap-1 rounded-full bg-raised px-2 py-0.5 text-[13px] font-semibold"><Clock size={12} /> {s.minutes < 1 ? `${Math.round(s.minutes * 60)} sec` : `${s.minutes} min`}</span> : null}
                      {s.heat ? <HeatBadge heat={s.heat} /> : null}
                      {s.oven_c ? <span className="inline-flex items-center gap-1 rounded-full bg-raised px-2 py-0.5 text-[13px] font-semibold"><Thermometer size={12} /> Oven {s.oven_c}°C</span> : null}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ol>
          {safety.length > 0 && (
            <section className="mt-6" data-testid="cook-safety">
              <p className="text-[15px] font-bold">Cook it safely</p>
              <ul className="mt-1.5 space-y-1.5 text-[14px] text-silver">{safety.map((t) => <li key={t}>{t}</li>)}</ul>
            </section>
          )}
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
