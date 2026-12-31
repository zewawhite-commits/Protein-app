import { useFollows, useFollowState } from '@/lib/follows';
import { cx } from './ui';
import { haptic, toast } from './fx';

/** The one follow button: on posts, in search and Discover, and on profiles. They all read the same state. */
export function FollowButton({ id, name, big }: { id: string; name: string; big?: boolean }) {
  const state = useFollowState(id);
  const busy = useFollows((s) => s.busy.has(id));
  const tap = async () => {
    if (busy) return;
    haptic();
    try {
      const now = await useFollows.getState().set(id, state === 'none');
      toast(now === 'following' ? `Following ${name}` : now === 'requested' ? `Request sent to ${name}` : state === 'requested' ? 'Request cancelled' : 'Unfollowed');
    } catch (e) { toast((e as Error).message); }
  };
  const label = state === 'following' ? 'Following' : state === 'requested' ? 'Requested' : 'Follow';
  return (
    <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); void tap(); }} aria-pressed={state !== 'none'} aria-busy={busy}
      aria-label={state === 'following' ? `Following ${name}. Tap to unfollow` : state === 'requested' ? `Requested to follow ${name}. Tap to cancel` : `Follow ${name}`}
      className={big ? cx(state === 'none' ? 'btn-primary' : 'btn-ghost', 'w-full') : cx('h-9 shrink-0 rounded-full px-3.5 text-[14px] font-semibold transition active:scale-95', state === 'none' ? 'bg-accent/10 text-accent' : 'bg-raised text-silver')} data-testid="follow">
      {label}
    </button>
  );
}
