import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, CalendarClock, ChevronLeft, ChevronRight, Droplet, Flame, Heart, Lightbulb, MessageCircle, MessageSquareText, Settings, TriangleAlert, Trophy, UserPlus, Utensils } from 'lucide-react';
import { GONE_KEY, goneSet, groupOf, isAccount, isMessage, readSet, READ_KEY, saveList, useNudges, type NoticeGroup } from '@/components/Notifications';
import { haptic, toast } from '@/components/fx';
import { SwipeAway } from '@/components/Swipe';
import { cx } from '@/components/ui';
import { goBack } from '@/lib/back';
import { deleteNotice, markNoticesRead } from '@/lib/dm';
import { shortAgo, type Nudge } from '@/lib/nudges';

const KIND = { meal: Utensils, win: Trophy, tip: CalendarClock, warn: TriangleAlert } as const;
const SPECIFIC = { like: Heart, comment: MessageSquareText, follow: UserPlus, message: MessageCircle, water: Droplet, streak: Flame, goal: Trophy, routine: Bell } as const;
const GREEN = 'bg-accent/10 text-accent', WARM = 'bg-warn/10 text-warn', FLAME = 'bg-[#F97316]/10 text-[#F97316]';

const EMPTY: Record<'all' | NoticeGroup, [string, string]> = {
  all: ['You’re all caught up', 'Nothing new right now.'],
  reminders: ['No reminders right now', 'Meals, water, workouts and routines show here when they’re due.'],
  social: ['No social activity yet', 'Likes, comments and new followers show here.'],
  updates: ['No updates yet', 'Streaks and goal progress show here.'],
};

/** Everything new: reminders, social activity and progress, with Messages one tap away. */
export default function Notifications() {
  const nav = useNavigate();
  const all = useNudges();
  const [read, setRead] = useState<string[]>(readSet);
  const [gone, setGone] = useState<string[]>(goneSet);
  const [view, setView] = useState<'all' | NoticeGroup>('all');
  const live = all.filter((n) => !gone.includes(n.id));
  const isNew = (n: Nudge) => !n.read && !read.includes(n.id);
  const list = live.filter((n) => !isMessage(n)).sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  const unreadMessages = live.filter((n) => isMessage(n) && isNew(n)).length;
  const shown = list.filter((n) => view === 'all' || groupOf(n) === view);
  const today = new Date().toDateString();
  const earlier = (n: Nudge) => !!n.at && new Date(n.at).toDateString() !== today;
  const count = (g: NoticeGroup) => list.filter((n) => groupOf(n) === g).length;

  const markRead = (ids: string[]) => { const next = [...new Set([...read, ...ids])]; setRead(next); saveList(READ_KEY, next); };
  const markAll = () => { haptic(); markRead(live.map((n) => n.id)); void markNoticesRead().catch(() => undefined); };
  function dismiss(n: Nudge) {
    const next = [...new Set([...gone, n.id])];
    setGone(next); saveList(GONE_KEY, next);
    // Removed from the account only once there's no undoing it.
    const timer = setTimeout(() => { if (isAccount(n)) void deleteNotice(Number(n.id.slice(2))).catch(() => undefined); }, 5500);
    toast('Notification removed', { action: { label: 'Undo', run: () => { clearTimeout(timer); const back = goneSet().filter((id) => id !== n.id); setGone(back); saveList(GONE_KEY, back); } }, ms: 5000 });
  }

  const tabs = [['all', 'All', list.length], ['reminders', 'Reminders', count('reminders')], ['social', 'Social', count('social')], ['updates', 'Updates', count('updates')]] as const;
  const row = (n: Nudge) => {
    const Icon = n.icon ? SPECIFIC[n.icon] : n.update && n.kind === 'tip' ? Lightbulb : KIND[n.kind];
    const warm = n.icon === 'goal' || n.kind === 'warn';
    const inner = (
      <div className="flex items-center gap-4 p-3.5">
        <span className={cx('grid h-12 w-12 shrink-0 place-items-center rounded-full', n.icon === 'streak' ? FLAME : warm ? WARM : GREEN)}><Icon size={22} strokeWidth={1.9} fill={n.icon === 'streak' ? 'currentColor' : 'none'} fillOpacity={0.35} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <p className="text-[16px] font-bold leading-snug">{n.title}</p>
            <span className="flex shrink-0 items-center gap-2 pt-0.5 text-[13px] text-silver">
              {n.at ? shortAgo(n.at) : 'Today'}
              {isNew(n) && <span className="h-2.5 w-2.5 rounded-full bg-accent" data-testid="notif-new"><span className="sr-only">New</span></span>}
            </span>
          </div>
          {n.body && <p className="mt-0.5 break-words text-[15px] leading-snug text-silver">{n.body}</p>}
        </div>
      </div>
    );
    return (
      <li key={n.id}>
        <SwipeAway action="delete" testId="swipe-notif" className="rounded-3xl" onSwipe={() => dismiss(n)}>
          <div className="rounded-3xl bg-surface" style={{ boxShadow: 'var(--shadow)' }}>
            {n.link ? <Link to={n.link} onClick={() => markRead([n.id])} className="block">{inner}</Link> : <button onClick={() => markRead([n.id])} className="block w-full text-left">{inner}</button>}
          </div>
        </SwipeAway>
      </li>
    );
  };
  const groups = ([['Today', shown.filter((n) => !earlier(n))], ['Earlier', shown.filter(earlier)]] as const).filter(([, l]) => l.length);

  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-12">
      <header className="pt-safe flex items-center justify-between">
        <button type="button" onClick={() => goBack(nav)} aria-label="Back" className="-ml-2.5 grid h-11 w-11 place-items-center rounded-full active:scale-95"><ChevronLeft size={28} /></button>
        <Link to="/settings?s=notifications" aria-label="Notification settings" data-testid="notif-settings" className="-mr-2.5 grid h-11 w-11 place-items-center rounded-full active:scale-95"><Settings size={25} /></Link>
      </header>
      <h1 className="mt-2 text-[30px] font-extrabold leading-tight tracking-tight">Notifications</h1>
      <div className="no-scrollbar -mx-5 mt-4 flex gap-1.5 overflow-x-auto px-5 pb-1" role="tablist" aria-label="Show">
        {tabs.map(([v, label, n]) => (
          <button key={v} role="tab" aria-selected={view === v} onClick={() => { haptic(); setView(v); }} className={cx('flex h-11 shrink-0 items-center gap-1 rounded-full px-2 text-[13px] font-semibold transition', view === v ? 'bg-accent text-on-primary' : 'bg-raised text-ink')}>
            {label}
            <span className={cx('num grid h-5 min-w-5 place-items-center rounded-full px-1 text-[12px] font-bold', view === v ? 'bg-on-primary text-accent' : 'bg-ink/10')}>{n}</span>
          </button>
        ))}
      </div>

      {groups.length === 0 && (
        <div className="px-5 py-16 text-center" data-testid="notif-empty">
          <span className={cx('mx-auto grid h-14 w-14 place-items-center rounded-full', GREEN)}><Bell size={25} /></span>
          <p className="mt-4 text-[17px] font-bold">{EMPTY[view][0]}</p>
          <p className="mt-1 text-[15px] text-silver">{EMPTY[view][1]}</p>
        </div>
      )}
      <div data-testid="notif-list">
        {groups.map(([name, l], i) => (
          <section key={name} className="mt-5" aria-label={name}>
            <div className="flex min-h-8 items-center justify-between">
              <h2 className="text-[17px] font-bold">{name}</h2>
              {i === 0 && list.some(isNew) && <button onClick={markAll} className="-mr-2 h-11 px-2 text-[14px] font-semibold text-accent" data-testid="mark-all-read">Mark all read</button>}
            </div>
            <ul className="mt-1.5 grid gap-2.5">{l.map(row)}</ul>
          </section>
        ))}
      </div>

      <Link to="/messages" className="mt-8 flex h-16 items-center gap-4 rounded-3xl bg-accent px-5 text-on-primary active:scale-[0.99]" data-testid="open-messages">
        <MessageCircle size={25} aria-hidden />
        <span className="flex-1 text-[18px] font-bold">Messages</span>
        {unreadMessages > 0 && <span className="num grid h-7 min-w-9 place-items-center rounded-full bg-on-primary px-2 text-[14px] font-bold text-accent">{unreadMessages}<span className="sr-only"> unread</span></span>}
        <ChevronRight size={22} aria-hidden />
      </Link>
    </div>
  );
}
