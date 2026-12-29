import { useState } from 'react';
import { setFollow } from '@/lib/social';
import { cx } from './ui';
import { haptic, toast } from './fx';

/** The one follow button: on posts, in Find people and on profiles. Switches back if saving fails. */
export function FollowButton({ id, name, on, onChange, big }: { id: string; name: string; on: boolean; onChange: (on: boolean) => void; big?: boolean }) {
  const [busy, setBusy] = useState(false);
  const flip = async () => {
    if (busy) return;
    haptic(); setBusy(true); onChange(!on);
    try { await setFollow(id, !on); toast(on ? 'Unfollowed' : `Following ${name}`); } catch (e) { onChange(on); toast((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <button type="button" onClick={() => void flip()} aria-pressed={on} aria-label={on ? `Following ${name}. Tap to unfollow` : `Follow ${name}`}
      className={big ? cx(on ? 'btn-ghost' : 'btn-primary') : cx('h-9 shrink-0 rounded-full px-3.5 text-[14px] font-semibold transition active:scale-95', on ? 'bg-raised text-silver' : 'bg-accent/10 text-accent')} data-testid="follow">
      {on ? 'Following' : 'Follow'}
    </button>
  );
}
