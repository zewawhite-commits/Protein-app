import { guideIn } from '@/lib/wellness';
import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, FileText, Flag, Forward, Loader2, MessageSquareText, Play, X } from 'lucide-react';
import { chats, fileUrl, forwardFile, saveFile, type Attachment, type ChatSummary, type DM } from '@/lib/dm';
import { Avatar } from '../Avatar';
import { VoiceNote } from '../social/PostMedia';
import { Sheet } from '../ui';
import { haptic, toast } from '../fx';

export const isImage = (a: Attachment) => a.type.startsWith('image/'), isVideo = (a: Attachment) => a.type.startsWith('video/'), isAudio = (a: Attachment) => a.type.startsWith('audio/');
export const sizeOf = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
/** One line about a message, for lists and replies. */
export const preview = (m: DM) => (m.attachment ? (isImage(m.attachment) ? 'Photo' : isVideo(m.attachment) ? 'Video' : isAudio(m.attachment) ? 'Voice message' : m.attachment.name) + (m.body ? ` · ${m.body}` : '') : m.recipe ? `Recipe: ${m.recipe.name}` : m.shared_post ? `Post: ${m.shared_post.title}` : bodyLine(m.body));
const bodyLine = (b?: string | null) => { const { text, guide } = guideIn(b); return guide ? `Guide: ${guide.title}${text ? ` · ${text}` : ''}` : b ?? ''; };

/** The short-lived private link to a file. `null` once it's no longer there. */
export function useFileUrl(path?: string) {
  const [url, setUrl] = useState<string | null | undefined>();
  useEffect(() => { let live = true; setUrl(undefined); if (path) fileUrl(path).then((u) => { if (live) setUrl(u); }, () => { if (live) setUrl(null); }); return () => { live = false; }; }, [path]);
  return url;
}

/** A photo, video, voice message or document inside a chat. */
export function FileBubble({ m, local, onOpen }: { m: DM; local?: string; onOpen: () => void }) {
  const a = m.attachment!, fetched = useFileUrl(a.path || undefined), url = local ?? fetched;
  if (url === null) return <span className="mb-1 rounded-2xl bg-raised px-3.5 py-2.5 text-[14px] text-silver">This file isn’t available any more</span>;
  const wait = m.pending === 'sending' && <span className="absolute inset-0 grid place-items-center bg-black/25 text-white"><Loader2 size={22} className="animate-spin" /></span>;
  if (isAudio(a)) return <div className="mb-1 w-64 max-w-full"><VoiceNote url={url ?? undefined} seconds={a.seconds} /></div>;
  if (isImage(a) || isVideo(a)) return (
    <button type="button" onClick={onOpen} disabled={!url || !!m.pending} className="relative mb-1 block h-56 w-56 max-w-full overflow-hidden rounded-[20px] bg-raised" aria-label={isVideo(a) ? 'Play video' : 'Open photo'}>
      {url && (isImage(a) ? <img src={url} alt="" className="h-full w-full object-cover" /> : <video src={`${url}#t=0.1`} className="h-full w-full object-cover" muted playsInline preload="metadata" />)}
      {isVideo(a) && !m.pending && <span className="absolute inset-0 grid place-items-center"><span className="grid h-12 w-12 place-items-center rounded-full bg-black/55 text-white"><Play size={20} fill="currentColor" /></span></span>}
      {wait}
    </button>
  );
  return (
    <button type="button" onClick={() => { haptic(); saveFile(a).catch((e: Error) => toast(e.message)); }} disabled={!!m.pending} className="mb-1 flex max-w-full items-center gap-3 rounded-[20px] bg-surface px-3.5 py-3 text-left" style={{ boxShadow: 'var(--shadow)' }}>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">{m.pending === 'sending' ? <Loader2 size={18} className="animate-spin" /> : <FileText size={19} />}</span>
      <span className="min-w-0"><span className="block truncate text-[15px] font-semibold">{a.name}</span><span className="block text-[13px] text-silver">{sizeOf(a.size)}</span></span>
    </button>
  );
}

/** Full-screen photos and videos: swipe through, save, send on, go to the message, report. */
export function MediaViewer({ list, start, me, onClose, onJump, onReport }: { list: DM[]; start: string; me?: string; onClose: () => void; onJump?: (m: DM) => void; onReport: (m: DM) => void }) {
  const [at, setAt] = useState(() => Math.max(0, list.findIndex((m) => m.id === start)));
  const [sending, setSending] = useState(false), [x0, setX0] = useState<number | null>(null);
  const m = list[at], url = useFileUrl(m?.attachment?.path);
  const go = (d: number) => setAt((n) => Math.min(list.length - 1, Math.max(0, n + d)));
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  });
  if (!m?.attachment) return null;
  const a = m.attachment, btn = 'grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white';
  return (
    <div className="fixed inset-0 z-[45] flex flex-col bg-black" role="dialog" aria-modal="true" aria-label={isVideo(a) ? 'Video' : 'Photo'} data-testid="media-viewer">
      <div className="pt-safe flex items-center justify-between gap-2 px-4 pb-3">
        <button onClick={onClose} className={btn} aria-label="Close"><X size={20} /></button>
        <span className="flex gap-2">
          {onJump && <button onClick={() => onJump(m)} className={btn} aria-label="Go to message" data-testid="view-in-chat"><MessageSquareText size={18} /></button>}
          <button onClick={() => setSending(true)} className={btn} aria-label="Send to another chat" data-testid="send-on"><Forward size={19} /></button>
          <button onClick={() => { saveFile(a).then(() => toast('Saved'), (e: Error) => toast(e.message)); }} className={btn} aria-label="Save" data-testid="save-file"><Download size={18} /></button>
          {m.sender !== me && <button onClick={() => onReport(m)} className={btn} aria-label="Report"><Flag size={18} /></button>}
        </span>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center p-2" onTouchStart={(e) => setX0(e.touches[0].clientX)} onTouchEnd={(e) => { if (x0 !== null) { const d = e.changedTouches[0].clientX - x0; if (Math.abs(d) > 60) go(d > 0 ? -1 : 1); } setX0(null); }}>
        {url === undefined ? <Loader2 className="animate-spin text-white" /> : url === null ? <p className="text-white/80">This file isn’t available any more</p>
          : isVideo(a) ? <video key={url} src={url} controls autoPlay playsInline className="max-h-full max-w-full" /> : <img src={url} alt="" className="max-h-full max-w-full object-contain" />}
        {at > 0 && <button onClick={() => go(-1)} className={`${btn} absolute left-3`} aria-label="Previous"><ChevronLeft size={20} /></button>}
        {at < list.length - 1 && <button onClick={() => go(1)} className={`${btn} absolute right-3`} aria-label="Next"><ChevronRight size={20} /></button>}
      </div>
      <p className="pb-[max(env(safe-area-inset-bottom),1rem)] pt-2 text-center text-[13px] text-white/70">{new Date(m.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
      <SendOn file={sending ? a : null} onClose={() => setSending(false)} />
    </div>
  );
}

/** Pick a chat to send a file on to. */
export function SendOn({ file, onClose }: { file: Attachment | null; onClose: () => void }) {
  const [list, setList] = useState<ChatSummary[] | null>(null), [busy, setBusy] = useState(''), [sent, setSent] = useState<string[]>([]);
  useEffect(() => { if (!file) return; setSent([]); chats().then((c) => setList(c.filter((x) => !x.request)), () => setList([])); }, [file]);
  return (
    <Sheet open={!!file} onClose={onClose} title="Send to">
      {!list ? <p className="flex justify-center py-6 text-silver"><Loader2 className="animate-spin" /></p> : !list.length ? <p className="py-6 text-center text-silver">No chats yet.</p> : (
        <ul className="divide-y divide-line">{list.map((c) => (
          <li key={c.with} className="flex items-center gap-3 py-2.5">
            <Avatar name={c.profile.display_name} color={c.profile.avatar} photoUrl={c.profile.photoUrl} size={42} />
            <span className="min-w-0 flex-1 truncate font-semibold">{c.profile.display_name}</span>
            <button disabled={!!busy || sent.includes(c.with)} onClick={() => { setBusy(c.with); forwardFile(file!, c.with).then(() => { haptic(); setSent((s) => [...s, c.with]); }, (e: Error) => toast(e.message)).finally(() => setBusy('')); }} className="h-9 min-w-[76px] rounded-full bg-primary px-4 text-[14px] font-semibold text-on-primary disabled:opacity-50">{busy === c.with ? <Loader2 size={16} className="mx-auto animate-spin" /> : sent.includes(c.with) ? 'Sent' : 'Send'}</button>
          </li>
        ))}</ul>
      )}
    </Sheet>
  );
}
