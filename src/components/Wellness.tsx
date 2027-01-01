import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bookmark, ChevronRight, Link2, Lock, Send, SquarePen } from 'lucide-react';
import { KINDS, guideLink, guidePath, guidesAbout, type GuideInfo } from '@/lib/wellness';
import { COVER, guidePhoto } from '@/lib/wellnessPhotos';
import { useHasTier } from '@/lib/perks';
import { useStore } from '@/store/useStore';
import { Sheet, cx } from './ui';
import { haptic, toast } from './fx';

export const kindName = (g: GuideInfo) => KINDS.find((k) => k.id === g.kind)!.one;

/** A photograph that fills its box. If it can't load, the box stays a quiet tint. */
export function Photo({ src, className, eager, children }: { src: string; className?: string; eager?: boolean; children?: ReactNode }) {
  const [bad, setBad] = useState('');
  return (
    <span className={cx('relative block overflow-hidden bg-raised', className)}>
      {bad !== src && <img src={src} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setBad(src)} className="absolute inset-0 h-full w-full object-cover object-[50%_35%]" />}
      {children}
    </span>
  );
}

/** A guide in a list. */
export function GuideRow({ g, onOpen, why }: { g: GuideInfo; onOpen?: () => void; /** Why it's suggested, in place of its topic. */ why?: string }) {
  return (
    <Link to={guidePath(g.id)} onClick={onOpen} className="flex items-center gap-3.5 py-2.5 active:opacity-70" data-testid="guide-row">
      <Photo src={guidePhoto(g, true)} className="h-16 w-16 shrink-0 rounded-2xl" />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[16px] font-semibold leading-snug">{g.title}</span>
        <span className="line-clamp-1 text-[14px] text-silver">{why ?? `${kindName(g)} · ${g.sub}`}</span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-dim" />
    </Link>
  );
}

/** A guide as a picture with its name under it, for rows you swipe and for grids. */
export function GuideTile({ g, why, wide, className }: { g: GuideInfo; why?: string; wide?: boolean; className?: string }) {
  return (
    <Link to={guidePath(g.id)} className={cx('block active:opacity-80', className)} data-testid="guide-row">
      <Photo src={guidePhoto(g)} className={cx('rounded-[20px]', wide ? 'aspect-[4/3]' : 'aspect-[5/6]')} />
      <span className="mt-2 line-clamp-2 text-[15px] font-semibold leading-snug">{g.title}</span>
      <span className="mt-0.5 line-clamp-1 text-[13px] text-silver">{why ?? kindName(g)}</span>
    </Link>
  );
}

/** A row of guides you swipe through. */
export function Rail({ title, list, more, why, wide, testId }: { title: string; list: GuideInfo[]; more?: () => void; why?: (g: GuideInfo) => string | undefined; wide?: boolean; testId?: string }) {
  if (!list.length) return null;
  return (
    <section className="mt-7" data-testid={testId} aria-label={title}>
      <div className="flex items-center justify-between gap-3"><h2 className="section-title">{title}</h2>{more && <button onClick={more} className="hit shrink-0 text-[14px] font-semibold text-accent" aria-label={`See all: ${title}`}>See all</button>}</div>
      <div className="no-scrollbar -mx-5 mt-2.5 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5">
        {list.map((g) => <GuideTile key={g.id} g={g} why={why?.(g)} wide={wide} className={cx('shrink-0 snap-start', wide ? 'w-[232px]' : 'w-[148px]')} />)}
      </div>
    </section>
  );
}

/** A guide shared in a post or a message. Anyone sees what it's called; opening it needs Plus. */
export function GuideCard({ g, className, still }: { g: GuideInfo; className?: string; /** Attached to something being written: nothing to open yet. */ still?: boolean }) {
  const plus = useHasTier('plus');
  return (
    <Link to={guidePath(g.id)} onClick={(e) => e.stopPropagation()} className={cx('flex items-center gap-3 rounded-2xl bg-accent/10 p-2.5 pr-3.5 text-left text-ink', className)} data-testid="guide-card">
      <Photo src={guidePhoto(g, true)} className="h-14 w-14 shrink-0 rounded-xl" />
      <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold leading-snug">{g.title}</span><span className="block text-[13px] text-silver">Wellness Library · {kindName(g)}</span></span>
      {still ? null : plus ? <ChevronRight size={18} className="shrink-0 text-silver" /> : <span className="flex shrink-0 items-center gap-1 text-[13px] font-semibold text-accent"><Lock size={13} /> Plus</span>}
    </Link>
  );
}

export function SaveGuide({ g }: { g: GuideInfo }) {
  const on = useStore((s) => (s.savedGuides ?? []).some((x) => x.id === g.id));
  return <button onClick={() => { haptic(); toast(useStore.getState().toggleSavedGuide(g.id) ? 'Saved' : 'Removed from Saved'); }} aria-pressed={on} aria-label={on ? 'Remove from Saved' : 'Save'} className={cx('grid h-11 w-11 place-items-center rounded-full bg-surface', on ? 'text-accent' : 'text-ink')} style={{ boxShadow: 'var(--shadow)' }} data-testid="save-guide"><Bookmark size={20} fill={on ? 'currentColor' : 'none'} /></button>;
}

export function ShareGuide({ g, open, onClose }: { g: GuideInfo; open: boolean; onClose: () => void }) {
  const nav = useNavigate();
  const link = async () => {
    const url = guideLink(g.id); haptic(); onClose();
    if (navigator.share) { try { await navigator.share({ title: g.title, url }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { toast(url); }
  };
  const ways = [
    { icon: SquarePen, label: 'Post to Feed', run: () => { onClose(); nav(`/post/new?type=tip&guide=${g.id}`); } },
    { icon: Send, label: 'Send in a message', run: () => { onClose(); nav(`/messages?guide=${g.id}`); } },
    { icon: Link2, label: 'Share a link', run: () => void link() },
  ];
  return (
    <Sheet open={open} onClose={onClose} title="Share">
      <div className="divide-y divide-line">{ways.map((w) => <button key={w.label} onClick={w.run} className="flex h-14 w-full items-center gap-3.5 text-left text-[16px] font-semibold"><w.icon size={20} className="text-accent" />{w.label}</button>)}</div>
      <p className="mt-2 text-[14px] text-silver">People on Plus can open it.</p>
    </Sheet>
  );
}

/** Under a Coach reply: guides on what was asked. */
export function GuideMention({ text }: { text: string }) {
  const plus = useHasTier('plus');
  const [hits] = useState(() => guidesAbout(text));
  if (!plus || !hits.length) return null;
  return <div className="mt-2 space-y-2" data-testid="coach-guides">{hits.map((g) => <GuideCard key={g.id} g={g} />)}</div>;
}

/** Home: one card, for members. */
export function WellnessCard() {
  if (!useHasTier('plus')) return null;
  return (
    <Link to="/library" onClick={() => haptic()} className="mt-3 block transition active:scale-[.99]" data-testid="wellness-card">
      <Photo src={COVER[1]} className="h-[132px] rounded-[20px]">
        <span className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/45 to-transparent" />
        <span className="absolute inset-x-4 bottom-3.5 text-white"><span className="block text-[18px] font-bold leading-tight">Wellness Library</span><span className="mt-0.5 block text-[14px] text-white/85">Hair, skin, nails, habits and more</span></span>
      </Photo>
    </Link>
  );
}
