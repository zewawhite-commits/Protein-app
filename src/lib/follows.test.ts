import { beforeEach, describe, expect, it, vi } from 'vitest';
const api = vi.hoisted(() => ({ setFollow: vi.fn(), answerRequest: vi.fn(), removeFollower: vi.fn(), following: vi.fn(), followers: vi.fn(), followRequests: vi.fn() }));
vi.mock('./social', () => api);
import { useFollows } from './follows';

const s = () => useFollows.getState();
describe('one follow state for the whole app', () => {
  beforeEach(() => { s().clear(); vi.clearAllMocks(); });
  it('ignores a second tap while the first is saving, so nobody is followed twice', async () => {
    let done!: (v: string) => void; api.setFollow.mockReturnValue(new Promise((r) => { done = r; }));
    const first = s().set('a', true); await s().set('a', true);
    expect(api.setFollow).toHaveBeenCalledTimes(1); expect(s().following.has('a')).toBe(true);
    done('following'); await first; expect(s().following.has('a')).toBe(true); expect(s().busy.size).toBe(0);
  });
  it('shows Requested for a private person, not Following', async () => {
    api.setFollow.mockResolvedValue('requested'); await s().set('p', true);
    expect([s().following.has('p'), s().sent.has('p')]).toEqual([false, true]);
  });
  it('goes back to how it was when saving fails', async () => {
    api.setFollow.mockRejectedValue(new Error('offline')); await expect(s().set('a', true)).rejects.toThrow('offline');
    expect(s().following.has('a')).toBe(false); expect(s().busy.size).toBe(0);
  });
});
