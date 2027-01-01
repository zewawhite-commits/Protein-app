import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Accounts from '../_lib/accounts.js';

const DAY = 864e5, none = { proUntil: 0, trialUsed: true, referredBy: null, referrals: 0, rewardUntil: 0 };
let who: { id: string; email: string; createdAt: number; perks: Record<string, unknown> } | null = null, ready = true;
type Row = { id: string; draft: unknown; live: unknown; hidden: boolean };
let table: Map<string, Row> = new Map(), dbError: { code?: string; message: string } | null = null;
// The one table it uses, in memory. What the real table allows is tested in Postgres (supabase/tests/wellness.sql).
const db = { from: () => ({ select: () => ({ order: () => ({ range: async () => (dbError ? { data: null, error: dbError } : { data: [...table.values()].map((r) => structuredClone(r)), error: null }) }) }), upsert: async (r: Row) => { if (!dbError) table.set(r.id, structuredClone(r)); return { error: dbError }; } }) };
vi.mock('../_lib/accounts.js', async (real) => ({ ...(await real<typeof Accounts>()), accountsConfigured: () => ready, userFromToken: async () => who, admin: () => db }));
import { signPass } from '../_lib/premium.js';
import { GET, POST } from '../usage.js';
import { forget } from '../_lib/wellness/serve.js';
import { editable, GUIDES } from '../_lib/wellness/index.js';

const person = (perks = {}) => ({ id: 'u1', email: 'ada@example.com', createdAt: 0, perks: { ...none, ...perks } });
const pass = (o = {}) => signPass({ email: 'ada@example.com', cid: 1, plan: 'PLN', tier: 'plus', exp: Date.now() + DAY, uid: 'u1', ...o });
const open = async (id = 'acne', token?: string) => { const r = await GET(new Request(`https://x.test/api/usage?guide=${id}`, { headers: { 'x-user-token': 't', ...(token && { authorization: `Bearer ${token}` }) } })); return { status: r.status, text: await r.text() }; };

describe('the Wellness Library is for members', () => {
  beforeEach(() => { process.env.PREMIUM_TOKEN_SECRET = 'test-secret-that-is-long-enough'; process.env.ADMIN_EMAILS = 'boss@example.com'; who = person(); ready = true; table = new Map(); dbError = null; forget(); });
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

describe('the owner’s editor', () => {
  const boss = () => { who = { ...person(), email: 'boss@example.com' }; };
  const call = async (q: string) => { const r = await GET(new Request(`https://x.test/api/usage?${q}`, { headers: { 'x-user-token': 't' } })); return { status: r.status, d: await r.json() }; };
  const post = async (body: unknown) => { const r = await POST(new Request('https://x.test/api/usage', { method: 'POST', headers: { 'x-user-token': 't' }, body: typeof body === 'string' ? body : JSON.stringify(body) })); return { status: r.status, d: await r.json() }; };
  const article = (o = {}) => ({ ...JSON.parse(JSON.stringify(editable(GUIDES.find((g) => g.id === 'honey')!))), id: 'rice-water', title: 'Rice water', next: ['acne'], ...o });
  beforeEach(() => { process.env.PREMIUM_TOKEN_SECRET = 'test-secret-that-is-long-enough'; process.env.ADMIN_EMAILS = 'boss@example.com'; who = person({ proUntil: Date.now() + DAY }); ready = true; table = new Map(); dbError = null; forget(); });

  it('nobody but the owner can see or change anything, signed in, on Plus or not', async () => {
    for (const w of [null, person(), person({ proUntil: Date.now() + DAY })]) { who = w; for (const q of ['manage=1', 'manage=honey']) expect(await call(q)).toEqual({ status: 404, d: { error: 'Not found.' } }); for (const d of ['save', 'publish', 'unpublish', 'republish', 'discard']) expect((await post({ do: d, id: 'honey', guide: article() })).status).toBe(404); }
    expect(table.size).toBe(0);
  });
  it('a draft is not reachable by a member, by its address or in the list; publishing makes it so', async () => {
    boss(); expect((await post({ do: 'save', guide: article() })).status).toBe(200); const draft = (await call('manage=rice-water')).d; expect(draft).toMatchObject({ draft: true, published: false });
    who = person({ proUntil: Date.now() + DAY }); expect((await open('rice-water')).status).toBe(404); expect((await call('library=1')).d).toEqual({ hidden: [], items: [] });
    boss(); expect((await post({ do: 'publish', guide: article() })).status).toBe(200);
    who = person({ proUntil: Date.now() + DAY }); const r = await open('rice-water'); expect(r.status).toBe(200); expect(JSON.parse(r.text).next).toEqual(['acne']);
    const list = (await call('library=1')).d; expect(list.items).toHaveLength(1); expect(list.items[0]).toMatchObject({ id: 'rice-water', title: 'Rice water' }); expect(JSON.stringify(list)).not.toMatch(/body|safety|steps/);
    who = person(); expect((await open('rice-water')).status).toBe(402);
  });
  it('editing a live guide as a draft leaves the live one alone until it’s published', async () => {
    boss(); const g = (await call('manage=honey')).d.guide; await post({ do: 'save', guide: { ...g, help: 'NEW WORDS' } }); expect((await open('honey')).text).not.toMatch(/NEW WORDS/);
    await post({ do: 'discard', id: 'honey' }); expect((await call('manage=honey')).d.guide.help).not.toBe('NEW WORDS');
    await post({ do: 'publish', guide: { ...g, help: 'NEW WORDS' } }); expect((await open('honey')).text).toMatch(/NEW WORDS/);
  });
  it('a taken-down guide is gone everywhere, for members and as a related guide, and can come back', async () => {
    boss(); const near = GUIDES.find((g) => g.next.includes('honey'))!.id; expect(JSON.parse((await open(near)).text).next).toContain('honey');
    await post({ do: 'unpublish', id: 'honey' }); expect((await open('honey')).status).toBe(404); expect((await call('library=1')).d.hidden).toEqual(['honey']); expect(JSON.parse((await open(near)).text).next).not.toContain('honey');
    await post({ do: 'save', guide: article({ id: 'honey' }) }); expect((await open('honey')).status).toBe(404);
    await post({ do: 'republish', id: 'honey' }); expect((await open('honey')).status).toBe(200);
  });
  it('an unfinished article can be saved but not published', async () => {
    boss(); const r = await post({ do: 'publish', guide: article({ src: [], sum: 'It cures acne fast and for ever.' }) }); expect(r.status).toBe(400); expect(r.d.problems.length).toBeGreaterThanOrEqual(2); expect(table.size).toBe(0);
    expect((await post({ do: 'save', guide: { id: 'half', title: 'Half' } })).status).toBe(200);
    for (const bad of ['{', '[]', 'null', { do: 'save', guide: { id: '../x' } }, { do: 'drop' }, { do: 'unpublish', id: 'nope' }, { do: 'unpublish', id: '__proto__' }]) expect((await post(bad)).status, JSON.stringify(bad)).toBe(400);
    expect((await post({ do: 'save', guide: article({ help: 'x'.repeat(70_000) }) })).status).toBe(413);
  });
  it('before the table exists the built-in library works; if the database is down it closes instead of guessing', async () => {
    dbError = { code: 'PGRST205', message: 'no table' }; expect((await open('honey')).status).toBe(200); expect((await call('library=1')).d.items).toEqual([]); boss(); expect((await post({ do: 'save', guide: article() })).d.error).toMatch(/isn’t set up yet/);
    forget(); dbError = { code: '57014', message: 'timeout' }; expect((await open('honey')).status).toBe(503); expect((await call('library=1')).status).toBe(503);
  });
});
