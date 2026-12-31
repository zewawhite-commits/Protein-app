import { describe, expect, it } from 'vitest';
import { calendarFile, duePlans, planItems } from './planReminders';
import { computeNudges } from './nudges';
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
    expect(computeNudges({ ...base, times: { enabled: true } }).map((n) => n.title)).toEqual(['Log your breakfast', 'Planned: Run', 'Planned: Lunch', 'Planned today: Stretching']);
    expect(computeNudges({ ...base, times: { planOn: false } }).some((n) => /Planned/.test(n.title))).toBe(false);
  });
  it('makes a calendar file with an alert, local times and safe text', () => {
    const items = planItems([D], rec({ plans: [plan({ time: '23:45', minutes: 30, name: 'Legs, core; abs', note: 'Bring\nwater ' + 'é'.repeat(60) }), plan({ id: 'd', name: 'Rest day', kind: 'recovery' })] }), (m) => m);
    const ics = calendarFile(items, new Date(Date.UTC(2026, 4, 1, 8, 0, 0)));
    expect(ics).toContain('DTSTART:20260504T234500'); expect(ics).toContain('DTEND:20260505T001500'); expect(ics).toContain('SUMMARY:Legs\\, core\\; abs'); expect(ics).toContain('TRIGGER:PT0M'); expect(ics).toContain('UID:plan:a@nutivili');
    expect(ics).toContain('Bring\\nwater'); expect(ics).not.toContain('Rest day'); expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
});
