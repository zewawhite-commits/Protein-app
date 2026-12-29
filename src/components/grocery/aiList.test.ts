import { describe, expect, it } from 'vitest';
import { dishName, mealGroups, sanitizeGroceryAi } from '@/lib/groceryAi';
import { unitWord } from '@/lib/grocery';
import { mergeSuggestions } from './AiList';

type Row = Parameters<typeof mergeSuggestions>[0][number];
const row = (name: string, extra: Partial<Row> = {}): Row => ({ name, qty: 1, unit: 'pcs', shelf: 'Other', why: '', onList: false, on: true, key: Math.random(), ...extra });

describe('AI grocery suggestions', () => {
  it('groups dishes under each meal, in order, without repeating them', () => {
    expect(mealGroups(['Dinner: Stir fry', 'Lunch: Bean bowls', 'lunch - Lentil soup', 'Snack: Nuts', 'Lunch: Bean bowls', 'Curry night'])).toEqual([
      { meal: 'Lunch', dishes: ['Bean bowls', 'Lentil soup'] }, { meal: 'Dinner', dishes: ['Stir fry'] }, { meal: 'Snacks', dishes: ['Nuts'] }, { meal: 'Meals', dishes: ['Curry night'] },
    ]);
    expect(dishName('Lunch: Bean bowls')).toBe('Bean bowls');
  });

  it('writes units that fit the amount', () => {
    expect([unitWord('pcs', 3), unitWord('pcs', 1), unitWord('tin', 1), unitWord('tin', 2), unitWord('bunch', 1), unitWord('cup', 0.5), unitWord('g', 1), unitWord('kg', 2)])
      .toEqual(['items', 'item', 'tin', 'tins', 'bunch', 'cups', 'g', 'kg']);
  });

  it('keeps your own and changed items when regenerating, and what you unticked stays unticked', () => {
    const r = mergeSuggestions([row('Bin bags', { mine: true }), row('Rice', { qty: 5, touched: true }), row('Limes', { on: false }), row('Oats')], [row('rice', { qty: 1 }), row('Limes'), row('Kale')]);
    expect(r.rows.map((x) => [x.name, x.qty, x.on])).toEqual([['Bin bags', 1, true], ['Rice', 5, true], ['Limes', 1, false], ['Kale', 1, true]]);
    expect(r).toMatchObject({ added: 1, removed: 1, kept: 2 });
  });

  it('one line for an ingredient used in two dishes, with both amounts and both dishes', () => {
    const i = { unit: 'g', shelf: 'Vegetables', onList: false };
    const r = sanitizeGroceryAi({ items: [{ ...i, name: 'Spinach', qty: 200, why: 'Lentil soup' }, { ...i, name: 'spinach', qty: 150, why: 'Bean bowls' }] });
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({ qty: 350, why: 'Lentil soup, Bean bowls' });
  });
});
