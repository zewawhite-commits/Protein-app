import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Archive, Ban, Bell, BellOff, ChevronRight, Copy, FileText, Flag, Images, Link2, Loader2, Play, Search, Trash2, UserMinus } from 'lucide-react';
import { SHELF_PAGE, block, clearChat, linkParts, restrict, saveFile, searchChat, setArchived, setMuted, sharedMedia, type DM, type Shelf } from '@/lib/dm';
import { personLink, type PublicProfile } from '@/lib/social';
import { posted } from '@/lib/postKinds';
import { BackHeader } from '../BackHeader';
import { Avatar } from '../Avatar';
import { cx } from '../ui';
import { haptic, toast } from '../fx';
import { MediaViewer, isVideo, preview, sizeOf, useFileUrl } from './parts';

type View = 'info' | 'media' | 'search';
/** Everything about one conversation: the person, search, shared media, mute, archive, delete, restrict, report and block. */
export function ChatInfo({ other, me, profile, muted, archived, view, onView, onMuted, onArchived, onJump, onLeave, onReport, onBack }: {
  other: string; me?: string; profile?: PublicProfile; muted: boolean; archived: boolean; view: View; onView: (v: View) => void;
  onMuted: (v: boolean) => void; onArchived: (v: boolean) => void; onJump: (m: DM) => void; onLeave: () => void; onReport: (m?: DM) => void; onBack: () => void;
}) {
  const name = profile?.display_name ?? 'this person';
  const run = async (fn: () => Promise<void>, done: string, ask?: string, leave?: boolean) => { if (ask && !confirm(ask)) return; haptic(); try { await fn(); toast(done); if (leave) onLeave(); } catch (e) { toast((e as Error).message); } };
  if (view === 'media') return <><BackHeader title="Shared media" onBack={onBack} /><SharedMedia other={other} me={me} onJump={onJump} onReport={onReport} /></>;
  if (view === 'search') return <><BackHeader title="Search chat" onBack={onBack} /><SearchIn other={other} me={me} name={name} onJump={onJump} /></>;
  return (
    <div data-testid="chat-info">
      <BackHeader title="Chat info" onBack={onBack} />
      <div className="flex flex-col items-center text-center">
        <Link to={personLink({ ...profile }, other)} className="flex flex-col items-center" data-testid="info-profile">
          <Avatar name={name} color={profile?.avatar} photoUrl={profile?.photoUrl} size={92} />
          <span className="mt-3 text-[22px] font-extrabold leading-tight">{name}</span>
        </Link>
        {profile?.username && <button onClick={() => { navigator.clipboard?.writeText(`@${profile.username}`).then(() => toast('Username copied'), () => undefined); }} className="hit mt-1 flex items-center gap-1.5 text-[15px] text-silver" aria-label={`Copy username @${profile.username}`}>@{profile.username}<Copy size={13} /></button>}
      </div>
      <div className="card mt-6 divide-y divide-line px-4">
        <Row icon={<Search size={19} />} label="Search chat" onClick={() => onView('search')} more testId="info-search" />
        <Row icon={<Images size={19} />} label="Shared media" onClick={() => onView('media')} more testId="info-media" />
        <label className="flex min-h-[56px] items-center gap-3.5"><span className="text-silver">{muted ? <BellOff size={19} /> : <Bell size={19} />}</span><span className="flex-1 font-semibold">Notifications</span>
          <input type="checkbox" checked={!muted} onChange={() => { onMuted(!muted); void run(() => setMuted(other, !muted).catch((e: Error) => { onMuted(muted); throw e; }), muted ? 'Notifications on' : 'Muted'); }} className="switch" data-testid="info-notify" /></label>
        <Row icon={<Archive size={19} />} label={archived ? 'Move back to Chats' : 'Archive'} onClick={() => void run(async () => { await setArchived(other, !archived); onArchived(!archived); }, archived ? 'Back in Chats' : 'Archived')} />
      </div>
      <div className="card mt-4 divide-y divide-line px-4">
        <Row icon={<UserMinus size={19} />} label="Restrict" onClick={() => void run(() => restrict(other, true), 'Restricted', `Restrict ${name}? Their messages wait in Requests and they don’t see when you’ve read them.`)} />
        <Row icon={<Flag size={19} />} label="Report" onClick={() => onReport()} testId="info-report" />
        <Row icon={<Trash2 size={19} />} label="Delete conversation" danger onClick={() => void run(() => clearChat(other), 'Conversation deleted', `Delete this conversation? It goes from your account only. ${name} keeps their copy.`, true)} testId="info-delete" />
        <Row icon={<Ban size={19} />} label="Block" danger onClick={() => void run(() => block(other), `${name} is blocked`, `Block ${name}? They can’t message you, follow you or see your posts. They won’t be told.`, true)} testId="info-block" />
      </div>
    </div>
  );
}
function Row({ icon, label, onClick, danger, more, testId }: { icon: ReactNode; label: string; onClick: () => void; danger?: boolean; more?: boolean; testId?: string }) {
  return <button onClick={onClick} className={cx('flex min-h-[56px] w-full items-center gap-3.5 text-left font-semibold', danger && 'text-danger')} data-testid={testId}><span className={danger ? undefined : 'text-silver'}>{icon}</span><span className="flex-1">{label}</span>{more && <ChevronRight size={18} className="text-dim" />}</button>;
}

const SHELVES: [Shelf, string, string][] = [['photos', 'Photos', 'No photos shared yet.'], ['videos', 'Videos', 'No videos shared yet.'], ['files', 'Files', 'No files shared yet.'], ['links', 'Links', 'No links shared yet.']];
function SharedMedia({ other, me, onJump, onReport }: { other: string; me?: string; onJump: (m: DM) => void; onReport: (m?: DM) => void }) {
  const [shelf, setShelf] = useState<Shelf>('photos'), [list, setList] = useState<DM[] | null>(null), [end, setEnd] = useState(true), [err, setErr] = useState(false), [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null), run = useRef(0);
  const load = useCallback(async (before?: string) => {
    const n = before ? run.current : ++run.current; setBusy(true); setErr(false);
    try { const got = await sharedMedia(other, shelf, before); if (n !== run.current) return; setList((l) => (before ? [...(l ?? []), ...got] : got)); setEnd(got.length < SHELF_PAGE); }
    catch { if (n === run.current) { setErr(true); setList((l) => l ?? []); } } finally { if (n === run.current) setBusy(false); }
  }, [other, shelf]);
  useEffect(() => { setList(null); void load(); }, [load]);
  return (
    <div data-testid="shared-media">
      <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">{SHELVES.map(([k, l]) => <button key={k} onClick={() => { haptic(); setShelf(k); }} aria-pressed={shelf === k} className={cx('chip shrink-0', shelf === k && 'chip-on')} data-testid={`shelf-${k}`}>{l}</button>)}</div>
      {!list ? <p className="flex justify-center py-16 text-silver" aria-label="Loading"><Loader2 className="animate-spin" /></p>
        : !list.length ? <div className="py-16 text-center text-[15px] text-silver"><p>{err ? 'That didn’t load. Check your connection.' : SHELVES.find(([k]) => k === shelf)![2]}</p>{err && <button onClick={() => void load()} className="btn-ghost mt-4">Try again</button>}</div>
        : shelf === 'photos' || shelf === 'videos' ? <div className="mt-4 grid grid-cols-3 gap-1.5" data-testid="media-grid">{list.map((m) => <Tile key={m.id} m={m} onOpen={() => setOpen(m.id)} />)}</div>
        : shelf === 'files' ? <ul className="mt-2 divide-y divide-line">{list.map((m) => (
            <li key={m.id} className="flex items-center gap-3 py-3">
              <button onClick={() => { saveFile(m.attachment!).catch((e: Error) => toast(e.message)); }} className="flex min-w-0 flex-1 items-center gap-3 text-left"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent"><FileText size={20} /></span>
                <span className="min-w-0"><span className="block truncate font-semibold">{m.attachment!.name}</span><span className="block text-[13px] text-silver">{sizeOf(m.attachment!.size)} · {posted(m.created_at)}</span></span></button>
              <button onClick={() => onJump(m)} className="h-11 shrink-0 text-[14px] font-semibold text-accent">In chat</button>
            </li>))}</ul>
        : <ul className="mt-2 divide-y divide-line">{list.flatMap((m) => linkParts(m.body ?? '').filter((x) => x.href).map((x, i) => (
            <li key={m.id + i} className="flex items-center gap-3 py-3">
              <a href={x.href} target="_blank" rel="noreferrer noopener" className="flex min-w-0 flex-1 items-center gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent"><Link2 size={20} /></span>
                <span className="min-w-0"><span className="block truncate font-semibold">{new URL(x.href!).hostname.replace(/^www\./, '')}</span><span className="block truncate text-[13px] text-silver">{x.text}</span></span></a>
              <button onClick={() => onJump(m)} className="h-11 shrink-0 text-[14px] font-semibold text-accent">In chat</button>
            </li>)))}</ul>}
      {!!list?.length && !end && <button onClick={() => void load(list[list.length - 1].created_at)} disabled={busy} className="mt-4 h-12 w-full font-semibold text-silver">{busy ? <Loader2 size={18} className="mx-auto animate-spin" /> : 'Show more'}</button>}
      {open && list && <MediaViewer list={list} start={open} me={me} onClose={() => setOpen(null)} onJump={onJump} onReport={(m) => { setOpen(null); onReport(m); }} />}
    </div>
  );
}
function Tile({ m, onOpen }: { m: DM; onOpen: () => void }) {
  const url = useFileUrl(m.attachment!.path), video = isVideo(m.attachment!);
  return (
    <button onClick={onOpen} className="relative aspect-square overflow-hidden rounded-xl bg-raised" aria-label={video ? 'Open video' : 'Open photo'}>
      {url && (video ? <video src={`${url}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" /> : <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" />)}
      {video && <span className="absolute inset-0 grid place-items-center"><span className="grid h-9 w-9 place-items-center rounded-full bg-black/55 text-white"><Play size={15} fill="currentColor" /></span></span>}
    </button>
  );
}

function SearchIn({ other, me, name, onJump }: { other: string; me?: string; name: string; onJump: (m: DM) => void }) {
  const [q, setQ] = useState(''), [hits, setHits] = useState<DM[] | null>([]);
  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); return; }
    let live = true; setHits(null);
    const t = setTimeout(() => { searchChat(other, q).then((r) => { if (live) setHits(r); }, (e: Error) => { if (live) { setHits([]); toast(e.message); } }); }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [q, other]);
  return (
    <>
      <label className="relative block"><Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-silver" /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search messages" aria-label="Search this chat" className="field !h-12 !pl-11" data-testid="chat-search" /></label>
      {hits === null ? <p className="flex justify-center py-12 text-silver"><Loader2 className="animate-spin" /></p>
        : hits.length ? <ul className="mt-2 divide-y divide-line" data-testid="chat-hits">{hits.map((m) => <li key={m.id}><button onClick={() => onJump(m)} className="block w-full py-3 text-left"><span className="flex justify-between gap-3 text-[13px] text-silver"><b className="text-ink">{m.sender === me ? 'You' : name}</b>{posted(m.created_at)}</span><span className="mt-0.5 line-clamp-2 break-words text-[15px]">{preview(m)}</span></button></li>)}</ul>
        : q.trim().length >= 2 && <p className="py-12 text-center text-silver">No messages with “{q.trim()}”.</p>}
    </>
  );
}
