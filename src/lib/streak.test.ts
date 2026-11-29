import { describe, expect, it } from 'vitest';
import { loggingStreak } from './streak';
const e = (date: string, planned = false) => ({ id: date + planned, date, meal: 'lunch', foodId: 'x', food: {}, grams: 1, loggedAt: 1, ...(planned && { planned: true }) }) as never;
describe('logging streak', () => {
  it('counts consecutive logged days, ignores planned meals, keeps yesterday’s streak until today ends', () => {
    const list = [e('2026-11-25'), e('2026-11-26'), e('2026-11-27'), e('2026-11-28', true), e('2026-11-20'), e('2026-11-21')];
    expect(loggingStreak(list, '2026-11-28')).toEqual({ current: 3, longest: 3, total: 5, loggedToday: false });
    expect(loggingStreak([...list, e('2026-11-28')], '2026-11-28').current).toBe(4);
    expect(loggingStreak(list, '2026-11-30').current).toBe(0);
  });
});
