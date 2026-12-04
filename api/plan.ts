/**
 * POST /api/plan { context, request?, current?, only? } → DayPlan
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

export async function POST(request: Request): Promise<Response> {
  if (!process.env.ANTHROPIC_API_KEY) return json({ error: 'Plans aren’t switched on yet.' }, 501);
  const body = (await request.json().catch(() => null)) as { context?: unknown; request?: unknown; current?: unknown; only?: unknown } | null;
  const current = body?.current ? sanitizePlan(body.current) : null;
  const only = current && Number.isInteger(body?.only) && (body!.only as number) >= 0 && (body!.only as number) < current.meals.length ? (body!.only as number) : undefined;
  let ask = typeof body?.request === 'string' ? body.request.trim().slice(0, 500) : '';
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
    return json({ ...r, allergens: found(r) });
  } catch (e) {
    await logAiError('plan', e);
    if (e instanceof Anthropic.RateLimitError) return refundOnError(g, json({ error: 'Busy — try again in a moment.' }, 429));
    if (e instanceof Anthropic.APIError) console.error('[ai]', e.status, e.message);
    if (e instanceof Anthropic.APIError) return refundOnError(g, json({ error: busyMessage(e) }, 502));
    console.error('[plan]', (e as Error)?.message ?? e);
    return refundOnError(g, json({ error: (e as Error).message || 'Could not make a plan.' }, 500));
  }
}
