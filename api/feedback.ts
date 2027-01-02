/**
 * POST /api/feedback
 *  - { items: [{ aiName, localName?, cuisine?, chosenFoodId, chosenName, rank, kind }] }
 *    Which database entry a signed-in person chose for an AI-recognised food. Stored for
 *    review and used to put the right record first next time (api/_lib/popular.ts).
 *    Needs a signed-in account (x-user-token), so it can't be spammed anonymously.
 *  - { type: 'food-report', foodId, name, what, now, should, note }
 *    Something wrong with a food. Waits for the owner (api/_lib/foodReports.ts).
 *  - { type: 'error', message, stack?, path? }
 *    An app crash report. Written to the server log (Vercel → Logs), never stored with
 *    anything about the person.
 */
import { createClient } from '@supabase/supabase-js';
import { json } from './_lib/premium.js';
import { logCrash } from './_lib/aiErrors.js';
import { admin, supabaseServiceKey, supabaseUrl, userFromToken } from './_lib/accounts.js';

interface Item { aiName: string; localName?: string; cuisine?: string; chosenFoodId: string; chosenName: string; rank: number; kind: 'item' | 'ingredient' }

const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : null);

// Best-effort limit per server instance: 30 requests a minute per address.
const hits = new Map<string, { n: number; t: number }>();
function limited(request: Request): boolean {
  const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || now - h.t > 60_000) { hits.set(ip, { n: 1, t: now }); if (hits.size > 5000) hits.clear(); return false; }
  h.n++;
  return h.n > 30;
}
/** Food reports: 10 an hour from one address, so nobody can fill the owner's list on their own. */
const reports = new Map<string, number[]>();
function tooManyReports(request: Request, now = Date.now()): boolean {
  const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  const recent = (reports.get(ip) ?? []).filter((t) => now - t < 3600e3);
  if (recent.length >= 10) return true;
  if (reports.size > 5000) reports.clear();
  reports.set(ip, [...recent, now]);
  return false;
}

export { OPTIONS } from './_lib/phoneApp.js';
/** GET → the food corrections the owner has approved, for every app. Nothing about who reported them. */
export async function GET(): Promise<Response> {
  const db = admin();
  if (!db) return json({ fixes: {} });
  try {
    const { fixes } = await import('./_lib/foodReports.js');
    return new Response(JSON.stringify({ fixes: await fixes(db) }), { headers: { 'content-type': 'application/json', 'cache-control': 'public, s-maxage=300, stale-while-revalidate=3600' } });
  } catch { return json({ error: 'Not available right now.' }, 503); }
}

export async function POST(request: Request): Promise<Response> {
  if (limited(request)) return json({ error: 'Too many requests.' }, 429);
  const body = (await request.json().catch(() => null)) as { items?: Item[]; type?: string; message?: unknown; stack?: unknown; path?: unknown; topic?: unknown; text?: unknown } | null;

  // A message for the team (feedback or a missing-food request): logged, and stored when signed in.
  if (body?.type === 'message') {
    const b = body as { topic?: unknown; text?: unknown; path?: unknown };
    const topic = b.topic === 'food-request' ? 'food-request' : 'feedback';
    const text = clip(b.text, 1000)?.trim();
    if (!text) return json({ error: 'Empty message.' }, 400);
    console.log(`[${topic}]`, JSON.stringify({ text, path: clip(b.path, 100) }));
    const user = await userFromToken(request.headers.get('x-user-token'));
    const url = supabaseUrl(), key = supabaseServiceKey();
    if (user && url && key) {
      const db = createClient(url, key, { auth: { persistSession: false } });
      await db.from('recognition_feedback').insert({ ai_name: topic.toUpperCase(), chosen_food_id: topic, chosen_name: text.slice(0, 1000), candidate_rank: -1, kind: 'item' });
    }
    return json({ ok: true });
  }

  // Onboarding progress: which step a signed-in person reached (the owner sees the drop-off).
  if (body?.type === 'event') {
    const b = body as { name?: unknown; step?: unknown };
    const step = clip(b.step, 40);
    const user = await userFromToken(request.headers.get('x-user-token'));
    const url = supabaseUrl(), key = supabaseServiceKey();
    if (b.name === 'onboarding' && step && /^[\w-]+$/.test(step) && user && url && key) {
      const db = createClient(url, key, { auth: { persistSession: false } });
      await db.from('recognition_feedback').insert({ ai_name: 'ONBOARDING', chosen_food_id: step, chosen_name: user.id, candidate_rank: -1, kind: 'item' });
    }
    return json({ ok: true });
  }

  // A food with something wrong in it. No account needed: nothing changes until the owner has checked it.
  if (body?.type === 'food-report') {
    const { addReport, readReport } = await import('./_lib/foodReports.js');
    const r = readReport(body as Record<string, unknown>), db = admin();
    if (!r) return json({ error: 'Pick what’s wrong, and check the numbers are for 100 g.' }, 400);
    if (!db) return json({ error: 'Reports can’t be sent right now.' }, 503);
    if (tooManyReports(request)) return json({ error: 'That’s a lot of reports at once. Please try again in an hour.' }, 429);
    const done = await addReport(db, r);
    return done === 'ok' ? json({ ok: true }) : json({ error: done === 'busy' ? 'We have a lot of reports to check right now. Please try again in a few days.' : 'That didn’t send. Try again.' }, done === 'busy' ? 429 : 500);
  }

  if (body?.type === 'error') {
    console.error('[app-error]', JSON.stringify({ message: clip(body.message, 300), path: clip(body.path, 100), stack: clip(body.stack, 1500) }));
    // Only the first part of the page's address: the rest can name a person or a post.
    await logCrash(clip(body.message, 300) ?? 'Error', /^\/[a-z-]{0,24}/.exec(clip(body.path, 100) ?? '')?.[0] ?? '/');
    return json({ ok: true });
  }

  const items = Array.isArray(body?.items) ? body!.items.slice(0, 20) : [];
  if (!items.length) return json({ error: 'Nothing to record.' }, 400);
  const url = supabaseUrl();
  const key = supabaseServiceKey();
  if (!url || !key) return json({ stored: 0 });
  const user = await userFromToken(request.headers.get('x-user-token'));
  if (!user) return json({ error: 'Sign in first.', signIn: true }, 401);
  const rows = items
    .map((i) => ({
      ai_name: clip(i.aiName, 80), local_name: clip(i.localName, 80), cuisine: clip(i.cuisine, 40),
      chosen_food_id: clip(i.chosenFoodId, 60), chosen_name: clip(i.chosenName, 200),
      candidate_rank: Number.isInteger(i.rank) ? Math.max(-1, Math.min(20, i.rank)) : -1,
      kind: i.kind === 'ingredient' ? 'ingredient' : 'item',
    }))
    .filter((r) => r.ai_name && r.chosen_food_id);
  const db = createClient(url, key, { auth: { persistSession: false } });
  const { error } = await db.from('recognition_feedback').insert(rows);
  if (error) console.error('[feedback] insert failed:', error.message);
  return error ? json({ error: 'Could not store feedback.' }, 500) : json({ stored: rows.length });
}
