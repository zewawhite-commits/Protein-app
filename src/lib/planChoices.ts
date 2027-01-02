/** What someone can ask of a meal plan besides their profile, and the checks the app makes on the finished day. */
import { estimate, officialPrice } from './shopPrices';
import type { DayPlan, PlanItem } from './plan';
import type { ExtraKey } from './nutrients';

export type FocusKey = 'fiber' | ExtraKey;
export const FOCUS: [FocusKey, string][] = [['fiber', 'Fibre'], ['iron', 'Iron'], ['calcium', 'Calcium'], ['magnesium', 'Magnesium'], ['potassium', 'Potassium'], ['zinc', 'Zinc'], ['vitC', 'Vitamin C'], ['vitD', 'Vitamin D'], ['vitB12', 'Vitamin B12'], ['folate', 'Folate']];
/** The most time someone wants to spend on one meal. */
export const MINUTES = [10, 20, 30] as const;
/** Good everyday sources, so the AI and the person mean the same foods. */
const RICH: Partial<Record<FocusKey, string>> = {
  fiber: 'beans, lentils, whole grains, vegetables, fruit with skin, nuts and seeds', iron: 'red meat, lentils, beans, tofu and dark greens, with vitamin C foods alongside', calcium: 'dairy or fortified plant milk, canned fish with bones, tofu and greens',
  magnesium: 'pumpkin seeds, nuts, beans, whole grains and spinach', potassium: 'potatoes, beans, bananas, yogurt and leafy greens', zinc: 'meat, shellfish, beans, seeds and nuts', vitC: 'citrus, peppers, kiwi, berries and broccoli',
  vitD: 'oily fish, eggs and fortified milk', vitB12: 'fish, meat, eggs, dairy or fortified foods', folate: 'leafy greens, beans, lentils and avocado',
};
/** The person's choices in words for the AI. */
export function planAsk(ask: string, o: { budget?: string; focus?: FocusKey[]; minutes?: number; notAgain?: string[]; pantry?: string[] }): string {
  return [
    ask.trim(),
    o.focus?.length ? `Make it rich in ${o.focus.map((k) => `${FOCUS.find(([x]) => x === k)?.[1].toLowerCase()} (${RICH[k]})`).join('; ')}, within my diet and avoid list` : '',
    o.minutes ? `No meal may take more than ${o.minutes} minutes to make` : '',
    o.budget?.trim() ? `My budget (in my own words): ${o.budget.trim()}. Keep the plan within it by choosing cheaper everyday staples; don't write prices or currencies` : '',
    o.pantry?.length ? `I already have these at home, soonest to go off first, so build meals around them where they fit my diet and avoid list: ${o.pantry.slice(0, 15).map((n) => n.slice(0, 30)).join(', ')}` : '',
    o.notAgain?.length ? `I already have these meals on other days, so choose different dishes and different main ingredients: ${o.notAgain.slice(0, 16).join(', ')}` : '',
  ].filter(Boolean).join('. ').slice(0, 1100);
}

const key = (t: string) => t.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\b(with|and|the|a|of)\b/g, ' ').replace(/\s+/g, ' ').trim();
/** The same dish planned on more than one day: the days that repeat it, by position. Breakfasts often repeat on purpose. */
export function repeats(days: DayPlan[]): { title: string; days: number[] }[] {
  const seen = new Map<string, { title: string; days: number[] }>();
  days.forEach((d, i) => { for (const m of d.meals) { if (m.meal === 'breakfast' || m.meal === 'snack') continue; const k = key(m.title), h = seen.get(k); if (!h) seen.set(k, { title: m.title, days: [i] }); else if (!h.days.includes(i)) h.days.push(i); } });
  return [...seen.values()].filter((x) => x.days.length > 1);
}

/** Plans weigh food as eaten, shops sell it raw and dry. Yields from USDA food records: rice 2.6×, pasta 2.2×, pulses 2.4×; meat and fish lose about a quarter. */
export function asBought(name: string, grams: number): number {
  if (/\brice\b/i.test(name)) return grams / 2.6;
  if (/\b(pasta|spaghetti|macaroni|penne|noodles?)\b/i.test(name)) return grams / 2.2;
  if (/\b(beans?|lentils?|chickpeas?)\b/i.test(name) && !/\b(green|canned|tinned)\b/i.test(name)) return grams / 2.4;
  if (/\b(chicken|beef|pork|lamb|turkey|fish|salmon|cod|steak)\b/i.test(name)) return grams / 0.75;
  return grams;
}
/** What the day's food costs at the country's published average prices: only the foods that have one. */
export function planCost(items: PlanItem[], code: string): { total: number; priced: number; of: number } {
  const out = { total: 0, priced: 0, of: items.length };
  for (const i of items) {
    const name = i.name.replace(/\b(cooked|boiled|grilled|baked|roast(ed)?|steamed|fried|scrambled|poached|mashed)\b/gi, '').trim(), p = officialPrice(name, code);
    const c = p && estimate({ name, qty: asBought(name, i.grams), unit: 'g' } as never, p);
    if (c != null && c !== undefined && c > 0) { out.total += c; out.priced++; }
  }
  return out;
}
/** "60 a week" → a day's money. Null unless the words say both an amount and for how long. */
export function dailyBudget(text: string): number | null {
  const n = /(\d+(?:[.,]\d+)?)/.exec(text.replace(/(\d),(\d{3})\b/g, '$1$2')), per = /\b(day|daily|week|weekly|month|monthly)\b/i.exec(text);
  if (!n || !per || /[£€₦₵¥₹]/.test(text)) return null; // another currency can't be compared
  const v = Number(n[1].replace(',', '.'));
  return v > 0 ? v / (/^(week)/i.test(per[1]) ? 7 : /^month/i.test(per[1]) ? 30 : 1) : null;
}
