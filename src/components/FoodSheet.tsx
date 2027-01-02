import { energy, energyNum, energyUnit } from '@/lib/show';
import { packCode } from '@/lib/packPhotos';
import { isNigerian, mayOffer } from '@/lib/tastes';
import { makeItem } from '@/lib/grocery';
import { doubtful } from '@/lib/foodCheck';
import { useAddToGrocery } from './grocery/AddToGrocery';
import { groupOf, parseQty, unitOptions, type UnitChoice } from '@/lib/units';
import { dbServing, servingUnit } from '@/lib/dbServing';
import { AmountUnit, inUnit } from './AmountUnit';
import { fmtQty, measureText } from '@/lib/units';
import { VeganCheck } from './VeganCheck';
import { CreateFood } from './CreateFood';
import { NO_MEAL, mealTime, useMealOptions } from '@/lib/meals';
import { MealPicker } from './MealPicker';
import { AddExtras } from './AddExtras';
import { extraAmount, extraGrams, type Extra } from '@/lib/extras';
import { DiaryOrPlan, planDay } from './DiaryOrPlan';
import { rememberMeal } from '@/lib/meals';
import { Link, useNavigate } from 'react-router-dom';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Camera, ChevronDown, Heart, ImagePlus, Plus, Trash2, Copy, ArrowLeftRight, Mic, ShoppingBasket, Layers, Package, ScanText } from 'lucide-react';
import type { CustomFood, Food, LogEntry, Meal, Per100 } from '@/lib/types';
import { RecipeInside } from './RecipeInside';
import { KnownBar } from './Known';
import { ReportFood } from './ReportFood';
import { corrected } from '@/lib/foodFixes';
import { SaveLeftover } from './Leftovers';
import { snapshot } from '@/lib/leftovers';
import { nutrientsFor, round1, scale } from '@/lib/nutrition';
import { ALL_KEYS } from '@/lib/nutrients';
import { useDetails, valueOf } from '@/lib/nutrientDetails';
import { GroupedNutrientList, MACRO_COLOR, PriorityGlance, usePriorityNutrients, RefNote } from './Nutrients';
import { useFullProduct } from '@/lib/productDetails';
import { cookingChoices, tinChoices } from '@/lib/prepChoices';
import { AddToGroup } from './FoodGroups';
import { ProductCompare } from './ProductCompare';
import { boneInFood, counterparts, dataQuality, recipeText, similarFoods, splitName } from '@/lib/foods';
import { fitsDiet } from '@/lib/goals';
import { ingredientParts, plateFor } from '@/lib/plates';
import { handOver } from '@/lib/plateDraft';
import { foodAllergens } from '@/lib/allergens';
import { soldInText } from '@/lib/soldIn';
import { useAvoid } from './Allergy';
import { deletePhoto, savePhoto } from '@/lib/photos';
import { useFoodDb, usePhotoUrl, useDay, useDayTargets } from '@/lib/hooks';
import { useStore } from '@/store/useStore';
import { boneInQuery, foodHistory, gramsFor, lastAmount, parseAmount } from '@/lib/describe';
import { poultryVariants, weighGuide } from '@/lib/variants';
import { allFoods } from '@/lib/foods';
import { standInNote } from '@/lib/recordTags';
import { standardRecipe } from '@/lib/recipe';
import { AllergyBanner } from './Allergy';
import { ironRich, isHaem } from '@/lib/iron';
import { relativeDay, todayKey } from '@/lib/dates';
import { Segmented, Sheet, StateBadge, cx, fmt } from './ui';
import { FoodVisual } from './FoodIcon';
import { haptic, tappedTwice, toast } from './fx';


interface Props {
  food: Food | null;
  date: string;
  entry?: LogEntry;
  onClose: () => void;
  onSaved?: (meal?: Meal) => void;
  onSwitchFood?: (f: Food) => void;
  /** Starting values from the photo flow: the meal photo and an AI portion estimate (a suggestion only). */
  /** From the photo flow: the meal photo and the AI's rough portion guess (never pre-filled as the weight). */
  /** grams: a suggested portion, filled in (coach, recipes); aiEstimate: a photo guess shown as a chip, never filled in. */
  preset?: { photoId?: string; aiEstimate?: number; grams?: number; meal?: Meal; plan?: boolean; /** Open with the portion editor showing. */ customise?: boolean };
}

export { parseQty } from '@/lib/units';

/** Drinks, soups and other foods people measure by volume. */
export const isLiquid = (food: { name: string; category?: string }) =>
  /beverage|drink/i.test(food.category ?? '') || /\b(milk|juice|water|soda|cola|tea|coffee|latte|drink|smoothie|shake|beer|wine|kefir|broth|soup|yogh?urt drink|zobo|kunu)\b/i.test(food.name);

const NOVA: [string, string][] = [['Unprocessed', 'Whole or barely changed, like fruit, milk, rice or plain meat.'], ['Cooking ingredient', 'Made from whole foods for cooking with, like oil, butter, sugar or salt.'], ['Processed', 'Whole food with salt, sugar or oil added, like cheese, fresh bread or tinned fish.'], ['Ultra-processed', 'Made in a factory with ingredients you wouldn’t use at home, like sweeteners, flavourings or emulsifiers.']];
/** A pack's barcode, for a packaged product only. */
const packCodeOf = (f: Food) => (f.source === 'off' ? f.id.replace(/^off:/, '').replace(/\D/g, '') : '');

export function FoodSheet({ food: opened, date, entry, onClose, onSaved, onSwitchFood, preset }: Props) {
  const full = useFullProduct(opened, !!entry), food = full && !entry ? corrected(full) : full;
  return (
    <Sheet open={!!food} onClose={onClose} title={entry ? 'Edit entry' : 'Add food'}>
      {food && <Body key={food.id + (entry?.id ?? '')} food={food} date={date} entry={entry} onClose={onClose} onSaved={onSaved} onSwitchFood={onSwitchFood} preset={preset} />}
    </Sheet>
  );
}

function Body({ food, date: startDate, entry, onClose, onSaved, onSwitchFood, preset }: Props & { food: Food }) {
  // A new entry can go on any day: past days count it, days to come plan it.
  const [date, setDate] = useState(startDate);
  const [toGrocery, grocerySheet] = useAddToGrocery();
  const [fixing, setFixing] = useState(false);
  const addEntry = useStore((s) => s.addEntry);
  const updateEntry = useStore((s) => s.updateEntry);
  const removeEntry = useStore((s) => s.removeEntry);
  const [reported, setReported] = useState(false), [reporting, setReporting] = useState(false), [left, setLeft] = useState(false);
  const [moveTo, setMoveTo] = useState('');
  const favs = useStore((s) => s.favoriteFoodIds);
  const toggleFavorite = useStore((s) => s.toggleFavorite);
  const rememberFood = useStore((s) => s.rememberFood);
  const { db } = useFoodDb();
  const day = useDay(date);
  // A day still to come: food is planned, not logged (it counts once marked eaten).
  const [plan, setPlan] = useState(!!preset?.plan || startDate > todayKey());
  const isFuture = plan || date > todayKey();

  // One amount in one unit; nutrition always uses the grams they come to.
  const myMeasures = useStore((s) => s.settings.myMeasures);
  const group = groupOf(food);
  const [history] = useState(() => foodHistory(useStore.getState().entries, food, todayKey()));
  /** What they had last time. */
  const [usual] = useState(() => (entry ? null : lastAmount(useStore.getState().entries, food)));
  const units = useMemo(() => unitOptions(food), [food, myMeasures]); // eslint-disable-line react-hooks/exhaustive-deps
  /** What the record itself is given for: kept in view, and one tap away, whatever amount is chosen. */
  const serving = useMemo(() => dbServing(food), [food]);
  const [first] = useState((): { unit: UnitChoice; amount: string } => {
    const find = (k?: string) => units.find((u) => u.key === k);
    if (entry) {
      // Opens the way it was entered; the entry's own grams always win over today's size of a bowl.
      const m = entry.measure, was = m && measureText(entry) ? { key: m.key, label: m.unit, grams: m.each, kind: 'household' as const, ...find(m.key), ...(find(m.key)?.kind !== 'weight' && { grams: m.each }) } : undefined;
      const u = was ?? units[0];
      return { unit: u, amount: was ? fmtQty(m!.qty) : inUnit(entry.grams, u) };
    }
    if (preset?.grams) {
      // "350 g" from a recipe or the Coach reads as "1 serving" when that's exactly what it is.
      const x = preset.grams, u = units.find((o) => { const q = (x / o.grams) * 2; return o.kind === 'household' && !o.part && q > 0.9 && q < 12.1 && Math.abs(q - Math.round(q)) < 0.02; }) ?? units[0];
      return { unit: u, amount: u.kind === 'household' ? fmtQty(Math.round((x / u.grams) * 2) / 2) : inUnit(x, u) };
    }
    // A guess from a photo is only offered, never filled in.
    if (preset?.aiEstimate) return { unit: units[0], amount: '' };
    // The serving in the food's own record. Anything else is the person's choice.
    return servingUnit(food, serving, units);
  });
  const [unit, setUnit] = useState(first.unit);
  const [amount, setAmount] = useState(first.amount);
  /** The portion editor is optional: closed until asked for, unless an amount is already being changed. */
  const [editing, setEditing] = useState(!!entry || !!preset?.customise || !!preset?.grams || !!preset?.aiEstimate);
  // The meal is always the person's choice (or the meal they came from); never guessed from the clock.
  const [meal, setMeal] = useState<Meal | undefined>(entry?.meal ?? preset?.meal);
  const chosenMeal = meal;
  // Time eaten: starts at the current local time for food logged today (change it freely); the meal is separate.
  const [time, setTime] = useState(() => entry ? entry.time ?? '' : date === todayKey() && !preset?.plan ? new Date().toTimeString().slice(0, 5) : '');
  const MEALS = useMealOptions(meal);
  const mealChoices = [...MEALS.filter((m) => m.value !== NO_MEAL), { value: NO_MEAL as Meal, label: 'No meal', time: undefined }];
  const [photoId, setPhotoId] = useState<string | undefined>(entry?.photoId ?? preset?.photoId);
  const [busy, setBusy] = useState(false);
  const [showSource, setShowSource] = useState(false);
  const [showMore, setShowMore] = useState(true);
  const priority = usePriorityNutrients();
  const photoUrl = usePhotoUrl(photoId);
  const camRef = useRef<HTMLInputElement>(null);
  const galRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const savedRef = useRef(false);
  const newPhotoRef = useRef<string | undefined>(undefined);

  // Discard a photo that was taken but never saved.
  useEffect(() => () => {
    if (!savedRef.current && newPhotoRef.current) void deletePhoto(newPhotoRef.current);
  }, []);

  // In edit mode, use the snapshot stored with the entry (what was logged), not today's record.
  // A recipe's ingredients changed for this time only (see RecipeInside).
  const [adjPer100, setAdjPer100] = useState<Per100 | null>(null);
  const per100 = adjPer100 ?? (entry ? entry.food.per100 : food.per100);
  // Own recipes and recipes from the library: ingredient amounts can be changed for this entry only.
  const ownRecipe = !entry && (food.source === 'custom' || food.source === 'recipe') ? (food as CustomFood).recipe : undefined;
  const qty = parseQty(amount) || 0;
  const g = entry && unit === first.unit && amount === first.amount ? entry.grams : round1(Math.max(0, qty * unit.grams));
  /** Set the amount from a weight: kept in the unit on screen when that's a weight, or shown in grams. */
  const setG = (v: number) => { const u = unit.kind === 'household' ? units[0] : unit; setUnit(u); setAmount(inUnit(v, u)); };
  const measure = unit.key === 'g' || !(qty > 0) ? undefined : { qty: Math.round(qty * 1000) / 1000, unit: unit.label, key: unit.key, each: unit.grams };
  const rememberUnit = () => { const { settings, updateSettings } = useStore.getState(); const last = settings.lastUnits ?? {}; if (last[food.id] !== unit.key) updateSettings({ lastUnits: Object.fromEntries([...Object.entries(last).filter(([k]) => k !== food.id), [food.id, unit.key] as const].slice(-400)) }); };
  const n = nutrientsFor(per100, g);
  /** Oil, sauce, sugar… had with it: each goes in the diary as its own line, and the numbers at the top include it. */
  const [extras, setExtras] = useState<Extra[]>([]);
  const withIt = extras.filter((x) => extraGrams(x) > 0);
  const plus = (k: 'kcal' | 'protein' | 'carbs' | 'fat') => (n[k] == null ? null : n[k]! + withIt.reduce((a, x) => a + ((x.food.per100[k] ?? 0) * extraGrams(x)) / 100, 0));
  const all = { kcal: plus('kcal'), protein: plus('protein') ?? 0, carbs: plus('carbs'), fat: plus('fat') };
  /** Saves the extras next to the food; gives back their ids, so Undo takes them out too. */
  const addExtras = (m: Meal, planned: boolean, on = date) => withIt.map((x) => addEntry({ date: on, meal: m, food: x.food, grams: extraGrams(x), note: `Added by you to ${splitName(food.name).title}`, ...(planned ? { planned: true } : {}), ...(time ? { time } : {}) }).id);
  const original = Math.abs(g - serving.grams) < 0.6;
  // Back at the original, the next unit picked starts from one of it (one bowl), not from the weight typed before.
  const [fresh, setFresh] = useState(0);
  const toOriginal = () => { haptic(); setFresh((x) => x + 1); const o = servingUnit(food, serving, units); setUnit(o.unit); setAmount(o.amount); };
  /** The amount they had last time, in the unit they used. */
  const lastTime = useMemo(() => { if (!usual) return null; const u = units.find((x) => x.key === useStore.getState().settings.lastUnits?.[food.id]) ?? units[0], a = u.kind === 'household' ? fmtQty(Number(inUnit(usual, u))) : inUnit(usual, u); return { u, a, text: (u.key !== 'g' && measureText({ grams: usual, measure: { qty: parseQty(a) || 0, unit: u.label, key: u.key, each: u.grams } })) || `${fmt(usual)} g` }; }, [usual, units, food.id]);
  // Share of calories from carbs, fat and protein (4 / 9 / 4 kcal per gram), like a food label pie.
  useDetails(showMore);
  const nutrientsOf = Object.fromEntries(ALL_KEYS.map((k) => [k, scale(valueOf({ id: entry?.foodId ?? food.id, per100, sourceNote: entry?.food.sourceNote ?? food.sourceNote }, k), g)]));
  const split = (() => { const c = (per100.carbs ?? 0) * 4, f = (per100.fat ?? 0) * 9, p = per100.protein * 4, t = c + f + p; return t > 0 && per100.carbs != null && per100.fat != null ? { carbs: c / t, fat: f / t, protein: p / t } : null; })();
  const nav = useNavigate();
  const { title, detail } = splitName(food.name);
  /** Every dish can be changed on the plate screen, before it's logged or after: its parts, its ingredients, or what goes with it. */
  const inside = useMemo(() => {
    if (!db || food.id === 'photo-only') return null;
    const p = plateFor(food.id), parts = p && p.parts.length > 1 ? p.parts : null;
    const list = parts ?? ingredientParts(food, 100);
    const names = (list ?? []).filter((x) => x.grams >= 2 || !!parts).slice(0, 4).map((x) => x.name.replace(/ \(.*\)$/, '').toLowerCase());
    const text = names.length ? `Add, swap or take out anything: ${names.join(', ')}${(list?.length ?? 0) > names.length ? ' and more' : ''}.` : 'Put it on a plate with other foods, each with its own amount.';
    const title = names.length ? 'Change what’s in it' : 'Had something with it?';
    if (entry?.plate) return { title: `Part of ${entry.plate.name}.`, text: 'Change the whole plate.', to: `/meal?edit=${entry.plate.id}&date=${entry.date}&meal=${entry.meal}${entry.planned ? '&plan=1' : ''}` };
    if (entry) return { title, text, to: `/meal?entry=${entry.id}&date=${entry.date}${names.length ? '&open=1' : ''}` };
    const q = `&date=${date}${meal ? `&meal=${meal}` : ''}${preset?.plan ? '&from=planner' : ''}`;
    // Foods found online or made by the person travel as they are; the app's own open by their id.
    if (!db.byId.has(food.id)) return { title, text, to: '/meal', hand: () => handOver([{ food, grams: g > 0 ? g : preset?.aiEstimate ?? 100, ai: !g && !!preset?.aiEstimate }], { photoId: preset?.photoId, name: title === 'Change what’s in it' ? splitName(food.name).title : '', date, meal, plan: preset?.plan }) + (names.length ? '&open=1' : '') };
    return { title, text, to: `/meal?dish=${encodeURIComponent(food.id)}${g > 0 ? `&g=${Math.round(g * 10) / 10}` : ''}${names.length ? '&open=1' : ''}${q}` };
  }, [db, food, entry, date, meal, g, preset]); // eslint-disable-line react-hooks/exhaustive-deps
  const alt = useMemo(() => (db ? counterparts(food, db.foods) : []), [db, food]);
  // Measured "weighed with bone" record for meat and fish, so a bone-in weight isn't counted as all meat.
  const boneIn = useMemo(() => (db ? boneInFood(food, boneInQuery(food.name)) : null), [db, food]);
  const avoid = useAvoid();
  const diet = useStore((s) => s.profile?.diet ?? 'all');
  // Planning: anything on the avoid list is excluded unless the person confirms with a second tap.
  const avoidHits = useMemo(() => foodAllergens(food, avoid), [food, avoid]);
  const [planAnyway, setPlanAnyway] = useState(false);
  // "Don't have it?" swaps from everyday foods and world dishes that fit the person's diet and avoid list.
  const cuisines = useStore((s) => s.profile?.cuisines);
  const similar = useMemo(() => {
    if (!db) return [];
    const pool = [...db.quickPicks, ...db.foods.filter((f) => f.source === 'recipe')].filter((f) => fitsDiet(f, diet) && (isNigerian(food.name) || mayOffer(f.name, cuisines, undefined, f.sourceNote)) && !foodAllergens(f, avoid).length);
    return similarFoods(food, pool);
  }, [db, food, diet, avoid, cuisines]);
  // Same dish in another version: vegan / vegetarian / other protein versions of a dish, and the original.
  const versions = useMemo(() => {
    if (!db || food.source !== 'recipe') return [];
    const base = (/version of ([^)]+)\)/.exec(food.sourceNote ?? '')?.[1] ?? food.name.split(' (')[0]).toLowerCase();
    return allFoods().filter((f) => f.id !== food.id && f.source === 'recipe' && (f.name.split(' (')[0].toLowerCase() === base || (/version of ([^)]+)\)/.exec(f.sourceNote ?? '')?.[1] ?? '').toLowerCase() === base) && !foodAllergens(f, avoid).length)
      .sort((a, b) => Number(fitsDiet(b, diet)) - Number(fitsDiet(a, diet)) || Number(/^vegan /i.test(b.name)) - Number(/^vegan /i.test(a.name)))
      .slice(0, 6);
  }, [db, food, diet, avoid]);
  const isFav = favs.includes(food.id);
  const before = day.totals.protein - (entry ? nutrientsFor(entry.food.per100, entry.grams).protein : 0);
  const after = before + n.protein;

  // Egg whites and yolks are their own records (different nutrition), so these switch food.
  const eggParts = useMemo(() => (group === 'eggs' && /^egg, whole|^whole egg/i.test(food.name) ? ([['egg white', /^Egg, white, raw, fresh$/], ['egg yolk', /^Egg, yolk, raw, fresh$/]] as const).map(([l, re]): [string, Food | undefined] => [l, allFoods().find((f) => re.test(f.name))]).filter((x): x is [string, Food] => !!x[1]) : []), [group, food.name, db]); // eslint-disable-line react-hooks/exhaustive-deps

  async function onPhoto(file?: File) {
    if (!file) return;
    setBusy(true);
    try {
      const id = await savePhoto(file);
      if (newPhotoRef.current) void deletePhoto(newPhotoRef.current);
      newPhotoRef.current = id;
      setPhotoId(id);
    } finally {
      setBusy(false);
    }
  }

  function removePhoto() {
    if (newPhotoRef.current) { void deletePhoto(newPhotoRef.current); newPhotoRef.current = undefined; }
    setPhotoId(undefined);
  }

  /** Add without counting it yet ("I'll have this later"). */
  function planForLater() {
    if (g <= 0) { inputRef.current?.focus(); return; }
    if (tappedTwice(`food:${food.id}`)) return;
    savedRef.current = true;
    const m = meal ?? NO_MEAL;
    addEntry({ date, meal: m, food: adjPer100 ? { ...food, name: `${food.name} (my amounts)`, per100: adjPer100 } : food, grams: round1(g), photoId, planned: true, measure, ...(time ? { time } : {}) });
    addExtras(m, true);
    rememberUnit();
    haptic(12);
    toast(`Planned for ${planDay(date)}. It counts once you’ve eaten it.`);
    onSaved?.(m);
    onClose();
  }

  function save() {
    if (g <= 0) { inputRef.current?.focus(); return; }
    // Meals are optional: food without one goes under "Other food" for the day.
    const meal = chosenMeal ?? NO_MEAL;
    if (!entry && isFuture && avoidHits.length && !planAnyway) { setPlanAnyway(true); haptic([10, 40, 10]); toast(`Contains ${avoidHits.join(', ').toLowerCase()} — not added to your plan. Tap again only if you’re sure.`, { ms: 5000 }); return; }
    if (!entry && isFuture) { planForLater(); return; }
    if (tappedTwice(`food:${food.id}`)) return;
    savedRef.current = true;
    const crossesGoal = day.goal > 0 && before + (entry ? nutrientsFor(entry.food.per100, entry.grams).protein : 0) < day.goal && after >= day.goal;
    if (entry) {
      // Edits can be undone too: put back exactly what was there.
      const was = { grams: entry.grams, measure: entry.measure, meal: entry.meal, photoId: entry.photoId, date: entry.date, planned: entry.planned, note: entry.note };
      toast('Changes saved', { action: { label: 'Undo', run: () => useStore.getState().updateEntry(entry.id, was) } });
    }
    if (entry) addExtras(meal, !!entry.planned && isFuture, moveTo || entry.date);
    if (entry) updateEntry(entry.id, { grams: round1(g), measure, meal, photoId, time: time || undefined, ...(entry.planned && !isFuture ? { planned: false } : {}), ...(moveTo && moveTo !== entry.date ? { date: moveTo } : {}), ...(entry.note?.startsWith('Portion estimated') && round1(g) !== entry.grams ? { note: 'Weight set by you' } : {}) });
    else {
      // Same food on the same day in the last 2 minutes: probably a double tap, so say so and offer undo.
      const dup = useStore.getState().entries.some((e) => e.date === date && e.foodId === food.id && Date.now() - e.loggedAt < 120_000);
      const added = addEntry({ date, meal, food: adjPer100 ? { ...food, name: `${food.name} (my amounts)`, per100: adjPer100 } : food, grams: round1(g), photoId, measure, ...(time ? { time } : {}) });
      const ids = [added.id, ...addExtras(meal, false)], undo = () => ids.forEach((id) => useStore.getState().removeEntry(id));
      rememberMeal(meal);
      rememberUnit();
      haptic(12);
      if (dup) toast('You logged this a moment ago too — tap Undo if it was a mistake', { action: { label: 'Undo', run: undo }, ms: 6000 });
      else if (!crossesGoal)
        toast(all.kcal != null ? `Added ${energy(all.kcal)} · ${fmt(all.protein)} g protein` : `Added ${fmt(all.protein, 1)} g protein`, { action: { label: 'Undo', run: undo } });
    }
    if (crossesGoal) {
      haptic([20, 60, 20]);
      toast(`Goal hit! ${fmt(after)} g of protein${date === todayKey() ? ' today' : ''}`, { tone: 'celebrate', ms: 4500 });
    }
    onSaved?.(meal);
    onClose();
  }

  const variants = useMemo(() => poultryVariants(food, allFoods()), [food, db]); // eslint-disable-line react-hooks/exhaustive-deps
  const weighHint = food.state === 'cooked' ? 'Weigh after cooking' : food.state === 'dry' ? 'Weigh dry, before cooking' : food.state === 'raw' ? 'Weigh raw, before cooking' : null;

  const quality = dataQuality(food);
  // Chicken cuts have their own, fuller switch. Everything else: each real record of the same food, and drained or not for tins.
  const how = useMemo(() => (db && !entry && !variants ? cookingChoices(food, db.foods) : []), [db, food, entry, variants]);
  const tins = useMemo(() => (db && !entry ? tinChoices(food, db.foods) : []), [db, food, entry]);
  const pickRow = (label: string, list: { label: string; food: Food }[], id: string) => list.length > 1 && onSwitchFood && (
    <div className="mb-3" data-testid={id}>
      <p className="mb-1.5 px-1 text-[14px] font-semibold">{label}</p>
      <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">{list.map((c) => <button key={c.label} aria-pressed={c.food.id === food.id} onClick={() => { haptic(); if (c.food.id !== food.id) onSwitchFood(c.food); }} className={cx('chip !h-10 !px-3.5', c.food.id === food.id && 'chip-on')}>{c.label}</button>)}</div>
    </div>
  );
  const prepSwitch = how.length > 1 || tins.length > 1 ? <>{pickRow('How was it cooked?', how, 'cooked-how')}{pickRow('From a tin', tins, 'tin-how')}</> : alt.length > 0 && onSwitchFood && !entry && (
    <>
          {(food.state === 'raw' || food.state === 'cooked' || food.state === 'dry') && (
            <div className="mb-3 flex items-center justify-between gap-3 px-1">
              <span className="text-[14px] font-semibold">Preparation</span>
              <Segmented<string> value={food.state} onChange={(v) => { const a = alt.find((x) => x.state === v); if (a) { haptic(); onSwitchFood(a); } }} options={[...new Set([food.state, ...alt.map((a) => a.state)])].filter((st) => st === 'raw' || st === 'cooked' || st === 'dry').map((st) => ({ value: st, label: st === 'raw' ? 'Raw' : st === 'cooked' ? 'Cooked' : 'Dry' }))} />
            </div>
          )}
    </>
  );
  return (
    <div className="space-y-4">
      {/* Food */}
      <div className="flex items-center gap-3.5">
        <FoodVisual name={food.name} category={food.category} image={food.image} barcode={packCode(food)} size={60} className="!bg-surface" />
        <div className="min-w-0 flex-1">
          <p className="text-lg font-semibold leading-tight tracking-tight">{title}</p>
          {detail && <p className="mt-0.5 line-clamp-2 text-[14px] font-medium text-silver">{detail}</p>}
        </div>
        <button
          onClick={() => { haptic(); rememberFood(food); toggleFavorite(food.id); }}
          aria-label={isFav ? 'Remove from favourites' : 'Add to favourites'}
          className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-full', isFav ? 'bg-primary text-on-primary' : 'bg-surface text-ink')}
        >
          <Heart size={18} strokeWidth={2.2} fill={isFav ? 'currentColor' : 'none'} />
        </button>
      </div>

      {/* Calories and macros for the amount chosen, right at the top so nobody has to scroll for them. */}
      <div className="rounded-2xl bg-surface px-4 py-3" style={{ boxShadow: 'var(--shadow)' }} data-testid="sheet-summary">
        <div className="flex items-baseline justify-between gap-2">
          <p className="num text-[28px] font-extrabold leading-none">{all.kcal == null ? '—' : fmt(energyNum(all.kcal))}<span className="ml-1 text-[15px] font-semibold text-silver">{energyUnit()}</span></p>
          <p className="num text-right text-[13px] font-medium text-silver">for {(measure && measureText({ grams: g, measure })) || `${fmt(g, g < 10 ? 1 : 0)} g`}{measure && !/^(ml|L|kg|mg|oz|lb)$/.test(unit.key) && ` (${fmt(g, g < 10 ? 1 : 0)} g)`}{withIt.length > 0 && ` + ${withIt.length === 1 ? `${extraAmount(withIt[0])} ${withIt[0].name.toLowerCase()}` : `${withIt.length} extras`}`}</p>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[14px]">
          {([['Protein', all.protein, 'protein'], ['Carbs', all.carbs, 'carbs'], ['Fat', all.fat, 'fat']] as const).map(([l, v, c]) => (
            <span key={l} className="flex items-center gap-1.5"><span className={cx('h-2 w-2 rounded-full', MACRO_COLOR[c])} /><b className="num whitespace-nowrap">{v == null ? '—' : fmt(v, v < 10 ? 1 : 0)} g</b><span className="text-silver">{l.toLowerCase()}</span></span>
          ))}
        </div>
      </div>

      {/* Something looks wrong with the record: said before anyone adds it, with the way to put it right. */}
      {food.checkNote && (
        <div className="rounded-2xl bg-[#B7791F]/10 px-4 py-3 text-[14px] leading-snug text-[#7a4f0f] dark:text-[#E9B44C]" data-testid="check-note">
          <p>{food.checkNote}</p>
          {food.source !== 'custom' && !entry && onSwitchFood && <button onClick={() => { haptic(); setFixing(true); }} className="mt-1 flex min-h-11 items-center font-bold underline">Type the numbers from the pack</button>}
        </div>
      )}
      <CreateFood open={fixing} barcode={food.source === 'off' || food.source === 'usda-branded' ? food.ref : undefined} onClose={() => setFixing(false)} from={food} onSaved={(f) => onSwitchFood?.(f)} />

      {/* Weight */}
      <div className="card p-5">
        {!entry && variants && onSwitchFood && (
          <div className="mb-4 space-y-2">
            {variants.skin.meatOnly && variants.skin.withSkin && (
              <div role="group" aria-label="Skin" className="grid grid-cols-2 gap-1.5 rounded-full bg-raised p-1">
                {([['Meat only', variants.skin.meatOnly, false], ['Meat and skin', variants.skin.withSkin, true]] as const).map(([l, f, sk]) => (
                  <button key={l} aria-pressed={variants.current.skin === sk} onClick={() => { haptic(); if (f.id !== food.id) onSwitchFood(f); }} className={cx('h-10 rounded-full text-[14px] font-semibold', variants.current.skin === sk ? 'bg-surface text-ink shadow' : 'text-silver')}>{l}</button>
                ))}
              </div>
            )}
            {variants.methods.length > 1 && (
              <div role="group" aria-label="Raw or cooked" className="flex gap-1.5 overflow-x-auto no-scrollbar">
                {variants.methods.map(({ method, food: f }) => (
                  <button key={method} aria-pressed={variants.current.method === method} onClick={() => { haptic(); if (f.id !== food.id) onSwitchFood(f); }} className={cx('chip !h-9 shrink-0', variants.current.method === method && 'chip-on')}>{method === 'raw' ? 'Raw (weighed before cooking)' : method.charAt(0).toUpperCase() + method.slice(1)}</button>
                ))}
              </div>
            )}
          </div>
        )}
        {!entry && onSwitchFood && boneIn && (
          <button onClick={() => { haptic(); onSwitchFood(boneIn); }} className="mx-auto -mt-1 mb-3 block text-center text-[13px] font-semibold text-accent">Weighed it with the bones? Use the bone-in values</button>
        )}
        {prepSwitch}
        {!editing ? (
          <div className="flex items-center gap-3" data-testid="portion-closed">
            <p className="min-w-0 flex-1"><span className="num block text-[17px] font-bold">{serving.text}</span><span className="block text-[13px] text-silver">{original ? 'Original serving' : 'Your portion is different'}</span></p>
            <button type="button" onClick={() => { haptic(); setEditing(true); }} className="chip !h-11 shrink-0" data-testid="customise-portion">Customise portion</button>
          </div>
        ) : <>
        <AmountUnit key={fresh} food={food} units={units} unit={unit} amount={amount} inputRef={inputRef} onChange={(a, u) => { setAmount(a); setUnit(u); }} extra={!entry && <>
          {variants?.parts.filter((x) => x.part !== variants.current.part && !units.some((u) => u.label.includes(x.part))).map((x) => <button key={x.part} onClick={() => { haptic(); onSwitchFood?.(x.food); }} className="chip shrink-0" title={`Switch to ${x.part}: its own nutrition`}>{x.part === 'leg' ? 'whole leg' : x.part}</button>)}
          {eggParts.map(([l, f]) => <button key={l} onClick={() => { haptic(); onSwitchFood?.(f); }} className="chip shrink-0" title={`Switch to ${l}: its own nutrition`}>{l}</button>)}
        </>} />
        {!entry && unit.kind === 'weight' && food.source !== 'recipe' && <p className="mt-2 text-center text-[13px] text-silver">{[!prepSwitch && weighHint && `${weighHint}.`, weighGuide(food.name)].filter(Boolean).join(' ')}</p>}
        <div className="mt-3 flex min-h-11 items-center justify-between gap-3 border-t border-line pt-2 text-[13px] text-silver" data-testid="original-serving">
          <span className="num">Original serving: {serving.text} · {per100.kcal == null ? '—' : fmt(energyNum((per100.kcal * serving.grams) / 100))} {energyUnit()}</span>
          {!original && <button type="button" onClick={toOriginal} className="min-h-11 shrink-0 font-semibold text-accent" data-testid="use-original">Use this</button>}
        </div>
        </>}
        {/* Shortcuts that work whichever unit you picked. */}
        <div className="-mx-5 mt-4 flex justify-center gap-2 overflow-x-auto px-5 no-scrollbar empty:hidden">
          {!!preset?.aiEstimate && !entry && (
            <button onClick={() => { haptic(); setUnit(units[0]); setAmount(inUnit(preset.aiEstimate!, units[0])); }} className="chip shrink-0 border border-dashed border-accent !bg-accent/10 !text-accent" title="A rough guess from your photo — weigh for accuracy">
              AI estimate ~{preset.aiEstimate}g
            </button>
          )}
          {editing && <SayAmount food={food} onGrams={setG} />}
          {lastTime && Math.abs(g - usual!) > 1 && (
            <button onClick={() => { haptic(); setUnit(lastTime.u); setAmount(lastTime.a); setEditing(true); }} className="chip shrink-0" title="The amount you logged last time" data-testid="last-time">Last time {lastTime.text}</button>
          )}
        </div>
      </div>

      <AllergyBanner food={food} product={!entry && (food.source === 'off' || food.source === 'usda-branded')} className="mb-3" />
      <IronNote food={food} />
      {/* Photo */}
      {photoUrl && (
        <div className="relative overflow-hidden rounded-3xl">
          <img src={photoUrl} alt="Food" className="h-44 w-full object-cover" />
          <button onClick={removePhoto} className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-black/60 text-white backdrop-blur" aria-label="Remove photo">
            <Trash2 size={16} />
          </button>
        </div>
      )}
      {!entry && <DiaryOrPlan plan={isFuture} date={date} onChange={(p, d) => { setPlan(p); setDate(d); if (p) setTime(''); }} />}
      <div className="card divide-y divide-line overflow-hidden" data-testid="meal-picker">
        <MealPicker className="" value={meal} onChange={(m, t) => { setMeal(m); if (t) setTime(t); else if (!time) setTime(mealTime(m) ?? ''); }} options={mealChoices} />
      <label className="flex items-center justify-between gap-3 min-h-[52px] px-4 text-[15px]" data-testid="time-row">
        <span className="font-semibold">Time</span>
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="bg-transparent text-right font-semibold outline-none" aria-label="Time eaten" />
      </label>
      {entry && (
        <label className="flex items-center justify-between gap-3 min-h-[52px] px-4 text-[15px]">
          <span className="font-semibold">Day</span>
          <input type="date" max={todayKey()} value={moveTo || entry.date} onChange={(e) => setMoveTo(e.target.value)} className="bg-transparent text-right font-semibold outline-none" aria-label="Day this food was eaten" />
        </label>
      )}
      </div>
      <AddExtras value={extras} onChange={setExtras} foods={[food]} />
      {inside && (
        <Link to={inside.to} onClick={(e) => { if (withIt.length && !entry) { e.preventDefault(); nav(handOver([{ food, grams: g > 0 ? g : 100 }, ...withIt.map((x) => ({ food: x.food, grams: extraGrams(x) }))], { photoId: preset?.photoId, name: title, date, meal, plan: preset?.plan }) + '&open=1'); } else if (inside.hand) { e.preventDefault(); nav(inside.hand()); } onClose(); }} className="flex min-h-12 items-center gap-3 rounded-2xl bg-accent/10 px-4 py-3 text-[14px]" data-testid="open-as-plate">
          <Layers size={18} className="shrink-0 text-accent" /><span className="min-w-0 flex-1"><b>{inside.title}</b> {inside.text}</span>
        </Link>
      )}
      {grocerySheet}
      {ownRecipe && <RecipeInside recipe={ownRecipe} grams={g} onAdjust={(p, ng) => { setAdjPer100(p); if (p) setG(ng); }} />}
      <Fold title="Nutrition" id="nutrition" start note={day.goal && g > 0 ? `${fmt(Math.min(999, (after / day.goal) * 100))}% of today’s protein` : undefined}>
        <div className="mt-1.5 grid grid-cols-4 gap-2 text-center">
          {([['Protein', n.protein, 'protein'], ['Carbs', n.carbs, 'carbs'], ['Fat', n.fat, 'fat'], ['Fibre', n.fiber, 'fiber']] as const).map(([l, v, c]) => (
            <div key={l} className="rounded-2xl bg-raised px-1 py-2">
              <span className={cx('mx-auto mb-1 block h-1.5 w-5 rounded-full', MACRO_COLOR[c])} />
              {c !== 'fiber' && split && <p className="num text-[13px] font-semibold text-silver" title="Share of this food’s calories">{Math.round(split[c] * 100)}% of energy</p>}
              <p className="num text-[15px] font-bold">{v == null ? '—' : fmt(v, v < 10 ? 1 : 0)}<span className="text-[13px] text-silver">g</span></p>
              <p className="text-[13px] text-silver">{l}</p>
            </div>
          ))}
        </div>
        {split && <p className="mt-2 text-center text-[13px] text-dim">“% of energy” is how much of this food’s calories come from each — not your daily goal.</p>}
        <DayWithThis add={n} date={date} entry={entry} />
        {!showMore && <PriorityGlance priority={priority} values={nutrientsOf} />}
        <button onClick={() => setShowMore((s) => !s)} className="mt-3 flex w-full items-center justify-center gap-1 text-xs font-semibold text-accent">
          {showMore ? 'Hide' : 'Show'} vitamins, minerals & sugar <ChevronDown size={14} className={cx('transition', showMore && 'rotate-180')} />
        </button>
        {food.source === 'custom' && !entry && <LibraryActions food={food} onEdit={() => setFixing(true)} onClose={onClose} />}
        {food.source !== 'custom' && !entry && (
          <button onClick={() => setFixing(true)} className="mt-1 flex w-full items-center justify-center gap-1 text-xs font-semibold text-silver">{doubtful(food) ? 'These calories don’t fit the protein, carbs and fat. Check your pack.' : 'Numbers don’t match your pack?'} <span className="text-accent underline">Fix them</span></button>
        )}
        <KnownBar food={{ ...food, per100 }} />
        {showMore && (
          <div className="mt-1 animate-fade">
            <GroupedNutrientList compact priority={priority} values={nutrientsOf} />
            <div className="mt-2"><RefNote /></div>
          </div>
        )}
        {!/^(custom|once)/.test(food.id) && (reported
          ? <p className="py-2 text-center text-[14px] font-semibold text-accent">Thank you. We’ll check this food.</p>
          : <button onClick={() => { haptic(); setReporting(true); }} className="flex min-h-11 w-full items-center justify-center text-[14px] font-semibold text-silver" data-testid="report-open">Something wrong with this food?&nbsp;<span className="text-accent underline">Report it</span></button>)}
        <ReportFood food={food} open={reporting} onClose={() => setReporting(false)} onSent={() => setReported(true)} />
        <button onClick={() => setShowSource((s) => !s)} className="flex w-full items-center justify-center gap-1 py-1 text-xs font-semibold text-silver">
          Values per 100 g
          <ChevronDown size={14} className={cx('transition', showSource && 'rotate-180')} />
        </button>
        {showSource && (
          <div className="card mt-2 animate-fade p-4 text-sm">
            <dl className="num grid grid-cols-2 gap-y-1.5 font-medium">
              <dt className="text-silver">Protein</dt><dd className="text-right font-semibold">{fmt(per100.protein, 2)} g</dd>
              <dt className="text-silver">Energy</dt><dd className="text-right font-semibold">{energy(per100.kcal)}</dd>
              <dt className="text-silver">Carbohydrate</dt><dd className="text-right font-semibold">{fmt(per100.carbs, 2)} g</dd>
              <dt className="text-silver">Fat</dt><dd className="text-right font-semibold">{fmt(per100.fat, 2)} g</dd>
              <dt className="text-silver">Fibre</dt><dd className="text-right font-semibold">{fmt(per100.fiber, 2)} g</dd>
            </dl>
            {((food.source === 'recipe' && recipeText(food.sourceNote)) || (food.source === 'custom' && food.sourceNote) || entry) && (
              <p className="mt-3 text-xs leading-relaxed text-silver">{[food.source === 'recipe' ? recipeText(food.sourceNote) : food.source === 'custom' ? food.sourceNote : '', entry && 'Values as logged'].filter(Boolean).join(' · ')}</p>
            )}
            {!!food.soldIn?.length && <p className="mt-3 text-xs text-silver" data-testid="sold-in">Sold in {soldInText(food.soldIn, useStore.getState().profile?.country)}. The same name can have another recipe elsewhere.</p>}
            {food.asOf && !entry && <p className="mt-3 text-xs text-silver" data-testid="as-of">From the pack’s record as of {new Date(`${food.asOf}T12:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}. Makers change recipes, so your pack comes first.</p>}

            {food.source === 'off' && (
              <Link to="/snap?mode=label" onClick={onClose} className="mt-2 block text-xs font-semibold text-accent">Numbers don’t match your pack? Scan its nutrition label to save the right ones</Link>
            )}
          </div>
        )}
      </Fold>
      {food.label?.nova && (
        <details className="rounded-2xl bg-raised px-4 py-3 text-[14px]" data-testid="processing">
          <summary className="flex cursor-pointer items-center justify-between gap-3"><span className="font-bold">Processing</span><span className="flex items-center gap-2 font-semibold">{NOVA[food.label.nova - 1][0]}<span className="flex gap-0.5" aria-hidden="true">{[1, 2, 3, 4].map((n) => <i key={n} className={cx('h-2 w-3.5 rounded-full', n <= food.label!.nova! ? 'bg-accent' : 'bg-line')} />)}</span></span></summary>
          <p className="mt-1.5 leading-relaxed text-silver">{NOVA[food.label.nova - 1][1]} This is the NOVA scale, worked out from the ingredient list. It says how a food is made, not how good it is for you.</p>
        </details>
      )}
      {packCodeOf(food) && ['kcal', 'carbs', 'fat', 'fiber'].some((k) => food.per100[k as 'kcal'] == null) && (
        <Link to={`/snap?mode=label&barcode=${packCodeOf(food)}`} onClick={onClose} className="flex min-h-12 items-center justify-between gap-3 rounded-2xl bg-accent/10 px-4 py-3 text-[14px] font-semibold text-accent" data-testid="fill-label">Some figures are missing. Got the pack? Photograph its label<ScanText size={18} className="shrink-0" /></Link>
      )}
      {food.label?.ingredients && (
        <details className="rounded-2xl bg-raised px-4 py-3 text-[14px]" data-testid="ingredients"><summary className="cursor-pointer font-bold">Ingredients</summary><p className="mt-1.5 leading-relaxed text-silver">{food.label.ingredients}</p></details>
      )}

      <Fold title="More options" id="more">
        <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => camRef.current?.click()} disabled={busy} className="chip h-12 justify-center !bg-surface !text-ink"><Camera size={18} /> Camera</button>
          <button onClick={() => galRef.current?.click()} disabled={busy} className="chip h-12 justify-center !bg-surface !text-ink"><ImagePlus size={18} /> Gallery</button>
        </div>
      <AddToGroup food={food} />
      {entry && !entry.planned && food.state !== 'raw' && <>
        <button onClick={() => { haptic(); setLeft(true); }} className="flex min-h-11 items-center gap-1.5 self-start text-[14px] font-semibold text-accent" data-testid="keep-leftovers"><Package size={16} /> Keep what’s left for later</button>
        <SaveLeftover open={left} onClose={() => setLeft(false)} food={snapshot({ ...food, ...entry.food, id: entry.foodId })} grams={g || entry.grams} />
      </>}
      {!entry && (
        <button onClick={() => { haptic(); toGrocery([makeItem(splitName(food.name).title, g > 0 ? g : 100, 'g', { manual: true, via: 'db' })], splitName(food.name).title); }} className="flex items-center gap-1.5 self-start text-[14px] font-semibold text-accent" data-testid="food-to-grocery"><ShoppingBasket size={15} /> Add to grocery list</button>
      )}
        {/* Already have this food and want to add something to it (oats + banana + honey). */}
        {!entry && (
          <Link to={food.source === 'recipe' && standardRecipe(food.sourceNote) ? `/recipe?from=${encodeURIComponent(food.id)}` : `/recipe?with=${encodeURIComponent(food.id)}&g=${Math.round(g) || 100}${unit.kind === 'household' && amount ? `&u=${encodeURIComponent(unit.key)}&n=${encodeURIComponent(amount)}` : ''}`} onClick={onClose} className="mx-auto mt-4 flex w-fit items-center gap-1.5 rounded-full bg-raised px-4 py-2 text-[14px] font-semibold">
            <Plus size={16} strokeWidth={2.6} /> Add something to it
          </Link>
        )}
        {history.last && (
          <p className="mt-3 text-center text-[13px] text-silver" data-testid="food-history">
            {history.times > 0 ? `You’ve had this ${history.times === 1 ? 'once' : `${history.times} times`} in the last 30 days · ` : ''}last on {relativeDay(history.last)}
          </p>
        )}
      {!entry && onSwitchFood && (food.source === 'off' || food.source === 'usda-branded') && <ProductCompare food={food} onPick={onSwitchFood} />}
      {(food.source === 'off' || food.source === 'usda-branded' || food.label) && <VeganCheck food={food} onSwitchFood={entry ? undefined : onSwitchFood} />}

      {versions.length > 0 && onSwitchFood && !entry && (
        <div data-testid="dish-versions">
          <p className="mb-2 px-1 text-[14px] font-medium text-silver">Other versions of this dish (per 100 g):</p>
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 no-scrollbar">
            {versions.map((a) => {
              const dp = a.per100.protein - food.per100.protein, dk = (a.per100.kcal ?? 0) - (food.per100.kcal ?? 0);
              return (
                <button key={a.id} onClick={() => { haptic(); onSwitchFood(a); }} className="chip shrink-0 !bg-surface !text-ink" style={{ boxShadow: 'var(--shadow)' }}>
                  <span className="max-w-[12rem] truncate">{splitName(a.name).title}</span>
                  <span className="num text-[13px] text-silver">{dp >= 0 ? '+' : ''}{fmt(dp, 1)}g protein · {dk >= 0 ? '+' : ''}{energy(dk)}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {similar.length > 0 && onSwitchFood && !entry && (
        <div>
          <p className="mb-2 px-1 text-[14px] font-medium text-silver">Other high-protein options (nutrition differs — check each):</p>
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 no-scrollbar">
            {similar.map((a) => (
              <button key={a.id} onClick={() => { haptic(); onSwitchFood(a); }} className="chip shrink-0 !bg-surface !text-ink" style={{ boxShadow: 'var(--shadow)' }}>
                <span className="max-w-[12rem] truncate">{splitName(a.name).title}</span>
                <span className="num text-[13px] text-silver">{fmt(a.per100.protein, 0)}g protein · {a.per100.kcal != null ? `${energy(a.per100.kcal)}` : `– ${energyUnit()}`} /100 g</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Switch raw/cooked */}
      {alt.length > 0 && onSwitchFood && !entry && (
        <div>
          <p className="mb-2 flex items-center gap-1.5 px-1 text-[14px] font-medium text-silver">
            <ArrowLeftRight size={14} /> Weighed it {food.state === 'cooked' ? 'before cooking' : 'after cooking'}? Pick the matching record:
          </p>
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 no-scrollbar">
            {alt.slice(0, 4).map((a) => (
              <button key={a.id} onClick={() => { haptic(); onSwitchFood(a); }} className="chip shrink-0 !bg-surface !text-ink" style={{ boxShadow: 'var(--shadow)' }}>
                <StateBadge state={a.state} />
                <span className="max-w-[12rem] truncate">{prettyDiff(food.name, a.name)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* World dishes are worked out from one standard recipe: say so, and let people use their own. */}
      {food.source === 'recipe' && standardRecipe(food.sourceNote) && (
        <div className="rounded-2xl bg-raised px-4 py-3 text-[14px] leading-relaxed">
          <p><b>Estimate from a standard recipe.</b> <span className="text-silver">Home cooking varies, especially oil and meat. If yours is different, make it your way and log your own version.{standInNote(food.sourceNote) && ` ${standInNote(food.sourceNote)}`}</span></p>
          <Link to={`/recipe?from=${encodeURIComponent(food.id)}`} onClick={onClose} className="mt-1 inline-block font-semibold text-accent">Make it your way →</Link>
        </div>
      )}

        </div>
      </Fold>
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
      <input ref={galRef} type="file" accept="image/*" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />

      {quality.level !== 'measured' && <p className="text-center text-[13px] text-silver" data-testid="estimate-note">{quality.text}</p>}
        {food.gone && <p className="mb-2 rounded-xl bg-raised px-3 py-2 text-[13px] leading-snug" data-testid="no-longer-sold">This product is marked as no longer sold. You can still log it.</p>}
        {food.source === 'off' && labelAge(food.sourceNote) && (
          <p className="mb-2 rounded-xl bg-[#B7791F]/10 px-3 py-2 text-xs leading-snug text-[#8a5a12] dark:text-[#E9B44C]">This product’s label data was last updated {labelAge(food.sourceNote)}. Recipes and packs change, so check the numbers against your pack.</p>
        )}
      <div className="sticky z-10 -mx-5 flex gap-2 bg-bg/95 px-5 pb-[max(env(safe-area-inset-bottom),1.25rem)] pt-3 backdrop-blur" style={{ bottom: 'calc(-1 * max(env(safe-area-inset-bottom), 1.25rem))', marginBottom: 'calc(-1 * max(env(safe-area-inset-bottom), 1.25rem))' }} data-testid="sheet-bar">
        {entry && (
          <button
            onClick={() => {
              const gone = entry;
              removeEntry(entry.id, { keepPhoto: true });
              toast(`Deleted ${splitName(entry.food.name).title.toLowerCase()}`, { action: { label: 'Undo', run: () => useStore.getState().restoreEntry(gone) }, ms: 6000 });
              // The photo is only removed once undo is no longer possible and nothing else uses it.
              if (gone.photoId) setTimeout(() => { if (!useStore.getState().entries.some((x) => x.photoId === gone.photoId)) void deletePhoto(gone.photoId!); }, 8000);
              onClose();
            }}
            className="btn-ghost !px-5 text-danger"
            aria-label="Delete entry"
          >
            <Trash2 size={20} />
          </button>
        )}
        {entry && (
          <button
            onClick={() => { if (tappedTwice(`again:${entry.id}`)) return; haptic(); addEntry({ date: todayKey(), meal: entry.meal, food, grams: round1(g > 0 ? g : entry.grams), measure }); toast(`Logged again to ${MEALS.find((m) => m.value === entry.meal)?.label ?? 'the same meal'} today`); onClose(); }}
            className="btn-ghost !px-4 text-sm"
          >
            <Copy size={18} /> Log again
          </button>
        )}
        <button onClick={save} disabled={g <= 0 || busy} className={cx('btn-primary flex-1', planAnyway && '!bg-danger !text-white')} data-testid="sheet-save">
          {planAnyway && !entry && isFuture ? `Plan anyway · contains ${avoidHits[0].toLowerCase()}` : entry ? (entry.planned ? (isFuture ? 'Save plan' : 'Mark as eaten') : 'Save changes') : isFuture ? (g > 0 ? `Add to Meal Plan · ${planDay(date)}` : 'Enter the amount first') : g > 0 ? !meal || meal === NO_MEAL ? 'Add to Diary' : `Add to Diary · ${MEALS.find((m) => m.value === meal)?.label ?? 'meal'}` : 'Enter the weight first'}
        </button>
      </div>
    </div>
  );
}

/** A closed section: one line until it's wanted. */
function Fold({ title, note, id, start = false, children }: { title: string; note?: string; id: string; start?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(start);
  return (
    <section className="card overflow-hidden" data-testid={`fold-${id}`}>
      <button onClick={() => { haptic(); setOpen((o) => !o); }} aria-expanded={open} className="flex min-h-[52px] w-full items-center gap-2 px-4 text-left text-[15px]">
        <span className="font-semibold">{title}</span>
        {note && <span className="num ml-auto truncate text-[14px] text-silver">{note}</span>}
        <ChevronDown size={17} className={cx('shrink-0 text-dim transition', !note && 'ml-auto', open && 'rotate-180')} />
      </button>
      {open && <div className="animate-fade px-4 pb-4">{children}</div>}
    </section>
  );
}

/** The parts of `other`'s description that differ from `base` (e.g. "cooked, braised"). */
function diffLabel(base: string, other: string): string {
  const have = new Set(base.split(', '));
  const diff = other.split(', ').filter((p) => !have.has(p));
  return diff.join(', ') || other;
}

/** Short label for what differs besides the raw/cooked badge, e.g. "Fresh", "Roasted", or "Plain". */
function prettyDiff(base: string, other: string): string {
  const parts = diffLabel(base, other).split(/,\s*/).filter((p) => !/^(raw|cooked|uncooked|dry)$/i.test(p.trim()));
  let label = parts.join(', ').trim() || 'Plain';
  if (label.length > 28) label = label.slice(0, 28).replace(/[ ,]+\S*$/, '') + '…';
  return label.charAt(0).toUpperCase() + label.slice(1);
}

type Rec = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void };
const SpeechRec = typeof window !== 'undefined' ? ((window as unknown as Record<string, unknown>).SpeechRecognition ?? (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as (new () => Rec) | undefined : undefined;

/** Say the amount ("150 grams", "two pieces", "a cup"); only uses this food's own serving sizes. */
function SayAmount({ food, onGrams }: { food: Food; onGrams: (g: number, how: string) => void }) {
  const [on, setOn] = useState(false);
  const recRef = useRef<Rec | null>(null);
  useEffect(() => () => recRef.current?.stop(), []);
  if (!SpeechRec) return null;
  function start() {
    if (on) { recRef.current?.stop(); return; }
    const r = new SpeechRec!();
    r.lang = navigator.language || 'en-GB'; r.interimResults = false; r.continuous = false;
    let said = '';
    r.onresult = (e) => { said = Array.from(e.results).map((x) => x[0].transcript).join(' '); };
    r.onend = () => {
      setOn(false); recRef.current = null;
      if (!said) return;
      const a = parseAmount(said);
      const g = a.qty != null ? gramsFor(food, a.qty, a.unit, a.size) : null;
      if (g) { onGrams(g.grams, g.how); haptic(); toast(`Set to ${g.how} = ${fmt(g.grams)} g`); }
      else toast(`Heard “${said}” — say grams, or a serving this food has (e.g. ${food.portions[0]?.label ?? '150 grams'})`);
    };
    r.onerror = () => setOn(false);
    recRef.current = r; setOn(true); haptic();
    try { r.start(); } catch { setOn(false); }
  }
  return (
    <button type="button" onClick={start} className={cx('chip shrink-0', on && 'chip-on')} aria-label="Say the amount"><Mic size={15} /> {on ? 'Listening…' : 'Say it'}</button>
  );
}

/** Today's totals with this food added: eaten so far + this, against each daily target. */
function DayWithThis({ add, date, entry }: { add: { kcal: number | null; protein: number; carbs: number | null; fat: number | null }; date: string; entry?: LogEntry }) {
  const day = useDay(date);
  const t = useDayTargets(date, day.goal);
  if (!t) return null;
  const minus = entry ? nutrientsFor(entry.food.per100, entry.grams) : null;
  const rows: [string, number, number | undefined, string][] = [
    ['Calories', energyNum(day.totals.kcal - (minus?.kcal ?? 0) + (add.kcal ?? 0)), t.kcal == null ? t.kcal : energyNum(t.kcal), energyUnit()],
    ['Protein', day.totals.protein - (minus?.protein ?? 0) + add.protein, t.protein, 'g'],
    ['Carbs', day.totals.carbs - (minus?.carbs ?? 0) + (add.carbs ?? 0), t.carbs, 'g'],
    ['Fat', day.totals.fat - (minus?.fat ?? 0) + (add.fat ?? 0), t.fat, 'g'],
  ];
  return (
    <div className="mt-4 rounded-2xl bg-raised px-4 py-3">
      <p className="mb-2 text-[13px] font-semibold text-silver">{date === todayKey() ? 'Today' : 'This day'} with this food · eaten / daily target</p>
      <div className="space-y-1.5">
        {rows.filter(([, , target]) => target).map(([l, v, target, u]) => {
          const pct = Math.min(1, v / target!); const left = target! - v;
          return (
            <div key={l} className="grid grid-cols-[4.2rem_1fr_auto] items-center gap-2 text-[13px]">
              <span className="font-semibold">{l}</span>
              <span className="h-1.5 overflow-hidden rounded-full bg-line"><span className={cx('block h-full rounded-full', left < 0 ? 'bg-warn' : 'bg-accent')} style={{ width: `${pct * 100}%` }} /></span>
              <span className="num text-silver">{fmt(v)} / {fmt(target!)} {u} · {left >= 0 ? `${fmt(left)} left` : `${fmt(-left)} over`}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** "in March 2021 (over 3 years ago)" when an Open Food Facts label record is old, else null. */
function labelAge(note?: string): string | null {
  const m = /label data (\d{4})-(\d{2})/.exec(note ?? '');
  if (!m) return null;
  const at = new Date(Number(m[1]), Number(m[2]) - 1, 1);
  const years = (Date.now() - at.getTime()) / (365.25 * 864e5);
  if (years < 3) return null;
  return `in ${at.toLocaleDateString([], { month: 'long', year: 'numeric' })} (over ${Math.floor(years)} years ago)`;
}

/** Your own food or recipe: edit, duplicate or delete it (logging and planning are the sheet itself). */
function LibraryActions({ food, onEdit, onClose }: { food: Food; onEdit: () => void; onClose: () => void }) {
  const own = useStore((s) => s.customFoods.find((c) => c.id === food.id));
  const upsert = useStore((s) => s.upsertCustomFood);
  const archive = useStore((s) => s.archiveCustomFood);
  if (!own) return null;
  const isRecipe = !!own.recipe;
  const duplicate = () => {
    const { id: _id, createdAt: _c, updatedAt: _u, source: _s, changes: _ch, ...rest } = own;
    upsert({ ...rest, name: `${own.name} (copy)` });
    toast(`Copied to ${isRecipe ? 'My recipes' : 'My foods'}`);
  };
  return (
    <div className="mt-2 rounded-2xl bg-raised p-2" data-testid="library-actions">
      <p className="px-2 pb-1 text-[13px] font-semibold text-silver">{isRecipe ? 'In My recipes' : 'In My foods'}</p>
      <div className="flex flex-wrap gap-1.5">
        {isRecipe ? <Link to={`/recipe?id=${encodeURIComponent(own.id)}`} onClick={onClose} className="chip !h-8 !px-3 text-[13px]">Edit recipe</Link>
          : <button onClick={onEdit} className="chip !h-8 !px-3 text-[13px]">Edit</button>}
        <button onClick={duplicate} className="chip !h-8 !px-3 text-[13px]"><Copy size={13} /> Duplicate</button>
        <button onClick={() => { archive(own.id, true); toast(`${own.name} deleted. Days you logged it keep their numbers.`, { action: { label: 'Undo', run: () => archive(own.id, false) } }); onClose(); }} className="chip !h-8 !px-3 text-[13px] !text-warn"><Trash2 size={13} /> Delete</button>
      </div>
    </div>
  );
}


/** With iron support on: say plainly how much iron this food has (or that it's unknown), plus the vitamin C tip for plant iron. */
function IronNote({ food }: { food: Food }) {
  const on = useStore((s) => !!s.settings.goals?.iron?.on && !s.settings.goals.iron.paused);
  if (!on) return null;
  const v = food.per100.iron;
  return (
    <p className="mb-3 rounded-2xl bg-raised px-4 py-2.5 text-[13px] text-silver" data-testid="iron-note">
      <span className="font-semibold text-ink">Iron: </span>
      {v == null ? 'not listed for this food.' : `${Math.round(v * 10) / 10} mg per 100 g${ironRich(food) ? ' — a good source.' : '.'}`}
      {v != null && ironRich(food) && !isHaem(food) ? ' Add vitamin C (citrus, peppers, tomatoes) to the same meal to absorb more.' : ''}
    </p>
  );
}
