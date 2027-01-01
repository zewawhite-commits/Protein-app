import { describe, expect, it } from 'vitest';
import { bestPack, dueRepeats, listText, makeItem, newList, packCost, priceFromPack, repeatAfter, type GroceryList, type Pack } from './grocery';

const list = (o: Partial<GroceryList>): GroceryList => ({ ...newList('Weekly shop', 'manual', [{ ...makeItem('Rice', 500), bought: true }, { ...makeItem('Milk', 300), atHome: true }]), id: 'L', ...o });
const pack = (o: Partial<Pack>): Pack => ({ id: 'a', name: '', amount: 2, qty: 500, unit: 'g', cur: 'USD', ...o });

describe('repeating grocery lists', () => {
  it('works out the next day', () => {
    expect(repeatAfter({ every: 'week', next: '2026-12-28' })).toBe('2027-01-04');
    expect(repeatAfter({ every: 'fortnight', next: '2026-12-28' })).toBe('2027-01-11');
    expect(repeatAfter({ every: 'month', next: '2026-12-15' })).toBe('2027-01-15');
    const feb = repeatAfter({ every: 'month', next: '2027-01-31', dom: 31 });
    expect(feb).toBe('2027-02-28'); expect(repeatAfter({ every: 'month', next: feb, dom: 31 })).toBe('2027-03-31');
  });
  it('makes one fresh copy with nothing ticked, and moves the repeat to it', () => {
    const { fresh, old } = dueRepeats([list({ repeat: { every: 'week', next: '2027-01-04' }, status: 'completed' })], '2027-01-04', []);
    expect(fresh).toHaveLength(1); expect(old[0].repeat).toBeUndefined();
    expect(fresh[0]).toMatchObject({ id: 'L~2027-01-04', name: 'Weekly shop', status: 'active', repeat: { every: 'week', next: '2027-01-11' } });
    expect(fresh[0].items.map((x) => [x.name, x.bought, !!x.atHome])).toEqual([['Rice', false, false], ['Milk', false, false]]);
    // The next one comes from the first list's name, so ids stay short and two phones agree.
    expect(dueRepeats(fresh, '2027-01-11', []).fresh[0].id).toBe('L~2027-01-11');
  });
  it('makes one copy after weeks away, none early, none twice, none from the archive', () => {
    const l = list({ repeat: { every: 'week', next: '2027-01-04' } });
    const late = dueRepeats([l], '2027-01-27', []);
    expect(late.fresh.map((x) => [x.id, x.repeat!.next])).toEqual([['L~2027-01-25', '2027-02-01']]);
    expect(dueRepeats([l], '2027-01-03', [])).toEqual({ fresh: [], old: [] });
    expect(dueRepeats([l, late.fresh[0]], '2027-01-27', []).fresh).toEqual([]);
    expect(dueRepeats([{ ...l, status: 'archived' }], '2027-01-27', []).fresh).toEqual([]);
  });
});

describe('comparing packs', () => {
  it('prices each the same way', () => {
    expect(packCost(pack({}))).toMatchObject({ each: 0.4, per: '100 g' });
    expect(packCost(pack({ amount: 6, qty: 2, unit: 'kg' }))!.each).toBeCloseTo(0.3);
    expect(packCost(pack({ amount: 3, qty: 1, unit: 'dozen' }))!.each).toBeCloseTo(0.25);
    expect(packCost(pack({ amount: 0 }))).toBeNull(); expect(packCost(pack({ qty: 0 }))).toBeNull();
  });
  it('names the better value, and only when they can be compared', () => {
    expect(bestPack([pack({}), pack({ id: 'b', amount: 6, qty: 2, unit: 'kg' })])).toEqual({ id: 'b', saves: 25 });
    expect(bestPack([pack({}), pack({ id: 'b', amount: 4, qty: 1000 })])).toBeNull();
    expect(bestPack([pack({}), pack({ id: 'b', unit: 'ml' })])).toBeNull();
    expect(bestPack([pack({}), pack({ id: 'b', amount: 1, cur: 'CAD' })])).toBeNull();
    expect(bestPack([pack({})])).toBeNull();
  });
  it('uses a pack as the item’s price, and the brand goes on the shared list', () => {
    expect(priceFromPack({ unit: 'kg' }, pack({}))).toMatchObject({ amount: 2, qty: 0.5, cur: 'USD' });
    expect(priceFromPack({ unit: 'pcs' }, pack({}))).toBeNull();
    expect(listText(newList('A', 'manual', [{ ...makeItem('Rice', 500), brand: 'Long grain' }]))).toContain('(Long grain)');
  });
});
