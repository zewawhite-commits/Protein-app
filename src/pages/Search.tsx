import { energy } from '@/lib/show';
import { findGuides } from '@/lib/wellness';
import { GuideRow } from '@/components/Wellness';
import { targetsFor } from '@/lib/dayTargets';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BackButton } from '@/components/BackHeader';
import { goBack } from '@/lib/back';
import { BookOpen, Camera, ChefHat, ChevronRight, Clock, Heart, Loader2, MessageCircle, Mic, Plus, Scale, Search as SearchIcon, ShoppingBasket, SlidersHorizontal, Utensils, X } from 'lucide-react';
import { useStore, goalOn } from '@/store/useStore';
import { useAllFoods, useFoodDb } from '@/lib/hooks';
import { confidentMatch, splitName } from '@/lib/foods';
import { searchInOrder } from '@/lib/searchOrder';
import { dbServing } from '@/lib/dbServing';
import { AddOrCustomise, RowActions, quickAdd } from '@/components/QuickAdd';
import { buildIndex, CUISINES, type IndexedRecipe } from '@/lib/recipeIndex';
import { gramsFor } from '@/lib/describe';
import { sumEntries } from '@/lib/nutrition';
import { fitsDiet } from '@/lib/goals';
import { addDays, todayKey } from '@/lib/dates';
import { toCookWith } from '@/lib/leftovers';
import { addToActiveList, makeItem } from '@/lib/grocery';
import { eatenOf } from '@/lib/diary';
import { clearSearchHistory, findPlaces, forgetSearch, parseSearch, rememberSearch, searchHistory, type ParsedSearch } from '@/lib/universalSearch';
import { SR, type Recognizer } from '@/components/VoiceSheet';
import { FoodSheet } from '@/components/FoodSheet';
import { WorldProducts } from './AddFood';
import { isProductName } from '@/lib/useMoreFoods';
import { packCode } from '@/lib/packPhotos';
import { FoodVisual } from '@/components/FoodIcon';
import { Sheet, cx, fmt } from '@/components/ui';
import { toast } from '@/components/fx';
import type { CustomFood, Diet, Food } from '@/lib/types';

type Tab = 'all' | 'foods' | 'recipes' | 'ingredients' | 'mine';
const TABS: [Tab, string][] = [['all', 'All'], ['foods', 'Foods'], ['recipes', 'Recipes'], ['ingredients', 'Ingredients'], ['mine', 'My Foods']];

/** Single ingredients you'd buy or cook with, as opposed to dishes and ready meals. */
const INGREDIENT_CAT = /spices|herbs|fats and oils|fruits?\b|vegetables|nut and seed|nuts and seeds|legumes|cereal grains|poultry products|beef products|pork products|lamb|finfish|shellfish|dairy and egg|^eggs|^fish$|beans, peas|^rice$|sugars|milk|cheese|west africa|tomatoes|carrots|onions|broccoli|spinach|cabbage|apples|bananas|berries|citrus|mango|^pork$|ground beef|beef, excludes/i;
const DISH_CAT = /dishes|mixed|meals|entrees|sandwich|pizza|burgers|soups|fast foods|restaurant|world dishes|burritos/i;
export const isIngredient = (f: Food) => f.source !== 'recipe' && !DISH_CAT.test(f.category) && INGREDIENT_CAT.test(f.category);

const GROUPS: [string, RegExp][] = [
  ['Meat & poultry', /poultry|beef|pork|lamb|chicken|turkey|sausage|bacon|meat|organ/i],
  ['Fish & seafood', /fish|shellfish|seafood/i],
  ['Dairy & eggs', /dairy|milk|cheese|yogurt|egg|cream/i],
  ['Grains, bread & pasta', /grain|cereal|bread|pasta|rice|tortilla|bagel|oat|roll|starchy roots/i],
  ['Fruit', /fruit|apple|banana|berr|citrus|melon|mango|pear|pineapple|grape|peach/i],
  ['Vegetables', /vegetable|tomato|carrot|broccoli|spinach|lettuce|cabbage|onion|corn|potato/i],
  ['Beans, nuts & seeds', /legume|bean|nut|seed|soy/i],
  ['Drinks', /beverage|drink|juice|coffee|tea|water|smoothie/i],
  ['Snacks & sweets', /snack|sweet|candy|cookie|cake|chip|cracker|ice cream|dessert|pastr/i],
  ['Dishes & meals', /dish|mixed|meal|entree|soup|pizza|burger|sandwich|restaurant|fast food/i],
];

interface Filters { complete?: boolean; maxKcal?: number; minProtein?: number; maxCarbs?: number; maxFat?: number; group?: string; cuisine?: string; diet?: Diet }

const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 2);
const nameHas = (name: string, q: string) => { const n = words(name); const t = words(q); return t.length > 0 && t.every((w) => n.some((x) => x.startsWith(w) || (w.length > 3 && x.startsWith(w.replace(/s$/, ''))))); };
const per = (f: Food) => f.portions?.[0]?.grams ?? 100;

function useDebounced<T>(v: T, ms: number) {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}

/**
 * Nutivili Universal Search: foods, recipes, ingredients and your own foods in one place, plus
 * simple commands ("log two boiled eggs", "add tomatoes to my grocery list", "show my progress").
 * Every result says where it comes from; actions are confirmed before anything is saved.
 */
export default function SearchPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [text, setText] = useState(params.get('q') ?? '');
  /** The Food tab: the food database only (search it or browse a category); logging shortcuts live in the + menu. */
  const dbMode = params.get('db') === '1';
  const [tab, setTab] = useState<Tab>(dbMode ? 'foods' : 'all');
  const [filters, setFilters] = useState<Filters>({});
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [comparing, setComparing] = useState<Food[] | null>(null);
  const [picked, setPicked] = useState<Food[]>([]);
  const [open, setOpen] = useState<{ food: Food; grams?: number; customise?: boolean } | null>(null);
  const [history, setHistory] = useState(searchHistory);
  const [listening, setListening] = useState(false);
  const rec = useRef<Recognizer | null>(null);
  const q = useDebounced(text, 160);
  const parsed = useMemo(() => parseSearch(q), [q]);
  const { db, error } = useFoodDb();
  const all = useAllFoods();
  const index = useMemo(() => (all ? buildIndex(all) : null), [all]);
  const custom = useStore((s) => s.customFoods);
  const savedRecipes = useStore((s) => s.savedRecipes);
  const savedMeals = useStore((s) => s.savedMeals);
  const favIds = useStore((s) => s.favoriteFoodIds);
  const recentIds = useStore((s) => s.recentFoodIds);
  const pantry = useStore((s) => s.pantry);
  const diet = useStore((s) => s.profile?.diet);
  const toggleFav = useStore((s) => s.toggleFavorite);
  const nFilters = Object.values(filters).filter((v) => v != null && v !== '' && v !== 'all' && v !== false).length;

  const listen = () => {
    if (!SR) { toast('Voice isn’t available in this browser'); return; }
    if (listening) { rec.current?.stop(); return; }
    const r = new SR();
    r.lang = navigator.language || 'en-GB'; r.interimResults = true; r.continuous = false;
    r.onresult = (e) => setText(Array.from(e.results).map((x) => x[0].transcript).join(' ').trim());
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r; setListening(true);
    try { r.start(); } catch { setListening(false); }
  };
  useEffect(() => { if (params.get('voice') === '1') listen(); return () => rec.current?.abort?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setPicked([]); }, [q]);

  const remembered = useRef('');
  const remember = () => { const t = text.trim(); if (t && t.toLowerCase() !== remembered.current) { remembered.current = t.toLowerCase(); rememberSearch(t); setHistory(searchHistory()); } };

  const results = useMemo(() => {
    if (!db || !index) return null;
    const p = parsed;
    const passFood = (f: Food) => {
      const n = f.per100;
      return (!filters.complete || (n.kcal != null && n.carbs != null && n.fat != null && n.fiber != null))
        && (filters.maxKcal == null || (n.kcal != null && n.kcal <= filters.maxKcal))
        && (filters.minProtein == null || n.protein >= filters.minProtein)
        && (filters.maxCarbs == null || (n.carbs != null && n.carbs <= filters.maxCarbs))
        && (filters.maxFat == null || (n.fat != null && n.fat <= filters.maxFat))
        && (!filters.group || (GROUPS.find(([g]) => g === filters.group)?.[1].test(`${f.category} ${f.name}`) ?? true))
        && (!filters.diet || filters.diet === 'all' || fitsDiet(f, filters.diet));
    };
    /** Everyday foods first when browsing a category. */
    const common = new Set(db.quickPicks.map((f) => f.id));
    const found = p.query ? searchInOrder(p.query, { custom, limit: 120 }) : dbMode && filters.group && all ? all.filter((f) => f.source !== 'recipe' && passFood(f)).sort((a, b) => Number(!common.has(a.id)) - Number(!common.has(b.id)) || a.name.localeCompare(b.name)).slice(0, 200) : [];
    const seen = new Set<string>();
    const uniq = (f: Food) => { const k = `${f.name.toLowerCase()}|${f.per100.kcal}|${f.per100.protein}`; if (seen.has(k)) return false; seen.add(k); return true; };
    const foods = p.recipe || p.action?.kind === 'have' || p.action?.kind === 'pantry' ? [] : found.filter((f) => f.source !== 'recipe' && !('recipe' in f && (f as CustomFood).recipe)).filter(passFood).filter(uniq);
    const ingredients = foods.filter(isIngredient);

    // Recipes: the world recipe library (with spelling help from the food search), your own recipes and saved AI recipes.
    const wants = p.recipe;
    const servingK = (r: IndexedRecipe) => ((r.food.per100.kcal ?? 0) * per(r.food)) / 100;
    const servingP = (r: IndexedRecipe) => (r.food.per100.protein * per(r.food)) / 100;
    const have = p.action?.kind === 'have' ? p.action.items : p.action?.kind === 'pantry' ? toCookWith(pantry, todayKey()) : null;
    let lib: IndexedRecipe[];
    if (have) {
      const hs = have.map((h) => words(h)).filter((w) => w.length);
      lib = index.map((r) => ({ r, hit: hs.filter((h) => r.ingredients.some((i) => h.every((w) => words(i.name).some((x) => x.startsWith(w.replace(/s$/, '')))))).length,
        // Between recipes that use as much, the one with what's first to go off.
        soon: p.action?.kind === 'pantry' && hs[0] && r.ingredients.some((i) => hs[0].every((w) => words(i.name).some((x) => x.startsWith(w.replace(/s$/, ''))))) ? 1 : 0 }))
        .filter((x) => x.hit > 0).sort((a, b) => b.hit - a.hit || b.soon - a.soon || a.r.ingredients.length - b.r.ingredients.length).map((x) => x.r);
    } else if (p.query) {
      const ids = new Set(found.filter((f) => f.source === 'recipe').map((f) => f.id));
      lib = [...index.filter((r) => ids.has(r.food.id)), ...index.filter((r) => !ids.has(r.food.id) && nameHas(`${r.name} ${r.cuisine} ${r.country ?? ''}`, p.query))];
    } else lib = wants ? index : [];
    if (wants?.type) lib = lib.filter((r) => r.type === wants.type);
    if (wants?.maxKcal) lib = lib.filter((r) => servingK(r) <= wants.maxKcal!);
    if (wants?.minProtein) lib = lib.filter((r) => servingP(r) >= wants.minProtein!);
    if (wants?.highProtein) lib = lib.filter((r) => servingP(r) >= 25).sort((a, b) => servingP(b) - servingP(a));
    if (wants?.lowCal) lib = lib.filter((r) => servingK(r) <= 450).sort((a, b) => servingK(a) - servingK(b));
    if (filters.cuisine) lib = lib.filter((r) => r.cuisine.includes(filters.cuisine!) || r.country === filters.cuisine);
    if (filters.diet && filters.diet !== 'all') lib = lib.filter((r) => fitsDiet(r.food, filters.diet!));
    if (diet && diet !== 'all' && !filters.diet) lib = [...lib.filter((r) => fitsDiet(r.food, diet)), ...lib.filter((r) => !fitsDiet(r.food, diet))];
    // Closest names first: "jollof rice" before "Vegan Sierra Leone jollof rice"; variants only when asked for.
    if (p.query && !have && !wants?.highProtein && !wants?.lowCal) {
      const ql = p.query.toLowerCase();
      const variant = (n: string) => (/^(vegan|vegetarian) /i.test(n) && !/vegan|vegetarian/.test(ql) ? 1 : 0);
      const rank = (n: string) => { const x = n.toLowerCase(); return x === ql ? 0 : x.startsWith(ql) ? 1 : x.includes(ql) ? 2 : 3; };
      lib = lib.map((r, i) => ({ r, i })).sort((a, b) => variant(a.r.name) - variant(b.r.name) || rank(a.r.name) - rank(b.r.name) || a.r.name.length - b.r.name.length || a.i - b.i).map((x) => x.r);
    }
    const libSeen = new Set<string>();
    lib = lib.filter((r) => { const k = r.name.toLowerCase(); if (libSeen.has(k)) return false; libSeen.add(k); return true; }).slice(0, 40);

    const myRecipes = custom.filter((c) => c.recipe && !c.archived && (p.mine && !p.query ? true : p.query ? nameHas(c.name, p.query) : false));
    const aiRecipes = savedRecipes.filter((r) => (p.mine && !p.query ? true : p.query ? nameHas(r.recipe.title, p.query) : false));
    const myFoods = custom.filter((c) => !c.recipe && !c.archived && (p.mine && !p.query ? true : p.query ? nameHas(c.name, p.query) : false));
    const meals = savedMeals.filter((m) => (p.mine && !p.query ? true : p.query ? nameHas(m.name, p.query) || m.items.some((i) => nameHas(i.food.name, p.query)) : false));
    const favs = favIds.map((id) => db.byId.get(id)).filter((f): f is Food => !!f && (p.query ? nameHas(f.name, p.query) : !!p.mine));

    // "ingredients for chicken soup": that dish's own ingredient list.
    let dishIngredients: { recipe: { name: string; to: string }; items: { name: string; grams: number }[] } | null = null;
    if (p.action?.kind === 'ingredientsFor') {
      const dishName = p.action.dish;
      const mineR = custom.find((c) => c.recipe && !c.archived && nameHas(c.name, dishName));
      const libR = lib[0];
      if (mineR) dishIngredients = { recipe: { name: splitName(mineR.name).title, to: `/my/${encodeURIComponent(mineR.id)}` }, items: mineR.recipe!.ingredients.map((i) => ({ name: i.name, grams: i.grams })) };
      else if (libR) dishIngredients = { recipe: { name: libR.name, to: `/recipes?open=${encodeURIComponent(libR.food.id)}` }, items: libR.ingredients };
    }
    return { foods, ingredients, lib, myRecipes, aiRecipes, myFoods, meals, favs, dishIngredients };
  }, [db, index, parsed, filters, custom, savedRecipes, savedMeals, favIds, pantry, diet, dbMode, all]);

  const openFood = (f: Food) => {
    remember();
    const a = parsed.amount;
    const g = a ? gramsFor(f, a.qty, a.unit)?.grams : undefined;
    setOpen({ food: f, grams: g ?? undefined });
  };
  const toGrocery = (name: string, qty = 1, unit: 'g' | 'pcs' = 'pcs') => {
    const l = addToActiveList(useStore.getState(), [makeItem(splitName(name).title, qty, unit, { manual: true })], splitName(name).title);
    toast(`Added to “${l.name}”`, { action: { label: 'View', run: () => nav(`/grocery?list=${l.id}`) } });
  };

  const counts = results && {
    foods: results.foods.length, ingredients: results.ingredients.length + (results.dishIngredients?.items.length ?? 0),
    recipes: results.lib.length + results.myRecipes.length + results.aiRecipes.length,
    mine: results.myFoods.length + results.myRecipes.length + results.aiRecipes.length + results.meals.length + results.favs.length,
  };
  const total = counts ? counts.foods + counts.recipes + counts.mine + (results?.dishIngredients ? 1 : 0) + (dbMode ? 0 : findPlaces(q).length + findGuides(q).length) : 0;
  const empty = !text.trim() && !(dbMode && filters.group);
  const places = useMemo(() => findPlaces(q), [q]), guides = useMemo(() => findGuides(q).slice(0, 4), [q]);
  // Nothing to eat matches, so the guides are the answer.
  const guidesFirst = !!counts && !counts.foods && !counts.recipes && !counts.mine;
  const library = !dbMode && tab === 'all' && guides.length > 0 && <Section title="Wellness Library">{guides.map((g) => <div key={g.id} className="px-2"><GuideRow g={g} onOpen={remember} /></div>)}</Section>;
  const canCompare = tab === 'foods' || tab === 'ingredients';

  // "Nutella" is the jar: the product goes above dishes made with it.
  const productFirst = isProductName(parsed.query || q);
  const products = results && (tab === 'all' || tab === 'foods') && (
    <div data-testid="search-online"><WorldProducts query={(parsed.query || q).trim()} onPick={(f) => openFood(f)} have={results.foods} /></div>
  );
  const openCustomise = (f: Food) => { openFood(f); setOpen((o) => ({ food: f, grams: o?.grams, customise: true })); };
  const rowActions = { customise: openCustomise, add: (f: Food) => { if (parsed.amount || !quickAdd(f, { date: todayKey() })) openCustomise(f); } };
  return (
    <RowActions.Provider value={rowActions}>
    <div className="mx-auto max-w-lg animate-fade-up px-5 pb-32" data-testid="universal-search">
      <h1 className="sr-only">Search</h1>
      <header className="pt-safe sticky top-0 z-20 -mx-5 bg-bg/95 px-5 pb-2 pt-3 backdrop-blur">
        <div className="flex items-center gap-2">
          <BackButton onClick={() => goBack(nav)} />
          <form className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-full bg-surface pl-4 pr-1.5" style={{ boxShadow: 'var(--shadow)' }} onSubmit={(e) => { e.preventDefault(); remember(); (document.activeElement as HTMLElement | null)?.blur(); }}>
            <SearchIcon size={18} className="shrink-0 text-silver" />
            <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={dbMode ? 'Search the food database' : 'Search everything'} enterKeyHint="search" className="h-full min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-dim" aria-label="Search Nutivili" data-testid="search-input" />
            {text && <button type="button" onClick={() => setText('')} className="grid h-8 w-8 place-items-center rounded-full text-dim" aria-label="Clear search"><X size={16} /></button>}
            <button type="button" onClick={listen} className={cx('grid h-9 w-9 place-items-center rounded-full', listening ? 'bg-primary text-on-primary' : 'bg-raised text-ink')} aria-label={listening ? 'Stop listening' : 'Search by voice'}><Mic size={17} /></button>
          </form>
        </div>
        {dbMode && <h1 className="mt-3 text-[22px] font-extrabold tracking-tight" data-testid="food-db-title">Food database</h1>}
        {dbMode && (
          <div className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto" data-testid="food-db-groups">
            {GROUPS.map(([g]) => <button key={g} onClick={() => setFilters((f) => ({ ...f, group: f.group === g ? undefined : g }))} aria-pressed={filters.group === g} className={cx('chip !h-9 shrink-0 text-[13px]', filters.group === g && 'chip-on')} data-testid="food-db-group">{g}</button>)}
          </div>
        )}
        {!empty && (
          <div className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto" role="tablist">
            {(dbMode ? [] : TABS).map(([t, l]) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cx('chip !h-9 shrink-0 text-[13px]', tab === t && 'chip-on')} data-testid={`search-tab-${t}`}>{l}{counts && t !== 'all' ? ` ${Math.min(99, counts[t])}` : ''}</button>)}
            <button onClick={() => setFiltersOpen(true)} className={cx('chip !h-9 shrink-0 text-[13px]', nFilters > 0 && 'chip-on')} data-testid="search-filters"><SlidersHorizontal size={14} /> Filters{nFilters ? ` ${nFilters}` : ''}</button>
          </div>
        )}
      </header>

      {empty ? <EmptyState history={history} onPick={(s) => setText(s)} onForget={(s) => { forgetSearch(s); setHistory(searchHistory()); }} onClear={() => { clearSearchHistory(); setHistory([]); }} recentIds={recentIds} favIds={favIds} byId={db?.byId} custom={custom} onFood={openFood} />
        : error ? <p className="card mt-3 p-4 text-[14px] text-silver">Couldn’t load the food database. Check your connection and try again. <button onClick={() => location.reload()} className="font-semibold text-accent">Retry</button></p>
        : !results ? <p className="mt-6 flex items-center justify-center gap-2 text-[14px] text-silver"><Loader2 size={16} className="animate-spin" /> Loading foods…</p>
        : (
        <div className="mt-2 space-y-4" onClickCapture={remember}>
          {!dbMode && tab === 'all' && places.length > 0 && (
            <Section title="In the app">
              {places.map((pl) => <Link key={pl.label} to={pl.to} onClick={remember} className="flex items-center gap-3 rounded-2xl px-2 py-3 active:bg-raised/60" data-testid="search-place"><ChevronRight size={18} className="shrink-0 text-accent" /><span className="flex-1 text-[15px] font-semibold">{pl.label}</span></Link>)}
            </Section>
          )}
          <ActionCard parsed={parsed} foods={results.foods} custom={custom} onFood={openFood} onGrocery={toGrocery} dish={results.dishIngredients} />

          {guidesFirst && library}
          {productFirst && products}
          {(tab === 'all' || tab === 'foods') && results.foods.length > 0 && (
            <Section title="Foods" more={tab === 'all' && results.foods.length > 5 ? () => setTab('foods') : undefined}>
              {results.foods.slice(0, tab === 'all' ? 5 : 60).map((f) => (
                <FoodRow key={f.id} food={f} badge={f.source === 'custom' ? 'My food' : isIngredient(f) ? 'Ingredient' : 'Food'} onOpen={() => openFood(f)} fav={favIds.includes(f.id)} onFav={() => toggleFav(f.id)}
                  pick={canCompare ? { on: picked.some((x) => x.id === f.id), toggle: () => setPicked((p) => (p.some((x) => x.id === f.id) ? p.filter((x) => x.id !== f.id) : [...p, f].slice(-4))) } : undefined} />
              ))}
            </Section>
          )}
          {(tab === 'all' || tab === 'recipes') && (results.lib.length + results.myRecipes.length + results.aiRecipes.length) > 0 && (
            <Section title="Recipes" more={tab === 'all' && results.lib.length + results.myRecipes.length + results.aiRecipes.length > 4 ? () => setTab('recipes') : undefined}>
              {[
                ...results.myRecipes.map((c) => <LinkRow key={c.id} to={`/my/${encodeURIComponent(c.id)}`} name={c.name} badge="My recipe" sub={`${energy(((c.per100.kcal ?? 0) * per(c)) / 100)} · ${fmt((c.per100.protein * per(c)) / 100)} g protein per serving`} />),
                ...results.aiRecipes.map((r) => <LinkRow key={r.id} to={`/recipes?tab=ai&open=${r.id}`} name={r.recipe.title} badge="AI recipe" sub="Saved AI recipe · AI estimate" />),
                ...results.lib.map((r) => <LinkRow key={r.food.id} to={`/recipes?open=${encodeURIComponent(r.food.id)}`} name={r.name} badge="Recipe" sub={`${r.country ?? r.cuisine} · ${energy(((r.food.per100.kcal ?? 0) * per(r.food)) / 100)} · ${fmt((r.food.per100.protein * per(r.food)) / 100)} g protein per serving`}  onLog={() => openFood(r.food)} />),
              ].slice(0, tab === 'all' ? 4 : 60)}
            </Section>
          )}
          {tab === 'ingredients' && results.ingredients.length > 0 && (
            <Section title="Ingredients">
              {results.ingredients.slice(0, 60).map((f) => (
                <FoodRow key={f.id} food={f} badge="Ingredient" onOpen={() => openFood(f)}
                  extra={<span className="flex gap-1.5"><button onClick={(e) => { e.stopPropagation(); toGrocery(f.name, 100, 'g'); }} className="chip !h-8 !px-2.5 text-[13px]" aria-label={`Add ${f.name} to grocery list`} data-testid="ingredient-grocery"><ShoppingBasket size={13} /> Grocery</button><Link onClick={(e) => e.stopPropagation()} to={`/recipe?with=${encodeURIComponent(f.id)}&g=100`} className="chip !h-8 !px-2.5 text-[13px]" aria-label={`Add ${f.name} to a recipe`}><ChefHat size={13} /> Recipe</Link></span>}
                  pick={canCompare ? { on: picked.some((x) => x.id === f.id), toggle: () => setPicked((p) => (p.some((x) => x.id === f.id) ? p.filter((x) => x.id !== f.id) : [...p, f].slice(-4))) } : undefined} />
              ))}
            </Section>
          )}
          {(tab === 'all' || tab === 'mine') && counts!.mine > 0 && (
            <Section title="My Foods" more={tab === 'all' && counts!.mine > 4 ? () => setTab('mine') : undefined}>
              {[
                ...results.myFoods.map((c) => <LinkRow key={c.id} to={`/my/${encodeURIComponent(c.id)}`} name={c.name} badge="My food" sub={`${energy(c.per100.kcal ?? 0)} · ${fmt(c.per100.protein, 1)} g protein per 100 g`} />),
                ...results.myRecipes.map((c) => <LinkRow key={`r${c.id}`} to={`/my/${encodeURIComponent(c.id)}`} name={c.name} badge="My recipe" sub={`${c.recipe?.servings ?? 1} servings`} />),
                ...results.meals.map((m) => <LinkRow key={m.id} to="/add?tab=saved" name={m.name} badge="Saved meal" sub={`${m.items.length} item${m.items.length === 1 ? '' : 's'}`} />),
                ...results.favs.map((f) => <FoodRow key={`f${f.id}`} food={f} badge="Favourite" onOpen={() => openFood(f)} />),
                ...results.aiRecipes.map((r) => <LinkRow key={`a${r.id}`} to={`/recipes?tab=ai&open=${r.id}`} name={r.recipe.title} badge="AI recipe" sub="Saved AI recipe" />),
              ].slice(0, tab === 'all' ? 4 : 60)}
            </Section>
          )}
          {tab !== 'all' && total > 0 && counts![tab] === 0 && (
            <p className="card p-4 text-[14px] text-silver" data-testid="tab-empty">No {TABS.find(([t]) => t === tab)![1].toLowerCase()} for “{text.trim()}”.{' '}
              {(['foods', 'recipes', 'ingredients', 'mine'] as const).filter((t) => t !== tab && counts![t] > 0).map((t, i) => <span key={t}>{i ? ' · ' : 'See '}<button onClick={() => setTab(t)} className="font-semibold text-accent">{TABS.find(([x]) => x === t)![1]} ({counts![t]})</button></span>)}
            </p>
          )}
          {!productFirst && products}
          {!guidesFirst && library}
          {total === 0 && !parsed.action && <NoMatch q={text} />}
          {total === 0 && parsed.action && (parsed.action.kind === 'have' || parsed.action.kind === 'pantry') && <p className="card p-4 text-[14px] text-silver">{parsed.action.kind === 'pantry' && !pantry.length ? <>Your pantry is empty. <Link to="/grocery?pantry=1" className="font-semibold text-accent">Add what you keep at home</Link>.</> : 'No recipes use those ingredients yet.'}</p>}
        </div>
      )}

      {picked.length > 0 && canCompare && (
        <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+1rem)] z-30 px-4">
          <div className="mx-auto flex max-w-lg items-center gap-2 rounded-full bg-surface p-2 pl-4" style={{ boxShadow: 'var(--shadow)' }}>
            <span className="flex-1 text-[14px] font-semibold">{picked.length} selected</span>
            <button onClick={() => setPicked([])} className="chip !h-9 text-[13px]">Clear</button>
            <button disabled={picked.length < 2} onClick={() => setComparing(picked)} className="btn-primary !h-9 !px-4 text-[13px] disabled:opacity-40" data-testid="compare-open"><Scale size={14} /> Compare</button>
          </div>
        </div>
      )}
      <CompareSheet foods={comparing} onClose={() => setComparing(null)} />
      <FiltersSheet open={filtersOpen} onClose={() => setFiltersOpen(false)} value={filters} onChange={setFilters} />
      <FoodSheet food={open?.food ?? null} date={todayKey()} preset={open?.grams ? { grams: open.grams } : open?.customise ? { customise: true } : undefined} onClose={() => setOpen(null)} onSaved={() => setOpen(null)} onSwitchFood={(f) => setOpen((o) => ({ food: f, customise: o?.customise }))} />
    </div>
    </RowActions.Provider>
  );
}

function Section({ title, more, children }: { title: string; more?: () => void; children: React.ReactNode }) {
  return (
    <section data-testid={`search-section-${title.toLowerCase().replace(/\s+/g, '-')}`}>
      <div className="mb-1.5 flex items-center justify-between px-1">
        <p className="text-[14px] font-bold">{title}</p>
        {more && <button onClick={more} className="text-[13px] font-semibold text-accent">See all</button>}
      </div>
      <div className="card divide-y divide-line p-1">{children}</div>
    </section>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return <span className="shrink-0 rounded-full bg-raised px-2 py-0.5 text-[12px] font-semibold text-silver">{children}</span>;
}

function FoodRow({ food, badge, onOpen, fav, onFav, extra, pick }: { food: Food; badge: string; onOpen: () => void; fav?: boolean; onFav?: () => void; extra?: React.ReactNode; pick?: { on: boolean; toggle: () => void } }) {
  const n = food.per100;
  const { title, detail } = splitName(food.name);
  const sv = dbServing(food), k = sv.grams / 100;
  return (
    <div className="flex items-center gap-2 px-1.5 py-1.5" data-testid="search-food">
      {pick && <button onClick={pick.toggle} role="checkbox" aria-checked={pick.on} aria-label={`Compare ${title}`} className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 text-[13px] font-bold', pick.on ? 'border-accent bg-primary text-on-primary' : 'border-line')}>{pick.on ? '✓' : ''}</button>}
      <button onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <FoodVisual name={food.name} category={food.category} image={food.image} barcode={packCode(food)} fdcId={food.fdcId} size={48} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 block text-[15px] font-semibold leading-snug">{title}{/^(My food|Favourite)$/.test(badge) && <> <Badge>{badge}</Badge></>}</span>
          {detail && <span className="block truncate text-[13px] text-dim">{detail}</span>}
          <span className="num block text-[13px] text-silver">{sv.text} · {n.kcal == null ? '— kcal' : `${energy(n.kcal * k)}`}</span>
          <span className="num block text-[13px] text-accent">{fmt(n.protein * k, 1)} g protein</span>
          {extra && <span className="mt-1.5 block">{extra}</span>}
        </span>
      </button>
      {onFav && <button onClick={onFav} className="grid h-9 w-9 shrink-0 place-items-center rounded-full" aria-label={fav ? `Remove ${title} from favourites` : `Add ${title} to favourites`}><Heart size={16} className={fav ? 'fill-accent text-accent' : 'text-dim'} /></button>}
      {!pick && <AddOrCustomise food={food} title={title} />}
    </div>
  );
}

function LinkRow({ to, name, badge, sub, onLog }: { to: string; name: string; badge: string; sub: string; onLog?: () => void }) {
  return (
    <div className="flex items-center gap-1">
    <Link to={to} className="flex min-w-0 flex-1 items-center gap-3 px-1.5 py-1.5" data-testid="search-link">
      <FoodVisual name={name} size={42} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5"><span className="truncate text-[15px] font-semibold">{splitName(name).title}</span><Badge>{badge}</Badge></span>
        <span className="num block truncate text-[13px] text-silver">{sub}</span>
      </span>
      {!onLog && <ChevronRight size={16} className="shrink-0 text-dim" />}
    </Link>
    {onLog && <button onClick={onLog} className="chip !h-8 shrink-0 !px-3 text-[13px]" aria-label={`Log ${splitName(name).title}`} data-testid="search-log">Log</button>}
    </div>
  );
}

/** What the person asked to do, shown first, always with a button to confirm. */
function ActionCard({ parsed, foods, custom, onFood, onGrocery, dish }: { parsed: ParsedSearch; foods: Food[]; custom: CustomFood[]; onFood: (f: Food) => void; onGrocery: (name: string, qty?: number, unit?: 'g' | 'pcs') => void; dish: { recipe: { name: string; to: string }; items: { name: string; grams: number }[] } | null }) {
  const a = parsed.action;
  const entries = useStore((s) => s.entries);
  const profile = useStore((s) => s.profile);
  const goalHistory = useStore((s) => s.goalHistory);
  if (!a) return null;
  const card = (children: React.ReactNode) => <section className="card p-4" data-testid="search-action">{children}</section>;
  if (a.kind === 'log') {
    const f = confidentMatch([parsed.query], { custom }) ?? foods[0];
    const g = f && parsed.amount ? gramsFor(f, parsed.amount.qty, parsed.amount.unit) : null;
    return card(f ? (
      <>
        <p className="text-[13px] font-semibold text-silver">Log “{a.text}”</p>
        <p className="mt-1 text-[17px] font-bold">{splitName(f.name).title}{g ? <span className="num font-semibold text-silver"> · {fmt(g.grams)} g</span> : null}</p>
        {g && f.per100.kcal != null && <p className="num text-[13px] text-silver">{energy((f.per100.kcal * g.grams) / 100)} · {fmt((f.per100.protein * g.grams) / 100, 1)} g protein · from the food database</p>}
        <button onClick={() => onFood(f)} className="btn-primary mt-3 w-full !h-11" data-testid="action-log">Check amount, choose meal &amp; log</button>
      </>
    ) : <p className="text-[14px] text-silver">Couldn’t find “{a.text}” in the database. <Link to={`/add?q=${encodeURIComponent(parsed.query)}`} className="font-semibold text-accent">Search in Log food</Link></p>);
  }
  if (a.kind === 'grocery') {
    const f = foods[0];
    const name = f && words(f.name).some((w) => words(a.item).some((x) => w.startsWith(x.replace(/s$/, '')))) ? splitName(f.name).title.split(',')[0] : a.item.charAt(0).toUpperCase() + a.item.slice(1);
    return card(<><p className="text-[13px] font-semibold text-silver">Grocery list</p><p className="mt-1 text-[17px] font-bold">Add “{name}”</p><button onClick={() => onGrocery(name)} className="btn-primary mt-3 w-full !h-11" data-testid="action-grocery"><ShoppingBasket size={16} /> Add to grocery list</button></>);
  }
  if (a.kind === 'totals') {
    const date = a.when === 'yesterday' ? addDays(todayKey(), -1) : todayKey();
    const eaten = eatenOf(entries.filter((e) => e.date === date));
    const t = sumEntries(eaten);
    const goal = goalOn(date, goalHistory, profile);
    const tg = targetsFor(date, useStore.getState(), goal);
    return card(
      <>
        <p className="text-[13px] font-semibold text-silver">{a.when === 'yesterday' ? 'Yesterday' : 'Today'} so far</p>
        {eaten.length ? (
          <div className="mt-2 grid grid-cols-2 gap-2" data-testid="action-totals">
            {([['Calories', t.kcal, tg?.kcal, 'kcal'], ['Protein', t.protein, goal, 'g'], ['Carbs', t.carbs, tg?.carbs, 'g'], ['Fat', t.fat, tg?.fat, 'g']] as const).map(([l, v, g, u]) => (
              <div key={l} className="rounded-2xl bg-raised px-3 py-2"><p className="text-[13px] text-silver">{l}</p><p className="num text-[17px] font-bold">{fmt(v)}<span className="text-[13px] font-semibold text-silver">{g ? ` / ${fmt(g)}` : ''} {u}</span></p></div>
            ))}
          </div>
        ) : <p className="mt-1 text-[14px] text-silver">Nothing logged yet. That’s not counted as 0.</p>}
        <Link to={`/history?date=${date}`} className="mt-3 inline-block text-[14px] font-semibold text-accent">Open the diary</Link>
      </>,
    );
  }
  if (a.kind === 'diary') {
    const date = a.when === 'yesterday' ? addDays(todayKey(), -1) : todayKey();
    return card(<Link to={`/history?date=${date}`} className="flex items-center gap-3" data-testid="action-nav"><BookOpen size={20} /><span className="flex-1 text-[15px] font-semibold">Open {a.when === 'yesterday' ? 'yesterday’s' : 'today’s'} diary{a.meal ? ` (${a.meal})` : ''}</span><ChevronRight size={18} className="text-dim" /></Link>);
  }
  if (a.kind === 'nav') return card(<Link to={a.to} className="flex items-center gap-3" data-testid="action-nav"><ChevronRight size={20} className="text-accent" /><span className="flex-1 text-[15px] font-semibold">Open {a.label}</span><ChevronRight size={18} className="text-dim" /></Link>);
  if (a.kind === 'have' || a.kind === 'pantry') return card(<p className="text-[14px] text-silver">{a.kind === 'pantry' ? 'Recipes that use what’s in your pantry' : `Recipes using ${a.items.join(', ')}`}, most matching ingredients first.</p>);
  if (a.kind === 'ingredientsFor') return card(dish ? (
    <>
      <Link to={dish.recipe.to} className="flex items-center justify-between gap-2"><span className="text-[17px] font-bold">Ingredients for {dish.recipe.name}</span><span className="text-[13px] font-semibold text-accent">Recipe</span></Link>
      <ul className="mt-2 divide-y divide-line text-[14px]" data-testid="action-ingredients">{dish.items.map((i, k) => <li key={k} className="flex justify-between gap-3 py-1.5"><span className="min-w-0 truncate">{splitName(i.name).title}</span><span className="num shrink-0 text-silver">{fmt(i.grams)} g</span></li>)}</ul>
      <button onClick={() => { const st = useStore.getState(); const l = addToActiveList(st, dish.items.map((i) => makeItem(i.name, i.grams, 'g', { from: [dish.recipe.name] })), dish.recipe.name); toast(`${dish.items.length} ingredients added to “${l.name}”`); }} className="btn-ghost mt-3 w-full !h-11 text-[14px]" data-testid="action-ingredients-grocery"><ShoppingBasket size={16} /> Add all to grocery list</button>
    </>
  ) : <p className="text-[14px] text-silver">No recipe called “{a.dish}” yet. Ingredient results are below.</p>);
  return null;
}

function NoMatch({ q }: { q: string }) {
  return (
    <div className="card p-4 text-[14px] text-silver" data-testid="search-empty">
      <p className="font-semibold text-ink">No exact match for “{q.trim()}”.</p>
      <p className="mt-1">Try another spelling or a simpler name (for example “rice” instead of “rice bowl”).</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link to={`/snap?mode=describe&q=${encodeURIComponent(q)}`} className="chip !h-9 text-[13px]">Describe it (AI estimate)</Link>
        <Link to="/add?tab=myfoods" className="chip !h-9 text-[13px]">Create your own food</Link>
        <Link to={`/coach?ask=${encodeURIComponent(q)}`} className="chip !h-9 text-[13px]">Ask Nutivili AI</Link>
      </div>
    </div>
  );
}

function EmptyState({ history, onPick, onForget, onClear, recentIds, favIds, byId, custom, onFood }: {
  history: { q: string; at: number; n: number }[]; onPick: (q: string) => void; onForget: (q: string) => void; onClear: () => void;
  recentIds: string[]; favIds: string[]; byId?: Map<string, Food>; custom: CustomFood[]; onFood: (f: Food) => void;
}) {
  const find = (id: string) => custom.find((c) => c.id === id) ?? byId?.get(id);
  const recent = recentIds.map(find).filter((f): f is Food => !!f).slice(0, 5);
  const favs = favIds.map(find).filter((f): f is Food => !!f).slice(0, 5);
  const frequent = [...history].filter((h) => h.n > 1).sort((a, b) => b.n - a.n).slice(0, 6);
  const actions = [
    { to: '/snap', icon: Camera, label: 'Scan food' },
    { to: '/add', icon: Utensils, label: 'Log food' },
    { to: '/recipe', icon: ChefHat, label: 'Create recipe' },
    { to: '/coach', icon: MessageCircle, label: 'Ask Nutivili AI' },
  ];
  return (
    <div className="mt-3 space-y-5" data-testid="search-start">
      <div className="grid grid-cols-4 gap-2">
        {actions.map((a) => <Link key={a.label} to={a.to} className="flex flex-col items-center gap-1.5 rounded-3xl bg-surface px-1 py-3 text-center" style={{ boxShadow: 'var(--shadow)' }}><span className="grid h-10 w-10 place-items-center rounded-full bg-raised"><a.icon size={18} /></span><span className="text-[13px] font-semibold leading-tight">{a.label}</span></Link>)}
      </div>
      {history.length > 0 && (
        <section>
          <div className="mb-1.5 flex items-center justify-between px-1"><p className="text-[14px] font-bold">Recent searches</p><button onClick={onClear} className="text-[13px] font-semibold text-accent" data-testid="search-history-clear">Clear all</button></div>
          <div className="flex flex-wrap gap-2" data-testid="search-history">
            {history.slice(0, 8).map((h) => (
              <span key={h.q} className="chip !h-9 !pr-1 text-[13px]"><button onClick={() => onPick(h.q)} className="flex items-center gap-1.5"><Clock size={13} className="text-dim" />{h.q}</button><button onClick={() => onForget(h.q)} className="grid h-7 w-7 place-items-center rounded-full text-dim" aria-label={`Remove ${h.q}`}><X size={13} /></button></span>
            ))}
          </div>
        </section>
      )}
      {frequent.length > 0 && (
        <section><p className="mb-1.5 px-1 text-[14px] font-bold">You search often</p><div className="flex flex-wrap gap-2">{frequent.map((h) => <button key={h.q} onClick={() => onPick(h.q)} className="chip !h-9 text-[13px]">{h.q}</button>)}</div></section>
      )}
      {recent.length > 0 && <Section title="Recently logged">{recent.map((f) => <FoodRow key={f.id} food={f} badge={f.source === 'custom' ? 'My food' : 'Food'} onOpen={() => onFood(f)} />)}</Section>}
      {favs.length > 0 && <Section title="Favourites">{favs.map((f) => <FoodRow key={f.id} food={f} badge="Favourite" onOpen={() => onFood(f)} />)}</Section>}
      <p className="px-1 text-[13px] text-silver">Try “chicken curry”, “100 g boiled rice” or “add tomatoes to my grocery list”.</p>
    </div>
  );
}

function CompareSheet({ foods, onClose }: { foods: Food[] | null; onClose: () => void }) {
  const rows: [string, (f: Food, g: number) => string][] = [
    ['Calories', (f, g) => (f.per100.kcal == null ? '—' : `${energy((f.per100.kcal * g) / 100)}`)],
    ['Protein', (f, g) => `${fmt((f.per100.protein * g) / 100, 1)} g`],
    ['Carbs', (f, g) => (f.per100.carbs == null ? '—' : `${fmt((f.per100.carbs * g) / 100, 1)} g`)],
    ['Fat', (f, g) => (f.per100.fat == null ? '—' : `${fmt((f.per100.fat * g) / 100, 1)} g`)],
    ['Fibre', (f, g) => (f.per100.fiber == null ? '—' : `${fmt((f.per100.fiber * g) / 100, 1)} g`)],
  ];
  const [basis, setBasis] = useState<'100' | 'serving'>('100');
  return (
    <Sheet open={!!foods} onClose={onClose} title="Compare foods">
      {foods && (
        <div className="" data-testid="compare">
          <div className="mb-3 flex gap-2">
            <button onClick={() => setBasis('100')} className={cx('chip !h-9 text-[13px]', basis === '100' && 'chip-on')}>Per 100 g</button>
            <button onClick={() => setBasis('serving')} className={cx('chip !h-9 text-[13px]', basis === 'serving' && 'chip-on')}>Per serving</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead><tr><th className="py-1.5 pr-2" />{foods.map((f) => <th key={f.id} className="min-w-[88px] px-1.5 py-1.5 align-bottom font-semibold">{splitName(f.name).title}</th>)}</tr></thead>
              <tbody className="num">
                <tr className="border-t border-line"><td className="py-1.5 pr-2 text-silver">Serving</td>{foods.map((f) => <td key={f.id} className="px-1.5">{basis === '100' ? '100 g' : f.portions?.[0] ? `${f.portions[0].label} (${fmt(f.portions[0].grams)} g)` : '100 g'}</td>)}</tr>
                {rows.map(([l, v]) => <tr key={l} className="border-t border-line"><td className="py-1.5 pr-2 text-silver">{l}</td>{foods.map((f) => <td key={f.id} className="px-1.5">{v(f, basis === '100' ? 100 : per(f))}</td>)}</tr>)}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[13px] text-dim">From the food database. “—” means the value isn’t recorded, not zero.</p>
        </div>
      )}
    </Sheet>
  );
}

function FiltersSheet({ open, onClose, value, onChange }: { open: boolean; onClose: () => void; value: Filters; onChange: (f: Filters) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => { if (open) setV(value); }, [open, value]);
  const num = (k: 'maxKcal' | 'minProtein' | 'maxCarbs' | 'maxFat', label: string) => (
    <label className="block"><span className="text-[13px] font-semibold text-silver">{label}</span>
      <input type="number" inputMode="numeric" min={0} value={v[k] ?? ''} onChange={(e) => setV({ ...v, [k]: e.target.value === '' ? undefined : Number(e.target.value) })} className="field mt-1 !h-11" data-testid={`filter-${k}`} />
    </label>
  );
  const cuisines = CUISINES.map(([c]) => c);
  return (
    <Sheet open={open} onClose={onClose} title="Filters">
      <div className="" data-testid="filters-sheet">
        <div className="grid grid-cols-2 gap-3">
          {num('maxKcal', 'Max calories')}{num('minProtein', 'Min protein (g)')}{num('maxCarbs', 'Max carbs (g)')}{num('maxFat', 'Max fat (g)')}
        </div>
        <label className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-raised px-4 py-3 text-[14px]"><span>Only foods with full numbers<span className="block text-[13px] text-silver">Hide records missing calories, carbs, fat or fibre</span></span>
          <input type="checkbox" checked={!!v.complete} onChange={(e) => setV({ ...v, complete: e.target.checked })} className="h-5 w-5 accent-[var(--accent)]" data-testid="filter-complete" /></label>
        <label className="mt-3 block"><span className="text-[13px] font-semibold text-silver">Food category</span>
          <select value={v.group ?? ''} onChange={(e) => setV({ ...v, group: e.target.value || undefined })} className="field mt-1 !h-11"><option value="">Any</option>{GROUPS.map(([g]) => <option key={g}>{g}</option>)}</select>
        </label>
        <label className="mt-3 block"><span className="text-[13px] font-semibold text-silver">Cuisine (recipes)</span>
          <select value={v.cuisine ?? ''} onChange={(e) => setV({ ...v, cuisine: e.target.value || undefined })} className="field mt-1 !h-11"><option value="">Any</option>{cuisines.map((c) => <option key={c}>{c}</option>)}</select>
        </label>
        <label className="mt-3 block"><span className="text-[13px] font-semibold text-silver">Diet</span>
          <select value={v.diet ?? 'all'} onChange={(e) => setV({ ...v, diet: e.target.value as Diet })} className="field mt-1 !h-11">
            {(['all', 'flexitarian', 'pescatarian', 'vegetarian', 'jain', 'vegan', 'plant-based'] as Diet[]).map((d) => <option key={d} value={d}>{d === 'all' ? 'Any' : d.charAt(0).toUpperCase() + d.slice(1)}</option>)}
          </select>
        </label>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button onClick={() => { onChange({}); onClose(); }} className="btn-ghost">Clear all</button>
          <button onClick={() => { onChange(v); onClose(); }} className="btn-primary" data-testid="filters-apply"><Plus size={16} className="hidden" />Show results</button>
        </div>
      </div>
    </Sheet>
  );
}
