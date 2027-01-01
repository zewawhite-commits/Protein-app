import { info } from '@/lib/wellness';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Archive, BellOff, ChevronRight, Loader2, PenSquare, Search } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useMe } from '@/lib/me';
import { goBack, openedDirectly } from '@/lib/back';
import { ago, findPeople, personById, type Found, type PublicProfile } from '@/lib/social';
import { chats, searchMessages, touchSeen, watchMessages, type ChatSummary, type DM } from '@/lib/dm';
import { Avatar } from '@/components/Avatar';
import { BackButton } from '@/components/BackHeader';
import { SignInButtons } from '@/components/SignIn';
import { SetUpFirst } from '@/components/social/SetUpFirst';
import { Thread } from '@/components/messages/Thread';
import { preview } from '@/components/messages/parts';
import { Segmented, Sheet, cx } from '@/components/ui';
import { haptic } from '@/components/fx';

type Tab = 'inbox' | 'requests' | 'archived';

/** Private one-to-one messages: Chats, and Requests from people you haven't let in yet. */
export default function Messages() {
  const nav = useNavigate();
  const { session, id: me, me: mine } = useMe();
  const [params, setParams] = useSearchParams();
  const open = params.get('with'), sending = params.get('recipe') ?? '', postId = params.get('post'), postTitle = params.get('title') ?? '', guide = info(params.get('guide') ?? '');
  const keep = { ...(sending ? { recipe: sending } : {}), ...(postId ? { post: postId, title: postTitle } : {}), ...(guide ? { guide: guide.id } : {}) };
  const sendingName = useStore((s) => s.customFoods.find((c) => c.id === sending)?.name);
  const [list, setList] = useState<ChatSummary[] | null>(null), [error, setError] = useState('');
  const [partner, setPartner] = useState<(PublicProfile & { user_id: string }) | null>(null);
  const tab: Tab = ['requests', 'archived'].includes(params.get('tab') ?? '') ? params.get('tab') as Tab : 'inbox';
  const setTab = (t: Tab) => setParams({ ...keep, ...(t === 'inbox' ? {} : { tab: t }) }, { replace: t !== 'archived' });
  const [composing, setComposing] = useState(false), [q, setQ] = useState(''), [hits, setHits] = useState<DM[] | null>(null);

  const load = useCallback(() => { chats().then((c) => { setList(c); setError(''); }, (e: Error) => { setError(e.message); setList((l) => l ?? []); }); }, []);
  useEffect(() => { if (!session) return; load(); void touchSeen(); return watchMessages(load); }, [session, load]);
  useEffect(() => {
    if (q.trim().length < 2) { setHits(null); return; }
    let live = true;
    const t = setTimeout(() => { searchMessages(q).then((r) => { if (live) setHits(r); }, () => { if (live) setHits([]); }); }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [q]);
  const known = list?.find((c) => c.with === open);
  // A chat opened from a profile or a notification, before any message: fetch who it is.
  useEffect(() => { if (open && list && !known && partner?.user_id !== open) personById(open).then((p) => { if (p) setPartner(p); }, () => undefined); }, [open, list, known, partner?.user_id]);

  if (session === null) return <Shell back={() => goBack(nav, '/feed')}><div className="card p-5"><p className="mb-3 font-semibold">Sign in to send messages</p><SignInButtons /></div></Shell>;
  if (session && mine !== undefined && !mine?.username) return <Shell back={() => goBack(nav, '/feed')}><SetUpFirst /></Shell>;
  if (open) return <Thread key={open} other={open} chat={known} profile={known?.profile ?? (partner?.user_id === open ? partner : undefined)} preRecipe={sending} prePost={postId ? { post_id: postId, title: postTitle } : undefined} preGuide={guide}
    onBack={() => { load(); if (openedDirectly() || params.get('info')) nav('/messages', { replace: true }); else nav(-1); }} />;

  const waiting = list?.filter((c) => c.request && !c.archived).length ?? 0, stored = list?.filter((c) => c.archived).length ?? 0;
  const needle = q.trim().toLowerCase().replace(/^@/, '');
  const shown = (list ?? []).filter((c) => (tab === 'archived' ? c.archived : !c.archived && c.request === (tab === 'requests')))
    .filter((c) => !needle || `${c.profile.display_name} ${c.profile.username ?? ''}`.toLowerCase().includes(needle));
  const partnerOf = (m: DM) => (m.sender === me ? m.recipient : m.sender);
  const start = (id: string) => setParams({ with: id, ...keep });
  return (
    <Shell title={tab === 'archived' ? 'Archived' : 'Messages'} back={() => goBack(nav, tab === 'archived' ? '/messages' : '/feed')} right={<button onClick={() => { haptic(); setComposing(true); }} className="grid h-11 w-11 place-items-center rounded-full bg-primary text-on-primary" aria-label="New message" data-testid="new-message"><PenSquare size={19} /></button>}>
      <Sheet open={composing} onClose={() => setComposing(false)} title="New message">{composing && <PickPerson onPick={(p) => { setComposing(false); setPartner(p); start(p.user_id); }} />}</Sheet>
      {(sendingName || postId || guide) && <p className="mb-3 text-[15px] font-semibold text-accent">Choose who to send “{sendingName ?? guide?.title ?? postTitle}” to.</p>}
      <label className="relative block">
        <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-silver" />
        <input className="field !h-12 !pl-11" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search chats and messages" />
      </label>
      {tab !== 'archived' && <div className="mt-4"><Segmented full value={tab} onChange={setTab} options={[{ value: 'inbox', label: 'Chats' }, { value: 'requests', label: `Requests${waiting ? ` (${waiting})` : ''}` }]} /></div>}
      {error && <div className="mt-4 text-center"><p className="text-[15px] text-silver">{error}</p><button onClick={load} className="btn-ghost mt-3">Try again</button></div>}
      {list === null ? <p className="flex justify-center py-16 text-silver" aria-label="Loading"><Loader2 className="animate-spin" /></p>
        : !shown.length ? !error && !hits?.length && <p className="py-16 text-center text-[15px] text-silver" data-testid="no-chats">{needle ? 'Nothing found.' : tab === 'requests' ? 'No message requests.' : tab === 'archived' ? 'Nothing archived.' : 'No chats yet.'}</p>
        : (
        <div className="mt-2 divide-y divide-line" data-testid="chat-list">
          {shown.map((c) => (
            <button key={c.with} onClick={() => start(c.with)} className="flex w-full items-center gap-3 py-3 text-left" data-testid="chat-row">
              <Avatar name={c.profile.display_name} color={c.profile.avatar} photoUrl={c.profile.photoUrl} size={52} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5"><span className="truncate text-[16px] font-semibold">{c.profile.display_name}</span>{c.profile.username && <span className="truncate text-[14px] text-silver">@{c.profile.username}</span>}{c.muted && <BellOff size={13} className="shrink-0 text-silver" aria-label="Muted" />}</span>
                <span className={cx('block truncate text-[15px]', c.unread ? 'font-semibold text-ink' : 'text-silver')}>{c.last.sender === me && 'You: '}{preview(c.last as DM)}</span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1 self-start pt-1">
                <span className="text-[13px] text-silver">{ago(c.last.created_at)}</span>
                {c.unread > 0 && !c.muted && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[12px] font-bold text-on-primary" data-testid="chat-unread">{c.unread}</span>}
              </span>
            </button>
          ))}
        </div>
      )}
      {!!hits?.length && (
        <section className="mt-5"><h2 className="text-[15px] font-bold">Messages</h2>
          <div className="divide-y divide-line">{hits.slice(0, 15).map((m) => <button key={m.id} onClick={() => start(partnerOf(m))} className="block w-full py-3 text-left"><span className="flex justify-between gap-3 text-[14px]"><b>{list?.find((c) => c.with === partnerOf(m))?.profile.display_name ?? 'Chat'}</b><span className="text-silver">{ago(m.created_at)}</span></span><span className="block truncate text-[15px] text-silver">{m.body}</span></button>)}</div>
        </section>
      )}
      {tab === 'inbox' && stored > 0 && !needle && <button onClick={() => setTab('archived')} className="mt-2 flex h-14 w-full items-center gap-3 text-[15px] font-semibold text-silver" data-testid="archived"><Archive size={18} /><span className="flex-1 text-left">Archived</span>{stored}<ChevronRight size={17} /></button>}
    </Shell>
  );
}

function PickPerson({ onPick }: { onPick: (p: Found) => void }) {
  const [q, setQ] = useState(''), [list, setList] = useState<Found[] | null>(null);
  useEffect(() => { let live = true; const t = setTimeout(() => { findPeople(q.trim().replace(/^@/, '').length >= 2 ? q.trim() : '').then((r) => { if (live) setList(r); }, () => { if (live) setList([]); }); }, q ? 300 : 0); return () => { live = false; clearTimeout(t); }; }, [q]);
  return (
    <>
      <label className="relative block"><Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-silver" /><input autoFocus className="field !h-12 !pl-11" placeholder="Name or @username" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find someone" autoCapitalize="none" data-testid="pick-person" /></label>
      <div className="mt-2 min-h-[220px] divide-y divide-line">
        {!list ? <p className="flex justify-center py-10 text-silver"><Loader2 className="animate-spin" /></p> : !list.length ? <p className="py-10 text-center text-silver">Nobody found.</p>
          : list.slice(0, 20).map((p) => <button key={p.user_id} onClick={() => onPick(p)} className="flex w-full items-center gap-3 py-2.5 text-left"><Avatar name={p.display_name} color={p.avatar} photoUrl={p.photoUrl} size={44} /><span className="min-w-0"><span className="block truncate font-semibold">{p.display_name}</span><span className="block truncate text-[14px] text-silver">@{p.username}</span></span></button>)}
      </div>
    </>
  );
}

function Shell({ children, back, title = 'Messages', right }: { children: React.ReactNode; back: () => void; title?: string; right?: React.ReactNode }) {
  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-16">
      <header className="pt-safe flex items-center gap-3 pb-4"><BackButton onClick={back} /><h1 className="page-title min-w-0 flex-1 truncate">{title}</h1>{right}</header>
      {children}
    </div>
  );
}
