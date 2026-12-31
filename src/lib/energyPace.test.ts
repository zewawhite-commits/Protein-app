import { describe, expect, it } from 'vitest';
import { estimateKcal, maintenanceKcal, realPace, weeksToGoal } from './energy';
import { nutrientGaps } from './insights';
import type { LogEntry, Profile } from './types';

const small = { sex: 'female', age: 40, heightCm: 158, bodyWeightKg: 58, activity: 'sedentary', goals: ['fatloss'], goalWeightKg: 52, paceKgPerWeek: 1 } as unknown as Profile;

describe('the goal date matches the calories', () => {
  it('uses the pace the calories really give when they stop at the safe minimum', () => {
    expect(estimateKcal(small)).toBe(1200);
    const pace = realPace(small)!;
    expect(pace).toBeCloseTo(((maintenanceKcal(small)! - 1200) * 7) / 7700, 3);
    expect(pace).toBeLessThan(0.4);
    expect(weeksToGoal({ ...small, paceKgPerWeek: pace })).toBeGreaterThan(weeksToGoal(small)! * 2);
  });
  it('keeps the chosen pace when nothing holds it back', () => {
    expect(realPace({ ...small, sex: 'male', bodyWeightKg: 95, heightCm: 183, goalWeightKg: 85, paceKgPerWeek: 0.5, activity: 'active' } as Profile)).toBe(0.5);
  });
  it('never works out a deficit under 18 or in pregnancy', () => {
    for (const p of [{ ...small, age: 15 }, { ...small, pregnant: true }] as Profile[]) {
      expect(estimateKcal(p)! / maintenanceKcal(p)!).toBeCloseTo(1, 1);
      expect(weeksToGoal({ ...p, paceKgPerWeek: realPace(p)! })).toBeNull();
    }
  });
});

it('iron is judged against the person’s own amount', () => {
  const e = ['2026-01-01', '2026-01-02', '2026-01-03'].map((date) => ({ date, grams: 100, meal: 'lunch', food: { name: 'x', per100: { iron: 8, protein: 1, kcal: 1 } } })) as unknown as LogEntry[];
  expect(nutrientGaps(e, '2026-01-03').gaps.some((g) => g.key === 'iron')).toBe(true); // 8 of 18 mg
  expect(nutrientGaps(e, '2026-01-03', 7, { age: 30, sex: 'male' }).gaps.some((g) => g.key === 'iron')).toBe(false); // a man's 8 mg
});
