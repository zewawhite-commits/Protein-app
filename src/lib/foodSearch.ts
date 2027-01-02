/**
 * Unified food search, outside the curated database on the phone.
 *
 *  curated database (foods.json + foods-more.json)  → searched on the phone, offline, first
 *  /api/foods                                        → USDA FoodData Central + Open Food Facts, through our
 *                                                      server: edge-cached, Supabase-cached, de-duplicated, paged
 *  Open Food Facts directly                          → only if our server can't be reached
 *
 * Recent result pages are also kept on the phone (memory + localStorage), so going back to a search
 * or scrolling the same results costs no network at all.
 */
import { foodById } from './foods';
import { barcodeCountry } from './barcodeCountry';
import { packCode } from './packPhotos';
import { productByBarcode, searchProducts } from './openFoodFacts';
import { isAlcoholic } from './alcohol';
import { corrected } from './foodFixes';
import { impossible, mended, saneServings, suspect } from './foodCheck';
import type { Food, FoodSource, PrepState } from './types';

interface ExtFood {
  id: string; fdcId?: number; ref?: string; name: string; brand?: string; barcode?: string; category: string;
  state: PrepState; method?: string; kind: 'generic' | 'branded' | 'restaurant' | 'meal';
  per100: Food['per100']; portions: Food['portions']; source: FoodSource; sourceNote?: string; label?: Food['label']; image?: string; asOf?: string; gone?: boolean; soldIn?: string[];
}
export interface ExternalPage { /** Nothing matched every word, so these are for these words only. */ near?: string; foods: Food[]; page: number; hasMore: boolean; unavailable: string[]; via: 'server' | 'direct' }

export const KIND_LABEL: Record<ExtFood['kind'], string> = { generic: 'Ingredient', branded: 'Product', restaurant: 'Restaurant', meal: 'Meal' };

const toFood = (x: ExtFood): Food => corrected(recordOf(x));
const recordOf = (x: ExtFood): Food => mended<Food>({
  id: x.id, ...(x.fdcId && { fdcId: x.fdcId }), ...((x.ref ?? x.barcode) && { ref: x.ref ?? x.barcode }), name: x.name,
  category: x.kind === 'restaurant' ? 'Restaurant food' : x.category, state: x.state, per100: x.per100, portions: saneServings(x), source: x.source,
  ...(x.sourceNote && { sourceNote: x.sourceNote }), ...(x.asOf && { asOf: x.asOf }), ...(x.gone && { gone: true }), ...(x.soldIn?.length && { soldIn: x.soldIn }),
  ...(x.label && { label: x.label }),
  ...(x.brand && { brand: x.brand }),
  ...(x.image && { image: x.image }),
});

// ---------- small on-phone cache ----------
const LS_KEY = 'nutivili-ext-search-10';
const TTL = 3 * 24 * 3600 * 1000;
const MAX = 40;
const mem = new Map<string, { at: number; page: ExternalPage }>();
function readLs(): Record<string, { at: number; page: ExternalPage }> {
  try { return JSON.parse(localStorage.getItem(LS_KEY) ?? '{}'); } catch { return {}; }
}
function getCached(key: string): ExternalPage | null {
  const hit = mem.get(key) ?? readLs()[key];
  return hit && Date.now() - hit.at < TTL ? { ...hit.page, foods: hit.page.foods.map(corrected) } : null;
}
function putCached(key: string, page: ExternalPage) {
  const v = { at: Date.now(), page };
  mem.set(key, v);
  try {
    const all = readLs();
    all[key] = v;
    const keys = Object.keys(all).sort((a, b) => all[b].at - all[a].at);
    for (const k of keys.slice(MAX)) delete all[k];
    localStorage.setItem(LS_KEY, JSON.stringify(all));
  } catch { /* storage full or blocked: memory cache still works */ }
}

/** External foods the curated database already has (same USDA record), and ones whose numbers are wrong or can't be trusted, are left out. */
const notLocal = (f: Food) => !foodById(f.id) && !isAlcoholic(f.name) && !impossible(f) && !suspect(f);
/** Someone holding the pack still gets their product, with a clear note to check it. */
const noted = (f: Food): Food => { const why = f.checkNote ? null : suspect(f); return why ? { ...f, checkNote: why } : f; };

async function viaServer(path: string, signal?: AbortSignal): Promise<unknown | null> {
  const res = await fetch(path, { signal });
  // Local preview / no server: the SPA answers with HTML.
  if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) return null;
  return res.json();
}

/** One page of external results for a query. Page 1 is cached on the phone for 3 days. */
/** The same search without its first word, then without its last, when enough is left to mean something. */
export const lessWords = (q: string): string[] => { const w = q.trim().split(/\s+/); return w.length < 2 ? [] : [w.slice(1).join(' '), w.slice(0, -1).join(' ')].filter((x) => x.length > 3); };
export async function searchExternal(query: string, page = 1, signal?: AbortSignal, packaged = false, near = false): Promise<ExternalPage> {
  const q = query.trim().replace(/\s+/g, ' ');
  const key = `${q.toLowerCase()}|${page}${packaged ? '|packaged' : ''}`;
  const hit = getCached(key);
  if (hit) return hit;
  let out: ExternalPage | null = null;
  try {
    const d = (await viaServer(`/api/foods?q=${encodeURIComponent(q)}&page=${page}&size=20${packaged ? '&kind=packaged' : ''}`, signal)) as { foods: ExtFood[]; hasMore: boolean; unavailable?: string[] } | null;
    if (d?.foods) out = { foods: d.foods.map(toFood).filter(notLocal), page, hasMore: d.hasMore, unavailable: d.unavailable ?? [], via: 'server' };
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
  }
  if (!out) {
    // Server not reachable: ask Open Food Facts directly (first page only, products only).
    const foods = page === 1 ? (await searchProducts(q, signal)).map((f) => mended(f)) : [];
    out = { foods: foods.filter(notLocal), page, hasMore: false, unavailable: ['USDA'], via: 'direct' };
  }
  // Nothing at all for two or more words: one of them may be a shop or a country ("rewe magerquark", "weetabix kenya").
  if (!out.foods.length && page === 1 && !out.unavailable.length && !near) for (const less of lessWords(q)) {
    const r = await searchExternal(less, 1, signal, packaged, true).catch((e: Error) => { if (e.name === 'AbortError') throw e; return null; });
    if (r?.foods.length) return { ...r, hasMore: false, near: less };
  }
  // A page with a source missing isn't kept, so the next search can get the full results.
  if (out.foods.length && !out.unavailable.length) putCached(key, out);
  return out;
}

/** What a barcode lookup found. `known`: we know the product, but nobody has listed its nutrition. `unsure`: a source was down, so it may still exist. */
export interface BarcodeResult { food: Food | null; known?: string; unsure?: boolean }

/** A packaged product by barcode: our server (our database, Open Food Facts, USDA Branded), else Open Food Facts directly. */
export async function lookupBarcode(code: string): Promise<BarcodeResult> {
  const c = code.replace(/\D/g, '');
  const had = found.get(c);
  if (had) return had;
  const r = await askBarcode(c);
  // Its page opens next and wants the same label, so a product that was found isn't asked for twice.
  if (r.food) for (const k of [c, r.food.ref]) if (k) found.set(k, r);
  return r;
}
const found = new Map<string, BarcodeResult>();

/** The same product in other countries' packs, one per country. */
export async function otherPacks(food: Food): Promise<{ country: string; food: Food }[]> {
  const mine = barcodeCountry(packCode(food)), code = packCode(food);
  if (!code) return [];
  const d = (await viaServer(`/api/foods?barcode=${code}&others=1`)) as { foods?: ExtFood[] } | null, out = new Map<string, Food>();
  for (const x of (d?.foods ?? []).map(toFood).filter(notLocal)) { const c = barcodeCountry(packCode(x)); if (c && c !== mine && !out.has(c) && x.per100.kcal != null) out.set(c, x); }
  return [...out].map(([country, f]) => ({ country, food: f })).slice(0, 6);
}
/** What a packaged product is, without its brand, sizes and numbers: "Crunchy peanut butter, Acme 340 g" → "crunchy peanut butter". */
export function plainProduct(food: Pick<Food, 'name' | 'brand'>): string {
  const skip = new Set((food.brand ?? '').toLowerCase().match(/\p{L}+/gu) ?? []);
  return (food.name.toLowerCase().split(',')[0].match(/\p{L}{3,}/gu) ?? []).filter((w) => !skip.has(w) && !/^(the|and|with|new|original|pack|brand)$/.test(w)).slice(0, 5).join(' ');
}
/** Up to 3 other makers' versions of the same kind of product. */
export async function similarProducts(food: Food): Promise<Food[]> {
  const all = plainProduct(food).split(' ').filter(Boolean);
  for (const words of [all, all.slice(-2)]) {
    if (!words.length) continue;
    const page = await searchExternal(words.join(' '), 1, undefined, true), brands = new Set([(food.brand ?? '').toLowerCase()]);
    const hits = page.foods.filter((f) => { const b = (f.brand ?? '').toLowerCase(); if (!b || brands.has(b) || f.id === food.id || f.per100.kcal == null) return false; brands.add(b); return true; });
    if (hits.length >= 2 || words.length <= 2) return hits.slice(0, 3);
  }
  return [];
}

async function askBarcode(c: string): Promise<BarcodeResult> {
  const usable = (f: Food | null): BarcodeResult => (f && isAlcoholic(f.name) ? { food: null } : f && impossible(f) ? { food: null, known: f.name } : { food: f && noted(f) });
  try {
    const d = (await viaServer(`/api/foods?barcode=${c}`)) as { food: ExtFood | null; known?: { name: string }; unavailable?: string[] } | null;
    // The label source sometimes refuses a busy server. The phone can ask it itself.
    if (d && !d.food && d.unavailable?.includes('Open Food Facts')) { const own = await productByBarcode(c).catch(() => null); if (own) return usable(mended(own)); }
    if (d) return d.food ? usable(toFood(d.food)) : { food: null, ...(d.known && { known: d.known.name }), ...(d.unavailable?.length && { unsure: true }) };
  } catch { /* fall back below */ }
  const direct = await productByBarcode(c);
  return usable(direct && mended(direct));
}
