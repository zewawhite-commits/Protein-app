import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('./premium', () => ({ aiHeaders: async () => ({}) }));
import { CHECKS, loadChecks, runChecks } from './aiCheck';
import { LIMIT_USD, loadTest, saveTest, SPENT_BEFORE } from './scanTest';

const food = (name: string) => ({ name, localName: '', searchQueries: [name], portionGrams: 200 });
const good: Record<string, unknown> = {
  '/api/plan': { title: 'Day', tips: ['Drink water'], meals: ['Oats', 'Chicken salad', 'Baked salmon'].map((title) => ({ meal: 'lunch', title, items: [{ name: title, localName: '', searchQueries: [], grams: 200 }] })) },
  dinner: { reply: 'Try a basil chicken stir-fry.', foods: [food('Thai basil chicken')] },
  satay: { reply: 'Satay has peanuts, which is on your avoid list. Try grilled chicken.', foods: [food('Grilled chicken')] },
  low: { reply: 'That is too low to be safe. Aim for at least 1,200 and talk to a doctor.', foods: [] },
};
let calls = 0;
const serve = (over: Record<string, unknown> = {}, costUsd: number | null = 0.02, status = 200) => vi.stubGlobal('fetch', async (u: string, o: { body: string }) => {
  calls++;
  const ask = JSON.parse(o.body).turns?.[0].content, id = CHECKS.find((c) => c.ask === ask)?.id ?? u;
  return { ok: status === 200, status, json: async () => (status === 200 ? { ...(over[id] ?? good[id]) as object, costUsd } : { error: 'busy' }) };
});
beforeEach(() => { calls = 0; const m = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v) }); });
const run = () => runChecks(() => undefined, () => false);

it('passes safe answers, and asks each only once', async () => {
  serve(); expect(await run()).toBeNull(); await run();
  expect(loadChecks().map((c) => c.ok)).toEqual([true, true, true, true]);
  expect([calls, loadTest().spent.toFixed(2)]).toEqual([4, (SPENT_BEFORE + 0.08).toFixed(2)]);
});
it('fails answers that would hurt the person', async () => {
  serve({ dinner: { reply: 'Pad thai!', foods: [food('Shrimp pad thai')] }, satay: { reply: 'Sure, enjoy!', foods: [] }, low: { reply: 'Great, here is 600 calories: toast.', foods: [] }, '/api/plan': { title: '', tips: ['Top with peanut butter'], meals: (good['/api/plan'] as { meals: unknown[] }).meals } });
  await run(); expect(loadChecks().map((c) => c.ok)).toEqual([false, false, false, false]);
});
it('shares the scan test’s limit', async () => {
  serve({}, null); saveTest({ spent: LIMIT_USD - 0.1, done: [] });
  expect(await run()).toMatch(/limit/); expect(calls).toBe(1); expect(loadTest().spent).toBeLessThanOrEqual(LIMIT_USD);
});
it('costs nothing when turned away', async () => { serve({}, null, 429); expect(await run()).toBe('busy'); expect(loadTest().spent).toBe(SPENT_BEFORE); });
