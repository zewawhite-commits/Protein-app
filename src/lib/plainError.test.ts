import { expect, it } from 'vitest';
import { plainError } from './plainError';

it('keeps our own words and hides technical ones', () => {
  expect(plainError(new Error('That took too long. Try again.'), 'x')).toBe('That took too long. Try again.');
  expect(plainError(new TypeError('e.searchQueries is not iterable'), 'Something went wrong. Try again.')).toBe('Something went wrong. Try again.');
  expect(plainError(null, 'x')).toBe('x');
});
