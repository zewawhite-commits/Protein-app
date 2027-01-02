import { describe, expect, it } from 'vitest';
import { allergensIn, avoidSet, foodAllergens } from './allergens';

describe('allergen checks', () => {
  it('finds allergens by name, with plurals', () => {
    expect(allergensIn('Peanut butter, smooth', ['Peanuts', 'Dairy', 'Tree nuts'])).toEqual(['Peanuts']);
    expect(allergensIn('Scrambled eggs', ['Eggs'])).toEqual(['Eggs']);
    expect(allergensIn('Mixed nuts, roasted', ['Tree nuts'])).toEqual(['Tree nuts']);
    expect(allergensIn('Suya (beef suya, kilishi)', ['Peanuts', 'Beef'])).toEqual(['Peanuts', 'Beef']);
    expect(allergensIn('Egusi soup with crayfish', ['Shellfish', 'Fish'])).toEqual(['Shellfish']);
  });
  it('avoids common false alarms', () => {
    expect(allergensIn('Eggplant, cooked', ['Eggs'])).toEqual([]);
    expect(allergensIn('Coconut milk', ['Dairy', 'Tree nuts'])).toEqual([]);
    expect(allergensIn('Butternut squash', ['Dairy', 'Tree nuts'])).toEqual([]);
    expect(allergensIn('Hamburger bun', ['Pork'])).toEqual([]);
    expect(allergensIn('Cowpeas, boiled', ['Beef'])).toEqual([]);
    expect(allergensIn('Ginger ale', ['Alcohol'])).toEqual([]);
    expect(allergensIn('Rice noodles', ['Gluten'])).toEqual([]);
    expect(allergensIn('Kale, raw', ['Alcohol'])).toEqual([]);
  });
  it('checks recipe ingredients and diet preferences', () => {
    const egusi = { name: 'Egusi soup', source: 'recipe', sourceNote: 'West African standard recipe: 100 g Melon seeds (egusi), shown as watermelon seed kernels [USDA 169407]; 20 g Shrimp, dried [USDA 1]; 250 g Beef, round [USDA 2]' };
    expect(foodAllergens(egusi, ['Shellfish', 'Beef', 'Dairy'])).toEqual(['Shellfish', 'Beef']);
    // Shown with another food's figures: only what is really in the dish counts.
    const iru = { name: 'Seasoning', source: 'recipe', sourceNote: 'Standard recipe, per 100 g cooked: 50 g Locust beans, shown as natto (soy) [USDA 172443]; 5 g Milk [USDA 1]' };
    expect(foodAllergens(iru, ['Soy', 'Milk'])).toEqual(['Milk']);
    expect(avoidSet({ avoid: ['Peanuts'], dietPrefs: ['Halal'] }).sort()).toEqual(['Alcohol', 'Peanuts', 'Pork']);
  });
});

describe('custom allergies typed by the person', () => {
  it('matches the typed food and its plural, and keeps built-in rules working', async () => {
    const { allergensIn, avoidSet } = await import('./allergens');
    expect(avoidSet({ avoid: ['Mango', 'Peanuts'] })).toEqual(['Mango', 'Peanuts']);
    expect(allergensIn('Mangoes, raw', ['Mango'])).toEqual(['Mango']);
    expect(allergensIn('Okra soup', ['Okra'])).toEqual(['Okra']);
    expect(allergensIn('Rice, white', ['Okra'])).toEqual([]);
  });
});

describe('names found missing in the food audit', () => {
  it.each([['Buttermilk pancakes', 'Dairy'], ['Chicken in buttermilk', 'Dairy'], ['Crème fraîche', 'Dairy'], ['Mango lassi', 'Dairy'], ['Skyr', 'Dairy'], ['sodium caseinate', 'Dairy'], ['Soybeans, boiled', 'Soy'], ['Roasted soyabean', 'Soy'], ['Hollandaise sauce', 'Eggs'], ['Hoisin sauce', 'Soy']])('%s has %s', (text, a) => expect(allergensIn(text, [a])).toEqual([a]));
  it.each([['Soybean oil', 'Soy'], ['Oil, vegetable, soybean, refined', 'Soy'], ['Coconut milk', 'Dairy'], ['Until tender', 'Sesame'], ['Peanut butter', 'Dairy']])('%s has no %s', (text, a) => expect(allergensIn(text, [a])).toEqual([]));
});
