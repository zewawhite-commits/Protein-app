import { describe, expect, it } from 'vitest';
import { avgCycle, cycleForCoach, cycleStatus } from './cycle';

describe('period tracker', () => {
  const periods = [{ start: '2026-09-01', end: '2026-09-05' }, { start: '2026-09-29', end: '2026-10-03' }, { start: '2026-10-27', flow: 'heavy' as const }];
  it('averages the person’s own cycles', () => { expect(avgCycle(periods)).toBe(28); expect(avgCycle(periods.slice(0, 1))).toBeNull(); });
  it('works out today', () => {
    const s = cycleStatus(periods, '2026-10-29');
    expect(s.day).toBe(3); expect(s.onPeriod).toBe(true); expect(s.nextStart).toBe('2026-11-24');
  });
  it('shares nothing with the coach without consent', () => {
    expect(cycleForCoach({ on: true, periods }, '2026-10-29')).toEqual([]);
    expect(cycleForCoach({ on: true, aiConsent: true, periods }, '2026-10-29').join(' ')).toMatch(/on their period now; last period was heavy/);
  });
});
