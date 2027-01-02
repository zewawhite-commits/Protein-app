import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { foodById, loadAllFoods, searchFoods, splitName } from './foods';
import { ingredientParts } from './dishParts';
import { noteItems, realNames, standInFor, standInNote } from './recordTags';
import { standardRecipe } from './recipe';
import { fitsDiet } from './goals';

/* The West African table allows non-commercial use only, so nothing of it may come back (scripts/replace-west-africa.py). */
const file = (f: string) => JSON.parse(readFileSync(`public/data/${f}.json`, 'utf8'));
const main = file('foods'), more = file('foods-more');
type Row = [string, string, number, string, number, number, number, number, number, unknown, string, unknown, string?];
const rows = [...main.foods, ...more.foods] as Row[];

beforeAll(async () => {
  (globalThis as { fetch: unknown }).fetch = async (u: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(`public/data/${String(u).split('/').pop()!.split('?')[0]}`, 'utf8')) });
  await loadAllFoods();
}, 30_000);

describe('food records are free to use in a paid app', () => {
  it('has no record, tag, credit or nutrient row from the old table', () => {
    expect(rows.filter((r) => r[10] === 'w' || /\[FAO /.test(r[12] ?? ''))).toEqual([]);
    expect(Object.keys(main.sources).sort()).toEqual(['a', 'd', 'f', 'n', 'r', 's', 'u']);
    expect(JSON.stringify(main.sources)).not.toMatch(/FAO|INFOODS/);
    expect(Object.keys(file('nutrient-details').rows).filter((k) => k.startsWith('wafct:'))).toEqual([]);
    for (const p of ['Legal', 'Settings', 'Landing']) expect(readFileSync(`src/pages/${p}.tsx`, 'utf8')).not.toMatch(/FAO\/INFOODS|WAFCT/);
  });
  it('every ingredient of every dish opens a real record', () => {
    const bad = rows.filter((r) => r[10] === 'r').flatMap((r) => noteItems((r[12] ?? '').replace(/^[^:]*:/, '')).filter((i) => !foodById(i.id)).map((i) => `${r[1]}: ${i.id}`));
    expect(bad).toEqual([]);
  });
  it('foods logged from the old table still open', () => {
    const gone = Object.entries(main.redirects as Record<string, string>).filter(([k]) => k.startsWith('w:'));
    expect(gone.length).toBeGreaterThan(300);
    expect(gone.filter(([k]) => !foodById(k.replace('w:', 'wafct:'))).map(([k]) => k)).toEqual([]);
  });
});

describe('ingredients shown with another food’s figures', () => {
  const pondu = () => rows.find((r) => r[10] === 'r' && /^Pondu/.test(r[1]))!;
  it('say so in the dish’s ingredient list, and are called by their real name', () => {
    expect(pondu()[12]).toMatch(/Cassava leaves, shown as /);
    const f = foodById(`recipe:${pondu()[0]}`)!;
    expect(standInNote(f.sourceNote)).toBe('We have no official figures for cassava leaves, so the closest food is used: drumstick leaves.');
    expect(standInNote('Standard recipe, per 10 g cooked: 5 g Rice [USDA 1]')).toBeNull();
    expect(ingredientParts(f, 200)!.map((p) => p.name)).toContain('Cassava leaves');
    expect(standardRecipe(f.sourceNote)!.items.some((i) => standInFor(i.name) === 'Cassava leaves')).toBe(true);
    expect(realNames('5 g Cassava leaves, shown as drumstick leaves [USDA 1]; 2 g Salt [USDA 2]')).toBe('5 g Cassava leaves [USDA 1]; 2 g Salt [USDA 2]');
  });
  it('don’t change who can eat the dish', () => {
    expect(fitsDiet({ name: 'Snack', source: 'recipe', sourceNote: 'Standard recipe, per 100 g cooked: 50 g Seeds, shown as dried fish [USDA 1]' } as never, 'vegan')).toBe(true);
  });
});

describe('African foods are still found', () => {
  it.each([['gari', /gari/i], ['fonio', /fonio/i], ['kenkey', /kenkey/i], ['yam flour', /yam flour/i], ['plantain flour', /plantain flour/i], ['egusi soup', /egusi/i], ['jollof rice', /jollof/i], ['fufu', /fufu/i],
    ['injera', /injera/i], ['ugali', /ugali/i], ['moi moi', /moi moi/i], ['waakye', /waakye/i], ['ndole', /ndol/i], ['garden eggs', /eggplant|aubergine|garden egg/i], ['bell pepper', /pepper/i]])('%s', (q, want) => {
    expect(splitName(searchFoods(q, { limit: 5 })[0]?.name ?? '').title + searchFoods(q, { limit: 5 })[0]?.name).toMatch(want);
  });
});
