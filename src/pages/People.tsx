import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2, Search, X } from 'lucide-react';
import { useMe } from '@/lib/me';
import { useFollows } from '@/lib/follows';
import { goBack } from '@/lib/back';
import { findPeople, findPosts, profilesFor, type Found, type Post } from '@/lib/social';
import { BackButton } from '@/components/BackHeader';
import { SignInButtons } from '@/components/SignIn';
import { PersonRow } from '@/components/social/PersonRow';
import { PostGrid } from '@/components/social/PostGrid';
import { SetUpFirst } from '@/components/social/SetUpFirst';
import { cx } from '@/components/ui';
import { haptic, toast } from '@/components/fx';

/** Discover people, answer follow requests, and search people and posts. The Feed's search and person-plus icons both open this. */
export default function People() {
  const nav = useNavigate();
  const { session, id: me, me: mine } = useMe();
  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-16">
      <header className="pt-safe flex items-center gap-3 pb-4">
        <BackButton onClick={() => goBack(nav, '/feed')} />
        <h1 className="page-title flex-1">Discover people</h1>
      </header>
      {session === null ? <div className="card p-5"><p className="mb-3 font-semibold">Sign in to find people</p><SignInButtons /></div>
        : !session || mine === undefined ? <p className="flex justify-center py-16 text-silver" aria-label="Loading"><Loader2 className="animate-spin" /></p>
        : !mine?.username ? <SetUpFirst /> : <Find me={me!} />}
    </div>
  );
}

function Find({ me }: { me: string }) {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? ''), [tab, setTab] = useState<'people' | 'posts'>(params.get('show') === 'posts' ? 'posts' : 'people');
  const term = q.trim(), searching = term.replace(/^@/, '').length >= 2;
  const [people, setPeople] = useState<Found[] | null>(null), [posts, setPosts] = useState<Post[] | null>(null), [err, setErr] = useState(''), [again, setAgain] = useState(0);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => { if (params.has('search')) box.current?.focus(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let live = true; setErr('');
    const t = setTimeout(() => {
      // Kept in the address, so coming back from a profile shows the same results.
      setParams((p) => { const n = new URLSearchParams(p); if (searching) n.set('q', term); else n.delete('q'); if (tab === 'posts') n.set('show', 'posts'); else n.delete('show'); return n; }, { replace: true });
      const bad = (e: Error) => { if (live) { setErr(e.message); setPeople((x) => x ?? []); setPosts((x) => x ?? []); } };
      if (searching && tab === 'posts') findPosts(term).then((r) => { if (live) setPosts(r); }, bad);
      else findPeople(searching ? term : '').then((r) => { if (live) setPeople(r); }, bad);
    }, searching ? 300 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [term, searching, tab, again]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = searching && tab === 'posts' ? posts : people;
  return (
    <>
      <label className="relative block">
        <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-silver" />
        <input ref={box} value={q} onChange={(e) => { setQ(e.target.value); setPeople(null); setPosts(null); }} placeholder="Name or @username" aria-label="Search people and posts" className="field !h-12 !pl-11 !pr-11" autoCapitalize="none" autoCorrect="off" data-testid="people-search" />
        {q && <button type="button" onClick={() => { setQ(''); setPeople(null); box.current?.focus(); }} className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full text-silver" aria-label="Clear search"><X size={16} /></button>}
      </label>
      {searching ? (
        <div className="mt-3 flex gap-2">{([['people', 'People'], ['posts', 'Posts']] as const).map(([v, l]) => <button key={v} onClick={() => { haptic(); setTab(v); }} aria-pressed={tab === v} className={cx('chip', tab === v && 'chip-on')}>{l}</button>)}</div>
      ) : <Requests />}
      {!searching && !!list?.length && <h2 className="mt-6 text-[17px] font-bold">People to follow</h2>}
      {list === null ? <p className="flex justify-center py-12 text-silver" aria-label="Loading"><Loader2 className="animate-spin" /></p>
        : err && !list.length ? <div className="py-12 text-center"><p className="text-silver">That didn’t load. Check your connection.</p><button onClick={() => setAgain((n) => n + 1)} className="btn-ghost mt-4">Try again</button></div>
        : !list.length ? <p className="py-12 text-center text-[15px] text-silver" data-testid="nobody">{searching ? (tab === 'posts' ? `No posts mention “${term}”.` : `No one called “${term}”.`) : 'You follow everyone here so far. Search for someone by name.'}</p>
        : searching && tab === 'posts' ? <div className="mt-2"><PostGrid posts={posts!} view="list" me={me} onGone={(id) => setPosts((x) => x?.filter((p) => p.id !== id) ?? null)} /></div>
        : <ul className="mt-1 divide-y divide-line" data-testid="people">{people!.map((p) => <PersonRow key={p.user_id} p={p} />)}</ul>}
    </>
  );
}

/** People waiting to follow me (only when my profile is private). */
export function Requests() {
  const waiting = useFollows((s) => s.waiting), answer = useFollows((s) => s.answer);
  const [who, setWho] = useState<Map<string, Omit<Found, 'user_id'>>>(new Map()), [busy, setBusy] = useState('');
  useEffect(() => { if (waiting.length) profilesFor(waiting).then(setWho, () => undefined); }, [waiting]);
  if (!waiting.length) return null;
  const go = async (id: string, yes: boolean) => { if (busy) return; setBusy(id); haptic(); try { await answer(id, yes); toast(yes ? 'Accepted' : 'Request removed'); } catch (e) { toast((e as Error).message); } finally { setBusy(''); } };
  return (
    <section className="mt-6" data-testid="requests">
      <h2 className="text-[17px] font-bold">Follow requests</h2>
      <ul className="mt-1 divide-y divide-line">
        {waiting.map((id) => { const p = who.get(id); return p && <PersonRow key={id} p={{ ...p, user_id: id }} right={<span className="flex shrink-0 gap-1.5"><button disabled={!!busy} onClick={() => void go(id, true)} className="h-9 rounded-full bg-primary px-3.5 text-[14px] font-semibold text-on-primary">Accept</button><button disabled={!!busy} onClick={() => void go(id, false)} className="h-9 rounded-full bg-raised px-3.5 text-[14px] font-semibold text-silver">Decline</button></span>} />; })}
      </ul>
    </section>
  );
}
