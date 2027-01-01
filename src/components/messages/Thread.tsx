import { guideIn, guideLink, type GuideInfo } from '@/lib/wellness';
import { GuideCard } from '../Wellness';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, Camera, Check, CheckCheck, ChefHat, Clock, Copy, FileText, Flag, Images, Loader2, Mic, MoreHorizontal, Pencil, Plus, Reply, ShieldOff, SquarePlay, Trash2, Undo2, X } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { acceptChat, myUserId, personLink, setFollow, type PublicProfile, type SharedRecipe } from '@/lib/social';
import {
  DOC_TYPES, MAX_AT_ONCE, REACTIONS, block, chatState, checkFile, declineRequest, deleteDM, editDM, hideDM, linkParts, loadThread, markSeen, reactDM, sendDM, touchSeen, uploadDMFile, watchMessages,
  type ChatState, type ChatSummary, type DM, type Reacts, type report,
} from '@/lib/dm';
import { resizeImage } from '@/lib/photos';
import { useMe } from '@/lib/me';
import { posted } from '@/lib/postKinds';
import { SharedRecipeCard, toShared } from '../SharedRecipeCard';
import { BackButton } from '../BackHeader';
import { Avatar } from '../Avatar';
import { Recorder } from '../social/Recorder';
import { Sheet, cx } from '../ui';
import { haptic, toast } from '../fx';
import { ChatInfo } from './ChatInfo';
import { ReportSheet } from './ReportSheet';
import { FileBubble, MediaViewer, isImage, isVideo, preview, sizeOf } from './parts';

interface Pick { key: string; file: File; url: string }
/** What a message was made of, so one that didn't send can be sent again. */
interface Draft { body?: string; file?: File; url?: string; seconds?: number; recipe?: SharedRecipe | null; reply?: string | null; post?: DM['shared_post'] }

const dayOf = (iso: string) => new Date(iso).toDateString();
const dayLabel = (iso: string) => {
  const d = new Date(iso), now = new Date(), y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
};
const time = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const active = (iso: string) => (Date.now() - Date.parse(iso) < 130_000 ? 'Online' : `Active ${posted(iso).toLowerCase()}`);

/** One private conversation. */
export function Thread({ other, chat, profile, onBack, preRecipe, prePost, preGuide }: { other: string; chat?: ChatSummary; profile?: PublicProfile; onBack: () => void; preRecipe?: string; prePost?: { post_id: string; title: string }; preGuide?: GuideInfo }) {
  const nav = useNavigate(), loc = useLocation(), [params] = useSearchParams();
  const { rich } = useMe();
  const view = params.get('info') as 'info' | 'media' | 'search' | null;
  const go = (info?: string) => { const q = new URLSearchParams({ with: other, ...(info ? { info } : {}) }); nav(`/messages?${q}`, { state: { ...(loc.state as object), deep: info ? ((loc.state as { deep?: number })?.deep ?? 0) + 1 : 0 } }); };
  const [me, setMe] = useState<string>();
  const [msgs, setMsgs] = useState<DM[] | null>(null), [temps, setTemps] = useState<DM[]>([]), [reactions, setReactions] = useState<Reacts>({});
  const [more, setMore] = useState(false), [older, setOlder] = useState(false), [err, setErr] = useState('');
  const [state, setState] = useState<ChatState | null>(null), [accepted, setAccepted] = useState(false);
  const [text, setText] = useState(''), [picks, setPicks] = useState<Pick[]>([]), [preparing, setPreparing] = useState(false);
  const [replyTo, setReplyTo] = useState<DM | null>(null), [editing, setEditing] = useState<DM | null>(null);
  const [act, setAct] = useState<DM | null>(null), [plus, setPlus] = useState(false), [voice, setVoice] = useState(false), [recipesOpen, setRecipesOpen] = useState(!!preRecipe);
  const [post, setPost] = useState(prePost), [guide, setGuide] = useState(preGuide);
  const [reporting, setReporting] = useState<Parameters<typeof report>[0] | null>(null), [viewer, setViewer] = useState<string | null>(null), [look, setLook] = useState<Pick | null>(null);
  const [muted, setMuted] = useState(!!chat?.muted), [archived, setArchived] = useState(!!chat?.archived);
  const [flash, setFlash] = useState(''), [away, setAway] = useState(false);
  const customFoods = useStore((s) => s.customFoods), recipes = useMemo(() => customFoods.filter((c) => c.recipe && !c.archived), [customFoods]);
  const since = useRef<string>(), drafts = useRef(new Map<string, Draft>()), urls = useRef<string[]>([]), seenAt = useRef('');
  const end = useRef<HTMLDivElement>(null), box = useRef<HTMLTextAreaElement>(null), photos = useRef<HTMLInputElement>(null), camera = useRef<HTMLInputElement>(null), videos = useRef<HTMLInputElement>(null), files = useRef<HTMLInputElement>(null);
  const stick = useRef(true), keep = useRef<number | null>(null), jump = useRef<string | null>(null);
  const request = !!chat?.request && !accepted, name = profile?.display_name ?? 'This person';
  useEffect(() => { setMuted(!!chat?.muted); setArchived(!!chat?.archived); }, [chat?.muted, chat?.archived]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const load = useCallback(async () => {
    try {
      const r = await loadThread(other, since.current ? { since: since.current } : {});
      setMsgs(r.msgs); setReactions(r.reactions); setErr('');
      if (!since.current) { setMore(r.more); if (r.msgs.length) since.current = r.msgs[0].created_at; }
      const last = r.msgs[r.msgs.length - 1];
      if (last && last.id !== seenAt.current && document.visibilityState === 'visible') { seenAt.current = last.id; void markSeen(other).catch(() => undefined); }
    } catch (e) { setErr((e as Error).message); setMsgs((m) => m ?? []); }
  }, [other]);
  const ask = useCallback(() => { chatState(other).then(setState, () => setState({ can: true, trusted: true, left: 3, seen: null })); }, [other]);
  useEffect(() => {
    void myUserId().then(setMe); void load(); ask(); void touchSeen();
    const stop = watchMessages(() => void load());
    // Backup in case live updates are off, and it keeps "online" fresh.
    const t = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 15000), u = setInterval(() => { if (document.visibilityState === 'visible') ask(); }, 60000);
    const back = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', back);
    return () => { stop(); clearInterval(t); clearInterval(u); document.removeEventListener('visibilitychange', back); };
  }, [load, ask]);

  const all = useMemo(() => [...(msgs ?? []), ...temps], [msgs, temps]);
  const byId = useMemo(() => new Map(all.map((m) => [m.id, m])), [all]);
  const media = useMemo(() => all.filter((m) => !m.pending && m.attachment && (isImage(m.attachment) || isVideo(m.attachment))), [all]);
  const lastMine = [...all].reverse().find((m) => m.sender === me)?.id;

  // Stay at the newest message, unless reading further up; keep the place when older ones load; go to a message when asked.
  const lastId = all[all.length - 1]?.id;
  useLayoutEffect(() => {
    if (view || !msgs) return;
    if (jump.current && byId.has(jump.current)) {
      const id = jump.current; jump.current = null; stick.current = false;
      document.getElementById(`m-${id}`)?.scrollIntoView({ block: 'center' }); setFlash(id); setTimeout(() => setFlash(''), 2200);
    } else if (keep.current !== null) { window.scrollTo(0, document.documentElement.scrollHeight - keep.current); keep.current = null; }
    else if (stick.current) end.current?.scrollIntoView({ block: 'end' });
  }, [lastId, msgs, view, byId, picks.length]);
  useEffect(() => {
    const on = () => { const far = document.documentElement.scrollHeight - window.innerHeight - window.scrollY; stick.current = far < 160; setAway(far > 600); };
    window.addEventListener('scroll', on, { passive: true }); return () => window.removeEventListener('scroll', on);
  }, []);
  async function earlier() {
    if (older || !since.current) return;
    setOlder(true);
    try { const r = await loadThread(other, { before: since.current }); keep.current = document.documentElement.scrollHeight - window.scrollY; if (r.msgs.length) since.current = r.msgs[0].created_at; setMore(r.more); setReactions((x) => ({ ...r.reactions, ...x })); setMsgs((m) => [...r.msgs, ...(m ?? [])]); }
    catch (e) { toast((e as Error).message); } finally { setOlder(false); }
  }
  async function jumpTo(m: DM) {
    setViewer(null); jump.current = m.id;
    if (!byId.has(m.id)) {
      // Bring in everything from a little before that message up to now.
      try { const r = await loadThread(other, { before: m.created_at }); since.current = r.msgs[Math.max(0, r.msgs.length - 20)]?.created_at ?? m.created_at; setMore(r.msgs.length > 0); await load(); } catch (e) { toast((e as Error).message); }
    }
    if (view) go(); else setMsgs((x) => [...(x ?? [])]);
  }

  const addPicks = (list: File[]) => {
    const room = MAX_AT_ONCE - picks.length, ok: Pick[] = [];
    for (const f of list) { const bad = checkFile(f, rich); if (bad) { toast(bad); continue; } if (ok.length >= room) { toast(`Up to ${MAX_AT_ONCE} at a time`); break; } const url = URL.createObjectURL(f); urls.current.push(url); ok.push({ key: url, file: f, url }); }
    if (ok.length) { stick.current = true; setPicks((p) => [...p, ...ok]); }
  };
  async function choose(list: FileList | null, photosOnly: boolean) {
    const got = [...(list ?? [])]; if (!got.length) return;
    if (!photosOnly) return addPicks(got);
    setPreparing(true);
    // Photos are made smaller, which also removes the place they were taken. Animated pictures are kept as they are.
    const out: File[] = [];
    for (const f of got.slice(0, MAX_AT_ONCE)) { if (f.type === 'image/gif') { out.push(f); continue; } try { out.push(new File([await resizeImage(f, 2048)], `${f.name.replace(/\.[^.]+$/, '') || 'photo'}.jpg`, { type: 'image/jpeg' })); } catch { toast('A photo couldn’t be opened.'); } }
    if (got.length > MAX_AT_ONCE) toast(`Up to ${MAX_AT_ONCE} at a time`);
    setPreparing(false); addPicks(out);
  }

  async function deliver(id: string) {
    const d = drafts.current.get(id); if (!d) return;
    setTemps((t) => t.map((m) => (m.id === id ? { ...m, pending: 'sending' } : m)));
    try {
      const attachment = d.file ? { ...await uploadDMFile(other, d.file), ...(d.seconds ? { seconds: Math.round(d.seconds) } : {}) } : null;
      const made = await sendDM(other, { body: d.body, reply_to: d.reply, recipe: d.recipe, attachment, shared_post: d.post });
      drafts.current.delete(id); setTemps((t) => t.filter((m) => m.id !== id)); setMsgs((m) => (m?.some((x) => x.id === made.id) ? m : [...(m ?? []), made])); since.current ??= made.created_at;
      if (state && !state.trusted) ask();
    } catch (e) { setTemps((t) => t.map((m) => (m.id === id ? { ...m, pending: 'failed' } : m))); toast((e as Error).message); }
  }
  function queue(d: Draft) {
    const id = `tmp-${Math.random().toString(36).slice(2)}`; drafts.current.set(id, d);
    setTemps((t) => [...t, { id, sender: me ?? '', recipient: other, body: d.body?.trim() || null, recipe: d.recipe ?? null, created_at: new Date().toISOString(), read_at: null, reply_to: d.reply ?? null, shared_post: d.post ?? null, pending: 'sending', attachment: d.file ? { path: '', name: d.file.name, type: d.file.type.split(';')[0], size: d.file.size, seconds: d.seconds } : null }]);
    return id;
  }
  async function send() {
    if (editing) {
      if (!text.trim()) return;
      try { await editDM(editing.id, text); setEditing(null); setText(''); void load(); } catch (e) { toast((e as Error).message); }
      return;
    }
    if (!text.trim() && !picks.length && !post && !guide) return;
    haptic(); stick.current = true;
    const reply = replyTo?.id ?? null, body = [text.trim(), guide && guideLink(guide.id)].filter(Boolean).join('\n') || undefined;
    // Several files go as several messages, in order; the words go with the first.
    const ids = picks.length ? picks.map((p, i) => queue({ file: p.file, url: p.url, body: i ? undefined : body, reply: i ? null : reply })) : [queue({ body, reply, post })];
    setText(''); setPicks([]); setReplyTo(null); setPost(undefined); setGuide(undefined);
    for (const id of ids) await deliver(id);
  }
  const quick = (d: Draft) => { stick.current = true; void deliver(queue({ ...d, reply: replyTo?.id ?? null })); setReplyTo(null); };
  const undo = (id: string) => { const d = drafts.current.get(id); drafts.current.delete(id); setTemps((t) => t.filter((m) => m.id !== id)); if (d?.body) setText((t) => t || d.body!); };
  useEffect(() => { const b = box.current; if (b) { b.style.height = '0px'; b.style.height = `${Math.min(132, b.scrollHeight)}px`; } }, [text, view]);

  const report1 = (m?: DM) => setReporting(m ? { type: m.attachment ? 'image' : 'message', id: m.id, user: m.sender } : { type: 'user', id: other, user: other });
  const run = async (fn: () => Promise<unknown>, done: string, after?: () => void) => { try { await fn(); haptic(); toast(done); after?.(); } catch (e) { toast((e as Error).message); } };
  const reportSheet = <ReportSheet open={!!reporting} onClose={() => setReporting(null)} target={reporting ?? { type: 'user', id: other }} what={reporting?.type === 'user' ? name : 'message'} />;

  if (view) return (
    <div className="mx-auto min-h-dvh max-w-lg px-5 pb-16">
      <ChatInfo other={other} me={me} profile={profile} muted={muted} archived={archived} view={view} onView={(v) => go(v)} onMuted={setMuted} onArchived={setArchived} onJump={(m) => void jumpTo(m)} onLeave={onBack} onReport={report1}
        onBack={() => ((loc.state as { deep?: number })?.deep ? nav(-1) : view === 'info' ? go() : go('info'))} />
      {reportSheet}
    </div>
  );

  const canWrite = !request && state?.can !== false, asking = !!state && !state.trusted && state.can, files_ok = !asking;
  const TOOLS: [string, typeof Mic, () => void][] = [['Photos', Images, () => photos.current?.click()], ['Camera', Camera, () => camera.current?.click()], ['Videos', SquarePlay, () => videos.current?.click()], ['Files', FileText, () => files.current?.click()], ['Recipe', ChefHat, () => setRecipesOpen(true)]];
  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col px-4" data-testid="thread">
      <header className="pt-safe sticky top-0 z-20 -mx-4 flex items-center gap-2 border-b border-line bg-bg/95 px-4 pb-2.5 backdrop-blur-xl">
        <BackButton onClick={onBack} />
        <Link to={personLink({ ...profile }, other)} className="flex min-w-0 flex-1 items-center gap-3" data-testid="chat-person">
          <Avatar name={profile?.display_name ?? ' '} color={profile?.avatar} photoUrl={profile?.photoUrl} size={44} />
          <span className="min-w-0"><span className="block truncate text-[17px] font-bold leading-tight">{profile?.display_name ?? 'Chat'}</span>
            <span className="block truncate text-[13px] text-silver">{profile?.username && `@${profile.username}`}{state?.seen && <span className="text-accent" data-testid="last-seen">{profile?.username && ' · '}{active(state.seen)}</span>}</span></span>
        </Link>
        <button onClick={() => go('info')} className="grid h-11 w-11 shrink-0 place-items-center rounded-full" aria-label="Chat info" data-testid="chat-options"><MoreHorizontal size={22} /></button>
      </header>

      <div className="flex-1 py-3">
        {request && (
          <div className="card mb-4 p-4" data-testid="request-card">
            <p className="font-bold">{name} wants to message you</p>
            <p className="mt-0.5 text-[14px] text-silver">They can’t see that you’ve read this.</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <button onClick={() => void run(() => acceptChat(other), 'Moved to Chats', () => { setAccepted(true); ask(); })} className="btn-primary !h-11 !px-2" data-testid="accept">Accept</button>
              <button onClick={() => { if (confirm('Delete this request? They won’t be told.')) void run(() => declineRequest(other), 'Request deleted', onBack); }} className="btn-ghost !h-11 !px-2" data-testid="decline">Delete</button>
              <button onClick={() => { if (confirm(`Block ${name}? They can’t message you, follow you or see your posts. They won’t be told.`)) void run(() => block(other), `${name} is blocked`, onBack); }} className="btn-ghost !h-11 !px-2 text-danger">Block</button>
            </div>
            <div className="mt-1.5 flex justify-between text-[14px] font-semibold"><button onClick={() => void run(async () => { await acceptChat(other); await setFollow(other, true); }, 'Accepted and followed', () => { setAccepted(true); ask(); })} className="h-10 text-accent">Accept and follow</button><button onClick={() => report1()} className="flex h-10 items-center gap-1.5 text-silver"><Flag size={14} /> Report</button></div>
          </div>
        )}
        {more && <button onClick={() => void earlier()} disabled={older} className="mx-auto mb-2 flex h-11 items-center text-[14px] font-semibold text-silver" data-testid="earlier">{older ? <Loader2 size={17} className="animate-spin" /> : 'Earlier messages'}</button>}
        {msgs === null && <p className="flex justify-center py-16 text-silver" aria-label="Loading"><Loader2 className="animate-spin" /></p>}
        {err && !all.length && <div className="py-12 text-center"><p className="text-silver">{err}</p><button onClick={() => void load()} className="btn-ghost mt-4">Try again</button></div>}
        {msgs?.length === 0 && !temps.length && !err && <p className="py-12 text-center text-[15px] text-silver">{profile ? `Say hi to ${name}.` : 'Say hi.'}</p>}
        {all.map((m, i) => {
          const mine = m.sender === me, prev = all[i - 1], quoted = m.reply_to ? byId.get(m.reply_to) : undefined, rs = reactions[m.id] ?? [];
          const newDay = !prev || dayOf(prev.created_at) !== dayOf(m.created_at), close = !newDay && prev?.sender === m.sender;
          return (
            <div key={m.id}>
              {newDay && <p className="my-3 text-center text-[13px] font-semibold text-silver">{dayLabel(m.created_at)}</p>}
              <div id={`m-${m.id}`} className={cx('group flex flex-col rounded-2xl transition-colors duration-700', mine ? 'items-end' : 'items-start', close ? 'mt-1' : 'mt-3', flash === m.id && 'bg-accent/15')} data-testid="message" data-mine={mine}
                onClick={(e) => { if (!m.pending && !(e.target as HTMLElement).closest('a,button,video,audio,input')) setAct(m); }}>
                {m.reply_to && <button type="button" onClick={() => { if (quoted) void jumpTo(quoted); }} className="mb-1 max-w-[80%] truncate rounded-xl border-l-[3px] border-accent bg-raised px-3 py-1.5 text-left text-[13px] text-silver">{quoted ? preview(quoted) : 'Earlier message'}</button>}
                {m.attachment && <div className="max-w-[85%]"><FileBubble m={m} local={drafts.current.get(m.id)?.url} onOpen={() => setViewer(m.id)} /></div>}
                {guideIn(m.body).text && <span className={cx('max-w-[82%] cursor-pointer whitespace-pre-wrap break-words rounded-[20px] px-4 py-2.5 text-[16px] leading-snug', mine ? 'rounded-br-md bg-primary text-on-primary' : 'rounded-bl-md bg-raised', m.pending === 'failed' && 'opacity-60')}>{linkParts(guideIn(m.body).text).map((x, k) => (x.href ? <a key={k} href={x.href} target="_blank" rel="noreferrer noopener" className="break-all underline underline-offset-2">{x.text}</a> : x.text))}</span>}
                {guideIn(m.body).guide && <GuideCard g={guideIn(m.body).guide!} className="mt-1 max-w-[82%]" />}
                {m.shared_post && <Link to={`/post/${m.shared_post.post_id}`} className="mt-1 max-w-[82%] rounded-[20px] bg-surface px-4 py-3 text-[15px]" style={{ boxShadow: 'var(--shadow)' }}><span className="block text-[13px] text-silver">Post</span><b className="line-clamp-2">{m.shared_post.title}</b></Link>}
                {m.recipe && <div className="w-full max-w-[92%] [&>div]:mx-0"><SharedRecipeCard recipe={m.recipe} /></div>}
                <span className="mt-0.5 flex items-center gap-1.5 px-1.5 text-[12px] text-silver">
                  {rs.length > 0 && <span className="rounded-full bg-raised px-2 py-0.5 text-[13px]">{rs.map((r) => r.emoji).join(' ')}</span>}
                  {m.pending === 'failed' ? <><span className="text-danger">Not sent</span><button onClick={() => void deliver(m.id)} className="hit font-semibold text-accent" data-testid="retry">Try again</button><button onClick={() => undo(m.id)} className="hit font-semibold">Remove</button></>
                    : <>{m.edited_at && 'Edited · '}{time(m.created_at)}{mine && <Ticks m={m} words={m.id === lastMine} />}</>}
                  {!m.pending && <button type="button" onClick={() => setAct(m)} className="sr-only focus:not-sr-only" aria-label="Message options">Options</button>}
                </span>
              </div>
            </div>
          );
        })}
        <div ref={end} className="h-1" />
      </div>

      {away && <button onClick={() => { stick.current = true; end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }); }} className="fixed bottom-28 right-[max(1rem,calc(50%-15rem))] z-20 grid h-11 w-11 place-items-center rounded-full bg-surface" style={{ boxShadow: 'var(--shadow)' }} aria-label="Newest messages"><ArrowDown size={19} /></button>}

      <div className="sticky bottom-0 z-20 -mx-4 bg-bg/95 px-4 pb-[max(env(safe-area-inset-bottom),.75rem)] pt-2 backdrop-blur-xl">
        {request ? null : !canWrite ? <p className="py-3 text-center text-[15px] text-silver" data-testid="cant-message"><ShieldOff size={15} className="mr-1.5 inline" />You can’t message {name}.</p>
          : asking && state!.left === 0 ? <p className="py-3 text-center text-[15px] text-silver" data-testid="wait-accept">You can send more once {name} accepts.</p> : (
          <>
            {asking && <p className="pb-2 text-center text-[13px] text-silver" data-testid="as-request">{name} gets this as a request.</p>}
            {(replyTo || editing) && (
              <div className="mb-2 flex items-center gap-2 rounded-2xl bg-raised px-3.5 py-1 text-[14px]"><span className="min-w-0 flex-1 truncate"><b>{editing ? 'Editing' : 'Replying to'}</b> · {preview((editing ?? replyTo)!)}</span><button onClick={() => { setReplyTo(null); if (editing) { setEditing(null); setText(''); } }} className="grid h-10 w-10 place-items-center" aria-label="Cancel"><X size={17} /></button></div>
            )}
            {post && <div className="mb-2 flex items-center gap-2 rounded-2xl bg-raised px-3.5 py-1 text-[14px]"><span className="min-w-0 flex-1 truncate"><b>Post</b> · {post.title}</span><button onClick={() => setPost(undefined)} className="grid h-10 w-10 place-items-center" aria-label="Don’t send"><X size={17} /></button></div>}
            {guide && <div className="mb-2 flex items-center gap-2 rounded-2xl bg-raised px-3.5 py-1 text-[14px]" data-testid="chat-guide"><span className="min-w-0 flex-1 truncate"><b>Guide</b> · {guide.title}</span><button onClick={() => setGuide(undefined)} className="grid h-10 w-10 place-items-center" aria-label="Don’t send"><X size={17} /></button></div>}
            {(picks.length > 0 || preparing) && (
              <div className="no-scrollbar mb-2 flex gap-2 overflow-x-auto" data-testid="picks">
                {picks.map((p) => (
                  <div key={p.key} className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-raised">
                    <button onClick={() => setLook(p)} className="h-full w-full" aria-label={`Preview ${p.file.name}`}>{p.file.type.startsWith('image/') ? <img src={p.url} alt="" className="h-full w-full object-cover" /> : p.file.type.startsWith('video/') ? <video src={`${p.url}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center p-1.5 text-[11px] font-semibold"><FileText size={22} className="text-accent" /><span className="line-clamp-2 break-all">{p.file.name}</span></span>}</button>
                    <button onClick={() => setPicks((x) => x.filter((y) => y.key !== p.key))} className="absolute right-0.5 top-0.5 grid h-8 w-8 place-items-center rounded-full bg-black/60 text-white" aria-label={`Remove ${p.file.name}`}><X size={14} /></button>
                  </div>
                ))}
                {preparing && <span className="grid h-20 w-20 shrink-0 place-items-center rounded-2xl bg-raised"><Loader2 className="animate-spin text-silver" /></span>}
              </div>
            )}
            <div className="flex items-end gap-2">
              {files_ok && !editing && <button onClick={() => { haptic(); setPlus(true); }} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-raised" aria-label="Attach" data-testid="chat-plus"><Plus size={23} /></button>}
              <textarea ref={box} rows={1} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); void send(); } }} placeholder="Message" aria-label="Message" className="min-h-[48px] min-w-0 flex-1 resize-none rounded-[24px] bg-raised px-4 py-[13px] text-[16px] leading-snug outline-none placeholder:text-silver" data-testid="chat-box" />
              {text.trim() || picks.length || post || guide || editing || !files_ok || !rich
                ? <button onClick={() => void send()} disabled={preparing || (!text.trim() && !picks.length && !post && !guide)} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-on-primary disabled:opacity-40" aria-label={editing ? 'Save edit' : 'Send'} data-testid="send"><ArrowUp size={21} /></button>
                : <button onClick={() => { haptic(); setVoice(true); }} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-on-primary" aria-label="Voice message" data-testid="chat-voice"><Mic size={21} /></button>}
            </div>
          </>
        )}
      </div>
      <input ref={photos} type="file" hidden multiple accept="image/*" data-testid="pick-photos" onChange={(e) => { const l = e.target; void choose(l.files, true).then(() => { l.value = ''; }); }} />
      <input ref={camera} type="file" hidden accept="image/*" capture="environment" data-testid="pick-camera" onChange={(e) => { const l = e.target; void choose(l.files, true).then(() => { l.value = ''; }); }} />
      <input ref={videos} type="file" hidden multiple accept="video/mp4,video/quicktime,video/webm,video/*" data-testid="pick-videos" onChange={(e) => { void choose(e.target.files, false); e.target.value = ''; }} />
      <input ref={files} type="file" hidden multiple accept={rich ? `${DOC_TYPES.join(',')},.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv` : '.pdf,.txt'} data-testid="pick-files" onChange={(e) => { void choose(e.target.files, false); e.target.value = ''; }} />

      <Sheet open={plus} onClose={() => setPlus(false)} title="Send">
        <div className="grid grid-cols-3 gap-y-5 pb-3" data-testid="attach-menu">{TOOLS.map(([l, I, fn]) => <button key={l} onClick={() => { setPlus(false); fn(); }} className="flex flex-col items-center gap-2 text-[14px] font-semibold"><span className="grid h-14 w-14 place-items-center rounded-full bg-accent/10 text-accent"><I size={24} /></span>{l}</button>)}</div>
      </Sheet>
      <Sheet open={voice} onClose={() => setVoice(false)} title="Voice message">{voice && <Recorder onDone={(m) => { setVoice(false); const type = m.blob.type.split(';')[0], ext = type.includes('mp4') ? 'm4a' : type.split('/')[1]; const file = new File([m.blob], `Voice message.${ext}`, { type }), url = URL.createObjectURL(file); urls.current.push(url); quick({ file, url, seconds: m.seconds }); }} />}</Sheet>
      <Sheet open={recipesOpen && canWrite && !!state} onClose={() => setRecipesOpen(false)} title="Send a recipe">
        {recipes.length ? recipes.map((r) => <button key={r.id} onClick={() => { setRecipesOpen(false); quick({ recipe: toShared(r) }); }} className="flex min-h-[52px] w-full items-center gap-3 text-left font-semibold"><ChefHat size={18} className="shrink-0 text-accent" />{r.name}</button>)
          : <div className="py-4 text-center"><p className="text-silver">You haven’t made a recipe yet.</p><Link to="/recipe" className="btn-ghost mt-4 inline-flex">Create a recipe</Link></div>}
      </Sheet>
      <Sheet open={!!act} onClose={() => setAct(null)} title="Message">
        {act && (
          <>
            <div className="flex justify-between gap-1" role="group" aria-label="React">
              {REACTIONS.map((e) => { const on = (reactions[act.id] ?? []).some((r) => r.user_id === me && r.emoji === e); return <button key={e} onClick={() => { const m = act; setAct(null); reactDM(m.id, on ? null : e).then(load, (x: Error) => toast(x.message)); }} className={cx('grid h-11 w-11 place-items-center rounded-full text-[22px]', on ? 'bg-accent/20' : 'bg-raised')} aria-pressed={on}>{e}</button>; })}
            </div>
            <div className="mt-3 divide-y divide-line">
              {canWrite && <Act icon={<Reply size={18} />} label="Reply" onClick={() => { setReplyTo(act); setEditing(null); setAct(null); box.current?.focus(); }} />}
              {act.body && <Act icon={<Copy size={18} />} label="Copy" onClick={() => { navigator.clipboard?.writeText(act.body!).then(() => toast('Copied'), () => toast('Couldn’t copy')); setAct(null); }} />}
              {act.sender === me && act.body && canWrite && <Act icon={<Pencil size={18} />} label="Edit" onClick={() => { setEditing(act); setReplyTo(null); setPicks([]); setText(act.body!); setAct(null); box.current?.focus(); }} />}
              {rich && <Act icon={<Trash2 size={18} />} label="Delete for me" onClick={() => { const m = act; setAct(null); void run(() => hideDM(m.id), 'Deleted for you', () => void load()); }} />}
              {act.sender === me && <Act icon={<Undo2 size={18} />} label="Unsend for everyone" danger onClick={() => { const m = act; if (!confirm('Unsend this message? It’s removed for both of you.')) return; setAct(null); void run(() => deleteDM(m), 'Unsent', () => void load()); }} />}
              {act.sender !== me && <Act icon={<Flag size={18} />} label="Report" danger onClick={() => { report1(act); setAct(null); }} />}
            </div>
          </>
        )}
      </Sheet>
      {reportSheet}
      {viewer && <MediaViewer list={media} start={viewer} me={me} onClose={() => setViewer(null)} onReport={(m) => { setViewer(null); report1(m); }} />}
      {look && (
        <div className="fixed inset-0 z-[60] flex flex-col bg-black" role="dialog" aria-modal="true" aria-label="Preview">
          <div className="pt-safe px-4 pb-3"><button onClick={() => setLook(null)} className="grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white" aria-label="Close preview"><X size={20} /></button></div>
          <div className="flex min-h-0 flex-1 items-center justify-center p-2 text-white">{look.file.type.startsWith('image/') ? <img src={look.url} alt="" className="max-h-full max-w-full object-contain" /> : look.file.type.startsWith('video/') ? <video src={look.url} controls playsInline className="max-h-full max-w-full" /> : <p className="px-6 text-center"><FileText size={44} className="mx-auto" /><span className="mt-3 block break-all font-semibold">{look.file.name}</span><span className="text-white/70">{sizeOf(look.file.size)}</span></p>}</div>
        </div>
      )}
    </div>
  );
}

function Act({ icon, label, onClick, danger }: { icon: React.ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return <button onClick={onClick} className={cx('flex min-h-[52px] w-full items-center gap-3.5 text-left font-semibold', danger && 'text-danger')}><span className={danger ? undefined : 'text-silver'}>{icon}</span>{label}</button>;
}
function Ticks({ m, words }: { m: DM; words: boolean }) {
  const [label, I] = m.pending ? ['Sending', Clock] as const : m.read_at ? ['Read', CheckCheck] as const : m.delivered_at ? ['Delivered', CheckCheck] as const : ['Sent', Check] as const;
  return <span className={cx('flex items-center gap-1', m.read_at && 'text-accent')}><I size={14} aria-hidden />{words ? label : <span className="sr-only">{label}</span>}</span>;
}
