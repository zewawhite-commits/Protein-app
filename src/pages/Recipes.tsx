import { isNigerian, mayOffer, wantsNigerian } from '@/lib/tastes';
import { MealPrepSheet } from '@/components/MealPrep';
import { makeItem } from '@/lib/grocery';
import { useAddToGrocery } from '@/components/grocery/AddToGrocery';
import { splitName } from '@/lib/foods';
import { RecipeView } from '@/components/RecipeView';
import { CookBook, CookRow, CookSheet, recentlyViewed, useSavedCook, type CookCard } from '@/components/CookBook';
import { useHasTier } from '@/lib/perks';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { goBack } from '@/lib/back';
import { ArrowLeft, BookOpen, CalendarPlus, ChefHat, Download, Heart, Plus, Search, ShoppingBasket } from 'lucide-react';
import { useAllFoods } from '@/lib/hooks';
import { useStore } from '@/store/useStore';
import { todayKey } from '@/lib/dates';
import { fitsDiet, plantLevel } from '@/lib/goals';
import { foodAllergens } from '@/lib/allergens';
import { CUISINES, MEAL_TYPES, cuisinesOf, buildIndex, type IndexedRecipe, type MealType } from '@/lib/recipeIndex';
import { loadLibrary, RecipeSheet, type LibraryRecipe } from '@/components/RecipeLibrary';
import { DishPhoto } from '@/components/FoodIcon';
import { FoodSheet } from '@/components/FoodSheet';
import { AllergyGuard, useAvoid } from '@/components/Allergy';
import { Segmented, Sheet, cx, fmt } from '@/components/ui';
import { haptic, toast } from '@/components/fx';
import type { Food } from '@/lib/types';

type Tab = 'cook' | 'discover' | 'mine' | 'saved' | 'ai';
const SAVED_KEY = 'nutivili-saved-recipes';
const readSaved = (): string[] => { try { return JSON.parse(localStorage.getItem(SAVED_KEY) ?? '[]'); } catch { return []; } };

/** Recipes: browse 12,000+ measured dishes from every region, your own recipes and saved favourites. Free for everyone. */
export default function Recipes() {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'cook';
  const foods = useAllFoods();
  const index = useMemo(() => (foods ? buildIndex(foods) : null), [foods]);
  const [written, setWritten] = useState<LibraryRecipe[]>([]);
  useEffect(() => { loadLibrary().then(setWritten, () => undefined); }, []);
  const writtenByName = useMemo(() => new Map(written.map((r) => [r.name.toLowerCase(), r])), [written]);
  const [saved, setSaved] = useState<string[]>(readSaved);
  const savedCook = useSavedCook();
  const toggleSave = (id: string) => setSaved((s) => { const n = s.includes(id) ? s.filter((x) => x !== id) : [id, ...s]; try { localStorage.setItem(SAVED_KEY, JSON.stringify(n)); } catch { /* storage blocked */ } toast(s.includes(id) ? 'Removed from saved recipes' : 'Saved to your recipes'); return n; });
  const [open, setOpen] = useState<IndexedRecipe | null>(null);
  // Opened from a link (Home recipe ideas): show that dish.
  useEffect(() => { const id = params.get('open'); if (id && index) { const r = index.find((x) => x.food.id === id); if (r) { const w = writtenByName.get(r.name.toLowerCase()); if (w) setOpenWritten(w); else setOpen(r); } } }, [index, params, writtenByName]);
  const [openWritten, setOpenWritten] = useState<LibraryRecipe | null>(null);
  const allCustom = useStore((s) => s.customFoods);
  const custom = useMemo(() => allCustom.filter((c) => c.recipe && !c.archived), [allCustom]);
  const aiSaved = useStore((s) => s.savedRecipes);
  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-24">
      <header className="pt-safe flex items-center gap-3 pb-3">
        <button onClick={() => goBack(nav)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface" style={{ boxShadow: 'var(--shadow)' }} aria-label="Back"><ArrowLeft size={20} /></button>
        <h1 className="flex-1 text-[26px] font-extrabold tracking-tight">Recipes</h1>
      </header>
      <div className="grid grid-cols-3 gap-2" data-testid="recipe-tools">
        <Link to="/recipe" className="card flex flex-col items-center gap-1.5 p-3 text-center text-[14px] font-semibold"><span className="grid h-9 w-9 place-items-center rounded-full bg-primary text-on-primary"><Plus size={18} /></span>Create recipe</Link>
        <Link to="/recipe?import=1" className="card flex flex-col items-center gap-1.5 p-3 text-center text-[14px] font-semibold"><span className="grid h-9 w-9 place-items-center rounded-full bg-raised"><Download size={18} /></span>Import recipe</Link>
        <button onClick={() => setParams({ tab: 'ai' }, { replace: true })} className="card flex flex-col items-center gap-1.5 p-3 text-center text-[14px] font-semibold"><span className="grid h-9 w-9 place-items-center rounded-full bg-raised"><ChefHat size={18} /></span>Create with AI <span className="-mt-1 text-[11px] font-bold text-accent">PLUS</span></button>
      </div>
      <div className="mt-4"><Segmented<Tab> full value={tab} onChange={(t) => setParams({ tab: t }, { replace: true })} options={[{ value: 'cook', label: 'Recipes' }, { value: 'discover', label: 'Dishes' }, { value: 'mine', label: `My recipes${custom.length + aiSaved.length ? ` (${custom.length + aiSaved.length})` : ''}` }, { value: 'saved', label: `Saved${saved.length + savedCook.length ? ` (${saved.length + savedCook.length})` : ''}` }]} /></div>
      {tab === 'cook' && <CookBook />}
      {tab === 'discover' && <Discover index={index} writtenByName={writtenByName} onOpen={(r) => { const w = writtenByName.get(r.name.toLowerCase()); if (w) setOpenWritten(w); else setOpen(r); }} saved={saved} onSave={toggleSave} />}
      {tab === 'saved' && <SavedCook />}
      {tab === 'saved' && <List items={(index ?? []).filter((r) => saved.includes(r.food.id))} empty={savedCook.length ? '' : 'Tap the heart on any recipe to keep it here.'} onOpen={(r) => { const w = writtenByName.get(r.name.toLowerCase()); if (w) setOpenWritten(w); else setOpen(r); }} saved={saved} onSave={toggleSave} hasMethod={(r) => writtenByName.has(r.name.toLowerCase())} />}
      {tab === 'ai' && <div className="mt-4"><RecipeView aiOnly /></div>}
      {tab === 'mine' && (
        <section className="mt-4">
          {aiSaved.length > 0 && (
            <div className="mb-3">
              <p className="mb-1.5 px-1 text-[14px] font-semibold text-silver">Made with the AI</p>
              <div className="card p-2">{aiSaved.map((r) => (
                <Link key={r.id} to={`/recipes?tab=ai&open=${r.id}`} className="flex items-center justify-between gap-3 rounded-2xl px-3 py-2.5" data-testid="my-ai-recipe">
                  <span className="min-w-0 truncate font-semibold">{r.recipe.title}</span><span className="shrink-0 text-[13px] text-silver">AI recipe</span>
                </Link>
              ))}</div>
            </div>
          )}
          {custom.length === 0 ? <div className="card p-5 text-[15px] text-silver">Recipes you create or import appear here, ready to log a serving or add to your meal plan. <Link to="/recipe" className="font-semibold text-accent">Create your first recipe</Link>.</div> : (
            <div className="card p-2">{custom.map((c) => (
              <Link key={c.id} to={`/my/${encodeURIComponent(c.id)}`} className="flex items-center gap-3 rounded-2xl px-2 py-2.5" data-testid="my-recipe">
                <DishPhoto name={c.name} className="h-12 w-12 shrink-0 rounded-2xl" width={96} />
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{c.name}</span><span className="num text-[13px] text-silver">{fmt(((c.per100.kcal ?? 0) * (c.portions?.[0]?.grams ?? 100)) / 100)} kcal · {fmt((c.per100.protein * (c.portions?.[0]?.grams ?? 100)) / 100)} g protein per {(c.portions?.[0]?.label ?? '100 g').replace(/^1 /, '')} · {c.recipe?.servings ?? 1} servings</span></span>
              </Link>
            ))}</div>
          )}
        </section>
      )}
      {open && <DishSheet r={open} onClose={() => setOpen(null)} saved={saved.includes(open.food.id)} onSave={() => toggleSave(open.food.id)} />}
      <RecipeSheet recipe={openWritten} onClose={() => setOpenWritten(null)} />
    </div>
  );
}

function Discover({ index, writtenByName, onOpen, saved, onSave }: { index: IndexedRecipe[] | null; writtenByName: Map<string, LibraryRecipe>; onOpen: (r: IndexedRecipe) => void; saved: string[]; onSave: (id: string) => void }) {
  const diet = useStore((s) => s.profile?.diet);
  const avoid = useAvoid();
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('All');
  const [type, setType] = useState<MealType | 'All'>('All');
  const [quick, setQuick] = useState<string[]>([]);
  const [mineDiet, setMineDiet] = useState(!!plantLevel(diet));
  const list = useMemo(() => {
    if (!index) return [];
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const out = index.filter((r) => {
      if (region !== 'All' && !cuisinesOf(r.country, r.cuisine).includes(region)) return false;
      if (type !== 'All' && r.type !== type) return false;
      if (words.length && !words.every((w) => `${r.name} ${r.country ?? ''} ${r.cuisine} ${r.ingredients.map((i) => i.name).join(' ')}`.toLowerCase().includes(w))) return false;
      const serv = r.food.portions?.[0]?.grams ?? 300;
      if (quick.includes('High protein') && r.food.per100.protein * serv / 100 < 25) return false;
      // Quick: 5 ingredients or fewer and not a long-simmered soup or stew (recipes carry no cooking times).
      if (quick.includes('Quick meals') && (r.ingredients.length > 5 || r.type === 'Soups & stews')) return false;
      if (quick.includes('Under 500 kcal') && (r.food.per100.kcal ?? 0) * serv / 100 >= 500) return false;
      if (quick.includes('Vegan') && !fitsDiet(r.food, 'vegan')) return false;
      if (quick.includes('Vegetarian') && !fitsDiet(r.food, 'vegetarian')) return false;
      if (quick.includes('Pescatarian') && !fitsDiet(r.food, 'pescatarian')) return false;
      if (quick.includes('With method') && !writtenByName.has(r.name.toLowerCase())) return false;
      if (mineDiet && diet && !fitsDiet(r.food, diet)) return false;
      return !foodAllergens(r.food, avoid).length;
    });
    if (!words.length) return region === 'All' ? worldMix(out) : out;
    // Searching: dishes named for it first ("fried rice" → Egg fried rice, Nasi goreng…), then ones that only use it.
    const phrase = words.join(' ');
    const rank = (r: IndexedRecipe) => { const n = `${r.name} ${(r.food.name.match(/\(([^)]*)\)/)?.[1] ?? '')}`.toLowerCase(); return n.includes(phrase) ? 0 : words.every((w) => n.includes(w)) ? 1 : 2; };
    return out.map((r, i) => ({ r, i, k: rank(r) })).sort((a, b) => a.k - b.k || a.i - b.i).map((x) => x.r);
  }, [index, q, region, type, quick, mineDiet, diet, avoid, writtenByName]);
  return (
    <section className="mt-4" data-testid="recipe-discover">
      <label className="relative block">
        <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-silver" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search recipes or ingredients" className="field !pl-11" aria-label="Search recipes" />
      </label>
      <AllergyGuard className="mt-2" />
      <div className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5">
        {['All', ...CUISINES.map(([c]) => c)].map((r) => <button key={r} onClick={() => { haptic(); setRegion(r); }} className={cx('chip !h-9 shrink-0 text-[14px]', region === r && 'chip-on')}>{r === 'All' ? 'All cuisines' : r}</button>)}
      </div>
      <div className="no-scrollbar -mx-5 mt-2 flex gap-2 overflow-x-auto px-5">
        {(['All', ...MEAL_TYPES] as const).map((t) => <button key={t} onClick={() => setType(t)} className={cx('chip !h-9 shrink-0 text-[14px]', type === t && 'chip-on')}>{t === 'All' ? 'All meals' : t === 'Mains' ? 'Lunch & dinner' : t}</button>)}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {['High protein', 'Quick meals', 'Under 500 kcal', 'Vegetarian', 'Vegan', 'Pescatarian', 'With method'].map((f) => <button key={f} onClick={() => setQuick((x) => (x.includes(f) ? x.filter((y) => y !== f) : [...x, f]))} className={cx('chip !h-8 !px-3 text-[13px]', quick.includes(f) && 'chip-on')}>{f}</button>)}
        {diet && diet !== 'all' && <button onClick={() => setMineDiet((v) => !v)} className={cx('chip !h-8 !px-3 text-[13px]', mineDiet && 'chip-on')}>Fits my diet</button>}
      </div>
      {index && !q && region === 'All' && type === 'All' && !quick.length && <Shelves index={index} diet={diet} onOpen={onOpen} />}
      <p className="mt-3 px-1 text-[13px] text-silver">{index ? `${list.length.toLocaleString()} recipes${!q && region === 'All' && type === 'All' && !quick.length ? ' (dishes plus their vegan, vegetarian and other-protein versions)' : ''}` : 'Loading recipes…'}</p>
      <List items={list} empty="No recipes match. Try fewer filters." onOpen={onOpen} saved={saved} onSave={onSave} hasMethod={(r) => writtenByName.has(r.name.toLowerCase())} />
    </section>
  );
}

function List({ items, empty, onOpen, saved, onSave, hasMethod }: { items: IndexedRecipe[]; empty: string; onOpen: (r: IndexedRecipe) => void; saved: string[]; onSave: (id: string) => void; hasMethod: (r: IndexedRecipe) => boolean }) {
  const [shown, setShown] = useState(30);
  useEffect(() => setShown(30), [items]);
  if (!items.length) return empty ? <p className="card mt-3 p-5 text-[15px] text-silver">{empty}</p> : null;
  return (
    <>
      <ul className="mt-2 grid grid-cols-1 gap-2.5">
        {items.slice(0, shown).map((r) => {
          const serv = r.food.portions?.[0];
          return (
            <li key={r.food.id} className="card flex items-center gap-3 p-3">
              <button onClick={() => { haptic(); onOpen(r); }} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <DishPhoto name={r.food.name} className="h-16 w-16 shrink-0 rounded-2xl" width={128} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-bold">{r.name}</span>
                  <span className="block truncate text-[13px] text-silver">{r.country ?? r.cuisine} · {r.type} · {hasMethod(r) ? 'full method' : 'ingredients only'}</span>
                  {serv && <span className="num mt-0.5 block text-[13px] font-semibold">{fmt(((r.food.per100.kcal ?? 0) * serv.grams) / 100)} kcal · {fmt((r.food.per100.protein * serv.grams) / 100)} g protein <span className="font-normal text-silver">per {serv.label}</span></span>}
                </span>
              </button>
              <button onClick={() => onSave(r.food.id)} aria-label={saved.includes(r.food.id) ? 'Remove from saved' : 'Save recipe'} className="grid h-10 w-10 shrink-0 place-items-center rounded-full"><Heart size={19} className={saved.includes(r.food.id) ? 'fill-accent text-accent' : 'text-dim'} /></button>
            </li>
          );
        })}
      </ul>
      {items.length > shown && <button onClick={() => setShown((n) => n + 30)} className="btn-ghost mt-3 w-full">Show more ({(items.length - shown).toLocaleString()} more)</button>}
    </>
  );
}

/** A database dish as a recipe: ingredients with amounts, nutrition per serving, log or plan it. */
function DishSheet({ r, onClose, saved, onSave }: { r: IndexedRecipe; onClose: () => void; saved: boolean; onSave: () => void }) {
  const [toGrocery, grocerySheet] = useAddToGrocery();
  const [log, setLog] = useState<{ food: Food; plan: boolean } | null>(null);
  const [count, setCount] = useState(1);
  const [prep, setPrep] = useState(false);
  const serv = r.food.portions?.[0] ?? { label: '100 g', grams: 100 };
  const per = (v: number | null | undefined) => ((v ?? 0) * serv.grams * count) / 100;
  const servings = r.yieldGrams ? Math.max(1, Math.round(r.yieldGrams / serv.grams)) : 1;
  if (log) return <FoodSheet food={log.food} date={todayKey()} preset={{ grams: Math.round((log.food.portions?.[0]?.grams ?? 300) * count), plan: log.plan }} onClose={() => { setLog(null); onClose(); }} />;
  return (
    <Sheet open onClose={onClose} title={r.name}>
      <div className="flex items-center gap-3">
        <DishPhoto name={r.food.name} className="h-[84px] w-[84px] shrink-0 rounded-2xl" width={168} />
        <div className="min-w-0 text-[14px] text-silver">
          <p className="font-semibold text-ink">{r.country ?? r.cuisine}{r.country && r.cuisine && !r.cuisine.includes(r.country) ? ` · ${r.cuisine}` : ''}</p>
          <p>{r.type}{r.yieldGrams ? ` · makes about ${servings} ${servings === 1 ? 'serving' : 'servings'} (${fmt(r.yieldGrams)} g cooked)` : ''}</p>
          <p>Serving: {serv.label}</p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-4 gap-2 text-center">
        {([['Calories', fmt(per(r.food.per100.kcal))], ['Protein', `${fmt(per(r.food.per100.protein))}g`], ['Carbs', `${fmt(per(r.food.per100.carbs))}g`], ['Fat', `${fmt(per(r.food.per100.fat))}g`]] as const).map(([l, v]) => (
          <div key={l} className="rounded-2xl bg-raised py-2.5"><p className="num text-[17px] font-extrabold">{v}</p><p className="text-[11px] text-silver">{l}</p></div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-center gap-3" aria-label="Servings">
        <button onClick={() => setCount((c) => Math.max(0.5, c - 0.5))} className="grid h-9 w-9 place-items-center rounded-full bg-raised text-[18px] font-bold" aria-label="Fewer servings">−</button>
        <span className="num min-w-[110px] text-center text-[15px] font-semibold">{count} {count === 1 ? 'serving' : 'servings'}</span>
        <button onClick={() => setCount((c) => c + 0.5)} className="grid h-9 w-9 place-items-center rounded-full bg-raised text-[18px] font-bold" aria-label="More servings">+</button>
      </div>
      <p className="mt-1 text-center text-[12px] text-dim">For {count === 1 ? 'one serving' : `${count} servings`} ({fmt(serv.grams * count)} g), from the measured ingredients below.</p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <button onClick={() => setLog({ food: r.food, plan: false })} className="btn-primary !h-12 text-sm"><BookOpen size={16} /> Log</button>
        <button onClick={() => setLog({ food: r.food, plan: true })} className="btn-ghost !h-12 text-sm"><CalendarPlus size={16} /> Plan</button>
        <button onClick={onSave} className="btn-ghost !h-12 text-sm"><Heart size={16} className={saved ? 'fill-accent text-accent' : ''} /> {saved ? 'Saved' : 'Save'}</button>
      </div>
      <p className="mt-5 text-[16px] font-bold">Ingredients{r.yieldGrams ? ` (whole recipe, ${fmt(r.yieldGrams)} g cooked)` : ''}</p>
      <ul className="mt-2 divide-y divide-line text-[15px]">
        {r.ingredients.map((i, k) => <li key={k} className="flex justify-between gap-3 py-2"><span className="min-w-0">{i.name.split(',').slice(0, 3).join(',')}</span><span className="num shrink-0 text-silver">{fmt(i.grams)} g</span></li>)}
      </ul>
      <button onClick={() => {
        const f = r.yieldGrams ? (serv.grams * count) / r.yieldGrams : 1;
        toGrocery(r.ingredients.map((i) => makeItem(i.name, i.grams * f, 'g', { from: [splitName(r.food.name).title] })), splitName(r.food.name).title, (n) => `Ingredients for ${count} serving${count === 1 ? '' : 's'} added to “${n}”`);
      }} className="btn-ghost mt-3 w-full !h-11 text-sm" data-testid="recipe-to-grocery"><ShoppingBasket size={16} /> Add ingredients to grocery list</button>
      <button onClick={() => setPrep(true)} className="btn-ghost mt-2 w-full !h-11 text-sm" data-testid="recipe-meal-prep"><CalendarPlus size={16} /> Meal prep: plan over several days</button>
      <MealPrepSheet food={r.food} servingGrams={serv.grams} maxServings={r.yieldGrams ? servings : undefined} open={prep} onClose={() => setPrep(false)} />
      {grocerySheet}
      <p className="mt-4 rounded-2xl bg-raised p-3 text-[13px] leading-relaxed text-silver"><ChefHat size={14} className="mr-1 inline" />Step-by-step method isn’t written for this dish yet. Ingredients and amounts are the measured standard recipe; cook it your usual way, or tap <b>Plan</b> to add it to a day.</p>
    </Sheet>
  );
}

/** The world's best-known dishes, picked by name, so Discover opens on food people recognise. */
const POPULAR = ['Margherita pizza', 'Spaghetti carbonara', 'Chicken tikka masala', 'Tofu pad thai', 'Sushi platter', 'Beef tacos', 'Beef pho', 'Mixed paella',
  'Butter chicken with naan', 'Miso ramen', 'Fish and chips', 'Chicken biryani', 'Beef bibimbap', 'Falafel plate', 'Shakshuka', 'Lasagne verdi', 'Beef burrito', 'Chicken shawarma plate',
  'Egg fried rice', 'Moussaka', 'Feijoada', 'Peking duck', 'Gyoza'];

function Shelves({ index, diet, onOpen }: { index: IndexedRecipe[]; diet?: string; onOpen: (r: IndexedRecipe) => void }) {
  const day = Math.floor(Date.now() / 864e5);
  const cuisines = useStore((s) => s.profile?.cuisines);
  const { popular, forYou } = useMemo(() => {
    const byName = new Map<string, IndexedRecipe>();
    for (const r of index) { const k = r.name.toLowerCase(); if (!byName.has(k)) byName.set(k, r); }
    const popular = POPULAR.map((n) => byName.get(n.toLowerCase()) ?? index.filter((r) => r.name.toLowerCase().startsWith(n.toLowerCase()) && !/vegan|vegetarian/i.test(r.name)).sort((a, b) => a.name.length - b.name.length)[0]).filter((r): r is IndexedRecipe => !!r);
    // Recommended: high protein for one serving, fits the person's diet, a different set each day.
    const fit = index.filter((r) => mayOffer(r.food.name, cuisines, r.country, r.cuisine) && (r.food.per100.protein * (r.food.portions?.[0]?.grams ?? 300)) / 100 >= 25 && (!diet || diet === 'all' || fitsDiet(r.food, diet as never)));
    const forYou = Array.from({ length: 10 }, (_, i) => fit[(day * 53 + i * 211) % Math.max(1, fit.length)]).filter((r, i, a) => r && a.findIndex((x) => x?.food.id === r.food.id) === i);
    return { popular, forYou };
  }, [index, diet, day, cuisines]);
  const Row = ({ title, items, id }: { title: string; items: IndexedRecipe[]; id: string }) => (items.length ? (
    <section className="mt-4" data-testid={id}>
      <h2 className="px-1 text-[17px] font-bold">{title}</h2>
      <div className="no-scrollbar -mx-5 mt-2 flex gap-3 overflow-x-auto px-5 pb-1">
        {items.map((r) => {
          const g = r.food.portions?.[0]?.grams ?? 300;
          return (
            <button key={r.food.id} onClick={() => { haptic(); onOpen(r); }} className="card w-[148px] shrink-0 overflow-hidden text-left transition active:scale-[.98]">
              <DishPhoto name={r.food.name} category={r.food.category} className="h-[96px] w-full" />
              <div className="p-2.5">
                <p className="line-clamp-2 text-[14px] font-bold leading-snug">{r.name}</p>
                <p className="num mt-1 text-[12px] text-silver">{fmt(((r.food.per100.kcal ?? 0) * g) / 100)} kcal · {fmt((r.food.per100.protein * g) / 100)} g protein</p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  ) : null);
  return (<><Row title="Popular around the world" items={popular} id="recipes-popular" /><Row title="Recommended for you" items={forYou} id="recipes-for-you" /></>);
}

/** Browsing with no search or cuisine chosen: take dishes in turn from every region, so the list opens on food from all over the world. */
function worldMix(list: IndexedRecipe[]): IndexedRecipe[] {
  const groups = new Map<string, IndexedRecipe[]>();
  for (const r of list) { const k = cuisinesOf(r.country, r.cuisine).find((c) => c !== 'Nigerian' && c !== 'Ghanaian') ?? 'Other'; (groups.get(k) ?? groups.set(k, []).get(k)!).push(r); }
  const order = ['European', 'East Asian', 'Latin American', 'Middle Eastern', 'American', 'South Asian', 'Mediterranean', 'Southeast Asian', 'British & Irish', 'Caribbean', 'African', 'Oceania'];
  const lanes = [...groups.entries()].sort(([a], [b]) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99)).map(([, v]) => v);
  const out: IndexedRecipe[] = [];
  for (let i = 0; out.length < list.length; i++) for (const lane of lanes) if (lane[i]) out.push(lane[i]);
  // Nobody asked for Nigerian dishes here: they stay findable, after everything else.
  const nigerian = out.filter((r) => isNigerian(r.name, r.country, r.cuisine));
  return wantsNigerian(useStore.getState().profile?.cuisines) ? out : [...out.filter((r) => !nigerian.includes(r)), ...nigerian];
}

/** Saved recipes from the Recipes tab (the full recipes with steps), then the ones opened lately. */
function SavedCook() {
  const list = useSavedCook();
  const [recent] = useState(recentlyViewed);
  const [open, setOpen] = useState<CookCard | null>(null);
  const plus = useHasTier('plus');
  const lately = recent.filter((r) => !list.some((s) => s.id === r.id)).slice(0, 6);
  if (!list.length && !lately.length) return null;
  return (
    <section className="mt-4" data-testid="saved-cook">
      {list.length > 0 && <div className="grid gap-2.5">{list.map((r) => <CookRow key={r.id} r={r} locked={r.plus && !plus} onOpen={() => setOpen(r)} />)}</div>}
      {lately.length > 0 && (
        <>
          <p className="mb-2 mt-5 px-1 text-[15px] font-bold">Recently viewed</p>
          <div className="grid gap-2.5" data-testid="recent-cook">{lately.map((r) => <CookRow key={r.id} r={r} locked={r.plus && !plus} onOpen={() => setOpen(r)} />)}</div>
        </>
      )}
      <CookSheet card={open} locked={!!open?.plus && !plus} onClose={() => setOpen(null)} />
    </section>
  );
}
