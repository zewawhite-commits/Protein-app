import { describe, expect, it } from 'vitest';
import { aiTrouble, firstThisHour } from '../_lib/tellOwner.js';
import { ring } from '../_lib/alerts.js';

describe('telling the owner when something breaks', () => {
  it('speaks up for real trouble, not a busy moment', () => {
    expect(aiTrouble({ status: 401 })).toBe('aiAccount'); expect(aiTrouble({ status: 400, message: 'Your credit balance is too low' })).toBe('aiAccount');
    expect(aiTrouble({ status: 429 })).toBeNull(); expect(aiTrouble({ status: 529 })).toBeNull(); expect(aiTrouble({ status: 500 })).toBe('ai'); expect(aiTrouble(new Error('no answer'))).toBe('ai');
  });
  it('once an hour for each kind', async () => {
    const used = new Map<string, number>(); const count = async (k: string, limit: number) => { const n = (used.get(k) ?? 0) + 1; if (n > limit) return -1; used.set(k, n); return limit - n; };
    const at = new Date('2026-01-01T10:05:00Z');
    expect(await firstThisHour('app', at, count)).toBe(true); expect(await firstThisHour('app', at, count)).toBe(false); expect(await firstThisHour('ai', at, count)).toBe(true);
    expect(await firstThisHour('app', new Date('2026-01-01T11:00:00Z'), count)).toBe(true); expect(await firstThisHour('app', at, async () => Infinity)).toBe(false);
    const slow = []; for (let i = 0; i < 7; i++) slow.push(await firstThisHour('foods', at, count, 5));
    expect(slow).toEqual([false, false, false, false, true, false, false]);
  });
  it('one dead phone doesn’t stop the others', async () => {
    const sent: string[] = []; await ring([{ endpoint: 'a', p256dh: '', auth: '' }, { endpoint: 'b', p256dh: '', auth: '' }], { title: 't', link: '/owner', tag: 'x' }, async (p) => { if (p.endpoint === 'a') throw new Error('gone'); sent.push(p.endpoint); });
    expect(sent).toEqual(['b']);
  });
});
