import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Lock, MessageCircle, UserMinus } from 'lucide-react';
import { useFollows } from '@/lib/follows';
import { profilesFor, type Found } from '@/lib/social';
import { Requests } from '@/pages/People';
import { FollowButton } from '../FollowButton';
import { toast } from '../fx';
import { PersonRow } from './PersonRow';

/** Who I follow and who follows me, to manage. Nobody else can open this, and no count is shown to anyone. */
export function Connections() {
  const { following, followers, remove } = useFollows();
  const [who, setWho] = useState<Map<string, Omit<Found, 'user_id'>> | null>(null);
  const ids = useMemo(() => [...new Set([...following, ...followers])], [following, followers]);
  // Someone unfollowed here stays in the list until you leave, so a slip is one tap to undo.
  const [seen, setSeen] = useState<string[]>([]);
  useEffect(() => { setSeen((s) => [...new Set([...s, ...ids])]); }, [ids]);
  const key = seen.join();
  useEffect(() => { profilesFor(seen).then(setWho, () => setWho(new Map())); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = useRef<{ f: Set<string>; r: Set<string> } | null>(null);
  if (!start.current && ids.length) start.current = { f: new Set(following), r: new Set(followers) };
  const f = (id: string) => following.has(id) || !!start.current?.f.has(id), r = (id: string) => followers.has(id);
  const row = (id: string, right?: React.ReactNode) => { const p = who?.get(id); return p && <PersonRow key={id} p={{ ...p, user_id: id }} right={<span className="flex shrink-0 items-center gap-1"><FollowButton id={id} name={p.display_name} />{right}</span>} />; };
  const part = (title: string, list: string[], right?: (id: string) => React.ReactNode) => list.length > 0 && <section className="mt-5"><h2 className="text-[15px] font-bold">{title}</h2><ul className="divide-y divide-line">{list.map((id) => row(id, right?.(id)))}</ul></section>;
  const drop = (id: string) => <button onClick={() => { if (confirm('Remove this follower? They won’t be told.')) remove(id).then(() => toast('Removed'), (e: Error) => toast(e.message)); }} className="grid h-11 w-9 place-items-center rounded-full text-silver" aria-label="Remove follower"><UserMinus size={17} /></button>;
  const chat = (id: string) => <Link to={`/messages?with=${id}`} className="grid h-11 w-9 place-items-center rounded-full text-accent" aria-label="Chat"><MessageCircle size={19} /></Link>;
  return (
    <div data-testid="connections">
      <p className="mt-3 flex items-center gap-1.5 text-[13px] text-silver"><Lock size={13} /> Only you can see this</p>
      <Requests />
      {seen.length > 0 && !who ? <p className="flex justify-center py-12 text-silver" aria-label="Loading"><Loader2 className="animate-spin" /></p> : (
        <>
          {part('You follow each other', seen.filter((id) => f(id) && r(id)), chat)}
          {part('Following', seen.filter((id) => f(id) && !r(id)))}
          {part('Followers', seen.filter((id) => !f(id) && r(id)), drop)}
        </>
      )}
      <Link to="/people" className="btn-ghost mt-6 w-full" data-testid="find-more">Discover people</Link>
    </div>
  );
}
