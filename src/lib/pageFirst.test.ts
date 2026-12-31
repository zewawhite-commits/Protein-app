import { afterEach, describe, expect, it, vi } from 'vitest';
import { mapInSteps, pageShown } from './pageFirst';

afterEach(() => { vi.unstubAllGlobals(); });
const page = (booting: () => boolean, kids = 1) => ({ getElementById: () => ({ childElementCount: kids }), querySelector: () => (booting() ? {} : null) });

describe('the page comes before the food list', () => {
  it('waits while the screen is still loading, then goes on', async () => {
    let loading = true; vi.stubGlobal('document', page(() => loading));
    let done = false; const w = pageShown(2000).then(() => { done = true; });
    await new Promise((r) => setTimeout(r, 120)); expect(done).toBe(false);
    loading = false; await w; expect(done).toBe(true);
  });
  it('never waits for ever', async () => {
    vi.stubGlobal('document', page(() => true));
    const t = Date.now(); await pageShown(150); expect(Date.now() - t).toBeLessThan(600);
  });
  it('works in steps with the same result and order, letting other things run in between', async () => {
    vi.stubGlobal('document', page(() => false));
    let between = 0; const i = setInterval(() => { between++; }, 1);
    const slow = (x: number) => { const t = performance.now(); while (performance.now() - t < 0.1); return x * 2; };
    const list = Array.from({ length: 1500 }, (_, k) => k);
    expect(await mapInSteps(list, slow)).toEqual(list.map((x) => x * 2)); clearInterval(i);
    expect(between).toBeGreaterThan(2);
  });
});
