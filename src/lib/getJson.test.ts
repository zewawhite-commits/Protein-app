import { afterEach, describe, expect, it, vi } from 'vitest';
import { getJson } from './getJson';

const answers = (...a: (number | 'drop')[]) => { const f = vi.fn(async () => { const x = a.shift()!; if (x === 'drop') throw new TypeError('Failed to fetch'); return new Response(JSON.stringify({ ok: x }), { status: x }); }); vi.stubGlobal('fetch', f); return f; };
afterEach(() => vi.unstubAllGlobals());

describe('reading from the app’s services', () => {
  it('one busy answer or one dropped connection is retried by itself', async () => {
    for (const first of [503, 'drop'] as const) { const f = answers(first, 200); expect(await getJson('/x', undefined, 0)).toEqual({ ok: 200 }); expect(f).toHaveBeenCalledTimes(2); }
  });
  it('gives up after the second failure', async () => {
    for (const two of [[503, 503], ['drop', 'drop'], ['drop', 503]] as const) { const f = answers(...two); await expect(getJson('/x', undefined, 0)).rejects.toThrow(); expect(f).toHaveBeenCalledTimes(2); }
  });
  it('a clear no is not asked again', async () => { const f = answers(404, 200); await expect(getJson('/x', undefined, 0)).rejects.toThrow('404'); expect(f).toHaveBeenCalledTimes(1); });
});
