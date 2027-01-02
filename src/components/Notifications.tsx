import { mins, ramadanMeals, ramadanOf } from '@/lib/ramadan';
import { activeOf } from '@/lib/planShelf';
import { NATIVE } from '@/lib/web';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, Bell, BellRing, Droplet, Dumbbell, Flame, Heart, Lightbulb, Moon, MessageCircle, MessagesSquare, Scale, UserPlus, ClipboardList, CalendarDays } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useSoon } from '@/lib/leftovers';
import { alertsOff, alertsOn, alertState, type AlertState } from '@/lib/phoneAlerts';
import { useSession } from '@/lib/account';
import { notices, type Notice } from '@/lib/dm';
import { useDay, useDayTargets } from '@/lib/hooks';
import { addDays, todayKey } from '@/lib/dates';
import { computeNudges, dueExtra, dueReminder, EXTRA_TIMES, MEAL_TIMES, type Nudge } from '@/lib/nudges';
import type { Reminders } from '@/lib/types';
import { cx } from './ui';
import { haptic, toast } from './fx';
import { loggingStreak } from '@/lib/streak';
import { weekStart } from '@/lib/workoutStats';
import { waterGoal } from './Water';
import { duePlans, planItems, dueTitle, routineItems } from '@/lib/planReminders';
import { mealLabel } from '@/lib/meals';
import { isOff } from '@/lib/alertKinds';

export const READ_KEY = 'provora-read';
export const readSet = (): string[] => { try { return JSON.parse(localStorage.getItem(READ_KEY) ?? '[]'); } catch { return []; } };
export const DEFAULT_REMINDERS: Reminders = { enabled: false, ...MEAL_TIMES };

const handle = (n: Notice) => (n.who?.username ? `@${n.who.username}` : n.who?.display_name ?? 'Someone');
/** What happened, then who did it. */
function words(n: Notice): { title: string; body: string } {
  const who = handle(n), said = n.body ? `: “${n.body}”` : '', onComment = !!n.ref?.includes('#');
  switch (n.kind) {
    case 'message': return { title: 'New message', body: `${who} sent you a message.` };
    case 'request': return { title: 'Message request', body: `${who} wants to message you.` };
    case 'request_accepted': return { title: 'Message request accepted', body: `${who} accepted your message request.` };
    case 'follow': return { title: 'New follower', body: `${who} started following you.` };
    case 'follow_request': return { title: 'Follow request', body: `${who} asked to follow you.` };
    case 'follow_accepted': return { title: 'Follow request accepted', body: `You’re now following ${who}.` };
    case 'like': return { title: 'New like', body: `${who} liked your ${onComment ? 'comment' : 'post'}.` };
    case 'reply': return { title: 'New reply', body: `${who} replied to you${said}` };
    case 'comment': return { title: 'New comment', body: `${who} commented${said}` };
    default: return { title: 'Notice', body: n.body ?? '' };
  }
}

export function useNudges(): Nudge[] {
  const date = todayKey();
  const { entries, totals, goal } = useDay(date);
  const reminders = useStore((s) => s.settings.reminders);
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
  const off = (reminders?.socialOff ?? []).join();
  useEffect(() => {
    if (!session) return;
    let live = true;
    const pull = () => notices().then((list) => {
      if (!live) return;
      setSocial(list.filter((n) => !isOff(n.kind, off.split(','))).slice(0, 20).map((n) => ({
        id: `n-${n.id}`, kind: 'win' as const, at: new Date(n.created_at).getTime(), read: !!n.read_at,
        icon: n.kind === 'like' ? 'like' as const : n.kind === 'comment' || n.kind === 'reply' ? 'comment' as const : n.kind.startsWith('follow') ? 'follow' as const : 'message' as const,
        ...words(n),
        link: n.kind === 'message' || n.kind === 'request_accepted' ? `/messages?with=${n.actor}` : n.kind === 'request' ? '/messages?tab=requests' : n.kind === 'follow_request' ? '/people' : (n.kind === 'follow' || n.kind === 'follow_accepted') && n.actor ? `/u/${n.actor}` : (n.kind === 'like' || n.kind === 'comment' || n.kind === 'reply') && n.ref ? `/post/${n.ref.split('#')[0]}` : '/feed',
      })));
    }, () => undefined);
    void pull();
    const t = setInterval(pull, 60_000);
    return () => { live = false; clearInterval(t); };
  }, [session, off]);
  const paid = useStore((s) => !!s.premium && s.premium.exp > Date.now());
  const targets = useDayTargets(date, goal);
  const all = useStore((s) => s.entries);
  const streak = useMemo(() => loggingStreak(all, date).current, [all, date]);
  const week = useMemo(() => {
    const from = weekStart(date), eaten = all.filter((e) => e.date >= from && e.date <= date && !e.planned && !e.skipped);
    return { share: goal > 0 ? eaten.reduce((a, e) => a + ((e.food.per100.protein ?? 0) * e.grams) / 100, 0) / (goal * 7) : 0, days: new Set(eaten.map((e) => e.date)).size };
  }, [all, date, goal]);
  const scheduled = useStore((s) => s.scheduledWorkouts), moves = useStore((s) => s.exercises), logs = useStore((s) => s.workoutLogs);
  const routineTimes = useStore((s) => s.settings.routineTimes), routineDays = useStore((s) => s.routineDays), lists = useStore((s) => s.groceryLists);
  const plans = useMemo(() => [...planItems([date], { entries: all, plans: scheduled, exercises: moves, workoutLogs: logs }, mealLabel, (m) => reminders?.[m as 'lunch']), ...routineItems([date], routineTimes, routineDays)], [date, all, scheduled, moves, logs, reminders, routineTimes, routineDays]);
  const savedPlans = useStore((s) => s.savedPlans), workoutPlans = useStore((s) => s.workoutPlans), marks = useStore((s) => s.settings.coachCreations);
  const ramadanSet = useStore((s) => s.settings.ramadan), ramadan = useMemo(() => ramadanOf(ramadanSet), [ramadanSet]);
  const planNews = useMemo(() => {
    const live = [...savedPlans.map((p) => ({ p, link: `/coach?view=plan&sub=ai&open=${p.id}`, on: activeOf(savedPlans)?.id === p.id })), ...workoutPlans.map((p) => ({ p, link: `/coach?view=workouts&open=${p.id}`, on: activeOf(workoutPlans)?.id === p.id }))].filter((x) => !marks?.[x.p.id]?.archived);
    const row = (x: (typeof live)[number]) => ({ id: x.p.id, title: x.p.title, link: x.link });
    return { drafts: live.filter((x) => x.p.status === 'draft').map(row), ending: live.filter((x) => x.on && (x.p.endDate === date || x.p.endDate === addDays(date, 1))).map((x) => ({ ...row(x), last: x.p.endDate === date ? ('today' as const) : ('tomorrow' as const) })) };
  }, [savedPlans, workoutPlans, marks, date]);
  const pantry = useStore((s) => s.pantry), soonFood = useMemo(() => useSoon(pantry, date).soon.map((p) => p.name), [pantry, date]);
  const loggedWeek = useMemo(() => new Set(all.filter((e) => !e.planned && !e.skipped && e.date > addDays(date, -7) && e.date <= date).map((e) => e.date)).size, [all, date]);
  return useMemo(() => {
    const list = computeNudges({ date, now, useSoon: soonFood, ramadan, ...planNews, loggedWeek, entries, totals, proteinGoal: goal, targets, streak, week, times: reminders, workedOut, weighed, gentle, plans, water: { ml: waterMl, goal: waterGoal(weightKg, waterGoalMl), tracks: tracksWater } });
    // Free Plus time ending: say so a day ahead. Nothing is ever charged when it ends.
    const left = perks?.until ? perks.until - now.getTime() : 0;
    if (!paid && left > 0 && left < 36 * 3600e3) {
      list.unshift({ id: `trial-end-${new Date(perks!.until).toISOString().slice(0, 10)}`, kind: 'tip', update: true, title: 'Your free Plus time ends soon', body: `It ends ${new Date(perks!.until).toLocaleString(undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit' })}. Nothing will be charged; you’ll simply move to Free and keep all your data.` } as Nudge);
    }
    for (const l of lists) if (l.made === date && l.status === 'active') list.push({ id: `${date}:list:${l.id}`, kind: 'tip', title: `“${l.name}” is ready again`, body: `${l.items.length} item${l.items.length === 1 ? '' : 's'}, nothing ticked yet.`, link: `/grocery?list=${encodeURIComponent(l.id)}` });
    return [...social, ...list];
  }, [date, now, entries, totals, goal, targets, streak, week, reminders, workedOut, weighed, gentle, perks, paid, social, waterMl, waterGoalMl, weightKg, tracksWater, plans, lists, planNews, loggedWeek, soonFood, ramadan]);
}

export const GONE_KEY = 'nutivili-dismissed';
export const goneSet = (): string[] => { try { return JSON.parse(localStorage.getItem(GONE_KEY) ?? '[]'); } catch { return []; } };
export const saveList = (key: string, ids: string[]) => { try { localStorage.setItem(key, JSON.stringify(ids.slice(-300))); } catch { /* storage unavailable */ } };

/** Account notices have ids "n-…"; messages live in the Messages inbox, not in the list. */
export const isAccount = (n: Nudge) => n.id.startsWith('n-');
export const isMessage = (n: Nudge) => isAccount(n) && !!n.link?.startsWith('/messages');
export type NoticeGroup = 'reminders' | 'social' | 'updates';
export const groupOf = (n: Nudge): NoticeGroup => (isAccount(n) ? 'social' : n.update ? 'updates' : 'reminders');

/** Bell (top right of Home): opens the Notifications page. */
export function NotificationBell() {
  const all = useNudges();
  const read = readSet(), gone = goneSet();
  const unread = all.filter((n) => !gone.includes(n.id) && !n.read && !read.includes(n.id)).length;
  return (
    <Link to="/notifications" onClick={() => haptic()} className="relative grid h-11 w-11 place-items-center rounded-full bg-surface" style={{ boxShadow: 'var(--shadow)' }} aria-label={`Notifications${unread ? `, ${unread} new` : ''}`}>
      {unread ? <BellRing size={20} className="text-ink" /> : <Bell size={20} />}
      {unread > 0 && <span className="num absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[13px] font-bold text-on-primary" data-testid="bell-unread">{unread > 9 ? '9+' : unread}</span>}
    </Link>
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
      <p className="text-sm text-silver">Turn off any kind you don’t want.</p>
      {([['waterOn', 'Water check', 'Only if you track water: a nudge when you’re under your goal.', Droplet], ['streakOn', 'Streak reminders', '“Keep your streak going” and streak celebrations.', Flame], ['tipsOn', 'Nutrition tips', 'Protein to go, low fibre, salt and bigger-day notices.', Lightbulb], ['planNewsOn', 'Your plans', 'A plan waiting to be looked over, or about to end.', ClipboardList], ['reviewOn', 'Weekly review', 'Mondays, if you logged three days or more.', CalendarDays]] as const).map(([key, title, sub, Icon]) => (
        <div key={key} className="mt-4 flex items-center gap-3" data-testid={`bell-${key}`}>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-[15px] font-semibold"><Icon size={16} className="text-accent" /> {title}</p>
            <p className="text-sm text-silver">{sub}</p>
          </div>
          <Switch on={reminders[key] !== false} onClick={() => { haptic(); set({ [key]: reminders[key] === false }); }} label={title} />
        </div>
      ))}
      <h3 className="mb-1 mt-6 text-[13px] font-semibold uppercase tracking-wider text-silver">From other people</h3>
      <p className="text-sm text-silver">In the bell and as phone alerts.</p>
      {([['message', 'Messages', MessagesSquare], ['like', 'Likes', Heart], ['comment', 'Comments and replies', MessageCircle], ['follow', 'Followers', UserPlus]] as const).map(([k, title, Icon]) => {
        const offNow = reminders.socialOff ?? [], on = !offNow.includes(k);
        return (
          <div key={k} className="mt-4 flex items-center gap-3" data-testid={`social-${k}`}>
            <p className="flex min-w-0 flex-1 items-center gap-2 text-[15px] font-semibold"><Icon size={16} className="text-accent" /> {title}</p>
            <Switch on={on} onClick={() => { haptic(); set({ socialOff: on ? [...offNow, k] : offNow.filter((x) => x !== k) }); }} label={title} />
          </div>
        );
      })}
      <div className="mt-4" data-testid="quiet-hours">
        <div className="flex items-center gap-3">
          <p className="flex min-w-0 flex-1 items-center gap-2 text-[15px] font-semibold"><Moon size={16} className="text-accent" /> Quiet hours</p>
          <Switch on={!!reminders.quiet} onClick={() => { haptic(); set({ quiet: reminders.quiet ? undefined : { from: '22:00', to: '07:00', tz: Intl.DateTimeFormat().resolvedOptions().timeZone } }); }} label="Quiet hours" />
        </div>
        {reminders.quiet && <div className="mt-2 flex items-center gap-2 text-[15px]">
          {(['from', 'to'] as const).map((k) => <label key={k} className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-2xl bg-raised px-3 py-2"><span className="text-silver">{k === 'from' ? 'From' : 'To'}</span>
            <input type="time" value={reminders.quiet![k]} onChange={(e) => e.target.value && set({ quiet: { ...reminders.quiet!, [k]: e.target.value, tz: Intl.DateTimeFormat().resolvedOptions().timeZone } })} className="bg-transparent text-right font-semibold outline-none" aria-label={`Quiet hours ${k}`} /></label>)}
        </div>}
        {reminders.quiet && <p className="mt-2 text-sm text-silver">No phone alerts from other people then. They’ll wait in the bell.</p>}
      </div>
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
      const fast = ramadanOf(st.settings.ramadan), min = new Date().getHours() * 60 + new Date().getMinutes();
      const rama = r.enabled && fast ? ramadanMeals(fast).find((m) => !sent.includes(m.meal) && !entries.some((e) => e.meal === m.meal) && min >= mins(m.time) && min < mins(m.time) + 60) : undefined;
      if (rama) {
        try { localStorage.setItem(key, JSON.stringify([...sent, rama.meal])); } catch { /* ignore */ }
        await say(rama.meal, rama.title, rama.body, '/add');
        return;
      }
      const meal = r.enabled && !fast ? dueReminder(new Date(), entries, r, sent) : null;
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
