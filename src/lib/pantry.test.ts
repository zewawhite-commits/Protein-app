import { expect, it } from 'vitest';
import { pantryOrder, useByNote } from './grocery';
it('says what to use first, and only when it is close', () => {
  const t = '2027-02-27';
  expect(useByNote('2027-02-26', t)).toEqual({ text: 'Past its date', past: true }); expect(useByNote(t, t)?.text).toBe('Use today'); expect(useByNote('2027-02-28', t)?.text).toBe('Use by tomorrow');
  expect(useByNote('2027-03-02', t)?.text).toBe('Use within 3 days'); expect(useByNote('2027-03-03', t)).toBeNull(); expect(useByNote(undefined, t)).toBeNull();
  expect(pantryOrder([{ id: 'a', name: 'Rice', updatedAt: 1 }, { id: 'b', name: 'Milk', updatedAt: 1, useBy: '2027-03-01' }, { id: 'c', name: 'Fish', updatedAt: 1, useBy: '2027-02-28' }]).map((x) => x.name)).toEqual(['Fish', 'Milk', 'Rice']);
});
