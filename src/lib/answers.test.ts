import { expect, it } from 'vitest';
import { rowsOf } from './getJson';
import { isMissingPage } from '@/components/SafePage';

it('a list answer keeps only rows that can be shown, and anything else is a failed answer', () => {
  expect(rowsOf([null, {}, { id: 1 }, { id: 0, name: 'Soup' }, 'x', { id: 'a', name: 'Naan' }]).map((r) => r.name)).toEqual(['Soup', 'Naan']);
  expect(rowsOf([])).toEqual([]);
  for (const bad of [null, undefined, {}, 'x', 5]) expect(() => rowsOf(bad)).toThrow();
});
it('knows a page that could not be downloaded from an ordinary fault, in every browser’s words', () => {
  for (const m of ['Failed to fetch dynamically imported module: https://x/a.js', 'Importing a module script failed.', 'error loading dynamically imported module']) expect(isMissingPage(new TypeError(m))).toBe(true);
  for (const m of ["Cannot read properties of undefined (reading 'length')", 'Failed to fetch']) expect(isMissingPage(new Error(m))).toBe(false);
});
