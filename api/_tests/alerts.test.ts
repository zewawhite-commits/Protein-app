import { createECDH, createPublicKey } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { cleanPhone, passOn, pushKeys, wording } from '../_lib/alerts.js';

const ec = createECDH('prime256v1'); ec.generateKeys();
const keys = { p256dh: ec.getPublicKey('base64url'), auth: Buffer.alloc(16, 7).toString('base64url') };

describe('phone alerts', () => {
  it('works out the same valid signing keys every time, from the server’s own secret', () => {
    const a = pushKeys('server-secret')!, b = pushKeys('server-secret')!;
    expect(a).toEqual(b); expect(pushKeys('another')!.publicKey).not.toBe(a.publicKey); expect(pushKeys('')).toBeNull();
    const pub = Buffer.from(a.publicKey, 'base64url'); expect(pub).toHaveLength(65);
    expect(() => createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') } })).not.toThrow();
  });
  it('only accepts addresses at the browsers’ own alert services', () => {
    expect(cleanPhone({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys })).toMatchObject({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc' });
    expect(cleanPhone({ endpoint: 'https://web.push.apple.com/abc', keys })).not.toBeNull();
    for (const endpoint of ['http://fcm.googleapis.com/x', 'https://evil.example/x', 'https://fcm.googleapis.com.evil.example/x', 'https://fcm.googleapis.com:8443/x', 'https://169.254.169.254/x', 'https://a@evil.example/fcm.googleapis.com', 'nonsense']) expect(cleanPhone({ endpoint, keys })).toBeNull();
    expect(cleanPhone({ endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'short', auth: 'x' } })).toBeNull(); expect(cleanPhone(null)).toBeNull();
  });
  it('says who and what, never the message itself', () => {
    expect(wording('message', 'Ama', 'u1', '55')).toEqual({ title: 'Ama sent you a message', link: '/messages?with=u1' });
    expect(wording('reply', 'Ama', 'u1', 'p9#c3')?.link).toBe('/post/p9');
    expect(wording('security', 'Ama', 'u1', null)).toBeNull();
  });
  it('sends each notice to that person’s phones only, and forgets phones that are gone', async () => {
    const phones = [{ endpoint: 'one', p256dh: 'k', auth: 'a', user_id: 'bo' }, { endpoint: 'two', p256dh: 'k', auth: 'a', user_id: 'bo' }, { endpoint: 'three', p256dh: 'k', auth: 'a', user_id: 'cy' }];
    const gone: string[][] = []; let asleep: unknown;
    const db = { from: (t: string) => {
      const q: Record<string, unknown> = {}; let del = false;
      for (const m of ['update', 'eq', 'is', 'gt', 'select']) q[m] = () => q;
      q.delete = () => { del = true; return q; };
      q.in = (_: string, v: string[]) => { if (del) gone.push(v); return q; };
      q.maybeSingle = async () => ({ data: { display_name: 'Ama' } });
      q.then = (ok: (x: unknown) => void) => ok({ data: t === 'notifications' ? [{ id: 1, user_id: 'bo', kind: 'message', ref: '5' }, { id: 2, user_id: 'bo', kind: 'like', ref: '5' }] : t === 'user_data' ? [{ user_id: 'bo', off: ['like'], quiet: asleep }] : phones });
      return q;
    } };
    const sent: string[] = [];
    const n = await passOn(db as never, 'ama', async (p, body) => { if (p.endpoint === 'two') throw Object.assign(new Error('gone'), { statusCode: 410 }); sent.push(`${p.endpoint} ${JSON.parse(body).title}`); });
    expect(n).toBe(1); expect(sent).toEqual(['one Ama sent you a message']); expect(gone).toEqual([['two']]);
    asleep = { from: '22:00', to: '07:00', tz: 'Asia/Dubai' }; sent.length = 0;
    expect(await passOn(db as never, 'ama', async (p) => { sent.push(p.endpoint); }, Date.parse('2027-01-02T20:00:00Z'))).toBe(0); expect(sent).toEqual([]);
    expect(await passOn(db as never, 'ama', async (p) => { sent.push(p.endpoint); }, Date.parse('2027-01-02T08:00:00Z'))).toBe(2);
  });
});
