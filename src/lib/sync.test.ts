import { describe, expect, it } from 'vitest';
import { mergeSnapshots } from './sync';

const now = Date.UTC(2026, 10, 16);
const e = (id: string, loggedAt: number, extra = {}) => ({ id, loggedAt, date: '2026-11-16', grams: 100, ...extra });

describe('merging two devices', () => {
  it('keeps food logged on both devices (the "disappearing food" bug)', () => {
    const phone = { entries: [e('lunch', now - 3000)] };
    const tablet = { entries: [e('snack', now - 2000)] };
    const m = mergeSnapshots(phone, tablet, now - 3000, now - 2000, now);
    expect(m.entries!.map((x) => x.id).sort()).toEqual(['lunch', 'snack']);
  });
  it('day notes: both devices’ notes are kept, the later edit wins, a cleared note stays cleared', () => {
    const phone = { dayNotes: { '2026-11-16': { text: 'Felt great', updatedAt: now - 1000 }, '2026-11-15|lunch': { text: '', updatedAt: now - 100 } } };
    const tablet = { dayNotes: { '2026-11-16': { text: 'old', updatedAt: now - 9000 }, '2026-11-15|lunch': { text: 'too salty', updatedAt: now - 9000 }, '2026-11-14': { text: 'trip', updatedAt: now - 9000 } } };
    const m = mergeSnapshots(phone, tablet, now - 9000, now - 10, now);
    expect(Object.fromEntries(Object.entries(m.dayNotes!).map(([k, v]) => [k, v.text]))).toEqual({ '2026-11-16': 'Felt great', '2026-11-15|lunch': '', '2026-11-14': 'trip' });
  });
  it('saved posts: kept from both devices, and an unsaved one does not come back', () => {
    const m = mergeSnapshots({ savedPosts: [{ id: 'a', createdAt: now - 5000 }], deleted: { b: now - 100 } }, { savedPosts: [{ id: 'b', createdAt: now - 9000 }, { id: 'c', createdAt: now - 2000 }] }, now, now - 50, now);
    expect(m.savedPosts!.map((x) => x.id).sort()).toEqual(['a', 'c']);
  });
  it('a newer edit wins, a delete stays deleted', () => {
    const a = { entries: [e('x', now - 9000, { grams: 100, updatedAt: now - 1000 }), e('y', now - 9000)] };
    const b = { entries: [e('x', now - 9000, { grams: 150, updatedAt: now - 5000 }), e('y', now - 9000)], deleted: { y: now - 500 } };
    const m = mergeSnapshots(a, b, now - 1000, now - 500, now);
    expect(m.entries).toEqual([e('x', now - 9000, { grams: 100, updatedAt: now - 1000 })]);
  });
  it('an item re-added after a delete comes back; old tombstones expire', () => {
    const m = mergeSnapshots({ entries: [e('z', now - 100)] }, { deleted: { z: now - 200, old: now - 100 * 864e5 } }, now - 100, now - 200, now);
    expect(m.entries!.map((x) => x.id)).toEqual(['z']);
    expect(m.deleted).toEqual({ z: now - 200 });
  });
  it('weigh-ins merge by date and settings come from the newer copy', () => {
    const a = { profile: { name: 'Old' }, weights: [{ date: '2026-11-01', kg: 80 }], deleted: { 'w:2026-11-02': now - 10 } };
    const b = { profile: { name: 'New' }, weights: [{ date: '2026-11-02', kg: 79 }, { date: '2026-11-03', kg: 78.5 }] };
    const m = mergeSnapshots(a, b, now - 100, now - 50, now);
    expect(m.profile).toEqual({ name: 'New' });
    expect(m.weights!.map((w) => w.date)).toEqual(['2026-11-01', '2026-11-02', '2026-11-03']);
  });
});

describe('settings sync', () => {
  it('keeps the colour you just picked even when the cloud copy is newer overall', async () => {
    const { mergeSnapshots } = await import('./sync');
    const local = { settings: { theme: 'light', accent: 'pink', updatedAt: 2000 } };
    const remote = { settings: { theme: 'light', accent: 'green', updatedAt: 1000 } };
    expect((mergeSnapshots(local, remote, 1500, 3000).settings as { accent: string }).accent).toBe('pink');
    expect((mergeSnapshots(local, { settings: { accent: 'green', updatedAt: 5000 } }, 1500, 3000).settings as { accent: string }).accent).toBe('green');
  });
});

describe('two devices, food diary', () => {
  it('syncing back and forth never doubles food, whichever device goes first', () => {
    let phone: Parameters<typeof mergeSnapshots>[0] = { entries: [e('a', now - 9000), e('b', now - 8000)] }, tablet: typeof phone = { entries: [e('a', now - 9000), e('c', now - 7000)] };
    for (let i = 0; i < 6; i++) { phone = mergeSnapshots(phone, tablet, now - 100 + i, now - 90 + i, now); tablet = mergeSnapshots(tablet, phone, now - 80 + i, now - 70 + i, now); }
    for (const x of [phone, tablet]) expect(x.entries!.map((y) => y.id).sort()).toEqual(['a', 'b', 'c']);
  });
  it('food added offline on both, one edited and one deleted, all settle the same way on both', () => {
    const phone = { entries: [e('a', now - 9000, { grams: 250, updatedAt: now - 200 }), e('off1', now - 500)], deleted: { gone: now - 300 } };
    const tablet = { entries: [e('a', now - 9000, { grams: 180, updatedAt: now - 900 }), e('gone', now - 9000), e('off2', now - 400)] };
    const x = mergeSnapshots(phone, tablet, now - 200, now - 400, now), y = mergeSnapshots(tablet, phone, now - 400, now - 200, now);
    for (const m of [x, y]) { expect(m.entries!.map((z) => z.id).sort()).toEqual(['a', 'off1', 'off2']); expect((m.entries!.find((z) => z.id === 'a') as unknown as { grams: number }).grams).toBe(250); }
  });
  it('a planned meal eaten on one device is eaten on the other, once', () => {
    const plan = e('p', now - 9000, { planned: true }), eaten = e('p', now - 9000, { updatedAt: now - 50 });
    const m = mergeSnapshots({ entries: [plan] }, { entries: [eaten] }, now - 60, now - 50, now); expect(m.entries).toEqual([eaten]);
  });
});
