/**
 * POST /api/recipe { context, request } → Recipe
 * AI recipe; nutrition is calculated by the app from its database. Plus.
 */
export const maxDuration = 60;
import { busyMessage, logAiError } from './_lib/aiErrors.js';
import Anthropic from '@anthropic-ai/sdk';
import { aiClient, cacheGet, cacheKey, cacheSet, isDuplicate, refundOnError } from './_lib/metering.js';
import { contextText } from '../src/lib/coach.js';
import { recipeWithClient } from '../src/lib/recipe.js';
import { importRecipeWithClient, pageText, safeRecipeUrl } from '../src/lib/recipeImport.js';
import { json } from './_lib/premium.js';
import { allergensInAll, avoidSet } from '../src/lib/allergens.js';
import { gate, whoIs } from './_lib/quota.js';
import { cleanContext } from './_lib/context.js';

export { OPTIONS } from './_lib/phoneApp.js';
export async function POST(request: Request): Promise<Response> {
  if (!process.env.ANTHROPIC_API_KEY) return json({ error: 'Recipes aren’t switched on yet.' }, 501);
  const body = (await request.json().catch(() => null)) as { context?: unknown; request?: unknown; import?: { text?: unknown; url?: unknown; image?: { data?: unknown; mediaType?: unknown }; pdf?: { data?: unknown }; pick?: unknown } } | null;
  // Importing a recipe (pasted text, a link or a photo) has its own allowance (Free: 1 a day).
  if (body?.import) return importRecipe(request, body.import);
  const g = await gate(request, 'recipe');
  if (!g.ok) return json(g.body, g.status);
  const ask = typeof body?.request === 'string' ? body.request.trim().slice(0, 300) : '';
  try {
    const context = cleanContext(body?.context);
    const avoid = avoidSet({ avoid: context.avoid });
    const found = (r: Awaited<ReturnType<typeof recipeWithClient>>) => allergensInAll([r.title, ...r.ingredients.map((i) => `${i.name} ${i.localName}`)], avoid);
    let r = await recipeWithClient(aiClient('recipe', g.who), context, ask, contextText);
    // The prompt asks the AI to respect the avoid list; check it did, and try once more if not.
    if (found(r).length) r = await recipeWithClient(aiClient('recipe', g.who), context, `${ask || ''}\nImportant: it must not contain ${found(r).join(', ').toLowerCase()} — I avoid them.`.trim(), contextText);
    return json({ ...r, allergens: found(r) });
  } catch (e) {
    await logAiError('recipe', e);
    if (e instanceof Anthropic.RateLimitError) return refundOnError(g, json({ error: 'Busy — try again in a moment.' }, 429));
    if (e instanceof Anthropic.APIError) console.error('[ai]', e.status, e.message);
    if (e instanceof Anthropic.APIError) return refundOnError(g, json({ error: busyMessage(e) }, 502));
    console.error('[recipe]', (e as Error)?.message ?? e);
    return refundOnError(g, json({ error: (e as Error).message || 'Could not make a recipe.' }, 500));
  }
}

async function importRecipe(request: Request, input: { text?: unknown; url?: unknown; image?: { data?: unknown; mediaType?: unknown }; pdf?: { data?: unknown }; pick?: unknown }): Promise<Response> {
  // The same recipe (text, link or photo) imported again recently: the saved answer, free and not counted.
  const me = (await whoIs(request)).user;
  const ck = me ? cacheKey(me.id, 'import', JSON.stringify({ t: input.text, u: input.url, i: typeof input.image?.data === 'string' ? input.image.data : '', d: typeof input.pdf?.data === 'string' ? input.pdf.data : '', p: input.pick })) : null;
  if (ck) { const saved = await cacheGet<Record<string, unknown>>(ck); if (saved) return json({ ...saved, cached: true }); }
  const g = await gate(request, 'import'); // Unlimited for everyone, no credits: only the burst throttle and duplicate guard.
  if (!g.ok) return json(g.body, g.status);
  if (await isDuplicate(g.who.userId, JSON.stringify({ t: input.text, u: input.url, i: typeof input.image?.data === 'string' ? input.image.data.slice(0, 4096) : '', d: typeof input.pdf?.data === 'string' ? input.pdf.data.slice(0, 4096) : '', p: input.pick }))) return refundOnError(g, json({ error: 'Already reading that recipe. Give it a moment.', duplicate: true }, 409));
  try {
    let text = typeof input.text === 'string' ? input.text.trim() : '';
    if (!text && typeof input.url === 'string') {
      const url = safeRecipeUrl(input.url);
      if (!url) return refundOnError(g, json({ error: 'That link doesn’t look right. Use a normal https:// recipe page.' }, 400));
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
      const res = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (compatible; RecipeReader/1.0)', accept: 'text/html' } }).finally(() => clearTimeout(t));
      if (!res.ok || !(res.headers.get('content-type') ?? '').includes('html')) return refundOnError(g, json({ error: 'Couldn’t open that page. Copy the recipe text and paste it instead.' }, 422));
      if (!safeRecipeUrl(res.url)) return refundOnError(g, json({ error: 'That page redirected somewhere we can’t open.' }, 422));
      text = pageText((await res.text()).slice(0, 2_000_000));
    }
    const img = input.image;
    const image = img && typeof img.data === 'string' && ['image/jpeg', 'image/png', 'image/webp'].includes(String(img.mediaType)) && img.data.length < 7_000_000
      ? { data: img.data, mediaType: img.mediaType as 'image/jpeg' } : undefined;
    // A PDF (cookbook page, downloaded recipe, scanned page): read as it is, up to about 3 MB.
    const pdf = typeof input.pdf?.data === 'string' && input.pdf.data.length < 4_200_000 && /^[A-Za-z0-9+/=]+$/.test(input.pdf.data.slice(0, 200)) ? { data: input.pdf.data } : undefined;
    const pick = typeof input.pick === 'string' ? input.pick.trim().slice(0, 120) : undefined;
    if (!text && !image && !pdf) return refundOnError(g, json({ error: 'Paste a recipe, add a link, a photo or a document.' }, 400));
    const imported = await importRecipeWithClient(aiClient('import', g.who), { text, image, pdf, pick });
    if (ck && imported.isRecipe) await cacheSet(ck, imported, 7 * 24 * 3600);
    return json(imported);
  } catch (e) {
    await logAiError('recipe', e);
    if (e instanceof Anthropic.RateLimitError) return refundOnError(g, json({ error: 'Busy, try again in a moment.' }, 429));
    if (e instanceof Anthropic.APIError) return refundOnError(g, json({ error: busyMessage(e) }, 502));
    if ((e as Error).name === 'AbortError') return refundOnError(g, json({ error: 'That page took too long. Paste the recipe text instead.' }, 504));
    return refundOnError(g, json({ error: (e as Error).message || 'Couldn’t read that recipe.' }, 500));
  }
}
