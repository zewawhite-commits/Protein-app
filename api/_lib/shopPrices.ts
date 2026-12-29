/**
 * GET /api/foods?price=tomatoes&country=GB → what shoppers recently paid for a food in one country.
 *
 * Source: Open Prices (prices.openfoodfacts.org), prices people recorded in shops, under the Open Database
 * Licence. Free, no key. Coverage is good in a few countries and thin or empty in many: then the answer is
 * "none", never a guess and never another country's price converted.
 *
 * The figure is the middle (median) price per kilo, litre or item, from full-price records of the last
 * 18 months, and only when there are at least three from different days or shops.
 */
import { PRICE_TAG_SET } from '../../src/lib/priceTags.js';
import { SHOP_COUNTRIES } from '../../src/lib/shopCountry.js';
import type { ShopPrice } from '../../src/lib/priceTags.js';
import { USER_AGENT } from './foodSources.js';

const API = 'https://prices.openfoodfacts.org/api/v1/prices';
export const PRICE_SOURCE = { source: 'Open Prices', licence: 'Open Database Licence (ODbL)', url: 'https://prices.openfoodfacts.org/' };
const MIN = 3;
const CURRENCY: Record<string, string> = Object.fromEntries(SHOP_COUNTRIES.map((c) => [c.code, c.cur]));

interface Row {
  price: string | number | null; price_per: string | null; price_is_discounted: boolean | null; currency: string | null; date: string | null; duplicate_of?: unknown;
  location_id: number | null; location: { osm_address_country_code?: string | null } | null; product: { product_quantity?: number | null; product_quantity_unit?: string | null } | null;
}
type Basis = ShopPrice['per'];

/** One record as a price per kilo, litre or item. Null when it can't be worked out from what was recorded. */
export function perUnit(r: Row, country: string): { per: Basis; amount: number; date: string; at: string } | null {
  const price = Number(r.price);
  if (!(price > 0) || r.price_is_discounted || r.duplicate_of || !r.date || r.currency !== CURRENCY[country] || r.location?.osm_address_country_code?.toUpperCase() !== country) return null;
  const base = { date: r.date, at: `${r.location_id}|${r.date}` };
  if (r.price_per === 'KILOGRAM') return { per: 'kg', amount: price, ...base };
  if (r.price_per === 'LITER') return { per: 'L', amount: price, ...base };
  if (r.price_per === 'UNIT') return { per: 'each', amount: price, ...base };
  const q = r.product?.product_quantity ?? 0, u = (r.product?.product_quantity_unit ?? '').toLowerCase();
  if (!(q >= 20 && q <= 25000) || (u !== 'g' && u !== 'ml')) return null;
  return { per: u === 'g' ? 'kg' : 'L', amount: (price * 1000) / q, ...base };
}

const quantile = (xs: number[], p: number) => { const i = (xs.length - 1) * p, lo = Math.floor(i); return xs[lo] + (xs[Math.min(lo + 1, xs.length - 1)] - xs[lo]) * (i - lo); };
const money = (n: number) => Math.round(n * 100) / 100;

/** The middle price of the kind of unit most records use. Null with fewer than three separate records. */
export function middle(rows: Row[], country: string): ShopPrice | null {
  const all = rows.map((r) => perUnit(r, country)).filter((x): x is NonNullable<typeof x> => !!x);
  let best: typeof all = [];
  for (const per of ['kg', 'L', 'each'] as const) { const some = all.filter((x) => x.per === per); if (some.length > best.length) best = some; }
  if (new Set(best.map((x) => x.at)).size < MIN) return null;
  const xs = best.map((x) => x.amount).sort((a, b) => a - b), days = best.map((x) => x.date).sort();
  return { amount: money(quantile(xs, 0.5)), per: best[0].per, cur: CURRENCY[country], count: xs.length, low: money(quantile(xs, 0.25)), high: money(quantile(xs, 0.75)), from: days[0], to: days[days.length - 1] };
}

const reply = (d: unknown, status: number, cache: string) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json', 'cache-control': cache } });

export async function priceHandler(params: URLSearchParams, f: typeof fetch = fetch, now = Date.now()): Promise<Response> {
  const country = (params.get('country') ?? '').toUpperCase(), tag = params.get('price') ?? '';
  if (!CURRENCY[country] || !PRICE_TAG_SET.has(tag)) return reply({ error: 'Say which food and which country.' }, 400, 'no-store');
  const week = 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800';
  const ask = async (extra: Record<string, string>): Promise<Row[]> => {
    const q = new URLSearchParams({ location__osm_address_country_code: country, currency: CURRENCY[country], date__gte: new Date(now - 548 * 864e5).toISOString().slice(0, 10), order_by: '-date', size: '100', ...extra });
    const res = await f(`${API}?${q}`, { headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(6000) });
    if (!res.ok) throw new Error(`Open Prices ${res.status}`);
    return ((await res.json()) as { items?: Row[] }).items ?? [];
  };
  // Loose food is recorded by its category; packets by barcode, whose product carries the category.
  const got = await Promise.allSettled([ask({ category_tag: `en:${tag}` }), ask({ type: 'PRODUCT', product__categories_tags__contains: `en:${tag}` })]);
  const rows = got.flatMap((g) => (g.status === 'fulfilled' ? g.value : []));
  const down = got.some((g) => g.status === 'rejected');
  const price = middle(rows, country);
  // Half an answer (one of the two questions failed) isn't kept.
  return reply({ price, ...(down && !price && { unavailable: true }), attribution: PRICE_SOURCE }, 200, down ? 'no-store' : week);
}
