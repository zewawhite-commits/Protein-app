import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { ChevronRight, Loader2, Plus, Search, TrendingUp, UserPlus } from 'lucide-react';
import { accountsEnabled } from '@/lib/account';
import { useMe } from '@/lib/me';
import { useFollows } from '@/lib/follows';
import { feedPage, PAGE, type FeedTab, type Post } from '@/lib/social';
import { rankForYou } from '@/lib/postKinds';
import { Avatar } from '@/components/Avatar';
import { MessagesButton } from '@/components/MessagesButton';
import { SignInButtons } from '@/components/SignIn';
import { CommentsSheet } from '@/components/social/Comments';
import { PostCard } from '@/components/social/PostCard';
import { More } from '@/components/social/PostGrid';
import { SetUpFirst } from '@/components/social/SetUpFirst';
import { cx } from '@/components/ui';
import { haptic } from '@/components/fx';

const TABS: [FeedTab, string][] = [['foryou', 'For You'], ['following', 'Following'], ['journeys', 'Journeys'], ['meals', 'Meals'], ['tips', 'Tips'], ['questions', 'Questions']];
const HEAD = 'relative grid h-11 w-11 place-items-center rounded-full bg-surface transition active:scale-95';
const SHADOW = { boxShadow: 'var(--shadow)' };

/** The community feed. */
export default function Feed() {
  const [params] = useSearchParams();
  const { session, me } = useMe();
  // Older links and notifications: /feed?user=…, ?open=…, ?post=…&text=…, ?recipe=…, ?find=1
  if (params.get('user')) return <Navigate to={`/u/${params.get('user')}`} replace />;
  if (params.get('open')) return <Navigate to={`/post/${params.get('open')}`} replace />;
  if (params.get('find')) return <Navigate to="/people" replace />;
  if (params.get('post') || params.get('recipe')) {
    const q = new URLSearchParams({ ...(params.get('post') && { title: params.get('post')! }), ...(params.get('text') && { text: params.get('text')! }), ...(params.get('recipe') && { recipe: params.get('recipe')! }) });
    return <Navigate to={`/post/new?${q}`} replace />;
  }
  return (
    <div className="animate-fade-up pb-6">
      <header className="pt-safe pb-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="tab-title">Feed</h1>
          {session && (
            <span className="flex items-center gap-2">
              <Link to="/people?search=1" className={HEAD} style={SHADOW} aria-label="Search people and posts" data-testid="feed-search"><Search size={20} /></Link>
              <Link to="/people" className={HEAD} style={SHADOW} aria-label="Discover people" data-testid="find-people"><UserPlus size={20} /><Waiting /></Link>
              <MessagesButton />
              <Link to="/profile" aria-label="Your profile" data-testid="feed-me"><Avatar name={me?.display_name ?? 'You'} color={me?.avatar} photoUrl={me?.photoUrl} size={44} /></Link>
            </span>
          )}
        </div>
        <p className="mt-0.5 text-[15px] text-ink/75">Real journeys from the Nutivili AI community</p>
      </header>
      {!accountsEnabled ? <Welcome note="The feed opens once accounts are switched on for this app." />
        : session === undefined || (session && me === undefined) ? <Loading />
        : !session ? <Welcome />
        : !me?.username ? <SetUpFirst /> : <Community />}
    </div>
  );
}

const Loading = () => <p className="flex justify-center py-16 text-silver" aria-label="Loading"><Loader2 className="animate-spin" /></p>;
function Waiting() {
  const n = useFollows((s) => s.waiting.length);
  return n ? <span className="absolute right-0 top-0 h-3 w-3 rounded-full bg-danger ring-2 ring-bg" aria-label={`${n} follow request${n === 1 ? '' : 's'}`} /> : null;
}

function Welcome({ note }: { note?: string }) {
  return (
    <div className="card p-6">
      <p className="text-[22px] font-extrabold leading-tight">Share your journey</p>
      <p className="mt-1 text-[15px] text-silver">Post meals, progress and wins, and cheer others on.</p>
      {note ? <p className="mt-5 text-sm text-silver">{note}</p> : <div className="mt-5"><SignInButtons /></div>}
    </div>
  );
}

function Community() {
  const { id: me, me: mine, rich } = useMe();
  const [params, setParams] = useSearchParams();
  const tabs = TABS.filter(([k]) => rich || !['journeys', 'tips', 'questions'].includes(k));
  const tab = tabs.find(([k]) => k === params.get('show'))?.[0] ?? 'foryou';
  const follows = useFollows((s) => s.following);
  const [posts, setPosts] = useState<Post[] | null>(null), [end, setEnd] = useState(true), [busy, setBusy] = useState(false), [err, setErr] = useState(false);
  const [talk, setTalk] = useState<Post | null>(null);
  const run = useRef(0), oldest = useRef<string>();
  const likes = mine?.interests;
  const load = useCallback(async (more?: boolean) => {
    const n = more ? run.current : ++run.current;
    setBusy(true); setErr(false);
    try {
      const got = await feedPage(tab, more ? oldest.current : undefined);
      if (n !== run.current) return;
      if (got.length) oldest.current = got[got.length - 1].created_at;
      const page = tab === 'foryou' ? rankForYou(got, { me, follows: useFollows.getState().following, interests: likes ?? [] }) : got;
      setPosts((p) => (more ? [...(p ?? []), ...page.filter((g) => !p?.some((x) => x.id === g.id))] : page));
      setEnd(got.length < PAGE);
    } catch { if (n === run.current) { setErr(true); setPosts((p) => p ?? []); setEnd(true); } } finally { if (n === run.current) setBusy(false); }
  }, [tab, me, likes]);
  useEffect(() => { setPosts(null); void load(); }, [load]);
  const change = (p: Post) => setPosts((l) => l?.map((x) => (x.id === p.id ? p : x)) ?? null);
  return (
    <>
      <Link to="/post/new" className="card flex items-center gap-3 p-3" data-testid="composer">
        <Avatar name={mine?.display_name ?? 'You'} color={mine?.avatar} photoUrl={mine?.photoUrl} size={46} />
        <span className="min-w-0 flex-1 text-[15px] leading-snug text-silver">Share a meal, your journey, a win or ask a question…</span>
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-on-primary"><Plus size={22} /></span>
      </Link>
      <div className="no-scrollbar -mx-5 mt-4 flex gap-2 overflow-x-auto px-5" role="group" aria-label="Show">
        {tabs.map(([k, l]) => <button key={k} onClick={() => { haptic(); setParams(k === 'foryou' ? {} : { show: k }, { replace: true }); }} aria-pressed={tab === k} className={cx('chip shrink-0', tab === k && 'chip-on')} data-testid={`feed-${k}`}>{l}</button>)}
      </div>
      {rich && (tab === 'foryou' || tab === 'journeys') && (
        <Link to="/post/new?type=journey" className="mt-4 flex items-center gap-4 rounded-[20px] bg-accent/10 p-4" data-testid="share-journey">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-surface text-accent"><TrendingUp size={28} /></span>
          <span className="min-w-0 flex-1"><span className="block text-[17px] font-bold text-accent">Share your journey</span><span className="mt-0.5 block text-[14px] leading-snug text-ink/80">Document your progress, wins and lessons with the Nutivili community.</span></span>
          <ChevronRight size={20} className="shrink-0 text-accent" />
        </Link>
      )}
      <div className="mt-4 space-y-4" data-testid="feed-list">
        {posts === null ? <Loading />
          : err && !posts.length ? <div className="py-12 text-center"><p className="text-silver">The feed couldn’t load. Check your connection.</p><button onClick={() => void load()} className="btn-ghost mt-4">Try again</button></div>
          : !posts.length ? <Empty tab={tab} followsAny={follows.size > 0} />
          : posts.map((p) => <PostCard key={p.id} post={p} me={me} onChange={change} onComment={() => setTalk(p)} onGone={(all) => setPosts((l) => l?.filter((x) => (all ? x.user_id !== p.user_id : x.id !== p.id)) ?? null)} />)}
        {!!posts?.length && !end && <More busy={busy} onMore={() => { if (!busy) void load(true); }} />}
      </div>
      <CommentsSheet post={talk} onClose={() => setTalk(null)} onCount={(id, n) => setPosts((l) => l?.map((x) => (x.id === id && x.commentCount !== n ? { ...x, commentCount: n } : x)) ?? null)} />
    </>
  );
}

function Empty({ tab, followsAny }: { tab: FeedTab; followsAny: boolean }) {
  const words: Record<FeedTab, string> = { foryou: 'Be the first to post.', following: followsAny ? 'Nobody you follow has posted yet.' : 'Posts from people you follow show here.', journeys: 'No journeys yet. Share yours.', meals: 'No meals yet. Share yours.', tips: 'No tips yet. Share one.', questions: 'No questions yet. Ask one.' };
  const type = tab === 'journeys' ? '?type=journey' : tab === 'meals' ? '?type=meal' : tab === 'tips' ? '?type=tip' : tab === 'questions' ? '?type=question' : '';
  return (
    <div className="py-10 text-center" data-testid="feed-empty">
      <p className="text-[15px] text-silver">{words[tab]}</p>
      <Link to={tab === 'following' ? '/people' : `/post/new${type}`} className="btn-primary mt-4 inline-flex">{tab === 'following' ? 'Discover people' : 'Create a post'}</Link>
    </div>
  );
}
