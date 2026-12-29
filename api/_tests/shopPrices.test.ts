import { describe, expect, it } from 'vitest';
import { foodsHandler } from '../_lib/foodSearch.js';
import { isPlain, middle, perUnit } from '../_lib/shopPrices.js';
import { PRICE_TAG_SET } from '../../src/lib/priceTags.js';

const loose = (price: number, date: string, o: Record<string, unknown> = {}) => ({ price: String(price), price_per: 'KILOGRAM', price_is_discounted: false, currency: 'USD', date, location_id: 1, location: { osm_address_country_code: 'US' }, product: null, ...o }) as never;
const pack = (price: number, grams: number, date: string, unit = 'g') => loose(price, date, { price_per: null, product: { product_quantity: grams, product_quantity_unit: unit } });

describe('recent shop prices', () => {
  it('works out a price per kilo, litre or item, and drops what it can’t use', () => {
    expect(perUnit(loose(2.4, '2026-11-01'), 'US')).toMatchObject({ per: 'kg', amount: 2.4 });
    expect(perUnit(pack(1.5, 500, '2026-11-01'), 'US')).toMatchObject({ per: 'kg', amount: 3 });
    expect(perUnit(pack(1.2, 1000, '2026-11-01', 'ml'), 'US')).toMatchObject({ per: 'L', amount: 1.2 });
    expect(perUnit(loose(0.3, '2026-11-01', { price_per: 'UNIT' }), 'US')).toMatchObject({ per: 'each', amount: 0.3 });
    for (const bad of [{ price_is_discounted: true }, { currency: 'EUR' }, { location: { osm_address_country_code: 'IE' } }, { duplicate_of: 9 }, { price_per: null }, { price: '0' }]) expect(perUnit(loose(2, '2026-11-01', bad), 'US')).toBeNull();
  });

  it('gives the middle price, and only from three separate records', () => {
    const at = (id: number) => ({ location_id: id });
    expect(middle([loose(1, '2026-10-01'), loose(3, '2026-10-02', at(2))], 'US')).toBeNull();
    // One shop on three days is that shop's price, not the country's.
    expect(middle([loose(2, '2026-10-01'), loose(2, '2026-10-02'), loose(3, '2026-10-03')], 'US')).toBeNull();
    // Prices that don't agree aren't one food.
    expect(middle([loose(2, '2026-10-01'), loose(90, '2026-10-02', at(2)), loose(3, '2026-11-05')], 'US')).toBeNull();
    expect(middle([loose(1, '2026-10-01'), loose(3, '2026-10-01'), loose(2, '2026-10-01')], 'US')).toBeNull();
    expect(middle([loose(2, '2026-10-01'), loose(4, '2026-10-02', at(2)), loose(3, '2026-11-05')], 'US')).toMatchObject({ amount: 3, per: 'kg', cur: 'USD', count: 3, from: '2026-10-01', to: '2026-11-05' });
  });

  it('a packet counts only when it is that food and nothing done to it', () => {
    const p = (name: string, ...tags: string[]) => ({ ...(pack(2, 500, '2026-10-01') as object), product: { product_quantity: 500, product_quantity_unit: 'g', product_name: name, categories_tags: tags } }) as never;
    expect(isPlain(p('Chicken breast fillets', 'en:chickens', 'en:chicken-breasts'), 'chicken-breasts')).toBe(true);
    expect(isPlain(p('Breaded chicken breast', 'en:chickens', 'en:chicken-breasts'), 'chicken-breasts')).toBe(false);
    expect(isPlain(p('Garlic bread', 'en:garlics', 'en:garlic-breads'), 'garlics')).toBe(false);
  });

  it('only looks prices up in the USA, Canada and the UAE', async () => {
    const f = (async () => new Response('{"items":[]}')) as never;
    const code = async (c: string) => (await foodsHandler(new Request(`https://x/api/foods?price=tomatoes&country=${c}`), f)).status;
    expect(await Promise.all(['US', 'CA', 'AE'].map(code))).toEqual([200, 200, 200]);
    expect(await Promise.all(['GB', 'GH', 'FR'].map(code))).toEqual([400, 400, 400]);
  });

  it('asks only for a known category and country, and never keeps half an answer', async () => {
    const seen: string[] = [];
    const f = (async (u: string) => { seen.push(u); return new Response(JSON.stringify({ items: u.includes('category_tag=') ? [loose(2, '2026-10-01'), loose(3, '2026-10-02', { location_id: 2 }), loose(4, '2026-10-03')] : [] })); }) as never;
    const ask = (q: string, g = f) => foodsHandler(new Request(`https://x/api/foods?${q}`), g);
    const d = await ask('price=tomatoes&country=US');
    expect((await d.json() as { price: unknown }).price).toMatchObject({ amount: 3, per: 'kg', cur: 'USD' });
    expect(d.headers.get('cache-control')).toContain('s-maxage=604800');
    expect(seen).toHaveLength(2);
    expect(seen.every((u) => u.startsWith('https://prices.openfoodfacts.org/') && u.includes('currency=USD') && u.includes('country_code=US'))).toBe(true);
    expect((await ask('price=my+secret+list&country=US')).status).toBe(400);
    expect((await ask('price=tomatoes&country=XX')).status).toBe(400);
    expect(seen).toHaveLength(2);
    const down = await ask('price=tomatoes&country=US', (async () => new Response('', { status: 429 })) as never);
    expect(await down.json()).toMatchObject({ price: null, unavailable: true });
    expect(down.headers.get('cache-control')).toBe('no-store');
    expect(PRICE_TAG_SET.size).toBeGreaterThan(60);
  });
});
