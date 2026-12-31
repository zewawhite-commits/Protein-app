import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { toCard, toFull, listRecipes, EXTRA } from '../../api/_lib/recipeDb';
import { editableRecipe, scaleLine } from '@/components/CookBook';
import { EXTRA_KEYS } from '@/lib/nutrients';
import { recipePer100 } from '@/lib/recipeMath';
import { sumEntries } from '@/lib/nutrition';
import type { LogEntry } from '@/lib/types';

const row = {
  name: 'Lemon chicken with rice', meal: 'dinner', source: 'recipe:nutivili', source_id: '42', kcal_100g: '150', protein_100g: '12.5',
  serving_size_g: '400', image_url: null, is_plus: 'f', prep_minutes: '35', servings: '2', carbs_100g: '14', fat_100g: '4', fiber_100g: '1',
  ingredients: '[{"text":"300 g chicken breast","grams":300},{"text":"1½ tbsp olive oil","grams":20}]',
  instructions: '[{"text":"Cook the chicken for 6 minutes.","minutes":6,"heat":"medium-high"},"Serve."]',
  total_weight_g: '800', source_url: null, nutrition_note: 'Worked out from USDA values.', difficulty: '2', image_credit: null,
};

describe('recipes from the database', () => {
  it('builds a card with per-serving calories and protein', () => {
    expect(toCard(row)).toEqual({ id: 'nutivili:42', name: 'Lemon chicken with rice', meal: 'dinner', minutes: 35, servings: 2, kcal: 600, protein: 50, carbs: 56, fiber: 4, image: null, plus: false, source: 'nutivili' });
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
    const out = await listRecipes("salmon'; drop", { meal: 'dinner' }, 1, 20, async (t, p) => { sql = t; params = p; return [row]; });
    expect(out?.recipes).toHaveLength(1);
    expect(params[0]).toEqual(['recipe:nutivili', 'recipe:wikibooks']);
    expect(sql).not.toContain('salmon');
    expect(await listRecipes('', { meal: 'dinner' }, 1, 20, null)).toBeNull();
    // Word lists and typed-in words travel as parameters, never inside the query text.
    await listRecipes('', { diet: 'vegetarian', without: ['mango'] }, 1, 20, async (t, p) => { sql = t; params = p; return []; });
    expect(sql).not.toMatch(/chicken|mango/);
    expect(params.join(' ')).toMatch(/chicken.*mango/s);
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

describe('full nutrition and changing ingredient amounts', () => {
  const more = (iron: number, sodium: number) => EXTRA.map((k) => (k === 'iron' ? iron : k === 'sodium' ? sodium : null));
  const full = {
    ...row,
    ingredients: JSON.stringify([
      { text: '300 g chicken breast', grams: 300, food: 'Chicken breast', per100: { kcal: 120, protein: 22.5, carbs: 0, fat: 2.6, fiber: 0 }, more: more(0.4, 45) },
      { text: '200 g spinach', grams: 200, food: 'Spinach', per100: { kcal: 23, protein: 2.9, carbs: 3.6, fat: 0.4, fiber: 2.2 }, more: more(2.7, 79) },
    ]),
    nutrients: JSON.stringify({ iron: 1.32, sodium: 58.6, made_up: 5 }),
    total_weight_g: '500', serving_size_g: '250',
  };

  it('keeps the app and the importer on the same nutrient list', () => {
    const py = readFileSync('pipeline/etl_worldwide.py', 'utf8');
    const block = /EXTRA_NUTR = \{([^}]*)\}/.exec(py)![1];
    expect([...block.matchAll(/'(\w+)'/g)].map((m) => m[1])).toEqual([...EXTRA]);
    for (const k of EXTRA) expect(EXTRA_KEYS as readonly string[]).toContain(k);
  });

  it('reads the dish nutrients and each ingredient’s values', () => {
    const r = toFull(full)!;
    expect(r.per100.iron).toBe(1.32);
    expect(r.per100.sodium).toBe(58.6);
    expect(r.per100).not.toHaveProperty('made_up');
    expect(r.ingredients[1].per100).toMatchObject({ kcal: 23, iron: 2.7, sodium: 79, vitC: null });
  });

  it('recounts calories, protein and iron when an amount changes, without touching the recipe', () => {
    const r = toFull(full)!;
    const def = editableRecipe(r as never)!;
    expect(def.ingredients.map((i) => i.grams)).toEqual([300, 200]);
    const asWritten = recipePer100(def.ingredients, def.cookedGrams);
    expect(asWritten.kcal).toBeCloseTo((120 * 3 + 23 * 2) / 5, 1);
    expect(asWritten.iron).toBeCloseTo((0.4 * 3 + 2.7 * 2) / 5, 2);
    const more = recipePer100(def.ingredients.map((i, n) => (n === 1 ? { ...i, grams: 400 } : i)), 700);
    expect(more.kcal).toBeCloseTo((120 * 3 + 23 * 4) / 7, 1);
    expect(more.iron).toBeCloseTo((0.4 * 3 + 2.7 * 4) / 7, 2);
    expect(toFull(full)!.ingredients[1].grams).toBe(200);
  });

  it('offers no amount changes when the ingredients have no values', () => {
    expect(editableRecipe(toFull(row)! as never)).toBeUndefined();
  });
});

describe('a logged recipe counts in the day', () => {
  it('adds its calories, protein, iron and sodium to the day totals, and a planned one does not count yet', () => {
    const per100 = { kcal: 160, protein: 9, carbs: 13, fat: 9, fiber: 3, iron: 2, sodium: 150, vitC: 9.6 };
    const entry = (grams: number, planned = false) => ({ id: String(grams), date: '2026-12-05', loggedAt: 1, meal: 'other', foodId: 'cook:nutivili:1', food: { name: 'Tofu wrap', state: 'na', per100, source: 'recipe' }, grams, ...(planned ? { planned } : {}) }) as unknown as LogEntry;
    const t = sumEntries([entry(250), entry(100, true)]);
    expect(t.kcal).toBe(400);
    expect(t.protein).toBeCloseTo(22.5);
    expect(t.iron).toBeCloseTo(5);
    expect(t.sodium).toBeCloseTo(375);
    expect(t.vitC).toBeCloseTo(24);
  });
});
