/**
 * GET /api/photos?keys=jollof,banana → { photos: { jollof: { url, author, authorUrl, page } | null } }
 * GET /api/photos?all=1 → every photo found so far (for the credits page)
 *
 * GET /api/photos?keys=dish:Greek salad → a recipe's picture by name: the checked picture of exactly that dish, or null
 *
 * Food photos (ingredients) are picked by a person who checked them (review below) or come from the
 * checked free-licence set. Photographers are credited (Pexels/Unsplash rules). Needs PEXELS_API_KEY
 * and/or UNSPLASH_ACCESS_KEY for the owner's review page.
 */
import { admin, userFromToken } from './_lib/accounts.js';
import { isAdmin } from './_lib/quota.js';
import { PHOTO_QUERIES, dishPhotoKey } from '../src/data/photoQueries.js';
import { foodsHandler } from './_lib/foodSearch.js';
import { workoutsHandler } from './_lib/workoutDb.js';
import { recipesHandler } from './_lib/recipeDb.js';
import { FREE_PHOTOS, type FreePhoto } from './_lib/freePhotos.js';
import { RECIPE_PHOTOS } from './_lib/recipePhotos.js';
import { BETTER, rightPhoto } from './_lib/photoFixes.js';

interface Row { key: string; url: string | null; author: string | null; author_url: string | null; photo_page: string | null; blur_color: string | null; licence?: string | null; licence_url?: string | null; tried_at: string }
const UTM = 'utm_source=nutivili_ai&utm_medium=referral';

const json = (d: unknown, s = 200, cache = 'public, max-age=300, s-maxage=3600') =>
  new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json', 'cache-control': cache } });

const out = (r: Row) => (r.url ? { url: r.url, author: r.author, authorUrl: r.author_url, page: r.photo_page, color: r.blur_color, licence: r.licence ?? null, licenceUrl: r.licence_url ?? null } : null);

type PexelsPhoto = { id: number; url: string; photographer: string; photographer_url: string; avg_color?: string; alt?: string; src: { medium: string; large2x: string } };
type PixabayPhoto = { id: number; pageURL: string; tags: string; webformatURL: string; largeImageURL: string; user: string; user_id: number };
type UnsplashPhoto = { urls: { raw: string }; user: { name: string; links: { html: string } }; links: { html: string; download_location: string }; color?: string; alt_description?: string | null };

/**
 * Photo review (owner only: signed in with an email in ADMIN_EMAILS; Profile → Owner dashboard → Food photos):
 *   ?review=candidates&key=egg[&q=…]  → Unsplash results to look at
 *   ?review=pick&key=egg&id=<photo id> → use that photo (marked verified)
 *   ?review=clear&key=egg              → no photo for this food
 * Only photos a person has looked at and approved are ever shown in the app.
 */
async function review(request: Request, db: NonNullable<ReturnType<typeof admin>>, params: URLSearchParams): Promise<Response> {
  const user = await userFromToken(request.headers.get('x-user-token'));
  if (!user || !isAdmin(user.email)) return json({ error: 'forbidden' }, 403, 'no-store');
  const key = params.get('key') ?? '';
  if (!PHOTO_QUERIES[key]) return json({ error: 'unknown key' }, 400, 'no-store');
  const headers = { authorization: `Client-ID ${process.env.UNSPLASH_ACCESS_KEY}`, 'accept-version': 'v1' };
  const mode = params.get('review');
  if (mode === 'candidates') {
    const q = params.get('q') || PHOTO_QUERIES[key];
    const page = Number(params.get('page')) || 1;
    // High-quality free photo libraries, side by side: Unsplash, Pexels and Pixabay (each needs its own free key).
    const [u, px, pb] = await Promise.all([
      process.env.UNSPLASH_ACCESS_KEY ? fetch(`https://api.unsplash.com/search/photos?query=${encodeURIComponent(q)}&per_page=16&page=${page}&content_filter=high`, { headers }).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null,
      process.env.PEXELS_API_KEY ? fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&per_page=12&page=${page}`, { headers: { authorization: process.env.PEXELS_API_KEY } }).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null,
      process.env.PIXABAY_API_KEY ? fetch(`https://pixabay.com/api/?key=${encodeURIComponent(process.env.PIXABAY_API_KEY)}&q=${encodeURIComponent(q)}&image_type=photo&category=food&min_width=1200&safesearch=true&per_page=12&page=${page}`).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null,
    ]);
    const results = [
      ...(((u as { results?: (UnsplashPhoto & { id: string })[] } | null)?.results ?? []).map((p) => ({ id: p.id, source: 'unsplash', thumb: `${p.urls.raw}&w=300&h=300&fit=crop`, alt: p.alt_description, author: p.user.name, photo: p }))),
      ...(((px as { photos?: PexelsPhoto[] } | null)?.photos ?? []).map((p) => ({ id: `pexels-${p.id}`, source: 'pexels', thumb: p.src.medium, alt: p.alt, author: p.photographer, photo: p }))),
      ...(((pb as { hits?: PixabayPhoto[] } | null)?.hits ?? []).map((p) => ({ id: `pixabay-${p.id}`, source: 'pixabay', thumb: p.webformatURL, alt: p.tags, author: p.user, photo: p }))),
    ];
    if (!u && !px && !pb) return json({ error: 'No photo library answered. Add UNSPLASH_ACCESS_KEY, PEXELS_API_KEY or PIXABAY_API_KEY in Vercel.' }, 502, 'no-store');
    return json({ results }, 200, 'no-store');
  }
  if (mode === 'pick') {
    // Pexels and Pixabay: free for commercial use; we still credit the photographer.
    const id = params.get('id') ?? '';
    if (/^(pexels|pixabay)-\d+$/.test(id)) {
      let x: (PexelsPhoto & PixabayPhoto) | null = null;
      try { x = JSON.parse(params.get('photo') ?? 'null'); } catch { /* invalid */ }
      const row = id.startsWith('pexels')
        ? x && /^https:\/\/images\.pexels\.com\//.test(x.src?.large2x ?? '') && /^https:\/\/www\.pexels\.com\//.test(x.url ?? '') ? { url: x.src.large2x, author: x.photographer, author_url: x.photographer_url, photo_page: x.url, blur_color: x.avg_color ?? null, licence: 'Pexels License', licence_url: 'https://www.pexels.com/license/' } : null
        : x && /^https:\/\/(cdn\.)?pixabay\.com\//.test(x.largeImageURL ?? '') && /^https:\/\/pixabay\.com\//.test(x.pageURL ?? '') ? { url: x.largeImageURL, author: x.user, author_url: `https://pixabay.com/users/${x.user}-${x.user_id}/`, photo_page: x.pageURL, blur_color: null, licence: 'Pixabay Content License', licence_url: 'https://pixabay.com/service/license-summary/' } : null;
      if (!row) return json({ error: 'bad photo' }, 400, 'no-store');
      let { error } = await db.from('food_photos').upsert({ key, ...row, tried_at: new Date().toISOString(), verified: true });
      // Older databases have no licence columns: save without them (the credits page names the library).
      if (error && /licence/.test(error.message)) { const { licence: _l, licence_url: _u, ...rest } = row; void _l; void _u; ({ error } = await db.from('food_photos').upsert({ key, ...rest, tried_at: new Date().toISOString(), verified: true })); }
      return json(error ? { error: error.message } : { ok: true, key }, error ? 500 : 200, 'no-store');
    }
    // The photo's details from the candidates list (saves an Unsplash request), or looked up by id.
    let p: UnsplashPhoto | null = null;
    try { const x = JSON.parse(params.get('photo') ?? 'null') as UnsplashPhoto | null; if (x && /^https:\/\/images\.unsplash\.com\//.test(x.urls.raw) && /^https:\/\/api\.unsplash\.com\//.test(x.links.download_location) && /^https:\/\/unsplash\.com\//.test(x.links.html) && /^https:\/\/unsplash\.com\//.test(x.user.links.html)) p = x; } catch { /* use the id */ }
    if (!p) {
      const res = await fetch(`https://api.unsplash.com/photos/${encodeURIComponent(params.get('id') ?? '')}`, { headers });
      if (!res.ok) return json({ error: `unsplash ${res.status}` }, 502, 'no-store');
      p = (await res.json()) as UnsplashPhoto;
    }
    void fetch(p.links.download_location, { headers }).catch(() => undefined);
    const row = { key, url: p.urls.raw, author: p.user.name, author_url: `${p.user.links.html}?${UTM}`, photo_page: `${p.links.html}?${UTM}`, blur_color: p.color ?? null, tried_at: new Date().toISOString(), verified: true };
    const { error } = await db.from('food_photos').upsert(row);
    return json(error ? { error: error.message } : { ok: true, key }, error ? 500 : 200, 'no-store');
  }
  if (mode === 'clear') {
    await db.from('food_photos').delete().eq('key', key);
    return json({ ok: true }, 200, 'no-store');
  }
  return json({ error: 'unknown mode' }, 400, 'no-store');
}

export { OPTIONS } from './_lib/phoneApp.js';
export async function GET(request: Request): Promise<Response> {
  // /api/foods is served here (vercel.json rewrite): the plan allows 12 functions.
  const route = new URL(request.url).searchParams.get('route');
  if (route === 'foods') return foodsHandler(request);
  if (route === 'recipes') return recipesHandler(request);
  if (route === 'workouts') return workoutsHandler(request);
  const db = admin();
  const params = new URL(request.url).searchParams;
  if (db && params.get('review')) return review(request, db, params);
  // Only photos a person has checked show the right food: ones picked in the Owner dashboard (database),
  // else the checked free-licence photos bundled with the app. Everything else gets a plain tile.
  const shown = (p?: FreePhoto) => (p ? { url: p.url, author: p.author, authorUrl: p.authorUrl ?? null, page: p.page ?? null, color: null, licence: p.licence, licenceUrl: p.licenceUrl ?? null } : null);
  const free = (k: string) => shown(FREE_PHOTOS[k]);
  /** Every picture was looked at against its name (photoFixes.ts): wrong ones are never shown. */
  const checked = (k: string, p: ReturnType<typeof out>): ReturnType<typeof out> => { const r = rightPhoto(k, p); return r === p ? p : shown(r as FreePhoto | undefined ?? undefined); };
  if (params.get('all')) {
    const { data } = db ? await db.from('food_photos').select('*').eq('verified', true).not('url', 'is', null).order('key') : { data: [] };
    const rows = new Map(((data ?? []) as Row[]).map((r) => [r.key, out(r)]));
    const every = [...new Set([...Object.keys(FREE_PHOTOS), ...Object.keys(BETTER).filter((k) => !k.startsWith('look:')), ...rows.keys()])];
    return json({ photos: { ...Object.fromEntries(every.map((k) => [k, checked(k, rows.get(k) ?? free(k))])), ...Object.fromEntries(Object.keys(RECIPE_PHOTOS).map((k) => [`look:${k}`, checked(`look:${k}`, shown(RECIPE_PHOTOS[k]))])) } });
  }
  // Recipes ask by name ("dish:Greek salad"): they get the checked picture of exactly that dish, or none. Nothing is searched for and
  // shown unseen: a library's description once gave "chicken fried rice" a chicken leg with plain rice.
  const dishes = [...new Set((params.get('keys') ?? '').split(',').map((k) => k.trim()).filter((k) => /^dish:[\w\u00c0-\u024f' -]{2,80}$/i.test(k)))].slice(0, 40);
  const slot = (k: string) => dishPhotoKey(k.slice(5));
  const keys = [...new Set((params.get('keys') ?? '').split(',').map((k) => k.trim()).filter((k) => PHOTO_QUERIES[k]))].slice(0, 40);
  const ask = [...new Set([...keys, ...dishes.map(slot)])];
  // Recipes: "look:<kind of dish>" keys, one photo each, checked by eye (no search, no database).
  const looks = Object.fromEntries((params.get('keys') ?? '').split(',').map((k) => k.trim()).filter((k) => /^look:[a-z-]{2,40}$/.test(k)).slice(0, 40).map((k) => [k, checked(k, shown(RECIPE_PHOTOS[k.slice(5)]))]));
  if (!ask.length) return json({ photos: looks });
  const { data } = db ? await db.from('food_photos').select('*').in('key', ask).eq('verified', true) : { data: [] };
  const have = new Map(((data ?? []) as Row[]).map((r) => [r.key, r]));
  const photos: Record<string, ReturnType<typeof out>> = { ...looks };
  const show = (k: string) => { const r = have.get(k); return checked(k, r ? out(r) : free(k)); };
  for (const k of keys) photos[k] = show(k);
  for (const k of dishes) photos[k] = show(slot(k));
  return json({ photos }, 200, 'public, max-age=300, s-maxage=600');
}
