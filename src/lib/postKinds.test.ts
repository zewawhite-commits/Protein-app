import { describe, expect, it } from 'vitest';
import { kindOf, liveStreak, posted, rankForYou, splitPost } from './postKinds';
import type { Post } from './social';

const now = Date.parse('2026-06-10T12:00:00Z'), ago = (h: number) => new Date(now - h * 3600e3).toISOString();
const post = (id: string, h: number, o: Partial<Post> = {}) => ({ id, user_id: 'x', created_at: ago(h), tags: [], ...o }) as unknown as Post;
describe('posts', () => {
  it('never says the title twice', () => {
    expect(splitPost('', 'First line\nMore')).toEqual({ title: 'First line', caption: 'More' });
    expect(splitPost('Title', 'Text')).toEqual({ title: 'Title', caption: 'Text' });
    expect(splitPost('', '', 'New photo')).toEqual({ title: 'New photo', caption: '' });
  });
  it('lifts people I follow and topics I like, with my new post first', () => {
    const list = [post('new', 1), post('followed', 6, { user_id: 'f' }), post('topic', 5, { tags: ['Running'] }), post('mine', 0.5, { user_id: 'me' })];
    expect(rankForYou(list, { me: 'me', follows: new Set(['f']), interests: ['Running'], now }).map((p) => p.id)).toEqual(['mine', 'followed', 'topic', 'new']);
  });
  it('knows an older meal post, plain dates and a streak that has ended', () => {
    expect(kindOf({ kind: null, meal: null, kcal: 300 } as never)).toBe('meal');
    expect(posted(ago(1), now)).toBe('1 hour ago'); expect(posted(ago(72), now)).toBe('3 days ago');
    expect(liveStreak({ streak: 9, last_active: '2026-06-09' }, '2026-06-10')).toBe(9); expect(liveStreak({ streak: 9, last_active: '2026-06-05' }, '2026-06-10')).toBe(0);
  });
});
