import { describe, expect, it } from 'vitest';
import { toCard, toFull, listRecipes } from '../../api/_lib/recipeDb';
import { scaleLine } from '@/components/CookBook';

const row = {
  name: 'Lemon chicken with rice', meal: 'dinner', source: 'recipe:nutivili', source_id: '42', kcal_100g: '150', protein_100g: '12.5',
  serving_size_g: '400', image_url: null, is_plus: 'f', prep_minutes: '35', servings: '2', carbs_100g: '14', fat_100g: '4', fiber_100g: '1',
  ingredients: '[{"text":"300 g chicken breast","grams":300},{"text":"1½ tbsp olive oil","grams":20}]',
  instructions: '[{"text":"Cook the chicken for 6 minutes.","minutes":6,"heat":"medium-high"},"Serve."]',
  total_weight_g: '800', source_url: null, nutrition_note: 'Worked out from USDA values.', difficulty: '2', image_credit: null,
};

describe('recipes from the database', () => {
  it('builds a card with per-serving calories and protein', () => {
    expect(toCard(row)).toEqual({ id: 'nutivili:42', name: 'Lemon chicken with rice', meal: 'dinner', minutes: 35, servings: 2, kcal: 600, protein: 50, image: null, plus: false, source: 'nutivili' });
    expect(toCard({ ...row, source: 'usda' })).toBeNull();
  });

  it('reads steps with time and heat, and plain-text steps', () => {
    const r = toFull(row)!;
    expect(r.steps).toEqual([{ text: 'Cook the chicken for 6 minutes.', minutes: 6, heat: 'medium-high' }, { text: 'Serve.' }]);
    expect(r.ingredients[1]).toEqual({ text: '1½ tbsp olive oil', grams: 20 });
    expect(r.per100.carbs).toBe(14);
  });

  it('only searches our own and Wikibooks recipes, with safe parameters', async () => {
    let sql = ''; let params: unknown[] = [];
    const out = await listRecipes("salmon'; drop", 'dinner', 1, 20, async (t, p) => { sql = t; params = p; return [row]; });
    expect(out?.recipes).toHaveLength(1);
    expect(params[0]).toEqual(['recipe:nutivili', 'recipe:wikibooks']);
    expect(sql).not.toContain('salmon');
    expect(await listRecipes('', 'dinner', 1, 20, null)).toBeNull();
    await listRecipes('', '', 1, 20, async (t) => { sql = t; return []; }, 'vegetarian');
    expect(sql).toMatch(/ingredients::text !~\* '\\m\(chicken\|/);
    await listRecipes('', '', 1, 20, async (t) => { sql = t; return []; }, "x'; drop");
    expect(sql).not.toContain('drop');
  });
});

describe('scaling amounts with servings', () => {
  it('scales grams, spoons and fractions', () => {
    expect(scaleLine('300 g chicken breast', 2)).toBe('600 g chicken breast');
    expect(scaleLine('1½ tbsp olive oil', 2)).toBe('3 tbsp olive oil');
    expect(scaleLine('1 tsp cumin', 0.5)).toBe('½ tsp cumin');
    expect(scaleLine('2 eggs', 1.5)).toBe('3 eggs');
    expect(scaleLine('a pinch of salt', 3)).toBe('a pinch of salt');
    expect(scaleLine('4 tsp tomato paste', 1.5)).toBe('2 tbsp tomato paste');
    expect(scaleLine('1¼ tsp paprika', 3)).toBe('1¼ tbsp paprika');
    expect(scaleLine('4 tsp curry powder', 1)).toBe('4 tsp curry powder');
    expect(scaleLine('200 g onion, finely chopped', 0.5)).toBe('100 g onion, finely chopped');
  });
});
