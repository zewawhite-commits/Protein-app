import { describe, expect, it } from 'vitest';
import { reportAdvice, type PeriodStats } from './reportAdvice';

const s = (p: Partial<PeriodStats>): PeriodStats => ({ logged: 7, days: 7, kcal: 2000, protein: 120, fiber: 30, proteinDays: 7, workouts: 3, weightChange: null, water: 2000, ...p });
const t = { kcal: 2000, protein: 120, waterMl: 2000, workoutsPerWeek: 3 };

describe('report advice', () => {
  it('is honest about empty periods', () => { expect(reportAdvice(s({ logged: 0 }), null, t, 'fatloss', 3)[0]).toMatch(/not counted as zero/); });
  it('never pushes weight loss on someone building muscle', () => {
    const a = reportAdvice(s({ kcal: 1500 }), null, t, 'muscle', 3).join(' ');
    expect(a).toMatch(/enough energy/); expect(a).not.toMatch(/largest meals/);
  });
  it('flags low protein days from real counts', () => { expect(reportAdvice(s({ proteinDays: 2, protein: 80 }), null, t, 'maintain', 3).join(' ')).toMatch(/2 of 7 logged days/); });
  it('caps the number of recommendations', () => { expect(reportAdvice(s({ proteinDays: 1, fiber: 5, water: 500, workouts: 0 }), null, t, 'health', 1)).toHaveLength(1); });
});
