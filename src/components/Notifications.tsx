import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, BellRing, ChevronRight, Droplet, Dumbbell, Flame, Heart, Lightbulb, MessageCircle, MessageSquareText, PartyPopper, Scale, TriangleAlert, UserPlus, Utensils } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useSession } from '@/lib/account';
import { markNoticesRead, notices, type Notice } from '@/lib/dm';
import { useDay } from '@/lib/hooks';
import { addDays, todayKey } from '@/lib/dates';
import { dailyTargets } from '@/lib/energy';
import { computeNudges, dueExtra, dueReminder, EXTRA_TIMES, MEAL_TIMES, type Nudge } from '@/lib/nudges';
import type { Reminders } from '@/lib/types';
import { Segmented, Sheet, cx } from './ui';
import { haptic, toast } from './fx';
import { useGoalStats } from '@/pages/Today';
import { waterGoal } from './Water';

const READ_KEY = 'provora-read';
const readSet = (): string[] => { try { return JSON.parse(localStorage.getItem(READ_KEY) ?? '[]'); } catch { return []; } };
export const DEFAULT_REMINDERS: Reminders = { enabled: false, ...MEAL_TIMES };

function useNudges(): Nudge[] {
  const date = todayKey();
  const { entries, totals, goal } = useDay(date);
  const profile = useStore((s) => s.profile);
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
        id: `n-${n.id}`, kind: 'win' as const,
        icon: n.kind === 'like' ? 'like' as const : n.kind === 'comment' ? 'comment' as const : n.kind === 'follow' ? 'follow' as const : 'message' as const,
        title: n.kind === 'message' ? `${name(n)} sent you a message` : n.kind === 'request' ? `${name(n)} wants to message you` : n.kind === 'request_accepted' ? `${name(n)} accepted your message request` : n.kind === 'follow' ? `${name(n)} started following you` : n.kind === 'like' ? `${name(n)} reacted to your post` : n.kind === 'comment' ? `${name(n)} commented on your post` : n.body ?? 'Account notice',
        body: n.kind === 'comment' && n.body ? `“${n.body}”` : new Date(n.created_at).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }),
        link: n.kind === 'message' || n.kind === 'request_accepted' ? `/messages?with=${n.actor}` : n.kind === 'request' ? '/messages?tab=requests' : n.kind === 'follow' && n.actor ? `/feed?user=${n.actor}` : (n.kind === 'like' || n.kind === 'comment') && n.ref ? `/feed?open=${n.ref}` : '/feed',
      })));
    }, () => undefined);
    void pull();
    const t = setInterval(pull, 60_000);
    return () => { live = false; clearInterval(t); };
  }, [session]);
  const paid = useStore((s) => !!s.premium && s.premium.exp > Date.now());
  return useMemo(() => {
    const list = computeNudges({ date, now, entries, totals, proteinGoal: goal, targets: profile ? dailyTargets(profile, goal) : null, streak, times: reminders, workedOut, weighed, gentle, water: { ml: waterMl, goal: waterGoal(weightKg, waterGoalMl), tracks: tracksWater } });
    // Free Plus time ending: say so a day ahead. Nothing is ever charged when it ends.
    const left = perks?.until ? perks.until - now.getTime() : 0;
    if (!paid && left > 0 && left < 36 * 3600e3) {
      list.unshift({ id: `trial-end-${new Date(perks!.until).toISOString().slice(0, 10)}`, kind: 'tip', title: 'Your free Plus time ends soon', body: `It ends ${new Date(perks!.until).toLocaleString(undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit' })}. Nothing will be charged; you’ll simply move to Free and keep all your data.` } as Nudge);
    }
    return [...social, ...list];
  }, [date, now, entries, totals, goal, profile, streak, reminders, workedOut, weighed, gentle, perks, paid, social, waterMl, waterGoalMl, weightKg, tracksWater]);
}

const ICON = { meal: Utensils, win: PartyPopper, tip: Lightbulb, warn: TriangleAlert } as const;
const SPECIFIC = { like: Heart, comment: MessageSquareText, follow: UserPlus, message: MessageCircle, water: Droplet, streak: Flame } as const;
const TONE = { meal: 'bg-accent/10 text-accent', win: 'bg-accent/10 text-accent', tip: 'bg-raised text-ink', warn: 'bg-warn/15 text-warn' } as const;

/** Bell (top right of Home) with today's notices and meal reminder settings. */
export function NotificationBell() {
  const nudges = useNudges();
  const [open, setOpen] = useState(false);
  const [read, setRead] = useState<string[]>(readSet);
  const [view, setView] = useState<'all' | 'social' | 'app'>('all');
  const [showReminders, setShowReminders] = useState(false);
  // Account notices have ids "n-…"; messages live in the Messages inbox, not in this list.
  const isAccount = (n: Nudge) => n.id.startsWith('n-');
  const isMessage = (n: Nudge) => isAccount(n) && !!n.link?.startsWith('/messages');
  const isSocial = (n: Nudge) => isAccount(n) && !isMessage(n);
  const unread = nudges.filter((n) => !read.includes(n.id)).length;
  const unreadMessages = nudges.filter((n) => isMessage(n) && !read.includes(n.id)).length;
  const list = nudges.filter((n) => !isMessage(n));
  const shown = list.filter((n) => (view === 'all' ? true : view === 'social' ? isSocial(n) : !isSocial(n)));
  const unreadIn = (v: 'social' | 'app') => list.filter((n) => (v === 'social' ? isSocial(n) : !isSocial(n)) && !read.includes(n.id)).length;

  function openSheet() {
    haptic();
    setOpen(true);
    const ids = [...new Set([...read, ...nudges.map((n) => n.id)])].slice(-200);
    try { localStorage.setItem(READ_KEY, JSON.stringify(ids)); } catch { /* storage unavailable */ }
    void markNoticesRead().catch(() => undefined);
    // Keep the dots visible while the sheet is open; clear them on close.
  }

  return (
    <>
      <button onClick={openSheet} className="relative grid h-11 w-11 place-items-center rounded-full bg-surface" style={{ boxShadow: 'var(--shadow)' }} aria-label={`Notifications${unread ? `, ${unread} new` : ''}`}>
        {unread ? <BellRing size={20} className="text-ink" /> : <Bell size={20} />}
        {unread > 0 && <span className="num absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#F472B6] px-1 text-[12px] font-bold text-white" data-testid="bell-unread">{unread > 9 ? '9+' : unread}</span>}
      </button>
      <Sheet open={open} onClose={() => { setOpen(false); setRead(readSet()); }} title="Notifications">
        <Link to="/messages" onClick={() => setOpen(false)} className="mb-3 flex items-center gap-3 rounded-[20px] bg-surface p-3.5" style={{ boxShadow: 'var(--shadow)' }} data-testid="open-messages">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent/10 text-accent"><MessageCircle size={18} /></span>
          <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">Messages</span><span className="block text-sm text-silver">{unreadMessages ? `${unreadMessages} unread` : 'Your conversations'}</span></span>
          {unreadMessages > 0 && <span className="num grid h-6 min-w-6 place-items-center rounded-full bg-[#F472B6] px-1.5 text-[12px] font-bold text-white">{unreadMessages}</span>}
          <ChevronRight size={18} className="text-dim" />
        </Link>
        <Segmented full value={view} onChange={setView} options={[{ value: 'all', label: 'All' }, { value: 'social', label: unreadIn('social') ? `Social · ${unreadIn('social')}` : 'Social' }, { value: 'app', label: unreadIn('app') ? `Reminders · ${unreadIn('app')}` : 'Reminders' }]} />
        <div className="mt-3" />
        {shown.length === 0 ? (
          <p className="rounded-2xl bg-raised p-4 text-sm text-silver">{view === 'social' ? 'No likes, comments or follows yet. They’ll show here when they happen.' : view === 'app' ? 'All caught up. We’ll nudge you here about meals, water, goals and streaks.' : 'You’re all caught up. Nothing new right now.'}</p>
        ) : (
          <ul className="space-y-2">
            {shown.map((n) => {
              const Icon = n.icon ? SPECIFIC[n.icon] : ICON[n.kind];
              const body = (
                <div className="flex gap-3 rounded-[20px] bg-surface p-3.5" style={{ boxShadow: 'var(--shadow)' }}>
                  <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-full', n.icon === 'water' ? 'bg-[#4AA3DF]/15 text-[#2F86C4]' : n.icon === 'like' ? 'bg-[#F472B6]/15 text-[#DB2777]' : TONE[n.kind])}><Icon size={18} /></span>
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-[15px] font-semibold">{n.title}{!read.includes(n.id) && <span className="h-2 w-2 shrink-0 rounded-full bg-[#F472B6]" aria-label="Unread" />}</p>
                    <p className="mt-0.5 text-sm text-silver">{n.body}</p>
                  </div>
                </div>
              );
              return <li key={n.id}>{n.link ? <Link to={n.link} onClick={() => setOpen(false)}>{body}</Link> : body}</li>;
            })}
          </ul>
        )}
        <button onClick={() => setShowReminders((v) => !v)} className="mt-4 w-full text-center text-sm font-semibold text-accent">{showReminders ? 'Hide reminder settings' : 'Reminder settings'}</button>
        {showReminders && <ReminderSettings />}
      </Sheet>
    </>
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
    if (perm !== 'granted') return toast('Notifications are blocked — allow them in your browser settings.');
    set({ enabled: true });
    toast('Meal reminders on');
  }
  async function toggleExtra(key: 'workoutOn' | 'weighOn') {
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
      {([['workoutOn', 'workout', 'Workout reminder', 'A nudge to train, skipped once you log a workout.', Dumbbell], ['weighOn', 'weigh', 'Weigh-in reminder', 'Skipped once today’s weight is logged.', Scale]] as const).map(([onKey, timeKey, title, sub, Icon]) => (
        <div key={onKey} className="mt-4 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-[15px] font-semibold"><Icon size={16} className="text-accent" /> {title}</p>
            <p className="text-sm text-silver">{sub}</p>
          </div>
          <input type="time" aria-label={`${title} time`} disabled={!reminders[onKey]} value={reminders[timeKey] ?? EXTRA_TIMES[timeKey]} onChange={(e) => set({ [timeKey]: e.target.value })} className={cx('w-[88px] rounded-2xl bg-raised px-2 py-2 text-center text-[15px] font-semibold outline-none', !reminders[onKey] && 'opacity-50')} />
          <Switch on={!!reminders[onKey]} onClick={() => void toggleExtra(onKey)} label={title} />
        </div>
      ))}
    </section>
  );
}

/** Runs in the app shell: sends a meal reminder when one is due (once per meal per day). */
export function useMealReminders() {
  const reminders = useStore((s) => s.settings.reminders);
  useEffect(() => {
    if (!(reminders?.enabled || reminders?.workoutOn || reminders?.weighOn) || !('Notification' in window)) return;
    const check = async () => {
      if (Notification.permission !== 'granted') return;
      const date = todayKey();
      const key = `provora-reminded-${date}`;
      let sent: string[] = [];
      try { sent = JSON.parse(localStorage.getItem(key) ?? '[]'); } catch { /* ignore */ }
      const entries = useStore.getState().entries.filter((e) => e.date === date);
      const st = useStore.getState();
      const meal = reminders.enabled ? dueReminder(new Date(), entries, reminders, sent) : null;
      const extra = meal ? null : dueExtra(new Date(), reminders, { workedOut: st.exercises.some((e) => e.date === date), weighed: st.weights.some((w) => w.date === date) }, sent);
      const what = meal ?? extra;
      if (!what) return;
      try { localStorage.setItem(key, JSON.stringify([...sent, what])); } catch { /* ignore */ }
      const title = meal ? `Time to log your ${meal}` : extra === 'workout' ? 'Time to move' : 'Quick weigh-in?';
      const text = meal ? 'Snap it, say it or search — a few seconds is enough.' : extra === 'workout' ? 'Your workout guide is ready when you are.' : 'Log today’s weight to keep your trend up to date.';
      const options = { body: text, icon: `${import.meta.env.BASE_URL}icons/icon-192.png`, tag: `provora-${what}` };
      const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
      if (reg) await reg.showNotification(title, options);
      else new Notification(title, options);
    };
    void check();
    const t = setInterval(check, 60_000);
    return () => clearInterval(t);
  }, [reminders]);
}
