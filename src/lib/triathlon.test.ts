import { describe, expect, it } from 'vitest';
import { RACES, triathlonPlan, weekMinutes } from './triathlon';
import { addDays } from './dates';

describe('triathlon plan', () => {
  for (const r of RACES) for (const days of [3, 4, 5, 6]) it(`${r.id}, ${days} days a week`, () => {
    const p = triathlonPlan(r.id, '2027-01-06', r.weeks, days); // a Wednesday: starts the next Monday
    expect(p[0].date >= '2027-01-11').toBe(true);
    expect(p[p.length - 1].date).toBe(addDays('2027-01-11', r.weeks * 7 - 1));
    for (const a of ['swim', 'cycle', 'run']) expect(p.filter((s) => s.activity === a && s.week === 1).length).toBeGreaterThan(0);
    for (let w = 1; w < r.weeks; w++) {
      const used = new Set(p.filter((s) => s.week === w).map((s) => s.date));
      expect(used.size).toBe(days); expect(used.size).toBeLessThan(7);
      const min = p.filter((s) => s.week === w).reduce((t, s) => t + s.minutes, 0);
      expect(Math.abs(min - weekMinutes(r, r.weeks, w))).toBeLessThanOrEqual(20);
    }
    // Two quiet days before the race.
    const race = p[p.length - 1].date;
    expect(p.some((s) => s.date === addDays(race, -1) || s.date === addDays(race, -2))).toBe(false);
  });
  it('never adds more than about 10% from one full week to the next, and eases off every fourth', () => {
    for (const r of RACES) { let best = 0; for (let w = 1; w < r.weeks; w++) { const m = weekMinutes(r, r.weeks, w); if (w % 4 === 0) expect(m).toBeLessThan(best * 0.85); else { if (best) expect(m / best).toBeLessThan(1.1); best = m; } } expect(weekMinutes(r, r.weeks, r.weeks)).toBeLessThan(best * 0.6); }
  });
});
