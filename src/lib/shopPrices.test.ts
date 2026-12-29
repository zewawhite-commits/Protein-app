import { describe, expect, it } from 'vitest';
import { makeItem } from './grocery';
import { priceTag, type ShopPrice } from './priceTags';
import { costWith, estimate, officialPrice } from './shopPrices';
import { OFFICIAL_PRICES } from '@/data/officialPrices';
import { PRICED, PRICED_COUNTRIES, perText, pricesFor } from './shopCountry';
import { PRICE_TAG_SET } from './priceTags';

const p = (amount: number, per: ShopPrice['per'], cur = 'GBP'): ShopPrice => ({ amount, per, cur, count: 9, low: amount, high: amount, from: '2026-03-01', to: '2026-11-01' });

describe('shop prices on a list', () => {
  it.each([
    ['Tomatoes, red, ripe, raw', 'tomatoes'], ['Chicken breast', 'chicken-breasts'], ['Chicken, breast, raw', 'chicken-breasts'], ['Rice, white, long-grain, uncooked', 'rices'], ['Basmati rice', 'basmati-rices'], ['Eggs', 'chicken-eggs'],
    ['Egg, whole, raw', 'chicken-eggs'], ['Onions, raw', 'onions'], ['Oil, olive', 'olive-oils'], ['Peanut butter', 'peanut-butters'], ['Milk, whole', 'whole-milks'], ['Tomato paste', 'tomato-pastes'], ['Sweet potato', 'sweet-potatoes-and-their-products'], ['Garlic', 'garlics'],
  ])('%s is priced as %s', (n, t) => expect(priceTag(n)).toBe(t));

  it.each(['Garlic powder', 'Tomato soup', 'Rice cakes', 'Rice noodles', 'Orange juice', 'Apple pie', 'Coconut milk powder', 'Butter chicken', 'Gari', 'Shito', 'Bread crumbs', 'Egg noodles', 'Potato chips', 'Honey mustard sauce', 'Butter beans', 'Chickpea flour', 'Banana bread', 'Mushroom soup', 'Lemon grass', 'Grape juice', 'Peanut oil', 'Almond milk', 'Oat milk', 'Salmon pie'])('%s isn’t given another food’s price', (n) => expect(priceTag(n)).toBeNull());

  it('turns a price per kilo, litre or item into this amount', () => {
    expect(estimate(makeItem('Rice', 500, 'g'), p(2, 'kg'))).toBe(1);
    expect(estimate(makeItem('Eggs', 1, 'dozen'), p(0.25, 'each'))).toBe(3);
    expect(estimate(makeItem('Tomatoes', 2, 'pcs'), p(4, 'kg'))).toBeCloseTo(0.98, 2);
    expect(estimate(makeItem('Olive oil', 92, 'g'), p(10, 'L'))).toBeCloseTo(1, 5);
    expect(estimate(makeItem('Rice', 2, 'bag'), p(2, 'kg'))).toBeNull();
    expect(estimate(makeItem('Rice', 500, 'g'), p(2, 'each'))).toBeNull();
    expect(estimate({ ...makeItem('Rice', 500, 'g'), pantryQty: 250 }, p(2, 'kg'))).toBe(0.5);
  });

  it('uses the person’s own price first, never another currency, and nothing already at home', () => {
    const rice = makeItem('Rice', 1000, 'g'), egg = { ...makeItem('Eggs', 6, 'pcs'), price: { amount: 2, qty: 6, cur: 'GBP', at: 1 } }, yam = makeItem('Yam', 1, 'pcs');
    const shop = new Map([[rice.id, p(1.5, 'kg')], [egg.id, p(9, 'each')]]);
    expect(costWith([rice, egg, yam], 'GBP', shop)).toEqual({ total: 3.5, mine: 1, shop: 1, of: 3 });
    expect(costWith([rice], 'GHS', shop)).toEqual({ total: 0, mine: 0, shop: 0, of: 1 });
    expect(costWith([{ ...rice, atHome: true }], 'GBP', shop)).toEqual({ total: 0, mine: 0, shop: 0, of: 0 });
  });

  it('shows prices to customers in the USA, Canada and the UAE, and to nobody else', () => {
    expect(PRICED_COUNTRIES.map((c) => c.code).sort()).toEqual(['AE', 'CA', 'US']);
    for (const [home, code] of [['United States', 'US'], ['USA', 'US'], ['Canada', 'CA'], ['United Arab Emirates', 'AE'], ['Dubai', 'AE']]) expect(pricesFor(undefined, home)?.code).toBe(code);
    // Picking a priced country doesn't switch prices on for someone who lives elsewhere.
    for (const home of ['United Kingdom', 'Ghana', 'France', '', undefined]) { expect(pricesFor(undefined, home)).toBeUndefined(); expect(pricesFor('US', home)).toBeUndefined(); }
    expect(pricesFor('CA', 'United States')?.code).toBe('CA');
    expect(pricesFor('GB', 'United States')?.code).toBe('US');
  });

  it('uses the government average only for the food it was published for', () => {
    const now = Date.parse('2026-12-29');
    expect(officialPrice('Rice, white, long-grain, uncooked', 'US', now)).toMatchObject({ per: 'kg', cur: 'USD', official: 'U.S. Bureau of Labor Statistics', to: '2026-11-01' });
    expect(officialPrice('Eggs', 'AE', now)).toMatchObject({ per: 'each', cur: 'AED', basis: 'a tray of 30 white eggs' });
    expect(officialPrice('Brown rice', 'CA', now)?.basis).toContain('brown rice');
    for (const [n, c] of [['Brown rice', 'US'], ['Brown sugar', 'US'], ['Wholemeal bread', 'CA'], ['Frozen strawberries', 'US'], ['Canned lentils', 'CA'], ['Chicken thighs', 'US'], ['Chicken legs', 'CA'], ['Organic eggs', 'US'], ['Rice', 'GB'], ['Gari', 'US']]) expect(officialPrice(n, c, now), `${n} ${c}`).toBeNull();
    expect(officialPrice('Eggs', 'US', Date.parse('2028-06-01'))).toBeNull();
  });

  it('the price file has sensible figures under categories the app knows', () => {
    expect(Object.keys(OFFICIAL_PRICES).every((c) => PRICED.has(c))).toBe(true);
    for (const t of Object.values(OFFICIAL_PRICES)) for (const [tag, [amount, , month]] of Object.entries(t)) {
      expect(PRICE_TAG_SET.has(tag.split(':')[0]), tag).toBe(true);
      expect(amount).toBeGreaterThan(0.1); expect(amount).toBeLessThan(80); expect(month).toMatch(/^20\d\d-\d\d$/);
    }
    expect(perText({ amount: 2.2046, per: 'kg', cur: 'USD' })).toMatch(/1\.00 per lb$/);
    expect(perText({ amount: 5, per: 'kg', cur: 'CAD' })).toMatch(/5\.00 per kg$/);
  });
});
