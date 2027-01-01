import { NATIVE } from '@/lib/web';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, Bell, BellRing, ChevronRight, Droplet, Dumbbell, Flame, Heart, Lightbulb, MessageCircle, MessageSquareText, PartyPopper, Scale, TriangleAlert, UserPlus, Utensils } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { alertsOff, alertsOn, alertState, type AlertState } from '@/lib/phoneAlerts';
import { useSession } from '@/lib/account';
import { deleteNotice, markNoticesRead, notices, type Notice } from '@/lib/dm';
import { useDay, useDayTargets } from '@/lib/hooks';
import { addDays, todayKey } from '@/lib/dates';
import { computeNudges, dueExtra, dueReminder, EXTRA_TIMES, MEAL_TIMES, type Nudge } from '@/lib/nudges';
import type { Reminders } from '@/lib/types';
import { Sheet, cx } from './ui';
import { SwipeAway } from './Swipe';
import { haptic, toast } from './fx';
import { useGoalStats } from '@/pages/Today';
import { waterGoal } from './Water';
import { duePlans, planItems, dueTitle, routineItems } from '@/lib/planReminders';
import { mealLabel } from '@/lib/meals';

const READ_KEY = 'provora-read';
const readSet = (): string[] => { try { return JSON.parse(localStorage.getItem(READ_KEY) ?? '[]'); } catch { return []; } };
export const DEFAULT_REMINDERS: Reminders = { enabled: false, ...MEAL_TIMES };

function useNudges(): Nudge[] {
  const date = todayKey();
  const { entries, totals, goal } = useDay(date);
  const reminders = useStore((s) => s.settings.reminders);
  const { streak } = useGoalStats();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t); }, []);
  const gentle = useStore((s) => !!s.settings.gentle);
  const workedOut = useStore((s) => s.exercises.some((e) => e.date === date));
  const weighed = useStore((s) => s.weights.some((w) => w.date === date));
  const perks = useStore((s) => s.perks);
  const waterMl = useStore((s) => s.water?.[date] ?? 0);
  const waterGoalMl = useStore((s) => s.settings.waterGoalMl);
  const weightKg = useStore((s) => s.profile?.bodyWeightKg);
  const tracksWater = useStore((s) => !!s.settings.waterGoalMl || Object.entries(s.water ?? {}).some(([d, ml]) => ml > 0 && d >= addDays(date, -7)));
  const session = useSession();
  const [social, setSocial] = useState<Nudge[]>([]);
  useEffect(() => {
    if (!session) return;
    let live = true;
    const pull = () => notices().then((list) => {
      if (!live) return;
      const name = (n: Notice) => n.who?.display_name ?? 'Someone';
      setSocial(list.slice(0, 20).map((n) => ({
        id: `n-${n.id}`, kind: 'win' as const, at: new Date(n.created_at).getTime(), read: !!n.read_at,
        icon: n.kind === 'like' ? 'like' as const : n.kind === 'comment' || n.kind === 'reply' ? 'comment' as const : n.kind.startsWith('follow') ? 'follow' as const : 'message' as const,
        title: n.kind === 'message' ? `${name(n)} sent you a message` : n.kind === 'request' ? `${name(n)} wants to message you` : n.kind === 'request_accepted' ? `${name(n)} accepted your message request` : n.kind === 'follow' ? `${name(n)} started following you` : n.kind === 'follow_request' ? `${name(n)} asked to follow you` : n.kind === 'follow_accepted' ? `${name(n)} accepted your follow request` : n.kind === 'like' ? `${name(n)} ${n.ref?.includes('#') ? 'liked your comment' : 'reacted to your post'}` : n.kind === 'reply' ? `${name(n)} replied to your comment` : n.kind === 'comment' ? `${name(n)} commented on your post` : n.body ?? 'Account notice',
        body: (n.kind === 'comment' || n.kind === 'reply') && n.body ? `“${n.body}”` : n.kind === 'like' ? (n.ref?.includes('#') ? 'Tap to see the comments.' : 'Tap to see your post.') : n.kind === 'follow_request' ? 'Tap to answer.' : n.kind.startsWith('follow') ? 'Tap to see their profile.' : n.kind === 'message' ? 'Open the conversation.' : '',
        link: n.kind === 'message' || n.kind === 'request_accepted' ? `/messages?with=${n.actor}` : n.kind === 'request' ? '/messages?tab=requests' : n.kind === 'follow_request' ? '/people' : (n.kind === 'follow' || n.kind === 'follow_accepted') && n.actor ? `/u/${n.actor}` : (n.kind === 'like' || n.kind === 'comment' || n.kind === 'reply') && n.ref ? `/post/${n.ref.split('#')[0]}` : '/feed',
      })));
    }, () => undefined);
    void pull();
    const t = setInterval(pull, 60_000);
    return () => { live = false; clearInterval(t); };
  }, [session]);
  const paid = useStore((s) => !!s.premium && s.premium.exp > Date.now());
  const targets = useDayTargets(date, goal);
  const all = useStore((s) => s.entries), scheduled = useStore((s) => s.scheduledWorkouts), moves = useStore((s) => s.exercises), logs = useStore((s) => s.workoutLogs);
  const routineTimes = useStore((s) => s.settings.routineTimes), routineDays = useStore((s) => s.routineDays), lists = useStore((s) => s.groceryLists);
  const plans = useMemo(() => [...planItems([date], { entries: all, plans: scheduled, exercises: moves, workoutLogs: logs }, mealLabel, (m) => reminders?.[m as 'lunch']), ...routineItems([date], routineTimes, routineDays)], [date, all, scheduled, moves, logs, reminders, routineTimes, routineDays]);
  return useMemo(() => {
    const list = computeNudges({ date, now, entries, totals, proteinGoal: goal, targets, streak, times: reminders, workedOut, weighed, gentle, plans, water: { ml: waterMl, goal: waterGoal(weightKg, waterGoalMl), tracks: tracksWater } });
    // Free Plus time ending: say so a day ahead. Nothing is ever charged when it ends.
    const left = perks?.until ? perks.until - now.getTime() : 0;
    if (!paid && left > 0 && left < 36 * 3600e3) {
      list.unshift({ id: `trial-end-${new Date(perks!.until).toISOString().slice(0, 10)}`, kind: 'tip', title: 'Your free Plus time ends soon', body: `It ends ${new Date(perks!.until).toLocaleString(undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit' })}. Nothing will be charged; you’ll simply move to Free and keep all your data.` } as Nudge);
    }
    for (const l of lists) if (l.made === date && l.status === 'active') list.push({ id: `${date}:list:${l.id}`, kind: 'tip', title: `“${l.name}” is ready again`, body: `${l.items.length} item${l.items.length === 1 ? '' : 's'}, nothing ticked yet.`, link: `/grocery?list=${encodeURIComponent(l.id)}` });
    return [...social, ...list];
  }, [date, now, entries, totals, goal, targets, streak, reminders, workedOut, weighed, gentle, perks, paid, social, waterMl, waterGoalMl, weightKg, tracksWater, plans, lists]);
}

const ICON = { meal: Utensils, win: PartyPopper, tip: Lightbulb, warn: TriangleAlert } as const;
const SPECIFIC = { like: Heart, comment: MessageSquareText, follow: UserPlus, message: MessageCircle, water: Droplet, streak: Flame } as const;
const TONE = { meal: 'bg-accent/10 text-accent', win: 'bg-accent/10 text-accent', tip: 'bg-raised text-ink', warn: 'bg-warn/15 text-warn' } as const;

const GONE_KEY = 'nutivili-dismissed';
const goneSet = (): string[] => { try { return JSON.parse(localStorage.getItem(GONE_KEY) ?? '[]'); } catch { return []; } };
const saveList = (key: string, ids: string[]) => { try { localStorage.setItem(key, JSON.stringify(ids.slice(-300))); } catch { /* storage unavailable */ } };

/** "Just now", "2 minutes ago", "3 hours ago", "Yesterday", "Mon 4 Dec". */
export function ago(at: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return 'Just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`;
  const h = Math.floor(m / 60);
  if (h < 24 && new Date(at).toDateString() === new Date(now).toDateString()) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const y = new Date(now); y.setDate(y.getDate() - 1);
  if (new Date(at).toDateString() === y.toDateString()) return 'Yesterday';
  return new Date(at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Bell (top right of Home): social activity and reminders, with a shortcut to Messages. */
export function NotificationBell() {
  const all = useNudges();
  const [open, setOpen] = useState(false);
  const [read, setRead] = useState<string[]>(readSet);
  const [gone, setGone] = useState<string[]>(goneSet);
  const [view, setView] = useState<'all' | 'social' | 'app'>('all');
  const nudges = all.filter((n) => !gone.includes(n.id));
  // Account notices have ids "n-…"; messages live in the Messages inbox, not in this list.
  const isAccount = (n: Nudge) => n.id.startsWith('n-');
  const isMessage = (n: Nudge) => isAccount(n) && !!n.link?.startsWith('/messages');
  const isSocial = (n: Nudge) => isAccount(n) && !isMessage(n);
  const isNew = (n: Nudge) => !n.read && !read.includes(n.id);
  const unread = nudges.filter(isNew).length;
  const unreadMessages = nudges.filter((n) => isMessage(n) && isNew(n)).length;
  const list = nudges.filter((n) => !isMessage(n));
  const shown = list.filter((n) => (view === 'all' ? true : view === 'social' ? isSocial(n) : !isSocial(n)));
  const unreadIn = (v: 'social' | 'app') => list.filter((n) => (v === 'social' ? isSocial(n) : !isSocial(n)) && isNew(n)).length;

  const markRead = (ids: string[]) => { const next = [...new Set([...read, ...ids])]; setRead(next); saveList(READ_KEY, next); };
  function markAll() {
    haptic();
    markRead(nudges.map((n) => n.id));
    void markNoticesRead().catch(() => undefined);
  }
  function dismiss(n: Nudge) {
    const next = [...new Set([...gone, n.id])];
    setGone(next); saveList(GONE_KEY, next);
    if (isAccount(n)) void deleteNotice(Number(n.id.slice(2))).catch(() => undefined);
    toast('Notification removed', { action: { label: 'Undo', run: () => { const back = goneSet().filter((id) => id !== n.id); setGone(back); saveList(GONE_KEY, back); } }, ms: 5000 });
  }

  const tabs = [
    { value: 'all' as const, label: 'All', count: unread - unreadMessages },
    { value: 'social' as const, label: 'Social', count: unreadIn('social') },
    { value: 'app' as const, label: 'Reminders', count: unreadIn('app') },
  ];
  const empty = view === 'social'
    ? { title: 'No social activity yet', body: 'Likes, comments and new followers will show up here.' }
    : view === 'app'
      ? { title: 'No reminders right now', body: 'Meal, water, goal and streak reminders appear here when they’re due.' }
      : { title: 'You’re all caught up', body: 'Nothing new right now. Enjoy your day.' };

  return (
    <>
      <button onClick={() => { haptic(); setOpen(true); }} className="relative grid h-11 w-11 place-items-center rounded-full bg-surface" style={{ boxShadow: 'var(--shadow)' }} aria-label={`Notifications${unread ? `, ${unread} new` : ''}`}>
        {unread ? <BellRing size={20} className="text-ink" /> : <Bell size={20} />}
        {unread > 0 && <span className="num absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[13px] font-bold text-on-primary" data-testid="bell-unread">{unread > 9 ? '9+' : unread}</span>}
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Notifications"
        action={<button onClick={markAll} disabled={!unread} className={cx('text-sm font-semibold', unread ? 'text-accent' : 'text-dim')} data-testid="mark-all-read">Mark all as read</button>}
      >
        <div className="flex gap-2" role="tablist" aria-label="Show">
          {tabs.map((t) => (
            <button key={t.value} role="tab" aria-selected={view === t.value} onClick={() => { haptic(); setView(t.value); }} className={cx('flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition', view === t.value ? 'bg-accent text-on-primary' : 'bg-raised text-silver')}>
              {t.label}
              {t.count > 0 && <span className={cx('num grid h-5 min-w-5 place-items-center rounded-full px-1 text-[12px] font-bold', view === t.value ? 'bg-white/25 text-on-primary' : 'bg-primary text-white')}>{t.count}</span>}
            </button>
          ))}
        </div>
        <div className="mt-3 overflow-hidden rounded-3xl bg-surface" style={{ boxShadow: 'var(--shadow)' }}>
          {shown.length === 0 ? (
            <div className="px-5 py-8 text-center" data-testid="notif-empty">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-accent/10 text-accent"><Bell size={22} /></span>
              <p className="mt-3 text-[15px] font-semibold">{empty.title}</p>
              <p className="mt-1 text-sm text-silver">{empty.body}</p>
            </div>
          ) : (
            <ul className="divide-y divide-line" data-testid="notif-list">
              {shown.map((n) => {
                const Icon = n.icon ? SPECIFIC[n.icon] : ICON[n.kind];
                const fresh = isNew(n);
                const row = (
                  <div className="flex gap-3 bg-surface px-4 py-3.5">
                    <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-full', n.icon === 'water' ? 'bg-[#4AA3DF]/15 text-[#2F86C4]' : n.icon === 'like' ? 'bg-primary/15 text-[#DB2777]' : TONE[n.kind])}><Icon size={18} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-semibold leading-snug">{n.title}</p>
                      {n.body && <p className="mt-0.5 text-sm text-silver">{n.body}</p>}
                      {n.at && <p className="mt-1 text-xs text-dim">{ago(n.at)}</p>}
                    </div>
                    {fresh && <span className="mt-0.5 h-fit shrink-0 rounded-full bg-accent/10 px-2 py-0.5 text-[12px] font-bold text-accent" data-testid="notif-new">New</span>}
                  </div>
                );
                return (
                  <li key={n.id}>
                    <SwipeAway action="delete" testId="swipe-notif" className="rounded-none" onSwipe={() => dismiss(n)}>
                      {n.link
                        ? <Link to={n.link} onClick={() => { markRead([n.id]); setOpen(false); }} className="block">{row}</Link>
                        : <button onClick={() => markRead([n.id])} className="block w-full text-left">{row}</button>}
                    </SwipeAway>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {shown.length > 0 && <p className="mt-2 text-center text-xs text-dim">Swipe a notification sideways to delete it.</p>}
        <Link to="/messages" onClick={() => setOpen(false)} className="mt-3 flex items-center gap-3 rounded-3xl bg-surface px-4 py-3.5" style={{ boxShadow: 'var(--shadow)' }} data-testid="open-messages">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent/10 text-accent"><MessageCircle size={18} /></span>
          <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">Messages</span>{unreadMessages > 0 && <span className="block text-sm text-silver">{unreadMessages} unread</span>}</span>
          {unreadMessages > 0 && <span className="num grid h-6 min-w-6 place-items-center rounded-full bg-primary px-1.5 text-[13px] font-bold text-white">{unreadMessages}</span>}
          <span className="text-sm font-semibold text-accent">Open inbox</span>
          <ChevronRight size={18} className="-ml-2 text-accent" />
        </Link>
        <Link to="/settings?s=notifications" onClick={() => setOpen(false)} className="mt-4 block w-full pb-1 text-center text-sm font-semibold text-accent" data-testid="notif-settings">Notification settings</Link>
      </Sheet>
    </>
  );
}

/** Alerts for messages, comments, likes and followers while the app is closed. Hidden until the server is ready for them. */
function PhoneAlerts() {
  const session = useSession();
  const [a, setA] = useState<AlertState>({ state: 'hidden' });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (session) void alertState().then(setA, () => undefined); }, [session]);
  if (!session || a.state === 'hidden') return null;
  const flip = async () => {
    if (busy || !('key' in a)) return;
    haptic(); setBusy(true);
    try {
      if (a.state === 'on') { await alertsOff(); setA({ state: 'off', key: a.key }); return; }
      const r = await alertsOn(a.key);
      if (r === 'on') { setA({ state: 'on', key: a.key }); toast('Phone alerts on'); }
      else if (r === 'blocked') setA(Notification.permission === 'denied' ? { state: 'blocked' } : a);
      else toast('Couldn’t switch alerts on. Try again.');
    } finally { setBusy(false); }
  };
  const on = a.state === 'on';
  return (
    <div className="mb-4 flex items-center gap-3" data-testid="phone-alerts">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-[15px] font-semibold"><BellRing size={16} className="text-accent" /> Phone alerts</p>
        <p className="text-sm text-silver">{a.state === 'install' ? 'On iPhone, add Nutivili to your Home Screen first, then switch this on there.' : a.state === 'blocked' ? 'Your phone is blocking them. Allow notifications for Nutivili in your phone’s settings.' : 'Messages, comments, likes and followers, even when the app is closed.'}</p>
      </div>
      {'key' in a && <button onClick={() => void flip()} disabled={busy} role="switch" aria-checked={on} aria-label="Phone alerts" className={cx('relative h-8 w-14 shrink-0 rounded-full transition', on ? 'bg-accent' : 'bg-line', busy && 'opacity-60')}><span className={cx('absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all', on ? 'left-7' : 'left-1')} /></button>}
    </div>
  );
}

export function ReminderSettings() {
  const reminders = useStore((s) => s.settings.reminders) ?? DEFAULT_REMINDERS;
  const updateSettings = useStore((s) => s.updateSettings);
  const supported = typeof window !== 'undefined' && 'Notification' in window;
  const set = (patch: Partial<Reminders>) => updateSettings({ reminders: { ...reminders, ...patch } });

  async function toggle() {
    haptic();
    if (reminders.enabled) return set({ enabled: false });
    // Without system notifications, reminders still show in the bell while the app is open.
    if (!supported) { set({ enabled: true }); return toast('Meal reminders on'); }
    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (perm !== 'granted') return toast(`Notifications are blocked. Allow them in your ${NATIVE ? 'phone’s' : 'browser'} settings.`);
    set({ enabled: true });
    toast('Meal reminders on');
  }
  async function toggleExtra(key: 'workoutOn' | 'weighOn' | 'planOn') {
    haptic();
    if (reminders[key]) return set({ [key]: false });
    if (supported && Notification.permission !== 'granted') await Notification.requestPermission().catch(() => undefined);
    set({ [key]: true });
  }
  const Switch = ({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) => (
    <button onClick={onClick} role="switch" aria-checked={on} aria-label={label} className={cx('relative h-8 w-14 shrink-0 rounded-full transition', on ? 'bg-accent' : 'bg-line')}>
      <span className={cx('absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all', on ? 'left-7' : 'left-1')} />
    </button>
  );

  return (
    <section className="mt-6">
      <PhoneAlerts />
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-[15px] font-semibold"><Flame size={16} className="text-accent" /> Meal reminders</p>
          <p className="text-sm text-silver">A nudge if a meal isn’t logged by these times.</p>
        </div>
        <button onClick={toggle} role="switch" aria-checked={reminders.enabled} className={cx('relative h-8 w-14 shrink-0 rounded-full transition', reminders.enabled ? 'bg-accent' : 'bg-line')}>
          <span className={cx('absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all', reminders.enabled ? 'left-7' : 'left-1')} />
        </button>
      </div>
      <div className={cx('mt-3 grid grid-cols-3 gap-2', !reminders.enabled && 'opacity-50')}>
        {(['breakfast', 'lunch', 'dinner'] as const).map((m) => (
          <label key={m} className="rounded-2xl bg-raised p-2.5 text-center">
            <span className="block text-xs font-semibold capitalize text-silver">{m}</span>
            <input type="time" value={reminders[m]} onChange={(e) => set({ [m]: e.target.value })} className="mt-1 w-full bg-transparent text-center text-[15px] font-semibold outline-none" />
          </label>
        ))}
      </div>
      <div className="mt-4 flex items-center gap-3" data-testid="plan-reminders">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-[15px] font-semibold"><CalendarClock size={16} className="text-accent" /> Planner reminders</p>
          <p className="text-sm text-silver">At the time you set for a meal, workout or habit.</p>
        </div>
        <Switch on={!!reminders.planOn} onClick={() => void toggleExtra('planOn')} label="Planner reminders" />
      </div>
      {([['workoutOn', 'workout', 'Workout reminder', 'A nudge to train, skipped once you log a workout.', Dumbbell], ['weighOn', 'weigh', 'Weigh-in reminder', 'Skipped once today’s weight is logged.', Scale]] as const).map(([onKey, timeKey, title, sub, Icon]) => (
        <div key={onKey} className="mt-4 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-[15px] font-semibold"><Icon size={16} className="text-accent" /> {title}</p>
            <p className="text-sm text-silver">{sub}</p>
          </div>
          {reminders[onKey] && <input type="time" aria-label={`${title} time`} value={reminders[timeKey] ?? EXTRA_TIMES[timeKey]} onChange={(e) => set({ [timeKey]: e.target.value })} className={cx('w-[118px] rounded-2xl bg-raised px-2 py-2 text-center text-[15px] font-semibold outline-none', !reminders[onKey] && 'opacity-50')} />}
          <Switch on={!!reminders[onKey]} onClick={() => void toggleExtra(onKey)} label={title} />
        </div>
      ))}
      <h3 className="mb-1 mt-6 text-[13px] font-semibold uppercase tracking-wider text-silver">In the bell</h3>
      <p className="text-sm text-silver">Turn off any kind you don’t want. Messages and social activity always show.</p>
      {([['waterOn', 'Water check', 'Only if you track water: a nudge when you’re under your goal.', Droplet], ['streakOn', 'Streak reminders', '“Keep your streak going” and streak celebrations.', Flame], ['tipsOn', 'Nutrition tips', 'Protein to go, low fibre, salt and bigger-day notices.', Lightbulb]] as const).map(([key, title, sub, Icon]) => (
        <div key={key} className="mt-4 flex items-center gap-3" data-testid={`bell-${key}`}>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-[15px] font-semibold"><Icon size={16} className="text-accent" /> {title}</p>
            <p className="text-sm text-silver">{sub}</p>
          </div>
          <Switch on={reminders[key] !== false} onClick={() => { haptic(); set({ [key]: reminders[key] === false }); }} label={title} />
        </div>
      ))}
    </section>
  );
}

/** Runs in the app shell: sends a meal reminder when one is due (once per meal per day). */
export function useMealReminders() {
  const reminders = useStore((s) => s.settings.reminders), routines = useStore((s) => s.settings.routineTimes);
  useEffect(() => {
    if (NATIVE) return; // the phone sends them itself, even with the app closed (src/native/after.ts)
    if (!(reminders?.enabled || reminders?.workoutOn || reminders?.weighOn || reminders?.planOn || Object.keys(routines ?? {}).length) || !('Notification' in window)) return;
    const r = reminders ?? { ...DEFAULT_REMINDERS, enabled: false };
    const check = async () => {
      if (Notification.permission !== 'granted') return;
      const date = todayKey();
      const key = `provora-reminded-${date}`;
      let sent: string[] = [];
      try { sent = JSON.parse(localStorage.getItem(key) ?? '[]'); } catch { /* ignore */ }
      const entries = useStore.getState().entries.filter((e) => e.date === date);
      const st = useStore.getState();
      const say = async (what: string, title: string, text: string, link: string) => {
        const options = { body: text, icon: `${import.meta.env.BASE_URL}icons/icon-192.png`, tag: `provora-${what}`, data: { link } };
        const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
        if (reg) await reg.showNotification(title, options);
        else new Notification(title, options);
      };
      const plans = [...routineItems([date], routines, st.routineDays), ...(r.planOn ? planItems([date], { entries: st.entries, plans: st.scheduledWorkouts, exercises: st.exercises, workoutLogs: st.workoutLogs }, mealLabel, (m) => r[m as 'lunch']) : [])];
      const now = duePlans(plans, date, new Date(), sent);
      if (now.length) {
        // Marked first, so a slow notification is never sent twice. A planned meal counts as that meal's reminder.
        sent = [...sent, ...now.map((p) => p.id), ...now.flatMap((p) => (p.meal ? [p.meal] : []))];
        try { localStorage.setItem(key, JSON.stringify(sent)); } catch { /* ignore */ }
        await say(now[0].id, now.length === 1 ? dueTitle(now[0]) : `${now.length} things planned now`, now.length === 1 ? now[0].detail || 'Open Nutivili to mark it done.' : now.map((p) => p.title).join(', '), now[0].link);
      }
      const meal = r.enabled ? dueReminder(new Date(), entries, r, sent) : null;
      const extra = meal ? null : dueExtra(new Date(), r, { workedOut: st.exercises.some((e) => e.date === date), weighed: st.weights.some((w) => w.date === date) }, sent);
      const what = meal ?? extra;
      if (!what) return;
      try { localStorage.setItem(key, JSON.stringify([...sent, what])); } catch { /* ignore */ }
      const title = meal ? `Time to log your ${meal}` : extra === 'workout' ? 'Time to move' : 'Quick weigh-in?';
      const text = meal ? 'Snap it, say it or search — a few seconds is enough.' : extra === 'workout' ? 'Your workout guide is ready when you are.' : 'Log today’s weight to keep your trend up to date.';
      await say(what, title, text, meal ? '/add' : extra === 'workout' ? '/coach?view=workout' : '/insights');
    };
    void check();
    const t = setInterval(check, 60_000);
    return () => clearInterval(t);
  }, [reminders, routines]);
}
