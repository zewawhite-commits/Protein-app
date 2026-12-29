import { describe, expect, it } from 'vitest';
import { foodsHandler } from '../_lib/foodSearch.js';
import { middle, perUnit } from '../_lib/shopPrices.js';
import { PRICE_TAG_SET } from '../../src/lib/priceTags.js';

const loose = (price: number, date: string, o: Record<string, unknown> = {}) => ({ price: String(price), price_per: 'KILOGRAM', price_is_discounted: false, currency: 'GBP', date, location_id: 1, location: { osm_address_country_code: 'GB' }, product: null, ...o }) as never;
const pack = (price: number, grams: number, date: string, unit = 'g') => loose(price, date, { price_per: null, product: { product_quantity: grams, product_quantity_unit: unit } });

describe('recent shop prices', () => {
  it('works out a price per kilo, litre or item, and drops what it can’t use', () => {
    expect(perUnit(loose(2.4, '2026-11-01'), 'GB')).toMatchObject({ per: 'kg', amount: 2.4 });
    expect(perUnit(pack(1.5, 500, '2026-11-01'), 'GB')).toMatchObject({ per: 'kg', amount: 3 });
    expect(perUnit(pack(1.2, 1000, '2026-11-01', 'ml'), 'GB')).toMatchObject({ per: 'L', amount: 1.2 });
    expect(perUnit(loose(0.3, '2026-11-01', { price_per: 'UNIT' }), 'GB')).toMatchObject({ per: 'each', amount: 0.3 });
    for (const bad of [{ price_is_discounted: true }, { currency: 'EUR' }, { location: { osm_address_country_code: 'IE' } }, { duplicate_of: 9 }, { price_per: null }, { price: '0' }]) expect(perUnit(loose(2, '2026-11-01', bad), 'GB')).toBeNull();
  });

  it('gives the middle price, and only from three separate records', () => {
    expect(middle([loose(1, '2026-10-01'), loose(3, '2026-10-02')], 'GB')).toBeNull();
    expect(middle([loose(1, '2026-10-01'), loose(3, '2026-10-01'), loose(2, '2026-10-01')], 'GB')).toBeNull();
    expect(middle([loose(2, '2026-10-01'), loose(90, '2026-10-02'), loose(3, '2026-11-05')], 'GB')).toMatchObject({ amount: 3, per: 'kg', cur: 'GBP', count: 3, from: '2026-10-01', to: '2026-11-05' });
  });

  it('asks only for a known category and country, and never keeps half an answer', async () => {
    const seen: string[] = [];
    const f = (async (u: string) => { seen.push(u); return new Response(JSON.stringify({ items: u.includes('category_tag=') ? [loose(2, '2026-10-01'), loose(3, '2026-10-02'), loose(4, '2026-10-03')] : [] })); }) as never;
    const ask = (q: string, g = f) => foodsHandler(new Request(`https://x/api/foods?${q}`), g);
    const d = await ask('price=tomatoes&country=GB');
    expect((await d.json() as { price: unknown }).price).toMatchObject({ amount: 3, per: 'kg', cur: 'GBP' });
    expect(d.headers.get('cache-control')).toContain('s-maxage=604800');
    expect(seen).toHaveLength(2);
    expect(seen.every((u) => u.startsWith('https://prices.openfoodfacts.org/') && u.includes('currency=GBP') && u.includes('country_code=GB'))).toBe(true);
    expect((await ask('price=my+secret+list&country=GB')).status).toBe(400);
    expect((await ask('price=tomatoes&country=XX')).status).toBe(400);
    expect(seen).toHaveLength(2);
    const down = await ask('price=tomatoes&country=GB', (async () => new Response('', { status: 429 })) as never);
    expect(await down.json()).toMatchObject({ price: null, unavailable: true });
    expect(down.headers.get('cache-control')).toBe('no-store');
    expect(PRICE_TAG_SET.size).toBeGreaterThan(60);
  });
});
