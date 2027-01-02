/**
 * Reminders for the coming week, worked out ahead so the phone itself can send them while the app is closed.
 * Same times, words and rules as the reminders the website sends while it's open.
 */
import type { LogEntry } from './types';
import { EXTRA_TIMES, MEAL_TIMES } from './nudges';
import { dueTitle, type PlanItem } from './planReminders';
import { ramadanMeals, type RamadanTimes } from './ramadan';

export interface Alert { at: Date; title: string; body: string; link: string }
type Times = { enabled?: boolean; breakfast?: string; lunch?: string; dinner?: string; workoutOn?: boolean; workout?: string; weighOn?: boolean; weigh?: string; planOn?: boolean };

/** iPhones keep at most 64 waiting alerts for one app. */
export const MOST = 60;
const at = (date: string, time: string) => { const [y, m, d] = date.split('-').map(Number), [h, n] = time.split(':').map(Number); return new Date(y, m - 1, d, h, n); };

export function alertsAhead(now: Date, days: string[], r: Times | undefined, rec: { entries: LogEntry[]; plans: PlanItem[]; workedOut: boolean; weighed: boolean; ramadan?: RamadanTimes | null }): Alert[] {
  if (!r && !rec.plans.some((p) => p.routine)) return [];
  r ??= {};
  const out: Alert[] = [], today = days[0];
  for (const date of days) {
    const planned = rec.plans.filter((p) => p.date === date && p.time && (r!.planOn || p.routine));
    const together = new Map<string, PlanItem[]>();
    for (const p of planned) together.set(p.time!, [...(together.get(p.time!) ?? []), p]);
    for (const [time, list] of together) out.push({ at: at(date, time), title: list.length === 1 ? dueTitle(list[0]) : `${list.length} things planned now`, body: list.length === 1 ? list[0].detail || 'Open Nutivili to mark it done.' : list.map((p) => p.title).join(', '), link: list[0].link });
    if (r.enabled && rec.ramadan) for (const m of ramadanMeals(rec.ramadan)) {
      if (planned.some((p) => p.meal === m.meal) || (date === today && rec.entries.some((e) => e.date === date && e.meal === m.meal))) continue;
      out.push({ at: at(date, m.time), title: m.title, body: m.body, link: '/add' });
    } else if (r.enabled) for (const meal of ['breakfast', 'lunch', 'dinner'] as const) {
      // A planned meal already has its own reminder, and a meal that's logged needs none.
      if (planned.some((p) => p.meal === meal) || (date === today && rec.entries.some((e) => e.date === date && e.meal === meal))) continue;
      out.push({ at: at(date, r[meal] ?? MEAL_TIMES[meal]), title: `Time to log your ${meal}`, body: 'Snap it, say it or search. A few seconds is enough.', link: '/add' });
    }
    if (r.workoutOn && !(date === today && rec.workedOut)) out.push({ at: at(date, r.workout ?? EXTRA_TIMES.workout), title: 'Time to move', body: 'Your workout guide is ready when you are.', link: '/coach?view=workout' });
    if (r.weighOn && !(date === today && rec.weighed)) out.push({ at: at(date, r.weigh ?? EXTRA_TIMES.weigh), title: 'Quick weigh-in?', body: 'Log today’s weight to keep your trend up to date.', link: '/insights' });
  }
  return out.filter((a) => a.at.getTime() > now.getTime() + 30_000).sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, MOST);
}
