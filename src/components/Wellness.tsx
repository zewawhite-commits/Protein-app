import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bookmark, Brain, ChevronRight, Dumbbell, Eye, Flower, Flower2, Hand, HeartPulse, Leaf, Link2, Lock, MoonStar, PersonStanding, Pill, Salad, Send, Smile, Sparkles, SquarePen, Sun, Waves, type LucideIcon } from 'lucide-react';
import { KINDS, guideLink, guidePath, guidesAbout, type Cat, type GuideInfo } from '@/lib/wellness';
import { useHasTier } from '@/lib/perks';
import { useStore } from '@/store/useStore';
import { Sheet, cx } from './ui';
import { haptic, toast } from './fx';

export const CAT_ICON: Record<Cat, LucideIcon> = { hair: Waves, skin: Sparkles, natural: Leaf, women: Flower, body: PersonStanding, habits: Sun, sleep: MoonStar, food: Salad, nails: Hand, mind: Brain, fitness: Dumbbell, oral: Smile, eyes: Eye, supplements: Pill, lifestyle: HeartPulse };
export const kindName = (g: GuideInfo) => KINDS.find((k) => k.id === g.kind)!.one;

export function GuideRow({ g, onOpen, why, bare }: { g: GuideInfo; onOpen?: () => void; /** In a list where every icon would be the same. */ bare?: boolean; /** Why it's suggested, in place of its topic. */ why?: string }) {
  const I = CAT_ICON[g.cat];
  return (
    <Link to={guidePath(g.id)} onClick={onOpen} className="flex items-center gap-3.5 py-3 active:opacity-70" data-testid="guide-row">
      {!bare && <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent/10 text-accent"><I size={21} /></span>}
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold leading-snug">{g.title}</span>
        <span className="line-clamp-1 text-[14px] text-silver">{bare ? g.sum : why ?? `${kindName(g)} · ${g.sub}`}</span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-dim" />
    </Link>
  );
}

/** A guide shared in a post or a message. Anyone sees what it's called; opening it needs Plus. */
export function GuideCard({ g, className, still }: { g: GuideInfo; className?: string; /** Attached to something being written: nothing to open yet. */ still?: boolean }) {
  const I = CAT_ICON[g.cat], plus = useHasTier('plus');
  return (
    <Link to={guidePath(g.id)} onClick={(e) => e.stopPropagation()} className={cx('flex items-center gap-3 rounded-2xl bg-accent/10 p-3.5 text-left text-ink', className)} data-testid="guide-card">
      <I size={22} className="shrink-0 text-accent" />
      <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold leading-snug">{g.title}</span><span className="block text-[13px] text-silver">Wellness Library · {kindName(g)}</span></span>
      {still ? null : plus ? <ChevronRight size={18} className="shrink-0 text-silver" /> : <span className="flex shrink-0 items-center gap-1 text-[13px] font-semibold text-accent"><Lock size={13} /> Plus</span>}
    </Link>
  );
}

export function SaveGuide({ g }: { g: GuideInfo }) {
  const on = useStore((s) => (s.savedGuides ?? []).some((x) => x.id === g.id));
  return <button onClick={() => { haptic(); toast(useStore.getState().toggleSavedGuide(g.id) ? 'Saved' : 'Removed from Saved'); }} aria-pressed={on} aria-label={on ? 'Remove from Saved' : 'Save'} className={cx('grid h-11 w-11 place-items-center rounded-full bg-raised', on && 'text-accent')} data-testid="save-guide"><Bookmark size={20} fill={on ? 'currentColor' : 'none'} /></button>;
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
    <Link to="/library" onClick={() => haptic()} className="card mt-3 flex items-center gap-3.5 p-4 transition active:scale-[.99]" data-testid="wellness-card">
      <Flower2 size={22} className="shrink-0 text-accent" />
      <span className="min-w-0 flex-1"><span className="block text-[16px] font-bold">Wellness Library</span><span className="block truncate text-[14px] text-silver">Hair, skin, nails, habits and more</span></span>
      <ChevronRight size={18} className="text-dim" />
    </Link>
  );
}
