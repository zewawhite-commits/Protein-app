import { create } from 'zustand';
import { useEffect } from 'react';
import { useSession } from './account';
import { joinCommunity, myProfile, richPosts, type FullProfile } from './social';
import { useFollows } from './follows';

/** My public profile, loaded once and shared by the Feed, Create Post, people and Profile. undefined = still loading. */
interface Me { id?: string; me: FullProfile | null | undefined; rich: boolean; error: string; load: (id: string, force?: boolean) => Promise<void>; clear: () => void }
let joined = '';
export const useMeStore = create<Me>((put, get) => ({
  me: undefined, rich: false, error: '',
  load: async (id, force) => {
    if (!force && get().id === id && get().me !== undefined) return;
    if (get().id !== id) { useFollows.getState().clear(); put({ id, me: undefined, error: '' }); }
    try {
      const [me, rich] = await Promise.all([myProfile(), richPosts()]);
      if (me?.username && joined !== id) { await joinCommunity(); joined = id; }
      put({ me: me as FullProfile | null, rich, error: '' });
    } catch (e) { put({ me: get().me ?? null, error: (e as Error).message }); }
  },
  clear: () => { joined = ''; useFollows.getState().clear(); put({ id: undefined, me: undefined, error: '' }); },
}));

/** Session and profile together, plus who I follow. */
export function useMe() {
  const session = useSession();
  const { me, rich, error, load } = useMeStore();
  const id = session?.user.id;
  useEffect(() => {
    if (id) { void load(id); void useFollows.getState().load(); }
    else if (session === null) useMeStore.getState().clear();
  }, [id, session, load]);
  return { session, id, me: id ? me : null, rich, error, reload: () => (id ? load(id, true) : Promise.resolve()) };
}
