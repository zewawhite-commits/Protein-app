import { describe, expect, it } from 'vitest';
import { makeItem, mergeItems, workedOut } from './grocery';
import { inCurrency, pricesFor } from './shopCountry';
import { productName } from './foods';

describe('how a grocery amount was worked out', () => {
  it('adds up what each meal needs, converting units', () => {
    const [x] = mergeItems([makeItem('Rice', 300, 'g', { from: ['Stew'] })], [makeItem('Rice', 0.2, 'kg', { from: ['Curry'] }), makeItem('Rice', 100, 'g', { from: ['Stew'] })]);
    expect(x.qty).toBeCloseTo(600); expect(workedOut(x)).toEqual([{ from: 'Stew', qty: 400 }, { from: 'Curry', qty: 200 }]);
  });
  it('says nothing when the person typed their own amount, or the parts do not add up', () => {
    const x = makeItem('Rice', 300, 'g', { from: ['Stew'] });
    expect(workedOut({ ...x, qty: 500 })).toBeNull(); expect(workedOut({ ...x, edited: true })).toBeNull(); expect(workedOut(makeItem('Rice', 1, 'kg'))).toBeNull();
  });
});
it('a chosen currency changes the money, never the country, and nothing shows outside the priced countries', () => {
  expect(inCurrency(pricesFor(undefined, 'Canada'), 'USD')).toMatchObject({ code: 'CA', cur: 'USD' });
  expect(inCurrency(pricesFor(undefined, 'Canada'), undefined)?.cur).toBe('CAD');
  expect(inCurrency(pricesFor(undefined, 'Canada'), 'XXX')?.cur).toBe('CAD');
  expect(inCurrency(pricesFor(undefined, 'Ghana'), 'USD')).toBeUndefined();
});
it('a brand shows once in a product name', () => {
  const n = (name: string, brand?: string) => productName({ name, brand } as never);
  expect(n('Greek Yogurt, Zoi · Zoi', 'Zoi')).toBe('Greek Yogurt – Zoi'); expect(n('Jasmine Rice, Sadaf', 'Sadaf')).toBe('Jasmine Rice – Sadaf');
  expect(n('Oreo Thins', 'Oreo')).toBe('Oreo Thins'); expect(n('Zoi', 'Zoi')).toBe('Zoi'); expect(n('Milk')).toBe('Milk');
});
