import { describe, expect, it } from 'vitest';
import { allergensIn, allergensInAll, foodAllergens, foodTraces, tagAllergens, unsureIngredients } from './allergens';
import { guardFoods } from './coach';
import { fitsPrefs } from './goals';

describe('allergy guard: shellfish', () => {
  const all = ['Shellfish'];
  it('excludes shrimp, prawns, crab, lobster and crayfish', () => {
    for (const n of ['Garlic shrimp', 'Prawn curry', 'Crab cakes', 'Lobster roll', 'Egusi soup with crayfish', 'Chingri malai curry', 'Gambas al ajillo'])
      expect(allergensIn(n, all), n).toEqual(['Shellfish']);
  });
  it('detects hidden sources: shrimp paste, crayfish powder, shellfish or seafood stock, oyster sauce, crab extract', () => {
    for (const n of ['1 tbsp shrimp paste', '2 tbsp crayfish powder', '500 ml shellfish stock', 'seafood stock', '2 tbsp oyster sauce', 'crab extract', 'belacan', 'bagoong', 'XO sauce'])
      expect(allergensIn(n, all), n).toEqual(['Shellfish']);
  });
  it('splits crustaceans and molluscs', () => {
    expect(allergensIn('Shrimp fried rice', ['Crustaceans'])).toEqual(['Crustaceans']);
    expect(allergensIn('Shrimp fried rice', ['Molluscs'])).toEqual([]);
    expect(allergensIn('Fried calamari', ['Molluscs'])).toEqual(['Molluscs']);
    expect(allergensIn('Fried calamari', ['Crustaceans'])).toEqual([]);
    expect(allergensIn('Mixed seafood platter', ['Crustaceans', 'Molluscs'])).toEqual(['Crustaceans', 'Molluscs']);
  });
  it('keeps fish and shellfish separate', () => {
    expect(allergensIn('Grilled salmon', ['Shellfish'])).toEqual([]);
    expect(allergensIn('Prawn cocktail', ['Fish'])).toEqual([]);
    expect(allergensIn('Pad thai with fish sauce', ['Fish'])).toEqual(['Fish']);
    expect(allergensIn('Squid ink pasta', ['Fish'])).toEqual([]);
    expect(allergensIn('Cuttlefish stew', ['Fish'])).toEqual([]);
  });
  it('filters high-protein suggestions before they are shown', () => {
    const p = { avoid: ['Shellfish'] };
    const foods = ['Shrimp stir fry', 'Grilled chicken breast', 'Lobster tail', 'Lentil curry', 'Scallops, seared'].map((name) => ({ name, per100: { protein: 20 } as never }));
    expect(foods.filter((f) => fitsPrefs(f, p)).map((f) => f.name)).toEqual(['Grilled chicken breast', 'Lentil curry']);
  });
});

describe('allergy guard: other allergens and labels', () => {
  it('has wheat separately from gluten', () => {
    expect(allergensIn('Barley soup', ['Wheat'])).toEqual([]);
    expect(allergensIn('Barley soup', ['Gluten'])).toEqual(['Gluten']);
    expect(allergensIn('Aloo paratha', ['Wheat'])).toEqual(['Wheat']);
    expect(allergensIn('Rice flour pancakes', ['Wheat'])).toEqual(['Wheat']); // pancakes
    expect(allergensIn('Rice flour', ['Wheat'])).toEqual([]);
  });
  it('reads regional names', () => {
    expect(allergensIn('Anda bhurji', ['Eggs'])).toEqual(['Eggs']);
    expect(allergensIn('Mango lassi', ['Dairy'])).toEqual(['Dairy']);
    expect(allergensIn('Chicken maafe', ['Peanuts'])).toEqual(['Peanuts']);
    expect(allergensIn('Shutki bhorta', ['Fish'])).toEqual(['Fish']);
  });
  it('uses the pack ingredients and allergen tags, and keeps "may contain" traces separate', () => {
    const bar = { name: 'Protein bar, chocolate', source: 'off', label: { ingredients: 'Milk protein, cocoa, soy lecithin', allergens: ['milk', 'soybeans'], traces: ['peanuts', 'nuts'] } };
    expect(foodAllergens(bar, ['Dairy', 'Soy', 'Peanuts'])).toEqual(['Dairy', 'Soy']);
    expect(foodTraces(bar, ['Dairy', 'Soy', 'Peanuts'])).toEqual(['Peanuts']);
    expect(tagAllergens(['crustaceans'], ['Shellfish'])).toEqual(['Shellfish']);
    expect(tagAllergens(['molluscs'], ['Crustaceans'])).toEqual([]);
  });
  it('flags unknown ingredients instead of assuming they are safe', () => {
    const lines = ['500 g chicken thighs', '1 stock cube', '2 tbsp red curry paste', '2 tbsp tomato paste', '1 tbsp shrimp paste'];
    expect(unsureIngredients(lines, ['Shellfish'])).toEqual(['1 stock cube', '2 tbsp red curry paste']);
    expect(unsureIngredients(lines, [])).toEqual([]);
    expect(allergensInAll(lines, ['Shellfish'])).toEqual(['Shellfish']);
  });
});

describe('coach allergy guard', () => {
  it('drops suggested foods that hit the avoid list, whatever was asked', () => {
    const r = { reply: 'High-protein ideas', foods: [
      { name: 'Garlic prawns', localName: '', searchQueries: ['prawns cooked'], portionGrams: 150 },
      { name: 'Chicken breast', localName: '', searchQueries: ['chicken breast'], portionGrams: 150 },
      { name: 'Pepper soup', localName: '', searchQueries: ['pepper soup with crayfish'], portionGrams: 300 },
    ] };
    expect(guardFoods(r, { avoid: ['Shellfish'] }).foods.map((f) => f.name)).toEqual(['Chicken breast']);
    expect(guardFoods(r, { avoid: [] }).foods).toHaveLength(3);
  });
});
