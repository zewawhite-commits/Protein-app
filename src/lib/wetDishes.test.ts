import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (f: string) => (JSON.parse(readFileSync(new URL(`../../public/data/${f}`, import.meta.url), 'utf8')) as { foods: any[][] }).foods; // eslint-disable-line
const all = [...read('foods.json'), ...read('foods-more.json')], dishes = all.filter((r) => r[10] === 'r');
const dish = (id: string) => dishes.find((r) => r[0] === id)!;
const water = (r: any[]) => 100 - r[4] - (r[6] ?? 0) - (r[7] ?? 0) - 1.3; // eslint-disable-line

it('soups, noodles and porridges carry their cooking water, like the measured ones', () => {
  expect(dish('r6538')[5]).toBeLessThan(200); // banh cuon, was 337
  expect(dish('r12977')[5]).toBeLessThan(180); // Togolese peanut soup with beef, was 244
  expect(dish('r3014')[5]).toBeLessThan(200); // ga'at, was 313
  expect(dish('r9676')[5]).toBeLessThan(230); // meat pierogi, was 332 (USDA pierogi 195)
  const thick = dishes.filter((r) => /\b(soup|chowder)\b/i.test(r[1]) && !/spice|paraguaya|dumplings|buns|starch|snail|fufu|yam|rice|eba|pastel|bread|kisra|ajoblanco|garlic/i.test(r[1]) && water(r) < 58);
  expect(thick.map((r) => `${r[1]} ${r[5]}`)).toEqual([]);
});

it('cooked dishes use cooked ingredients: boiled noodles, kenkey as eaten and cooked pork belly', () => {
  expect(dish('r610')[5]).toBeLessThan(155); // chicken chow mein, was 186 (USDA 131)
  expect(dish('r12814')[5]).toBeLessThan(155); // Guyanese chow mein, was 335
  expect(dish('r2701')[5]).toBeLessThan(130); // Ga kenkey with fish, was 245
  expect(dishes.filter((r) => /Pork, fresh, belly, raw/.test(r[12]) && !/salo|crisse/i.test(r[1])).map((r) => r[1])).toEqual([]);
});

it('a bowl keeps its calories when its water is added', () => {
  const soup = dish('r12977'); // 210 g at 244 kcal before
  expect(Math.abs((soup[5] * soup[9][0][1]) / 100 - 512)).toBeLessThan(6);
  expect(soup[12]).toContain(`per ${soup[9][0][1]} g cooked:`);
});
