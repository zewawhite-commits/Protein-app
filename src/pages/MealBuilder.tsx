import { mayOffer } from '@/lib/tastes';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BackButton } from '@/components/BackHeader';
import { goBack } from '@/lib/back';
import { ArrowLeftRight, Bookmark, Check, ChevronDown, Layers, ListTree, Minus, Plus, Search, Trash2 } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useAllFoods, useFoodDb } from '@/lib/hooks';
import { foodById, splitName } from '@/lib/foods';
import { searchInOrder } from '@/lib/searchOrder';
import { foodAllergens } from '@/lib/allergens';
import { fitsDiet } from '@/lib/goals';
import { addDays, fromKey, todayKey } from '@/lib/dates';
import { MEAL_LABELS, isMeal, mealLabel, useMealOptions } from '@/lib/meals';
import { EXTRA_KEYS } from '@/lib/nutrients';
import { addOnce, alternativesTo, amountText, chooseMeat, cookedName, cookingWays, dishSearches, estimateParts, everydayName, foodItem, ingredientParts, meatChoices, meatKind, meatPart, nudge, partFood, partItem, plateFor, plateTotals, resize, sameDish, scaleItems, splitItem, unitFor, versionsOf, type PlateItem, type PlateSize } from '@/lib/plates';
import { EMPTY, canOpen, readDraft, writeDraft, type Plate } from '@/lib/plateDraft';
import { usualSides } from '@/lib/sides';
import { EXTRAS, MORE_PLATES, PLATES, PROTEINS, SIDES, type MeatChoice, type PlatePart, type PlateProfile } from '@/data/plates';
import type { Food, LogEntry, Meal } from '@/lib/types';
import { AllergyTag, useAvoid } from '@/components/Allergy';
import { IngredientAmount } from '@/components/IngredientAmount';
import { GroupedNutrientList, usePriorityNutrients } from '@/components/Nutrients';
import { Segmented, Sheet, cx, fmt } from '@/components/ui';
import { haptic, tappedTwice, toast } from '@/components/fx';
import { WorldProducts, closeMatch } from './AddFood';

/** A logged or saved food: numbers as they were logged, name and measures from its own record (the plate's short name doesn't say which measures fit). */
const restore = (foodId: string, snap: LogEntry['food']): Food => { const rec = partFood(foodId) ?? useStore.getState().customFoods.find((c) => c.id === foodId) ?? useStore.getState().remoteFoods[foodId]; return { ...(rec ?? { category: '', portions: [] }), ...snap, name: rec?.name ?? snap.name, id: foodId } as Food; };
const isProtein = (i: PlateItem) => { const p = i.food.per100; return p.protein >= 8 && (p.protein * 4) / Math.max(p.kcal ?? 0, 1) >= 0.25; };
const defaultName = (items: PlateItem[]) => items.slice(0, 2).map((i) => i.name).join(' + ') + (items.length > 2 ? ` + ${items.length - 2} more` : '');
const DAYS = [-1, 0, 1, 2, 3, 4, 5, 6];

type Picker = { kind: 'protein' | 'side' | 'extra' | 'swap'; swap?: string } | null;
const SCALES: [number, string][] = [[0.25, '¼'], [0.5, '½'], [0.75, '¾'], [1, 'All of it'], [1.5, '1½×'], [2, '2×']];

/**
 * Build your plate: pick a dish and its usual parts are already on the plate, or add foods one by one.
 * Every part can be changed, swapped or removed; totals always come from the parts. The plate is logged,
 * planned or saved as one meal, and opens here again to change (?edit=<plate>, ?saved=<meal>). Any dish opens down
 * to its ingredients too (?dish=<id>&open=1), as does one already in the diary (?entry=<id>), and what voice, a photo
 * or Coach found arrives here the same way (?new=1).
 */
export default function MealBuilder() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const { db, error } = useFoodDb();
  const { addEntry, updateEntry, removeEntry, saveMeal, updateSavedMeal } = useStore.getState();
  const avoid = useAvoid();
  const diet = useStore((s) => s.profile?.diet);
  const priority = usePriorityNutrients();
  const editId = params.get('edit');
  const entryId = params.get('entry');
  const handed = params.get('new') === '1';
  const savedId = params.get('saved');
  const fromPlanner = params.get('from') === 'planner';
  const urlMeal = params.get('meal');
  const today = todayKey();

  const [draft] = useState(() => (editId || savedId || entryId ? null : readDraft()));
  const [restored, setRestored] = useState(!!draft && !handed);
  const [plate, setPlate] = useState<Plate>(draft ?? EMPTY);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [picker, setPicker] = useState<Picker>(null);
  const [finishing, setFinishing] = useState(false);
  const [meal, setMeal] = useState<Meal | undefined>(isMeal(urlMeal) ? urlMeal : undefined);
  const [date, setDate] = useState(params.get('date') ?? today);
  const [keep, setKeep] = useState(false);
  const mealOptions = useMealOptions(meal);
  const { items, dish, size, cooked } = plate;
  const profile = plateFor(dish);
  const all = useAllFoods();
  const [allPlates, setAllPlates] = useState(false);
  const cuisines = useStore((s) => s.profile?.cuisines);
  const readyMade = useMemo(() => [...PLATES, ...(db ? MORE_PLATES.flatMap((id) => plateFor(id) ?? []) : [])].filter((p) => versionsOf(p)[0]?.dish === p.dish || !versionsOf(p).length).filter((p) => { const first = partFood(p.parts[0].foodId); return mayOffer(p.name, cuisines) && (!first || (p.meats !== false && !!meatKind(first)) || (fitsDiet(first, diet) && !foodAllergens(first, avoid).length)); }).filter((p) => { const d = foodById(p.dish); return PLATES.includes(p) || !d || (fitsDiet(d, diet) && !foodAllergens(d, avoid).length); }), [db, all, cuisines, diet, avoid]); // eslint-disable-line react-hooks/exhaustive-deps
  const editing = !!editId || !!entryId;
  const patch = (p: Partial<Plate>) => setPlate((x) => ({ ...x, ...p }));
  const setItems = (f: (x: PlateItem[]) => PlateItem[]) => setPlate((x) => ({ ...x, items: f(x.items) }));

  /** Turn profile parts into items, leaving out anything on the person's avoid list or outside their diet. */
  function partsOf(p: PlateProfile, s: PlateSize): { items: PlateItem[]; left: string[] } {
    const left: string[] = [];
    const list = p.parts.flatMap((x) => {
      const food = partFood(x.foodId);
      if (!food) return [];
      const main = x.foodId === p.parts[0].foodId && (p.meats === false || !meatKind(food));
      if (!main && (foodAllergens(food, avoid).length || !fitsDiet(food, diet))) { left.push(x.name); return []; }
      return [partItem(x, food, p.sizes?.[s] ?? 1, true)];
    });
    return { items: list, left };
  }
  function openDish(p: PlateProfile) {
    const made = partsOf(p, 'regular');
    // A bigger or smaller serving was chosen before opening it: every part follows.
    const dishFood = foodById(p.dish), usual = dishFood?.portions[0]?.grams, asked = Number(params.get('g'));
    const by = usual && asked > 0 && p.dish === params.get('dish') && Math.abs(asked / usual - 1) > 0.02 ? asked / usual : 1;
    if (by !== 1) made.items = scaleItems(made.items, by);
    setPlate((x) => ({ items: addOnce(made.items, x.dish ? x.items.filter((i) => i.base == null) : x.items), name: !x.name || PLATES.some((q) => q.name === x.name) ? p.name : x.name, cooked: '', dish: p.dish, size: 'regular' }));
    setOpen(null);
    window.scrollTo(0, 0);
    if (made.left.length) toast(`${made.left.join(' and ')} left out to fit your food preferences. You can still add ${made.left.length === 1 ? 'it' : 'them'}.`, { ms: 6000 });
  }

  /** Opens one part down to its ingredients, in its place. What's on the avoid list stays, marked: it was in the dish. */
  function openPart(id: string) {
    const before = plate, item = items.find((i) => i.food.id === id), next = splitItem(items, id);
    if (!item || !next) return;
    haptic();
    setOpen(null);
    patch({ items: next, name: plate.name || item.name });
    toast(`${item.name} opened. Change any ingredient.`, { action: { label: 'Undo', run: () => setPlate(before) } });
  }

  // Open what the link asks for once the foods are loaded: a logged plate, a saved meal, or a dish.
  useEffect(() => {
    if (!db || ready) return;
    setReady(true);
    const s = useStore.getState();
    if (editId) {
      const list = s.entries.filter((e) => e.plate?.id === editId && e.date === date && (!meal || e.meal === meal) && (!!e.planned === (params.get('plan') === '1')));
      if (!list.length) return;
      const ref = list[0].plate!;
      const base = plateFor(ref.dish)?.parts;
      setPlate({ ...EMPTY, name: ref.name, dish: ref.dish, items: list.map((e) => { const food = restore(e.foodId, e.food); return { food, name: base?.find((x) => x.foodId === e.foodId)?.name ?? splitName(e.food.name).title, grams: e.grams, unit: unitFor(food, e.plate?.unit, ref.dish), touched: true, entryId: e.id }; }) });
      setMeal(list[0].meal);
    } else if (entryId) {
      const e = s.entries.find((x) => x.id === entryId);
      if (!e) return;
      const food = restore(e.foodId, e.food), one: PlateItem = { food, name: splitName(e.food.name).title, grams: e.grams, unit: 'g', touched: true, entryId: e.id };
      // A plate dish opens as its parts, anything else as its ingredients, both at the amount that was logged.
      const p = plateFor(e.foodId), whole = p?.parts.reduce((t, x) => t + x.grams, 0) ?? 0;
      const parts = p?.basis === 'recipe' && p.parts.length > 1 ? scaleItems(p.parts.flatMap((x) => { const f = partFood(x.foodId); return f ? [{ ...partItem(x, f), touched: true }] : []; }), e.grams / whole) : null;
      setPlate({ ...EMPTY, name: one.name, dish: e.foodId, items: (params.get('open') === '1' && (parts ?? splitItem([one], food.id))) || [one] });
      setMeal(e.meal);
      setDate(e.date);
    } else if (savedId) {
      const m = s.savedMeals.find((x) => x.id === savedId);
      if (m) setPlate({ ...EMPTY, name: m.name, dish: m.plate?.dish, items: m.items.map((i) => { const food = restore(i.foodId, i.food); return { food, name: splitName(i.food.name).title, grams: i.grams, unit: unitFor(food, i.unit, m.plate?.dish), touched: true }; }) });
    } else if (handed) {
      if (params.get('open') === '1') setPlate((x) => ({ ...x, items: (x.items.length === 1 && splitItem(x.items, x.items[0].food.id)) || x.items }));
    } else {
      const id = params.get('dish'), p = plateFor(id), alone = !p || p.parts.length < 2;
      if (!id || draft?.dish === id) return;
      const food = foodById(id) ?? s.customFoods.find((c) => c.id === id) ?? s.remoteFoods[id];
      if (alone && food) {
        setRestored(false);
        const one: PlateItem = { ...foodItem(food, splitName(food.name).title), touched: true };
        const asked = Number(params.get('g'));
        if (asked > 0) Object.assign(one, { grams: asked, unit: Math.abs(asked - one.grams) < 0.5 ? one.unit : 'g' });
        setPlate({ ...EMPTY, name: one.name, dish: id, items: (params.get('open') === '1' && splitItem([one], id)) || [one] });
      } else if (p) { setRestored(false); setPlate({ ...EMPTY }); openDish(p); }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, ready]);
  useEffect(() => { if (!editing && !savedId) writeDraft(items.length ? plate : null); }, [plate, items.length, editing, savedId]);

  const { totals, known } = useMemo(() => plateTotals(items), [items]);
  const noKcal = items.filter((i) => i.food.per100.kcal == null).map((i) => i.name);
  const setAmount = (id: string, p: Partial<PlateItem>) => setItems((x) => x.map((i) => (i.food.id === id ? { ...i, ...p, touched: true, ai: undefined } : i)));
  const has = (id: string) => items.some((i) => i.food.id === id);

  function add(item: PlateItem) {
    haptic();
    if (has(item.food.id)) { toast(`${item.name} is already on your plate. Change its amount there.`); setPicker(null); return; }
    setItems((x) => addOnce(x, [item]));
    toast(`${item.name} added`);
    setPicker(null);
  }
  const addPart = (p: PlatePart) => {
    const food = partFood(p.foodId);
    if (!food) return;
    // A usual part put back returns at this plate's size, once.
    const inProfile = profile?.parts.find((x) => x.foodId === p.foodId);
    add(partItem(inProfile ?? p, food, inProfile ? profile!.sizes?.[size] ?? 1 : 1, !!inProfile));
  };
  /** Cooked another way: the same food and amount, with that way's own figures. */
  function setWay(item: PlateItem, way: { way: string; food: Food }) {
    if (way.food.id === item.food.id) return;
    if (has(way.food.id)) { toast(`${everydayName(way.food)} is already on your plate`); return; }
    haptic();
    setItems((x) => x.map((i) => (i.food.id === item.food.id ? { ...i, food: way.food, name: cookedName(i.name, way.food, way.way), unit: unitFor(way.food, i.unit, undefined), touched: true, ai: undefined } : i)));
    setOpen(way.food.id);
  }
  function setScale(to: number) {
    haptic();
    setPlate((x) => ({ ...x, scale: to, items: scaleItems(x.items, to / (x.scale ?? 1)) }));
  }
  function pick(food: Food, name: string, part?: PlatePart, sameAmount?: boolean) {
    if (picker?.kind === 'swap' && picker.swap) {
      if (food.id !== picker.swap && has(food.id)) { toast(`${name} is already on your plate`); return; }
      const was = items.find((i) => i.food.id === picker.swap);
      const next = sameAmount && was ? { food, name, grams: was.grams, unit: 'g', touched: true } : part ? partItem(part, food) : foodItem(food, name);
      haptic();
      setItems((x) => x.map((i) => (i.food.id === picker.swap ? { ...next, entryId: i.entryId } : i)));
      setPicker(null);
      return;
    }
    const p = !dish ? plateFor(food.id) : undefined;
    if (p) { haptic(); setPicker(null); openDish(p); return; }
    if (part) addPart(part); else add(foodItem(food, name));
  }
  const suits = (food: Food) => fitsDiet(food, diet) && !foodAllergens(food, avoid).length;
  const meats = useMemo(() => (db ? meatChoices(items, profile, suits, partFood) : []), [db, items, profile, diet, avoid]); // eslint-disable-line react-hooks/exhaustive-deps
  const meatNow = items.find((i) => meatKind(i.food));
  const kindNow = meatNow && meatKind(meatNow.food);
  const waysNow = meats.find((m) => m.kind === kindNow)?.ways ?? [];
  /** Chicken, beef, fish…: takes the place of the meat on the plate. Everything else stays as it is. */
  function setMeat(choice: MeatChoice | null, way?: string) {
    haptic();
    const before = items;
    if (!choice) {
      if (!meatNow) return;
      setItems((x) => chooseMeat(x, null));
      toast(`${meatNow.name} removed`, { action: { label: 'Undo', run: () => patch({ items: before }) } });
      return;
    }
    const part = meatPart(choice, profile, partFood, suits, way), food = partFood(part.foodId);
    if (!food || food.id === meatNow?.food.id) return;
    const next = partItem(part, food, profile?.sizes?.[size] ?? 1, true);
    // In an opened dish the new meat goes in at the weight of the old one.
    setItems((x) => chooseMeat(x, meatNow && meatNow.base == null ? { food, name: next.name, grams: meatNow.grams, unit: 'g', touched: true } : next));
  }
  function remove(item: PlateItem) {
    haptic();
    const before = items;
    setItems((x) => x.filter((i) => i.food.id !== item.food.id));
    toast(`${item.name} removed`, { action: { label: 'Undo', run: () => patch({ items: before }) } });
  }
  function startOver() { setPlate({ ...EMPTY }); setRestored(false); setOpen(null); }

  const future = date > today;
  const list = items.filter((i) => i.grams > 0);
  const plateName = plate.name.trim() || defaultName(list);
  /** The food as the diary keeps it: the record's own numbers under its everyday name. */
  const named = (i: PlateItem): Food => ({ ...i.food, name: i.name });
  const asSaved = () => list.map((i) => ({ foodId: i.food.id, food: named(i), grams: i.grams, unit: i.unit }));
  const leave = () => {
    if (fromPlanner) nav(`/coach?view=plan&sub=week&day=${date}${meal ? `&slot=${meal}` : ''}`, { replace: true });
    else nav(editing ? `/history?date=${date}` : date === today ? '/' : `/?date=${date}`, { replace: true });
  };

  function finish(action: 'diary' | 'plan' | 'save') {
    if (!list.length) return;
    if (action !== 'save' && !meal) { toast('Choose which meal first'); return; }
    if (tappedTwice('plate')) return;
    const planned = action === 'plan' || future;
    if (action !== 'save' && meal) {
      const id = crypto.randomUUID();
      list.forEach((i, k) => addEntry({ date, meal, food: named(i), grams: i.grams, planned, ...(k === 0 && plate.photoId && { photoId: plate.photoId }), ...(i.ai && { note: 'Portion estimated by AI — edit to your real weight' }), plate: { id, name: plateName, dish, unit: i.unit } }));
      // A photo kept in the diary without numbers now has its foods.
      if (plate.photoId) for (const e of useStore.getState().entries) if (e.foodId === 'photo-only' && e.photoId === plate.photoId) removeEntry(e.id, { keepPhoto: true });
    }
    if (action === 'save' || keep) saveMeal(plateName, asSaved().map((x) => ({ ...x, plate: { id: '', name: '', unit: x.unit } }) as unknown as LogEntry), { dish });
    writeDraft(null);
    haptic([10, 30, 10]);
    toast(action === 'save' ? 'Saved to Saved meals' : planned ? `Planned for ${fromKey(date).toLocaleDateString(undefined, { weekday: 'long' })}${keep ? ' and saved' : ''}` : `${plateName} added to ${meal ? MEAL_LABELS[meal] ?? mealLabel(meal) : 'your diary'}${keep ? ' and saved' : ''}`);
    if (action === 'save') nav('/add?tab=saved', { replace: true }); else leave();
  }
  /** Changing a logged plate: the same diary entries are updated, so nothing is counted twice. */
  function saveChanges() {
    if (!list.length || tappedTwice('plate')) return;
    const old = useStore.getState().entries.filter((e) => (entryId ? e.id === entryId : e.plate?.id === editId && e.date === date && e.meal === meal && !!e.planned === (params.get('plan') === '1')));
    if (!old.length) { toast('This plate is no longer in your diary'); return; }
    // One food that's now several becomes a plate of its own, in the same meal and at the same time.
    const ref = { id: editId ?? old[0].plate?.id ?? crypto.randomUUID(), name: plateName, dish };
    // A swapped part is a different food, so it becomes a new entry in the same place.
    const same = (e: LogEntry, i: PlateItem) => i.entryId === e.id && e.foodId === i.food.id;
    for (const e of old) if (!list.some((i) => same(e, i))) removeEntry(e.id, { keepPhoto: true });
    let photo = list.some((i) => old.some((e) => e.photoId && same(e, i))) ? undefined : old.find((e) => e.photoId)?.photoId;
    for (const i of list) {
      const e = old.find((x) => same(x, i));
      if (e) updateEntry(e.id, { grams: i.grams, plate: { ...ref, unit: i.unit } });
      else { addEntry({ date, meal: old[0].meal, food: named(i), grams: i.grams, planned: old[0].planned, time: old[0].time, ...(photo && { photoId: photo }), plate: { ...ref, unit: i.unit } }); photo = undefined; }
    }
    haptic([10, 30, 10]);
    toast(`${plateName} updated`);
    leave();
  }

  // The dish this plate started from, or the one food on it.
  const base = (dish ? foodById(dish) : undefined) ?? (items.length === 1 ? items[0].food : undefined);
  const fitting = (p: PlatePart) => { const f = !has(p.foodId) && partFood(p.foodId); return !!f && fitsDiet(f, diet) && !foodAllergens(f, avoid).length; };
  const ownSides = profile ? [...profile.parts, ...profile.sides].filter((p) => { const f = !has(p.foodId) && partFood(p.foodId); return f && !(meats.length && meatKind(f)); }) : [];
  // The dish's own sides, then what people often have with this kind of dish.
  const offered = [...ownSides, ...(db ? usualSides(base) : []).filter((p) => fitting(p) && !ownSides.some((o) => o.name === p.name || o.foodId === p.foodId) && !items.some((i) => i.name === p.name))].slice(0, Math.max(6, ownSides.length));
  /** Which parts have a recipe of their own to open. */
  const opens = useMemo(() => new Set(items.filter((i) => canOpen(i.food, i.grams)).map((i) => i.food.id)), [items]);
  // One food without an ingredient list (a packet, a food-table dish): dishes of ours like it can be changed inside.
  const closed = items.length === 1 && !opens.size && /mixed|dish|meal|soup|pizza|burger|sandwich|fast/i.test(`${items[0].food.category} ${items[0].food.name}`) && !ingredientParts(items[0].food, 100) ? items[0] : null;
  const similar = useMemo(() => (db && closed ? [...new Set(dishSearches(splitName(closed.food.name).title).flatMap((q) => searchInOrder(q, { limit: 30 })))].filter((f) => f.source === 'recipe' && f.id !== closed.food.id) : []), [db, closed?.food.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const like = similar.filter((f) => fitsDiet(f, diet) && !foodAllergens(f, avoid).length).slice(0, 3);
  // Only dishes that share the food's name can stand in for it: a guess has to be about the same dish.
  const guess = closed ? estimateParts(closed.food, closed.grams, similar.filter((f) => sameDish(closed.food, f))) : null;
  const original = dish && !editing && !savedId && !handed ? foodById(dish) : undefined;
  const mine = useStore((s) => s.savedMeals);
  const weight = items.reduce((t, i) => t + i.grams, 0);
  const gone = ready && (editing && !plate.dish || !!savedId) && !items.length && !plate.name;

  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-36">
      <header className="pt-safe flex items-center gap-3 pb-3">
        <BackButton onClick={() => goBack(nav)} />
        <h1 className="flex-1 page-title">{editing ? 'Change your plate' : 'Build your plate'}</h1>
      </header>

      {restored && items.length > 0 && (
        <p className="mb-2 flex items-center justify-between gap-3 px-1 text-[14px] text-silver" data-testid="plate-restored">Your unfinished plate is still here.
          <button onClick={startOver} className="min-h-11 shrink-0 font-semibold text-accent">Start over</button>
        </p>
      )}
      {error && <p className="card p-4 text-[15px]">The food list couldn’t load. Check your connection and open this again.</p>}
      {gone && <p className="card p-5 text-[15px] text-silver">This plate isn’t there any more. It may have been deleted. <Link to="/meal" replace className="font-semibold text-accent" onClick={() => setPlate(EMPTY)}>Build a new one</Link></p>}

      {!items.length && !gone && (
        <section data-testid="plate-start">
          <p className="px-1 text-[15px] text-silver">Pick a dish, then change, add or remove anything in it.</p>
          <div className="mt-3"><FoodSearch autoFocus={!editing} onPick={pick} placeholder="Search a dish or food, e.g. thali" /></div>
          {mine.length > 0 && (
            <div className="mt-5" data-testid="my-dishes">
              <h2 className="px-1 text-[17px] font-bold">Saved by you</h2>
              <div className="mt-2 flex flex-wrap gap-2">{mine.slice(0, 6).map((m) => <button key={m.id} disabled={!db} onClick={() => { haptic(); setPlate({ ...EMPTY, name: m.name, dish: m.plate?.dish, items: m.items.map((i) => { const food = restore(i.foodId, i.food); return { food, name: splitName(i.food.name).title, grams: i.grams, unit: unitFor(food, i.unit, m.plate?.dish), touched: true }; }) }); }} className="chip !h-11 max-w-full text-[14px]"><Bookmark size={14} className="shrink-0" /> <span className="truncate">{m.name}</span></button>)}</div>
            </div>
          )}
          <h2 className="mt-5 px-1 text-[17px] font-bold">Ready-made plates</h2>
          <ul className="mt-2 space-y-2">
            {(allPlates ? readyMade : readyMade.slice(0, 7)).map((p) => (
              <li key={p.dish}><button disabled={!db} onClick={() => { haptic(); openDish(p); }} className="card flex w-full items-center gap-3 p-4 text-left" data-testid={`dish-${p.dish}`}>
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent/12 text-accent"><Layers size={20} /></span>
                <span className="min-w-0 flex-1"><span className="block font-semibold">{p.name}</span><span className="block text-[14px] text-silver">{p.parts.map((x) => x.name).join(', ')}</span></span>
                <Plus size={18} className="shrink-0 text-accent" />
              </button></li>
            ))}
          </ul>
          {!allPlates && readyMade.length > 7 && <button onClick={() => setAllPlates(true)} className="mt-1 flex h-12 w-full items-center justify-center text-[14px] font-semibold text-accent" data-testid="more-plates">Show {readyMade.length - 7} more plates</button>}
          <p className="mt-2 px-1 text-[13px] text-silver">Search above for thousands more.</p>
        </section>
      )}

      {items.length > 0 && (
        <>
          <section className="card p-4" data-testid="plate-card">
            <label className="sr-only" htmlFor="meal-name">Plate name</label>
            <input id="meal-name" value={plate.name} maxLength={60} onChange={(e) => patch({ name: e.target.value })} placeholder={defaultName(items)} className="w-full rounded-xl bg-transparent text-[22px] font-bold outline-none placeholder:text-ink focus:bg-raised focus:px-2" />
            {profile && versionsOf(profile).length > 1 && !editing && (
              <div className="mt-2 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Which one did you have?">
                {versionsOf(profile).map((v) => <button key={v.dish} role="radio" aria-checked={v.dish === dish} onClick={() => { if (v.dish !== dish) { haptic(); openDish(v); } }} className={cx('chip !h-auto min-h-10 !px-3 py-1.5 text-left text-[13px]', v.dish === dish && 'chip-on')}>{v.version}</button>)}
              </div>
            )}
            {profile?.sizes && items.some((i) => i.base != null) && (
              <div className="mt-3" data-testid="plate-size">
                <Segmented full value={size} onChange={(s: PlateSize) => { haptic(); setPlate((x) => ({ ...x, size: s, items: resize(x.items, profile.sizes![s]) })); }} options={[{ value: 'small', label: 'Small' }, { value: 'regular', label: 'Regular' }, { value: 'large', label: 'Large' }]} />
              </div>
            )}
            {profile && !editing && !savedId && <p className="mt-2 text-[13px] text-silver">{profile.basis === 'recipe' ? 'Amounts from our stored recipe for this dish.' : 'Amounts are typical, not measured.'} Change them to match your plate.</p>}
            {closed && (
              <div className="mt-2 text-[13px] text-silver" data-testid="no-breakdown">
                <p>We don’t have an ingredient list for this one, so it counts as one food.{guess ? '' : like.length ? ' You can add to it, or start from a dish you can change inside:' : ' You can add to it below.'}</p>
                {guess && (
                  <>
                    <button onClick={() => { const before = plate; haptic(); setOpen(null); patch({ items: guess.items.map((i) => ({ ...i })), name: plate.name || closed.name, like: splitName(guess.from.name).title }); toast('Estimated. Check each amount.', { action: { label: 'Undo', run: () => setPlate(before) } }); }} className="mt-1 flex min-h-11 items-center gap-1.5 text-[14px] font-semibold text-accent" data-testid="estimate-parts"><ListTree size={16} /> Estimate what’s in it</button>
                    {like.length > 0 && <p>Or start from a dish you can change inside:</p>}
                  </>
                )}
                {like.length > 0 && <div className="mt-1.5 flex flex-wrap gap-1.5">{like.map((f) => <button key={f.id} onClick={() => { haptic(); const p = plateFor(f.id); if (p && p.parts.length > 1) { setPlate({ ...EMPTY }); openDish(p); return; } const one = { ...foodItem(f, splitName(f.name).title), touched: true }; setPlate({ ...EMPTY, name: one.name, dish: f.id, items: splitItem([one], f.id) ?? [one] }); }} className="chip !h-auto min-h-10 py-1.5 text-left text-[13px]">{splitName(f.name).title}</button>)}</div>}
              </div>
            )}
            {plate.like && <p className="mt-2 rounded-2xl bg-raised px-3.5 py-2.5 text-[13px]" data-testid="plate-estimate"><b>Estimate.</b> <span className="text-silver">These ingredients come from our recipe for {plate.like}, sized to the same calories. Yours may be different, so check each amount.</span></p>}
            {items.some((i) => i.ai) && <p className="mt-2 rounded-2xl bg-raised px-3.5 py-2.5 text-[13px]" data-testid="plate-ai"><b>AI estimate.</b> <span className="text-silver">AI named these foods and guessed their weights from your photo. Check each one and correct what’s wrong. The nutrition comes from the food database.</span></p>}

            {meats.length > 0 && (
              <div className="mt-3" data-testid="plate-meat">
                <p id="meat-label" className="text-[14px] font-semibold">{meats.some((m) => m.kind !== 'tofu' && m.kind !== 'beans') ? 'Which meat or fish?' : 'Which protein?'}</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby="meat-label">
                  {meats.map((m) => <button key={m.kind} role="radio" aria-checked={m.kind === kindNow} onClick={() => { if (m.kind !== kindNow) setMeat(m); }} className={cx('chip !h-11 !px-3.5 text-[14px]', m.kind === kindNow && 'chip-on')}>{m.label}</button>)}
                  <button role="radio" aria-checked={!meatNow} onClick={() => setMeat(null)} className={cx('chip !h-11 !px-3.5 text-[14px]', !meatNow && 'chip-on')}>None</button>
                </div>
                {waysNow.length > 1 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="How was it cooked?" data-testid="plate-way">
                    {waysNow.map((w) => <button key={w.way} role="radio" aria-checked={w.part.foodId === meatNow?.food.id} onClick={() => setMeat(meats.find((m) => m.kind === kindNow)!, w.way)} className={cx('min-h-11 rounded-full px-3 text-[14px]', w.part.foodId === meatNow?.food.id ? 'bg-raised font-bold text-ink' : 'text-silver')}>{w.way}</button>)}
                  </div>
                )}
              </div>
            )}

            <ul className="-mx-1 mt-3 divide-y divide-line" aria-label="On your plate">
              {items.map((i) => (
                <li key={i.food.id} className="px-1 py-3" data-testid="plate-part">
                  <div className="flex items-start gap-2">
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 text-[17px] font-semibold">{i.name}<AllergyTag food={i.food} />{i.ai && <span className="rounded-full border border-dashed border-silver/60 px-2 text-[11px] font-semibold text-silver">AI estimate</span>}</span>
                      <span className="num block text-[13px] text-silver">{i.food.per100.kcal == null ? 'Calories unknown' : `${fmt((i.food.per100.kcal * i.grams) / 100)} kcal`} · {fmt((i.food.per100.protein * i.grams) / 100, 1)} g protein</span>
                    </span>
                    <button onClick={() => setPicker({ kind: 'swap', swap: i.food.id })} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-silver active:bg-raised" aria-label={`Swap ${i.name}`}><ArrowLeftRight size={17} /></button>
                    <button onClick={() => remove(i)} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-silver active:bg-raised" aria-label={`Remove ${i.name}`}><Trash2 size={17} /></button>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <button onClick={() => { haptic(); setAmount(i.food.id, { grams: nudge(i, -1) }); }} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-raised" aria-label={`Less ${i.name}`}><Minus size={17} /></button>
                    <button onClick={() => setOpen(open === i.food.id ? null : i.food.id)} aria-expanded={open === i.food.id} aria-label={`Amount of ${i.name}: ${amountText(i)}. Type an exact amount`} className="num flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl bg-raised px-2 py-1 text-[15px] font-bold leading-tight" data-testid="part-amount">
                      <span className="min-w-0 text-center">{amountText(i)} {!/ g$/.test(amountText(i)) && <span className="block text-[13px] font-medium text-silver">{fmt(i.grams)} g</span>}</span><ChevronDown size={15} className={cx('shrink-0 text-dim transition', open === i.food.id && 'rotate-180')} />
                    </button>
                    <button onClick={() => { haptic(); setAmount(i.food.id, { grams: nudge(i, 1) }); }} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-raised" aria-label={`More ${i.name}`}><Plus size={17} /></button>
                  </div>
                  {open === i.food.id && <ExactAmount item={i} onChange={(p) => setAmount(i.food.id, p)} />}
                  {open === i.food.id && cookingWays(i.food).length > 1 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={`How was the ${i.name.toLowerCase()} cooked?`} data-testid="part-ways">
                      {cookingWays(i.food).map((w) => <button key={w.way} role="radio" aria-checked={w.food.id === i.food.id} onClick={() => setWay(i, w)} className={cx('chip !h-10 !px-3 text-[13px]', w.food.id === i.food.id && 'chip-on')}>{w.way}</button>)}
                    </div>
                  )}
                  {opens.has(i.food.id) && <button onClick={() => openPart(i.food.id)} className="mt-1 flex min-h-11 items-center gap-1.5 text-[14px] font-semibold text-accent" data-testid="open-part" aria-label={`Change what’s in ${i.name}`}><ListTree size={16} /> Change what’s in it</button>}
                </li>
              ))}
            </ul>

            {offered.length > 0 && (
              <div className="mt-2" data-testid="usual-sides">
                <p className="text-[13px] font-semibold text-silver">Often eaten with it</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">{offered.map((p) => <button key={p.foodId} onClick={() => addPart(p)} className="chip !h-10 text-[14px]"><Plus size={14} /> {p.name}</button>)}</div>
              </div>
            )}
            <div className="mt-4 grid grid-cols-3 gap-2">
              <button onClick={() => setPicker({ kind: 'protein' })} className="btn-ghost !h-12 !gap-1 !px-1 text-[14px]" data-testid="add-protein"><Plus size={15} /> Protein</button>
              <button onClick={() => setPicker({ kind: 'side' })} className="btn-ghost !h-12 !gap-1 !px-1 text-[14px]" data-testid="add-side"><Plus size={15} /> Side</button>
              <button onClick={() => setPicker({ kind: 'extra' })} className="btn-ghost !h-12 !gap-1 !px-1 text-[14px]" data-testid="add-extra"><Plus size={15} /> Extra</button>
            </div>
            {!(profile?.sizes && items.some((i) => i.base != null)) && (
              <div className="mt-4" data-testid="plate-scale">
                <p id="scale-label" className="text-[14px] font-semibold">How much of all this did you have?</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby="scale-label">{SCALES.map(([v, l]) => <button key={v} role="radio" aria-checked={(plate.scale ?? 1) === v} onClick={() => setScale(v)} className={cx('chip !h-10 !px-3 text-[14px]', (plate.scale ?? 1) === v && 'chip-on')}>{l}</button>)}</div>
              </div>
            )}
            {original && (canOpen(original) || !!profile) && items.some((i) => i.touched || i.base == null) && <button onClick={() => { const before = plate; haptic(); if (profile && profile.parts.length > 1) { setPlate({ ...EMPTY }); openDish(profile); } else { const one = { ...foodItem(original, splitName(original.name).title), touched: true }; setPlate({ ...EMPTY, name: one.name, dish, items: [one] }); } toast('Back to the original dish', { action: { label: 'Undo', run: () => setPlate(before) } }); }} className="mt-2 flex min-h-11 items-center text-[14px] font-semibold text-silver" data-testid="plate-original">Put the original dish back</button>}
          </section>

          <section className="card mt-3 p-4" data-testid="plate-nutrition">
            <h2 className="text-[17px] font-bold">Whole plate</h2>
            <dl className="mt-2 grid grid-cols-4 gap-2 text-center">
              {([['Calories', known.kcal, ''], ['Protein', totals.protein, ' g'], ['Carbs', known.carbs, ' g'], ['Fat', known.fat, ' g']] as const).map(([l, v, u]) => (
                <div key={l} className="rounded-2xl bg-raised px-1 py-2"><dd className="num text-[17px] font-extrabold">{v == null ? '?' : `${fmt(v)}${u}`}</dd><dt className="text-[13px] text-silver">{l}</dt></div>
              ))}
            </dl>
            {noKcal.length > 0 && <p className="mt-2 text-[13px] text-silver">No calorie figure for {noKcal.join(', ')}, so the real total is higher.</p>}
            <details className="group mt-3">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-[15px] font-semibold">All nutrients <ChevronDown size={17} className="text-dim transition group-open:rotate-180" /></summary>
              <GroupedNutrientList compact priority={priority} values={Object.fromEntries(EXTRA_KEYS.map((k) => [k, known[k]]))} incomplete={Object.fromEntries(EXTRA_KEYS.map((k) => [k, totals.incomplete[k]]))} />
              {EXTRA_KEYS.some((k) => totals.incomplete[k] && known[k] != null) && <p className="mt-2 text-[13px] text-dim">* At least one food has no figure for this, so the real amount may be higher.</p>}
            </details>
            <details className="group">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-[15px] font-semibold">Cooked it all together? <ChevronDown size={17} className="text-dim transition group-open:rotate-180" /></summary>
              <label className="label" htmlFor="meal-cooked">Weight after cooking (g)</label>
              <input id="meal-cooked" inputMode="decimal" className="field" value={cooked} onChange={(e) => patch({ cooked: e.target.value.replace(/[^\d.]/g, '') })} placeholder={`${fmt(weight)} g before cooking`} />
              {(() => { const w = Number(cooked) > 0 ? Number(cooked) : weight; return w > 0 && (
                <p className="num mt-2 rounded-2xl bg-raised px-4 py-3 text-[14px]" data-testid="meal-per100">Per 100 g of the finished meal: <b>{fmt((totals.kcal * 100) / w)} kcal</b> · {fmt((totals.protein * 100) / w, 1)} g protein</p>
              ); })()}
            </details>
          </section>
        </>
      )}

      <Sheet open={!!picker} onClose={() => setPicker(null)} title={picker?.kind === 'protein' ? 'Add protein' : picker?.kind === 'swap' ? `Swap ${items.find((i) => i.food.id === picker.swap)?.name ?? ''}` : picker?.kind === 'extra' ? 'Add an ingredient' : 'Add a side'}>
        {picker && (() => {
          const swapping = items.find((i) => i.food.id === picker.swap);
          const mine = items.filter(isProtein);
          const wantProtein = picker.kind === 'protein' || (!!swapping && isProtein(swapping));
          const instead = swapping ? alternativesTo(swapping.food, (f) => suits(f) && !has(f.id)) : [];
          const ideas = (picker.kind === 'extra' ? EXTRAS : wantProtein ? PROTEINS : [...usualSides(base, 9), ...SIDES].filter((p, k, a) => a.findIndex((o) => o.foodId === p.foodId) === k)).flatMap((p) => { const food = foodById(p.foodId); return food && !has(p.foodId) && fitsDiet(food, diet) && !foodAllergens(food, avoid).length ? [{ p, food }] : []; });
          return (
            <div className="pb-2" data-testid="plate-picker">
              {picker.kind === 'protein' && mine.length > 0 && <p className="mb-3 rounded-2xl bg-raised px-4 py-3 text-[14px]">Already on your plate: <b>{mine.map((i) => i.name).join(', ')}</b>. What you pick here is added as well. To change {mine.length === 1 ? 'it' : 'one'} instead, use <ArrowLeftRight size={13} className="inline" aria-label="Swap" /> on the plate.</p>}
              <FoodSearch onPick={pick} placeholder={picker.kind === 'extra' ? 'Search, e.g. mushrooms, cheese' : wantProtein ? 'Search, e.g. duck, turkey, prawns' : 'Search any food'}
                empty={<>{instead.length > 0 && <div className="mt-3" data-testid="swap-similar"><p className="px-1 text-[14px] font-semibold">Something like it <span className="font-normal text-silver">(same amount, {amountText({ ...swapping!, unit: 'g' })})</span></p><div className="mt-2 flex flex-wrap gap-1.5">{instead.map((a) => <button key={a.food.id} onClick={() => pick(a.food, a.name, undefined, true)} className="chip !h-11 text-[14px]">{a.name}</button>)}</div></div>}
                  <ul className="card mt-3 divide-y divide-line p-1">{ideas.map(({ p, food }) => (
                  <li key={p.foodId}><button onClick={() => pick(food, p.name, p)} className="flex min-h-12 w-full items-center gap-3 px-3 py-2.5 text-left">
                    <span className="min-w-0 flex-1"><span className="block font-semibold">{p.name}</span><span className="num block text-[13px] text-silver">{amountText({ food, unit: p.unit, grams: p.grams })} · {fmt(((food.per100.kcal ?? 0) * p.grams) / 100)} kcal · {fmt((food.per100.protein * p.grams) / 100)} g protein</span></span>
                    <Plus size={18} className="shrink-0 text-accent" />
                  </button></li>
                ))}</ul></>} />
            </div>
          );
        })()}
      </Sheet>

      <Sheet open={finishing} onClose={() => setFinishing(false)} title={plateName}>
        <div className="space-y-4 pb-2" data-testid="plate-finish">
          <div>
            <p className="label">Which meal?</p>
            <div className="flex flex-wrap gap-1.5">{mealOptions.map((m) => <button key={m.value} onClick={() => setMeal(m.value)} aria-pressed={meal === m.value} className={cx('chip !h-11 text-[14px]', meal === m.value && 'chip-on')}>{m.label}</button>)}</div>
          </div>
          <div>
            <p className="label">Day</p>
            <div className="no-scrollbar -mx-5 -my-1 flex gap-2 overflow-x-auto px-5 py-1">
              {[...new Set([...(DAYS.some((d) => addDays(today, d) === date) ? [] : [date]), ...DAYS.map((d) => addDays(today, d))])].map((d) => <button key={d} onClick={() => setDate(d)} aria-pressed={date === d} className={cx('chip !h-11 shrink-0 text-[14px]', date === d && 'chip-on')}>{d === today ? 'Today' : d === addDays(today, -1) ? 'Yesterday' : d === addDays(today, 1) ? 'Tomorrow' : fromKey(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</button>)}
            </div>
          </div>
          <label className="flex min-h-12 items-center gap-3 rounded-2xl bg-raised px-4 py-3 text-[15px]">
            <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="h-5 w-5 accent-[rgb(var(--accent))]" />
            Also save it to use again
          </label>
          <div className="grid gap-2">
            {future || fromPlanner
              ? <button onClick={() => finish('plan')} className="btn-primary w-full">Plan it for {date === today ? 'today' : fromKey(date).toLocaleDateString(undefined, { weekday: 'long' })}</button>
              : <><button onClick={() => finish('diary')} className="btn-primary w-full" data-testid="plate-log"><Check size={18} /> Add to diary</button>
                <button onClick={() => finish('plan')} className="btn-ghost w-full">Plan it, I haven’t eaten it yet</button></>}
            {savedId
              ? <button onClick={() => { if (tappedTwice('plate')) return; updateSavedMeal(savedId, { name: plateName, items: asSaved() }); toast('Saved meal updated'); nav('/add?tab=saved', { replace: true }); }} className="btn-ghost w-full">Update the saved meal only</button>
              : <button onClick={() => finish('save')} className="btn-ghost w-full">Only save it, don’t log</button>}
          </div>
        </div>
      </Sheet>

      {items.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg/95 px-5 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 backdrop-blur">
          <div className="mx-auto flex max-w-lg items-center gap-3">
            <p className="num min-w-0 flex-1 text-[15px]" aria-live="polite" data-testid="plate-total"><b>{known.kcal == null ? '?' : fmt(totals.kcal)} kcal</b><span className="block text-[13px] text-silver">{fmt(totals.protein)} g protein · {items.length} food{items.length === 1 ? '' : 's'}</span></p>
            {editing
              ? <button onClick={saveChanges} disabled={!list.length} className="btn-primary !h-12 !px-6" data-testid="plate-save"><Check size={18} /> Save changes</button>
              : <button onClick={() => { haptic(); setFinishing(true); }} disabled={!list.length} className="btn-primary !h-12 !px-6" data-testid="meal-next">{savedId ? 'Save or log' : 'Add to diary'}</button>}
          </div>
        </div>
      )}
    </div>
  );
}

/** Type an exact amount in any measure this food has. */
function ExactAmount({ item, onChange }: { item: PlateItem; onChange: (p: Partial<PlateItem>) => void }) {
  const [qty, setQty] = useState<string | undefined>();
  // The + and − buttons above change the amount too: show the new number then.
  useEffect(() => setQty(undefined), [item.unit]);
  const [mine, setMine] = useState(item.grams);
  return (
    <div className="mt-1" data-testid="exact-amount">
      <IngredientAmount food={item.food} item={{ foodId: item.food.id, name: item.name, grams: item.grams, per100: item.food.per100, unit: item.unit, qty: mine === item.grams ? qty : undefined }}
        onChange={(n) => { setQty(n.qty); setMine(n.grams); onChange({ grams: n.grams, unit: n.unit ?? 'g' }); }} />
    </div>
  );
}

/** Search the food database; `empty` shows until something is typed. */
function FoodSearch({ onPick, placeholder, empty, autoFocus }: { onPick: (f: Food, name: string) => void; placeholder: string; empty?: React.ReactNode; autoFocus?: boolean }) {
  const { db } = useFoodDb();
  const custom = useStore((s) => s.customFoods);
  const [q, setQ] = useState('');
  const all = useAllFoods(); // more dishes arrive just after the app opens: search again then
  const results = useMemo(() => (db && q.trim().length > 1 ? searchInOrder(q, { limit: 15, custom }) : []), [db, all, q, custom]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <label className="relative block">
        <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-silver" />
        <input autoFocus={autoFocus} value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} className="field !pl-11" aria-label="Search foods to add" />
      </label>
      {q.trim().length < 2 ? empty : results.length > 0 ? (
        <ul className="card mt-2 divide-y divide-line p-1" data-testid="plate-results">
          {results.map((f) => {
            const s = splitName(f.name), p = plateFor(f.id);
            return (
              <li key={f.id}><button onClick={() => { onPick(f, s.title); setQ(''); }} className="flex min-h-12 w-full items-center gap-3 px-3 py-2.5 text-left">
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{s.title}</span><span className="block truncate text-[13px] text-silver">{p && p.parts.length > 1 ? `Full plate: ${p.parts.map((x) => x.name).join(', ')}` : `${s.detail || f.category} · ${f.per100.kcal == null ? 'calories unknown' : `${fmt(f.per100.kcal)} kcal`} per 100 g`}</span></span>
                <AllergyTag food={f} />
                {p && p.parts.length > 1 ? <Layers size={18} className="shrink-0 text-accent" /> : <Plus size={18} className="shrink-0 text-accent" />}
              </button></li>
            );
          })}
        </ul>
      ) : db ? <p className="mt-3 px-1 text-[14px] text-silver">Nothing in the app’s own foods.{q.trim().length < 3 ? ' Keep typing to search online too.' : ''}</p> : <p className="mt-3 px-1 text-[14px] text-silver">Loading foods…</p>}
      {db && <WorldProducts query={q.trim()} onPick={(f) => { onPick(f, splitName(f.name).title); setQ(''); }} localCount={results.length} localMatch={closeMatch(q, results.slice(0, 12).map((r) => r.name))} />}
    </>
  );
}
