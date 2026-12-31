import { afterEach, describe, expect, it, vi } from 'vitest';
import { packBrand, plainText } from './packText';
import { lookupBarcode } from './foodSearch';

describe('pack names', () => {
  it('undoes web codes and stray quotes, and keeps real ones', () => {
    expect(plainText('Browni Intense Çikolatalı Kek&quot;')).toBe('Browni Intense Çikolatalı Kek'); expect(plainText('M&amp;amp;M’s')).toBe('M&M’s'); expect(plainText('"Classic" crisps')).toBe('"Classic" crisps');
  });
  it('never takes a size for a brand', () => { expect(packBrand('50 g')).toBe(''); expect(packBrand('50 g,Eti')).toBe('Eti'); expect(packBrand('en:Heinz')).toBe('Heinz'); expect(packBrand('7 Up')).toBe('7 Up'); });
});

describe('barcode, when our server is refused by the label source', () => {
  afterEach(() => vi.unstubAllGlobals());
  const product = { code: '8690526076379', product_name: 'Browni Kek', brands: 'Eti', nutriments: { 'energy-kcal_100g': 455, energy_100g: 1904, proteins_100g: 4.5, fat_100g: 24, carbohydrates_100g: 55 } };
  const net = (server: object, direct: () => Response) => { const f = vi.fn(async (u: string | URL) => (String(u).includes('openfoodfacts') ? direct() : new Response(JSON.stringify(server), { headers: { 'content-type': 'application/json' } }))); vi.stubGlobal('fetch', f); return f; };
  it('the phone asks itself', async () => { net({ food: null, unavailable: ['Open Food Facts'] }, () => new Response(JSON.stringify({ product }))); expect((await lookupBarcode('8690526076379')).food?.per100.kcal).toBe(455); });
  it('still says it isn’t sure when that fails too', async () => { net({ food: null, unavailable: ['Open Food Facts'] }, () => new Response('busy', { status: 503 })); expect(await lookupBarcode('8690526076386')).toEqual({ food: null, unsure: true }); });
  it('doesn’t ask twice when the answer is certain', async () => { const f = net({ food: null }, () => new Response('x')); expect((await lookupBarcode('8690526076393')).food).toBeNull(); expect(f.mock.calls.some(([u]) => String(u).includes('openfoodfacts'))).toBe(false); });
});
