import { describe, expect, it } from 'vitest';
import { planChanges, wantsPlanEdit, type DayPlan } from './plan';

const day = (lunch: string): DayPlan => ({ title: 'Day', tips: [], meals: [
  { meal: 'breakfast', title: 'Oats', items: [] },
  { meal: 'lunch', title: lunch, items: [] },
] });

describe('coach plan edits', () => {
  it('spots requests to change a meal plan', () => {
    expect(wantsPlanEdit('Swap the lunch in my plan for something vegetarian')).toBe(true);
    expect(wantsPlanEdit('Make my meal plan cheaper')).toBe(true);
    expect(wantsPlanEdit('What should I eat for dinner?')).toBe(false);
    expect(wantsPlanEdit('Change my workout plan')).toBe(false);
  });
  it('lists only the meals that changed', () => {
    expect(planChanges(day('Chicken salad'), day('Lentil soup'))).toEqual(['Lunch: Chicken salad → Lentil soup']);
    expect(planChanges(day('A'), day('A'))).toEqual([]);
  });
});
