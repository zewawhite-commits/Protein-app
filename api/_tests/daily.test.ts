import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const counts = new Map<string, number>(); const told: string[] = [];
vi.mock('../_lib/metering.js', () => ({ hit: async (k: string) => { const n = (counts.get(k) ?? 0) + 1; counts.set(k, n); return n; }, aiClient: () => { throw new Error('no AI in tests'); } }));
vi.mock('../_lib/tellOwner.js', () => ({ ownerIds: async () => ['owner'], tellOwner: async (k: string) => { told.push(k); } }));
const { checkPost, picturesOf, readVerdict, PER_DAY } = await import('../_lib/postCheck.js');
const { backUp, backUpPhotos, KEEP_DAYS, NOT_COPIED, TABLES } = await import('../_lib/backup.js');
const { settle } = await import('../_lib/reports.js');

/** A pocket-sized stand-in for the database: rows by table, and files by folder. */
function pretend(start: Record<string, Record<string, unknown>[]> = {}, files: Record<string, Map<string, unknown>> = {}) {
  const rows = { ...start }, banned: string[] = [];
  const from = (t: string) => {
    const where: [string, unknown][] = []; let mode = 'select', change: Record<string, unknown> = {}, range: [number, number] | null = null;
    const hitRows = () => (rows[t] ?? []).filter((r) => where.every(([k, v]) => r[k] === v));
    const run = () => {
      const got = hitRows();
      if (mode === 'delete') rows[t] = (rows[t] ?? []).filter((r) => !got.includes(r)); if (mode === 'update') got.forEach((r) => Object.assign(r, change));
      return { data: range ? got.slice(range[0], range[1] + 1) : got, error: null };
    };
    const q: Record<string, unknown> = { select: () => q, eq: (k: string, v: unknown) => { where.push([k, v]); return q; }, range: (a: number, b: number) => { range = [a, b]; return q; }, delete: () => { mode = 'delete'; return q; }, update: (c: Record<string, unknown>) => { mode = 'update'; change = c; return q; },
      insert: async (r: Record<string, unknown>) => { (rows[t] ??= []).push(r); return { error: null }; }, maybeSingle: async () => ({ data: run().data[0] ?? null }), then: (ok: (v: unknown) => unknown) => Promise.resolve(run()).then(ok) };
    return q;
  };
  const storage = { createBucket: async (b: string) => { files[b] = new Map(); return { error: null }; }, from: (b: string) => ({
    upload: async (n: string, v: unknown) => { if (!files[b]) return { error: { message: 'Bucket not found' } }; files[b].set(n, v); return { error: null }; }, list: async () => ({ data: [...(files[b]?.keys() ?? [])].map((name) => ({ name })) }), remove: async (l: string[]) => { l.forEach((n) => files[b]?.delete(n)); return {}; } }) };
  const auth = { admin: { listUsers: async () => ({ data: { users: [{ id: 'u1', email: 'a@b.c', created_at: 'x', user_metadata: {} }] }, error: null }), updateUserById: async (id: string) => { banned.push(id); return { error: null }; } } };
  return { db: { from, storage, auth } as never, rows, files, banned };
}
const post = (o = {}) => ({ id: '00000000-0000-4000-8000-000000000001', user_id: 'u1', title: 'Lunch', caption: null, photo_path: 'g/u/a.jpg', media: [{ path: 'g/u/a.jpg', type: 'image' }, { path: 'g/u/v.mp4', thumb: 'g/u/v.jpg', type: 'video' }, { path: 'g/u/s.m4a', type: 'audio' }], ...o });
beforeEach(() => { counts.clear(); told.length = 0; });

describe('checking what people post', () => {
  it('looks at photos and the still of a video, never a voice note', () => expect(picturesOf(post())).toEqual(['g/u/a.jpg', 'g/u/v.jpg']));
  it('puts an unsafe post in front of the owner and doesn’t touch the post', async () => {
    const d = pretend({ posts: [post()] });
    expect(await checkPost(d.db, post(), async () => ({ flag: true, reason: 'nudity', why: 'Nudity in the first photo' }))).toBe(true);
    expect(d.rows.reports).toMatchObject([{ reporter: 'owner', target_type: 'image', target_user: 'u1', category: 'inappropriate', details: 'Automatic check: Nudity in the first photo' }]);
    expect(told).toEqual(['posts']); expect(d.rows.posts).toHaveLength(1);
  });
  it('looks once at each version: an edit is looked at again, the same post isn’t', async () => {
    const d = pretend(); let looks = 0; const see = async () => { looks++; return { flag: false, reason: 'none', why: '' }; };
    await checkPost(d.db, post(), see); await checkPost(d.db, post(), see); expect(looks).toBe(1);
    await checkPost(d.db, post({ caption: 'new words' }), see); expect(looks).toBe(2); expect(d.rows.reports).toBeUndefined();
  });
  it('a failed look, or a day over the ceiling, is left for the next run', async () => {
    const d = pretend({ ai_rate: [] }), key = [...['x']]; const p = post();
    await checkPost(d.db, p, async () => { key.push(...counts.keys()); d.rows.ai_rate = [{ key: key[1] }]; throw new Error('busy'); });
    expect(d.rows.ai_rate).toEqual([]); expect(told).toEqual([]);
    counts.clear(); counts.set(`post-checks:${new Date().toISOString().slice(0, 10)}`, PER_DAY); let looked = false;
    await checkPost(d.db, p, async () => { looked = true; return null; }); expect(looked).toBe(false);
  });
  it('reads the answer, and treats a refusal to look as something to look at', () => {
    const say = (text: string) => ({ stop_reason: 'end_turn', content: [{ type: 'text', text }] });
    expect(readVerdict(say('{"flag":false,"reason":"none","why":""}')).flag).toBe(false); expect(readVerdict(say('{"flag":true,"reason":"??","why":"x"}')).reason).toBe('other');
    expect(readVerdict({ stop_reason: 'refusal', content: [] }).flag).toBe(true); expect(() => readVerdict(say('sorry'))).toThrow();
  });
});

describe('what the owner does about a report', () => {
  const report = { id: 5, target_type: 'image', target_id: post().id, target_user: 'u1', status: 'open' };
  const start = () => pretend({ reports: [{ ...report }, { ...report, id: 6 }], posts: [post()] }, { 'post-photos': new Map([['g/u/a.jpg', 1], ['g/u/v.mp4', 1], ['g/u/v.jpg', 1], ['other', 1]]) });
  it('keep leaves it alone', async () => { const d = start(); expect(await settle(d.db, 5, 'keep', 'me')).toBeNull(); expect(d.rows.posts).toHaveLength(1); expect(d.rows.reports.map((r) => r.status)).toEqual(['dismissed', 'dismissed']); });
  it('remove deletes the post and its files only', async () => { const d = start(); expect(await settle(d.db, 5, 'remove', 'me')).toBeNull(); expect(d.rows.posts).toHaveLength(0); expect([...d.files['post-photos'].keys()].filter((k) => k === 'other' || k.endsWith('a.jpg'))).toEqual(['other']); expect(d.banned).toEqual([]); });
  it('suspend stops the account signing in, never the owner’s own', async () => { const d = start(); expect(await settle(d.db, 5, 'suspend', 'u1')).toMatch(/your own/); expect(d.banned).toEqual([]); await settle(d.db, 5, 'suspend', 'me'); expect(d.banned).toEqual(['u1']); });
});

describe('the daily copy', () => {
  it('copies every row, makes its private folder, and drops copies older than two weeks', async () => {
    const d = pretend({ posts: Array.from({ length: 2300 }, (_, id) => ({ id })) });
    const r = await backUp(d.db, new Date('2027-01-20T03:17:00Z')); expect(r).toEqual({ file: '2027-01-20.json.gz', rows: 2300 });
    const saved = JSON.parse(gunzipSync(d.files.backups.get(r.file) as Buffer).toString()); expect(saved.tables.posts).toHaveLength(2300); expect(saved.people[0].id).toBe('u1'); expect(Object.keys(saved.tables)).toEqual(TABLES);
    d.files.backups.set('2027-01-05.json.gz', 1); d.files.backups.set('2027-01-06.json.gz', 1); d.files.backups.set('keep-me.txt', 1);
    await backUp(d.db, new Date('2027-01-20T09:00:00Z')); expect([...d.files.backups.keys()].sort()).toEqual(['2027-01-06.json.gz', '2027-01-20.json.gz', 'keep-me.txt']); expect(KEEP_DAYS).toBe(14);
  });
  it('copies new pictures once, and deletes a copy two weeks after its original went', async () => {
    const files: Record<string, Map<string, unknown>> = { avatars: new Map([['u1/me.jpg', 1]]), 'post-photos': new Map([['g/u1/a.jpg', 1], ['g/u2/b.jpg', 1]]), 'dm-files': new Map(), backups: new Map() };
    const copies: string[] = []; let broken = '';
    const storage = { from: (b: string) => ({
      list: async (at: string, o: { limit: number; offset: number }) => {
        if (b === broken) return { data: null, error: { message: 'timeout' } };
        const names = new Map<string, boolean>(); for (const k of files[b].keys()) if (!at || k.startsWith(`${at}/`)) { const [head, ...more] = (at ? k.slice(at.length + 1) : k).split('/'); names.set(head, !more.length); }
        return { data: [...names].map(([name, file]) => ({ name, id: file ? name : null })).slice(o.offset, o.offset + o.limit), error: null };
      },
      copy: async (p: string, to: string, o: { destinationBucket: string }) => { copies.push(p); files[o.destinationBucket].set(to, files[b].get(p)); return { error: null }; },
      download: async (p: string) => ({ data: files[b].has(p) ? { text: async () => String(files[b].get(p)) } : null }),
      upload: async (p: string, v: unknown) => { files[b].set(p, v); return { error: null }; }, remove: async (l: string[]) => { l.forEach((p) => files[b].delete(p)); return { error: null }; },
    }) };
    const go = (d: string) => backUpPhotos({ storage } as never, new Date(`2027-01-${d}T03:00:00Z`));
    expect(await go('02')).toEqual({ copied: 3, waiting: 0, removed: 0 }); expect(files.backups.has('photos/post-photos/g/u2/b.jpg')).toBe(true);
    files['post-photos'].delete('g/u2/b.jpg'); copies.length = 0;
    expect(await go('03')).toMatchObject({ copied: 0, removed: 0 }); expect(copies).toEqual([]);
    expect(await go('17')).toMatchObject({ removed: 0 }); expect(files.backups.has('photos/post-photos/g/u2/b.jpg')).toBe(true);
    broken = 'post-photos'; await expect(go('25')).rejects.toThrow('timeout'); expect(files.backups.has('photos/post-photos/g/u2/b.jpg')).toBe(true); broken = '';
    expect(await go('18')).toMatchObject({ removed: 1 }); expect([...files.backups.keys()].sort()).toEqual(['photos-gone.json', 'photos/avatars/u1/me.jpg', 'photos/post-photos/g/u1/a.jpg']);
  });
  it('knows every table the app has', () => {
    const made = new Set(readdirSync('supabase').filter((f) => f.endsWith('.sql')).flatMap((f) => [...readFileSync(`supabase/${f}`, 'utf8').matchAll(/create table if not exists public\.(\w+)/gi)].map((m) => m[1])));
    expect([...made].filter((t) => !TABLES.includes(t) && !NOT_COPIED.includes(t))).toEqual([]);
  });
});
