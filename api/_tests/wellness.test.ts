import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Accounts from '../_lib/accounts.js';

const DAY = 864e5, none = { proUntil: 0, trialUsed: true, referredBy: null, referrals: 0, rewardUntil: 0 };
let who: { id: string; email: string; createdAt: number; perks: Record<string, unknown> } | null = null, ready = true;
vi.mock('../_lib/accounts.js', async (real) => ({ ...(await real<typeof Accounts>()), accountsConfigured: () => ready, userFromToken: async () => who }));
import { signPass } from '../_lib/premium.js';
import { GET } from '../usage.js';

const person = (perks = {}) => ({ id: 'u1', email: 'ada@example.com', createdAt: 0, perks: { ...none, ...perks } });
const pass = (o = {}) => signPass({ email: 'ada@example.com', cid: 1, plan: 'PLN', tier: 'plus', exp: Date.now() + DAY, uid: 'u1', ...o });
const open = async (id = 'acne', token?: string) => { const r = await GET(new Request(`https://x.test/api/usage?guide=${id}`, { headers: { 'x-user-token': 't', ...(token && { authorization: `Bearer ${token}` }) } })); return { status: r.status, text: await r.text() }; };

describe('the Wellness Library is for members', () => {
  beforeEach(() => { process.env.PREMIUM_TOKEN_SECRET = 'test-secret-that-is-long-enough'; process.env.ADMIN_EMAILS = 'boss@example.com'; who = person(); ready = true; });
  const shut = async (r: { status: number; text: string }, status: number) => { expect(r.status).toBe(status); expect(r.text.length).toBeLessThan(160); expect(r.text).not.toMatch(/body|steps|safety/); };
  it('nobody signed in: asked to sign in, and no guide text', async () => { who = null; await shut(await open(), 401); });
  it('Free: told it comes with Plus, and no guide text', async () => { const r = await open(); await shut(r, 402); expect(JSON.parse(r.text)).toMatchObject({ premium: true }); });
  it('Plus that ran out, or someone else’s Plus, doesn’t open it', async () => {
    await shut(await open('acne', pass({ exp: Date.now() - 1 })), 402); await shut(await open('acne', pass({ uid: 'u2' })), 402); await shut(await open('acne', `${pass()}x`), 402);
    who = person({ proUntil: Date.now() - 1 }); await shut(await open(), 402);
  });
  it('a paid plan, the free trial, invite rewards and the owner open it', async () => {
    const ok = async (r: Promise<{ status: number; text: string }>) => { const x = await r; expect(x.status).toBe(200); const g = JSON.parse(x.text); expect(g.id).toBe('acne'); expect(g.body.length).toBeGreaterThan(0); expect(g.sources[0][1]).toMatch(/^https/); };
    await ok(open('acne', pass()));
    who = person({ proUntil: Date.now() + DAY }); await ok(open());
    who = person({ rewardUntil: Date.now() + DAY }); await ok(open());
    who = { ...person(), email: 'boss@example.com' }; await ok(open());
  });
  it('a guide that doesn’t exist is a plain answer', async () => { await shut(await open('nope', pass()), 404); await shut(await open('__proto__', pass()), 404); });
  it('no accounts set up: closed, not open to everyone', async () => { ready = false; await shut(await open('acne', pass()), 503); });
});
