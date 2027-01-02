/**
 * Reminders for what's in the weekly planner: a line in the bell and, if switched on, a phone notification at the
 * time that was set. A website can only send those while it's open, so the week can also be added to the phone's own
 * calendar, which reminds people whether the app is open or not.
 */
import type { LogEntry } from './types';
import { MEAL_TIMES } from './nudges';
import { addDays, fromKey } from './dates';
import { statusOf } from './weekPlan';
import { isWorkout, type ScheduledWorkout } from './schedule';
import type { ExerciseEntry } from './exercise';
import type { WorkoutLog } from './liveWorkout';

export interface PlanItem { id: string; date: string; /** HH:MM; nothing = any time that day. */ time?: string; title: string; detail: string; minutes?: number; meal?: string; /** A wellness routine: it has its own switch, apart from the planner's. */ routine?: boolean; link: string }
const TIME = /^\d{2}:\d{2}$/;
const USUAL: Record<string, string> = { ...MEAL_TIMES, brunch: '11:00', snack: '16:00', snacks: '16:00' };

/** Everything still to do on these days. Food planned for one meal is one item. */
export function planItems(days: string[], rec: { entries: LogEntry[]; plans: ScheduledWorkout[]; exercises: ExerciseEntry[]; workoutLogs: WorkoutLog[] }, mealName: (m: string) => string, mealTime: (m: string) => string | undefined = () => undefined): PlanItem[] {
  const out: PlanItem[] = [];
  for (const date of days) {
    const food = rec.entries.filter((e) => e.date === date && e.planned && !e.skipped);
    for (const meal of [...new Set(food.map((e) => e.meal))]) {
      const list = food.filter((e) => e.meal === meal), set = list.map((e) => e.time).filter((t): t is string => !!t && TIME.test(t)).sort()[0];
      out.push({ id: `meal:${date}:${meal}`, date, time: set ?? mealTime(meal) ?? USUAL[meal], title: mealName(meal), detail: [...new Set(list.map((e) => e.food?.name ?? 'Food'))].slice(0, 4).join(', '), meal, link: `/history?date=${date}&tab=planned` });
    }
    for (const w of rec.plans.filter((p) => p.date === date && statusOf(p, rec) === 'open'))
      out.push({ id: `plan:${w.id}`, date, ...(w.time && TIME.test(w.time) && { time: w.time }), title: w.name, detail: [w.minutes ? `${w.minutes} min` : '', w.note ?? ''].filter(Boolean).join(' · '), ...(isWorkout(w) && w.minutes ? { minutes: w.minutes } : {}), link: `/history?view=week&date=${date}` });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '99').localeCompare(b.time ?? '99'));
}

/** Wellness routines with a reminder that aren't done yet. A weekly one comes on its day, unless it was done in the week before. */
export function routineItems(days: string[], times: Record<string, { time: string; day?: number; days?: number[]; title: string; link?: string }> | undefined, done: { id: string }[] | undefined): PlanItem[] {
  const ticked = new Set((done ?? []).map((x) => x.id)), out: PlanItem[] = [];
  for (const date of days) for (const [id, r] of Object.entries(times ?? {})) {
    if (!TIME.test(r?.time ?? '') || (r.day != null && fromKey(date).getDay() !== r.day) || (r.days?.length && !r.days.includes(fromKey(date).getDay()))) continue;
    if ((r.day != null ? Array.from({ length: 7 }, (_, i) => addDays(date, -i)) : [date]).some((d) => ticked.has(`${id}:${d}`))) continue;
    out.push({ id: `routine:${date}:${id}`, date, time: r.time, title: r.title, detail: 'Your routine is ready when you are.', routine: true, link: r.link ?? `/library/${id}` });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.time!.localeCompare(b.time!));
}
/** The line for one thing that's due. */
export const dueTitle = (p: Pick<PlanItem, 'title' | 'routine'>) => (p.routine ? `Time for: ${p.title}` : `Planned: ${p.title}`);

const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** Things to remind about right now: their time came in the last 2 hours and nobody was told yet. */
export function duePlans(items: PlanItem[], date: string, now: Date, sent: string[]): PlanItem[] {
  const at = now.getHours() * 60 + now.getMinutes();
  return items.filter((i) => i.date === date && i.time && at >= mins(i.time) && at < mins(i.time) + 120 && !sent.includes(i.id));
}

const two = (n: number) => String(n).padStart(2, '0');
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
/** Calendar lines can be 75 bytes at most; longer ones carry on after a space. */
const fold = (line: string) => { const out: string[] = []; let cur = '', size = 0; for (const ch of line) { const b = new TextEncoder().encode(ch).length; if (size + b > 73) { out.push(cur); cur = ''; size = 1; } cur += ch; size += b; } return [...out, cur].join('\r\n '); };
/** A calendar file with an alert for each item, at the person's own local time. Things without a time are left out. */
export function calendarFile(items: PlanItem[], stamp = new Date()): string {
  const utc = stamp.toISOString().replace(/[-:]|\.\d+/g, '');
  const events = items.filter((i) => i.time).flatMap((i) => {
    const [y, m, d] = i.date.split('-').map(Number), start = mins(i.time!), end = new Date(y, m - 1, d, 0, start + (i.minutes ?? 30));
    const local = (x: Date) => `${x.getFullYear()}${two(x.getMonth() + 1)}${two(x.getDate())}T${two(x.getHours())}${two(x.getMinutes())}00`;
    return ['BEGIN:VEVENT', `UID:${i.id.replace(/[^\w:-]/g, '-')}@nutivili`, `DTSTAMP:${utc}`, `DTSTART:${local(new Date(y, m - 1, d, 0, start))}`, `DTEND:${local(end)}`, `SUMMARY:${esc(i.title)}`, ...(i.detail ? [`DESCRIPTION:${esc(i.detail)}`] : []),
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(i.title)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'];
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nutivili//Week plan//EN', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
