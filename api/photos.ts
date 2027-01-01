/**
 * GET /api/photos?keys=jollof,banana → { photos: { jollof: { url, author, authorUrl, page } | null } }
 * GET /api/photos?all=1 → every photo found so far (for the credits page)
 *
 * GET /api/photos?keys=dish:Jollof rice,dish:Pad thai → recipe photos, matched automatically from Pexels
 * (then Unsplash) and kept: a photo is only used when its own description names the dish.
 *
 * Food photos (ingredients) are picked by a person who checked them (review below) or come from the
 * checked free-licence set. Photographers are credited (Pexels/Unsplash rules). Needs PEXELS_API_KEY
 * and/or UNSPLASH_ACCESS_KEY for recipe photos.
 */
import { admin, userFromToken } from './_lib/accounts.js';
import { isAdmin } from './_lib/quota.js';
import { PHOTO_QUERIES } from '../src/data/photoQueries.js';
import { foodsHandler } from './_lib/foodSearch.js';
import { workoutsHandler } from './_lib/workoutDb.js';
import { recipesHandler } from './_lib/recipeDb.js';
import { FREE_PHOTOS, type FreePhoto } from './_lib/freePhotos.js';
import { RECIPE_PHOTOS } from './_lib/recipePhotos.js';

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

/** Words that must appear in a photo's own description for it to count as this dish ("Chicken fried rice" → chicken, fried, rice). */
export function dishWords(name: string): string[] {
  const core = name.toLowerCase().split(/[,(]/)[0].replace(/[^a-z\u00c0-\u024f ]/g, ' ');
  const STOP = new Set(['with', 'and', 'the', 'a', 'of', 'in', 'on', 'style', 'homemade', 'plain', 'vegan', 'vegetarian', 'high', 'protein', 'served', 'my', 'easy', 'quick', 'classic', 'traditional']);
  return core.split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).slice(0, 3);
}
export const describes = (text: string | null | undefined, words: string[]) => !!text && words.length > 0 && words.every((w) => new RegExp(`\\b${w.replace(/s$/, '')}`, 'i').test(text));

/** One dish photo from Pexels (then Unsplash), accepted only when the photo's own description names the dish.
 * `asked.answered` says whether a library really answered: when it was busy or over its hourly limit, "no photo" isn't an answer. */
export { OPTIONS } from './_lib/phoneApp.js';
export async function findDishPhoto(name: string, get: typeof fetch = fetch, asked: { answered?: boolean } = {}): Promise<Omit<Row, 'key' | 'tried_at'> | null> {
  const words = dishWords(name);
  if (!words.length) return null;
  const q = encodeURIComponent(`${words.join(' ')} food`);
  if (process.env.PEXELS_API_KEY) {
    const d = await get(`https://api.pexels.com/v1/search?query=${q}&per_page=15`, { headers: { authorization: process.env.PEXELS_API_KEY } }).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { photos?: PexelsPhoto[] } | null;
    if (d?.photos) asked.answered = true;
    const hit = d?.photos?.find((p) => describes(p.alt, words));
    if (hit) return { url: hit.src.large2x, author: hit.photographer, author_url: hit.photographer_url, photo_page: hit.url, blur_color: hit.avg_color ?? null, licence: 'Pexels License', licence_url: 'https://www.pexels.com/license/' };
  }
  if (process.env.UNSPLASH_ACCESS_KEY) {
    const d = await get(`https://api.unsplash.com/search/photos?query=${q}&per_page=15&content_filter=high`, { headers: { authorization: `Client-ID ${process.env.UNSPLASH_ACCESS_KEY}`, 'accept-version': 'v1' } }).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { results?: UnsplashPhoto[] } | null;
    if (d?.results) asked.answered = true;
    const hit = d?.results?.find((p) => describes(p.alt_description, words));
    if (hit) {
      void get(`${hit.links.download_location}&client_id=${process.env.UNSPLASH_ACCESS_KEY}`).catch(() => undefined); // Unsplash asks apps to count uses
      return { url: hit.urls.raw, author: hit.user.name, author_url: `${hit.user.links.html}?${UTM}`, photo_page: `${hit.links.html}?${UTM}`, blur_color: hit.color ?? null, licence: 'Unsplash License', licence_url: 'https://unsplash.com/license' };
    }
  }
  return null;
}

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
  if (params.get('all')) {
    const { data } = db ? await db.from('food_photos').select('*').eq('verified', true).not('url', 'is', null).order('key') : { data: [] };
    return json({ photos: { ...Object.fromEntries(Object.keys(FREE_PHOTOS).map((k) => [k, free(k)])), ...Object.fromEntries(Object.keys(RECIPE_PHOTOS).map((k) => [`look:${k}`, shown(RECIPE_PHOTOS[k])])), ...Object.fromEntries(((data ?? []) as Row[]).map((r) => [r.key, out(r)])) } });
  }
  // Recipe dishes: "dish:<name>" keys, matched automatically (once) from Pexels/Unsplash and then cached.
  const dishes = [...new Set((params.get('keys') ?? '').split(',').map((k) => k.trim()).filter((k) => /^dish:[\w\u00c0-\u024f' -]{2,80}$/i.test(k)))].slice(0, 30);
  const keys = [...new Set((params.get('keys') ?? '').split(',').map((k) => k.trim()).filter((k) => PHOTO_QUERIES[k]))].slice(0, 40);
  // Recipes: "look:<kind of dish>" keys, one photo each, checked by eye (no search, no database).
  const looks = Object.fromEntries((params.get('keys') ?? '').split(',').map((k) => k.trim()).filter((k) => /^look:[a-z-]{2,40}$/.test(k)).slice(0, 40).map((k) => [k, shown(RECIPE_PHOTOS[k.slice(5)])]));
  if (dishes.length && !keys.length) {
    const { data } = db ? await db.from('food_photos').select('*').in('key', dishes) : { data: [] };
    const have = new Map(((data ?? []) as Row[]).map((r) => [r.key, r]));
    const photos: Record<string, ReturnType<typeof out>> = { ...looks };
    const canSearch = !!(process.env.PEXELS_API_KEY || process.env.UNSPLASH_ACCESS_KEY);
    let looked = 0, busy = false;
    for (const k of dishes) {
      const r = have.get(k);
      // A dish without a photo is looked for again after a week: libraries grow, and it may only have been busy.
      if (r && (r.url || Date.now() - Date.parse(r.tried_at) < 7 * 864e5)) { photos[k] = out(r); continue; }
      if (!canSearch) { photos[k] = null; continue; }
      if (looked >= 4) continue; // the rest next time (the app asks again shortly)
      looked++;
      const asked: { answered?: boolean } = {};
      const found = await findDishPhoto(k.slice(5), fetch, asked);
      if (!found && !asked.answered) { busy = true; continue; } // the library was busy: don't remember that as "no photo"
      const row = { key: k, url: found?.url ?? null, author: found?.author ?? null, author_url: found?.author_url ?? null, photo_page: found?.photo_page ?? null, blur_color: found?.blur_color ?? null, licence: found?.licence ?? null, licence_url: found?.licence_url ?? null, tried_at: new Date().toISOString(), verified: true };
      if (db) await db.from('food_photos').upsert(row);
      photos[k] = out(row as Row);
    }
    return json({ photos }, 200, busy ? 'no-store' : 'public, max-age=300, s-maxage=86400');
  }
  if (!keys.length) return json({ photos: looks });
  const { data } = db ? await db.from('food_photos').select('*').in('key', keys).eq('verified', true) : { data: [] };
  const have = new Map(((data ?? []) as Row[]).map((r) => [r.key, r]));
  const photos: Record<string, ReturnType<typeof out>> = { ...looks };
  for (const k of keys) { const r = have.get(k); photos[k] = r ? out(r) : free(k); }
  return json({ photos }, 200, 'public, max-age=300, s-maxage=600');
}
