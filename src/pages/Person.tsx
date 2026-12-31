import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Loader2, Share } from 'lucide-react';
import { useMe } from '@/lib/me';
import { goBack } from '@/lib/back';
import { person, type FullProfile } from '@/lib/social';
import { shareProfile } from '@/lib/shareProfile';
import { BackButton } from '@/components/BackHeader';
import { SignInButtons } from '@/components/SignIn';
import { PersonMenu, VisitorProfile } from '@/components/social/ProfileView';
import { SetUpFirst } from '@/components/social/SetUpFirst';

/** /u/username: anyone's profile, opened from a post, a comment, search, Discover or a shared link. */
export default function Person() {
  const nav = useNavigate(), { who = '' } = useParams();
  const { session, id: me, me: mine, rich } = useMe();
  const [p, setP] = useState<FullProfile | null | undefined>(undefined), [err, setErr] = useState(false), [again, setAgain] = useState(0);
  const ok = !!mine?.username;
  useEffect(() => {
    if (!ok) return;
    let live = true; setP(undefined); setErr(false); window.scrollTo(0, 0);
    person(who).then((r) => { if (live) setP(r); }, () => { if (live) { setErr(true); setP(null); } });
    return () => { live = false; };
  }, [who, ok, again]);
  if (p && p.user_id === me) return <Navigate to="/profile" replace />;
  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-16">
      <header className="pt-safe flex items-center justify-between pb-4">
        <BackButton onClick={() => goBack(nav, '/feed')} />
        {p && <span className="-mr-2 flex">{p.username && <button onClick={() => void shareProfile(p.display_name, p.username!)} className="grid h-11 w-11 place-items-center rounded-full" aria-label="Share profile"><Share size={21} /></button>}<PersonMenu p={p} /></span>}
      </header>
      {session === null ? <div className="card p-5"><p className="mb-3 font-semibold">Sign in to see this profile</p><SignInButtons /></div>
        : session && mine !== undefined && !ok ? <SetUpFirst />
        : p === undefined ? <p className="flex justify-center py-16 text-silver" aria-label="Loading"><Loader2 className="animate-spin" /></p>
        : p === null ? <div className="py-14 text-center"><p className="text-silver">{err ? 'This profile couldn’t load. Check your connection.' : 'This profile isn’t available.'}</p>{err && <button onClick={() => setAgain((n) => n + 1)} className="btn-ghost mt-4">Try again</button>}</div>
        : <VisitorProfile p={p} me={me!} rich={rich} />}
    </div>
  );
}
