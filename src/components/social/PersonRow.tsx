import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { personLink, type Found } from '@/lib/social';
import { Avatar } from '../Avatar';
import { FollowButton } from '../FollowButton';

/** Someone in a list: photo, name, @username, what they're into, and Follow. Tap for their profile. */
export function PersonRow({ p, right }: { p: Found; right?: ReactNode }) {
  return (
    <li className="flex items-center gap-3 py-2.5" data-testid="person">
      <Link to={personLink(p)} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar name={p.display_name} color={p.avatar} photoUrl={p.photoUrl} size={50} />
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 text-[16px] font-semibold leading-snug"><span className="truncate">{p.display_name}</span>{p.is_private && <Lock size={13} className="shrink-0 text-silver" aria-label="Private profile" />}</span>
          {p.username && <span className="block truncate text-[14px] text-silver">@{p.username}</span>}
          {!!p.interests?.length && <span className="block truncate text-[13px] text-silver">{p.interests.slice(0, 3).join(' · ')}</span>}
        </span>
      </Link>
      {right ?? <FollowButton id={p.user_id} name={p.display_name} />}
    </li>
  );
}
