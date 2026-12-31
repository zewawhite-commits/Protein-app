import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react';
import type { Media } from '@/lib/social';
import { clock } from '@/lib/postKinds';
import { cx } from '../ui';

/** A voice note: play, a bar you can drag, and the time. */
export function VoiceNote({ url, seconds, onRemove }: { url?: string; seconds?: number; onRemove?: () => void }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [on, setOn] = useState(false), [at, setAt] = useState(0), [len, setLen] = useState(seconds ?? 0);
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-raised p-2.5" data-testid="voice-note">
      <audio ref={ref} src={url} preload="none" onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => { setOn(false); setAt(0); }}
        onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)} onLoadedMetadata={(e) => { const d = e.currentTarget.duration; if (Number.isFinite(d) && d > 0) setLen(d); }} />
      <button type="button" disabled={!url} onClick={() => { const a = ref.current!; if (on) a.pause(); else void a.play().catch(() => undefined); }} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-on-primary" aria-label={on ? 'Pause voice note' : 'Play voice note'}>{on ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="ml-0.5" />}</button>
      <input type="range" min={0} max={Math.max(1, Math.round(len))} step={0.1} value={Math.min(at, len || 1)} onChange={(e) => { const v = Number(e.target.value); setAt(v); if (ref.current) ref.current.currentTime = v; }} className="h-1 min-w-0 flex-1 accent-[rgb(var(--accent))]" aria-label="Position" />
      <span className="num shrink-0 text-[13px] font-semibold text-silver">{clock(at > 0.3 ? at : len) || '0:00'}</span>
      {onRemove && <button type="button" onClick={onRemove} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-silver" aria-label="Remove voice note"><X size={17} /></button>}
    </div>
  );
}

/** Photos side by side, a video, a voice note. Tap a photo to see all of it. */
export function PostMedia({ media, title }: { media: Media[]; title: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const pics = media.filter((m) => m.type === 'image' && m.url), videos = media.filter((m) => m.type === 'video' && m.url), voice = media.filter((m) => m.type === 'audio');
  if (!pics.length && !videos.length && !voice.length) return null;
  return (
    <div className="mt-3 grid gap-2">
      {pics.length > 0 && (
        <div className={cx('grid gap-1.5 overflow-hidden rounded-2xl', pics.length > 1 && 'grid-cols-2')}>
          {pics.slice(0, 4).map((m, i) => (
            <button key={m.path} type="button" onClick={() => setOpen(i)} className={cx('relative block w-full overflow-hidden bg-raised', pics.length === 1 ? 'aspect-[4/3]' : pics.length === 3 && i === 0 ? 'col-span-2 aspect-[2/1]' : 'aspect-square')} aria-label={`Photo ${i + 1} of ${pics.length}${m.label ? `, ${m.label}` : ''}. Open`}>
              <img src={m.url} alt={m.label || title} loading="lazy" className="h-full w-full object-cover" />
              {m.label && <span className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2.5 py-1 text-[13px] font-semibold text-white">{m.label}</span>}
              {i === 3 && pics.length > 4 && <span className="absolute inset-0 grid place-items-center bg-black/50 text-[22px] font-bold text-white">+{pics.length - 4}</span>}
            </button>
          ))}
        </div>
      )}
      {videos.map((m) => (
        // Loads only when played, so scrolling the feed doesn't use up anyone's data.
        <video key={m.path} src={m.url} poster={m.thumbUrl} controls playsInline preload={m.thumbUrl ? 'none' : 'metadata'} className="max-h-[70dvh] w-full rounded-2xl bg-black" aria-label={`Video: ${title}`} data-testid="post-video" />
      ))}
      {voice.map((m) => <VoiceNote key={m.path} url={m.url} seconds={m.seconds} />)}
      {open !== null && <Viewer pics={pics} at={open} onAt={setOpen} onClose={() => setOpen(null)} title={title} />}
    </div>
  );
}

function Viewer({ pics, at, onAt, onClose, title }: { pics: Media[]; at: number; onAt: (n: number) => void; onClose: () => void; title: string }) {
  const box = useRef<HTMLDivElement>(null), start = useRef(0);
  const go = (d: number) => { const n = at + d; if (n >= 0 && n < pics.length) onAt(n); };
  useEffect(() => { box.current?.focus(); const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = o; }; }, []);
  const m = pics[at];
  return (
    <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Photo" className="fixed inset-0 z-[60] flex flex-col bg-black outline-none" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); }}
      onTouchStart={(e) => { start.current = e.touches[0].clientX; }} onTouchEnd={(e) => { const d = e.changedTouches[0].clientX - start.current; if (Math.abs(d) > 50) go(d < 0 ? 1 : -1); }}>
      <div className="pt-safe flex items-center justify-between px-4 py-3 text-white">
        <button onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full bg-white/15" aria-label="Close"><X size={20} /></button>
        <span className="num text-[15px] font-semibold">{m.label ? `${m.label} · ` : ''}{pics.length > 1 ? `${at + 1} of ${pics.length}` : ''}</span>
        <span className="w-11" />
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center p-2">
        <img src={m.url} alt={m.label || title} className="max-h-full max-w-full object-contain" />
        {at > 0 && <button onClick={() => go(-1)} className="absolute left-3 grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white" aria-label="Previous photo"><ChevronLeft size={22} /></button>}
        {at < pics.length - 1 && <button onClick={() => go(1)} className="absolute right-3 grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white" aria-label="Next photo"><ChevronRight size={22} /></button>}
      </div>
    </div>
  );
}
