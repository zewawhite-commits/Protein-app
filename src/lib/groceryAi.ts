/**
 * Optional AI help for grocery lists (shared by api/plan.ts). Two jobs:
 *  - "Describe what you need": a suggested list for the person's diet, household, days and budget.
 *  - "Organise my list": sort what they're buying into shelves, tidy names and amounts, and suggest
 *    anything obviously missing.
 * Nothing is added by itself: the app shows every suggestion to accept, change or reject first.
 * No prices, costs or currencies: "budget" only steers towards cheaper everyday staples.
 */
import type Anthropic from '@anthropic-ai/sdk';
import { CHAT_MODEL } from './coach.js';
import { AI_TASTE } from './tastes.js';
import type { CoachContext } from './coach.js';

export const AI_SHELVES = ['Fruits', 'Vegetables', 'Meat', 'Fish and seafood', 'Dairy', 'Grains', 'Herbs and spices', 'Pantry', 'Snacks', 'Beverages', 'Other'] as const;
/** What the person wants the list to help with (AI grocery assistant). */
export const AI_GOALS = { balanced: 'Balanced eating', protein: 'Higher protein', fibre: 'More fibre', weight: 'Weight management', own: 'My own preferences' } as const;
export type AiGoal = keyof typeof AI_GOALS;
export const AI_UNITS = ['g', 'kg', 'ml', 'L', 'pcs', 'dozen', 'tsp', 'tbsp', 'cup', 'pack', 'tin', 'jar', 'bottle', 'bag', 'bunch'] as const;

export interface GroceryAiItem { name: string; qty: number; unit: (typeof AI_UNITS)[number]; shelf: (typeof AI_SHELVES)[number]; why: string; onList: boolean }
export interface GroceryAiResult { title: string; meals: string[]; items: GroceryAiItem[]; notes: string[] }
export interface GroceryAiAsk {
  request: string; people?: number; days?: number;
  /** The person's own words, e.g. "£40" or "about 50 dollars" (never assumed, never a default currency). */
  budget?: string;
  goal?: AiGoal; diet?: string[];
  /** Foods they dislike or want left out. */
  exclude?: string; current?: string[];
}

const SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    meals: { type: 'array', items: { type: 'string' } },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' }, qty: { type: 'number' },
          unit: { type: 'string', enum: [...AI_UNITS] }, shelf: { type: 'string', enum: [...AI_SHELVES] },
          why: { type: 'string' }, onList: { type: 'boolean' },
        },
        required: ['name', 'qty', 'unit', 'shelf', 'why', 'onList'],
        additionalProperties: false,
      },
    },
    notes: { type: 'array', items: { type: 'string' } },
  },
  required: ['title', 'meals', 'items', 'notes'],
  additionalProperties: false,
} as const;

const SYSTEM = `You help someone write a grocery shopping list inside Nutivili AI, a nutrition app used worldwide.
- Nutivili has no alcohol: never include alcoholic drinks or alcohol as an ingredient.
- ${AI_TASTE}
- Follow what they asked for. Don't assume what they want to eat: build the list from their description, goal and preferences, not a generic list.
- Never write prices, costs or any currency in the list or notes. If they give a budget, keep the list within it by choosing cheaper everyday staples (dried beans and lentils, eggs, oats, rice, seasonal or frozen vegetables, tinned fish, whole chickens) and sensible amounts; still never state a price.
- Respect their diet strictly and never include anything they avoid or are allergic to (check what dishes and sauces contain).
- Use foods sold in ordinary shops in their country plus the cuisines they enjoy; don't default to one region unless asked.
- Each item is one real ingredient or product ("Chicken thighs", "Brown rice", "Spinach"), never a vague group ("vegetables", "seasoning", "protein").
- Amounts are what to buy for the whole household and number of days, in the unit people buy it in: g/kg for loose and packaged food, ml/L for liquids, pcs for things bought by the piece (eggs, onions, bananas), or pack/tin/jar/bottle/bag/bunch.
- "shelf": the shop section it belongs in. Pantry covers dried and tinned goods, beans and lentils, seeds, spices and herbs, oils, sauces and condiments; Snacks covers nuts, crisps, biscuits and bars; Dairy covers eggs and plant milks. "why": a few words on what it's for ("Breakfast oats", "Tuesday's curry"). Don't state nutrient values.
- "meals": the meals the list is for, one dish each, written "Breakfast: Overnight oats" (Breakfast, Brunch, Lunch, Dinner or Snacks, then the dish). Empty if they only listed things to buy. When an ingredient is for several dishes, list it once with the total amount and name them all in "why".
- "notes": up to 3 short, practical shopping tips (no prices, no nutrient numbers).
- "title": a short name for the list.
When they give the items they are already buying ("current"), return every one of those (onList = true) with exactly the same name as given, a sensible amount and its shelf, and add only items that are clearly missing for what they described (onList = false). Never drop or rename something into a different food.`;

export function groceryAiRequest(a: GroceryAiAsk): string {
  return [
    a.request ? `What I need: ${a.request}` : 'Suggest a sensible, varied grocery list for me.',
    a.people ? `Household: ${a.people} ${a.people === 1 ? 'person' : 'people'}.` : '',
    a.days ? `It should last ${a.days} day${a.days === 1 ? '' : 's'}.` : '',
    a.goal && a.goal !== 'own' ? `Goal: ${AI_GOALS[a.goal]}.` : '',
    a.budget ? `My budget (in my own words): ${a.budget}` : '',
    a.diet?.length ? `Diet for this list: ${a.diet.join(', ')}.` : '',
    a.exclude ? `Leave out: ${a.exclude}` : '',
    a.current?.length ? `Already on my list (current): ${a.current.join('; ')}` : '',
  ].filter(Boolean).join('\n');
}

export async function groceryWithClient(client: Anthropic, context: CoachContext, ask: GroceryAiAsk, contextText: (c: CoachContext) => string): Promise<GroceryAiResult> {
  const response = await client.beta.messages.create({
    model: CHAT_MODEL,
    max_tokens: 8000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA as unknown as Record<string, unknown> } },
    system: [
      { type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } },
      { type: 'text', text: contextText(context) },
    ],
    messages: [{ role: 'user', content: groceryAiRequest(ask) }],
  });
  if (response.stop_reason === 'refusal') throw new Error('No suggestions for that request.');
  const text = response.content.find((b) => b.type === 'text');
  if (!text || text.type !== 'text') throw new Error('No list returned.');
  return sanitizeGroceryAi(JSON.parse(text.text));
}

const MEAL_ORDER = ['Breakfast', 'Brunch', 'Lunch', 'Dinner', 'Snacks', 'Meals'] as const;
/** "Lunch: Bean bowls" → the dish alone. */
export const dishName = (meal: string) => meal.replace(/^(breakfast|brunch|lunch|dinner|snacks?)\s*[:–-]\s*/i, '').trim();
/** The meals a list is for, under Breakfast, Brunch, Lunch, Dinner and Snacks (or Meals when not said). */
export function mealGroups(meals: string[]): { meal: string; dishes: string[] }[] {
  const by = new Map<string, string[]>();
  for (const m of meals) {
    const slot = m.match(/^(breakfast|brunch|lunch|dinner|snacks?)\s*[:–-]/i)?.[1].toLowerCase();
    const key = !slot ? 'Meals' : slot.startsWith('snack') ? 'Snacks' : slot[0].toUpperCase() + slot.slice(1);
    const dish = dishName(m);
    const list = by.get(key) ?? [];
    if (dish && !list.includes(dish)) list.push(dish);
    by.set(key, list);
  }
  return MEAL_ORDER.filter((k) => by.get(k)?.length).map((k) => ({ meal: k, dishes: by.get(k)! }));
}

const MONEY = /[$€£¥₦₹₩₱]|\b(usd|eur|gbp|ngn|naira|dollars?|pounds?|euros?|price[sd]?|cost(s|ing)?|cheap(er|est)? at)\b/i;
export function sanitizeGroceryAi(raw: unknown): GroceryAiResult {
  const r = (raw ?? {}) as Partial<GroceryAiResult>;
  const seen = new Map<string, GroceryAiItem>();
  const items = (Array.isArray(r.items) ? r.items : []).slice(0, 80).map((i) => ({
    name: String(i?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60),
    qty: Number.isFinite(i?.qty) && i.qty > 0 && i.qty < 100000 ? Math.round(i.qty * 100) / 100 : 1,
    unit: (AI_UNITS as readonly string[]).includes(i?.unit) ? i.unit : 'pcs',
    shelf: (AI_SHELVES as readonly string[]).includes(i?.shelf) ? i.shelf : 'Other',
    why: MONEY.test(String(i?.why ?? '')) ? '' : String(i?.why ?? '').slice(0, 60),
    onList: !!i?.onList,
  })).filter((i) => {
    if (!i.name) return false;
    const first = seen.get(i.name.toLowerCase());
    if (!first) { seen.set(i.name.toLowerCase(), i); return true; }
    // The same item twice (for two dishes): one line with both amounts, when the unit is the same.
    if (first.unit === i.unit) first.qty = Math.round((first.qty + i.qty) * 100) / 100;
    if (i.why && !first.why.toLowerCase().includes(i.why.toLowerCase())) first.why = [first.why, i.why].filter(Boolean).join(', ');
    return false;
  });
  return {
    title: String(r.title ?? 'My grocery list').slice(0, 60) || 'My grocery list',
    meals: (Array.isArray(r.meals) ? r.meals : []).map((m) => String(m).slice(0, 60)).filter(Boolean).slice(0, 21),
    items,
    notes: (Array.isArray(r.notes) ? r.notes : []).map((t) => String(t).slice(0, 160)).filter((t) => t && !MONEY.test(t)).slice(0, 3),
  };
}
