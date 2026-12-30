import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (f: string) => (JSON.parse(readFileSync(new URL(`../../public/data/${f}`, import.meta.url), 'utf8')) as { foods: any[][] }).foods; // eslint-disable-line
const dishes = [...read('foods.json'), ...read('foods-more.json')].filter((r) => r[10] === 'r');
const kcal = (id: string) => dishes.find((r) => r[0] === id)![5] as number;

it('dough dishes are as moist as the same kind of food measured in a lab, not as dry as flour', () => {
  expect(kcal('r6510')).toBeLessThan(280); // mantou, was 366
  expect(kcal('r2912')).toBeLessThan(230); // chicken tamales, was 292 (USDA 174)
  expect(kcal('r6359')).toBeLessThan(420); // bofrot, was 480 (USDA doughnuts 416)
  expect(kcal('r1435')).toBeGreaterThan(380); expect(kcal('r1435')).toBeLessThan(430); // pain au chocolat, was 562 (USDA 421)
  expect(kcal('r1567')).toBeGreaterThan(290); // tostones, was 143 (USDA 309)
  const dry = dishes.filter((r) => /\b(mantou|baozi|tamales?|arepas?|pupusas?|doughnuts?|beignets?|focaccia|bread)\b/i.test(r[1]) && !/pudding|cookie|peanut|koeks|crisp|crunchy|biscuit|sushki|kac kac|alkaki/i.test(r[1]) && 100 - r[4] - (r[6] ?? 0) - (r[7] ?? 0) < 16);
  expect(dry.map((r) => `${r[1]} ${r[5]}`)).toEqual([]);
});

it('servings weigh what the recipe says, so one piece keeps its calories', () => {
  const mantou = dishes.find((r) => r[0] === 'r6510')!;
  expect(Math.abs((mantou[5] * mantou[9][0][1]) / 100 - 275)).toBeLessThan(5);
  expect(mantou[12]).toContain(`per ${mantou[9][0][1]} g cooked:`);
});
