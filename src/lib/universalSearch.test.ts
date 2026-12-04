import { describe, expect, it } from 'vitest';
import { parseSearch } from './universalSearch';

describe('universal search understands what people want', () => {
  it('plain foods stay plain searches', () => {
    expect(parseSearch('Jollof rice')).toEqual({ query: 'jollof rice' });
    expect(parseSearch('chicken breast').query).toBe('chicken breast');
  });
  it('keeps amounts', () => {
    const p = parseSearch('100g boiled rice');
    expect(p.query).toMatch(/boiled rice/);
    expect(p.amount).toEqual({ qty: 100, unit: 'g' });
  });
  it('turns commands into actions that still need confirming', () => {
    expect(parseSearch('Log two boiled eggs').action).toEqual({ kind: 'log', text: 'two boiled eggs' });
    expect(parseSearch('Log two boiled eggs').amount?.qty).toBe(2);
    expect(parseSearch('Add tomatoes to my grocery list').action).toEqual({ kind: 'grocery', item: 'tomatoes' });
    expect(parseSearch('add tomatoes to shopping').action).toEqual({ kind: 'grocery', item: 'tomatoes' });
    expect(parseSearch('Show my protein intake today').action).toEqual({ kind: 'totals', when: 'today' });
    expect(parseSearch('How much protein today?').action?.kind).toBe('totals');
    expect(parseSearch("Open yesterday's diary").action).toEqual({ kind: 'diary', when: 'yesterday' });
    expect(parseSearch('my breakfast yesterday').action).toEqual({ kind: 'diary', when: 'yesterday', meal: 'breakfast' });
    expect(parseSearch('Show my progress').action).toMatchObject({ kind: 'nav', to: '/insights' });
    expect(parseSearch('Create a meal plan').action).toMatchObject({ kind: 'nav', label: 'Meal planner' });
    expect(parseSearch('Find meals using ingredients in my pantry').action).toEqual({ kind: 'pantry' });
    expect(parseSearch('I have rice and eggs').action).toEqual({ kind: 'have', items: ['rice', 'eggs'] });
    expect(parseSearch('Ingredients for chicken soup').action).toEqual({ kind: 'ingredientsFor', dish: 'chicken soup' });
  });
  it('reads recipe wishes', () => {
    expect(parseSearch('High protein breakfast')).toMatchObject({ query: '', recipe: { type: 'Breakfast', highProtein: true } });
    expect(parseSearch('Low calorie lunch')).toMatchObject({ recipe: { type: 'Mains', lowCal: true } });
    expect(parseSearch('Find a 500-calorie dinner').recipe).toMatchObject({ type: 'Mains', maxKcal: 500 });
    expect(parseSearch('find me a high-protein Nigerian breakfast')).toMatchObject({ query: 'nigerian', recipe: { highProtein: true, type: 'Breakfast' } });
  });
  it('questions about a food search that food', () => {
    expect(parseSearch('How many calories in suya?').query).toBe('suya');
    expect(parseSearch('my chicken recipes')).toMatchObject({ query: 'chicken', mine: true });
  });
});
