/**
 * The plate being built, kept while the app is open so leaving the screen doesn't lose it. Voice, photo and Coach
 * results, recipes and foods hand their foods over here, so all of them are changed on the same screen (/meal).
 */
import { everydayName, ingredientParts, type PlateItem, type PlateSize } from './plates';
import { splitName } from './foods';
import type { Food, Meal } from './types';

const DRAFT = 'nutivili-plate';
export interface Plate {
  items: PlateItem[]; name: string; cooked: string; dish?: string; size: PlateSize;
  /** How much of the whole plate was eaten (½, 1, 2…). */
  scale?: number;
  /** The ingredients are an estimate, taken from this dish of ours (see estimateParts). */
  like?: string;
  /** The photo these foods were read from. */
  photoId?: string;
}
export const EMPTY: Plate = { items: [], name: '', cooked: '', size: 'regular' };
export function readDraft(): Plate | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT) ?? 'null') as Partial<Plate> | null;
    if (!d || !Array.isArray(d.items) || !d.items.length) return null;
    return { ...EMPTY, ...d, items: d.items.map((i) => ({ ...i, name: i.name ?? splitName(i.food.name).title, unit: i.unit ?? 'g' })) };
  } catch { return null; }
}
export const writeDraft = (d: Plate | null) => { try { if (d) sessionStorage.setItem(DRAFT, JSON.stringify(d)); else sessionStorage.removeItem(DRAFT); } catch { /* storage blocked: still works on this screen */ } };

export interface Handed { food: Food; grams: number; name?: string; ai?: boolean }
/** Puts these foods on a new plate and gives the link that opens it. The same food twice is added together. */
export function handOver(foods: Handed[], to: { name?: string; date?: string; meal?: Meal; plan?: boolean; photoId?: string }): string {
  const items: PlateItem[] = [];
  for (const f of foods) {
    const same = items.find((i) => i.food.id === f.food.id);
    if (same) same.grams += f.grams;
    else items.push({ food: f.food, name: f.name?.replace(/^\p{Ll}/u, (c) => c.toUpperCase()) ?? (f.food.source === 'recipe' || f.food.source === 'custom' ? splitName(f.food.name).title : everydayName(f.food)), grams: f.grams, unit: 'g', touched: true, ...(f.ai && { ai: true }) });
  }
  writeDraft({ ...EMPTY, items, name: to.name ?? '', ...(to.photoId && { photoId: to.photoId }) });
  const q = new URLSearchParams({ new: '1', ...(to.date && { date: to.date }), ...(to.meal && { meal: to.meal }), ...(to.plan && { from: 'planner' }) });
  return `/meal?${q}`;
}
/** Whether a food can be opened down to its ingredients. */
export const canOpen = (food: Food, grams = 100): boolean => { const p = ingredientParts(food, grams); return !!p && !(p.length === 1 && p[0].food.id === food.id); };
