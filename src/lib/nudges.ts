/**
 * In-app notices for the bell: simple, deterministic rules on today's log (no AI).
 * Each has a stable id per day so it can be marked read.
 */
import type { LogEntry, Meal } from './types';
import type { Totals } from './nutrition';
import type { Targets } from './energy';

export interface Nudge {
  id: string;
  kind: 'meal' | 'win' | 'tip' | 'warn';
  title: string;
  body: string;
  link?: string;
  /** Picks a more specific icon than the kind's (heart for a like, droplet for water…). */
  icon?: 'like' | 'comment' | 'follow' | 'message' | 'water' | 'streak';
  /** When it happened or became due (ms), shown as "2 minutes ago". */
  at?: number;
  /** Already read on another device (account notices). */
  read?: boolean;
}

export const MEAL_TIMES: Record<'breakfast' | 'lunch' | 'dinner', string> = { breakfast: '09:30', lunch: '14:00', dinner: '20:00' };
export const EXTRA_TIMES = { workout: '18:00', weigh: '07:30' };
const minutes = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + (m || 0); };

export function computeNudges(o: {
  date: string; now: Date; entries: LogEntry[]; totals: Totals; proteinGoal: number; targets: Targets | null; streak: number;
  times?: Partial<Record<'breakfast' | 'lunch' | 'dinner', string>> & { enabled?: boolean; workoutOn?: boolean; workout?: string; weighOn?: boolean; weigh?: string; waterOn?: boolean; streakOn?: boolean; tipsOn?: boolean; planOn?: boolean };
  /** What's still to do in today's plan. */
  plans?: { id: string; time?: string; title: string; detail: string; meal?: string; routine?: boolean; link: string }[];
  workedOut?: boolean; weighed?: boolean; gentle?: boolean;
  /** Today's water against the goal; `tracks` = they log water (a goal set or water logged this week). */
  water?: { ml: number; goal: number; tracks: boolean };
}): Nudge[] {
  const out: Nudge[] = [];
  const nowMin = o.now.getHours() * 60 + o.now.getMinutes();
  const atMin = (min: number) => { const d = new Date(o.now); d.setHours(Math.floor(min / 60), min % 60, 0, 0); return d.getTime(); };
  const logged = (m: Meal) => o.entries.some((e) => e.meal === m);
  const times = { ...MEAL_TIMES, ...o.times };
  for (const meal of ['breakfast', 'lunch', 'dinner'] as const) {
    // No nagging badge for unlogged meals unless they asked for meal reminders.
    if (o.times?.enabled && nowMin >= minutes(times[meal]) && !logged(meal) && !(o.plans ?? []).some((p) => p.meal === meal)) {
      out.push({ id: `${o.date}:meal:${meal}`, kind: 'meal', at: atMin(minutes(times[meal])), title: `Log your ${meal}`, body: `Whenever you’re ready — snap it, say it or search. A few seconds is enough.`, link: '/add' });
    }
  }
  // Wellness routines have their own switch, so they come whatever the planner's says.
  for (const p of (o.plans ?? []).filter((x) => x.routine && x.time && nowMin >= minutes(x.time))) out.push({ id: `${o.date}:${p.id}`, kind: 'tip', at: atMin(minutes(p.time!)), title: `Time for: ${p.title}`, body: p.detail, link: p.link });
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
  const p = o.totals.protein;
  // Each kind can be switched off on its own in Notifications & reminders.
  const tips = o.times?.tipsOn !== false; const waterOn = o.times?.waterOn !== false; const streakOn = o.times?.streakOn !== false;
  if (!tips) { /* no nutrition tips or notices */ } else if (o.proteinGoal > 0 && p >= o.proteinGoal) {
    out.push({ id: `${o.date}:win:protein`, kind: 'win', title: 'Protein goal hit', body: `${Math.round(p)} g of ${o.proteinGoal} g today. Nice work.` });
  } else if (o.entries.length > 0 && o.proteinGoal > 0 && nowMin >= 17 * 60 && p < o.proteinGoal * 0.75) {
    // Only a tip for days they're actually tracking — never a badge for a day off.
    out.push({ id: `${o.date}:tip:protein`, kind: 'tip', title: `${Math.round(o.proteinGoal - p)} g protein to go`, body: 'A protein-rich dinner or snack can close the gap. Ask the coach for ideas.', link: '/coach' });
  }
  if (tips && !o.gentle && o.targets && o.totals.kcal > o.targets.kcal * 1.1) {
    out.push({ id: `${o.date}:warn:kcal`, kind: 'warn', title: 'A bigger day today', body: `About ${Math.round(o.totals.kcal - o.targets.kcal)} kcal above your target. One day doesn’t change your trend — it’s the week that counts.` });
  }
  if (tips && o.totals.sodium > 2300) {
    out.push({ id: `${o.date}:warn:sodium`, kind: 'warn', title: 'Salt is high today', body: `About ${Math.round(o.totals.sodium)} mg sodium (daily value 2,300 mg). Water and fresh foods help.` });
  }
  if (tips && o.targets && nowMin >= 18 * 60 && o.entries.length >= 2 && o.totals.fiber < o.targets.fiber * 0.5) {
    out.push({ id: `${o.date}:tip:fiber`, kind: 'tip', title: 'Low on fibre', body: 'Beans, lentils, vegetables, fruit or whole grains would help.', link: '/add?q=beans cooked' });
  }
  // Water: only for people who track it, mid-afternoon if under half, evening if under 80%.
  if (waterOn && o.water?.tracks && o.water.goal > 0) {
    const share = o.water.ml / o.water.goal;
    if ((nowMin >= 15 * 60 && share < 0.5) || (nowMin >= 20 * 60 && share < 0.8)) {
      const l = (ml: number) => `${(Math.round(ml / 100) / 10).toFixed(1)} L`;
      out.push({ id: `${o.date}:water`, kind: 'tip', at: atMin(nowMin >= 20 * 60 && share < 0.8 ? 20 * 60 : 15 * 60), title: 'Water check', icon: 'water', body: `${l(o.water.ml)} of ${l(o.water.goal)} so far today. A glass now helps.`, link: '/?water=1' });
    }
  }
  // Keep a streak going: nothing logged yet by early evening. Gentle wording, never a guilt trip.
  if (streakOn && !o.gentle && o.streak >= 2 && o.entries.length === 0 && nowMin >= 18 * 60) {
    out.push({ id: `${o.date}:streak:keep`, kind: 'meal', at: atMin(18 * 60), title: `Keep your ${o.streak}-day streak going`, icon: 'streak', body: 'Log today’s meals when you’re ready. One meal is a good start.', link: '/add' });
  }
  if (streakOn && !o.gentle && o.streak >= 3 && !out.some((n) => n.id.endsWith(':streak:keep'))) {
    out.push({ id: `${o.date}:win:streak`, kind: 'win', title: `${o.streak}-day streak`, icon: 'streak', body: 'You’ve hit your protein goal several days running. Lovely consistency.' });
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
