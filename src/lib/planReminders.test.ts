import { describe, expect, it } from 'vitest';
import { calendarFile, duePlans, dueTitle, planItems, routineItems } from './planReminders';
import { alertsAhead } from './ahead';
import { computeNudges, shortAgo } from './nudges';
import type { LogEntry } from './types';
import type { ScheduledWorkout } from './schedule';

const D = '2026-05-04';
const plan = (o: Partial<ScheduledWorkout>): ScheduledWorkout => ({ id: 'a', date: D, name: 'Run', createdAt: 1, ...o });
const food = (o: object) => ({ id: 'f', date: D, meal: 'lunch', planned: true, grams: 100, food: { name: 'Rice' }, ...o }) as unknown as LogEntry;
const rec = (o: object = {}) => ({ entries: [], plans: [], exercises: [], workoutLogs: [], ...o });
const at = (h: number, m = 0) => new Date(2026, 4, 4, h, m);

describe('planner reminders', () => {
  it('lists what is still to do, and food for one meal once', () => {
    const items = planItems([D], rec({ entries: [food({}), food({ id: 'g', food: { name: 'Beans' } }), food({ id: 'h', planned: false, meal: 'dinner' }), food({ id: 'i', skipped: true, meal: 'breakfast' })], plans: [plan({ time: '07:30', minutes: 45 }), plan({ id: 'b', status: 'skipped' }), plan({ id: 'c', status: 'done' }), plan({ id: 'd', name: 'Stretching', kind: 'recovery' })] }), (m) => m);
    expect(items.map((i) => [i.title, i.time, i.detail])).toEqual([['Run', '07:30', '45 min'], ['lunch', '14:00', 'Rice, Beans'], ['Stretching', undefined, '']]);
  });
  it('reminds once, at the time and up to two hours after', () => {
    const items = planItems([D], rec({ plans: [plan({ time: '07:30' })] }), (m) => m);
    expect(duePlans(items, D, at(7, 29), [])).toHaveLength(0); expect(duePlans(items, D, at(7, 30), [])).toHaveLength(1); expect(duePlans(items, D, at(9, 30), [])).toHaveLength(0);
    expect(duePlans(items, D, at(8), ['plan:a'])).toHaveLength(0); expect(duePlans(items, '2026-05-05', at(8), [])).toHaveLength(0);
  });
  it('shows in the bell, unless switched off, and replaces that meal’s own nudge', () => {
    const plans = planItems([D], rec({ entries: [food({ time: '13:00' })], plans: [plan({ time: '07:30' }), plan({ id: 'd', name: 'Stretching', kind: 'recovery' })] }), () => 'Lunch');
    const base = { date: D, now: at(14, 30), entries: [], totals: { kcal: 0, protein: 0, sodium: 0, fiber: 0 } as never, proteinGoal: 0, targets: null, streak: 0, plans };
    expect(computeNudges({ ...base, times: { enabled: true } }).map((n) => n.title)).toEqual(['Meal reminder', 'Planned: Run', 'Planned: Lunch', 'Planned today: Stretching']);
    expect(computeNudges({ ...base, times: { planOn: false } }).some((n) => /Planned/.test(n.title))).toBe(false);
  });
  it('gives streak and weekly goal news, and only when it is earned', () => {
    const ate = { ...food({ planned: false }), loggedAt: at(8).getTime() } as LogEntry;
    const base = { date: D, now: at(10), entries: [ate], totals: { kcal: 0, protein: 0, sodium: 0, fiber: 0 } as never, proteinGoal: 100, targets: null, streak: 7 };
    const news = computeNudges({ ...base, week: { share: 0.8, days: 5 } }).filter((n) => n.update);
    expect(news.map((n) => [n.title, n.body, n.at])).toEqual([['Streak update', 'You’re on a 7-day logging streak! 🎉', at(8).getTime()], ['Goal progress', 'You’re 80% towards your weekly protein goal.', at(8).getTime()]]);
    for (const week of [undefined, { share: 0.4, days: 5 }, { share: 0.9, days: 1 }]) expect(computeNudges({ ...base, week }).some((n) => n.title === 'Goal progress')).toBe(false);
    expect(computeNudges({ ...base, gentle: true, week: { share: 0.8, days: 5 } }).filter((n) => n.update)).toEqual([]);
    expect(computeNudges({ ...base, week: { share: 1.2, days: 7 } }).at(-1)!.body).toBe('You’ve reached your weekly protein goal.');
  });
  it('says how long ago in a few letters', () => {
    const now = at(10).getTime(), m = 60_000;
    expect([0, 30, 125, 11 * 60].map((x) => shortAgo(now - x * m, now))).toEqual(['Now', '30m ago', '2h ago', 'Yesterday']);
  });
  it('brings routines at their time, until they are done', () => {
    const times = { a: { time: '07:30', title: 'Morning face' }, w: { time: '10:00', day: 1, title: 'Hair wash day' }, bad: { time: 'x', title: 'Broken' } };
    // 4 May 2026 is a Monday.
    expect(routineItems([D, '2026-05-05'], times, []).map((p) => [p.date, p.title])).toEqual([[D, 'Morning face'], [D, 'Hair wash day'], ['2026-05-05', 'Morning face']]);
    expect(routineItems([D], times, [{ id: `a:${D}` }, { id: 'w:2026-04-30' }])).toEqual([]);
    expect(routineItems([D], times, [{ id: 'a:2026-05-03' }, { id: 'w:2026-04-27' }])).toHaveLength(2);
    expect(routineItems([D], undefined, undefined)).toEqual([]);
    expect(dueTitle(routineItems([D], times, [])[0])).toBe('Time for: Morning face');
  });
  it('sends routines whatever the other switches say', () => {
    const plans = routineItems([D], { a: { time: '07:30', title: 'Morning face' } }, []), rest = { entries: [], workedOut: false, weighed: false };
    expect(alertsAhead(at(6), [D], undefined, { ...rest, plans }).map((a) => a.title)).toEqual(['Time for: Morning face']);
    expect(alertsAhead(at(6), [D], { planOn: false }, { ...rest, plans })).toHaveLength(1);
    expect(alertsAhead(at(6), [D], undefined, { ...rest, plans: [] })).toEqual([]);
    const base = { date: D, now: at(8), entries: [], totals: { kcal: 0, protein: 0, sodium: 0, fiber: 0 } as never, proteinGoal: 0, targets: null, streak: 0, plans };
    for (const planOn of [true, false]) expect(computeNudges({ ...base, times: { planOn } }).filter((n) => /Morning face/.test(n.body))).toHaveLength(1);
  });
  it('makes a calendar file with an alert, local times and safe text', () => {
    const items = planItems([D], rec({ plans: [plan({ time: '23:45', minutes: 30, name: 'Legs, core; abs', note: 'Bring\nwater ' + 'é'.repeat(60) }), plan({ id: 'd', name: 'Rest day', kind: 'recovery' })] }), (m) => m);
    const ics = calendarFile(items, new Date(Date.UTC(2026, 4, 1, 8, 0, 0)));
    expect(ics).toContain('DTSTART:20260504T234500'); expect(ics).toContain('DTEND:20260505T001500'); expect(ics).toContain('SUMMARY:Legs\\, core\\; abs'); expect(ics).toContain('TRIGGER:PT0M'); expect(ics).toContain('UID:plan:a@nutivili');
    expect(ics).toContain('Bring\\nwater'); expect(ics).not.toContain('Rest day'); expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
});
