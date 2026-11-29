/**
 * Meal planning is separate from logging. A planned meal never counts as eaten. When its time comes the
 * person answers "Did you make it?": yes (and how much they actually ate), made but eating later, or no
 * (ate something else, skipped, or move it to another day). The planned amount is kept after eating, so
 * planned and actual nutrition can be compared. Grocery lists break dishes into their ingredients.
 */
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
  ate: (e: LogEntry, grams: number, today: string): Partial<LogEntry> => ({ planned: false, skipped: false, planGrams: e.planGrams ?? e.grams, grams, date: e.date > today ? today : e.date }),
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

/** Planned meals whose time has come and that haven't been answered yet (for the "Did you make it?" prompt). */
export function dueToConfirm(entries: LogEntry[], today: string, hour: number): LogEntry[] {
  const due: Record<string, number> = { breakfast: 10, lunch: 14, dinner: 20, snack: 16, snack2: 16, snack3: 21, extra: 21 };
  return entries.filter((e) => e.planned && !e.skipped && (e.date < today || (e.date === today && hour >= (due[e.meal] ?? 12))));
}

export type Aisle = 'Fruit & veg' | 'Meat & fish' | 'Dairy & eggs' | 'Grains, bread & pasta' | 'Beans, nuts & seeds' | 'Oils, sauces & spices' | 'Other';
const AISLES: [RegExp, Aisle][] = [
  [/\b(oil|butter|ghee|margarine|salt|pepper(?! ,)|spice|curry powder|paprika|cumin|stock|bouillon|sauce|vinegar|ketchup|mayonnaise|sugar|honey|syrup|herbs?|garlic powder|seasoning|paste)\b/i, 'Oils, sauces & spices'],
  [/\b(beef|chicken|pork|lamb|goat|mutton|turkey|duck|fish|salmon|tuna|cod|tilapia|mackerel|sardine|shrimp|prawn|crab|sausage|bacon|ham|meat|liver)\b/i, 'Meat & fish'],
  [/\b(milk|cheese|yogh?urt|cream|egg|eggs|paneer|kefir)\b/i, 'Dairy & eggs'],
  [/\b(rice|bread|flour|pasta|noodles?|spaghetti|oats?|maize|corn ?meal|semolina|couscous|bulgur|quinoa|tortilla|wheat|barley|millet|teff|cassava flour|garri|gari)\b/i, 'Grains, bread & pasta'],
  [/\b(beans?|lentils?|chickpeas?|peas|peanuts?|groundnuts?|almonds?|cashews?|nuts?|seeds?|tofu|tempeh|egusi)\b/i, 'Beans, nuts & seeds'],
  [/\b(onions?|tomato\w*|peppers?|carrots?|potato\w*|yam|plantains?|bananas?|apples?|spinach|cabbage|lettuce|cucumber|garlic|ginger|lemon|lime|okra|eggplant|aubergine|mushrooms?|avocado|fruit|vegetables?|leaves|greens|kale|broccoli|cassava|celery|chilli|chili|herb|coriander|parsley|squash|pumpkin|mango|orange|berries)\b/i, 'Fruit & veg'],
];
export const aisleOf = (name: string): Aisle => AISLES.find(([re]) => re.test(name))?.[1] ?? 'Other';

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
  const order: Aisle[] = ['Fruit & veg', 'Meat & fish', 'Dairy & eggs', 'Grains, bread & pasta', 'Beans, nuts & seeds', 'Oils, sauces & spices', 'Other'];
  return order.filter((a) => groups.has(a)).map((a) => ({ aisle: a, items: groups.get(a)!.sort((x, y) => x.name.localeCompare(y.name)) }));
}
