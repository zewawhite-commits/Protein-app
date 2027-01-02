/** Oil, butter, sauces, sugar: what a photo, a label or a menu can't show, added by the person with their own amount. */
import { resolve } from './searchOrder';
import { alreadyIn } from './scanMatch';
import { spooned } from './dbServing';
import type { Food } from './types';

export interface ExtraUnit { key: string; label: string; many: string; grams: number }
export interface Extra { id: string; name: string; food: Food; qty: number; unit: ExtraUnit }

/** Everyday add-ons and the official record for each, with what one usual helping is. */
const LIST: [name: string, record: string, unit: string, qty: number][] = [
  ['Cooking oil', 'Vegetable oil, NFS', 'tbsp', 1], ['Olive oil', 'Olive oil', 'tbsp', 1], ['Butter', 'Butter, NFS', 'tsp', 1], ['Mayonnaise', 'Mayonnaise, regular', 'tbsp', 1],
  ['Ketchup', 'Ketchup', 'tbsp', 1], ['Salad dressing', 'Salad dressing, NFS, for salads', 'tbsp', 1], ['Cheese', 'Cheese, NFS', 'slice', 1], ['Sugar', 'Sugar, white, granulated or lump', 'tsp', 1],
  ['Honey', 'Honey', 'tsp', 1], ['Milk', 'Milk, whole', 'tbsp', 2], ['Cream', 'Cream, heavy', 'tbsp', 1], ['Sour cream', 'Sour cream, regular', 'tbsp', 1], ['Gravy', 'Gravy, NFS', 'tbsp', 2],
  ['Barbecue sauce', 'Barbecue sauce', 'tbsp', 1], ['Hot sauce', 'Hot pepper sauce', 'tsp', 1], ['Soy sauce', 'Soy sauce', 'tbsp', 1], ['Peanut butter', 'Peanut butter', 'tbsp', 1], ['Jam', 'Jam', 'tbsp', 1],
  ['Syrup', 'Syrup, NFS', 'tbsp', 1], ['Hummus', 'Hummus, plain', 'tbsp', 1], ['Ghee', 'Ghee, clarified butter', 'tsp', 1], ['Margarine', 'Margarine, NFS', 'tsp', 1], ['Coconut oil', 'Coconut oil', 'tbsp', 1], ['Palm oil', 'Oil, palm', 'tbsp', 1], ['Salt', 'Salt, table', 'tsp', 0.25],
];

const r1 = (n: number) => Math.round(n * 10) / 10;
/** The ways to say how much: spoons and cups from the record's own weights (3 teaspoons = 1 tablespoon, 16 tablespoons = 1 cup), then its servings, then grams. */
export function extraUnits(f: Pick<Food, 'portions'>): ExtraUnit[] {
  const ps = f.portions ?? [], one = (re: RegExp) => ps.find((p) => re.test(p.label) && !/packet|shredded|cubed|diced|melted/i.test(p.label))?.grams;
  const cup = one(/^1 cup\b/i), tbsp = one(/^1 (tbsp|tablespoon)\b/i) ?? (cup && cup / 16), tsp = one(/^1 (tsp|teaspoon)\b/i) ?? (tbsp && tbsp / 3);
  const out: ExtraUnit[] = [];
  if (tsp) out.push({ key: 'tsp', label: 'teaspoon', many: 'teaspoons', grams: tsp });
  if (tbsp ?? tsp) out.push({ key: 'tbsp', label: 'tablespoon', many: 'tablespoons', grams: tbsp ?? tsp! * 3 });
  if (cup) out.push({ key: 'cup', label: 'cup', many: 'cups', grams: cup });
  for (const p of ps) {
    const m = /^1 (.+)$/.exec(p.label);
    if (!m || /^(tbsp|tablespoon|tsp|teaspoon|cup)\b|guideline|melted/i.test(m[1]) || out.length >= 6) continue;
    const label = m[1].replace(/\s*\(typical\)/, '');
    if (!out.some((u) => u.label === label)) out.push({ key: /^slice$/i.test(label) ? 'slice' : label, label, many: /^slice$/i.test(label) ? 'slices' : `× ${label}`, grams: p.grams });
  }
  out.push({ key: 'g', label: 'g', many: 'g', grams: 1 });
  return out;
}

let made: { on: number; list: Extra[] } | null = null;
/** The usual add-ons, ready to pick. Only those whose record is there. `size` is how many foods are loaded, so a fuller list is looked at again. */
export function usualExtras(size: number): Extra[] {
  if (made?.on === size) return made.list;
  const list = LIST.flatMap(([name, rec, unit, qty]) => {
    const food = resolve(`${name}=${rec}`)?.food;
    return food ? [asExtra(food, name, unit, qty)] : [];
  });
  made = { on: size, list };
  return list;
}

/** Any food as an add-on, starting from one of its own servings. */
export function asExtra(food: Food, name: string, unit?: string, qty = 1): Extra {
  const us = extraUnits(food), by = (k: string) => us.find((x) => x.key === k);
  // Spoons for things eaten by the spoon; everything else starts as one whole (an egg, not a slice of it).
  const u = by(unit ?? '') ?? (spooned(food) ? by('tbsp') : undefined) ?? us.find((x) => !['tsp', 'tbsp', 'cup', 'g', 'slice'].includes(x.key)) ?? by('slice') ?? by('cup') ?? us[us.length - 1];
  return { id: food.id, name, food, unit: u, qty: u.key === 'g' && unit !== 'g' ? 100 : qty };
}

export const extraGrams = (e: Extra): number => r1(e.qty * e.unit.grams);
export const extraAmount = (e: Extra): string => {
  const q = ({ 0.25: '¼', 0.5: '½', 0.75: '¾' } as Record<number, string>)[e.qty] ?? String(r1(e.qty));
  return e.unit.key === 'g' ? `${q} g` : `${q} ${e.qty > 1 ? e.unit.many : e.unit.label}`;
};
/** One step up or down: whole spoons, halves and quarters below one, 5 g at a time. Never under the smallest step. */
export const stepExtra = (e: Extra, up: boolean): number => {
  if (e.unit.key === 'g') return up ? Math.floor(e.qty / 5) * 5 + 5 : Math.max(1, Math.ceil(e.qty / 5) * 5 - 5);
  if (up) return e.qty < 1 ? Math.round((e.qty + 0.25) * 4) / 4 : Math.min(50, Math.floor(e.qty * 2) / 2 + 0.5);
  return e.qty <= 1 ? Math.max(0.25, Math.round((e.qty - 0.25) * 4) / 4) : Math.ceil(e.qty * 2) / 2 - 0.5;
};
/** The food whose own record already counts this ("Fried yam" has its oil in it), so nobody adds it twice by mistake. */
export const countedIn = (e: Extra, foods: Food[]): Food | undefined => foods.find((f) => alreadyIn(e.name, f));
