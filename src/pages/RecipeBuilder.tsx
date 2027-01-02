import { energy, energyNum, energyUnit } from '@/lib/show';
import { typed } from '@/lib/typed';
import { scanHistory } from '@/lib/scanHistory';
import { startMeasure } from '@/lib/units';
import { IngredientAmount } from '@/components/IngredientAmount';
import { ShareRecipeSheet } from '@/components/ShareRecipe';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BackButton } from '@/components/BackHeader';
import { goBack } from '@/lib/back';
import { Lock, Plus, Search, Trash2, Share2, TriangleAlert } from 'lucide-react';
import { useHasTier } from '@/lib/perks';
import { useStore } from '@/store/useStore';
import { useAllFoods, useFoodDb } from '@/lib/hooks';
import { foodById, searchFoods, splitName } from '@/lib/foods';
import { standInFor } from '@/lib/recordTags';
import { searchInOrder } from '@/lib/searchOrder';
import type { Food, RecipeDef } from '@/lib/types';
import { cx, fmt } from '@/components/ui';
import { haptic, tappedTwice, toast } from '@/components/fx';
import { RecipeImport, type ImportResult } from '@/components/RecipeImport';
import { standardRecipe } from '@/lib/recipe';
import { CreateFood } from '@/components/CreateFood';
import { addDays, fromKey, todayKey } from '@/lib/dates';
import { MEAL_LABELS, useMealOptions } from '@/lib/meals';
import { MealPicker } from '@/components/MealPicker';
import type { Meal } from '@/lib/types';
import { BookOpen, CalendarPlus, Apple } from 'lucide-react';
import { plateParts } from '@/lib/plate';
import { useAvoid } from '@/components/Allergy';
import { ALLERGEN_NAMES, allergensInAll, unsureIngredients } from '@/lib/allergens';

export { recipePer100 } from '@/lib/recipeMath';
import { recipePer100 } from '@/lib/recipeMath';
import { COOK_LABEL, COOK_METHODS, biggestLosses, type CookMethod } from '@/lib/cookingLoss';
import { NUTRIENTS, type ExtraKey } from '@/lib/nutrients';
import { keepLeftovers, snapshot } from '@/lib/leftovers';

/** Build or edit a homemade recipe: ingredients + cooked weight → nutrition per 100 g and per serving. */
export default function RecipeBuilder() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const importScrolled = useRef(false);
  const custom = useStore((s) => s.customFoods);
  const upsert = useStore((s) => s.upsertCustomFood);
  const archive = useStore((s) => s.archiveCustomFood);
  const [share, setShare] = useState(false);
  const [steps, setSteps] = useState(() => custom.find((c) => c.id === params.get('id'))?.recipe?.steps?.join('\n') ?? '');
  const existing = custom.find((c) => c.id === params.get('id') && c.recipe);
  const { db } = useFoodDb();

  const [name, setName] = useState(existing?.name ?? '');
  const [items, setItems] = useState<RecipeDef['ingredients']>(existing?.recipe?.ingredients ?? []);
  const [cooked, setCooked] = useState(existing?.recipe ? String(existing.recipe.cookedGrams) : '');
  const [servings, setServings] = useState(String(existing?.recipe?.servings ?? (params.get('entries') ? 1 : 2)));
  const [cook, setCook] = useState<CookMethod | undefined>(existing?.recipe?.cook);
  const [desc, setDesc] = useState(existing?.recipe?.description ?? '');
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  // Swapping an ingredient: the next food picked replaces it, keeping the amount.
  const [swapping, setSwapping] = useState<number | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const plus = useHasTier('plus');
  const [unitName, setUnitName] = useState(() => existing?.portions?.[0]?.label?.replace(/^1 /, '') ?? 'serving');
  const [check, setCheck] = useState<ImportResult | null>(null);
  // "Make it your way": start from a world dish's standard recipe (?from=<food id>) and change it.
  const [base, setBase] = useState<string | null>(null);
  useEffect(() => {
    const from = params.get('from');
    if (!db || !from || existing || items.length) return;
    const dish = db.byId.get(from);
    const std = dish && standardRecipe(dish.sourceNote);
    if (!dish || !std) return;
    const found = std.items.map((i) => ({ i, f: foodById(i.id) ?? foodById(i.id.replace('usda:', 'cofid:')) ?? foodById(i.id.replace('usda:', 'afcd:')) })).filter((x) => x.f);
    setItems(found.map(({ i, f }) => ({ foodId: f!.id, name: standInFor(i.name) ?? splitName(f!.name).title, grams: i.grams, per100: f!.per100 })));
    const title = splitName(dish.name).title.replace(/\s*\(.*$/, '');
    setName(`My ${title.toLowerCase()}`);
    setCooked(String(std.yieldGrams));
    const portion = dish.portions.find((p) => /medium|plate|wrap|bowl|portion|serving/.test(p.label));
    setServings(String(Math.max(1, Math.round(std.yieldGrams / (portion?.grams || std.yieldGrams / 4)))));
    setBase(title);
  }, [db]); // eslint-disable-line react-hooks/exhaustive-deps
  // While the name is the one we filled in, keep it matching what's added ("Oats with banana and honey").
  const autoName = useRef(!existing && !params.get('from') && !params.get('plate') && !params.get('import') && !params.get('scan') && !params.get('entries'));
  // "Save as recipe" from a meal already in the Diary: its foods and amounts come across as they were logged.
  useEffect(() => {
    const ids = params.get('entries')?.split(',') ?? [];
    if (!ids.length || existing || items.length) return;
    const logged = useStore.getState().entries.filter((e) => ids.includes(e.id) && e.foodId !== 'photo-only');
    if (!logged.length) return;
    setItems(logged.map((e) => ({ foodId: e.foodId, name: splitName(e.food.name).title, grams: e.grams, per100: e.food.per100, unit: 'g', qty: String(Math.round(e.grams)) })));
    setName((params.get('name') ?? '').slice(0, 60));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!autoName.current || !items.length) return;
    const [first, ...rest] = items.map((i) => i.name.split(',')[0].toLowerCase());
    const others = rest.length > 1 ? `${rest.slice(0, -1).join(', ')} and ${rest[rest.length - 1]}` : rest[0];
    setName((first.charAt(0).toUpperCase() + first.slice(1) + (others ? ` with ${others}` : '')).slice(0, 60));
  }, [items]);
  // "Add something to it": start a meal from one food at the amount chosen (?with=<food id>&g=<grams>).
  useEffect(() => {
    const id = params.get('with');
    if (!db || !id || existing || items.length) return;
    const f = db.byId.get(id) ?? custom.find((c) => c.id === id);
    if (!f) return;
    const grams = Math.min(3000, Math.max(1, Number(params.get('g')) || 100));
    const title = splitName(f.name).title;
    const u = params.get('u'); const n = params.get('n');
    setItems([{ foodId: f.id, name: title, grams, per100: f.per100, ...(u && n ? { unit: u, qty: n } : { unit: 'g', qty: String(grams) }) }]);
    setName(title);
    autoName.current = true;
    setServings('1');
    setUnitName('serving');
    setBase(null);
    toast(`${title} added. Now add what you put with it`);
  }, [db]); // eslint-disable-line react-hooks/exhaustive-deps
  // "Create recipe from scan" (?scan=<id>): the scanned foods with their estimated weights, all editable.
  useEffect(() => {
    const id = params.get('scan');
    if (!id || existing || items.length) return;
    const r = scanHistory().find((x) => x.id === id);
    if (!r) return;
    setItems(r.items.map((x) => ({ foodId: x.food.id, name: splitName(x.food.name).title, grams: Math.round(x.grams), per100: x.food.per100 })));
    setName(r.dish.replace(/^\w/, (c) => c.toUpperCase()).slice(0, 60));
    autoName.current = false;
    setServings('1');
    setUnitName('serving');
    setBase(null);
    toast('Made from your scan. Weights are estimates — adjust them to your recipe');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // "Build this plate" from search: find each part, add it with a typical portion, all editable.
  const [missingParts, setMissingParts] = useState<string[]>([]);
  useEffect(() => {
    const plate = params.get('plate');
    if (!db || !plate || existing || items.length) return;
    const parts = plateParts(plate);
    const found: RecipeDef['ingredients'] = [];
    const missing: string[] = [];
    for (const part of parts) {
      const f = searchFoods(part, { limit: 1, custom: custom.filter((c) => !c.recipe) })[0];
      if (!f) { missing.push(part); continue; }
      const portion = f.portions.find((x) => x.grams > 0 && x.grams <= 500);
      found.push({ foodId: f.id, name: splitName(f.name).title, grams: Math.round(portion?.grams ?? 100), per100: f.per100 });
    }
    setItems(found);
    setMissingParts(missing);
    setName(plate.replace(/^\w/, (c) => c.toUpperCase()).slice(0, 60));
    setServings('1');
    setUnitName('plate');
    setBase(null);
  }, [db]); // eslint-disable-line react-hooks/exhaustive-deps
  const imported = (r: ImportResult) => {
    // The recipe's own title wins over a name we made up from the ingredients; a name you typed stays.
    if (r.title && (!name.trim() || autoName.current || r.replace)) { autoName.current = false; setName(r.title.slice(0, 60)); }
    if (r.servings) setServings(String(r.servings));
    setItems((cur) => (r.replace ? r.items : [...cur, ...r.items]));
    if (r.steps.length) setSteps(r.steps.join('\n'));
    setCheck(r);
    toast(`${r.items.length} ingredient${r.items.length === 1 ? '' : 's'} added`);
  };

  const all = useAllFoods(); // more dishes arrive just after the app opens: search again then
  const results = useMemo(() => (db && q.trim().length >= 2 ? searchInOrder(q, { limit: 6, custom: custom.filter((c) => !c.archived && c.id !== existing?.id) }) : []), [db, all, q, custom]); // eslint-disable-line react-hooks/exhaustive-deps
  const rawTotal = items.reduce((s, i) => s + i.grams, 0);
  const cookedGrams = Number(cooked) > 0 ? Number(cooked) : rawTotal;
  const nServings = Math.max(1, Math.round(Number(servings) || 1));
  const per100 = useMemo(() => recipePer100(items, cookedGrams, cook), [items, cookedGrams, cook, db]); // eslint-disable-line react-hooks/exhaustive-deps
  const lost = useMemo(() => (cook ? biggestLosses(recipePer100(items, cookedGrams), per100) : []), [items, cookedGrams, cook, per100]);
  const servingGrams = cookedGrams / nServings;
  const perServing = (v: number | null | undefined) => (v == null ? null : (v * servingGrams) / 100);
  const valid = name.trim().length >= 2 && items.length > 0 && items.every((i) => i.grams > 0);

  const add = (f: Food) => {
    haptic();
    const st = startMeasure(f);
    const item = { foodId: f.id, name: splitName(f.name).title, grams: st.grams, per100: f.per100, unit: st.unit, qty: st.qty };
    if (swapping != null) {
      // Keep the amount of the ingredient being replaced, so the before/after is like for like.
      setItems((cur) => cur.map((x, k) => (k === swapping ? { ...item, grams: x.grams, unit: 'g', qty: String(Math.round(x.grams)) } : x)));
      toast(`Swapped for ${item.name}`);
      setSwapping(null);
    } else {
      if (items.some((x) => x.foodId === f.id)) toast(`${item.name} is already in this recipe. It’s listed twice now.`);
      setItems((cur) => [...cur, item]);
    }
    setQ('');
  };

  /** Ingredients with a gap in the main numbers: saved as they are and flagged, never filled with zero. */
  const gaps = items.filter((i) => i.per100.kcal == null || i.per100.carbs == null || i.per100.fat == null);
  const foodOf = (id: string): Food | undefined => db?.byId.get(id) ?? custom.find((c) => c.id === id);
  // Three independent choices: keep it in My recipes, keep it in My foods, and/or log servings now.
  // Nothing is logged unless "Add to food diary" is ticked.
  const addEntry = useStore((s) => s.addEntry);
  const [toRecipes, setToRecipes] = useState(true);
  const [toFoods, setToFoods] = useState(false);
  const [toDiary, setToDiary] = useState(false);
  const [dDate, setDDate] = useState(params.get('date') ?? todayKey());
  const [dMeal, setDMeal] = useState<Meal | undefined>(() => (params.get('meal') as Meal) || undefined);
  const meals = useMealOptions(dMeal);
  const [dServ, setDServ] = useState('1'), [keep, setKeep] = useState(false);
  const nEat = Math.max(0, Number(dServ.replace(',', '.')) || 0);
  // Allergy guard: a recipe with anything on the avoid list needs a second, deliberate tap to save.
  const avoid = useAvoid();
  const recipeHits = useMemo(() => allergensInAll([name, ...items.map((i) => i.name), ...(check?.lines ?? [])], avoid), [name, items, check, avoid]);
  const [saveAnyway, setSaveAnyway] = useState(false);
  function save() {
    if (!toRecipes && !toFoods && !toDiary) { toast('Choose at least one option'); return; }
    if (recipeHits.length && !saveAnyway) { setSaveAnyway(true); haptic([10, 40, 10]); toast(`Contains ${recipeHits.join(', ').toLowerCase()}, on your avoid list. Swap it, or tap again to save anyway.`, { ms: 5000 }); return; }
    if (tappedTwice('recipe-save')) return;
    const portions = [{ label: `1 ${unitName.trim() || 'serving'}`, grams: Math.round(servingGrams) }];
    let logFood: Food | undefined;
    const done: string[] = [];
    if (toRecipes) {
      logFood = upsert({
        id: existing?.id, name: name.trim(), category: 'My recipes', state: 'cooked', per100, portions,
        sourceNote: `My recipe, ${Math.round(cookedGrams)} g cooked: ${items.map((i) => `${Math.round(i.grams)} g ${i.name}`).join('; ')}`,
        recipe: { ingredients: items, cookedGrams: Math.round(cookedGrams), servings: nServings, ...(cook && { cook }), ...(desc.trim() ? { description: desc.trim().slice(0, 500) } : {}), ...(steps.trim() ? { steps: steps.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 40) } : {}) },
      });
      done.push(existing ? 'recipe updated' : 'saved to My recipes');
    }
    if (toFoods) {
      // One My foods copy per name: saving again updates it instead of making duplicates.
      const same = custom.find((c) => !c.recipe && !c.archived && c.name.trim().toLowerCase() === name.trim().toLowerCase());
      const f = upsert({ id: same?.id, name: name.trim(), category: 'My foods', state: 'cooked', per100, portions, sourceNote: `Made from my recipe (${items.length} ingredients, ${Math.round(cookedGrams)} g cooked)` });
      logFood ??= f;
      done.push('saved to My foods');
    }
    if (toDiary && nEat > 0 && dMeal) {
      const food: Food = logFood ?? { id: `once:${crypto.randomUUID()}`, name: name.trim(), source: 'custom', state: 'cooked', per100, portions } as Food;
      const future = dDate > todayKey();
      addEntry({ date: dDate, meal: dMeal, food, grams: Math.round(servingGrams * nEat), planned: future });
      done.push(future ? `planned for ${fromKey(dDate).toLocaleDateString(undefined, { weekday: 'long' })}` : `${fmt(nEat, 1)} ${unitName.trim() || 'serving'}${nEat === 1 ? '' : 's'} added to ${MEAL_LABELS[dMeal]}`);
    }
    const over = nServings - nEat;
    if (toDiary && keep && over > 0 && dDate <= todayKey()) { keepLeftovers(snapshot(logFood ?? { id: `once:${crypto.randomUUID()}`, name: name.trim(), source: 'custom', state: 'cooked', per100 } as Food), name.trim(), servingGrams * over); done.push(`${fmt(over, 1)} kept as leftovers`); }
    haptic([10, 30, 10]);
    toast(done.join(' · ').replace(/^./, (c) => c.toUpperCase()));
    navigate(toDiary && !toRecipes && !toFoods ? '/' : toRecipes ? '/recipes?tab=mine' : '/add?tab=myfoods', { replace: true });
  }

  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-16">
      <header className="pt-safe flex items-center gap-3 pb-4">
        <BackButton onClick={() => goBack(navigate, '/recipes')} />
        <h1 className="flex-1 page-title">{existing ? 'Edit recipe' : base ? 'Make it your way' : params.get('plate') ? 'Build your plate' : 'Create a recipe'}</h1>
        {existing && <button onClick={() => setShare(true)} className="chip !h-10"><Share2 size={15} /> Share</button>}
      </header>
      {existing && <ShareRecipeSheet food={existing} open={share} onClose={() => setShare(false)} />}

      {base && (
        <div className="mb-5 rounded-2xl bg-accent/10 px-4 py-3 text-[14px] leading-relaxed">
          <p className="font-semibold">Starting from our standard {base} recipe</p>
          <p className="text-silver">Change the amounts to how you cook it — especially the oil, meat or fish, and vegetables. Remove what you don’t use and add what you do. The nutrition updates as you go. Set the cooked weight if you know it.</p>
        </div>
      )}
      {!existing && !base && <div className="mb-5" ref={(el) => { if (el && params.get('import') && !importScrolled.current) { importScrolled.current = true; el.scrollIntoView({ block: 'start' }); } }}><RecipeImport onImported={imported} /></div>}
      {check && <ImportAllergens lines={[...check.lines, ...check.unmatched, ...check.items.map((i) => i.name)]} />}
      {check && (check.unmatched.length > 0 || check.guessed.length > 0 || check.missing.length > 0 || check.note) && (
        <div className="mb-5 rounded-3xl bg-warn/15 p-4 text-sm">
          <p className="font-bold">Please check</p>
          {check.unmatched.length > 0 && <p className="mt-1">Not found, add these yourself below: {check.unmatched.join('; ')}</p>}
          {check.missing.length > 0 && <p className="mt-1"><b>Needs an amount</b> (the recipe doesn’t say how much — enter what you used, they’re at 0 g): {check.missing.join('; ')}</p>}
          {check.guessed.length > 0 && <p className="mt-1">Amounts guessed (no quantity in the recipe): {check.guessed.join('; ')}</p>}
          {check.note && <p className="mt-1 text-silver">{check.note}</p>}
          <p className="mt-1 text-silver">Weigh the finished pot and enter the cooked weight for the most accurate numbers.</p>
        </div>
      )}
      {params.get('plate') && (
        <div className="mb-5 rounded-2xl bg-accent/10 px-4 py-3 text-[14px] leading-relaxed">
          <p className="font-semibold">Check each item and its amount</p>
          <p className="text-silver">We picked the closest food for each part with a typical portion. Change the amounts, swap anything with Remove and + Add item, and the totals update.</p>
          {missingParts.length > 0 && <p className="mt-1 font-semibold text-warn">Not found: {missingParts.join(', ')}. Search a different name below or create it.</p>}
        </div>
      )}
      <label className="label" htmlFor="rb-name">Meal or recipe name</label>
      <input id="rb-name" className="field" maxLength={60} placeholder="e.g. Seafood boil with eggs, homemade zobo" value={name} onChange={(e) => { autoName.current = false; setName(e.target.value); }} />

      <p className="label mt-5">Ingredients</p>
      {items.length > 0 && (
        <div className="card mb-3 divide-y divide-line p-1.5">
          {items.map((it, i) => (
            <div key={i} className="px-2.5 py-2">
            <div className="flex items-center gap-2">
              <p className="min-w-0 flex-1 text-[15px] font-semibold leading-snug">{it.name}</p>
              <button onClick={() => { haptic(); setSwapping(swapping === i ? null : i); setQ(''); setTimeout(() => searchRef.current?.focus(), 50); }} className={cx('h-9 shrink-0 rounded-full px-2.5 text-[13px] font-semibold', swapping === i ? 'bg-primary text-on-primary' : 'text-accent')} aria-label={`Swap ${it.name}`}>Swap</button>
              <button onClick={() => { setItems((cur) => cur.filter((_, k) => k !== i)); setSwapping(null); }} className="grid h-9 w-9 place-items-center rounded-full text-dim" aria-label={`Remove ${it.name}`}><Trash2 size={16} /></button>
            </div>
            <IngredientAmount item={it} food={foodOf(it.foodId)} onChange={(v) => setItems((cur) => cur.map((x, k) => (k === i ? { ...x, ...v } : x)))} />
            <p className="num mt-0.5 text-[13px] text-silver">
              {it.per100.kcal == null ? <span className="text-warn">no calorie data</span> : `${energy((it.per100.kcal * it.grams) / 100)}`} · {fmt((it.per100.protein * it.grams) / 100, 1)} g protein
              {it.per100.carbs != null && ` · ${fmt((it.per100.carbs * it.grams) / 100, 1)} g carbs`}{it.per100.fat != null && ` · ${fmt((it.per100.fat * it.grams) / 100, 1)} g fat`}
            </p>
            </div>
          ))}
        </div>
      )}
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-dim" />
        <input ref={searchRef} className="field !pl-11" placeholder={swapping != null ? `Swap ${items[swapping]?.name ?? ''} for…` : '+ Add item — search any food'} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {results.length > 0 && (
        <div className="card mt-2 p-1.5">
          {results.map((f) => (
            <button key={f.id} onClick={() => add(f)} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left active:bg-raised">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent/10 text-accent"><Plus size={16} /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{splitName(f.name).title}</span>
                <span className="num block text-xs text-silver">{f.state !== 'na' ? `${f.state} · ` : ''}{f.per100.kcal != null ? `${energy(f.per100.kcal)}` : ''} · {fmt(f.per100.protein, 1)} g protein per 100 g</span>
                {swapping != null && items[swapping] && <SwapDelta from={items[swapping]} to={f} servings={nServings} />}
              </span>
            </button>
          ))}
        </div>
      )}
      {q.trim().length >= 2 && db && (
        <button onClick={() => setCreating(true)} className="card mt-2 flex w-full items-center gap-3 p-3 text-left">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary text-on-primary"><Plus size={16} /></span>
          <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{results.length ? 'Not here? ' : 'Not found. '}Create “{q.trim()}”</span><span className="block text-xs text-silver">Enter its ingredients or numbers; it goes straight into this meal</span></span>
        </button>
      )}
      <button onClick={() => setCreating(true)} className="mt-2 w-full rounded-2xl bg-raised px-4 py-3 text-left text-[14px]"><span className="text-silver">Can’t find this food?</span> <span className="font-semibold text-accent">+ Create your own food</span></button>
      {name.trim().length >= 3 && (plus
        ? <Link to={`/snap?mode=describe&q=${encodeURIComponent(`${name.trim()}${items.length ? `: ${items.map((i) => `${Math.round(i.grams)} g ${i.name}`).join(', ')}` : ''}`)}`} className="mt-2 block rounded-2xl bg-raised px-4 py-3 text-[14px]"><span className="font-semibold text-accent">Estimate with AI</span> <span className="text-silver">· describe how you made it and get a labelled estimate</span></Link>
        : <Link to="/premium" className="mt-2 block rounded-2xl bg-raised px-4 py-3 text-[14px] text-silver"><Lock size={13} className="mr-1 inline" />Estimate a dish with AI from its ingredients and method · Plus</Link>)}
      <CreateFood open={creating} initialName={q.trim() ? q.trim().replace(/^\w/, (c) => c.toUpperCase()) : undefined} onClose={() => setCreating(false)} onSaved={(f) => add(f)} />
      <p className="mt-2 text-xs text-dim">Weigh each ingredient as you add it to the pot (raw meat as “raw”, dry rice as “dry”). Don’t forget oil and butter.</p>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="rb-cooked">Cooked weight</label>
          <div className="relative">
            <input id="rb-cooked" inputMode="decimal" className="field pr-10" placeholder={rawTotal ? String(Math.round(rawTotal)) : '0'} value={cooked} onChange={(e) => setCooked(typed(e.target.value).slice(0, 7))} />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-silver">g</span>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="rb-serv">How many {/(s|x|ch|sh)$/.test(unitName.trim()) ? `${unitName.trim()}${/(ss|x|ch|sh)$/.test(unitName.trim()) ? 'es' : ''}` : `${unitName.trim() || 'serving'}s`}?</label>
          <input id="rb-serv" inputMode="numeric" className="field" value={servings} onChange={(e) => setServings(e.target.value.replace(/\D/g, '').slice(0, 2))} />
        </div>
      </div>
      <p className="label mt-3">How do you cook it?</p>
      <div className="no-scrollbar -mx-5 flex gap-1.5 overflow-x-auto px-5" role="group" aria-label="How do you cook it?" data-testid="cook-method">
        {COOK_METHODS.map((m) => <button key={m} onClick={() => { haptic(); setCook(cook === m ? undefined : m); }} aria-pressed={cook === m} className={cx('chip !h-9 shrink-0 !px-3 text-[13px]', cook === m && 'chip-on')}>{COOK_LABEL[m]}</button>)}
      </div>
      <p className="mt-2 text-xs text-dim">Cooking loses some vitamins and minerals. Pick how you cook it and we take that off your raw ingredients. Leave it empty for salads and smoothies.</p>
      <label className="label mt-3" htmlFor="rb-unit">Serving is a…</label>
      <div className="flex flex-wrap gap-1.5">
        {['serving', 'plate', 'bowl', 'bottle', 'glass', 'cup', 'piece', 'slice'].map((u) => <button key={u} onClick={() => setUnitName(u)} className={cx('chip !h-9 !px-3 text-[13px]', unitName === u && 'chip-on')}>{u}</button>)}
        <input id="rb-unit" className="field !h-9 !w-28 text-[13px]" maxLength={20} value={unitName} onChange={(e) => setUnitName(e.target.value)} aria-label="Serving name" />
      </div>
      <p className="mt-2 text-xs text-dim">Weigh the finished dish (pot on the scale, minus the empty pot). Food loses or gains water as it cooks, so this makes the numbers right. Left blank, we use the ingredients’ total weight.</p>

      {items.length > 0 && (
        <div className="card mt-5 p-5">
          <p className="text-[17px] font-bold">Nutrition</p>
          <div className="mt-3 grid grid-cols-[1fr_auto_auto] gap-x-5 gap-y-2 text-[15px]">
            <span className="text-xs font-semibold uppercase tracking-wide text-dim" />
            <span className="text-right text-xs font-semibold uppercase tracking-wide text-dim">Per {unitName.trim() || 'serving'} ({fmt(servingGrams)} g)</span>
            <span className="text-right text-xs font-semibold uppercase tracking-wide text-dim">Per 100 g</span>
            {([['Calories', 'kcal', ' kcal'], ['Protein', 'protein', ' g'], ['Carbs', 'carbs', ' g'], ['Fat', 'fat', ' g'], ['Fibre', 'fiber', ' g']] as const).map(([label, k, u]) => (
              <div key={k} className="contents">
                <span className={cx('font-medium', k === 'kcal' && 'font-bold')}>{label}</span>
                <span className="num text-right font-bold">{perServing(per100[k]) == null ? '–' : `${fmt(perServing(per100[k])!, k === 'kcal' ? 0 : 1)}${u}`}</span>
                <span className="num text-right text-silver">{per100[k] == null ? '–' : `${fmt(per100[k]!, k === 'kcal' ? 0 : 1)}${u}`}</span>
              </div>
            ))}
          </div>
          <p className="num mt-3 border-t border-line pt-3 text-[14px]" data-testid="whole-recipe"><b>Whole recipe ({fmt(servingGrams * nServings)} g):</b> {[per100.kcal != null && energy((per100.kcal * servingGrams * nServings) / 100), ...([['protein', 'protein'], ['carbs', 'carbs'], ['fat', 'fat']] as const).map(([k, l]) => per100[k] != null && `${fmt((per100[k]! * servingGrams * nServings) / 100, 1)} g ${l}`)].filter(Boolean).join(' · ')}</p>
          <p className="mt-3 text-xs leading-relaxed text-dim">Calculated from each ingredient’s record: grams ÷ 100 × value per 100 g, added up, divided by the cooked weight. Change any amount and it recalculates.</p>
          {cook && <p className="mt-2 text-[13px] leading-relaxed" data-testid="cook-loss">{lost.length ? <><b>Lost in cooking:</b> {lost.map((x) => `${NUTRIENTS[x.key as ExtraKey].label.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())} ${x.pct}%`).join(', ')}. Already taken off, using official US figures.</> : 'These ingredients lose almost nothing when cooked this way, or were already cooked.'}</p>}
          {gaps.length > 0 && <p className="mt-2 rounded-2xl bg-warn/15 px-3 py-2 text-[13px] leading-relaxed"><b>Incomplete nutrition:</b> {gaps.map((g) => g.name).join(', ')} {gaps.length === 1 ? 'has' : 'have'} missing values. You can still save; totals marked “–” are unknown, not zero. Open the ingredient and add its numbers to complete it.</p>}
        </div>
      )}

      <label className="label mt-5" htmlFor="rb-desc">Description (optional)</label>
      <textarea id="rb-desc" value={desc} onChange={(e) => setDesc(e.target.value)} rows={2} maxLength={500} placeholder="e.g. My usual Sunday breakfast" className="field !h-auto resize-none py-3" />
      <label className="label mt-5" htmlFor="rb-steps">Method (optional)</label>
      <textarea id="rb-steps" value={steps} onChange={(e) => setSteps(e.target.value)} rows={5} maxLength={6000} placeholder={'One step per line\n1. Wash the rice…'} className="field !h-auto resize-y py-3 text-[15px]" />
      <section className="card mt-6 p-4" data-testid="save-options">
        <p className="text-[17px] font-bold">Save your creation</p>
        <div className="mt-3 grid gap-2">
          <Choice on={toRecipes} set={setToRecipes} icon={<BookOpen size={18} />} title={existing ? 'Update in My recipes' : 'Save to My recipes'} tag="Reusable recipe" testid="opt-recipes" />
          <Choice on={toFoods} set={setToFoods} icon={<Apple size={18} />} title="Save to My foods" tag="Reusable food" testid="opt-foods" />
          <Choice on={toDiary} set={setToDiary} icon={<CalendarPlus size={18} />} title="Add to food diary" tag="Logs what you ate" testid="opt-diary" />
        </div>
        {toDiary && (
          <div className="mt-3 space-y-3 rounded-2xl bg-raised p-3">
            <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
              {[-1, 0, 1, 2, 3, 4, 5, 6].map((d) => addDays(todayKey(), d)).map((d) => <button key={d} onClick={() => setDDate(d)} aria-pressed={dDate === d} className={cx('chip !h-9 shrink-0 text-[13px]', dDate === d && 'chip-on')}>{d === todayKey() ? 'Today' : d === addDays(todayKey(), -1) ? 'Yesterday' : fromKey(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })}</button>)}
            </div>
            <MealPicker value={dMeal} onChange={(m) => setDMeal(m)} options={meals} />
            <label className="flex items-center gap-3">
              <span className="flex-1 text-[14px] font-semibold">{(unitName.trim() || 'serving').replace(/^./, (c) => c.toUpperCase())}s eaten</span>
              <input inputMode="decimal" value={dServ} onChange={(e) => setDServ(e.target.value.replace(/[^\d.,]/g, '').slice(0, 4))} className="field !h-10 !w-20 text-center" aria-label="Servings eaten" data-testid="servings-eaten" />
            </label>
            <p className="num text-[14px]">{fmt(servingGrams * nEat)} g · <b>{perServing(per100.kcal) == null ? '–' : fmt(energyNum(perServing(per100.kcal)! * nEat))} {energyUnit()}</b> · {perServing(per100.protein) == null ? '–' : fmt(perServing(per100.protein)! * nEat, 1)} g protein</p>
            {dDate <= todayKey() && nEat > 0 && nServings - nEat > 0 && <label className="flex min-h-11 items-center gap-3 text-[14px] font-semibold"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="h-5 w-5 accent-[rgb(var(--accent))]" data-testid="keep-rest" />Keep the other {fmt(nServings - nEat, 1)} as leftovers</label>}
            {dDate > todayKey() && <p className="text-[13px] text-dim">A future day is planned, not counted, until you say you ate it.</p>}
          </div>
        )}
        <button onClick={save} disabled={!valid || (!toRecipes && !toFoods && !toDiary) || (toDiary && (nEat <= 0 || !dMeal))} className={cx('btn-primary mt-4 w-full', saveAnyway && recipeHits.length > 0 && '!bg-danger !text-white')} data-testid="save-recipe">
          {saveAnyway && recipeHits.length > 0 ? `Save anyway · contains ${recipeHits[0].toLowerCase()}` : toDiary && !dMeal && nEat > 0 ? 'Choose a meal above' : [toRecipes && (existing ? 'Update recipe' : 'Save recipe'), toFoods && 'save to My foods', toDiary && (dDate > todayKey() ? 'plan it' : 'add to diary')].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase()) || 'Choose an option'}
        </button>
      </section>
      {base && <p className="mt-2 text-center text-xs text-dim">The original {base} stays as it is; this saves as your own meal.</p>}
      {existing && (
        <button onClick={() => { archive(existing.id, true); toast('Recipe deleted. Meals you logged with it stay.', { action: { label: 'Undo', run: () => archive(existing.id, false) } }); navigate('/add?tab=custom', { replace: true }); }} className="mt-3 w-full text-sm font-semibold text-danger">Delete recipe</button>
      )}
    </div>
  );
}

function Choice({ on, set, icon, title, tag, testid }: { on: boolean; set: (v: boolean) => void; icon: React.ReactNode; title: string; tag: string; testid: string }) {
  return (
    <button role="checkbox" aria-checked={on} onClick={() => { haptic(); set(!on); }} data-testid={testid} className={cx('flex items-start gap-3 rounded-2xl border-2 p-3 text-left transition', on ? 'border-accent bg-accent/8' : 'border-line bg-surface')}>
      <span className={cx('mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 text-[14px] font-bold', on ? 'border-accent bg-accent text-white' : 'border-line')}>{on ? '✓' : ''}</span>
      <span className="min-w-0 flex-1"><span className="flex items-center gap-2 font-bold"><span className="text-accent">{icon}</span>{title}</span><span className="mt-1.5 inline-block rounded-full bg-accent/10 px-2 py-0.5 text-[13px] font-semibold text-accent">{tag}</span></span>
    </button>
  );
}


/** Before → after for one serving if this food replaces the ingredient (same weight). Unknown stays unknown. */
function SwapDelta({ from, to, servings }: { from: { grams: number; per100: Food['per100'] }; to: Food; servings: number }) {
  const row = (label: string, k: 'kcal' | 'protein' | 'carbs' | 'fat', unit: string) => {
    const a = from.per100[k], b = to.per100[k];
    if (a == null || b == null) return <span key={k}>{label} ?</span>;
    const d = ((b - a) * from.grams) / 100 / servings;
    const r = Math.round(d * (unit === 'kcal' ? 1 : 10)) / (unit === 'kcal' ? 1 : 10);
    return <span key={k} className={r > 0 ? 'text-ink' : r < 0 ? 'text-silver' : ''}>{label} {r > 0 ? '+' : ''}{r} {unit}</span>;
  };
  return (
    <span className="num mt-0.5 flex flex-wrap gap-x-2 text-[13px] font-semibold text-accent" data-testid="swap-delta">
      <span className="text-dim">Per serving:</span>{row('Calories', 'kcal', 'kcal')}{row('Protein', 'protein', 'g')}{row('Carbs', 'carbs', 'g')}{row('Fat', 'fat', 'g')}
    </span>
  );
}

/**
 * Allergens in an imported recipe, from every ingredient line. Anything on the person's avoid list
 * is a red warning; the common allergens are always listed so nobody has to read every line.
 */
function ImportAllergens({ lines }: { lines: string[] }) {
  const avoid = useAvoid();
  const mine = useMemo(() => allergensInAll(lines, avoid), [lines, avoid]);
  const common = useMemo(() => allergensInAll(lines, ALLERGEN_NAMES).filter((a) => !mine.includes(a)), [lines, mine]);
  // Stock, curry paste, "sauce"…: can't tell what's in them, so never assume they're safe.
  const unsure = useMemo(() => unsureIngredients(lines, avoid), [lines, avoid]);
  if (!mine.length && !common.length && !unsure.length) return null;
  return (
    <div className="mb-3 space-y-2" data-testid="import-allergens">
      {mine.length > 0 && (
        <div role="alert" className="flex items-start gap-3 rounded-3xl bg-danger/10 px-4 py-3 text-danger">
          <TriangleAlert size={18} className="mt-0.5 shrink-0" />
          <p className="text-[14px] font-semibold leading-snug">Contains {mine.join(', ').toLowerCase()}, on your avoid list.<span className="block font-normal opacity-90">Swap or remove those ingredients before you save or plan it.</span></p>
        </div>
      )}
      {unsure.length > 0 && <p className="rounded-2xl bg-warn/15 px-4 py-3 text-[14px]" data-testid="import-unsure"><b>Can’t confirm these are free of {avoid.join(', ').toLowerCase()}:</b> {unsure.slice(0, 8).join('; ')}. Check their labels; this recipe isn’t marked safe until you have.</p>}
      {common.length > 0 && <p className="rounded-2xl bg-raised px-4 py-3 text-[14px]"><b>May contain:</b> {common.join(', ')}. <span className="text-silver">From the ingredient names; check packaged ingredients’ labels.</span></p>}
    </div>
  );
}
