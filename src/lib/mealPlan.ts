/**
 * Meal planning is separate from logging. A planned meal never counts as eaten. When its time comes the
 * person answers "Did you make it?": yes (and how much they actually ate), made but eating later, or no
 * (ate something else, skipped, or move it to another day). The planned amount is kept after eating, so
 * planned and actual nutrition can be compared. Grocery lists break dishes into their ingredients.
 */
import { listed } from './groceryCatalog.js';
import { parseNote } from './recipeIndex';
import type { CustomFood, LogEntry } from './types';

export type PlanStatus = 'planned' | 'cooked' | 'eaten' | 'skipped' | 'logged';

/** Where an entry is in the plan → diary journey. Plain logged food (never planned) is 'logged'. */
export function planStatus(e: Pick<LogEntry, 'planned' | 'planGrams' | 'cooked' | 'skipped'>): PlanStatus {
  if (e.skipped) return 'skipped';
  if (e.planned) return e.cooked ? 'cooked' : 'planned';
  return e.planGrams != null ? 'eaten' : 'logged';
}

/** Changes to apply for each answer. */
export const answers = {
  /** Made it and ate it: `grams` is what was actually eaten (the plan amount is kept). */
  ate: (e: LogEntry, grams: number, today: string, /** The day it was really eaten, when that isn't the planned day. */ on?: string): Partial<LogEntry> => ({ planned: false, skipped: false, planGrams: e.planGrams ?? e.grams, grams, date: on && on <= today ? on : e.date > today ? today : e.date }),
  /** Cooked, eating later: still planned, marked as prepared. */
  cooked: (): Partial<LogEntry> => ({ cooked: true }),
  /** Didn't have it. Stays in the plan history as skipped, never counted. */
  skipped: (): Partial<LogEntry> => ({ skipped: true }),
  /** Move to another day (and meal). */
  move: (date: string, meal?: LogEntry['meal']): Partial<LogEntry> => ({ date, ...(meal ? { meal } : {}), skipped: false }),
};

const n = (x: number | null | undefined) => x ?? 0;
const sum = (list: { food: LogEntry['food']; grams: number }[]) => list.reduce((t, e) => ({
  kcal: t.kcal + (n(e.food.per100.kcal) * e.grams) / 100, protein: t.protein + (n(e.food.per100.protein) * e.grams) / 100,
  carbs: t.carbs + (n(e.food.per100.carbs) * e.grams) / 100, fat: t.fat + (n(e.food.per100.fat) * e.grams) / 100,
}), { kcal: 0, protein: 0, carbs: 0, fat: 0 });

/** One day: what was planned (original amounts, skipped included) and what was actually eaten. */
export function plannedVsActual(entries: LogEntry[], date: string) {
  const day = entries.filter((e) => e.date === date);
  const fromPlan = day.filter((e) => e.planned || e.planGrams != null || e.skipped);
  const planned = sum(fromPlan.map((e) => ({ food: e.food, grams: e.planGrams ?? e.grams })));
  const actual = sum(day.filter((e) => !e.planned && !e.skipped));
  const counts = { planned: 0, cooked: 0, eaten: 0, skipped: 0 };
  for (const e of fromPlan) { const s = planStatus(e); if (s !== 'logged') counts[s]++; }
  return { planned, actual, counts, hasPlan: fromPlan.length > 0 };
}

export interface PlanFollowed { days: { date: string; planned: number; actual: number }[]; full: number; part: number; missed: number; total: number; share: number | null }
/**
 * How closely the plan was followed over some days. A meal counts as eaten when everything planned for it was eaten,
 * partly when only some was. Today's meals that are still open aren't judged yet, and days without a plan are left out.
 */
export function planFollowed(entries: LogEntry[], dates: string[], today: string): PlanFollowed {
  const out: PlanFollowed = { days: [], full: 0, part: 0, missed: 0, total: 0, share: null }, of = new Map<string, LogEntry[]>();
  for (const e of entries) if (e.date <= today) of.set(e.date, [...(of.get(e.date) ?? []), e]);
  for (const date of dates) {
    const list = of.get(date) ?? [], meals = new Map<string, { eaten: number; not: number; open: number }>();
    for (const e of list) {
      const s = planStatus(e);
      if (s === 'logged') continue;
      const m = meals.get(e.meal) ?? { eaten: 0, not: 0, open: 0 };
      if (s === 'eaten') m.eaten++; else if (s === 'skipped' || date < today) m.not++; else m.open++;
      meals.set(e.meal, m);
    }
    let judged = 0;
    for (const m of meals.values()) { if (m.open) continue; judged++; if (!m.not) out.full++; else if (m.eaten) out.part++; else out.missed++; }
    if (judged) { const d = plannedVsActual(list, date); out.days.push({ date, planned: d.planned.kcal, actual: d.actual.kcal }); }
  }
  out.total = out.full + out.part + out.missed;
  if (out.total) out.share = Math.round(((out.full + out.part / 2) / out.total) * 100);
  return out;
}

/** Planned meals whose time has come and that haven't been answered yet (for the "Did you make it?" prompt). */
export function dueToConfirm(entries: LogEntry[], today: string, hour: number): LogEntry[] {
  const due: Record<string, number> = { breakfast: 10, lunch: 14, dinner: 20, snack: 16, snack2: 16, snack3: 21, extra: 21 };
  return entries.filter((e) => e.planned && !e.skipped && (e.date < today || (e.date === today && hour >= (due[e.meal] ?? 12))));
}

export type Aisle = 'Fruits' | 'Vegetables' | 'Meat' | 'Fish and seafood' | 'Dairy' | 'Grains' | 'Herbs and spices' | 'Pantry' | 'Snacks' | 'Beverages' | 'Other';
const SPICES = /\b(black|white|ground) pepper|pepper, (black|white)|\b(spices?|curry powder|paprika|cumin|turmeric|thyme|oregano|basil|parsley|coriander|cilantro|cinnamon|nutmeg|bay leaf|bay leaves|chill?i (powder|flakes)|cayenne|garam masala|mixed herbs|rosemary|dill|sage|tarragon|cardamom|fenugreek|saffron|herbs?|seasoning|suya spice|five spice|allspice|cloves, ground)\b|\b(garlic|ginger|onion) powder|ginger, ground|\bground (ginger|cinnamon|cloves|nutmeg|cumin|coriander)/i;
/** Shop sections, checked in order (so "stock cubes" isn't meat, "fish sauce" isn't fish and "garlic powder" isn't a vegetable). */
const AISLES: [RegExp, Aisle][] = [
  [/\b(lemon|lime) juice\b/i, 'Fruits'],
  [/\b(fresh|leaves)\b.*\b(basil|parsley|coriander|cilantro|mint|dill)\b|\b(basil|parsley|coriander|cilantro|mint|dill),? (fresh|leaves)\b|^(mint|spring onions?)$/i, 'Vegetables'],
  [/\b(peanut|almond|cashew|nut) butter\b|\bcoconut (milk|cream)\b/i, 'Pantry'],
  [/\bonion soup\b/i, 'Pantry'],
  [SPICES, 'Herbs and spices'],
  [/^salt\b|\b(sea|table|rock|iodi[sz]ed) salt\b|\b(stock|bouillon) (cubes?|powder)\b|\bstock$|^(soup )?(bouillon|stock)\b|\bmsg\b|\bpepper(corns?| flakes)\b|\b(cardamom|cumin|fennel|fenugreek|caraway|mustard|nigella|coriander) seeds?\b|\bsumac|za.?atar|\bvanilla pods?\b/i, 'Herbs and spices'],
  [/\b(salt|sugars?|tapioca|cocoa|molasses|lard|shortening|breadcrumbs?|gelatine|vanilla|capers|olives|sauerkraut|kimchi|miso|tamarind|pie crust|pastry|phyllo|filo|hominy|hummus|guacamole|tahini|apricots, dried|currants|sultanas|prunes|cowpeas|marshmallows?|meringues?|dikanut|ogbono|stock|bouillon|baking powder|baking soda|bicarbonate|yeast|cornstarch|corn starch|gelatin|cocoa powder|stock cubes?)\b/i, 'Pantry'],
  [/\b(oil|ghee|margarine|sauce|ketchup|mayonnaise|mustard|vinegar|paste|honey|syrup|jam|syrups|dressing|relish|salsa|pesto|chutney)\b/i, 'Pantry'],
  [/\b(juices?|water|tea|coffee|soda|soft drinks?|cola|lemonade|cordial|kombucha|energy drinks?|sports drinks?|malt drinks?|zobo|kunu|hot chocolate|drinking chocolate)\b/i, 'Beverages'],
  [/\b(crisps|chips|crackers?|biscuits?|cookies?|chocolate|popcorn|granola bars?|cereal bars?|protein bars?|sweets|candy|pretzels?|chin chin|trail mix|rice cakes?|raisins|mixed nuts|nuts, mixed)\b/i, 'Snacks'],
  [/\b(fish|salmon|tuna|cod|tilapia|mackerel|sardines?|shrimps?|prawns?|crabs?|lobsters?|mussels?|clams?|oysters?|squid|octopus|anchov\w*|herring|trout|haddock|hake|pollock|catfish|crayfish|stockfish|seafood|scallops?|calamari)\b/i, 'Fish and seafood'],
  [/\b(beef|chicken|pork|lamb|goat|mutton|turkey|duck|sausages?|bacon|ham|meat|liver|snails?|veal|venison|mince|steak|tripe|shaki|ponmo|gizzards?)\b/i, 'Meat'],
  [/\b(tofu|tempeh|seitan|veggie burger|plant-based)\b/i, 'Dairy'],
  [/\b(soy|soya|oat|almond|rice) (milk|drink|yogh?urt)\b/i, 'Dairy'],
  [/\b(rice|bread|flour|pasta|noodles?|spaghetti|macaroni|oats?|maize|corn ?meal|semolina|semovita|couscous|bulgur|quinoa|tortillas?|wheat|barley|millet|teff|garri|gari|fufu|pounded yam flour|elubo|cereal|wraps?|pitta|pita|naan|chapatis?|sorghum|fonio|buckwheat|amaranth|bagels?|croissants?|muffins?, english|english muffins?|rolls|taco shells?|waffles?|pancakes?|granola|muesli)\b/i, 'Grains'],
  [/\b(milk|cheese|yogh?urt|cream|eggs?|paneer|kefir|butter|buttermilk|queso|custard)\b/i, 'Dairy'],
  [/\b(green beans|runner beans|french beans|edamame|green peas|garden peas|sugar snap|mangetout)\b|^peas\b/i, 'Vegetables'],
  [/\b(peanuts?|groundnuts?|almonds?|cashews?|walnuts?|pistachios?|hazelnuts?|pecans?|macadamias?|brazil nuts?|nuts)\b/i, 'Snacks'],
  [/\b(beans?|lentils?|chickpeas?|peas|seeds?|egusi|dried fruit|dates)\b/i, 'Pantry'],
  [/\b(bananas?|apples?|oranges?|lemons?|limes?|mangoe?s?|avocados?|berries|strawberries|blueberries|raspberries|grapes?|pineapples?|watermelons?|melons?|plantains?|pears?|peaches?|plums?|kiwis?|papayas?|pawpaw|figs?|fruit|cherries|coconut|cranberries|guava|kiwifruit|litchis?|lychees?|jackfruit|breadfruit|ackee|passion ?fruit|rhubarb)\b/i, 'Fruits'],
  [/\b(onions?|shallots?|tomato\w*|peppers?|carrots?|potato\w*|yams?|cassava|spinach|cabbage|lettuce|cucumbers?|garlic|ginger|okra|eggplant|aubergine|mushrooms?|vegetables?|leaves|greens|kale|broccoli|cauliflower|celery|chill?ies?|chill?i|courgettes?|zucchini|squash|pumpkin|beetroot|beets?|radish|leeks?|asparagus|corn|sweetcorn|scotch bonnet|habanero|jalape\w*|scallions?|spring onions?|ugwu|ewedu|bitterleaf|waterleaf|herbs, fresh|taro|cocoyam|bamboo shoots|seaweed|nori|wakame|arugula|rocket|jicama|swede|turnips?|artichokes?|lotus root|collards|jute|nopales|spearmint)\b/i, 'Vegetables'],
];
/** Category order on a shopping list. */
export const AISLE_ORDER: Aisle[] = ['Fruits', 'Vegetables', 'Meat', 'Fish and seafood', 'Dairy', 'Grains', 'Herbs and spices', 'Pantry', 'Snacks', 'Beverages', 'Other'];
export const aisleOf = (name: string): Aisle => listed(name)?.aisle ?? AISLES.find(([re]) => re.test(name))?.[1] ?? 'Other';
/** Staples people usually keep at home: the starting list, which each person can change. */
export const DEFAULT_STAPLES = ['Salt', 'Pepper', 'Cooking oil', 'Basic seasonings'];
/** What a staple name covers: "Cooking oil" is any oil, "Pepper" is black/white pepper (not bell peppers), "Basic seasonings" is dried spices, herbs and stock cubes. */
const stapleTest = (term: string): ((name: string) => boolean) => {
  const t = term.trim().toLowerCase();
  if (!t) return () => false;
  if (/^(cooking )?oils?$|^cooking oil$/.test(t)) return (n) => /\boil\b|\bghee\b/i.test(n);
  if (/^(black |ground |white )?pepper$/.test(t)) return (n) => /\b(black|white|ground) pepper|pepper, (black|white)|^pepper$/i.test(n.trim());
  if (/^(basic )?(seasonings?|spices?|spices and herbs|dried herbs|herbs and spices)$/.test(t)) return (n) => (SPICES.test(n) && !/\bfresh\b/i.test(n)) || /\b(stock|bouillon) cubes?\b|\bseasoning\b/i.test(n);
  const words = t.replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).map((w) => w.replace(/(es|s)$/, ''));
  return (n) => { const l = n.toLowerCase(); return words.every((w) => new RegExp(`\\b${w}(e?s)?\\b`).test(l)); };
};
/** Is this ingredient one of the person's pantry staples? */
export const isStaple = (name: string, staples: string[] = DEFAULT_STAPLES) => staples.some((s) => stapleTest(s)(name));
/** Tap water in a recipe isn't something to buy. */
export const isTapWater = (name: string) => /^water\b(?!.*(coconut|sparkling|bottled|mineral|soda|tonic))/i.test(name.trim());

/** Grocery list: dishes broken into ingredients (scaled to the planned amount), duplicates combined, grouped by aisle. */
export function groceryList(items: LogEntry[], customFoods: CustomFood[]): { aisle: Aisle; items: { name: string; grams: number }[] }[] {
  const total = new Map<string, { name: string; grams: number }>();
  const add = (name: string, grams: number) => {
    const clean = name.replace(/\s*\([^)]*\)\s*$/, '').split(',').slice(0, 2).join(',').trim();
    const k = clean.toLowerCase();
    const cur = total.get(k);
    total.set(k, { name: cur?.name ?? clean, grams: (cur?.grams ?? 0) + grams });
  };
  for (const e of items) {
    if (e.skipped || !e.planned) continue;
    const own = customFoods.find((c) => c.id === e.foodId)?.recipe;
    if (own?.ingredients.length && own.cookedGrams > 0) { const f = e.grams / own.cookedGrams; for (const i of own.ingredients) add(i.name, i.grams * f); continue; }
    const p = parseNote(e.food.sourceNote);
    if (p.ingredients.length && p.yieldGrams) { const f = e.grams / p.yieldGrams; for (const i of p.ingredients) add(i.name, i.grams * f); continue; }
    add(e.food.name, e.grams);
  }
  const groups = new Map<Aisle, { name: string; grams: number }[]>();
  for (const x of total.values()) { const a = aisleOf(x.name); groups.set(a, [...(groups.get(a) ?? []), x]); }
  return AISLE_ORDER.filter((a) => groups.has(a)).map((a) => ({ aisle: a, items: groups.get(a)!.sort((x, y) => x.name.localeCompare(y.name)) }));
}
