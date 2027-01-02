import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { boilParts, counts, eatenGrams, listsMeal, mealNotes, mealSums, partRow, pickFood, readMeal, rowName } from './coachMeal';
import { parseSaid } from './describe';
import { loadAllFoods, searchFoods } from './foods';

beforeAll(async () => {
  globalThis.fetch = (async (u: string) => new Response(readFileSync(`public/data/${String(u).split('/').pop()}`))) as never;
  await loadAllFoods();
});
const LIST = '200g shrimp, 150g crab meat, one corn cob, 150g potatoes, two boiled eggs and 30g garlic butter sauce';
const read = (t: string) => readMeal(t, []);
const one = (t: string) => read(t).rows[0];

describe('a seafood boil is whatever was in it', () => {
  it.each(['with', 'containing', 'made of', 'that had', 'including'])('"%s" a list counts only the list, each part on its own', (w) => {
    const m = read(`a seafood boil ${w} ${LIST}`);
    expect(m.name).toBe('Seafood boil');
    expect(m.rows.map((r) => r.grams)).toEqual([200, 150, 105, 150, 100, 30]);
    expect(m.rows.every(counts)).toBe(true);
    expect(m.rows.some((r) => r.food?.id === 'recipe:r198')).toBe(false);
  });
  it('adds up to its parts, worked out by hand from the records', () => {
    const m = read(`a seafood boil containing ${LIST}`), t = mealSums(m.rows);
    // 200×0.99 + 150×0.83 + 105×0.86 + 150×0.93 + 100×1.55 + 30×5.94
    expect(t.kcal).toBeCloseTo(198 + 124.5 + 90.3 + 139.5 + 155 + 178.2, 0);
    expect(t.foods).toHaveLength(6);
  });
  it('says which figures are usual sizes and which come from a recipe', () => {
    const notes = mealNotes(read(`a seafood boil with ${LIST}`).rows).join(' ');
    expect(notes).toMatch(/Usual size, not weighed: .*corn.* and .*egg/i);
    expect(notes).toMatch(/Worked out from a recipe: .*garlic butter sauce/i);
  });
  it('says when a record has no figure instead of counting it as zero quietly', () => {
    const m = read('100 g potatoes'), r = m.rows[0];
    const gap = { ...r, food: { ...r.food!, per100: { ...r.food!.per100, fiber: null } } } as typeof r;
    expect(mealNotes([gap]).join(' ')).toMatch(/No fibre figure for .*potato/i);
  });
  it('on its own it asks what was in it: no fixed calorie count', () => {
    for (const t of ['a seafood boil', 'seafood boil', 'crab boil', 'a low country boil', 'my homemade seafood boil']) expect(read(t), t).toMatchObject({ pick: true, rows: [] });
  });
  it('every part to tap is a real record that counts', () => {
    const rows = boilParts().map((p) => partRow(p));
    expect(rows.every((r) => r && counts(r))).toBe(true);
    for (const n of [/shrimp/i, /snow crab/i, /lobster/i, /crawfish/i, /mussels/i, /clams/i, /squid/i, /corn/i, /potatoes/i, /sausage/i, /egg/i, /garlic butter/i, /cajun/i, /lemon butter/i, /spicy garlic/i, /oil sauce/i, /seasoning/i]) expect(rows.some((r) => n.test(rowName(r!))), String(n)).toBe(true);
  });
  it('other meals people build work the same, and ordinary dishes are left alone', () => {
    expect(read('a poke bowl with 150g rice, 100g salmon, 50g cucumber and 30g avocado')).toMatchObject({ name: 'Poke bowl', rows: [{}, {}, {}, {}] });
    const plain = read('jollof rice with chicken');
    expect(plain.name).toBeUndefined(); expect(plain.rows).toHaveLength(2);
  });
  it('a list of weighed foods is added up without "I ate"; recipes and questions about ideas are not', () => {
    expect(listsMeal(`Seafood boil containing ${LIST}`)).toBe(true);
    for (const t of ['Give me a recipe with 200g shrimp, 100g rice and 2 eggs', 'Suggest a dinner with 200 g chicken', 'How much protein is in an egg?']) expect(listsMeal(t), t).toBe(false);
  });
});

describe('the right record for each shellfish and sauce', () => {
  it.each([['crab legs', 'usda:2706344'], ['snow crab legs', 'usda:172008'], ['king crab legs', 'usda:174202'], ['dungeness crab', 'usda:172007'], ['lobster tail', 'usda:2706349'], ['crawfish', 'usda:2706348'], ['crawdads', 'usda:2706348'], ['clams', 'usda:2706342'], ['mussels', 'usda:2706350'], ['boiled squid', 'afcd:F008825'],
    ['garlic butter', 'recipe:r14722'], ['cajun butter', 'recipe:r14723'], ['lemon butter', 'usda:2710170'], ['spicy garlic sauce', 'recipe:r14724']])('%s', (q, id) => expect(searchFoods(q, { limit: 1 })[0].id).toBe(id));
  it('counts pieces by the piece', () => {
    expect(read('2 crab legs, 1 lobster tail, 10 crawfish and 12 mussels').rows.map((r) => r.grams)).toEqual([30, 100, 150, 180]);
  });
  it('asks when nothing matches for certain, and keeps the weight that was said', () => {
    const r = one('100g andouille sausage');
    expect(r.food).toBeNull(); expect(counts(r)).toBe(false); expect(r.options!.length).toBeGreaterThan(1);
    expect(pickFood(r, r.options![0]).grams).toBe(100);
  });
});

describe('shells are never counted as food', () => {
  it('a weight that could include shells asks first and isn’t counted until answered', () => {
    for (const t of ['500g crab legs', '1 lb crawfish', '300g clams', '400g lobster']) { const r = one(t); expect(r.askShell, t).toBe(true); expect(counts(r), t).toBe(false); }
  });
  it('doesn’t ask when it was said, or counted', () => {
    for (const t of ['150g crab meat', '2 crab legs', '200g shrimp', '300g crab legs in shell']) expect(one(t).askShell, t).toBeUndefined();
  });
  it.each([['300g snow crab legs with shell', 135], ['500g king crab legs in shell', 200], ['1000g crawfish with shells', 150], ['200g shrimp with shells on', 166], ['200g unpeeled prawns', 166], ['200g head-on prawns', 108], ['300g clams in their shells', 75], ['200g peeled shrimp', 200]])('%s → %i g eaten', (t, g) => {
    const r = one(t); expect(r.food, t).toBeTruthy(); expect(eatenGrams(r)).toBe(g);
  });
  it('no published share (mussels): not guessed', () => { const r = one('500g mussels in shell'); expect(counts(r)).toBe(false); expect(eatenGrams(r)).toBe(0); });
  it('"taco shells" and pasta shells are still food', () => { expect(parseSaid('2 taco shells')[0]).toMatchObject({ text: 'taco shells', qty: 2 }); expect(parseSaid('2 taco shells')[0].shell).toBeUndefined(); });
});
