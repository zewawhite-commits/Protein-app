import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('./premium', () => ({ aiHeaders: async () => ({}) }));
import { canScan, LIMIT_USD, loadTest, PLATES, runTest, score, SET_ASIDE, SPENT_BEFORE } from './scanTest';

const answer = (costUsd: number | null | undefined, ok = true, status = ok ? 200 : 502) => ({ ok, status, json: async () => (ok ? { isFood: true, photoQuality: 'good', items: [], note: '', costUsd } : { error: 'busy' }) });
let calls = 0;
const serve = (reply: () => unknown) => vi.stubGlobal('fetch', async (u: string) => { if (String(u).includes('scan-test/')) return { ok: true, arrayBuffer: async () => new ArrayBuffer(4) }; calls++; return reply(); });
beforeEach(() => { calls = 0; const m = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v) }); });

it('scans every plate once when scans are cheap', async () => {
  serve(() => answer(0.02));
  expect(await runTest(() => undefined, () => false, 0)).toBeNull();
  expect([calls, loadTest().done.length, loadTest().spent.toFixed(2)]).toEqual([PLATES.length, PLATES.length, (SPENT_BEFORE + 0.02 * PLATES.length).toFixed(2)]);
  await runTest(() => undefined, () => false, 0);
  expect(calls).toBe(PLATES.length);
});
it.each([[0.18], [0.12], [null], [undefined]])('never goes past the limit, however often it is pressed (cost %s)', async (cost) => {
  serve(() => answer(cost));
  for (let i = 0; i < 5; i++) await runTest(() => undefined, () => false, 0);
  expect(loadTest().spent).toBeLessThanOrEqual(LIMIT_USD + 1e-9);
  expect(SPENT_BEFORE + calls * (cost ?? SET_ASIDE)).toBeLessThanOrEqual(LIMIT_USD + 1e-9);
  expect(canScan(loadTest())).toBe(false);
});
it('a failed scan still counts, in case it was charged', async () => {
  serve(() => answer(null, false));
  for (let i = 0; i < 30; i++) await runTest(() => undefined, () => false, 0);
  expect(calls).toBeLessThanOrEqual(5);
  expect(loadTest().spent).toBeLessThanOrEqual(LIMIT_USD + 1e-9);
});
it('scores against the weighed meal', () => {
  const p = PLATES[0];
  expect(score([{ id: p.id, kcal: p.kcal * 1.1, grams: p.grams, protein: p.protein, foods: [] }])).toMatchObject({ n: 1, within25: 1, gramsPct: 0 });
});

it('a scan turned away before it starts costs nothing', async () => {
  serve(() => answer(null, false, 429));
  expect(await runTest(() => undefined, () => false, 0)).toBe('busy');
  expect(loadTest().spent).toBe(SPENT_BEFORE);
});
