import { describe, expect, it } from 'vitest';
import { threads, type Comment } from './social';

const c = (id: string, parent_id?: string): Comment => ({ id, parent_id, post_id: 'p', user_id: 'u', body: id, created_at: '', likes: 0, liked: false });
const shape = (l: Comment[]) => threads(l).map((t) => [t.top.id, ...t.replies.map((r) => r.id)]);

describe('comment threads', () => {
  it('puts replies, and replies to replies, under the comment that started it', () => {
    expect(shape([c('a'), c('b'), c('a1', 'a'), c('b1', 'b'), c('a2', 'a1')])).toEqual([['a', 'a1', 'a2'], ['b', 'b1']]);
  });
  it('keeps a reply whose comment is hidden, and works before replies are set up in the database', () => {
    expect(shape([c('x1', 'gone'), c('x2', 'x1'), c('y')])).toEqual([['x1', 'x2'], ['y']]);
  });
});
