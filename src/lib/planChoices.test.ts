import { describe, expect, it } from 'vitest';
import { dailyBudget, planAsk, planCost, repeats } from './planChoices';
import { planFollowed } from './mealPlan';
import { sanitizePlan, type DayPlan } from './plan';
import type { LogEntry } from './types';

const day = (...t: [DayPlan['meals'][number]['meal'], string][]): DayPlan => ({ title: 'D', tips: [], meals: t.map(([meal, title]) => ({ meal, title, items: [] })) });
const item = (name: string, grams: number) => ({ name, localName: '', searchQueries: [], grams });
describe('meal plan choices', () => {
  it('tells the AI what was picked', () => {
    const t = planAsk('no fish', { focus: ['fiber', 'iron'], minutes: 20, budget: '50 a week', notAgain: ['Lentil soup'] });
    for (const w of ['no fish', 'fibre', 'iron', '20 minutes', '50 a week', 'Lentil soup']) expect(t).toContain(w);
    expect(planAsk('', {})).toBe('');
  });
  it('spots a lunch or dinner planned twice, not a repeated breakfast', () => {
    const r = repeats([day(['breakfast', 'Oats'], ['lunch', 'Chicken and rice']), day(['breakfast', 'Oats'], ['dinner', 'Chicken with Rice']), day(['lunch', 'Dal'])]);
    expect(r).toEqual([{ title: 'Chicken and rice', days: [0, 1] }]);
  });
  it('prices only what has a published price, as it is bought', () => {
    const c = planCost([item('Boiled white rice', 260), item('Dragon fruit', 100)], 'US');
    expect(c.of).toBe(2); expect(c.priced).toBe(1); const dry = planCost([item('White rice', 100)], 'US');
    expect(c.total).toBeCloseTo(dry.total * 2.6, 5); expect(c.total).toBeLessThan(0.6);
    expect(planCost([item('White rice', 100)], 'GB')).toMatchObject({ priced: 0 });
  });
  it('reads a budget only when it says how much and how often', () => {
    expect(dailyBudget('$70 a week')).toBe(10); expect(dailyBudget('1,500 per month')).toBe(50); expect(dailyBudget('tight this week')).toBeNull(); expect(dailyBudget('about 40')).toBeNull(); expect(dailyBudget('£70 a week')).toBeNull();
  });
  it('keeps the minutes only when they make sense', () => {
    const m = (minutes: unknown) => sanitizePlan({ title: 'x', meals: [{ meal: 'lunch', title: 'Soup', minutes, items: [item('Soup', 200)] }], tips: [] }).meals[0].minutes;
    expect(m(25)).toBe(25); expect(m(-1)).toBeUndefined(); expect(m('fast')).toBeUndefined();
  });
});
describe('plan followed', () => {
  const e = (x: Partial<LogEntry>) => ({ id: Math.random() + '', foodId: 'f', meal: 'lunch', grams: 200, food: { name: 'Rice', per100: { kcal: 100, protein: 1, carbs: 1, fat: 1 } }, ...x }) as LogEntry;
  it('judges each meal once its day is over', () => {
    const list = [
      e({ date: '2026-01-01', planGrams: 200 }), e({ date: '2026-01-01', meal: 'dinner', planGrams: 100, grams: 50 }), e({ date: '2026-01-01', meal: 'dinner', planned: true, skipped: true }),
      e({ date: '2026-01-02', planned: true }), e({ date: '2026-01-03', planned: true }), e({ date: '2026-01-03', meal: 'breakfast', planGrams: 200 }), e({ date: '2026-01-04', planned: true }), e({ date: '2026-01-02', meal: 'snack' }),
    ];
    const r = planFollowed(list, ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04'], '2026-01-03');
    expect(r).toMatchObject({ full: 2, part: 1, missed: 1, total: 4, share: 63 }); expect(r.days[0]).toMatchObject({ planned: 500, actual: 250 });
    expect(planFollowed([e({ date: '2026-01-01' })], ['2026-01-01'], '2026-01-03')).toMatchObject({ total: 0, share: null });
  });
});
