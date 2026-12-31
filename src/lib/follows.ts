import { create } from 'zustand';
import { answerRequest, followRequests, followers as loadFollowers, following as loadFollowing, removeFollower, setFollow, type FollowState } from './social';

/** Who I follow, who I've asked, who follows me and who is waiting: one copy for the whole app, so every button agrees. */
interface Follows {
  following: Set<string>; sent: Set<string>; followers: Set<string>; waiting: string[]; at: number; ver: number; busy: Set<string>;
  load: (force?: boolean) => Promise<void>;
  set: (id: string, on: boolean) => Promise<FollowState>;
  answer: (id: string, accept: boolean) => Promise<void>;
  remove: (id: string) => Promise<void>;
  clear: () => void;
}
const EMPTY = { following: new Set<string>(), sent: new Set<string>(), followers: new Set<string>(), waiting: [] as string[], at: 0, ver: 0, busy: new Set<string>() };
const withId = (s: Set<string>, id: string, on: boolean) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; };

export const useFollows = create<Follows>((put, get) => ({
  ...EMPTY,
  load: async (force) => {
    if (!force && Date.now() - get().at < 20_000) return;
    const ver = get().ver;
    put({ at: Date.now() });
    const [f, r, req] = await Promise.all([loadFollowing(), loadFollowers(), followRequests()]);
    // Something tapped while this was loading wins over the older answer.
    if (get().ver !== ver) return;
    put({ following: f, followers: r, sent: new Set(req.sent), waiting: req.waiting });
  },
  set: async (id, on) => {
    const { following, sent, busy } = get();
    if (busy.has(id)) return following.has(id) ? 'following' : sent.has(id) ? 'requested' : 'none';
    put({ ver: get().ver + 1, busy: withId(busy, id, true), following: withId(following, id, on), ...(on ? {} : { sent: withId(sent, id, false) }) });
    try {
      const state = await setFollow(id, on);
      put({ ver: get().ver + 1, following: withId(get().following, id, state === 'following'), sent: withId(get().sent, id, state === 'requested') });
      return state;
    } catch (e) {
      put({ following: withId(get().following, id, following.has(id)), sent: withId(get().sent, id, sent.has(id)) });
      throw e;
    } finally { put({ busy: withId(get().busy, id, false) }); }
  },
  answer: async (id, accept) => {
    await answerRequest(id, accept);
    put({ ver: get().ver + 1, waiting: get().waiting.filter((x) => x !== id), ...(accept ? { followers: withId(get().followers, id, true) } : {}) });
  },
  remove: async (id) => { await removeFollower(id); put({ ver: get().ver + 1, followers: withId(get().followers, id, false) }); },
  clear: () => put({ ...EMPTY }),
}));
/** The one follow state for a person. */
export const useFollowState = (id: string): FollowState => useFollows((s) => (s.following.has(id) ? 'following' : s.sent.has(id) ? 'requested' : 'none'));
