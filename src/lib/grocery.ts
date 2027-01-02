/**
 * Grocery lists: saved, named shopping lists built from the meal planner, recipes, a meal
 * plan, or added by hand from the food database. Every ingredient is its own item (never
 * "vegetables" or "seasoning"), duplicates of the same ingredient in the same kind of unit
 * are added together, and things already at home (the pantry) are marked, not bought twice.
 * Shopping never touches the food diary.
 */
import { AISLE_ORDER as SHELVES, aisleOf, groceryList, isStaple, isTapWater, type Aisle } from './mealPlan.js';
import { addDays, fromKey } from './dates.js';

export type GroceryUnit = 'g' | 'kg' | 'ml' | 'L' | 'pcs' | 'dozen' | 'tsp' | 'tbsp' | 'cup' | 'pack' | 'tin' | 'jar' | 'bottle' | 'bag' | 'bunch';
export const UNIT_LABEL: Record<GroceryUnit, string> = { g: 'g', kg: 'kg', ml: 'ml', L: 'L', pcs: 'pieces', dozen: 'dozen', tsp: 'tsp', tbsp: 'tbsp', cup: 'cups', pack: 'packs', tin: 'tins', jar: 'jars', bottle: 'bottles', bag: 'bags', bunch: 'bunches' };
export const UNITS: GroceryUnit[] = ['g', 'kg', 'ml', 'L', 'pcs', 'dozen', 'tsp', 'tbsp', 'cup', 'pack', 'tin', 'jar', 'bottle', 'bag', 'bunch'];
/** Unit as a word that fits the amount: "3 items", "1 item", "2 tins", "500 g". */
export function unitWord(unit: GroceryUnit, qty: number): string {
  if (unit === 'pcs') return qty === 1 ? 'item' : 'items';
  const many = UNIT_LABEL[unit];
  return qty === 1 ? many.replace(/ches$/, 'ch').replace(/(?<=[a-z]{2})s$/, '') : many;
}
/** Units that are the same thing at a different size (kg = 1000 g), so they can be added together. */
const BASE: Partial<Record<GroceryUnit, [GroceryUnit, number]>> = { kg: ['g', 1000], L: ['ml', 1000], dozen: ['pcs', 12] };
const unitBase = (u: GroceryUnit): [GroceryUnit, number] => BASE[u] ?? [u, 1];

/** How long a list is for. */
export type ListPeriod = 'day' | 'week' | 'month' | 'custom';
export const PERIOD_LABEL: Record<ListPeriod, string> = { day: 'Daily', week: 'Weekly', month: 'Monthly', custom: 'Custom dates' };
/** The dates a list covers: a day, seven days, a calendar month from the start date, or the person's own dates. */
export function periodRange(kind: ListPeriod, start: string, end?: string): { from: string; to: string } {
  if (kind === 'day') return { from: start, to: start };
  if (kind === 'week') return { from: start, to: addDays(start, 6) };
  if (kind === 'month') {
    const d = fromKey(start); const next = new Date(d.getFullYear(), d.getMonth() + 1, d.getDate());
    // 31 Jan → 28/29 Feb: a month never spills into the one after.
    if (next.getDate() !== d.getDate()) next.setDate(0); else next.setDate(next.getDate() - 1);
    return { from: start, to: `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}` };
  }
  return { from: start, to: end && end >= start ? end : start };
}
export interface GroceryItem {
  id: string;
  name: string;
  qty: number;
  unit: GroceryUnit;
  aisle: Aisle;
  bought?: boolean;
  /** Already at home: not needed this time. */
  atHome?: boolean;
  /** How much is in the pantry (same unit), when that's less than needed: only the rest is bought. */
  pantryQty?: number;
  /** Added by the person (kept when the list updates itself). */
  manual?: boolean;
  /** Which planned meals or recipes need it (names, for "why is this here?"). */
  from?: string[];
  /** How much each of those needs, in this item's unit: how the amount was worked out. */
  parts?: { from: string; qty: number }[];
  /** Added by hand: picked from Nutivili's food database, typed in, or an AI suggestion the person accepted. */
  via?: 'db' | 'typed' | 'ai';
  /** What it's for ("Breakfast oats"): from an AI suggestion, or written by the person. */
  note?: string;
  /** The person changed this item's name or amount: an update from the Week Plan leaves it as they set it. */
  edited?: boolean;
  /** The brand or kind the person buys, in their own words. */
  brand?: string;
  /** The exact product picked for this item, so its nutrition can be opened from the list. */
  product?: { id: string; name: string; code?: string };
  /** Packs the person is comparing, with the prices they typed. */
  packs?: Pack[];
  /** What the person paid or expects to pay: the amount of money for `qty` of this item, in one currency. */
  price?: { amount: number; qty: number; cur: string; at: number };
}
/** One pack size and its price, as the person read it on the shelf. */
export interface Pack { id: string; name: string; amount: number; qty: number; unit: GroceryUnit; cur: string }
/** A meal chosen in "Help me plan my shopping", kept so it can go into the Meal Planner later. */
export interface ListMeal { name: string; food: import('./types.js').Food; servingGrams: number; servings: number; /** Day and meal it was picked for (Help me plan). */ day?: string; meal?: string }
export type GrocerySource = 'planner' | 'recipes' | 'plan' | 'manual' | 'coach' | 'help' | 'ai';
/** How a list was made, in words. */
export const SOURCE_LABEL: Record<GrocerySource, string> = { planner: 'From your Meal Planner', recipes: 'From chosen recipes', plan: 'From a meal plan', manual: 'Made by hand', coach: 'From the coach', help: 'Help me plan my shopping', ai: 'AI suggestions you reviewed' };
export interface GroceryList {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  source: GrocerySource;
  /** Shopping period (planner lists), YYYY-MM-DD. */
  from?: string;
  to?: string;
  /** Meals or recipes it was made from. */
  madeFrom?: string[];
  status: 'active' | 'completed' | 'archived';
  items: GroceryItem[];
  /** Meals picked in "Help me plan my shopping" (servings and serving size), for adding to the planner. */
  meals?: ListMeal[];
  /** Help me plan: how many people and days it's for, and what it was for ("High-protein meals"). */
  people?: number;
  days?: number;
  goal?: string;
  /** Daily, weekly, monthly or custom: shown on the list with its dates (from/to). */
  period?: ListPeriod;
  /** Comes back by itself: the next day a fresh copy is made. `dom` keeps a monthly list on its own day (the 31st). */
  repeat?: { every: RepeatEvery; next: string; dom?: number };
  /** The day this copy was made by a repeat. */
  made?: string;
  /** When it was marked completed. */
  completedAt?: number;
  /** Week Plan lists: how ingredients are brought in (kept for every update from the plan). */
  opts?: PlanOpts;
  /** Week Plan lists: ingredients the person left out at review (item keys), never re-added by an update. */
  skip?: string[];
  /** Week Plan lists: planned meals (entry ids) the person chose not to shop for. */
  skipMeals?: string[];
}
/** "Generate from Week Plan" choices. */
export interface PlanOpts { combine: boolean; qty: boolean; staples: boolean; /** How many people the planned meals are cooked for (each planned amount is one person's). */ people?: number }
export const PLAN_OPTS: PlanOpts = { combine: true, qty: true, staples: false };
/** Something at home, optionally with how much there is (then only the rest is bought). */
export interface PantryItem { id: string; name: string; updatedAt: number; qty?: number; unit?: GroceryUnit; /** Use by (YYYY-MM-DD), typed from the pack. */ useBy?: string; /** Cooked food that was left over: the dish it came from, so it can be logged again. */ left?: import('./leftovers').LeftoverFood }
/** Soonest to use first; things without a date after, in the order they were added. */
export const pantryOrder = (p: PantryItem[]): PantryItem[] => [...p].sort((a, b) => (a.useBy ?? '9999').localeCompare(b.useBy ?? '9999'));
/** "Use today", "Use within 2 days", "Past its date"; nothing when it's more than three days away. */
export function useByNote(useBy: string | undefined, today: string): { text: string; past: boolean } | null {
  if (!useBy) return null;
  const d = Math.round((Date.parse(`${useBy}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 864e5);
  return d < 0 ? { text: 'Past its date', past: true } : d === 0 ? { text: 'Use today', past: false } : d === 1 ? { text: 'Use by tomorrow', past: false } : d <= 3 ? { text: `Use within ${d} days`, past: false } : null;
}

export const AISLE_ORDER: Aisle[] = SHELVES;

/** "Tomatoes, red, ripe, raw" → "tomatoes, red". Same key = same ingredient. */
export const itemKey = (name: string, unit: GroceryUnit) => `${clean(name).toLowerCase()}|${unitBase(unit)[0]}`;
const KEEP = /\b(canned|tinned|dried|frozen|smoked|powder|ground|paste|juice|flakes)\b/i;
/** "Tomatoes, red, ripe, canned" → "Tomatoes, red, canned": the form is kept so tinned and fresh aren't added together. */
export const clean = (name: string) => {
  const parts = name.replace(/\s*\([^)]*\)\s*$/, '').split(',').map((x) => x.trim()).filter(Boolean);
  const head = parts.slice(0, 2);
  const form = parts.slice(2).find((x) => KEEP.test(x) && !head.some((h) => KEEP.test(h)));
  return [...head, ...(form ? [form.match(KEEP)![1].toLowerCase()] : [])].join(', ');
};

const uid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `g${Date.now()}${Math.random().toString(36).slice(2, 8)}`);

export function makeItem(name: string, qty: number, unit: GroceryUnit = 'g', extra: Partial<GroceryItem> = {}): GroceryItem {
  const n = clean(name);
  return { id: uid(), name: n.charAt(0).toUpperCase() + n.slice(1), qty: Math.max(0, qty), unit, aisle: aisleOf(n), ...(extra.from?.length === 1 && qty > 0 && { parts: [{ from: extra.from[0], qty }] }), ...extra };
}

/** Two records of what each meal needs, added up (the second converted to the first's unit). */
function addParts(a: GroceryItem['parts'], b: GroceryItem['parts'], f: number): GroceryItem['parts'] {
  if (!b?.length) return a;
  const out = (a ?? []).map((x) => ({ ...x }));
  for (const p of b) { const had = out.find((x) => x.from === p.from); if (had) had.qty += p.qty * f; else out.push({ from: p.from, qty: p.qty * f }); }
  return out;
}
/** "Chicken stew: 300 g, Curry: 200 g", only when the parts really add up to the amount shown (an amount someone typed isn't explained by meals). */
export function workedOut(x: GroceryItem): { from: string; qty: number }[] | null {
  if (!x.parts?.length || x.edited || x.manual) return null;
  const sum = x.parts.reduce((t, p) => t + p.qty, 0);
  return Math.abs(sum - x.qty) <= Math.max(1, x.qty * 0.01) ? x.parts : null;
}

/**
 * Put new needs into a list: the same ingredient (same kind of unit) is added up; different
 * varieties stay separate because their names differ ("red onion" vs "onion").
 */
export function mergeItems(base: GroceryItem[], add: GroceryItem[]): GroceryItem[] {
  const out = base.map((x) => ({ ...x }));
  for (const a of add) {
    const k = itemKey(a.name, a.unit);
    const cur = out.find((x) => itemKey(x.name, x.unit) === k);
    // 500 g + 1 kg of rice = 1.5 kg: amounts are converted to the unit already on the list.
    if (cur) { const f = unitBase(a.unit)[1] / unitBase(cur.unit)[1]; cur.parts = addParts(cur.parts, a.parts, f); cur.qty += a.qty * f; cur.from = [...new Set([...(cur.from ?? []), ...(a.from ?? [])])]; }
    else out.push({ ...a });
  }
  return out;
}

/**
 * A list made from the planner, brought up to date with the current plan. Items the person
 * added, bought or marked at home are never removed; an automatic item disappears only when
 * no planned meal needs it any more.
 */
export function refreshFromNeeds(list: GroceryItem[], needs: GroceryItem[], key: (x: GroceryItem) => string = (x) => itemKey(x.name, x.unit)): GroceryItem[] {
  const needed = new Map(needs.map((n) => [key(n), n]));
  const out: GroceryItem[] = [];
  for (const x of list) {
    const k = key(x);
    const n = needed.get(k);
    // Your own items, and amounts you changed, stay exactly as you set them (and aren't added twice).
    if (x.manual || x.edited) { out.push(n && !x.manual ? { ...x, from: n.from, parts: n.parts } : x); needed.delete(k); continue; }
    if (n) { out.push({ ...x, qty: x.bought ? Math.max(x.qty, n.qty) : n.qty, from: n.from, parts: n.parts }); needed.delete(k); continue; }
    if (x.bought || x.atHome) out.push(x);
  }
  for (const n of needed.values()) out.push(n);
  return out;
}

/**
 * Mark items the person keeps at home (pantry) so they aren't bought again. When the pantry says
 * how much there is (same unit) and it isn't enough, the item stays on the list for the rest only.
 */
export function applyPantry(items: GroceryItem[], pantry: PantryItem[]): GroceryItem[] {
  // "Onions" in the pantry covers "Onions, raw"; "Onions, red" in the pantry only covers red onions.
  const main = (n: string) => clean(n).split(',')[0].trim().toLowerCase();
  pantry = pantry.filter((p) => !p.left); // leftover chicken stew isn't chicken to cook with
  const find = (x: GroceryItem) => pantry.find((p) => clean(p.name).toLowerCase() === clean(x.name).toLowerCase()) ?? pantry.find((p) => clean(p.name).toLowerCase() === main(x.name));
  return items.map((x) => {
    const p = find(x);
    if (!p) return x.pantryQty != null ? { ...x, pantryQty: undefined } : x;
    const [pu, pf] = unitBase(p.unit ?? 'g'), [xu, xf] = unitBase(x.unit);
    // 1 kg of rice at home covers 500 g on the list; 300 g leaves 200 g to buy.
    if (p.qty != null && p.qty > 0 && pu === xu) { const have = (p.qty * pf) / xf; return have >= x.qty ? { ...x, atHome: true, pantryQty: undefined } : { ...x, atHome: false, pantryQty: have }; }
    return { ...x, atHome: true, pantryQty: undefined };
  });
}

/** What's left to buy of an item (the pantry amount taken off). */
export const toBuy = (x: Pick<GroceryItem, 'qty' | 'pantryQty'>) => Math.max(0, x.qty - (x.pantryQty ?? 0));

/** Typical weight of one item (USDA standard portions), for "about 6 tomatoes". */
const EACH: [RegExp, number, string][] = [
  [/^garlic\b(?!.*powder)/i, 3, 'clove'], [/^(tomato|tomatoes)\b(?!.*(paste|canned|sauce|puree|dried|juice))/i, 123, 'medium'], [/^(onion|onions)\b(?!.*powder)/i, 110, 'medium'],
  [/^(peppers?, (sweet|bell)|bell peppers?|sweet peppers?)/i, 119, ''], [/^(peppers?, hot|scotch bonnet|habanero|chill?i(es)?, (red|green|hot))/i, 10, ''], [/^carrots?\b/i, 61, 'medium'],
  [/^potato(es)?\b(?!.*(chips|crisps|flakes))/i, 213, 'medium'], [/^sweet potato/i, 130, 'medium'], [/^eggs?\b(?!.*(noodle|powder))/i, 50, 'large'], [/^bananas?\b/i, 118, 'medium'],
  [/^apples?\b(?!.*(juice|sauce))/i, 182, 'medium'], [/^oranges?\b(?!.*juice)/i, 131, ''], [/^lemons?\b(?!.*juice)/i, 58, ''], [/^limes?\b(?!.*juice)/i, 67, ''],
  [/^avocados?\b/i, 201, ''], [/^cucumbers?\b/i, 301, ''], [/^plantains?\b/i, 179, ''], [/^(courgettes?|zucchini)\b/i, 196, ''], [/^(eggplant|aubergine)/i, 458, ''],
  [/^mangoe?s?\b/i, 207, ''], [/^shallots?\b/i, 40, ''], [/^(spring onions?|scallions?|onions, (young|spring))/i, 15, ''], [/stock cubes?|bouillon cubes?/i, 10, 'cube'],
];
/** What one of it weighs in grams, for foods sold by the piece. */
export const eachWeight = (name: string): number | null => EACH.find(([re]) => re.test(clean(name)))?.[1] ?? null;
/** Grams in a teaspoon of common spices and seasonings. */
const TSP: [RegExp, number][] = [
  [/\bsalt\b/i, 6], [/\bsugar\b/i, 4.2], [/black pepper|pepper, black|white pepper/i, 2.3], [/curry powder/i, 2], [/paprika/i, 2.3], [/cumin/i, 2.1], [/turmeric/i, 3],
  [/thyme|oregano|basil|rosemary|mixed herbs|parsley, dried|sage|tarragon|dill/i, 1], [/cinnamon/i, 2.6], [/chill?i (powder|flakes)|cayenne/i, 2.7], [/ginger, ground|ground ginger|ginger powder/i, 1.8],
  [/garlic powder/i, 3.1], [/onion powder/i, 2.4], [/nutmeg/i, 2.2], [/baking powder/i, 4.6], [/baking soda|bicarbonate/i, 4.6], [/garam masala|spice|seasoning/i, 2],
];
const frac = (n: number) => { const w = Math.floor(n), r = n - w; const f = r >= 0.875 ? 1 : r >= 0.625 ? 0.75 : r >= 0.375 ? 0.5 : r >= 0.125 ? 0.25 : 0; const t = w + f; const whole = Math.floor(t); const part = t - whole; return `${whole || ''}${part === 0.25 ? '¼' : part === 0.5 ? '½' : part === 0.75 ? '¾' : ''}` || '¼'; };

/**
 * An everyday amount next to the exact one, when it helps in a shop: "about 6 medium", "3 cloves",
 * "1½ tsp", "2 tbsp" (oil). Null when grams are already the natural way to buy it.
 */
export function everyday(x: Pick<GroceryItem, 'name' | 'qty' | 'unit' | 'aisle'> & { pantryQty?: number }): string | null {
  const q = toBuy(x);
  if (x.unit !== 'g' || q <= 0) return null;
  const n = clean(x.name);
  const each = EACH.find(([re]) => re.test(n));
  if (each) { const c = Math.max(1, Math.round(q / each[1])); return `about ${c}${each[2] ? ` ${each[2]}${c > 1 && each[2] === 'clove' ? 's' : c > 1 && each[2] === 'cube' ? 's' : ''}` : ''}`; }
  const tsp = TSP.find(([re]) => re.test(n));
  if (tsp && q < 60) { const t = q / tsp[1]; return t >= 3 ? `about ${frac(t / 3)} tbsp` : `about ${frac(t)} tsp`; }
  if (/\boil\b|\bghee\b/i.test(n)) { const ml = q / 0.92; return ml < 45 ? `about ${frac(ml / 15)} tbsp` : `about ${Math.round(ml / 10) * 10} ml`; }
  return null;
}

/**
 * Where an item came from, in words: "Meal Planner – Jollof rice · Mon dinner", "Recipe – Chicken
 * stir-fry", "Nutivili food database", "Added by you". All sources are listed when several meals need it.
 */
export function sourcesOf(x: GroceryItem, l: Pick<GroceryList, 'source'>): string[] {
  const kind = l.source === 'planner' ? 'Meal Planner' : 'Recipe';
  const out = (x.from ?? []).map((f) => `${kind} – ${f}`);
  if (x.note) out.push(`For: ${x.note}`);
  else if (x.manual || !out.length) out.push(x.via === 'db' ? 'Nutivili food database' : x.via === 'ai' ? 'AI suggestion' : 'Added by you');
  return out;
}

/** A fresh, active copy of a saved list to shop from again (the original stays as it was). */
export function reuseList(l: GroceryList): GroceryList {
  return newList(l.name, l.source, l.items.map((x) => ({ ...x, id: uid(), bought: false })), { madeFrom: l.madeFrom, meals: l.meals, people: l.people, days: l.days, goal: l.goal, period: l.period });
}

export type RepeatEvery = 'week' | 'fortnight' | 'month';
export const REPEAT_LABEL: Record<RepeatEvery, string> = { week: 'Every week', fortnight: 'Every 2 weeks', month: 'Every month' };
/** The repeat after this one. A monthly list on the 31st comes on the last day of shorter months, then on the 31st again. */
export function repeatAfter(r: NonNullable<GroceryList['repeat']>): string {
  if (r.every !== 'month') return addDays(r.next, r.every === 'week' ? 7 : 14);
  const d = fromKey(r.next), y = d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear(), m = (d.getMonth() + 1) % 12;
  const day = Math.min(r.dom ?? d.getDate(), new Date(y, m + 1, 0).getDate());
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
/**
 * Lists whose repeat day has come: a fresh copy of each, with nothing ticked, and the old one without its repeat.
 * Days missed while the app was closed make one copy, not several. The copy's id comes from the list and the day, so
 * two phones that both make it end up with one list.
 */
export function dueRepeats(lists: GroceryList[], today: string, pantry: PantryItem[]): { fresh: GroceryList[]; old: GroceryList[] } {
  const fresh: GroceryList[] = [], old: GroceryList[] = [];
  for (const l of lists) {
    if (!l.repeat || l.repeat.next > today || l.status === 'archived') continue;
    let on = l.repeat.next, next = repeatAfter(l.repeat);
    while (next <= today) { on = next; next = repeatAfter({ ...l.repeat, next: on }); }
    const id = `${l.id.split('~')[0]}~${on}`;
    if (!lists.some((x) => x.id === id)) {
      // What was at home last time may be used up: only the pantry says what's there now.
      const items = applyPantry(l.items.map((x) => ({ ...x, id: uid(), bought: false, atHome: false, pantryQty: undefined })), pantry);
      fresh.push({ ...reuseList(l), id, items, made: today, repeat: { ...l.repeat, next }, ...(l.period && l.period !== 'custom' && { ...periodRange(l.period, on) }) });
    }
    old.push({ ...l, repeat: undefined });
  }
  return { fresh, old };
}

/** What a pack costs for 100 g, 100 ml or one piece, so sizes can be compared. Null without a price or a size. */
export function packCost(p: Pick<Pack, 'amount' | 'qty' | 'unit'>): { each: number; per: string; base: GroceryUnit } | null {
  const [base, f] = unitBase(p.unit);
  if (!(p.amount > 0) || !(p.qty > 0)) return null;
  const big = base === 'g' || base === 'ml';
  return { each: (p.amount / (p.qty * f)) * (big ? 100 : 1), per: big ? `100 ${base}` : `1 ${unitWord(base, 1)}`, base };
}
/** The cheapest pack for its size. Only packs measured the same way are compared; a tie has no winner. */
export function bestPack(packs: Pack[]): { id: string; saves: number } | null {
  const all = packs.map((p) => ({ p, c: packCost(p) })).filter((x): x is { p: Pack; c: NonNullable<ReturnType<typeof packCost>> } => !!x.c);
  if (all.length < 2 || all.some((x) => x.c.base !== all[0].c.base || x.p.cur !== all[0].p.cur)) return null;
  const [a, b] = all.sort((x, y) => x.c.each - y.c.each);
  return b.c.each - a.c.each < 0.0005 ? null : { id: a.p.id, saves: Math.round((1 - a.c.each / b.c.each) * 100) };
}
/** The item's price taken from a pack, when the item is measured the same way. */
export function priceFromPack(x: Pick<GroceryItem, 'unit'>, p: Pack): GroceryItem['price'] | null {
  const [a, af] = unitBase(p.unit), [b, bf] = unitBase(x.unit);
  return a === b && p.qty > 0 && p.amount > 0 ? { amount: p.amount, qty: (p.qty * af) / bf, cur: p.cur, at: Date.now() } : null;
}

/** Ingredients for some servings of a measured recipe (amounts scaled from the whole recipe). */
export function recipeNeeds(name: string, ingredients: { name: string; grams: number }[], servingGrams: number, servings: number, yieldGrams?: number, label = name): GroceryItem[] {
  const whole = yieldGrams || ingredients.reduce((a, i) => a + i.grams, 0) || 1;
  const f = (servingGrams * servings) / whole;
  return mergeItems([], ingredients.map((i) => makeItem(i.name, i.grams * f, 'g', { from: [label] })));
}

export function grouped(items: GroceryItem[]): { aisle: Aisle; items: GroceryItem[] }[] {
  const by = new Map<Aisle, GroceryItem[]>();
  // Lists saved before the shelves were split are sorted onto the new shelves by name.
  for (const x of items) { const a = AISLE_ORDER.includes(x.aisle) ? x.aisle : aisleOf(x.name); by.set(a, [...(by.get(a) ?? []), { ...x, aisle: a }]); }
  return AISLE_ORDER.filter((a) => by.has(a)).map((a) => ({ aisle: a, items: by.get(a)!.sort((p, q) => p.name.localeCompare(q.name)) }));
}

/** What the amount still to buy costs at the person's own price. Null without a price in this currency. */
export function lineCost(x: Pick<GroceryItem, 'qty' | 'pantryQty' | 'price'>, cur: string): number | null {
  const p = x.price;
  if (!p || p.cur !== cur) return null;
  return p.qty > 0 && x.qty > 0 ? (p.amount * toBuy(x)) / p.qty : p.amount;
}
/**
 * The same items by what they're for. Each item appears once: one that several meals share goes under
 * "For several meals" (its own line lists them all).
 */
export function groupedByMeal(items: GroceryItem[]): { title: string; items: GroceryItem[] }[] {
  const by = new Map<string, GroceryItem[]>();
  const SHARED = 'For several meals', REST = 'Everything else';
  for (const x of items) {
    const k = (x.from?.length ?? 0) > 1 ? SHARED : x.from?.[0] ?? x.note?.trim() ?? '';
    const t = k ? k.charAt(0).toUpperCase() + k.slice(1) : REST;
    by.set(t, [...(by.get(t) ?? []), x]);
  }
  const last = (t: string) => (t === REST ? 2 : t === SHARED ? 1 : 0);
  return [...by].map(([title, list]) => ({ title, items: list })).sort((a, b) => last(a.title) - last(b.title));
}

/** Which list item a new one would be added to (same ingredient, same kind of unit). */
export const sameItem = (items: GroceryItem[], x: GroceryItem) => items.find((y) => itemKey(y.name, y.unit) === itemKey(x.name, x.unit));

export const fmtQty = (x: Pick<GroceryItem, 'qty' | 'unit'>) => {
  // No amount (a Week Plan list made without quantities, or none given): just the name is shown.
  if (!(x.qty > 0)) return '';
  const r = (n: number, d = 4) => Math.round(n * d) / d;
  if (x.unit === 'pcs') return `${r(x.qty, 10)}`;
  if (x.unit === 'g' || x.unit === 'ml') return x.qty >= 1000 ? `${Math.round(x.qty / 100) / 10} ${x.unit === 'g' ? 'kg' : 'L'}` : `${Math.max(1, Math.round(x.qty))} ${x.unit}`;
  if (x.unit === 'kg' || x.unit === 'L') return `${r(x.qty, 100)} ${x.unit}`;
  if (x.unit === 'dozen' || x.unit === 'tsp' || x.unit === 'tbsp') return `${r(x.qty)} ${x.unit}`;
  return `${r(x.qty)} ${x.qty === 1 ? UNIT_LABEL[x.unit].replace(/ches$/, 'ch').replace(/s$/, '') : UNIT_LABEL[x.unit]}`;
};

/** "Weekly · 7 – 13 Dec" (or just the dates for lists made before periods). */
export function periodText(l: Pick<GroceryList, 'period' | 'from' | 'to'>): string | null {
  if (!l.from || !l.to) return l.period ? PERIOD_LABEL[l.period] : null;
  const f = (d: string) => fromKey(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const dates = l.from === l.to ? f(l.from) : `${f(l.from)} – ${f(l.to)}`;
  return l.period && l.period !== 'custom' ? `${PERIOD_LABEL[l.period]} · ${dates}` : dates;
}

/** Items the person buys often (from all their lists), for quick suggestions when adding. */
export function frequentItems(lists: GroceryList[], limit = 12): string[] {
  const n = new Map<string, { name: string; c: number }>();
  for (const l of lists) for (const x of l.items) { const k = clean(x.name).toLowerCase(); const cur = n.get(k); n.set(k, { name: x.name, c: (cur?.c ?? 0) + 1 }); }
  return [...n.values()].sort((a, b) => b.c - a.c || a.name.localeCompare(b.name)).slice(0, limit).map((x) => x.name);
}

/** Items to buy again: the newest things from the person's lists, then what they buy most often. Leaves out what's already on `current`. */
export function buyAgain(lists: GroceryList[], current?: GroceryList, limit = 8): string[] {
  const seen = new Set((current?.items ?? []).map((x) => clean(x.name).toLowerCase()));
  const newest = [...lists].filter((l) => l.id !== current?.id).sort((a, b) => b.updatedAt - a.updatedAt).flatMap((l) => l.items.map((x) => x.name));
  const out: string[] = [];
  const take = (names: string[], max: number) => { for (const n of names) { const k = clean(n).toLowerCase(); if (out.length >= max) return; if (!seen.has(k)) { seen.add(k); out.push(n); } } };
  const often = frequentItems(lists, 50);
  take(newest, Math.ceil(limit * 0.6)); take(often, limit); take(newest, limit);
  return out;
}

/** A copy of a list under a new name, with nothing ticked (shop from it again, or change it). */
export function copyList(l: GroceryList, name = `${l.name} (copy)`): GroceryList {
  return newList(name, l.source, l.items.map((x) => ({ ...x, id: uid(), bought: false })), { madeFrom: l.madeFrom, meals: l.meals, people: l.people, days: l.days, goal: l.goal, period: l.period, from: l.from, to: l.to });
}

export const outstanding = (l: GroceryList) => l.items.filter((x) => !x.bought && !x.atHome).length;
export const purchased = (l: GroceryList) => l.items.filter((x) => x.bought).length;

export function newList(name: string, source: GrocerySource, items: GroceryItem[], extra: Partial<GroceryList> = {}): GroceryList {
  const now = Date.now();
  return { id: uid(), name: name.trim() || 'Shopping list', createdAt: now, updatedAt: now, source, status: 'active', items, ...extra };
}

/** Plain text for sharing (WhatsApp, Notes…). */
export function listText(l: GroceryList): string {
  return [`${l.name}`, ...grouped(l.items.filter((x) => !x.atHome)).map((g) => `\n${g.aisle}\n${g.items.map((x) => `${x.bought ? '☑' : '☐'} ${x.name}${x.brand ? ` (${x.brand})` : ''} — ${fmtQty({ qty: toBuy(x), unit: x.unit })}${everyday(x) ? ` (${everyday(x)})` : ''}`).join('\n')}`)].join('\n');
}

/** What the planned (not yet eaten, not skipped) meals need, ingredient by ingredient. */
export function needsFromPlanned(entries: import('./types.js').LogEntry[], custom: import('./types.js').CustomFood[], people = 1): GroceryItem[] {
  let out: GroceryItem[] = [];
  for (const e of entries) {
    if (!e.planned || e.skipped) continue;
    // "Chicken stew · Mon dinner": which planned meal needs it.
    const label = `${clean(e.food.name).split(',')[0]} · ${fromKey(e.date).toLocaleDateString('en-GB', { weekday: 'short' })} ${e.meal.startsWith('m-') ? 'meal' : e.meal.replace(/\d$/, '')}`;
    for (const g of groceryList([e], custom)) for (const x of g.items) if (!isTapWater(x.name)) out = mergeItems(out, [makeItem(x.name, x.grams * Math.max(1, people), 'g', { from: [label] })]);
  }
  return out;
}

/** Key for a Week Plan item: per ingredient, or per ingredient and meal when duplicates aren't combined. */
export const planKey = (opts: PlanOpts = PLAN_OPTS) => (x: GroceryItem) => `${itemKey(x.name, x.unit)}${opts.combine ? '' : `|${(x.from?.[0] ?? '').toLowerCase()}`}`;

/**
 * "Generate from Week Plan": the ingredients for the planned meals, with the person's choices:
 * duplicates combined (or one line per meal), amounts included (or names only), pantry staples
 * left out, and anything they rejected at review never added again.
 */
export function planNeeds(planned: import('./types.js').LogEntry[], custom: import('./types.js').CustomFood[], opts: PlanOpts = PLAN_OPTS, skip: string[] = [], staples?: string[], skipMeals: string[] = []): GroceryItem[] {
  const key = planKey(opts);
  const meals = planned.filter((e) => !skipMeals.includes(e.id));
  const items = opts.combine ? needsFromPlanned(meals, custom, opts.people) : meals.flatMap((e) => needsFromPlanned([e], custom, opts.people));
  const no = new Set(skip);
  return items
    .filter((x) => !(opts.staples && isStaple(x.name, staples)))
    .map((x) => (opts.qty ? x : { ...x, qty: 0 }))
    .filter((x) => !no.has(key(x)));
}

/**
 * "Add to grocery list" from anywhere (recipe, food, coach): goes into the newest active list
 * that isn't tied to the planner, or a new one. The caller passes the store's current state.
 */
export function addToActiveList(st: { groceryLists: GroceryList[]; pantry: PantryItem[]; saveGroceryList: (l: GroceryList) => void }, items: GroceryItem[], label: string, listId?: string | 'new'): GroceryList {
  const cur = listId === 'new' ? undefined : listId ? st.groceryLists.find((l) => l.id === listId) : st.groceryLists.find((l) => l.status === 'active' && l.source !== 'planner');
  const l = cur
    ? { ...cur, items: applyPantry(mergeItems(cur.items, items), st.pantry), madeFrom: [...new Set([...(cur.madeFrom ?? []), label])] }
    : newList('Shopping list', 'recipes', applyPantry(items, st.pantry), { madeFrom: [label] });
  st.saveGroceryList(l);
  return l;
}

/**
 * What changed in the Week Plan since a list was made: ingredients now needed that aren't on it,
 * amounts that changed, and automatic items no planned meal needs any more. Your own items, edited
 * amounts and anything bought or at home are never in "no longer needed".
 */
export function planDiff(items: GroceryItem[], needs: GroceryItem[], key: (x: GroceryItem) => string = (x) => itemKey(x.name, x.unit)) {
  const need = new Map(needs.map((n) => [key(n), n]));
  const have = new Map(items.map((x) => [key(x), x]));
  const added = needs.filter((n) => !have.has(key(n)));
  const changed = items.filter((x) => !x.manual && !x.edited && need.has(key(x)) && Math.abs(need.get(key(x))!.qty - x.qty) > 0.5).map((x) => ({ item: x, qty: need.get(key(x))!.qty, from: need.get(key(x))!.from, parts: need.get(key(x))!.parts }));
  const removed = items.filter((x) => !x.manual && !x.edited && !x.bought && !x.atHome && !need.has(key(x)));
  return { added, changed, removed, count: added.length + changed.length + removed.length };
}
export type PlanDiff = ReturnType<typeof planDiff>;

/**
 * Apply the changes the person accepted. Additions they turn down are remembered (not offered again),
 * changes they turn down keep their amount, and items they keep stay on the list. Ticks are kept.
 */
export function applyDiff(l: GroceryList, d: PlanDiff, off: Set<string>, key: (x: GroceryItem) => string = (x) => itemKey(x.name, x.unit)): GroceryList {
  const changed = new Map(d.changed.filter((c) => !off.has(c.item.id)).map((c) => [c.item.id, c]));
  const keepChanged = new Set(d.changed.filter((c) => off.has(c.item.id)).map((c) => c.item.id));
  const drop = new Set(d.removed.filter((x) => !off.has(x.id)).map((x) => x.id));
  const keepRemoved = new Set(d.removed.filter((x) => off.has(x.id)).map((x) => x.id));
  const items = l.items
    .filter((x) => !drop.has(x.id))
    .map((x) => (changed.has(x.id) ? { ...x, qty: x.bought ? Math.max(x.qty, changed.get(x.id)!.qty) : changed.get(x.id)!.qty, from: changed.get(x.id)!.from, parts: changed.get(x.id)!.parts } : keepChanged.has(x.id) || keepRemoved.has(x.id) ? { ...x, edited: true } : x));
  const add = d.added.filter((x) => !off.has(x.id));
  const declined = d.added.filter((x) => off.has(x.id)).map(key);
  return { ...l, items: [...items, ...add], skip: [...new Set([...(l.skip ?? []), ...declined])] };
}
