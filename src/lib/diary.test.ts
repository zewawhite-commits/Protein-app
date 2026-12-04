import { describe, expect, it } from 'vitest';
import { copyPlan, dayStatus, groupKey } from './diary';
import type { LogEntry } from './types';

const e = (meal: string, extra: Partial<LogEntry> = {}) => ({ id: meal + Math.random(), date: '2026-12-01', meal, foodId: 'x', food: { name: 'X', per100: { protein: 1, kcal: 1 } }, grams: 10, loggedAt: 1, ...extra }) as unknown as LogEntry;

describe('diary rules', () => {
  it('never calls an empty day zero, and tells partial from complete', () => {
    expect(dayStatus([])).toBe('empty');
    expect(dayStatus([e('lunch')])).toBe('partial');
    expect(dayStatus([e('breakfast'), e('lunch'), e('dinner')])).toBe('complete');
    expect(dayStatus([e('lunch')], true)).toBe('complete');
    expect(dayStatus([e('dinner', { planned: true })])).toBe('planned');
    expect(dayStatus([e('dinner', { foodId: 'photo-only' })])).toBe('empty');
  });
  it('copies to a future day as a plan, never as food eaten', () => {
    expect(copyPlan([e('lunch')], '2026-12-09', '2026-12-04')[0].planned).toBe(true);
    expect(copyPlan([e('lunch')], '2026-12-03', '2026-12-04', 'dinner')[0]).toMatchObject({ planned: undefined, meal: 'dinner' });
  });
  it('groups by Monday-start week', () => {
    expect(groupKey('2026-12-06', 'week')).toBe('2026-11-30');
    expect(groupKey('2026-12-06', 'month')).toBe('2026-12');
  });
});
