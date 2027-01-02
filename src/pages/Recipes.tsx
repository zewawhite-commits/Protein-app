import { energy, energyNum } from '@/lib/show';
import { isNigerian, mayOffer, wantsNigerian } from '@/lib/tastes';
import { MealPrepSheet } from '@/components/MealPrep';
import { makeItem } from '@/lib/grocery';
import { useAddToGrocery } from '@/components/grocery/AddToGrocery';
import { splitName } from '@/lib/foods';
import { RecipeView } from '@/components/RecipeView';
import { CookBook, CookRow, CookSheet, cardOf, recentlyViewed, useSavedCook, type CookCard } from '@/components/CookBook';
import { useHasTier } from '@/lib/perks';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BackButton } from '@/components/BackHeader';
import { goBack } from '@/lib/back';
import { BookOpen, CalendarPlus, ChefHat, Download, Heart, Plus, ShoppingBasket } from 'lucide-react';
import { useAllFoods } from '@/lib/hooks';
import { useStore } from '@/store/useStore';
import { todayKey } from '@/lib/dates';
import { DIET_INFO, fitsDiet } from '@/lib/goals';
import { foodAllergens } from '@/lib/allergens';
import { CUISINES, MEAL_TYPES, cuisinesOf, buildIndex, type IndexedRecipe, type MealType } from '@/lib/recipeIndex';
import { loadLibrary, RecipeSheet, type LibraryRecipe } from '@/components/RecipeLibrary';
import { DishPhoto } from '@/components/FoodIcon';
import { FoodSheet } from '@/components/FoodSheet';
import { AllergyGuard, useAvoid } from '@/components/Allergy';
import { Segmented, Sheet, fmt } from '@/components/ui';
import { ResultBar, SearchAndFilter } from '@/components/FilterMenu';
import { DIETS, KCAL, LIMITS_NOTE, NUTRITION, SORTS, dietFilter, fitsNutrition } from '@/lib/recipeFilters';
import { haptic, toast } from '@/components/fx';
import type { Food } from '@/lib/types';
import type { CookSave } from '@/lib/schedule';
import { standInNote } from '@/lib/recordTags';
import { RecipeCost } from '@/components/RecipeCost';
import { AddToCollection, CollectionList } from '@/components/Collections';

type Tab = 'cook' | 'discover' | 'mine' | 'saved' | 'ai';
const perServ = (f: Food, k: 'kcal' | 'protein') => (f.per100[k] == null ? null : ((f.per100[k] ?? 0) * (f.portions?.[0]?.grams ?? 100)) / 100);
const dishCard = (r: IndexedRecipe): Omit<CookSave, 'createdAt'> => ({ id: r.food.id, name: r.name, kind: 'dish', kcal: perServ(r.food, 'kcal'), protein: perServ(r.food, 'protein') });

/** Recipes: browse 12,000+ measured dishes from every region, your own recipes and saved favourites. Free for everyone. */
export default function Recipes() {
  const [adding, setAdding] = useState(false);
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'cook';
  const foods = useAllFoods();
  const index = useMemo(() => (foods ? buildIndex(foods) : null), [foods]);
  const [written, setWritten] = useState<LibraryRecipe[]>([]);
  useEffect(() => { loadLibrary().then(setWritten, () => undefined); }, []);
  const writtenByName = useMemo(() => new Map(written.map((r) => [r.name.toLowerCase(), r])), [written]);
  const savedAll = useStore((s) => s.savedCooks);
  const saved = useMemo(() => savedAll.filter((x) => x.kind === 'dish').map((x) => x.id), [savedAll]);
  const savedCook = useSavedCook();
  const toggleSaveCook = useStore((s) => s.toggleSavedCook);
  const toggleSave = (id: string) => { const r = index?.find((x) => x.food.id === id); toast(saved.includes(id) ? 'Removed from saved recipes' : 'Saved. Find it under Saved.'); toggleSaveCook(r ? dishCard(r) : { id, name: '', kind: 'dish' }); };
  const plus = useHasTier('plus');
  const [openCook, setOpenCook] = useState<CookCard | null>(null);
  const [open, setOpen] = useState<IndexedRecipe | null>(null);
  // Opened from a link (Home recipe ideas): show that dish.
  useEffect(() => { const id = params.get('open'); if (id && index) { const r = index.find((x) => x.food.id === id); if (r) { const w = writtenByName.get(r.name.toLowerCase()); if (w) setOpenWritten(w); else setOpen(r); } } }, [index, params, writtenByName]);
  const [openWritten, setOpenWritten] = useState<LibraryRecipe | null>(null);
  const allCustom = useStore((s) => s.customFoods);
  const custom = useMemo(() => allCustom.filter((c) => c.recipe && !c.archived), [allCustom]);
  const aiSaved = useStore((s) => s.savedRecipes);
  const show = (r: IndexedRecipe) => { const w = writtenByName.get(r.name.toLowerCase()); if (w) setOpenWritten(w); else setOpen(r); };
  const resolveCard = useCallback((id: string) => {
    const r = index?.find((x) => x.food.id === id); if (r) return dishCard(r);
    const c = custom.find((x) => x.id === id); return c ? { id, name: c.name, kind: 'mine' as const, kcal: perServ(c, 'kcal'), protein: perServ(c, 'protein') } : undefined;
  }, [index, custom]);
  const openCard = (c: CookSave) => {
    if (c.kind === 'mine') { if (custom.some((x) => x.id === c.id)) nav(`/my/${encodeURIComponent(c.id)}`); else toast('You deleted this recipe'); return; }
    if (c.kind === 'dish') { const r = index?.find((x) => x.food.id === c.id); if (r) show(r); else toast(index ? 'This dish isn’t in the app any more' : 'Still loading. Try again in a moment.'); return; }
    setOpenCook(cardOf(c));
  };
  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-24">
      <header className="pt-safe flex items-center gap-3 pb-3">
        <BackButton onClick={() => goBack(nav)} />
        <h1 className="flex-1 page-title">Recipes</h1>
        <button onClick={() => { haptic(); setAdding(true); }} className="btn-primary !h-11 !px-4 text-[15px]" data-testid="recipe-add"><Plus size={18} /> Add</button>
      </header>
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a recipe">
        <div className="card divide-y divide-line px-4" data-testid="recipe-tools">
          <Link to="/recipe" className="flex min-h-14 items-center gap-3 font-semibold"><Plus size={19} className="text-accent" /> Create recipe</Link>
          <Link to="/recipe?import=1" className="flex min-h-14 items-center gap-3 font-semibold"><Download size={19} className="text-accent" /> Import from a link</Link>
          <button onClick={() => { setAdding(false); setParams({ tab: 'ai' }, { replace: true }); }} className="flex min-h-14 w-full items-center gap-3 text-left font-semibold"><ChefHat size={19} className="text-accent" /> Create with AI <span className="ml-auto text-[12px] font-bold text-accent">PLUS</span></button>
        </div>
      </Sheet>
      <div><Segmented<Tab> full value={tab} onChange={(t) => setParams({ tab: t }, { replace: true })} options={[{ value: 'cook', label: 'Recipes' }, { value: 'discover', label: 'Dishes' }, { value: 'mine', label: 'My recipes' }, { value: 'saved', label: `Saved${saved.length + savedCook.length ? ` (${saved.length + savedCook.length})` : ''}` }]} /></div>
      {tab === 'cook' && <CookBook />}
      {tab === 'discover' && <Discover index={index} writtenByName={writtenByName} onOpen={(r) => { const w = writtenByName.get(r.name.toLowerCase()); if (w) setOpenWritten(w); else setOpen(r); }} saved={saved} onSave={toggleSave} />}
      {tab === 'saved' && <CollectionList resolve={resolveCard} onOpen={openCard} />}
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
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{c.name}</span><span className="num text-[13px] text-silver">{energy(((c.per100.kcal ?? 0) * (c.portions?.[0]?.grams ?? 100)) / 100)} · {fmt((c.per100.protein * (c.portions?.[0]?.grams ?? 100)) / 100)} g protein per {(c.portions?.[0]?.label ?? '100 g').replace(/^1 /, '')} · {c.recipe?.servings ?? 1} servings</span></span>
              </Link>
            ))}</div>
          )}
        </section>
      )}
      {open && <DishSheet r={open} onClose={() => setOpen(null)} saved={saved.includes(open.food.id)} onSave={() => toggleSave(open.food.id)} />}
      <RecipeSheet recipe={openWritten} onClose={() => setOpenWritten(null)} />
      <CookSheet card={openCook} locked={!!openCook?.plus && !plus} onClose={() => setOpenCook(null)} />
    </div>
  );
}

/** What one serving of a dish has; a value the records don't have stays empty. */
function perServing(r: IndexedRecipe) {
  const g = (r.food.portions?.[0]?.grams ?? 300) / 100, of = (v: number | null | undefined) => (v == null ? null : v * g), p = r.food.per100;
  return { kcal: of(p.kcal), protein: of(p.protein), carbs: of(p.carbs), fat: of(p.fat), fiber: of(p.fiber), iron: of(p.iron) };
}

function Discover({ index, writtenByName, onOpen, saved, onSave }: { index: IndexedRecipe[] | null; writtenByName: Map<string, LibraryRecipe>; onOpen: (r: IndexedRecipe) => void; saved: string[]; onSave: (id: string) => void }) {
  const diet = useStore((s) => s.profile?.diet);
  const avoid = useAvoid();
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('All');
  const [type, setType] = useState<MealType | 'All'>('All');
  const mine = dietFilter(diet);
  const [nutrition, setNutrition] = useState<string[]>([]);
  const [kcal, setKcal] = useState('');
  const [eat, setEat] = useState<string>(mine);
  const [other, setOther] = useState<string[]>([]);
  const [sort, setSort] = useState('');
  const list = useMemo(() => {
    if (!index) return [];
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const out = index.filter((r) => {
      if (region !== 'All' && !cuisinesOf(r.country, r.cuisine).includes(region)) return false;
      if (type !== 'All' && r.type !== type) return false;
      if (words.length && !words.every((w) => `${r.name} ${r.country ?? ''} ${r.cuisine} ${r.ingredients.map((i) => i.name).join(' ')}`.toLowerCase().includes(w))) return false;
      if (!fitsNutrition(perServing(r), nutrition, kcal)) return false;
      if (other.includes('few') && r.ingredients.length > 5) return false;
      if (other.includes('method') && !writtenByName.has(r.name.toLowerCase())) return false;
      if (eat && !fitsDiet(r.food, eat as Parameters<typeof fitsDiet>[1])) return false;
      return !foodAllergens(r.food, avoid).length;
    });
    if (sort) return out.map((r) => ({ r, v: perServing(r)[sort === 'kcal' ? 'kcal' : 'protein'] })).sort((a, b) => (a.v == null ? 1 : b.v == null ? -1 : sort === 'kcal' ? a.v - b.v : b.v - a.v)).map((x) => x.r);
    if (!words.length) return region === 'All' ? worldMix(out) : out;
    // Searching: dishes named for it first ("fried rice" → Egg fried rice, Nasi goreng…), then ones that only use it.
    const phrase = words.join(' ');
    const rank = (r: IndexedRecipe) => { const n = `${r.name} ${(r.food.name.match(/\(([^)]*)\)/)?.[1] ?? '')}`.toLowerCase(); return n.includes(phrase) ? 0 : words.every((w) => n.includes(w)) ? 1 : 2; };
    return out.map((r, i) => ({ r, i, k: rank(r) })).sort((a, b) => a.k - b.k || a.i - b.i).map((x) => x.r);
  }, [index, q, region, type, nutrition, kcal, eat, other, sort, avoid, writtenByName]);
  return (
    <section className="mt-4" data-testid="recipe-discover">
      <SearchAndFilter q={q} setQ={setQ} placeholder="Search dishes or ingredients" label="Search recipes" title="Filter dishes"
        quick={[['Nutrition', 'high_protein'], ['Nutrition', 'low_carb'], ['Nutrition', 'high_fibre'], ['Calories', '400'], ['Diet', 'vegetarian'], ['Diet', 'vegan'], ['Nutrition', 'low_fat']]}
        result={!index ? undefined : list.length ? `Show ${list.length.toLocaleString()} dish${list.length === 1 ? '' : 'es'}` : 'No matches'} groups={[
          { title: 'Nutrition', multi: true, options: NUTRITION, value: nutrition, onChange: setNutrition, note: LIMITS_NOTE },
          { title: 'Calories', options: KCAL, value: kcal ? [kcal] : [], onChange: (v) => setKcal(v[0] ?? '') },
          { title: 'Diet', options: mine && !DIETS.some(([d]) => d === mine) ? [[mine, DIET_INFO[mine as keyof typeof DIET_INFO].label], ...DIETS] : DIETS, value: eat ? [eat] : [], onChange: (v) => setEat(v[0] ?? '') },
          { title: 'Meal', options: MEAL_TYPES.map((t) => [t, t === 'Mains' ? 'Lunch & dinner' : t] as [string, string]), value: type === 'All' ? [] : [type], onChange: (v) => setType((v[0] as MealType | undefined) ?? 'All') },
          { title: 'Cooking', multi: true, options: [['few', '5 ingredients or fewer'], ['method', 'With cooking steps']], value: other, onChange: setOther },
          { title: 'Cuisine', options: CUISINES.map(([c]) => [c, c] as [string, string]), value: region === 'All' ? [] : [region], onChange: (v) => setRegion(v[0] ?? 'All') },
        ]} />
      <AllergyGuard className="mt-2" />
      {index && !q && region === 'All' && type === 'All' && !nutrition.length && !kcal && !other.length && eat === mine && !sort && <Shelves index={index} diet={diet} onOpen={onOpen} />}
      <ResultBar text={index ? `${list.length.toLocaleString()} dish${list.length === 1 ? '' : 'es'}` : 'Loading dishes…'} sort={sort} setSort={setSort} options={SORTS.filter(([v]) => v !== 'time')} />
      <List items={list} empty={index ? 'No dishes match. Try fewer filters.' : ''} show={nutrition} onOpen={onOpen} saved={saved} onSave={onSave} hasMethod={(r) => writtenByName.has(r.name.toLowerCase())} />
    </section>
  );
}

/** The number a filter is about, shown on the row so people can see why a dish is there. */
const NUMBER_FOR = [['low_carb', 'carbs', 'g carbs'], ['high_fibre', 'fiber', 'g fibre'], ['low_fat', 'fat', 'g fat'], ['high_iron', 'iron', 'mg iron']] as const;

function List({ items, empty, onOpen, saved, onSave, hasMethod, show = [] }: { show?: string[]; items: IndexedRecipe[]; empty: string; onOpen: (r: IndexedRecipe) => void; saved: string[]; onSave: (id: string) => void; hasMethod: (r: IndexedRecipe) => boolean }) {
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
                  <span className="block truncate text-[17px] font-bold">{r.name}</span>
                  <span className="block truncate text-[13px] text-silver">{r.country ?? r.cuisine} · {r.type} · {hasMethod(r) ? 'full method' : 'ingredients only'}</span>
                  {serv && <span className="num mt-0.5 block text-[13px] font-semibold">{energy(((r.food.per100.kcal ?? 0) * serv.grams) / 100)} · {fmt((r.food.per100.protein * serv.grams) / 100)} g protein{NUMBER_FOR.filter(([k, f]) => show.includes(k) && perServing(r)[f] != null).map(([, f, l]) => ` · ${fmt(perServing(r)[f]!, f === 'iron' ? 1 : 0)} ${l}`).join('')} <span className="font-normal text-silver">per {serv.label.replace(/^1 /, '')}</span></span>}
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
        {([['Calories', fmt(energyNum(per(r.food.per100.kcal)))], ['Protein', `${fmt(per(r.food.per100.protein))}g`], ['Carbs', `${fmt(per(r.food.per100.carbs))}g`], ['Fat', `${fmt(per(r.food.per100.fat))}g`]] as const).map(([l, v]) => (
          <div key={l} className="rounded-2xl bg-raised py-2.5"><p className="num text-[17px] font-extrabold">{v}</p><p className="text-[12px] text-silver">{l}</p></div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-center gap-3" aria-label="Servings">
        <button onClick={() => setCount((c) => Math.max(0.5, c - 0.5))} className="grid h-9 w-9 place-items-center rounded-full bg-raised text-[17px] font-bold" aria-label="Fewer servings">−</button>
        <span className="num min-w-[110px] text-center text-[15px] font-semibold">{count} {count === 1 ? 'serving' : 'servings'}</span>
        <button onClick={() => setCount((c) => c + 0.5)} className="grid h-9 w-9 place-items-center rounded-full bg-raised text-[17px] font-bold" aria-label="More servings">+</button>
      </div>
      <p className="mt-1 text-center text-[13px] text-dim">For {count === 1 ? 'one serving' : `${count} servings`} ({fmt(serv.grams * count)} g), from the measured ingredients below.</p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <button onClick={() => setLog({ food: r.food, plan: false })} className="btn-primary !h-12 text-sm"><BookOpen size={16} /> Log</button>
        <button onClick={() => setLog({ food: r.food, plan: true })} className="btn-ghost !h-12 text-sm"><CalendarPlus size={16} /> Plan</button>
        <button onClick={onSave} className="btn-ghost !h-12 text-sm"><Heart size={16} className={saved ? 'fill-accent text-accent' : ''} /> {saved ? 'Saved' : 'Save'}</button>
      </div>
      <AddToCollection card={dishCard(r)} />
      <p className="mt-5 text-[17px] font-bold">Ingredients{r.yieldGrams ? ` (whole recipe, ${fmt(r.yieldGrams)} g cooked)` : ''}</p>
      <ul className="mt-2 divide-y divide-line text-[15px]">
        {r.ingredients.map((i, k) => <li key={k} className="flex justify-between gap-3 py-2"><span className="min-w-0">{i.name.split(',').slice(0, 3).join(',')}</span><span className="num shrink-0 text-silver">{fmt(i.grams)} g</span></li>)}
      </ul>
      {standInNote(r.food.sourceNote) && <p className="mt-2 text-[13px] leading-relaxed text-silver">{standInNote(r.food.sourceNote)}</p>}
      {r.yieldGrams && <RecipeCost ingredients={r.ingredients} servings={r.yieldGrams / serv.grams} />}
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
                <p className="num mt-1 text-[13px] text-silver">{energy(((r.food.per100.kcal ?? 0) * g) / 100)} · {fmt((r.food.per100.protein * g) / 100)} g protein</p>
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
