/**
 * AI eating plan for one day (shared by api/plan.ts). Claude chooses foods and rough
 * portions for the person's goals and tastes; the app matches every item to a database
 * record and calculates all nutrition itself. Portions are suggestions, never logged
 * automatically.
 */
import type Anthropic from '@anthropic-ai/sdk';
import { CHAT_MODEL } from './coach.js';
import { AI_TASTE } from './tastes.js';
import type { CoachContext } from './coach.js';
import { minKcal } from './energy.js';

export interface PlanItem { name: string; localName: string; searchQueries: string[]; grams: number; /** The exact food, when the person picked it themselves. */ foodId?: string }
export interface PlanMeal { meal: 'breakfast' | 'lunch' | 'dinner' | 'snack'; title: string; items: PlanItem[]; /** About how long it takes to make (the AI's estimate). */ minutes?: number; /** Portion the person chose (1 = as planned). */ scale?: number; /** The person swapped this meal themselves. */ mine?: boolean }
export interface DayPlan { title: string; meals: PlanMeal[]; tips: string[]; /** Portions were made bigger so the day reaches this many calories. */ raised?: number }

const ITEM = {
  type: 'object',
  properties: {
    name: { type: 'string' }, localName: { type: 'string' },
    searchQueries: { type: 'array', items: { type: 'string' } }, grams: { type: 'number' },
  },
  required: ['name', 'localName', 'searchQueries', 'grams'],
  additionalProperties: false,
} as const;

const SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    meals: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          meal: { type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snack'] },
          title: { type: 'string' },
          items: { type: 'array', items: ITEM },
          minutes: { type: 'number' },
        },
        required: ['meal', 'title', 'items', 'minutes'],
        additionalProperties: false,
      },
    },
    tips: { type: 'array', items: { type: 'string' } },
  },
  required: ['title', 'meals', 'tips'],
  additionalProperties: false,
} as const;

const SYSTEM = `You plan one day of eating inside Nutivili AI, a nutrition-tracking app.
- Nutivili has no alcohol: never suggest, recommend or include alcoholic drinks or alcohol as an ingredient (no wine, beer or spirits in recipes or plans). If asked about alcohol, answer briefly and neutrally and move on to food.
- ${AI_TASTE}

Make a realistic, enjoyable day (breakfast, lunch, dinner and 1–2 snacks) for this person:
- Aim for their calorie and protein targets and their goals; spread protein across meals.
- Mix cuisines: foods available in their country plus the cuisines they enjoy. Vary it; don't default to one region unless asked.
- Respect their diet strictly and never include anything they avoid or are allergic to (check ingredients of dishes).
- Use everyday, affordable foods and simple dishes; nothing extreme. Never plan below this person's calorie minimum (given below), even when they ask for less: plan to the minimum and say so kindly in a tip. Pregnancy: avoid raw/undercooked fish, meat or eggs, unpasteurised dairy and high-mercury fish.

For each item: "name" (English), "localName" (or ""), "searchQueries" (2–3 food-composition-style queries naming the main ingredient and its form, most specific first, e.g. ["spaghetti bolognese", "spaghetti with meat sauce", "pasta cooked"]), and "grams" = the edible weight as eaten for a sensible portion.
For each meal: "minutes" = a realistic time to make it at home, preparing and cooking together (0 when there is nothing to do). When they give a time limit, keep every meal within it.
Do NOT state any nutrient values — the app calculates them from its database.
"title": a short, friendly name for the day. "tips": 2–3 short practical tips (no numbers about nutrients).`;

/**
 * The fewest calories a planned day may have for this person. In pregnancy and under 18 no deficit is planned,
 * so their own daily target is the minimum.
 */
export function planFloor(c: { sex?: string; pregnant?: boolean; age?: number; targets?: { kcal?: number } }): number {
  const base = minKcal(c.sex), whole = c.pregnant || (!!c.age && c.age < 18);
  return whole && c.targets?.kcal ? Math.max(base, Math.round(c.targets.kcal * 0.95)) : base;
}

/** The most a plan's portions are made bigger. Further off than this, something else is wrong with the plan. */
const MOST = 1.6;
/**
 * The AI gives foods and weights, never calories, so the finished day is added up from our own food records
 * (`kcalOf`, per 100 g). A day below the minimum gets bigger portions. Foods we couldn't match make the sum
 * unsure, so such a day is left alone and the screen says so.
 */
export function raisePlan(plan: DayPlan, floor: number, kcalOf: (item: PlanItem) => number | null | undefined): DayPlan {
  // A day the person changed by hand is left as they made it.
  if (plan.raised || plan.meals.some((m) => m.mine || m.scale)) return plan;
  let total = 0;
  for (const m of plan.meals) for (const i of m.items) { const k = kcalOf(i); if (k == null) return plan; total += (k * i.grams) / 100; }
  if (total <= 0 || total >= floor) return plan;
  const by = floor / total;
  if (by > MOST) return plan;
  return { ...plan, raised: floor, meals: plan.meals.map((m) => ({ ...m, items: m.items.map((i) => ({ ...i, grams: Math.ceil(i.grams * by) })) })) };
}

export async function planWithClient(client: Anthropic, context: CoachContext, request: string, contextText: (c: CoachContext) => string): Promise<DayPlan> {
  const response = await client.beta.messages.create({
    model: CHAT_MODEL,
    max_tokens: 12000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA as unknown as Record<string, unknown> } },
    system: [
      { type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } },
      { type: 'text', text: `${contextText(context)}\nCalorie minimum for a planned day: ${planFloor(context)} kcal.` },
    ],
    messages: [{ role: 'user', content: request || 'Plan my day.' }],
  });
  if (response.stop_reason === 'refusal') throw new Error('No plan available for that request.');
  const text = response.content.find((b) => b.type === 'text');
  if (!text || text.type !== 'text') throw new Error('No plan returned.');
  return sanitizePlan(JSON.parse(text.text));
}

/**
 * The message for changing an existing plan: the whole current day as JSON plus what to change.
 * `only` = one meal (by position) to replace with a different dish; everything else stays the same.
 */
export function editRequest(current: DayPlan, ask: string, only?: number): string {
  const day = JSON.stringify({ title: current.title, meals: current.meals.map((m) => ({ meal: m.meal, title: m.title, items: m.items.map((i) => ({ name: i.name, localName: i.localName, grams: i.grams })) })) });
  const target = only != null && current.meals[only] ? current.meals[only] : null;
  return [
    `This is my current plan for the day: ${day}`,
    target
      ? `Replace only the ${target.meal} "${target.title}" with a different dish of about the same calories and protein${ask ? ` (${ask})` : ''}. Return every other meal exactly as it is.`
      : `Change it like this: ${ask}. Change only what I asked for and return every other meal exactly as it is.`,
    'Return the whole day.',
  ].join('\n');
}

/** Put the AI's answer back into the plan: for a one-meal change, only that meal is taken from it. */
export function applyEdit(current: DayPlan, next: DayPlan, only?: number): DayPlan {
  // Meals the AI gave back unchanged keep the exact food and portion the person picked.
  if (only == null || !current.meals[only]) return next.meals.length ? { ...next, meals: next.meals.map((m) => current.meals.find((c) => c.meal === m.meal && c.title === m.title && c.items.length === m.items.length && c.items.every((x, i) => x.name === m.items[i].name && x.grams === m.items[i].grams)) ?? m) } : current;
  const kind = current.meals[only].meal;
  const same = next.meals.filter((m) => m.meal === kind);
  // Prefer the one that actually changed; the AI returns the others unchanged.
  const pick = same.find((m) => m.title.trim().toLowerCase() !== current.meals[only].title.trim().toLowerCase()) ?? same[0];
  if (!pick) return current;
  return { ...current, meals: current.meals.map((m, i) => (i === only ? pick : m)) };
}

const MEALS = new Set(['breakfast', 'lunch', 'dinner', 'snack']);
export function sanitizePlan(raw: unknown): DayPlan {
  const r = (raw ?? {}) as Partial<DayPlan>;
  const meals = (Array.isArray(r.meals) ? r.meals : []).filter((m) => MEALS.has(m?.meal)).slice(0, 6).map((m) => ({
    meal: m.meal,
    title: String(m.title ?? '').slice(0, 80),
    items: (Array.isArray(m.items) ? m.items : []).slice(0, 6).map((i) => ({
      name: String(i?.name ?? '').slice(0, 60),
      localName: String(i?.localName ?? '').slice(0, 60),
      searchQueries: (Array.isArray(i?.searchQueries) ? i.searchQueries : []).map((q) => String(q).slice(0, 60)).filter(Boolean).slice(0, 3),
      ...(typeof i?.foodId === 'string' && { foodId: i.foodId.slice(0, 80) }),
      grams: Number.isFinite(i?.grams) && i.grams > 0 && i.grams <= 1500 ? Math.round(i.grams) : 100,
    })).filter((i) => i.name),
    ...(Number.isFinite(m.minutes) && m.minutes! >= 0 && m.minutes! <= 600 && { minutes: Math.round(m.minutes!) }),
    ...(Number.isFinite(m.scale) && m.scale! > 0 && m.scale! <= 4 && { scale: m.scale }), ...(m.mine === true && { mine: true }),
  })).filter((m) => m.items.length);
  return {
    title: String(r.title ?? 'Your day').slice(0, 80),
    meals,
    tips: (Array.isArray(r.tips) ? r.tips : []).map((t) => String(t).replace(/\d+(\.\d+)?\s*(g|kcal|%)/gi, '').slice(0, 160)).slice(0, 3),
  };
}

const MEAL_NAMES = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' } as const;

/** "Swap the lunch in my plan for something vegetarian": a request to change a saved meal plan. */
export function wantsPlanEdit(q: string): boolean {
  const t = q.toLowerCase();
  if (!/\b(meal ?plan|my plan|the plan|plan)\b/.test(t)) return false;
  if (/\b(workout|training plan|exercise|routine|gym)\b/.test(t)) return false;
  return /\b(change|swap|replace|remove|add|make|instead|cheaper|vegetarian|vegan|without|less|more|switch|edit|update|lighter|bigger)\b/.test(t);
}

/** What changed between two versions of a day plan, meal by meal. */
export function planChanges(before: DayPlan, after: DayPlan): string[] {
  const out: string[] = [];
  const n = Math.max(before.meals.length, after.meals.length);
  for (let i = 0; i < n; i++) {
    const a = before.meals[i], b = after.meals[i];
    const label = MEAL_NAMES[(b ?? a)!.meal];
    if (a && b && a.title !== b.title) out.push(`${label}: ${a.title} → ${b.title}`);
    else if (!a && b) out.push(`${label}: added ${b.title}`);
    else if (a && !b) out.push(`${label}: removed ${a.title}`);
    else if (a && b && JSON.stringify(a.items) !== JSON.stringify(b.items)) out.push(`${label}: ${b.title} (portions changed)`);
  }
  return out;
}

