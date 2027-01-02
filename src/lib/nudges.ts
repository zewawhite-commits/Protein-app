/**
 * In-app notices for the bell: simple, deterministic rules on today's log (no AI).
 * Each has a stable id per day so it can be marked read.
 */
import type { LogEntry, Meal } from './types';
import { firstDay } from './dates';
import type { Totals } from './nutrition';
import type { Targets } from './energy';
import { mins, ramadanMeals, ramadanNow, type RamadanTimes } from './ramadan';
import { energy, waterSum } from './show';

export interface Nudge {
  id: string;
  kind: 'meal' | 'win' | 'tip' | 'warn';
  title: string;
  body: string;
  link?: string;
  /** News about their progress rather than something to do (the Updates filter). */
  update?: boolean;
  /** Picks a more specific icon than the kind's (heart for a like, droplet for water…). */
  icon?: 'like' | 'comment' | 'follow' | 'message' | 'water' | 'streak' | 'goal' | 'routine';
  /** When it happened or became due (ms), shown as "2m ago". */
  at?: number;
  /** Already read on another device (account notices). */
  read?: boolean;
}

/** "Now", "30m ago", "2h ago", "Yesterday", "4 Dec". */
export function shortAgo(at: number, now = Date.now()): string {
  const m = Math.floor(Math.max(0, now - at) / 60_000);
  if (m < 1) return 'Now';
  if (m < 60) return `${m}m ago`;
  if (new Date(at).toDateString() === new Date(now).toDateString()) return `${Math.floor(m / 60)}h ago`;
  const y = new Date(now); y.setDate(y.getDate() - 1);
  if (new Date(at).toDateString() === y.toDateString()) return 'Yesterday';
  return new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export const MEAL_TIMES: Record<'breakfast' | 'lunch' | 'dinner', string> = { breakfast: '09:30', lunch: '14:00', dinner: '20:00' };
export const EXTRA_TIMES = { workout: '18:00', weigh: '07:30' };
const minutes = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + (m || 0); };

export function computeNudges(o: {
  date: string; now: Date; entries: LogEntry[]; totals: Totals; proteinGoal: number; targets: Targets | null; streak: number;
  times?: Partial<Record<'breakfast' | 'lunch' | 'dinner', string>> & { enabled?: boolean; workoutOn?: boolean; workout?: string; weighOn?: boolean; weigh?: string; waterOn?: boolean; streakOn?: boolean; tipsOn?: boolean; planOn?: boolean; planNewsOn?: boolean; reviewOn?: boolean };
  /** Ramadan times, while switched on: reminders follow suhoor and iftar, and nothing asks for food or water while fasting. */
  ramadan?: RamadanTimes | null;
  /** Plans waiting to be looked over, and the ones in use that end today or tomorrow. */
  drafts?: { id: string; title: string; link: string }[];
  ending?: { id: string; title: string; link: string; last: 'today' | 'tomorrow' }[];
  /** Days with food in the last seven. */
  loggedWeek?: number;
  /** What's still to do in today's plan. */
  plans?: { id: string; time?: string; title: string; detail: string; meal?: string; routine?: boolean; link: string }[];
  workedOut?: boolean; weighed?: boolean; gentle?: boolean;
  /** Food at home that should be eaten in the next two days. */
  useSoon?: string[];
  /** Protein so far this week (Monday to today) as a share of seven days' goals, and how many days have food. */
  week?: { share: number; days: number };
  /** Today's water against the goal; `tracks` = they log water (a goal set or water logged this week). */
  water?: { ml: number; goal: number; tracks: boolean };
}): Nudge[] {
  const out: Nudge[] = [];
  // Progress news happened when the last food was logged, which is what moved it.
  const last = Math.max(0, ...o.entries.filter((e) => !e.planned).map((e) => e.loggedAt || 0));
  const since = last > 0 && last <= o.now.getTime() ? { at: last } : {};
  const nowMin = o.now.getHours() * 60 + o.now.getMinutes();
  const atMin = (min: number) => { const d = new Date(o.now); d.setHours(Math.floor(min / 60), min % 60, 0, 0); return d.getTime(); };
  const logged = (m: Meal) => o.entries.some((e) => e.meal === m);
  const times = { ...MEAL_TIMES, ...o.times };
  if (o.ramadan && o.times?.enabled) for (const r of ramadanMeals(o.ramadan)) {
    if (nowMin >= mins(r.time) && (r.meal === 'dinner' || nowMin < mins(o.ramadan.suhoor)) && !logged(r.meal) && !(o.plans ?? []).some((p) => p.meal === r.meal)) out.push({ id: `${o.date}:meal:${r.meal}`, kind: 'meal', at: atMin(mins(r.time)), title: r.title, body: r.body, link: '/add' });
  }
  const fastingNow = !!o.ramadan && ramadanNow(o.ramadan, o.now).fasting;
  if (!o.ramadan) for (const meal of ['breakfast', 'lunch', 'dinner'] as const) {
    // No nagging badge for unlogged meals unless they asked for meal reminders.
    if (o.times?.enabled && nowMin >= minutes(times[meal]) && !logged(meal) && !(o.plans ?? []).some((p) => p.meal === meal)) {
      out.push({ id: `${o.date}:meal:${meal}`, kind: 'meal', at: atMin(minutes(times[meal])), title: 'Meal reminder', body: `${meal[0].toUpperCase()}${meal.slice(1)} time! Log it when you’re ready.`, link: '/add' });
    }
  }
  // Wellness routines have their own switch, so they come whatever the planner's says.
  for (const p of (o.plans ?? []).filter((x) => x.routine && x.time && nowMin >= minutes(x.time))) out.push({ id: `${o.date}:${p.id}`, kind: 'tip', at: atMin(minutes(p.time!)), icon: 'routine', title: 'Routine reminder', body: `Time for: ${p.title}`, link: p.link });
  if (o.times?.planOn !== false) {
    for (const p of (o.plans ?? []).filter((x) => !x.routine && x.time && nowMin >= minutes(x.time))) out.push({ id: `${o.date}:${p.id}`, kind: p.meal ? 'meal' : 'tip', at: atMin(minutes(p.time!)), title: `Planned: ${p.title}`, body: p.detail || 'Tap to mark it done, move it or skip it.', link: p.link });
    const anytime = (o.plans ?? []).filter((x) => !x.time);
    if (anytime.length) out.push({ id: `${o.date}:plan:anytime`, kind: 'tip', title: anytime.length === 1 ? `Planned today: ${anytime[0].title}` : `${anytime.length} things planned for today`, body: anytime.length === 1 ? 'Any time that suits you.' : anytime.map((x) => x.title).slice(0, 4).join(', '), link: anytime[0].link });
  }
  if (o.times?.workoutOn && !o.workedOut && nowMin >= minutes(o.times.workout ?? EXTRA_TIMES.workout)) {
    out.push({ id: `${o.date}:move`, kind: 'tip', title: 'Time to move', body: 'Your workout guide is ready when you are. Even 15 minutes counts.', link: '/coach?view=workout' });
  }
  if (o.times?.weighOn && !o.weighed && nowMin >= minutes(o.times.weigh ?? EXTRA_TIMES.weigh)) {
    out.push({ id: `${o.date}:weigh`, kind: 'tip', title: 'Weigh-in', body: 'Log today’s weight to keep your trend line up to date. One number, ten seconds.', link: '/insights' });
  }
  if (o.times?.planNewsOn !== false) {
    for (const d of (o.drafts ?? []).slice(0, 2)) out.push({ id: `draft:${d.id}`, kind: 'tip', update: true, title: 'A plan is waiting', body: `Look over “${d.title}” and start it when you’re ready.`, link: d.link });
    for (const e of o.ending ?? []) out.push({ id: `ending:${e.id}:${o.date}`, kind: 'tip', update: true, title: `“${e.title}” ends ${e.last}`, body: 'Use it again or make a new one.', link: e.link });
  }
  if (o.times?.reviewOn !== false && o.now.getDay() === firstDay() && (o.loggedWeek ?? 0) >= 3) out.push({ id: `${o.date}:review`, kind: 'win', update: true, title: 'Your weekly review is ready', body: `You logged ${o.loggedWeek} of the last 7 days.`, link: '/coach?review=week' });
  const p = o.totals.protein;
  // Each kind can be switched off on its own in Notifications & reminders.
  const tips = o.times?.tipsOn !== false; const waterOn = o.times?.waterOn !== false; const streakOn = o.times?.streakOn !== false;
  if (!tips) { /* no nutrition tips or notices */ } else if (o.proteinGoal > 0 && p >= o.proteinGoal) {
    out.push({ id: `${o.date}:win:protein`, kind: 'win', update: true, ...since, icon: 'goal', title: 'Protein goal hit', body: `${Math.round(p)} g of ${o.proteinGoal} g today. Nice work.` });
  } else if (o.entries.length > 0 && o.proteinGoal > 0 && !fastingNow && nowMin >= 17 * 60 && p < o.proteinGoal * 0.75) {
    // Only a tip for days they're actually tracking — never a badge for a day off.
    out.push({ id: `${o.date}:tip:protein`, kind: 'tip', update: true, title: `${Math.round(o.proteinGoal - p)} g protein to go`, body: 'A protein-rich dinner or snack can close the gap. Ask the coach for ideas.', link: '/coach' });
  }
  if (tips && !o.gentle && o.targets && o.totals.kcal > o.targets.kcal * 1.1) {
    out.push({ id: `${o.date}:warn:kcal`, kind: 'warn', update: true, ...since, title: 'A bigger day today', body: `About ${energy(o.totals.kcal - o.targets.kcal)} above your target. One day doesn’t change your trend — it’s the week that counts.` });
  }
  if (tips && o.totals.sodium > 2300) {
    out.push({ id: `${o.date}:warn:sodium`, kind: 'warn', update: true, ...since, title: 'Salt is high today', body: `About ${Math.round(o.totals.sodium)} mg sodium (daily value 2,300 mg). Water and fresh foods help.` });
  }
  if (tips && o.targets && nowMin >= 18 * 60 && o.entries.length >= 2 && o.totals.fiber < o.targets.fiber * 0.5) {
    out.push({ id: `${o.date}:tip:fiber`, kind: 'tip', update: true, title: 'Low on fibre', body: 'Beans, lentils, vegetables, fruit or whole grains would help.', link: '/add?q=beans cooked' });
  }
  if (tips && o.useSoon?.length) {
    const [a, b, ...rest] = o.useSoon;
    out.push({ id: `${o.date}:use-soon`, kind: 'tip', title: 'Use it soon', body: `${[a, b].filter(Boolean).join(rest.length ? ', ' : ' and ')}${rest.length ? ` and ${rest.length} more` : ''} at home should be eaten in the next two days.`, link: '/grocery?pantry=1' });
  }
  // Water: only for people who track it, mid-afternoon if under half, evening if under 80%.
  if (waterOn && !fastingNow && o.water?.tracks && o.water.goal > 0) {
    const share = o.water.ml / o.water.goal;
    if ((nowMin >= 15 * 60 && share < 0.5) || (nowMin >= 20 * 60 && share < 0.8)) {
      out.push({ id: `${o.date}:water`, kind: 'tip', at: atMin(nowMin >= 20 * 60 && share < 0.8 ? 20 * 60 : 15 * 60), title: 'Hydration check', icon: 'water', body: `You’ve had ${waterSum(o.water.ml)} today. Aim for ${waterSum(o.water.goal)}.`, link: '/?water=1' });
    }
  }
  // Keep a streak going: nothing logged yet by early evening. Gentle wording, never a guilt trip.
  if (streakOn && !o.gentle && o.streak >= 2 && o.entries.length === 0 && !fastingNow && nowMin >= 18 * 60) {
    out.push({ id: `${o.date}:streak:keep`, kind: 'meal', at: atMin(18 * 60), title: `Keep your ${o.streak}-day streak going`, icon: 'streak', body: 'Log today’s meals when you’re ready. One meal is a good start.', link: '/add' });
  }
  if (streakOn && !o.gentle && o.streak >= 3 && !out.some((n) => n.id.endsWith(':streak:keep'))) {
    out.push({ id: `${o.date}:win:streak`, kind: 'win', update: true, ...since, title: 'Streak update', icon: 'streak', body: `You’re on a ${o.streak}-day logging streak! 🎉`, link: '/streak' });
  }
  // The week's protein, once it's well under way. Nothing for a week they haven't really tracked.
  if (tips && !o.gentle && o.week && o.week.days >= 2 && o.week.share >= 0.5) {
    const pct = Math.floor(o.week.share * 100);
    out.push({ id: `${o.date}:goal:week`, kind: 'win', update: true, ...since, title: 'Goal progress', icon: 'goal', body: pct >= 100 ? 'You’ve reached your weekly protein goal.' : `You’re ${pct}% towards your weekly protein goal.`, link: '/insights' });
  }
  return out;
}

/** The next meal reminder that is due now and not yet sent today. */
export function dueReminder(now: Date, entries: LogEntry[], times: Record<'breakfast' | 'lunch' | 'dinner', string>, sent: string[]): 'breakfast' | 'lunch' | 'dinner' | null {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  for (const meal of ['dinner', 'lunch', 'breakfast'] as const) {
    const t = minutes(times[meal]);
    // Within 2 hours after the reminder time, if that meal isn't logged yet.
    if (nowMin >= t && nowMin < t + 120 && !sent.includes(meal) && !entries.some((e) => e.meal === meal)) return meal;
  }
  return null;
}

/** Workout / weigh-in reminder that is due now (within 2 hours of its time) and not yet sent today. */
export function dueExtra(now: Date, r: { workoutOn?: boolean; workout?: string; weighOn?: boolean; weigh?: string }, done: { workedOut: boolean; weighed: boolean }, sent: string[]): 'workout' | 'weigh' | null {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const due = (t: string) => nowMin >= minutes(t) && nowMin < minutes(t) + 120;
  if (r.workoutOn && !done.workedOut && !sent.includes('workout') && due(r.workout ?? EXTRA_TIMES.workout)) return 'workout';
  if (r.weighOn && !done.weighed && !sent.includes('weigh') && due(r.weigh ?? EXTRA_TIMES.weigh)) return 'weigh';
  return null;
}
