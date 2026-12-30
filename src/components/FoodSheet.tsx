import { isNigerian, mayOffer } from '@/lib/tastes';
import { makeItem } from '@/lib/grocery';
import { doubtful } from '@/lib/foodCheck';
import { useAddToGrocery } from './grocery/AddToGrocery';
import { densityOf, measuresFor, groupOf, unitName, GROUP_NAMES, WEIGHT_BY_GROUP, parseQty, fmtQty } from '@/lib/units';
import { VeganCheck } from './VeganCheck';
import { CreateFood } from './CreateFood';
import { NO_MEAL, mealTime, useMealOptions } from '@/lib/meals';
import { MealPicker } from './MealPicker';
import { rememberMeal } from '@/lib/meals';
import { aiHeaders } from '@/lib/premium';
import { Link, useNavigate } from 'react-router-dom';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, ChevronDown, Heart, ImagePlus, Minus, Plus, Trash2, Copy, ArrowLeftRight, Scale, Mic, ShoppingBasket, Layers } from 'lucide-react';
import type { CustomFood, Food, LogEntry, Meal, Per100 } from '@/lib/types';
import { RecipeInside } from './RecipeInside';
import { alcoholPer100, nutrientsFor, round1, scale } from '@/lib/nutrition';
import { EXTRA_KEYS } from '@/lib/nutrients';
import { GroupedNutrientList, MACRO_COLOR, PriorityGlance, usePriorityNutrients } from './Nutrients';
import { useFullProduct } from '@/lib/productDetails';
import { boneInFood, counterparts, dataQuality, recipeText, similarFoods, splitName } from '@/lib/foods';
import { fitsDiet } from '@/lib/goals';
import { ingredientParts, plateFor } from '@/lib/plates';
import { handOver } from '@/lib/plateDraft';
import { foodAllergens } from '@/lib/allergens';
import { useAvoid } from './Allergy';
import { deletePhoto, savePhoto } from '@/lib/photos';
import { useFoodDb, usePhotoUrl, useDay } from '@/lib/hooks';
import { dailyTargets } from '@/lib/energy';
import { useStore } from '@/store/useStore';
import { boneInQuery, foodHistory, gramsFor, lastAmount, parseAmount } from '@/lib/describe';
import { poultryVariants, weighGuide } from '@/lib/variants';
import { allFoods } from '@/lib/foods';
import { standardRecipe } from '@/lib/recipe';
import { AllergyBanner } from './Allergy';
import { ironRich, isHaem } from '@/lib/iron';
import { fromKey, relativeDay, todayKey } from '@/lib/dates';
import { Ring, Segmented, Sheet, StateBadge, cx, fmt } from './ui';
import { FoodVisual } from './FoodIcon';
import { CountUp, haptic, tappedTwice, toast } from './fx';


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
  preset?: { photoId?: string; aiEstimate?: number; grams?: number; meal?: Meal; plan?: boolean };
}

type Unit = 'g' | 'kg' | 'ml' | 'L' | 'oz' | 'lb';
const UNIT_G: Record<Unit, number> = { g: 1, kg: 1000, ml: 1, L: 1000, oz: 28.3495, lb: 453.592 };
const UNIT_NAME: Record<Unit, string> = { g: 'grams', kg: 'kilograms', ml: 'millilitres', L: 'litres', oz: 'ounces', lb: 'pounds' };
const UNIT_DP: Record<Unit, number> = { g: 1, kg: 1000, ml: 1, L: 1000, oz: 10, lb: 100 };
export { parseQty } from '@/lib/units';

const SIZE_WORDS = /\b(extra large|extra small|small|medium|large|jumbo|regular|any size|thin|thick|very thin|mini|miniature|baby)\b/gi;
/** "1 medium breast" → "breast"; "small or thin/very thin slice" → "slice". */
const unitKey = (label: string, noun = 'piece') => {
  const k = unitName(label).replace(/\btablespoons?\b/gi, 'tbsp').replace(/\bteaspoons?\b/gi, 'tsp').replace(/^[\d.\/½¼¾]+\s*/, '').replace(SIZE_WORDS, '').replace(/\b(or|and)\b|\//gi, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  return !k ? noun : /^(fl )?oz|^g$|^ml$/.test(k) ? unitName(label).toLowerCase() : k;
};
/** The size part of a label, for the size buttons ("medium", "4 oz", "1 cup chopped"). */
const sizeName = (label: string) => { const m = unitName(label).match(SIZE_WORDS); return m ? m.join(' ') : unitName(label); };

/** Grams in one of a unit. Volume uses the food's own density (oil is lighter than water, syrup heavier). */
let DENSITY_NOW = 1;
const gPer = (u: Unit) => (u === 'ml' || u === 'L' ? UNIT_G[u] * DENSITY_NOW : UNIT_G[u]);
const toUnit = (grams: number, u: Unit) => String(Math.round((grams / gPer(u)) * UNIT_DP[u]) / UNIT_DP[u]);
/** Drinks, soups and other foods people measure by volume. */
export const isLiquid = (food: { name: string; category?: string }) =>
  /beverage|drink/i.test(food.category ?? '') || /\b(milk|juice|water|soda|cola|tea|coffee|latte|drink|smoothie|shake|beer|wine|kefir|broth|soup|yogh?urt drink|zobo|kunu)\b/i.test(food.name);

export function FoodSheet({ food: opened, date, entry, onClose, onSaved, onSwitchFood, preset }: Props) {
  const food = useFullProduct(opened, !!entry);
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
  const [reported, setReported] = useState(false);
  const [moveTo, setMoveTo] = useState('');
  const favs = useStore((s) => s.favoriteFoodIds);
  const toggleFavorite = useStore((s) => s.toggleFavorite);
  const rememberFood = useStore((s) => s.rememberFood);
  const { db } = useFoodDb();
  const day = useDay(date);
  // A day still to come: food is planned, not logged (it counts once marked eaten).
  const isFuture = date > todayKey() || !!preset?.plan;

  // The weight is always what the user enters; nothing is pre-filled for a new entry.
  // The amount typed, in the chosen unit; nutrition always uses grams.
  const dens = densityOf(food);
  DENSITY_NOW = dens?.gPerMl ?? 1;
  const liquid = groupOf(food) !== 'protein_powder' && ((!!dens && ['beverages', 'oils', 'sauces', 'soups', 'dairy', 'spreads', 'other', 'mixed'].includes(groupOf(food))) || isLiquid(food));
  const group = groupOf(food);
  const groupUnits = WEIGHT_BY_GROUP[group];
  const [unit, setUnitState] = useState<Unit>(() => { try { const u = localStorage.getItem('provora-unit') as Unit | null; return u && groupUnits.includes(u) ? u : groupUnits[0]; } catch { return groupUnits[0]; } });
  // What they had last time is their own number, so a new entry starts there (they can change it).
  const [usual] = useState(() => (entry ? null : lastAmount(useStore.getState().entries, food)));
  const [history] = useState(() => foodHistory(useStore.getState().entries, food, todayKey()));
  // A new entry starts empty: "Last time" is a shortcut to tap, never assumed as today's portion.
  const [grams, setGrams] = useState(entry ? toUnit(entry.grams, unit) : preset?.grams ? toUnit(preset.grams, unit) : '');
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
  const [showMore, setShowMore] = useState(false);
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
  const g = Math.max(0, (Number(grams.replace(',', '.')) || 0) * gPer(unit));
  /** Set the amount from a weight in grams, shown in the current unit. */
  const setG = (v: number) => setGrams(toUnit(v, unit));
  const setUnit = (u: Unit) => { setGrams(g ? toUnit(g, u) : ''); setUnitState(u); try { localStorage.setItem('provora-unit', u); } catch { /* ignore */ } };
  const n = nutrientsFor(per100, g);
  // Share of calories from carbs, fat and protein (4 / 9 / 4 kcal per gram), like a food label pie.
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
  const alcohol = alcoholPer100(food.name, food.per100, food.category);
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

  // Foods eaten in pieces (wings, eggs, slices, cups…): count them instead of weighing.
  const measures = measuresFor(food);
  // Whole items first (1 egg, 1 wing, 1 slice, 1 fillet), then servings (plate, bowl, cup), then the rest.
  const rank = (label: string) => (/\b(plate|bowl|cup|ladle|glass|bottle|can|tbsp|tsp|spoon|litre|portion|serving|chopped|diced|sliced|mashed)\b/i.test(label) ? 1
    : /\b(piece|wing|drumstick|thigh|leg|egg|slice|fillet|ball|whole|large|medium|small|extra large|jumbo|breast|steak|chop|link|patty|roll|bun|muffin|bar|biscuit|cookie|wrap)\b/i.test(label) ? 2 : 0);
  // Within the same kind, start at a medium/regular size and a single whole item ("1 breast", not "0.5 breast").
  const size = (l: string) => (/\bmedium|regular|any size\b/i.test(l) ? 2 : /^1 \w/.test(l) && !/\b(small|large|extra|jumbo)\b/i.test(l) ? 1 : /^0?\.\d|^0\.5/.test(l) ? -1 : 0);
  const head = food.name.toLowerCase().split(/[ ,(]/)[0].replace(/(es|s)$/, '');
  const named = (l: string) => (head.length > 2 && new RegExp(`\\b${head.replace(/[^a-z]/g, '')}`, 'i').test(unitName(l)) ? 1 : 0);
  const countable = measures.filter((p) => p.grams > 0).sort((a, b) => named(b.label) - named(a.label) || rank(b.label) - rank(a.label) || size(b.label) - size(a.label));
  const pieceFirst = !!countable[0] && (rank(countable[0].label) === 2 || named(countable[0].label) === 1);
  const usualCount = usual && countable[0] ? Math.round((usual / countable[0].grams) * 2) / 2 : null;
  const usualFits = !!usualCount && Math.abs(usualCount * countable[0].grams - usual!) < 1;
  const [byCount, setByCount] = useState(() => !entry && pieceFirst && (!usual || usualFits));
  const [portionIdx, setPortionIdx] = useState(0);
  const [count, setCount] = useState(entry ? '' : pieceFirst ? (usual && usualFits ? String(usualCount) : usual ? '' : '1') : '');
  // Your own serving size (e.g. the bowl you always use), for any food.
  const [ownSize, setOwnSize] = useState('');
  const own = Number(ownSize.replace(',', '.'));
  const ownPortion = own > 0 && own <= 3000 ? { label: '1 serving', grams: own, verified: false } : undefined;
  const portion = (portionIdx === -1 ? ownPortion : undefined) ?? countable[portionIdx] ?? countable[0] ?? ownPortion;
  const applyCount = (c: string, p = portion) => { setCount(c); const n = parseQty(c); if (p && n >= 0) setGrams(toUnit(n * p.grams, unit)); };
  const qty = parseQty(count) || 0;
  useEffect(() => { if (byCount && count && portion) applyCount(count); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const noun = groupOf(food) === 'eggs' ? 'egg' : 'piece';
  const key = (l: string) => unitKey(l, noun);
  // The unit row: one button per kind of measure (breast, piece, cup…), sizes chosen after.
  const unitKeys = useMemo(() => { const seen = new Map<string, number>(); countable.forEach((p, i) => { const k = key(p.label); if (k && !seen.has(k) && !(liquid && /^(litre|liter|l)$/.test(k))) seen.set(k, i); }); return [...seen.entries()]; }, [countable]); // eslint-disable-line react-hooks/exhaustive-deps
  const sizes = byCount && portion && portionIdx !== -1 ? countable.map((p, i) => [p, i] as const).filter(([p]) => key(p.label) === key(portion.label)) : [];
  const weightUnits: Unit[] = groupUnits.includes(unit) ? groupUnits : [...groupUnits, unit];
  // Egg whites and yolks are their own records (different nutrition), so these switch food.
  const eggParts = useMemo(() => (group === 'eggs' && /^egg, whole|^whole egg/i.test(food.name) ? ([['egg white', /^Egg, white, raw, fresh$/], ['egg yolk', /^Egg, yolk, raw, fresh$/]] as const).map(([l, re]): [string, Food | undefined] => [l, allFoods().find((f) => re.test(f.name))]).filter((x): x is [string, Food] => !!x[1]) : []), [group, food.name, db]); // eslint-disable-line react-hooks/exhaustive-deps
  const weightChip = (u: Unit) => <button key={u} role="radio" aria-checked={!byCount && unit === u} onClick={() => { haptic(); setByCount(false); setUnit(u); }} className={cx('chip shrink-0', !byCount && unit === u && 'chip-on')}>{u}</button>;
  const bump = (d: number) => setG(Math.max(0, g + Math.sign(d) * ({ g: 5, ml: 5 * DENSITY_NOW, L: 50 * DENSITY_NOW, oz: 14.17, kg: 50, lb: 45.36 } as const)[unit]));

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
    addEntry({ date, meal: m, food: adjPer100 ? { ...food, name: `${food.name} (my amounts)`, per100: adjPer100 } : food, grams: round1(g), photoId, planned: true });
    haptic(12);
    toast(isFuture ? `Planned for ${fromKey(date).toLocaleDateString(undefined, { weekday: 'long' })} — mark it eaten on the day` : 'Planned — it counts once you mark it eaten');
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
      const was = { grams: entry.grams, meal: entry.meal, photoId: entry.photoId, date: entry.date, planned: entry.planned, note: entry.note };
      toast('Changes saved', { action: { label: 'Undo', run: () => useStore.getState().updateEntry(entry.id, was) } });
    }
    if (entry) updateEntry(entry.id, { grams: round1(g), meal, photoId, time: time || undefined, ...(entry.planned && !isFuture ? { planned: false } : {}), ...(moveTo && moveTo !== entry.date ? { date: moveTo } : {}), ...(entry.note?.startsWith('Portion estimated') && round1(g) !== entry.grams ? { note: 'Weight set by you' } : {}) });
    else {
      // Same food on the same day in the last 2 minutes: probably a double tap, so say so and offer undo.
      const dup = useStore.getState().entries.some((e) => e.date === date && e.foodId === food.id && Date.now() - e.loggedAt < 120_000);
      const added = addEntry({ date, meal, food: adjPer100 ? { ...food, name: `${food.name} (my amounts)`, per100: adjPer100 } : food, grams: round1(g), photoId, ...(time ? { time } : {}) });
      rememberMeal(meal);
      haptic(12);
      if (dup) toast('You logged this a moment ago too — tap Undo if it was a mistake', { action: { label: 'Undo', run: () => useStore.getState().removeEntry(added.id) }, ms: 6000 });
      else if (!crossesGoal)
        toast(n.kcal != null ? `Added ${fmt(n.kcal)} kcal · ${fmt(n.protein)} g protein` : `Added ${fmt(n.protein, 1)} g protein`, { action: { label: 'Undo', run: () => useStore.getState().removeEntry(added.id) } });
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

  return (
    <div className="space-y-4">
      {/* Food */}
      <div className="flex items-center gap-3.5">
        <FoodVisual name={food.name} category={food.category} image={food.image} size={60} className="!bg-surface" />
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
          <p className="num text-[28px] font-extrabold leading-none">{n.kcal == null ? '—' : fmt(n.kcal)}<span className="ml-1 text-[15px] font-semibold text-silver">kcal</span></p>
          <p className="num text-[13px] font-medium text-silver">for {fmt(g)} g</p>
        </div>
        <p className="mt-2 text-[12px] font-bold uppercase tracking-wide text-silver">Macros</p>
        <div className="mt-1 flex gap-3 text-[14px]">
          {([['Protein', n.protein, 'protein'], ['Carbs', n.carbs, 'carbs'], ['Fat', n.fat, 'fat']] as const).map(([l, v, c]) => (
            <span key={l} className="flex items-center gap-1.5"><span className={cx('h-2 w-2 rounded-full', MACRO_COLOR[c])} /><b className="num">{v == null ? '—' : fmt(v, v < 10 ? 1 : 0)} g</b><span className="text-silver">{l.toLowerCase()}</span></span>
          ))}
        </div>
      </div>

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
        {!entry && food.source !== 'recipe' && (
          <p className="mb-3 text-center text-[14px] font-medium text-silver">{weighGuide(food.name)}</p>
        )}
        {!entry && onSwitchFood && boneIn && (
          <button onClick={() => { haptic(); onSwitchFood(boneIn); }} className="mx-auto -mt-1 mb-3 block text-center text-[13px] font-semibold text-accent">Weighed it with the bones? Use the bone-in values</button>
        )}
        {weighHint && !entry && (
          <div className="mb-4 flex items-center justify-center gap-2">
            <StateBadge state={food.state} />
            <span className="flex items-center gap-1.5 text-[14px] font-semibold text-silver"><Scale size={14} /> {weighHint}</span>
          </div>
        )}
        {/* 1. Pick a unit: only the ones that fit this kind of food, then weight. */}
        <div className="mb-1 flex items-center justify-between gap-3 px-1">
          <span className="text-[14px] font-semibold">Measure in</span>
          <span className="text-right text-[13px] text-dim">{GROUP_NAMES[groupOf(food)]}</span>
        </div>
        <div className="-mx-5 mb-4 flex gap-2 overflow-x-auto px-5 no-scrollbar" role="radiogroup" aria-label="Unit">
          {weightChip(weightUnits[0])}
          {unitKeys.map(([k, idx]) => {
            const on = byCount && portionIdx !== -1 && key(countable[portionIdx]?.label ?? '') === k;
            return <button key={k} role="radio" aria-checked={on} onClick={() => { haptic(); setByCount(true); setPortionIdx(idx); setOwnSize(''); applyCount(count || '1', countable[idx]); }} className={cx('chip shrink-0', on && 'chip-on')}>{k}</button>;
          })}
          {variants?.parts.filter((x) => x.part !== variants.current.part && !unitKeys.some(([k]) => k === x.part)).map((x) => <button key={x.part} onClick={() => { haptic(); onSwitchFood?.(x.food); }} className="chip shrink-0" title={`Switch to ${x.part}: its own nutrition`}>{x.part === 'leg' ? 'whole leg' : x.part}</button>)}
          {eggParts.map(([l, f]) => <button key={l} onClick={() => { haptic(); onSwitchFood?.(f); }} className="chip shrink-0" title={`Switch to ${l}: its own nutrition`}>{l}</button>)}
          {!countable.length && <button role="radio" aria-checked={byCount} onClick={() => { haptic(); setByCount(true); setPortionIdx(-1); }} className={cx('chip shrink-0', byCount && 'chip-on')}>serving</button>}
          {weightUnits.slice(1).map(weightChip)}
        </div>
        {byCount && !portion && (
          <div className="mx-auto max-w-[260px] text-center">
            <p className="text-sm text-silver">How much is one of your servings?</p>
            <label className="mt-2 flex items-center justify-center gap-2"><span className="text-sm font-semibold">1 serving =</span><input inputMode="decimal" autoFocus value={ownSize} onChange={(e) => { setOwnSize(e.target.value.replace(/[^\d.,]/g, '')); setPortionIdx(-1); const n2 = Number(e.target.value.replace(',', '.')); if (n2 > 0) setGrams(toUnit((qty || 1) * n2, unit)); }} className="field !h-11 !w-24 text-center" aria-label="Grams in one serving" placeholder="g" /><span className="text-sm text-silver">g</span></label>
          </div>
        )}
        {byCount && portion ? (
          <>
            {/* 2. Which size, when the record has more than one (small / medium / large breast). */}
            {sizes.length > 1 && (
              <div className="-mx-5 mb-3 flex justify-center gap-2 overflow-x-auto px-5 no-scrollbar">
                {sizes.map(([p, i]) => <button key={p.label} onClick={() => { haptic(); setPortionIdx(i); setOwnSize(''); applyCount(count || '1', p); }} className={cx('chip !h-8 shrink-0 !px-3 text-[13px]', i === portionIdx && 'chip-on')}>{sizeName(p.label)} <span className="opacity-60">{fmt(p.grams)}g</span></button>)}
              </div>
            )}
            {/* 3. How many. */}
            <p className="mb-1 text-center text-[14px] font-semibold">How much did you eat?</p>
            <div className="flex items-center gap-3">
              <button onClick={() => applyCount(fmtQty(Math.max(0, qty - (qty > 1 ? 1 : qty > 0.5 ? 0.5 : 0.25))))} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-raised" aria-label="One less"><Minus size={20} strokeWidth={2.6} /></button>
              <label className="flex flex-1 items-baseline justify-center gap-2">
                <input inputMode="text" value={count} onChange={(e) => applyCount(e.target.value.replace(/[^\d.,/ ½¼¾⅓⅔]/g, '').slice(0, 7))} onFocus={(e) => e.target.select()} placeholder="0" aria-label="How many" className="num min-w-0 bg-transparent text-center text-[56px] font-extrabold leading-none outline-none" style={{ width: `${Math.max(1, count.length) + 0.5}ch` }} />
                <span className="text-xl font-semibold text-silver">{portion === ownPortion ? 'serving' : unitName(portion.label)}</span>
              </label>
              <button onClick={() => applyCount(fmtQty(qty < 1 ? (qty < 0.5 ? 0.5 : 1) : qty + 1))} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-raised" aria-label="One more"><Plus size={20} strokeWidth={2.6} /></button>
            </div>
            <div className="-mx-1 mt-2 flex justify-center gap-1.5">
              {['¼', '½', '1', '1½', '2', '3'].map((c) => <button key={c} onClick={() => { haptic(); applyCount(c); }} className={cx('chip !h-8 !px-3 text-[13px]', Math.abs(qty - parseQty(c)) < 0.001 && count !== '' && 'chip-on')}>{c}</button>)}
            </div>
            <p className="num mt-3 text-center text-[15px] font-bold">= {fmt(g)} g</p>
            <p className={cx('mx-auto mt-1 w-fit rounded-full px-2.5 py-0.5 text-center text-[13px] font-semibold', portion === ownPortion ? 'bg-raised text-silver' : portion.verified ? 'bg-accent/10 text-accent' : 'bg-warn/15 text-warn')}>
              {portion === ownPortion ? 'Your own size' : portion.verified ? `Verified: ${fmt(portion.grams)} g each, from the food record` : `Estimated: about ${fmt(portion.grams)} g each. Weigh it or set your size`}
            </p>
            <label className="mx-auto mt-2 flex w-fit items-center gap-2 text-[13px] text-silver">Your own size<input inputMode="decimal" value={ownSize} onChange={(e) => { const v = e.target.value.replace(/[^\d.,]/g, ''); setOwnSize(v); const n2 = Number(v.replace(',', '.')); if (n2 > 0) { setPortionIdx(-1); setGrams(toUnit((qty || 1) * n2, unit)); } else setPortionIdx(0); }} className="field !h-9 !w-20 !px-2 text-center" aria-label="Your serving size in grams" placeholder="g" />g each</label>
          </>
        ) : !byCount && (<>
        <p className="mb-1 text-center text-[14px] font-semibold">How much did you eat?</p>
        <div className="flex items-center gap-3">
          <button onClick={() => bump(-5)} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-raised" aria-label="Less"><Minus size={20} strokeWidth={2.6} /></button>
          <label className="flex flex-1 items-baseline justify-center">
            <input
              id="grams"
              ref={inputRef}
              inputMode="decimal"
              value={grams}
              onChange={(e) => setGrams(e.target.value.replace(/[^\d.,]/g, ''))}
              onFocus={(e) => e.target.select()}
              placeholder="0"
              autoFocus={!entry}
              aria-label={`Amount in ${UNIT_NAME[unit]}`}
              className="num min-w-0 bg-transparent text-center text-[56px] font-extrabold leading-none outline-none"
              style={{ width: `${Math.max(2, grams.length) + 0.5}ch` }}
            />
            <span className="text-2xl font-semibold text-silver">{unit}</span>
          </label>
          <button onClick={() => bump(5)} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-raised" aria-label="More"><Plus size={20} strokeWidth={2.6} /></button>
        </div>
        {unit !== 'g' && g > 0 && <p className="num mt-2 text-center text-[13px] text-silver">= {fmt(g)} g{unit === 'ml' || unit === 'L' ? ` (1 ml ≈ ${DENSITY_NOW} g)` : ''}</p>}
        <div className="-mx-1 mt-3 flex justify-center gap-1.5">
          {(unit === 'oz' ? [1, 3, 4, 6] : unit === 'ml' ? [100, 250, 330, 500] : unit === 'L' ? [0.5, 1, 1.5, 2] : unit === 'kg' ? [0.25, 0.5, 1] : unit === 'lb' ? [0.25, 0.5, 1] : [50, 100, 150, 200]).map((v) => (
            <button key={v} onClick={() => { haptic(); setGrams(String(v)); }} className={cx('chip !h-8 !px-3 text-[13px]', grams === String(v) && 'chip-on')}>{v} {unit}</button>
          ))}
        </div>
        </>)}
        {/* Already have this food and want to add something to it (oats + banana + honey). */}
        {!entry && (
          <Link to={food.source === 'recipe' && standardRecipe(food.sourceNote) ? `/recipe?from=${encodeURIComponent(food.id)}` : `/recipe?with=${encodeURIComponent(food.id)}&g=${Math.round(g) || 100}${byCount && portion && portion !== ownPortion && count ? `&u=${encodeURIComponent(portion.label)}&n=${encodeURIComponent(count)}` : ''}`} onClick={onClose} className="mx-auto mt-4 flex w-fit items-center gap-1.5 rounded-full bg-raised px-4 py-2 text-[14px] font-semibold">
            <Plus size={16} strokeWidth={2.6} /> Add something to it
          </Link>
        )}
        {/* Shortcuts that work whichever unit you picked. */}
        <div className="-mx-5 mt-4 flex justify-center gap-2 overflow-x-auto px-5 no-scrollbar">
          {!!preset?.aiEstimate && !entry && (
            <button onClick={() => { haptic(); setByCount(false); setUnitState('g'); setGrams(String(preset.aiEstimate)); }} className="chip shrink-0 border border-dashed border-accent !bg-accent/10 !text-accent" title="A rough guess from your photo — weigh for accuracy">
              AI estimate ~{preset.aiEstimate}g
            </button>
          )}
          <SayAmount food={food} onGrams={(v) => { setByCount(false); setG(v); }} />
          {!!usual && (
            <button onClick={() => { haptic(); setByCount(false); setG(usual); }} className={cx('chip shrink-0', !byCount && Math.round(g) === Math.round(usual) && 'chip-on')} title="The amount you logged last time">
              Last time {fmt(usual)}g
            </button>
          )}
        </div>
        {history.last && (
          <p className="mt-3 text-center text-[13px] text-silver" data-testid="food-history">
            {history.times > 0 ? `You’ve had this ${history.times === 1 ? 'once' : `${history.times} times`} in the last 30 days · ` : ''}last on {relativeDay(history.last)}
          </p>
        )}
      </div>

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
                  <span className="num text-[13px] text-silver">{dp >= 0 ? '+' : ''}{fmt(dp, 1)}g protein · {dk >= 0 ? '+' : ''}{fmt(dk)} kcal</span>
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
                <span className="num text-[13px] text-silver">{fmt(a.per100.protein, 0)}g protein · {a.per100.kcal != null ? `${fmt(a.per100.kcal)} kcal` : '– kcal'} /100 g</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Switch raw/cooked */}
      {alt.length > 0 && onSwitchFood && !entry && (
        <div>
          {(food.state === 'raw' || food.state === 'cooked' || food.state === 'dry') && (
            <div className="mb-3 flex items-center justify-between gap-3 px-1">
              <span className="text-[14px] font-semibold">Preparation</span>
              <Segmented<string> value={food.state} onChange={(v) => { const a = alt.find((x) => x.state === v); if (a) { haptic(); onSwitchFood(a); } }} options={[...new Set([food.state, ...alt.map((a) => a.state)])].filter((st) => st === 'raw' || st === 'cooked' || st === 'dry').map((st) => ({ value: st, label: st === 'raw' ? 'Raw' : st === 'cooked' ? 'Cooked' : 'Dry' }))} />
            </div>
          )}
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

      <AllergyBanner food={food} className="mb-3" />
      <IronNote food={food} />
      {/* Result */}
      <div className="card p-5">
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <p className="num text-[34px] font-bold leading-none">{n.kcal == null ? '—' : <CountUp value={n.kcal} duration={300} />}<span className="text-lg text-silver"> kcal</span></p>
            <p className="mt-1 text-[14px] font-medium text-silver">in {fmt(g)} g</p>
            {split && (
              <div className="mt-2 flex h-2 w-full max-w-[180px] overflow-hidden rounded-full bg-raised" aria-label="Where the calories come from">
                {(['carbs', 'fat', 'protein'] as const).map((k) => <span key={k} className={MACRO_COLOR[k]} style={{ width: `${split[k] * 100}%` }} />)}
              </div>
            )}
          </div>
          <div className="flex flex-col items-center">
            <Ring value={day.goal ? after / day.goal : 0} size={58} stroke={6} color="accent" track="raised">
              <span className="num text-[13px] font-bold">{day.goal ? fmt(Math.min(999, (after / day.goal) * 100)) : 0}%</span>
            </Ring>
            <span className="mt-1 text-center text-[13px] font-medium leading-tight text-silver">today’s protein{g > 0 ? ' with this' : ' so far'}</span>
          </div>
        </div>
        <p className="mt-4 text-[13px] font-bold uppercase tracking-wide text-silver">Macros</p>
        <div className="mt-1.5 grid grid-cols-4 gap-2 text-center">
          {([['Protein', n.protein, 'protein'], ['Carbs', n.carbs, 'carbs'], ['Fat', n.fat, 'fat'], ['Fibre', n.fiber, 'fiber']] as const).map(([l, v, c]) => (
            <div key={l} className="rounded-2xl bg-raised px-1 py-2">
              <span className={cx('mx-auto mb-1 block h-1.5 w-5 rounded-full', MACRO_COLOR[c])} />
              {c !== 'fiber' && split && <p className="num text-[13px] font-semibold text-silver" title="Share of this food’s calories">{Math.round(split[c] * 100)}% kcal</p>}
              <p className="num text-[15px] font-bold">{v == null ? '—' : fmt(v, v < 10 ? 1 : 0)}<span className="text-[13px] text-silver">g</span></p>
              <p className="text-[13px] text-silver">{l}</p>
            </div>
          ))}
        </div>
        {split && <p className="mt-2 text-center text-[13px] text-dim">“% kcal” is how much of this food’s calories come from each — not your daily goal.</p>}
        {alcohol != null && <p className="mt-2 rounded-2xl bg-raised px-3 py-2 text-center text-[13px] text-silver"><b className="num text-ink">{fmt((alcohol * g) / 100, 1)} g alcohol</b> · about {fmt((alcohol * 7 * g) / 100)} kcal of this. Worked out from the calories (7 kcal per gram); the food tables don’t list it.</p>}
        <DayWithThis add={n} date={date} entry={entry} />
        {!showMore && <PriorityGlance priority={priority} values={Object.fromEntries(EXTRA_KEYS.map((k) => [k, scale(per100[k] ?? null, g)]))} />}
        <button onClick={() => setShowMore((s) => !s)} className="mt-3 flex w-full items-center justify-center gap-1 text-xs font-semibold text-accent">
          {showMore ? 'Hide' : 'Show'} vitamins, minerals & sugar <ChevronDown size={14} className={cx('transition', showMore && 'rotate-180')} />
        </button>
        {food.source === 'custom' && !entry && <LibraryActions food={food} onEdit={() => setFixing(true)} onClose={onClose} />}
        {food.source !== 'custom' && !entry && (
          <button onClick={() => setFixing(true)} className="mt-1 flex w-full items-center justify-center gap-1 text-xs font-semibold text-silver">{doubtful(food) ? 'These calories don’t fit the protein, carbs and fat. Check your pack.' : 'Numbers don’t match your pack?'} <span className="text-accent underline">Fix them</span></button>
        )}
        <CreateFood open={fixing} onClose={() => setFixing(false)} from={food} onSaved={(f) => onSwitchFood?.(f)} />
        {showMore && (
          <div className="mt-1 animate-fade">
            <GroupedNutrientList compact priority={priority} values={Object.fromEntries(EXTRA_KEYS.map((k) => [k, scale(per100[k] ?? null, g)]))} />
            <p className="mt-2 text-[13px] text-dim">% of the daily value (US FDA reference for adults).</p>
          </div>
        )}
      </div>

      {inside && (
        <Link to={inside.to} onClick={(e) => { if (inside.hand) { e.preventDefault(); nav(inside.hand()); } onClose(); }} className="flex min-h-12 items-center gap-3 rounded-2xl bg-accent/10 px-4 py-3 text-[14px]" data-testid="open-as-plate">
          <Layers size={18} className="shrink-0 text-accent" /><span className="min-w-0 flex-1"><b>{inside.title}</b> {inside.text}</span>
        </Link>
      )}
      {/* Meal */}
      <div data-testid="meal-picker">
        <p className="mb-2 text-[14px] font-semibold">Which meal? <span className="font-normal text-silver">Optional — skip it to just add it to the day’s food</span></p>
        <MealPicker value={meal} onChange={(m, t) => { setMeal(m); if (t) setTime(t); else if (!time) setTime(mealTime(m) ?? ''); }} options={mealChoices} />
      </div>
      {!entry && (
        <button onClick={() => { haptic(); toGrocery([makeItem(splitName(food.name).title, g > 0 ? g : 100, 'g', { manual: true, via: 'db' })], splitName(food.name).title); }} className="flex items-center gap-1.5 self-start text-[14px] font-semibold text-accent" data-testid="food-to-grocery"><ShoppingBasket size={15} /> Add to grocery list</button>
      )}
      {grocerySheet}
      {ownRecipe && <RecipeInside recipe={ownRecipe} grams={g} onAdjust={(p, ng) => { setAdjPer100(p); if (p) setG(ng); }} />}
      <label className="flex items-center justify-between gap-3 rounded-2xl bg-raised px-4 py-2.5 text-sm" data-testid="time-row">
        <span className="font-semibold">Time eaten <span className="font-normal text-dim">(you can change it)</span></span>
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="bg-transparent text-right font-semibold outline-none" aria-label="Time eaten" />
      </label>
      {!entry && (
        <label className="flex items-center justify-between gap-3 rounded-2xl bg-raised px-4 py-2.5 text-sm" data-testid="log-date">
          <span className="font-semibold">Day {date > todayKey() && <span className="font-normal text-dim">(planned, counts once eaten)</span>}</span>
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="bg-transparent text-right font-semibold outline-none" aria-label="Day to add this food" />
        </label>
      )}
      {entry && (
        <label className="flex items-center justify-between gap-3 rounded-2xl bg-raised px-4 py-2.5 text-sm">
          <span className="font-semibold">Day</span>
          <input type="date" max={todayKey()} value={moveTo || entry.date} onChange={(e) => setMoveTo(e.target.value)} className="bg-transparent text-right font-semibold outline-none" aria-label="Day this food was eaten" />
        </label>
      )}

      {/* Photo */}
      {photoUrl ? (
        <div className="relative overflow-hidden rounded-3xl">
          <img src={photoUrl} alt="Food" className="h-44 w-full object-cover" />
          <button onClick={removePhoto} className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-black/60 text-white backdrop-blur" aria-label="Remove photo">
            <Trash2 size={16} />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => camRef.current?.click()} disabled={busy} className="chip h-12 justify-center !bg-surface !text-ink"><Camera size={18} /> Camera</button>
          <button onClick={() => galRef.current?.click()} disabled={busy} className="chip h-12 justify-center !bg-surface !text-ink"><ImagePlus size={18} /> Gallery</button>
        </div>
      )}
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
      <input ref={galRef} type="file" accept="image/*" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />

      {/* World dishes are worked out from one standard recipe: say so, and let people use their own. */}
      {food.source === 'recipe' && standardRecipe(food.sourceNote) && (
        <div className="rounded-2xl bg-raised px-4 py-3 text-[14px] leading-relaxed">
          <p><b>Estimate from a standard recipe.</b> <span className="text-silver">Home cooking varies, especially oil and meat. If yours is different, make it your way and log your own version.</span></p>
          <Link to={`/recipe?from=${encodeURIComponent(food.id)}`} onClick={onClose} className="mt-1 inline-block font-semibold text-accent">Make it your way →</Link>
        </div>
      )}

      {food.label?.ingredients && (
        <details className="rounded-2xl bg-raised px-4 py-3 text-[14px]" data-testid="ingredients"><summary className="cursor-pointer font-bold">Ingredients</summary><p className="mt-1.5 leading-relaxed text-silver">{food.label.ingredients}</p></details>
      )}

      {/* Source */}
      <div>
        {(() => { const q = dataQuality(food); return (
          <p className={cx('mb-1 flex items-center justify-center gap-1.5 text-center text-[13px] font-semibold', q.level === 'measured' ? 'text-accent' : 'text-silver')}>
            <span className={cx('h-2 w-2 rounded-full', q.level === 'measured' ? 'bg-accent' : q.level === 'calculated' ? 'bg-[#E9B949]' : 'bg-silver')} />
            {q.text}{q.missing > 0 ? ` · ${q.missing} nutrient${q.missing > 1 ? 's' : ''} not listed` : ''}
          </p>
        ); })()}
        {food.checkNote && (
          <p className="mb-2 rounded-xl bg-[#B7791F]/10 px-3 py-2 text-xs leading-snug text-[#8a5a12] dark:text-[#E9B44C]">{food.checkNote}</p>
        )}
        {food.source === 'off' && labelAge(food.sourceNote) && (
          <p className="mb-2 rounded-xl bg-[#B7791F]/10 px-3 py-2 text-xs leading-snug text-[#8a5a12] dark:text-[#E9B44C]">This product’s label data was last updated {labelAge(food.sourceNote)}. Recipes and packs change, so check the numbers against your pack.</p>
        )}
        <button onClick={() => setShowSource((s) => !s)} className="flex w-full items-center justify-center gap-1 py-1 text-xs font-semibold text-silver">
          Values per 100 g
          <ChevronDown size={14} className={cx('transition', showSource && 'rotate-180')} />
        </button>
        {showSource && (
          <div className="card mt-2 animate-fade p-4 text-sm">
            <dl className="num grid grid-cols-2 gap-y-1.5 font-medium">
              <dt className="text-silver">Protein</dt><dd className="text-right font-semibold">{fmt(per100.protein, 2)} g</dd>
              <dt className="text-silver">Energy</dt><dd className="text-right font-semibold">{fmt(per100.kcal)} kcal</dd>
              <dt className="text-silver">Carbohydrate</dt><dd className="text-right font-semibold">{fmt(per100.carbs, 2)} g</dd>
              <dt className="text-silver">Fat</dt><dd className="text-right font-semibold">{fmt(per100.fat, 2)} g</dd>
              <dt className="text-silver">Fibre</dt><dd className="text-right font-semibold">{fmt(per100.fiber, 2)} g</dd>
            </dl>
            {((food.source === 'recipe' && recipeText(food.sourceNote)) || (food.source === 'custom' && food.sourceNote) || entry) && (
              <p className="mt-3 text-xs leading-relaxed text-silver">{[food.source === 'recipe' ? recipeText(food.sourceNote) : food.source === 'custom' ? food.sourceNote : '', entry && 'Values as logged'].filter(Boolean).join(' · ')}</p>
            )}
            {reported ? (
              <p className="mt-2 text-xs font-semibold text-accent">Thanks — we’ll check this food.</p>
            ) : (
              <button
                onClick={() => {
                  const why = prompt('What looks wrong with this food? (e.g. calories too high, wrong serving size)');
                  if (!why?.trim()) return;
                  void aiHeaders().then((headers) => fetch('/api/feedback', { method: 'POST', headers, body: JSON.stringify({ items: [{ aiName: `REPORT: ${why.trim()}`.slice(0, 80), chosenFoodId: food.id, chosenName: food.name, rank: -1, kind: 'item' }] }) })).catch(() => undefined);
                  setReported(true);
                }}
                className="mt-2 text-xs font-semibold text-silver underline"
              >
                Something wrong with these numbers? Report it
              </button>
            )}

            {food.source === 'off' && (
              <Link to="/snap?mode=label" onClick={onClose} className="mt-2 block text-xs font-semibold text-accent">Numbers don’t match your pack? Scan its nutrition label to save the right ones</Link>
            )}
          </div>
        )}
      </div>

      {!entry && g > 0 && !isFuture && (
        <button onClick={planForLater} className="w-full text-center text-[14px] font-semibold text-silver">Plan for later — don’t count it yet</button>
      )}
      <div className="flex gap-2 pt-1">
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
            onClick={() => { if (tappedTwice(`again:${entry.id}`)) return; haptic(); addEntry({ date: todayKey(), meal: entry.meal, food, grams: round1(g > 0 ? g : entry.grams) }); toast(`Logged again to ${MEALS.find((m) => m.value === entry.meal)?.label ?? 'the same meal'} today`); onClose(); }}
            className="btn-ghost !px-4 text-sm"
          >
            <Copy size={18} /> Log again
          </button>
        )}
        {!entry && (
          <button
            onClick={() => { haptic(); rememberFood(food); toggleFavorite(food.id); toast(isFav ? 'Removed from favourites' : 'Saved to favourites'); }}
            className={cx('btn !h-14 !w-14 !px-0', isFav ? 'bg-accent/10 text-accent' : 'bg-surface text-ink')}
            style={{ boxShadow: 'var(--shadow)' }}
            aria-label={isFav ? 'Remove from favourites' : 'Save to favourites'}
          >
            <Heart size={20} fill={isFav ? 'currentColor' : 'none'} />
          </button>
        )}
        <button onClick={save} disabled={g <= 0 || busy} className={cx('btn-primary flex-1', planAnyway && '!bg-danger !text-white')} data-testid="sheet-save">
          {planAnyway && !entry && isFuture ? `Plan anyway · contains ${avoidHits[0].toLowerCase()}` : entry ? (entry.planned ? (isFuture ? 'Save plan' : 'Mark as eaten') : 'Save changes') : isFuture ? (g > 0 ? `Plan for ${fromKey(date).toLocaleDateString(undefined, { weekday: 'long' })}` : 'Enter the weight first') : g > 0 ? !meal || meal === NO_MEAL ? 'Add to food' : `Add to Diary · ${MEALS.find((m) => m.value === meal)?.label ?? 'meal'}` : 'Enter the weight first'}
        </button>
      </div>
    </div>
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
  const profile = useStore((s) => s.profile);
  const t = profile ? dailyTargets(profile, day.goal) : null;
  if (!t) return null;
  const minus = entry ? nutrientsFor(entry.food.per100, entry.grams) : null;
  const rows: [string, number, number | undefined, string][] = [
    ['Calories', day.totals.kcal - (minus?.kcal ?? 0) + (add.kcal ?? 0), t.kcal, 'kcal'],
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
