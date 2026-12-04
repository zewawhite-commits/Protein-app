import { describe, expect, it } from 'vitest';
import { adjustTargets, burnedShare, nutrientSources, trainingExtra } from './dayTargets';
import type { LogEntry } from './types';

const e = (id: string, name: string, protein: number, grams: number, extra: Partial<LogEntry> = {}): LogEntry => ({ id, date: '2026-12-07', meal: 'lunch', foodId: id, grams, food: { name, per100: { protein, kcal: 100, carbs: 0, fat: 0, fiber: null } }, createdAt: 1, ...extra } as unknown as LogEntry);

describe('day targets', () => {
  it('eats back only the chosen share of exercise', () => {
    expect(burnedShare({ addBurned: false, burnedPct: 50 })).toBe(0);
    expect(burnedShare({ addBurned: true })).toBe(1);
    expect(adjustTargets({ kcal: 2000 }, { addBurned: true, burnedPct: 50 }, '2026-12-07', 400)!.kcal).toBe(2200);
  });
  it('adds training-day calories only on chosen weekdays', () => {
    // 2026-12-07 is a Monday.
    expect(trainingExtra({ trainingDays: [1, 3], trainingExtraKcal: 300 }, '2026-12-07')).toBe(300);
    expect(trainingExtra({ trainingDays: [1, 3], trainingExtraKcal: 300 }, '2026-12-08')).toBe(0);
    expect(adjustTargets(null, {}, '2026-12-07', 100)).toBeNull();
  });
  it('lists the foods behind a nutrient, biggest first, skipping planned and unknown', () => {
    const r = nutrientSources([e('a', 'Egg', 12, 100), e('b', 'Rice', 3, 100), e('c', 'Egg', 12, 50), e('d', 'Chicken', 30, 100, { planned: true })], 'protein');
    expect(r.list.map((x) => x.name)).toEqual(['Egg', 'Rice']);
    expect(r.list[0].amount).toBe(18);
    const f = nutrientSources([e('a', 'Egg', 12, 100)], 'fiber');
    expect(f.unknown).toBe(1);
  });
});
