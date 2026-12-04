/**
 * Grocery lists: saved, named shopping lists built from the meal planner, recipes, a meal
 * plan, or added by hand from the food database. Every ingredient is its own item (never
 * "vegetables" or "seasoning"), duplicates of the same ingredient in the same kind of unit
 * are added together, and things already at home (the pantry) are marked, not bought twice.
 * Shopping never touches the food diary.
 */
import { aisleOf, groceryList, type Aisle } from './mealPlan.js';

export type GroceryUnit = 'g' | 'ml' | 'pcs';
export interface GroceryItem {
  id: string;
  name: string;
  qty: number;
  unit: GroceryUnit;
  aisle: Aisle;
  bought?: boolean;
  /** Already at home: not needed this time. */
  atHome?: boolean;
  /** Added by the person (kept when the list updates itself). */
  manual?: boolean;
  /** Which planned meals or recipes need it (names, for "why is this here?"). */
  from?: string[];
}
export type GrocerySource = 'planner' | 'recipes' | 'plan' | 'manual' | 'coach';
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
}
export interface PantryItem { id: string; name: string; updatedAt: number }

export const AISLE_ORDER: Aisle[] = ['Fruit & veg', 'Meat & fish', 'Dairy & eggs', 'Grains, bread & pasta', 'Beans, nuts & seeds', 'Oils, sauces & spices', 'Other'];

/** "Tomatoes, red, ripe, raw" → "tomatoes, red". Same key = same ingredient. */
export const itemKey = (name: string, unit: GroceryUnit) => `${clean(name).toLowerCase()}|${unit}`;
export const clean = (name: string) => name.replace(/\s*\([^)]*\)\s*$/, '').split(',').slice(0, 2).join(',').trim();

const uid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `g${Date.now()}${Math.random().toString(36).slice(2, 8)}`);

export function makeItem(name: string, qty: number, unit: GroceryUnit = 'g', extra: Partial<GroceryItem> = {}): GroceryItem {
  const n = clean(name);
  return { id: uid(), name: n.charAt(0).toUpperCase() + n.slice(1), qty: Math.max(0, qty), unit, aisle: aisleOf(n), ...extra };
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
    if (cur) { cur.qty += a.qty; cur.from = [...new Set([...(cur.from ?? []), ...(a.from ?? [])])]; }
    else out.push({ ...a });
  }
  return out;
}

/**
 * A list made from the planner, brought up to date with the current plan. Items the person
 * added, bought or marked at home are never removed; an automatic item disappears only when
 * no planned meal needs it any more.
 */
export function refreshFromNeeds(list: GroceryItem[], needs: GroceryItem[]): GroceryItem[] {
  const needed = new Map(needs.map((n) => [itemKey(n.name, n.unit), n]));
  const out: GroceryItem[] = [];
  for (const x of list) {
    const k = itemKey(x.name, x.unit);
    const n = needed.get(k);
    if (x.manual) { out.push(x); continue; }
    if (n) { out.push({ ...x, qty: x.bought ? Math.max(x.qty, n.qty) : n.qty, from: n.from }); needed.delete(k); continue; }
    if (x.bought || x.atHome) out.push(x);
  }
  for (const n of needed.values()) out.push(n);
  return out;
}

/** Mark items the person keeps at home (pantry) so they aren't bought again. */
export function applyPantry(items: GroceryItem[], pantry: PantryItem[]): GroceryItem[] {
  // "Onions" in the pantry covers "Onions, raw"; "Onions, red" in the pantry only covers red onions.
  const have = new Set(pantry.map((p) => clean(p.name).toLowerCase()));
  const main = (n: string) => clean(n).split(',')[0].trim().toLowerCase();
  return items.map((x) => (have.has(clean(x.name).toLowerCase()) || have.has(main(x.name)) ? { ...x, atHome: true } : x));
}

export function grouped(items: GroceryItem[]): { aisle: Aisle; items: GroceryItem[] }[] {
  const by = new Map<Aisle, GroceryItem[]>();
  for (const x of items) by.set(x.aisle, [...(by.get(x.aisle) ?? []), x]);
  return AISLE_ORDER.filter((a) => by.has(a)).map((a) => ({ aisle: a, items: by.get(a)!.sort((p, q) => p.name.localeCompare(q.name)) }));
}

export const fmtQty = (x: Pick<GroceryItem, 'qty' | 'unit'>) =>
  x.unit === 'pcs' ? `${Math.round(x.qty * 10) / 10}` : x.qty >= 1000 ? `${Math.round(x.qty / 100) / 10} ${x.unit === 'g' ? 'kg' : 'L'}` : `${Math.max(1, Math.round(x.qty))} ${x.unit}`;

export const outstanding = (l: GroceryList) => l.items.filter((x) => !x.bought && !x.atHome).length;

export function newList(name: string, source: GrocerySource, items: GroceryItem[], extra: Partial<GroceryList> = {}): GroceryList {
  const now = Date.now();
  return { id: uid(), name: name.trim() || 'Shopping list', createdAt: now, updatedAt: now, source, status: 'active', items, ...extra };
}

/** Plain text for sharing (WhatsApp, Notes…). */
export function listText(l: GroceryList): string {
  return [`${l.name}`, ...grouped(l.items.filter((x) => !x.atHome)).map((g) => `\n${g.aisle}\n${g.items.map((x) => `${x.bought ? '☑' : '☐'} ${x.name} — ${fmtQty(x)}`).join('\n')}`)].join('\n');
}

/** What the planned (not yet eaten, not skipped) meals need, ingredient by ingredient. */
export function needsFromPlanned(entries: import('./types.js').LogEntry[], custom: import('./types.js').CustomFood[]): GroceryItem[] {
  let out: GroceryItem[] = [];
  for (const e of entries) {
    if (!e.planned || e.skipped) continue;
    const label = clean(e.food.name);
    for (const g of groceryList([e], custom)) for (const x of g.items) out = mergeItems(out, [makeItem(x.name, x.grams, 'g', { from: [label] })]);
  }
  return out;
}

/**
 * "Add to grocery list" from anywhere (recipe, food, coach): goes into the newest active list
 * that isn't tied to the planner, or a new one. The caller passes the store's current state.
 */
export function addToActiveList(st: { groceryLists: GroceryList[]; pantry: PantryItem[]; saveGroceryList: (l: GroceryList) => void }, items: GroceryItem[], label: string): GroceryList {
  const cur = st.groceryLists.find((l) => l.status === 'active' && l.source !== 'planner');
  const l = cur
    ? { ...cur, items: applyPantry(mergeItems(cur.items, items), st.pantry), madeFrom: [...new Set([...(cur.madeFrom ?? []), label])] }
    : newList('Shopping list', 'recipes', applyPantry(items, st.pantry), { madeFrom: [label] });
  st.saveGroceryList(l);
  return l;
}
