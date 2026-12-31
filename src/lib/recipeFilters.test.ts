import { describe, expect, it } from 'vitest';
import { countRecipes, listRecipes, readFilters, toCard } from '../../api/_lib/recipeDb';
import { allergensIn } from './allergens';
import { NO_FILTERS, dietFilter, filterQuery, fitsNutrition } from './recipeFilters';

describe('recipe filters', () => {
  it('judges one serving', () => {
    const s = { kcal: 390, protein: 25, carbs: 20, fat: 11, fiber: 8, iron: 4.4 };
    expect(fitsNutrition(s, ['high_protein', 'low_carb', 'high_fibre'], '400')).toBe(true);
    expect(fitsNutrition(s, ['low_fat'])).toBe(false);
    expect(fitsNutrition(s, ['high_iron'])).toBe(false);
    expect(fitsNutrition(s, [], '300')).toBe(false);
    expect(fitsNutrition({ ...s, protein: 24.9 }, ['high_protein'])).toBe(false);
  });
  it('never counts a missing number as low or high', () => {
    for (const n of ['high_protein', 'low_carb', 'high_fibre', 'low_fat', 'high_iron']) expect(fitsNutrition({}, [n])).toBe(false);
    expect(fitsNutrition({ protein: 40 }, [], '400')).toBe(false);
    expect(fitsNutrition({}, [])).toBe(true);
  });
  it('travels to the service and back unchanged', () => {
    const f = { ...NO_FILTERS, meal: 'dinner', nutrition: ['high_protein', 'low_carb'], kcal: '400', time: '30', diet: 'vegan', without: ['Gluten', 'Soy'], sort: 'protein' };
    expect(readFilters(filterQuery(f))).toEqual(f);
    expect(filterQuery(NO_FILTERS).toString()).toBe('');
    // The person's own avoid list joins what they picked, once each.
    expect(filterQuery({ ...NO_FILTERS, without: ['Soy'] }, ['Soy', 'Mango']).get('without')).toBe('Mango,Soy');
  });
  it('ignores anything it does not know', () => {
    const f = readFilters(new URLSearchParams("nutrition=high_protein,x;drop&kcal=1 OR 1&time=9&diet=all&sort=id;--&without=Soy,a'); drop table foods"));
    expect(f).toEqual({ ...NO_FILTERS, nutrition: ['high_protein'], without: ['Soy'] });
  });
  it('still answers older copies of the app', () => {
    expect(readFilters(new URLSearchParams('collection=low_calorie')).kcal).toBe('400');
    expect(readFilters(new URLSearchParams('collection=vegetarian')).diet).toBe('vegetarian');
  });
  it('starts from the way someone eats', () => {
    expect(dietFilter('plant-based')).toBe('vegan');
    expect(dietFilter('all')).toBe('');
    expect(dietFilter('pescatarian')).toBe('pescatarian');
  });
  it('reads ingredient lists last, in the asked order, so a filtered sort stays quick', async () => {
    let sql = '';
    await listRecipes('', { diet: 'vegan', sort: 'kcal', nutrition: ['high_protein'] }, 1, 20, async (t) => { sql = t; return []; });
    const [inner, outer] = sql.split('OFFSET 0) s ');
    expect(inner).toMatch(/protein_100g .* >= 25/s);
    expect(inner).toMatch(/ORDER BY \(f\.kcal_100g/);
    expect(inner).not.toMatch(/jsonb_array_elements/);
    expect(outer).toMatch(/!~\*/);
    expect(await countRecipes('', {}, async () => [{ n: '48' }])).toBe(48);
  });
  it('says when fibre is a minimum', () => {
    const row = { source: 'recipe:nutivili', source_id: '1', name: 'Tofu curry', serving_size_g: '400', kcal_100g: '100', protein_100g: '6', carbs_100g: '5', fiber_100g: null, fibre_min: '8.66' };
    expect(toCard(row)).toMatchObject({ carbs: 20, fiber: 8.7, fiberMin: true });
    expect(toCard({ ...row, fiber_100g: '3' })).toMatchObject({ fiber: 12 });
    expect(toCard({ ...row, fiber_100g: '3' })).not.toHaveProperty('fiberMin');
    expect(toCard({ ...row, fibre_min: null })!.fiber).toBeNull();
  });
});

describe('allergy words', () => {
  it('does not call seed and nut butters dairy, or coconut a tree nut', () => {
    for (const n of ['Seeds, sesame butter, tahini', 'Nuts, almond butter, plain', 'almond butter']) expect(allergensIn(n, ['Dairy'])).toEqual([]);
    expect(allergensIn('Nuts, coconut milk, canned', ['Tree nuts'])).toEqual([]);
    expect(allergensIn('almond butter', ['Tree nuts'])).toEqual(['Tree nuts']);
    expect(allergensIn('Butter, salted', ['Dairy'])).toEqual(['Dairy']);
    expect(allergensIn('coconut cake with butter', ['Dairy'])).toEqual(['Dairy']);
  });
});
