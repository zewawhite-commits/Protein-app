import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (f: string) => (JSON.parse(readFileSync(new URL(`../../public/data/${f}`, import.meta.url), 'utf8')) as { foods: any[][] }).foods; // eslint-disable-line
const dishes = [...read('foods.json'), ...read('foods-more.json')].filter((r) => r[10] === 'r');
const dish = (id: string) => dishes.find((r) => r[0] === id)!;

it('crisps, vegetable chips and jerky are dry, like the measured ones', () => {
  expect(dish('r6407')[5]).toBeGreaterThan(480); // ketchup crisps, was 208 (USDA potato chips 532)
  expect(dish('r1010')[5]).toBeGreaterThan(320); // brigadeiro, was 239 (sweetened condensed milk alone is 321)
  expect(dish('r6424')[5]).toBeGreaterThan(320); // beef jerky, was 211 (USDA 410)
  const damp = dishes.filter((r) => /\b(crisps|chips|jerky)\b/i.test(r[1].split(' (')[0]) && !/patac|\bwith\b|\band\b|,|mayai|fish|sandwich|cookie|cheese|soup|chipper/i.test(r[1].split(' (')[0]) && r[5] < 300);
  expect(damp.map((r) => `${r[1]} ${r[5]}`)).toEqual([]);
});
it('a bag keeps its calories when its water is taken off', () => {
  const bag = dish('r6407'); // 100 g at 208 kcal before
  expect(Math.abs((bag[5] * bag[9][0][1]) / 100 - 208)).toBeLessThan(6);
});
