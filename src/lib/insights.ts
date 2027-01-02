/**
 * Plain-language insights from the person's own log: which nutrients are often short,
 * and habits that are easy to act on. Pure functions so they can be tested.
 * Everything here is general information from US FDA daily values, not medical advice.
 */
import { realNames } from './recordTags';
import { EXTRA_KEYS, NUTRIENTS, type ExtraKey } from './nutrients';
import { reference, type Person } from './references';
import type { Food, LogEntry, Profile } from './types';
import { startMeasure } from './units';

const DAY = 864e5;
const keyOf = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const back = (today: string, n: number) => keyOf(new Date(`${today}T12:00:00`).getTime() - n * DAY);

type GapKey = ExtraKey | 'fiber';
export interface Gap { key: GapKey; label: string; unit: string; avg: number; dv: number; pct: number }

/** At least this share of what was eaten (by weight) must list a nutrient before we say anything about it. */
const KNOWN_ENOUGH = 0.6;

/**
 * Nutrients that average under 70% of the daily value over the last week's logged days (needs 3+ days).
 * One that most of the logged foods don't list is `unknown`, never "0%": no figure isn't the same as none eaten.
 */
export function nutrientGaps(entries: LogEntry[], today: string, days = 7, /** For their own daily amounts by age and sex. */ person?: Partial<Person> | null): { gaps: Gap[]; loggedDays: number; unknown: number; checked: number } {
  const from = back(today, days - 1);
  const eaten = entries.filter((e) => !e.planned && e.date >= from && e.date <= today);
  const dates = new Set(eaten.map((e) => e.date));
  if (dates.size < 3) return { gaps: [], loggedDays: dates.size, unknown: 0, checked: 0 };
  const keys: GapKey[] = ['fiber', ...EXTRA_KEYS.filter((k) => NUTRIENTS[k].dv && !NUTRIENTS[k].limit)];
  const gaps: Gap[] = [];
  const grams = eaten.reduce((a, e) => a + e.grams, 0) || 1;
  let unknown = 0;
  for (const k of keys) {
    const val = (e: LogEntry) => (k === 'fiber' ? e.food.per100.fiber : e.food.per100[k]);
    if (eaten.reduce((a, e) => a + (val(e) != null ? e.grams : 0), 0) / grams < KNOWN_ENOUGH) { unknown++; continue; }
    const total = eaten.reduce((a, e) => a + ((val(e) ?? 0) * e.grams) / 100, 0);
    const avg = total / dates.size;
    const dv = k === 'fiber' ? 28 : reference(k, person).amount ?? NUTRIENTS[k].dv!;
    const pct = Math.round((avg / dv) * 100);
    if (pct < 70) gaps.push({ key: k, label: k === 'fiber' ? 'Fibre' : NUTRIENTS[k].label, unit: k === 'fiber' ? 'g' : NUTRIENTS[k].unit, avg, dv, pct });
  }
  return { gaps: gaps.sort((a, b) => a.pct - b.pct).slice(0, 3), loggedDays: dates.size, unknown, checked: keys.length - unknown };
}

/** Everyday foods that give the most of a nutrient in the amount people eat, so a teaspoon of spice never leads (the caller filters diet and allergies). */
export function foodsRichIn(key: GapKey, pool: Food[], n = 3): Food[] {
  const per100 = (f: Food) => (key === 'fiber' ? f.per100.fiber : f.per100[key]) ?? 0;
  const worth = new Map(pool.filter((f) => per100(f) > 0).map((f) => [f, (per100(f) * Math.min(250, startMeasure(f).grams)) / 100]));
  const v = (f: Food) => worth.get(f) ?? 0;
  const useful = 0.2 * (key === 'fiber' ? 28 : NUTRIENTS[key].dv ?? Infinity);
  const plainFood = (f: Food) => f.source !== 'recipe' && v(f) >= useful;
  const seen = new Set<string>();
  return pool
    .filter((f) => v(f) > 0 && !/supplement|fortified cereal|powder|dry mix|isolate|spice|seasoning|masala$|herbes/i.test(f.name))
    // Plain everyday foods with a useful amount come before dishes; very salty foods aren't suggested.
    .filter((f) => ((f.per100.sodium ?? 0) * Math.min(250, startMeasure(f).grams)) / 100 < 600)
    .sort((a, b) => Number(plainFood(b)) - Number(plainFood(a)) || v(b) - v(a))
    .filter((f) => { const b = f.name.split(',')[0].toLowerCase(); if (seen.has(b)) return false; seen.add(b); return true; })
    .slice(0, n);
}

export interface Pattern { title: string; body: string }

/** Habits from the last two weeks that are worth knowing, only when the data clearly shows them. */
export function eatingPatterns(entries: LogEntry[], today: string, proteinGoal: number, profile?: Pick<Profile, 'name'> | null): Pattern[] {
  void profile;
  const from = back(today, 13);
  const eaten = entries.filter((e) => !e.planned && e.date >= from && e.date <= today);
  const byDay = new Map<string, LogEntry[]>();
  for (const e of eaten) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
  const days = [...byDay.keys()].filter((d) => d !== today); // today isn't finished yet
  if (days.length < 4) return [];
  const prot = (l: LogEntry[]) => l.reduce((a, e) => a + (e.food.per100.protein * e.grams) / 100, 0);
  const kcal = (l: LogEntry[]) => l.reduce((a, e) => a + ((e.food.per100.kcal ?? 0) * e.grams) / 100, 0);
  const out: Pattern[] = [];

  // Protein goal hit rate.
  if (proteinGoal > 0) {
    const hit = days.filter((d) => prot(byDay.get(d)!) >= proteinGoal).length;
    out.push({ title: `Protein goal: ${hit} of ${days.length} days`, body: hit / days.length >= 0.7 ? 'You’re reaching it most days. Keep doing what’s working.' : `On the other days you averaged ${Math.round(days.filter((d) => prot(byDay.get(d)!) < proteinGoal).reduce((a, d) => a + prot(byDay.get(d)!), 0) / Math.max(1, days.length - hit))} g. One protein-rich snack would usually close the gap.` });
  }

  // When protein is eaten.
  const all = days.flatMap((d) => byDay.get(d)!);
  const total = prot(all);
  const breakfast = prot(all.filter((e) => e.meal === 'breakfast'));
  if (total > 0 && all.some((e) => e.meal === 'breakfast') && breakfast / total < 0.15 && proteinGoal > 0) {
    out.push({ title: 'Light on protein at breakfast', body: `Only ${Math.round((breakfast / total) * 100)}% of your protein comes at breakfast. Adding some in the morning (eggs, yogurt, beans, leftovers) makes the daily goal easier and keeps you fuller.` });
  }

  // Weekends vs weekdays.
  const weekend = days.filter((d) => [0, 6].includes(new Date(`${d}T12:00:00`).getDay()));
  const weekday = days.filter((d) => !weekend.includes(d));
  if (weekend.length >= 2 && weekday.length >= 3) {
    const we = weekend.reduce((a, d) => a + kcal(byDay.get(d)!), 0) / weekend.length;
    const wd = weekday.reduce((a, d) => a + kcal(byDay.get(d)!), 0) / weekday.length;
    if (Math.abs(we - wd) >= 300) {
      out.push({ title: we > wd ? 'Weekends run higher' : 'Weekdays run higher', body: `You eat about ${Math.round(Math.abs(we - wd) / 50) * 50} kcal more on ${we > wd ? 'weekends' : 'weekdays'}. That’s normal — just worth knowing if your progress stalls.` });
    }
  }

  // Main protein sources.
  const bySource = new Map<string, number>();
  for (const e of all) { const n = e.food.name.split(',')[0].split(' (')[0]; bySource.set(n, (bySource.get(n) ?? 0) + (e.food.per100.protein * e.grams) / 100); }
  const top = [...bySource.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).filter(([, g]) => g > 0);
  if (top.length >= 2) out.push({ title: 'Where your protein comes from', body: `${top.map(([n]) => n).join(', ')} give you ${Math.round((top.reduce((a, [, g]) => a + g, 0) / total) * 100)}% of your protein.` });

  return out.slice(0, 4);
}

/** Nutrients plant-based eaters are usually told to watch, averaged over the last 7 logged days. */
export const PLANT_WATCH = ['fiber', 'iron', 'calcium', 'zinc', 'vitD', 'vitB12'] as const;
export interface PlantNutrient { key: (typeof PLANT_WATCH)[number] | 'protein'; label: string; unit: string; avg: number; target: number; pct: number; known: number }
export function plantNutrients(entries: LogEntry[], today: string, proteinGoal: number, days = 7, person?: Partial<Person> | null): { items: PlantNutrient[]; loggedDays: number } {
  const from = back(today, days - 1);
  const eaten = entries.filter((e) => !e.planned && e.date >= from && e.date <= today);
  const dates = new Set(eaten.map((e) => e.date));
  if (dates.size < 3) return { items: [], loggedDays: dates.size };
  const grams = eaten.reduce((a, e) => a + e.grams, 0) || 1;
  const row = (key: PlantNutrient['key'], label: string, unit: string, target: number): PlantNutrient => {
    const val = (e: LogEntry) => (key === 'protein' ? e.food.per100.protein : key === 'fiber' ? e.food.per100.fiber : e.food.per100[key]);
    const total = eaten.reduce((a, e) => a + ((val(e) ?? 0) * e.grams) / 100, 0);
    const known = eaten.reduce((a, e) => a + (val(e) != null ? e.grams : 0), 0) / grams;
    const avg = total / dates.size;
    return { key, label, unit, avg, target, pct: Math.round((avg / target) * 100), known };
  };
  return {
    items: [row('protein', 'Protein', 'g', proteinGoal || 50), row('fiber', 'Fibre', 'g', 28), ...(['iron', 'calcium', 'zinc', 'vitD', 'vitB12'] as const).map((k) => row(k, NUTRIENTS[k].label, NUTRIENTS[k].unit, reference(k, person).amount ?? NUTRIENTS[k].dv!))],
    loggedDays: dates.size,
  };
}

/** Different plant foods eaten (whole foods and the plant ingredients of dishes), for the diversity tracker. */
const NOT_A_PLANT = /\b(salt|sugar|water|oil|vinegar|baking|yeast|stock|broth|syrup|sweetener|cornstarch|starch|gelatin|spices?|seasoning|flavou?ring|coffee|tea|beverage|soft drink|soda|juice drink|candy|candies|margarine|shortening|flour)\b/i;
const ANIMAL = /\b(beef|chicken|pork|lamb|mutton|goat|turkey|duck|fish|salmon|tuna|shrimp|prawn|crab|egg|eggs|milk|cheese|yogh?urt|butter|cream|ghee|honey|bacon|ham|sausage|meat|liver|tripe|veal|cod|sardine|mackerel|tilapia|catfish|anchov)/i;
const plantName = (n: string) => {
  const base = n.replace(/\[[^\]]*\]/g, '').split(/[,(]/)[0].trim().toLowerCase().replace(/^(raw|fresh|frozen|dried|canned|cooked) /, '');
  if (base.length < 3 || NOT_A_PLANT.test(base) || ANIMAL.test(base)) return null;
  return base.replace(/ies$/, 'y').replace(/(oes)$/, 'o').replace(/([^s])s$/, '$1'); // berries → berry, tomatoes → tomato, beans → bean
};
export function plantsEaten(entries: LogEntry[]): Set<string> {
  const out = new Set<string>();
  for (const e of entries) {
    if (e.planned) continue;
    const note = realNames(e.food.sourceNote ?? '');
    const recipe = (e.food as { recipe?: { ingredients: { name: string }[] } }).recipe;
    const parts = recipe ? recipe.ingredients.map((i) => i.name) : /standard recipe/i.test(note) ? note.split(':').slice(1).join(':').split(';').map((s) => s.replace(/^\s*[\d.]+\s*g\s*/, '')) : [e.food.name];
    for (const p of parts) { const n = plantName(p); if (n) out.add(n); }
  }
  return out;
}
export function plantDiversity(entries: LogEntry[], today: string): { week: string[]; month: number; lastWeek: number; newThisWeek: string[] } {
  const inRange = (a: number, b: number) => entries.filter((e) => e.date >= back(today, b) && e.date <= back(today, a));
  const week = plantsEaten(inRange(0, 6));
  const before = plantsEaten(entries.filter((e) => e.date < back(today, 6)));
  return { week: [...week].sort(), month: plantsEaten(inRange(0, 29)).size, lastWeek: plantsEaten(inRange(7, 13)).size, newThisWeek: [...week].filter((p) => !before.has(p)).sort() };
}
