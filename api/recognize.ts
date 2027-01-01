/**
 * Serverless endpoint for photo recognition (Vercel Functions, Web-standard handler).
 * Plan limits are enforced by api/_lib/quota.ts (sign-in required; Free daily / Plus limits).
 * Keeps the Anthropic API key on the server: set ANTHROPIC_API_KEY in the Vercel
 * project's Environment Variables.
 *
 * POST /api/recognize  { image: <base64 JPEG/PNG/WebP>, mediaType: "image/jpeg" }
 *   → { isFood, items: [...], note }
 */
export const maxDuration = 60;
import { busyMessage, logAiError } from './_lib/aiErrors.js';
import Anthropic from '@anthropic-ai/sdk';
import { aiClient, cacheGet, cacheKey, cacheSet, isDuplicate, refundOnError } from './_lib/metering.js';
import { recognizeWithClient, SCAN_VERSION } from '../src/lib/recognition.js';
import { gate, whoIs } from './_lib/quota.js';
import { pageText, safeRecipeUrl } from '../src/lib/recipeImport.js';
import { popularPicks } from './_lib/popular.js';
import { readLabelWithClient } from '../src/lib/label.js';
import { isAlcoholic } from '../src/lib/alcohol.js';
import { webFoodWithClient, type WebFood } from '../src/lib/webFood.js';

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

export { OPTIONS } from './_lib/phoneApp.js';
export async function POST(request: Request): Promise<Response> {
  let scansLeft: number | undefined;
  if (!process.env.ANTHROPIC_API_KEY) return json({ error: 'Recognition is not configured on this server.' }, 501);
  let body: { image?: string; mediaType?: string; text?: string; label?: boolean; menu?: boolean; menuUrl?: string; web?: unknown; country?: unknown; leftovers?: unknown; followup?: { items?: unknown; text?: unknown } } | null;
  body = (await request.json().catch(() => null)) as typeof body;
  if (!body || typeof body !== 'object') return json({ error: 'Invalid JSON body.' }, 400);
  if (typeof body.web === 'string') return webFood(request, body.web, body.country);
  // A follow-up about a meal already scanned ("no oil", "it was 2 eggs"): the AI corrects the whole list from text (no photo).
  const followup = body.followup && typeof body.followup.text === 'string' && body.followup.text.trim() && Array.isArray(body.followup.items)
    ? `This meal was identified from a photo as: ${(body.followup.items as unknown[]).slice(0, 14).map((x) => String(x).slice(0, 100)).join('; ')}. The person says: "${body.followup.text.trim().slice(0, 300)}". Return the full corrected list of everything in the meal, with weights, applying what they said and keeping everything else as it was.`
    : null;
  if (followup) { body.text = followup; body.image = undefined; body.menu = false; body.label = false; body.menuUrl = undefined; body.leftovers = undefined; }
  // The exact same photo or text from this account recently: the saved answer, free (no AI call, not counted).
  const sameAs = `${body.mediaType ?? ''}|${body.image ?? ''}|${body.text ?? ''}|${body.menuUrl ?? ''}|${body.label ? 1 : 0}|${body.menu ? 1 : 0}|${JSON.stringify(body.leftovers ?? null)}`;
  const me = (await whoIs(request)).user;
  const ck = me ? cacheKey(me.id, 'scan', `v${SCAN_VERSION}|${sameAs}`) : null;
  if (ck) { const saved = await cacheGet<Record<string, unknown>>(ck); if (saved) return json({ ...saved, cached: true }, 200); }
  // Restaurant menus are a Plus feature with their own allowance; plate and label photos are AI scans.
  const g = await gate(request, followup ? 'followup' : (body.menu === true && !body.text) || typeof body.menuUrl === 'string' ? 'menu' : 'scan');
  if (!g.ok) return json(g.body, g.status);
  if (Number.isFinite(g.left)) scansLeft = g.left;
  // The same photo or text sent twice in a few seconds (double tap, retry): answered once.
  if (await isDuplicate(g.who.userId, `${body.image?.slice(0, 4096) ?? ''}|${body.image?.length ?? 0}|${body.text ?? ''}|${body.menuUrl ?? ''}|${body.label ? 1 : 0}`)) return refundOnError(g, json({ error: 'Already working on that one. Give it a moment.', duplicate: true }, 409));
  // A menu behind a QR code or link: read the page, then list its dishes like a menu photo.
  if (typeof body.menuUrl === 'string') {
    const url = safeRecipeUrl(body.menuUrl);
    if (!url) return refundOnError(g, json({ error: 'That QR code or link doesn’t open a normal web page.' }, 400));
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
      const res = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (compatible; MenuReader/1.0)', accept: 'text/html,application/pdf,image/*' } }).finally(() => clearTimeout(t));
      const type = res.headers.get('content-type') ?? '';
      if (!res.ok || !safeRecipeUrl(res.url)) return refundOnError(g, json({ error: 'Couldn’t open that menu. Take a photo of it instead.' }, 422));
      // Menus that open as a PDF or a picture are read directly.
      const fileType = type.includes('pdf') ? 'application/pdf' : (['image/jpeg', 'image/png', 'image/webp', 'image/gif'].find((t) => type.includes(t)) ?? '');
      if (fileType) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > (fileType === 'application/pdf' ? 15 : 5) * 1024 * 1024) return refundOnError(g, json({ error: 'That menu file is too big to read. Take a photo of the page you want instead.' }, 413));
        const recognized = await recognizeWithClient(aiClient('menu', g.who), buf.toString('base64'), fileType, undefined, { menu: true });
        return json(scansLeft != null ? { ...recognized, popular: {}, scansLeft, scanLimit: g.limit } : { ...recognized, popular: {} }, 200);
      }
      if (!type.includes('html')) return refundOnError(g, json({ error: 'Couldn’t read that kind of menu. Take a photo of it instead.' }, 422));
      const text = pageText((await res.text()).slice(0, 2_000_000));
      if (text.length < 40) return refundOnError(g, json({ error: 'That page has no readable menu (it may load with an app). Take a photo of the menu instead.' }, 422));
      const recognized = await recognizeWithClient(aiClient('menu', g.who), null, 'text/plain', text, { menu: true });
      return json(scansLeft != null ? { ...recognized, popular: {}, scansLeft, scanLimit: g.limit } : { ...recognized, popular: {} }, 200);
    } catch (e) {
    await logAiError('recognize', e);
      if ((e as Error).name === 'AbortError') return refundOnError(g, json({ error: 'That menu took too long to open. Take a photo of it instead.' }, 504));
      if (e instanceof Anthropic.APIError) return refundOnError(g, json({ error: busyMessage(e) }, 502));
      return refundOnError(g, json({ error: (e as Error).message || 'Couldn’t read that menu.' }, 500));
    }
  }
  const { image, mediaType = 'image/jpeg' } = body;
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, followup ? 2200 : 500) : '';
  if (!text) {
    if (!image || typeof image !== 'string') return refundOnError(g, json({ error: 'Missing image.' }, 400));
    if (!TYPES.has(mediaType)) return refundOnError(g, json({ error: 'Unsupported image type.' }, 415));
    if ((image.length * 3) / 4 > MAX_BYTES) return refundOnError(g, json({ error: 'Image too large (max 5 MB).' }, 413));
  }

  try {
    if (body.label === true && !text) {
      const label = await readLabelWithClient(aiClient('label', g.who), image!, mediaType);
      if (ck) await cacheSet(ck, label, 24 * 3600);
      return json(scansLeft != null ? { ...label, scansLeft, scanLimit: g.limit } : label, 200);
    }
    const recognized = await recognizeWithClient(aiClient(followup ? 'followup' : body.menu === true && !text ? 'menu' : 'scan', g.who), text ? null : image!, mediaType, text || undefined, { menu: body.menu === true && !text, leftovers: !text && Array.isArray(body.leftovers) ? body.leftovers.slice(0, 14).map((x) => String(x).slice(0, 100)) : undefined });
    // What most people chose for these names before, so the right record can go first.
    // Never let this optional lookup slow the answer down.
    const popular = await Promise.race([popularPicks(recognized.items.flatMap((i) => [i.name, i.localName])), new Promise<Record<string, string>>((r) => setTimeout(() => r({}), 700))]);
    const result = { ...recognized, popular };
    if (ck) await cacheSet(ck, result, 24 * 3600);
    // The owner's accuracy test stops itself before its spending limit, so it needs the real cost.
    if (g.who.tier === 'admin') return json({ ...result, costUsd: g.who.spent ?? null }, 200);
    return json(scansLeft != null ? { ...result, scansLeft, scanLimit: g.limit } : result, 200);
  } catch (e) {
    await logAiError('recognize', e);
    if (e instanceof Anthropic.RateLimitError) return refundOnError(g, json({ error: 'Busy — try again in a moment.' }, 429));
    if (e instanceof Anthropic.APIError) console.error('[ai]', e.status, e.message);
    if (e instanceof Anthropic.APIError) return refundOnError(g, json({ error: busyMessage(e) }, 502));
    console.error('[recognize]', (e as Error)?.message ?? e);
    return refundOnError(g, json({ error: (e as Error).message || 'Recognition failed.' }, 500));
  }
}

/**
 * A food none of our sources have, looked up on the web. The answer is about the product, not the person, so it's
 * kept for everyone: the next person who asks for the same thing gets it at once and it costs nothing.
 */
async function webFood(request: Request, words: string, where: unknown): Promise<Response> {
  const q = words.replace(/\s+/g, ' ').trim().slice(0, 90);
  if (q.length < 3) return json({ error: 'Type the name of the food first.' }, 400);
  if (isAlcoholic(q)) return json({ food: null }, 200);
  const country = typeof where === 'string' ? where.replace(/[^\p{L} .'-]/gu, '').slice(0, 40) : '';
  const me = (await whoIs(request)).user;
  if (!me) return json({ error: 'Sign in and we’ll find it for you.', signIn: true }, 401);
  const key = cacheKey('all', 'webfood', `${q.toLowerCase()}|${country.toLowerCase()}`);
  const saved = await cacheGet<{ food: WebFood | null }>(key);
  if (saved) return json(saved, 200);
  const g = await gate(request, 'web');
  if (!g.ok) return json(g.body, g.status);
  if (await isDuplicate(g.who.userId, `web|${q}`)) return refundOnError(g, json({ error: 'Already looking that up. Give it a moment.', duplicate: true }, 409));
  try {
    const food = await webFoodWithClient(aiClient('web', g.who), q, country || undefined);
    // Not found is kept for a day, in case the page appears later.
    await cacheSet(key, { food }, (food ? 60 : 1) * 24 * 3600);
    if (!food) await g.refund?.();
    return json({ food }, 200);
  } catch (e) {
    await logAiError('web', e);
    if (e instanceof Anthropic.APIError) { console.error('[ai]', e.status, e.message); return refundOnError(g, json({ error: busyMessage(e) }, e instanceof Anthropic.RateLimitError ? 429 : 502)); }
    console.error('[web food]', (e as Error)?.message ?? e);
    return refundOnError(g, json({ error: 'That didn’t work this time. Try again in a moment.' }, 500));
  }
}

const json = (data: unknown, status: number) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
