import { describe, expect, it } from 'vitest';
import { avoidedExercises, restExercise, restedUntil } from './avoidExercises';
import { countryNames, soldInText } from './soldIn';
import { fillIn } from './productDetails';
import { foodAllergens } from './allergens';
import type { Food } from './types';

describe('resting an exercise', () => {
  const s = { avoidExercises: ['Burpee'], restExercises: { 'Back squat': '2027-01-16', Plank: '2027-01-02' } };
  it('is left out until its day, then comes back by itself', () => {
    expect(avoidedExercises(s, '2027-01-02')).toEqual(['Burpee', 'Back squat']);
    expect(avoidedExercises(s, '2027-01-16')).toEqual(['Burpee']);
    expect(restedUntil(s, 'Plank', '2027-01-02')).toBeNull();
  });
  it('adds and removes one without touching the others, and clears old ones', () => {
    expect(restExercise(s, 'Lunge', '2027-01-20', '2027-01-02')).toEqual({ 'Back squat': '2027-01-16', Lunge: '2027-01-20' });
    expect(restExercise(s, 'Back squat', null, '2027-01-02')).toEqual({});
  });
});

describe('sold in', () => {
  it('reads country tags and puts the person’s own country first', () => {
    const n = countryNames(['en:france', 'en:germany', 'en:hungary', 'en:morocco', 'en:trinidad-and-tobago', 'en:world', 'xx']);
    expect(n).toEqual(['France', 'Germany', 'Hungary', 'Morocco', 'Trinidad and Tobago']);
    expect(soldInText(n, 'morocco')).toBe('Morocco, France, Germany and 2 more');
    expect(soldInText(['France'])).toBe('France');
    expect(countryNames('France')).toEqual([]);
  });
});

describe('allergens from a scanned label', () => {
  const f = (kcal: number, label?: Food['label']) => ({ id: 'off:5000159407236', ref: '5000159407236', name: 'Snack bar', category: '', state: 'na', source: 'off', portions: [], per100: { kcal, protein: 5, carbs: 60, fat: 20 }, label }) as unknown as Food;
  it('are carried over even when the numbers differ, and when our copy already has ingredients', () => {
    const far = fillIn(f(450), f(200, { ingredients: 'x', allergens: ['peanuts'] }));
    expect(far.per100.kcal).toBe(450); expect(foodAllergens(far, ['Peanuts'])).toEqual(['Peanuts']);
    const near = fillIn(f(450, { ingredients: 'sucre, arachides' }), f(450, { ingredients: 'y', allergens: ['peanuts'] }));
    expect(near.label).toEqual({ ingredients: 'sucre, arachides', allergens: ['peanuts'] });
  });
});
