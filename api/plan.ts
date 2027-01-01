/**
 * POST /api/plan { context, request?, current?, only? } → DayPlan
 * POST /api/plan { context, grocery: { request, goal?, people?, days?, budget?, diet?, exclude?, current? } } → suggested
 * grocery list (optional AI help in Grocery; the app shows it for review first). Counted as an AI meal idea.
 * AI eating plan for one day. With `current`, the existing plan is changed instead (from the coach
 * chat, or `only` = one meal to replace); that's a smaller AI job, counted as an AI meal idea (Plus).
 */
export const maxDuration = 60;
import { busyMessage, logAiError } from './_lib/aiErrors.js';
import Anthropic from '@anthropic-ai/sdk';
import { aiClient, refundOnError } from './_lib/metering.js';
import { contextText } from '../src/lib/coach.js';
import { applyEdit, editRequest, planWithClient, sanitizePlan } from '../src/lib/plan.js';
import { json } from './_lib/premium.js';
import { allergensInAll, avoidSet } from '../src/lib/allergens.js';
import { gate } from './_lib/quota.js';
import { cleanContext } from './_lib/context.js';
import { AI_GOALS, groceryWithClient, type AiGoal, type GroceryAiAsk } from '../src/lib/groceryAi.js';

export { OPTIONS } from './_lib/phoneApp.js';
export async function POST(request: Request): Promise<Response> {
  if (!process.env.ANTHROPIC_API_KEY) return json({ error: 'Plans aren’t switched on yet.' }, 501);
  const body = (await request.json().catch(() => null)) as { context?: unknown; request?: unknown; current?: unknown; only?: unknown; grocery?: Record<string, unknown> } | null;
  if (body?.grocery) return grocery(request, body.context, body.grocery);
  const current = body?.current ? sanitizePlan(body.current) : null;
  const only = current && Number.isInteger(body?.only) && (body!.only as number) >= 0 && (body!.only as number) < current.meals.length ? (body!.only as number) : undefined;
  let ask = typeof body?.request === 'string' ? body.request.trim().slice(0, 1200) : '';
  if (current && !current.meals.length) return json({ error: 'That plan is empty.' }, 400);
  if (current && only == null && !ask) return json({ error: 'Say what to change.' }, 400);
  const g = await gate(request, current ? 'ideas' : 'plan');
  if (!g.ok) return json(g.body, g.status);
  if (current) ask = editRequest(current, ask, only);
  try {
    const context = cleanContext(body?.context);
    const avoid = avoidSet({ avoid: context.avoid });
    const found = (r: Awaited<ReturnType<typeof planWithClient>>) => allergensInAll([...r.meals.flatMap((m) => [m.title, ...m.items.map((i) => `${i.name} ${i.localName}`)])], avoid);
    let r = await planWithClient(aiClient('plan', g.who), context, ask, contextText);
    // The prompt asks the AI to respect the avoid list; check it did, and try once more if not.
    if (found(r).length) r = await planWithClient(aiClient('plan', g.who), context, `${ask || ''}\nImportant: it must not contain ${found(r).join(', ').toLowerCase()} — I avoid them.`.trim(), contextText);
    if (current) r = applyEdit(current, r, only);
    return json({ ...r, allergens: found(r), ...(g.who.tier === 'admin' && { costUsd: g.who.spent ?? null }) });
  } catch (e) {
    await logAiError('plan', e);
    if (e instanceof Anthropic.RateLimitError) return refundOnError(g, json({ error: 'Busy — try again in a moment.' }, 429));
    if (e instanceof Anthropic.APIError) console.error('[ai]', e.status, e.message);
    if (e instanceof Anthropic.APIError) return refundOnError(g, json({ error: busyMessage(e) }, 502));
    console.error('[plan]', (e as Error)?.message ?? e);
    return refundOnError(g, json({ error: (e as Error).message || 'Could not make a plan.' }, 500));
  }
}

/** Optional AI help with a grocery list: a suggested list, or the person's own list organised. */
async function grocery(request: Request, rawContext: unknown, g0: Record<string, unknown>): Promise<Response> {
  const str = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  const ask: GroceryAiAsk = {
    request: str(g0.request, 600),
    people: Number.isInteger(g0.people) && (g0.people as number) > 0 && (g0.people as number) <= 20 ? (g0.people as number) : undefined,
    days: Number.isInteger(g0.days) && (g0.days as number) > 0 && (g0.days as number) <= 31 ? (g0.days as number) : undefined,
    budget: str(g0.budget, 60) || undefined,
    goal: typeof g0.goal === 'string' && Object.prototype.hasOwnProperty.call(AI_GOALS, g0.goal) ? (g0.goal as AiGoal) : undefined,
    exclude: str(g0.exclude, 200) || undefined,
    diet: Array.isArray(g0.diet) ? g0.diet.map((d) => str(d, 30)).filter(Boolean).slice(0, 8) : undefined,
    current: Array.isArray(g0.current) ? g0.current.map((d) => str(d, 60)).filter(Boolean).slice(0, 80) : undefined,
  };
  if (!ask.request && !ask.current?.length) return json({ error: 'Say what you need, or add some items first.' }, 400);
  const g = await gate(request, 'ideas');
  if (!g.ok) return json(g.body, g.status);
  try {
    const context = cleanContext(rawContext);
    const avoid = avoidSet({ avoid: context.avoid });
    const r = await groceryWithClient(aiClient('ideas', g.who), context, ask, contextText);
    // Never suggest something they avoid; their own items are kept (they chose them) but flagged.
    const flagged = r.items.filter((i) => allergensInAll([i.name], avoid).length);
    return json({ ...r, items: r.items.filter((i) => i.onList || !flagged.includes(i)), allergens: [...new Set(flagged.flatMap((i) => allergensInAll([i.name], avoid)))] });
  } catch (e) {
    await logAiError('plan', e);
    if (e instanceof Anthropic.RateLimitError) return refundOnError(g, json({ error: 'Busy — try again in a moment.' }, 429));
    if (e instanceof Anthropic.APIError) return refundOnError(g, json({ error: busyMessage(e) }, 502));
    return refundOnError(g, json({ error: (e as Error).message || 'Could not make suggestions.' }, 500));
  }
}
