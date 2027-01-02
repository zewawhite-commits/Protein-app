/**
 * GET /api/foods?q=…&page=1&size=20      → packaged, branded, restaurant and generic foods from USDA + Open Food Facts
 * GET /api/foods?q=…&kind=packaged        → packaged products only
 * GET /api/foods?barcode=5000159407236     → one product by barcode (Open Food Facts, then USDA Branded)
 * GET /api/foods?price=tomatoes&country=GB → recent shop price in that country (shopPrices.ts)
 *
 * The app searches its own curated database on the phone first (offline, instant). This endpoint
 * adds the millions of products held by the external sources, without copying them all:
 *  1. Responses are cached at Vercel's edge for a day (same query = no new external call).
 *  2. If Supabase is set up (supabase/food-cache.sql), each result page is cached for 7 days and every
 *     food returned is kept in an indexed table, so popular foods are found even when a source is down.
 * Our own database is asked first. The live sources are only asked when it has few answers (or is slow or
 * down), which keeps searches quick and the sources' request limits safe.
 * Pages are 1-based; `hasMore` says whether to offer "Load more".
 */
import { tellOwner } from './tellOwner.js';
import { barcodeForms } from '../../src/lib/barcodes.js';
import { admin } from './accounts.js';
import { barcodeFoodDb, otherPacksDb, foodDb, searchFoodDb } from './foodDb.js';
import { priceHandler } from './shopPrices.js';
import { LABEL_VERSION, TooBusy, dedupe, interleave, offByBarcode, offSearch, usdaByBarcode, usdaKeyCheck, usdaSearch, type ExtFood } from './foodSources.js';

const DAY = 86400;
const reply = (d: unknown, status = 200, cache = `public, max-age=3600, s-maxage=${DAY}, stale-while-revalidate=${7 * DAY}`) =>
  new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json', 'cache-control': cache } });

export const ATTRIBUTION = [
  { source: 'USDA FoodData Central', licence: 'Public domain (CC0)', url: 'https://fdc.nal.usda.gov/' },
  { source: 'Open Food Facts', licence: 'Open Database Licence (ODbL)', url: 'https://world.openfoodfacts.org/' },
];

type Db = NonNullable<ReturnType<typeof admin>>;

async function cached(db: Db | null, key: string): Promise<unknown | null> {
  if (!db) return null;
  const { data } = await db.from('food_search_cache').select('results, expires_at').eq('key', key).maybeSingle();
  return data && new Date(data.expires_at as string) > new Date() ? data.results : null;
}

async function remember(db: Db | null, key: string, results: unknown, foods: ExtFood[], days = 7): Promise<void> {
  if (!db) return;
  const expires = new Date(Date.now() + days * DAY * 1000).toISOString();
  await db.from('food_search_cache').upsert({ key, results, expires_at: expires });
  if (foods.length) {
    await db.from('external_foods').upsert(foods.map((f) => ({ id: f.id, source: f.source, name: f.name, brand: f.brand ?? null, barcode: f.barcode ?? null, kind: f.kind, data: f, updated_at: new Date().toISOString() })));
  }
}

/** Indexed search over foods already fetched (Postgres full-text + trigram), used when the sources fail. */
async function fromStore(db: Db | null, q: string, page: number, size: number): Promise<ExtFood[]> {
  if (!db) return [];
  const { data } = await db.from('external_foods').select('data').textSearch('search', q.split(/\s+/).filter(Boolean).join(' & '), { config: 'simple' }).order('hits', { ascending: false }).range((page - 1) * size, page * size - 1);
  return ((data ?? []) as { data: ExtFood }[]).map((r) => r.data);
}

/** A label with gaps (no calories listed) takes them from our own record of the same barcode. Its own values stay. */
export function complete(label: ExtFood, ours: ExtFood): ExtFood {
  const per100 = { ...label.per100 } as Record<string, number | null | undefined>;
  for (const [k, v] of Object.entries(ours.per100)) if (per100[k] == null && v != null) per100[k] = v;
  return { ...label, per100: per100 as ExtFood['per100'], portions: label.portions.length ? label.portions : ours.portions };
}

/** Days a scanned label is used before its source is asked again. */
const KEEP_LABEL = 90;
/** This many of our own matches is a full enough answer. */
const ENOUGH = 8;
const SLOW_MS = 2500;

export async function foodsHandler(request: Request, f: typeof fetch = fetch): Promise<Response> {
  const params = new URL(request.url).searchParams;
  if (params.has('price')) return priceHandler(params, f);
  const db = admin();

  const barcode = (params.get('barcode') ?? '').replace(/\D/g, '');
  if (params.has('barcode')) {
    if (barcode.length < 8 || barcode.length > 14) return reply({ error: 'A barcode has 8 to 14 digits.' }, 400, 'no-store');
    if (params.get('others') === '1') {
      const foods = await otherPacksDb(barcode, foodDb(f)).catch(() => null);
      return reply({ foods: foods ?? [] }, 200, foods ? 'public, s-maxage=86400' : 'no-store');
    }
    const key = `barcode4:${barcode}`;
    const hit = await cached(db, key).catch(() => null);
    if (hit) return reply(hit);
    // Our own copy and the live label are asked together, so one slow source can't hold up the scan.
    const within = (ms: number): typeof fetch => ((u: RequestInfo | URL, i?: RequestInit) => f(u as string, { ...i, signal: AbortSignal.timeout(ms) })) as typeof fetch;
    const down: string[] = [];
    const tried = <T>(name: string, p: Promise<T>) => p.catch((e: unknown) => { down.push(name); console.error(`[barcode] ${name} did not answer:`, String((e as Error)?.message ?? e).slice(0, 80)); return null; });
    const ourDb = () => barcodeFoodDb(barcode, foodDb(f));
    // A label somebody scanned in the last months is kept: no need to ask for it again.
    const stored = async () => (db ? (((await db.from('external_foods').select('data, updated_at').in('barcode', barcodeForms(barcode)).limit(1)).data ?? [])[0] as { data: ExtFood; updated_at?: string } | undefined) ?? null : null);
    const kept = await stored().catch(() => null);
    const fresh = !!kept?.updated_at && (kept.data.source !== 'off' || (kept.data.v ?? 0) >= LABEL_VERSION) && Date.now() - Date.parse(kept.updated_at) < KEEP_LABEL * DAY * 1000;
    // It is often busy for a moment, so it's asked twice, but never again straight after "too many requests".
    const live = fresh ? Promise.resolve({ food: kept!.data, known: undefined }) : tried('Open Food Facts', offByBarcode(barcode, within(4500)).catch(async (e: unknown) => { if (e instanceof TooBusy) throw e; await new Promise((r) => setTimeout(r, 350)); return offByBarcode(barcode, within(5500)); }));
    const mine = await tried('Nutivili food database', ourDb().catch(ourDb));
    // USDA is only needed when we don't have the product ourselves.
    const usda = mine || fresh ? null : tried('USDA', usdaByBarcode(barcode, within(6000)));
    // The live label has more nutrients and the ingredient list, so it wins if it comes soon after ours.
    const off = await (mine ? Promise.race([live, new Promise<null>((r) => setTimeout(() => r(null), 1500))]) : live);
    const food = (off?.food && mine ? complete(off.food, mine) : off?.food) ?? mine ?? (await usda) ?? kept?.data ?? null;
    if (food) {
      const body = { food, attribution: ATTRIBUTION };
      if (off?.food) await remember(db, key, body, fresh ? [] : [food], 30).catch(() => undefined);
      // Without the live label, ask again sooner: it may add the missing nutrients.
      return reply(body, 200, off?.food ? undefined : 'public, s-maxage=3600');
    }
    // "Not found" is only true when everyone answered. It's never kept when a source was down.
    return reply({ food: null, ...(off?.known && { known: off.known }), ...(down.length && { unavailable: down }), attribution: ATTRIBUTION }, 200, down.length ? 'no-store' : 'public, s-maxage=3600');
  }

  const q = (params.get('q') ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
  if (q.length < 2) return reply({ error: 'Type at least 2 letters.' }, 400, 'no-store');
  const page = Math.max(1, Math.min(50, Number(params.get('page')) || 1));
  const size = Math.max(5, Math.min(50, Number(params.get('size')) || 20));
  const want = new Set((params.get('sources') ?? 'usda,off').split(','));
  const packaged = params.get('kind') === 'packaged';
  const key = `q9:${q.toLowerCase()}|${page}|${size}|${[...want].sort().join(',')}${packaged ? '|packaged' : ''}`;
  const hit = await cached(db, key).catch(() => null);
  if (hit) return reply(hit);

  // Each source gives half a page so both are represented; they run side by side.
  const half = Math.ceil(size / 2);
  // Waking the sleeping database can use up the first try, so it gets a second one.
  const ours = () => searchFoodDb(q, page, size, foodDb(f), packaged);
  const asked = want.has('db') || want.has('usda') ? ours().catch(ours) : Promise.resolve(null);
  // Enough of our own answers: nobody else needs asking. A slow database doesn't hold the others up.
  const quick = await Promise.race([asked.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), SLOW_MS))]);
  const enough = !!quick && (quick.foods.length >= ENOUGH || quick.hasMore);
  const none = Promise.resolve({ foods: [] as ExtFood[], total: 0 });
  const [mine, usda, off] = await Promise.allSettled([
    asked,
    want.has('usda') && !enough ? usdaSearch(q, page, half, f) : none,
    want.has('off') && !enough ? offSearch(q, page, half, f) : none,
  ]);
  const u = usda.status === 'fulfilled' ? usda.value : null;
  const o = off.status === 'fulfilled' ? off.value : null;
  // Our own database (3.6 million foods) first, then anything extra the live sources found.
  const m = mine.status === 'fulfilled' ? mine.value : null;
  // When a live source returns the same food, its copy is used: it carries more nutrients.
  const live = interleave(u?.foods ?? [], o?.foods ?? []).filter((x) => !packaged || x.kind === 'branded');
  const liveById = new Map(live.map((x) => [x.id, x]));
  let foods = dedupe([...(m?.foods ?? []).map((x) => liveById.get(x.id) ?? x), ...live]);
  // Our database didn't answer (too slow or down): log it and don't save this page as complete.
  const dbFailed = mine.status === 'rejected';
  if (dbFailed) { console.error('[foods] our food database did not answer:', String((mine.reason as Error)?.message ?? mine.reason).slice(0, 120)); await tellOwner('foods'); }
  const failed = [dbFailed && 'Nutivili food database', !u && want.has('usda') && 'USDA', !o && want.has('off') && 'Open Food Facts'].filter(Boolean) as string[];
  if (!u && !o && !m?.foods.length) foods = (await fromStore(db, q, page, size).catch(() => [])).filter((x) => !packaged || x.kind === 'branded');
  const total = (u?.total ?? 0) + (o?.total ?? 0);
  // Why a source failed (status only, never the key) and whether a USDA key is configured: lets the owner check setup.
  const why = (x: PromiseSettledResult<unknown>) => (x.status === 'rejected' ? String((x.reason as Error)?.message ?? x.reason).slice(0, 60) : undefined);
  const diagnostics = failed.length ? { usdaKey: usdaKeyCheck(), database: why(mine), usda: why(usda), openFoodFacts: why(off) } : undefined;
  const body = { foods, page, size, hasMore: !!m?.hasMore || page * half < Math.max(u?.total ?? 0, o?.total ?? 0), total, unavailable: failed, ...(diagnostics && { diagnostics }), attribution: ATTRIBUTION };
  // Don't keep a page cached for long if a source was down: try it again soon. Without our own database it isn't kept at all.
  if (!failed.length) await remember(db, key, body, foods).catch(() => undefined);
  return reply(body, 200, dbFailed ? 'no-store' : failed.length ? 'public, s-maxage=300' : undefined);
}
