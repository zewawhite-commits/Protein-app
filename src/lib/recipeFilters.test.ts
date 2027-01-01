import { describe, expect, it } from 'vitest';
import { countRecipes, listRecipes, readFilters, toCard } from '../../api/_lib/recipeDb';
import { allergensIn } from './allergens';
import { fitsDiet } from './goals';
import { NO_FILTERS, cuisinePattern, dietFilter, filterQuery, fitsNutrition } from './recipeFilters';
import { safetyNotes, swapsFor, timeSplit } from './recipeFacts';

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
    const f = { ...NO_FILTERS, meal: 'dinner', nutrition: ['high_protein', 'low_carb'], kcal: '400', time: '30', level: 'easy', diet: 'vegan', without: ['Gluten', 'Soy'], sort: 'protein' };
    expect(readFilters(filterQuery(f))).toEqual(f);
    expect(filterQuery(NO_FILTERS).toString()).toBe('');
    // The person's own avoid list joins what they picked, once each.
    expect(filterQuery({ ...NO_FILTERS, without: ['Soy'] }, ['Soy', 'Mango']).get('without')).toBe('Mango,Soy');
  });
  it('ignores anything it does not know', () => {
    const f = readFilters(new URLSearchParams("nutrition=high_protein,x;drop&kcal=1 OR 1&time=9&diet=all&sort=id;--&without=Soy,a'); drop table foods"));
    expect(f).toEqual({ ...NO_FILTERS, nutrition: ['high_protein'], without: ['Soy'] });
  });
  it('asks for a difficulty, and shows it on the recipe', async () => {
    let sql = '', params: unknown[] = [];
    await listRecipes('', { ...NO_FILTERS, level: 'hard' }, 1, 20, async (t, p) => { sql = t; params = p; return []; });
    expect(sql).toContain('d.difficulty IS NULL THEN NULL'); expect(params).toContain('hard');
    expect(readFilters(new URLSearchParams("level=hard'--")).level).toBe('');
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
    expect(inner).toMatch(/ORDER BY .*kcal_100g .* ASC/s);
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

describe('what a recipe really is', () => {
  const dish = (name: string, ...i: string[]) => ({ name, source: 'recipe', recipe: { ingredients: i.map((n) => ({ name: n })) } });
  it('knows steak is meat, unless it is a fish or a vegetable one', () => {
    for (const n of ['200 g sirloin steak', '200 g flank steak', 'skirt steak', 'beef brisket', 'pork spare ribs']) for (const d of ['vegetarian', 'pescatarian', 'vegan'] as const) expect(fitsDiet(dish('Bowl', n, 'rice'), d), `${n} ${d}`).toBe(false);
    expect(fitsDiet(dish('Steak Salad with Kale', 'kale'), 'vegetarian')).toBe(false);
    for (const n of ['2 tuna steaks', 'salmon steak', 'cod steak']) { expect(fitsDiet(dish('Bowl', n), 'pescatarian'), n).toBe(true); expect(fitsDiet(dish('Bowl', n), 'vegetarian'), n).toBe(false); }
    for (const n of ['cauliflower steaks', 'tofu steak', 'steak seasoning', 'steak fries']) expect(fitsDiet(dish('Bowl', n), 'vegan'), n).toBe(true);
    expect(fitsDiet(dish('Toast', '30 g grated cheddar'), 'vegan')).toBe(false);
  });
  it('calls a whole cake a whole recipe, not one serving', () => {
    const cake = { source: 'recipe:wikibooks', source_id: '2906', name: 'Waffle cake', serving_size_g: '1317', servings: '1', kcal_100g: '403.8', protein_100g: '6' };
    expect(toCard(cake)).toMatchObject({ whole: true, servings: null, kcal: 5318 });
    expect(toCard({ ...cake, serving_size_g: '330' })).toMatchObject({ servings: 1 });
    expect(toCard({ ...cake, serving_size_g: '330' })).not.toHaveProperty('whole');
  });
  it('sends no parameter the count does not use', async () => {
    let sql = '', n = 0;
    for (const f of [{}, { diet: 'vegan' }, { sort: 'kcal' }]) {
      await countRecipes('chicken soup', f, async (t, p) => { sql = t; n = p.length; return [{ n: '1' }]; });
      for (let i = 1; i <= n; i++) expect(sql.split(/[^$\d]/), `$${i}`).toContain(`$${i}`);
    }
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

describe('cuisine and cooking time', () => {
  const ok = (k: string, name: string) => new RegExp(cuisinePattern(k), 'i').test(name);
  it('goes by the dish, never by one ingredient', () => {
    expect(ok('mediterranean', 'Strawberry Greek Yogurt Bowl')).toBe(false); expect(ok('mediterranean', 'Greek Salad')).toBe(true);
    expect(ok('japanese', 'Tuna Salad with Edamame')).toBe(false); expect(ok('japanese', 'Teriyaki-Style Salmon with Rice')).toBe(true);
    expect(ok('italian', 'Tomato Basil Tuna Linguine')).toBe(true); expect(ok('african', 'Water Ice')).toBe(false); expect(ok('african', 'Atkilt Wat')).toBe(true);
  });
  it('asks the database with the word list as a parameter', async () => {
    let sql = '', params: unknown[] = [];
    await listRecipes('', { cuisine: 'mexican', cook: '0' }, 1, 20, async (t, p) => { sql = t; params = p; return []; });
    expect(params.some((x) => String(x).includes('quesadillas'))).toBe(true); expect(sql).toMatch(/NOT EXISTS .*heat/s); expect(sql).not.toMatch(/\\b/);
    expect(readFilters(new URLSearchParams("cuisine=mexican'--&cook=7"))).toMatchObject({ cuisine: '', cook: '' });
  });
  it('splits the time only when the steps allow it', () => {
    expect(timeSplit([{ text: 'Chop the onion.' }, { text: 'Simmer for 20 minutes.', minutes: 20 }], 35)).toEqual({ prep: 15, cook: 20 });
    expect(timeSplit([{ text: 'Chill for 60 minutes.', minutes: 60 }, { text: 'Bake.', minutes: 25, oven_c: 180 }], 100)).toEqual({ prep: 75, cook: 25 });
    expect(timeSplit([{ text: 'Fill the bread and cut in half.' }], 10)).toEqual({ prep: 10, cook: 0 });
    expect(timeSplit([{ text: 'Fry the egg.' }], 10)).toBeNull(); expect(timeSplit([{ text: 'Simmer', minutes: 50 }], 45)).toBeNull(); expect(timeSplit([], null)).toBeNull();
  });
});
describe('safety and swaps', () => {
  it('gives the official temperature for what is in the dish', () => {
    expect(safetyNotes(['500 g chicken thighs']).join()).toMatch(/74°C/); expect(safetyNotes(['500 g minced beef']).join()).toMatch(/71°C/); expect(safetyNotes(['500 g minced beef']).join()).not.toMatch(/63°C/);
    expect(safetyNotes(['2 sirloin steaks', '200 g cooked rice'])).toHaveLength(2);
    expect(safetyNotes(['200 ml chicken stock', '1 eggplant', '1 tbsp fish sauce', '100 g rice noodles', '1 cauliflower steak'])).toEqual([]);
  });
  it('never suggests what someone avoids or does not eat', () => {
    expect(swapsFor('200 g chicken breast', 'vegan', [])).toEqual(['Firm tofu', 'Chickpeas']);
    expect(swapsFor('2 tbsp peanut butter', 'all', ['Tree nuts', 'Sesame'])).toEqual(['Sunflower seed butter']);
    expect(swapsFor('1 tbsp butter', 'all', ['Dairy']).join()).toMatch(/Olive oil/); expect(swapsFor('400 g butternut squash', 'all', [])[0]).toBe('Sweet potato');
    expect(swapsFor('250 ml milk', 'vegan', ['Soy'])).toEqual(['Oat milk']); expect(swapsFor('a pinch of salt', 'all', [])).toEqual([]);
  });
});
