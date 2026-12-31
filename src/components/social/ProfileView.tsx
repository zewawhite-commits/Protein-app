import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Ban, Bookmark, EyeOff, Flag, Flame, LayoutGrid, Loader2, Lock, MessageCircle, MoreHorizontal, SquarePlay, UserMinus, Users } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useFollows, useFollowState } from '@/lib/follows';
import { canChat, postsById, postsOf, profilesFor, type Found, type FullProfile, type Post } from '@/lib/social';
import { block, restrict } from '@/lib/dm';
import { liveStreak } from '@/lib/postKinds';
import { ReportSheet } from '@/components/messages/ReportSheet';
import { Requests } from '@/pages/People';
import { Avatar } from '../Avatar';
import { FollowButton } from '../FollowButton';
import { Sheet, cx, fmt } from '../ui';
import { haptic, toast } from '../fx';
import { More, PostGrid, ViewToggle, usePostView } from './PostGrid';
import { PersonRow } from './PersonRow';

/** Photo, name, @username, interests, bio. The buttons underneath come from whoever is looking. */
export function ProfileHead({ p, photoUrl, children }: { p: { display_name: string; username?: string | null; avatar?: string; photoUrl?: string; bio?: string | null; interests?: string[] | null; is_private?: boolean }; photoUrl?: string; children: React.ReactNode }) {
  return (
    <section data-testid="profile-head">
      <div className="flex items-center gap-4">
        <Avatar name={p.display_name} color={p.avatar} photoUrl={photoUrl ?? p.photoUrl} size={96} />
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-[24px] font-extrabold leading-tight" data-testid="profile-name">{p.display_name}</h1>
          {p.username && <p className="flex items-center gap-1.5 truncate text-[15px] text-silver">@{p.username}{p.is_private && <Lock size={13} aria-label="Private profile" />}</p>}
        </div>
      </div>
      {!!p.interests?.length && <div className="mt-4 flex flex-wrap gap-2" data-testid="profile-interests">{p.interests.map((t) => <span key={t} className="rounded-full bg-raised px-3.5 py-2 text-[14px] font-medium">{t}</span>)}</div>}
      {p.bio && <p className="mt-3 whitespace-pre-line break-words text-[15px] leading-relaxed" data-testid="profile-bio">{p.bio}</p>}
      <div className="mt-4 grid grid-cols-2 gap-2.5">{children}</div>
    </section>
  );
}

/** Current streak, longest streak, total active days: counted from days with food logged. */
export function Activity({ current, longest, total, hidden, to }: { current: number; longest: number; total: number; hidden?: boolean; to?: string }) {
  const cell = (label: string, value: string, big?: boolean) => <span className="min-w-0 px-3 first:pl-0 last:pr-0"><span className="block text-[13px] leading-tight text-ink/70">{label}</span><span className={cx('num block font-bold leading-snug', big ? 'text-[20px] text-accent' : 'text-[17px]')}>{value}</span></span>;
  const days = (n: number) => `${fmt(n)} day${n === 1 ? '' : 's'}`;
  const body = (
    <>
      <Flame size={34} className="shrink-0 text-accent" fill="currentColor" />
      <span className="flex min-w-0 flex-1 justify-between divide-x divide-accent/20">{cell('Streak', days(current), true)}{cell('Longest', days(longest))}{cell('Active days', fmt(total))}</span>
      {hidden && <EyeOff size={16} className="shrink-0 text-silver" aria-label="Only you can see this" />}
    </>
  );
  const cls = 'mt-4 flex w-full items-center gap-3 rounded-[20px] bg-accent/[.07] px-4 py-3.5 text-left';
  return to ? <Link to={to} className={cls} data-testid="activity">{body}</Link> : <div className={cls} data-testid="activity">{body}</div>;
}

type Tab = 'posts' | 'videos' | 'buddies' | 'saved';
const TABS: [Tab, string, typeof Users, boolean][] = [['posts', 'Posts', LayoutGrid, false], ['videos', 'Videos', SquarePlay, false], ['buddies', 'Buddies', Users, true], ['saved', 'Saved', Bookmark, true]];

/** Posts and Videos for everyone; Buddies and Saved only for the owner. */
export function ProfileTabs({ userId, me, name, rich }: { userId: string; me: string; name: string; rich: boolean }) {
  const own = userId === me;
  const [tab, setTab] = useState<Tab>(() => { const t = own ? new URLSearchParams(location.search).get('tab') : null; return TABS.some(([k]) => k === t) ? t as Tab : 'posts'; });
  const [view, setView] = usePostView();
  const tabs = TABS.filter(([k, , , mine]) => (own || !mine) && (rich || k !== 'videos'));
  const pick = (k: Tab) => {
    haptic(); setTab(k);
    // Remembered in the address, so Back from a post returns to the same tab.
    if (own) { const u = new URL(location.href); if (k === 'posts') u.searchParams.delete('tab'); else u.searchParams.set('tab', k); history.replaceState(history.state, '', u); }
  };
  return (
    <section className="mt-4">
      <div role="tablist" className="flex border-b border-line">
        {tabs.map(([k, l, I]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => pick(k)} className={cx('-mb-px flex h-12 min-w-0 flex-1 items-center justify-center gap-1.5 border-b-[2.5px] text-[14px] transition', tab === k ? 'border-accent font-bold text-accent' : 'border-transparent font-medium text-ink/75')} data-testid={`tab-${k}`}><I size={18} className="hidden shrink-0 min-[350px]:block" />{l}</button>)}
      </div>
      {tab === 'buddies' ? <Buddies /> : (
        <>
          <ViewToggle view={view} onView={setView} />
          <PostList key={tab} kind={tab} userId={userId} me={me} name={name} view={view} />
        </>
      )}
    </section>
  );
}

function PostList({ kind, userId, me, name, view }: { kind: 'posts' | 'videos' | 'saved'; userId: string; me: string; name: string; view: 'grid' | 'list' }) {
  const own = userId === me, state = useFollowState(userId);
  const savedIds = useStore((s) => s.savedPosts);
  const [posts, setPosts] = useState<Post[] | null>(null), [end, setEnd] = useState(true), [busy, setBusy] = useState(false), [err, setErr] = useState(false);
  const run = useRef(0);
  const load = useCallback(async (before?: string) => {
    const n = before ? run.current : ++run.current;
    setBusy(true); setErr(false);
    try {
      const got = kind === 'saved' ? await postsById((useStore.getState().savedPosts ?? []).map((p) => p.id)) : await postsOf(userId, before, kind === 'videos');
      if (n !== run.current) return;
      setPosts((p) => (before ? [...(p ?? []), ...got.filter((g) => !p?.some((x) => x.id === g.id))] : got)); setEnd(kind === 'saved' || got.length < 30);
    } catch { if (n === run.current) { setErr(true); setPosts((p) => p ?? []); } } finally { if (n === run.current) setBusy(false); }
  }, [kind, userId]);
  // Following a private person opens their posts straight away.
  useEffect(() => { void load(); }, [load, state]);
  const shown = useMemo(() => (kind === 'saved' ? (posts ?? []).filter((p) => (savedIds ?? []).some((s) => s.id === p.id)) : posts ?? []), [posts, kind, savedIds]);
  if (posts === null) return <p className="flex justify-center py-12 text-silver" aria-label="Loading"><Loader2 className="animate-spin" /></p>;
  if (err && !shown.length) return <div className="py-10 text-center"><p className="text-silver">Posts couldn’t load. Check your connection.</p><button onClick={() => void load()} className="btn-ghost mt-4">Try again</button></div>;
  if (!shown.length) return (
    <div className="py-10 text-center" data-testid="no-posts">
      <p className="text-[15px] text-silver">{kind === 'saved' ? 'Tap the bookmark on a post to keep it here. Only you can see it.' : own ? (kind === 'videos' ? 'Videos you share show here.' : 'Your posts show here.') : `${name} hasn’t shared ${kind === 'videos' ? 'any videos' : 'anything'} yet.`}</p>
      {own && kind !== 'saved' && <Link to="/post/new" className="btn-primary mt-4 inline-flex">Create a post</Link>}
    </div>
  );
  return <><PostGrid posts={shown} view={view} me={me} onGone={(id) => setPosts((p) => p?.filter((x) => x.id !== id) ?? null)} />{!end && <More busy={busy} onMore={() => { if (!busy) void load(posts[posts.length - 1].created_at); }} />}</>;
}

/** My connections. Nobody else can open this, and no count is shown to anyone. */
function Buddies() {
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
    <div data-testid="buddies">
      <p className="mt-3 flex items-center gap-1.5 text-[13px] text-silver"><Lock size={13} /> Only you can see this</p>
      <Requests />
      {seen.length > 0 && !who ? <p className="flex justify-center py-12 text-silver" aria-label="Loading"><Loader2 className="animate-spin" /></p> : (
        <>
          {part('Buddies', seen.filter((id) => f(id) && r(id)), chat)}
          {part('Following', seen.filter((id) => f(id) && !r(id)))}
          {part('Followers', seen.filter((id) => !f(id) && r(id)), drop)}
        </>
      )}
      <Link to="/people" className="btn-ghost mt-6 w-full" data-testid="find-more">Discover people</Link>
    </div>
  );
}

/** Someone else's profile: Follow and Chat, their activity if they share it, and their posts. */
export function VisitorProfile({ p, me, rich, }: { p: FullProfile; me: string; rich: boolean }) {
  const state = useFollowState(p.user_id);
  const [chat, setChat] = useState(false);
  useEffect(() => { let live = true; canChat(p.user_id).then((v) => { if (live) setChat(v); }, () => undefined); return () => { live = false; }; }, [p.user_id, state]);
  const locked = !!p.is_private && state !== 'following';
  const streak = liveStreak(p), longest = Math.max(p.longest_streak ?? 0, streak), total = Math.max(p.active_days ?? 0, longest);
  return (
    <>
      <ProfileHead p={p}>
        <span className={chat ? undefined : 'col-span-2'}><FollowButton big id={p.user_id} name={p.display_name} /></span>
        {chat && <Link to={`/messages?with=${p.user_id}`} className="btn border border-accent/50 bg-accent/[.07] text-accent" data-testid="profile-chat"><MessageCircle size={18} /> Chat</Link>}
      </ProfileHead>
      {!locked && total > 0 && <Activity current={streak} longest={longest} total={total} />}
      {locked ? <div className="mt-8 text-center" data-testid="private-profile"><span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-raised"><Lock size={22} /></span><p className="mt-3 font-bold">This profile is private</p><p className="mt-1 text-[15px] text-silver">{state === 'requested' ? 'They’ll see your request.' : 'Follow to see their posts.'}</p></div>
        : <ProfileTabs key={p.user_id} userId={p.user_id} me={me} name={p.display_name} rich={rich} />}
    </>
  );
}

/** ⋯ on someone's profile: restrict, report, block. */
export function PersonMenu({ p }: { p: FullProfile }) {
  const nav = useNavigate();
  const [open, setOpen] = useState(false), [reporting, setReporting] = useState(false);
  const row = 'btn-ghost w-full justify-start';
  const run = async (ask: string, fn: () => Promise<void>, done: string, leave?: boolean) => { if (!confirm(ask)) return; try { await fn(); toast(done); setOpen(false); if (leave) { await useFollows.getState().load(true); nav('/feed', { replace: true }); } } catch (e) { toast((e as Error).message); } };
  return (
    <>
      <button onClick={() => setOpen(true)} className="grid h-11 w-11 place-items-center rounded-full" aria-label="More options" data-testid="person-menu"><MoreHorizontal size={22} /></button>
      <Sheet open={open} onClose={() => setOpen(false)} title={p.display_name}>
        <div className="grid gap-2">
          <button onClick={() => void run(`Restrict ${p.display_name}? Their messages wait in Requests and they don’t see when you’ve read them.`, () => restrict(p.user_id, true), 'Restricted')} className={row}><EyeOff size={16} /> Restrict</button>
          <button onClick={() => { setOpen(false); setReporting(true); }} className={row} data-testid="profile-report"><Flag size={16} /> Report</button>
          <button onClick={() => void run(`Block ${p.display_name}? You won’t see each other’s posts and they can’t message or follow you. They won’t be told.`, () => block(p.user_id), `${p.display_name} is blocked`, true)} className={`${row} text-danger`} data-testid="profile-block"><Ban size={16} /> Block</button>
        </div>
      </Sheet>
      <ReportSheet open={reporting} onClose={() => setReporting(false)} target={{ type: 'user', id: p.user_id, user: p.user_id }} what="account" />
    </>
  );
}
