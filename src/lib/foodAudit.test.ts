/** Food-system audit: the food names, kitchen states, amounts, plates and spoken meals from the QA brief, against the app's own food data. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { allFoods, loadAllFoods, searchFoods } from './foods';
import { searchInOrder } from './searchOrder';
import { MAX_GRAMS, nutrientsFor, safeGrams, sumEntries } from './nutrition';
import { understand, type VoiceCtx } from './voiceMeal';
import { unitOptions, weightUnitGrams, parseQty } from './units';
import { plateTotals } from './plates';
import type { Food, LogEntry } from './types';

beforeAll(async () => {
  vi.stubGlobal('fetch', async (u: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(`public/data/${String(u).split('/').pop()!.split('?')[0]}`, 'utf8')) }));
  await loadAllFoods();
}, 30000);
const first = (q: string) => searchInOrder(q, { limit: 5 })[0] ?? searchFoods(q, { limit: 5 })[0];
const near = (a: number, b: number, by = 0.02) => Math.abs(a - b) <= Math.max(by, Math.abs(b) * 1e-6);

describe('1.1 foods from every region are the first result', () => {
  const rows: [string, RegExp][] = [
    ['tuwo shinkafa', /tuwo/i], ['miyan kuka', /kuka/i], ['efo riro', /efo riro/i], ['jollof rice', /jollof/i], ['egusi soup', /egusi/i], ['suya', /suya/i], ['moi moi', /moi/i], ['akara', /akara/i], ['pounded yam', /pounded yam/i], ['injera', /injera/i], ['bobotie', /bobotie/i], ['tagine', /tagine/i], ['ugali', /ugali/i], ['koshari', /kosh?ari|kushari/i],
    ['sushi', /sushi/i], ['ramen', /ramen/i], ['biryani', /biryani/i], ['kimchi', /kimchi/i], ['pad thai', /pad thai/i], ['dim sum', /dim sum|dumpling|siu mai|har gow/i], ['fried rice', /fried rice/i], ['pho', /\bpho\b/i], ['nasi goreng', /nasi goreng/i], ['laksa', /laksa/i], ['adobo', /adobo/i], ['dosa', /dosa/i], ['bibimbap', /bibimbap/i],
    ['shepherds pie', /shepherd/i], ['shepherd’s pie', /shepherd/i], ['fish and chips', /fish and chips/i], ['lasagne', /lasagn/i], ['croissant', /croissant/i], ['paella', /paella/i], ['greek salad', /greek salad/i], ['pierogi', /pierogi/i], ['goulash', /goulash/i], ['moussaka', /moussaka/i], ['borscht', /borscht/i],
    ['cheeseburger', /cheeseburger/i], ['pancakes', /pancake/i], ['mac and cheese', /macaroni|mac (and|&) cheese/i], ['buffalo wings', /buffalo|wing/i], ['burrito', /burrito/i], ['clam chowder', /chowder/i], ['poutine', /poutine/i],
    ['feijoada', /feijoada/i], ['arepa', /arepa/i], ['ceviche', /ceviche/i], ['empanada', /empanada/i], ['shawarma', /shawarma/i], ['hummus', /hummus/i], ['falafel', /falafel/i], ['kebab', /kebab/i], ['tabbouleh', /tabb?ou/i], ['mansaf', /mansaf/i],
    ['jerk chicken', /jerk/i], ['ackee and saltfish', /ackee/i], ['callaloo', /callaloo/i], ['rice and peas', /rice and peas/i], ['meat pie', /meat pie/i], ['lamington', /lamington/i], ['pavlova', /pavlova/i],
  ];
  it.each(rows)('%s', (q, re) => { expect(first(q)?.name ?? 'nothing found').toMatch(re); });
});

describe('1.2 raw, cooked and cooking methods stay apart', () => {
  const pair = (a: string, b: string, ra: RegExp, rb: RegExp) => { const x = first(a), y = first(b); expect(x.name, a).toMatch(ra); expect(y.name, b).toMatch(rb); expect(x.id).not.toBe(y.id); return [x, y] as const; };
  it('raw and cooked rice', () => { const [r, c] = pair('raw rice', 'cooked rice', /raw|dry|uncooked/i, /cooked|plain/i); expect(r.per100.kcal!).toBeGreaterThan(330); expect(c.per100.kcal!).toBeLessThan(180); });
  it('raw and cooked chicken', () => { const [r, c] = pair('raw chicken breast', 'cooked chicken breast', /raw/i, /cooked|roasted|grilled|baked|boiled/i); expect(c.per100.protein).toBeGreaterThan(r.per100.protein); });
  it('grilled and fried chicken', () => { const [g, f] = pair('grilled chicken', 'fried chicken', /grill|broil/i, /fried/i); expect(f.per100.fat!).toBeGreaterThan(g.per100.fat!); });
  it('boiled and roast potatoes', () => { const [b, r] = pair('boiled potatoes', 'roast potatoes', /boil/i, /roast/i); expect(r.per100.kcal!).toBeGreaterThan(b.per100.kcal!); });
  it('raw and cooked vegetables', () => { pair('raw spinach', 'cooked spinach', /raw/i, /cooked|boiled/i); pair('raw carrots', 'boiled carrots', /raw/i, /boiled|cooked/i); });
  it('chicken with and without skin', () => { const [a, b] = pair('chicken thigh with skin', 'chicken thigh without skin', /skin/i, /meat only|skinless|without skin|skin not eaten/i); expect(a.per100.fat!).toBeGreaterThan(b.per100.fat!); });
  it('steamed, baked and fried fish', () => { pair('baked salmon', 'raw salmon', /bak|dry heat|cooked/i, /raw/i); expect(first('fried fish').name).toMatch(/fried/i); });
});

describe('1.3 the food records themselves', () => {
  it('every food has a name, calories, protein and no broken numbers', () => {
    const bad = allFoods().filter((f) => !f.name.trim() || f.per100.kcal == null || f.per100.protein == null || Object.values(f.per100).some((v) => v != null && (!Number.isFinite(v) || (v as number) < 0)) || f.per100.kcal > 905);
    expect(bad.map((f) => f.name)).toEqual([]);
  });
  it('no two foods share an id', () => { const ids = allFoods().map((f) => f.id); expect(new Set(ids).size).toBe(ids.length); });
  it('every serving size is a real weight', () => { expect(allFoods().filter((f) => f.portions?.some((p) => !(p.grams > 0) || p.grams > 6000)).map((f) => f.name)).toEqual([]); });
});

describe('2.2 what people type', () => {
  const same: [string, string][] = [['jollof', 'jollof rice'], ['chicken breasts', 'chicken breast'], ['moin moin', 'moi moi'], ['yoghurt', 'yogurt'], ['CHICKEN BREAST', 'chicken breast'], ['  chicken   breast ', 'chicken breast'], ['bannana', 'banana'], ['brocoli', 'broccoli'], ['tomatos', 'tomatoes'], ['aubergine', 'eggplant'], ['courgette', 'zucchini'], ['prawns', 'shrimp'], ['garbanzo beans', 'chickpeas'], ['eggs', 'egg'], ['courgettes', 'zucchini'], ['scallions', 'spring onion'], ['garbanzo', 'chickpeas']];
  it.each(same)('"%s" finds what "%s" finds', (a, b) => { const x = searchInOrder(a, { limit: 6 }).map((f) => f.id), y = searchInOrder(b, { limit: 6 }).map((f) => f.id); expect(x.length, a).toBeGreaterThan(0); expect(x.slice(0, 3).some((id) => y.slice(0, 3).includes(id)), `${first(a)?.name} / ${first(b)?.name}`).toBe(true); });
  it.each([['bolognese', /bologn/i], ['spaghetti bolognese', /bologn/i], ['spag bol', /bologn/i], ['pb&j', /peanut butter/i], ['chick', /chick/i], ['oj', /orange juice/i], ['bbq chicken', /barbec|bbq/i], ['black eyed peas fritters', /akara|acaraj|cowpea|black.?eyed/i]] as [string, RegExp][])('"%s"', (q, re) => { expect((searchInOrder(q, { limit: 3 }).length ? searchInOrder(q, { limit: 3 }) : searchFoods(q, { limit: 3 })).map((f) => f.name).join(' | ')).toMatch(re); });
  // Everyday names whose first result used to be a dish made with the food, or nothing at all.
  it.each([['nutella', /^chocolate hazelnut spread/i], ['bbq sauce', /^barbecue sauce/i], ['diet coke', /cola, diet/i], ['coke zero', /cola, diet/i], ['satsuma', /tangerine/i], ['candy floss', /^candy, cotton/i], ['smoked salmon', /^salmon, smoked/i], ['corned beef', /^corned beef, canned/i], ['roast beef', /^beef, roast/i], ['garlic bread', /^garlic bread/i], ['ice cream', /^ice cream, nfs/i], ['flour', /^flour, wheat/i], ['maple syrup', /^syrup, maple/i], ['halloumi', /^cheese, halloumi/i], ['marmite', /^Spread, yeast, marmite$/i], ['mince', /^beef, ground/i], ['jacket potato', /^potato, baked/i], ['brown bread', /^bread, brown/i], ['whole wheat bread', /^bread, whole wheat/i], ['wholewheat bread', /^bread, whole wheat/i], ['brinjal', /eggplant/i], ['mangetout', /mange-tout/i], ['red onion', /raw$/i], ['wild rice', /^wild rice, cooked/i], ['butter chicken', /makhani|butter chicken/i], ['protein powder', /protein powder/i], ['crisps', /^potato chips/i], ['tomato', /^tomatoes, raw/i], ['tomato sauce', /^sauce, tomato/i], ['milk powder', /^milk, cow, powder/i], ['apple cider vinegar', /^vinegar, cider/i], ['chicken stock', /broth/i], ['almond flour', /almond meal/i], ['skinless chicken thigh', /^chicken thigh, (?!fried).*skin not eaten/i], ['chicken breast with skin', /skin eaten|meat and skin/i]] as [string, RegExp][])('"%s" is the plain food', (q, re) => { expect(first(q)?.name ?? 'nothing').toMatch(re); });
  it('nonsense and empty searches find nothing and don’t break', () => { for (const q of ['', '   ', 'zxqwv kjhgf', '!!!', '🍕', 'a'.repeat(500)]) expect(() => searchInOrder(q, { limit: 5 })).not.toThrow(); expect(searchInOrder('zxqwv kjhgf', { limit: 5 })).toEqual([]); });
});

describe('4 amounts', () => {
  const f = { kcal: 200, protein: 10, carbs: 20, fat: 8, fiber: 4, iron: 2, sodium: 300, vitC: 12, zinc: 3, vitB12: 1.2, potassium: 400, satFat: 2 } as unknown as Food['per100'];
  it.each([[50, 100], [100, 200], [150, 300], [200, 400], [250, 500], [0.5, 1], [33.3, 66.6], [4000, 8000]])('%s g of a 200 kcal food is %s kcal, and every nutrient follows', (g, kcal) => {
    const n = sumEntries([{ foodId: 'x', food: { name: 'x', per100: f }, grams: g } as unknown as LogEntry]) as unknown as Record<string, number>, one = nutrientsFor(f, g);
    expect(near(n.kcal, kcal, 0.51)).toBe(true); expect(near(one.kcal!, kcal)).toBe(true);
    for (const k of Object.keys(f)) if (k !== 'kcal') expect(near(n[k], ((f as unknown as Record<string, number>)[k] * g) / 100), `${k} at ${g} g`).toBe(true);
  });
  it('weights and volumes convert', () => {
    const milk = first('whole milk'), oil = first('olive oil'), water = { name: 'Water', category: 'Beverages' } as Food;
    expect(weightUnitGrams('kg', milk)).toBe(1000); expect(weightUnitGrams('oz', milk)).toBeCloseTo(28.35, 1); expect(weightUnitGrams('lb', milk)).toBeCloseTo(453.6, 0);
    expect(weightUnitGrams('ml', milk)).toBeCloseTo(1.03, 1); expect(weightUnitGrams('ml', oil)).toBeCloseTo(0.92, 1); expect(weightUnitGrams('L', water)).toBeCloseTo(1000, -1);
  });
  it('a cup weighs what that food weighs, not one number for all', () => {
    const cup = (q: string) => unitOptions(first(q)).find((u) => /cup/i.test(u.label))?.grams;
    const all = ['cooked rice', 'raw spinach', 'whole milk', 'yogurt'].map(cup); expect(all.every((x) => x! > 0), String(all)).toBe(true); expect(new Set(all.map((x) => Math.round(x!))).size).toBe(4);
  });
  it('a slip of the finger can never save tonnes of food', () => { expect(safeGrams(99999999)).toBe(MAX_GRAMS); expect(safeGrams(-5)).toBe(0); expect(safeGrams(NaN)).toBe(0); expect(safeGrams(150)).toBe(150); });
  it('odd amounts are read safely', () => { expect(parseQty('1½')).toBe(1.5); expect(parseQty('0,5')).toBe(0.5); expect(parseQty('1/2')).toBe(0.5); for (const x of ['', 'abc', '-5', '0']) { const v = parseQty(x); expect(!(v > 0), `${x} → ${v}`).toBe(true); } });
});

describe('5 plates of many foods', () => {
  const QS = ['cooked rice', 'grilled chicken', 'boiled carrots', 'tomato sauce', 'pounded yam', 'egusi soup', 'beef stew', 'fried fish', 'spaghetti', 'cheddar', 'avocado', 'banana', 'boiled egg', 'whole milk', 'broccoli'];
  it.each([2, 5, 10, 15])('%s foods add up for every nutrient, and taking one away takes its share away', (n) => {
    const items = QS.slice(0, n).map((q, i) => ({ food: first(q), grams: 40 + i * 17 }));
    const { totals } = plateTotals(items) as unknown as { totals: Record<string, number> };
    for (const k of ['protein', 'carbs', 'fat', 'fiber', 'iron', 'calcium', 'sodium', 'potassium', 'vitC', 'zinc', 'magnesium', 'vitB12', 'folate']) { const want = items.reduce((a, i) => a + (((i.food.per100 as unknown as Record<string, number | null>)[k] ?? 0) * i.grams) / 100, 0); expect(near(totals[k] ?? 0, want, 0.05), `${k}: ${totals[k]} vs ${want}`).toBe(true); }
    const less = (plateTotals(items.slice(1)) as unknown as { totals: Record<string, number> }).totals; expect(near(totals.protein - less.protein, (items[0].food.per100.protein * items[0].grams) / 100, 0.05)).toBe(true);
  });
});

describe('7 one and a half portions of a four-portion recipe', () => {
  it('counts exactly 1.5/4 of the pot', () => {
    const pot = { kcal: 2400, protein: 160 }, weight = 1600, per100 = { kcal: (pot.kcal / weight) * 100, protein: (pot.protein / weight) * 100 } as Food['per100'];
    const n = nutrientsFor(per100, (weight / 4) * 1.5); expect(Math.round(n.kcal!)).toBe(900); expect(n.protein).toBeCloseTo(60, 5);
  });
});

describe('9 spoken meals', () => {
  const ctx: VoiceCtx = { custom: [], entries: [], cache: new Map() };
  const rows: [string, [RegExp, number?][]][] = [
    ['I ate two boiled eggs', [[/egg/i, 100]]], ['I had 150 grams of rice', [[/rice/i, 150]]], ['I ate chicken and a small bowl of vegetables', [[/chicken/i], [/veg/i]]],
    ['I had a plate of pasta with minced beef', [[/pasta|spaghetti|bologn/i]]], ['I drank 500 millilitres of milk', [[/milk/i, 515]]], ['I ate half a banana and two slices of toast', [[/banana/i, 63], [/toast|bread/i]]],
    ['I had rice, chicken, salad and a glass of orange juice', [[/rice/i], [/chicken/i], [/salad/i], [/orange juice|juice, orange/i]]],
  ];
  it.each(rows)('"%s"', (said, want) => {
    const got = understand(said, ctx); const text = got.map((l) => `${l.said.text} → ${l.food?.name} ${l.grams}`).join(' | ');
    expect(got.length, text).toBeGreaterThanOrEqual(want.length);
    for (const [re, g] of want) { const l = got.find((x) => re.test(`${x.said.text} ${x.food?.name}`)); expect(l, `${re} in ${text}`).toBeTruthy(); if (g) expect(Math.abs((l!.grams ?? 0) - g), text).toBeLessThanOrEqual(g * 0.06); }
  });
});

describe('11 a missing value is unknown, never zero', () => {
  const e = (per100: object, grams = 100) => ({ id: Math.random().toString(), foodId: 'x', food: { name: 'x', per100 }, grams, meal: 'lunch', date: '2026-01-01', loggedAt: 1 }) as unknown as LogEntry;
  it('is marked incomplete; a real zero is not', () => {
    const t = sumEntries([e({ kcal: 100, protein: 5, iron: null }), e({ kcal: 100, protein: 5, iron: 2 })]) as unknown as { iron: number; incomplete: Record<string, boolean> };
    expect(t.iron).toBe(2); expect(t.incomplete.iron).toBe(true);
    const z = sumEntries([e({ kcal: 100, protein: 5, iron: 0 })]) as unknown as { incomplete: Record<string, boolean> }; expect(z.incomplete.iron).toBe(false);
    expect((nutrientsFor({ kcal: 1, protein: 1, iron: null } as never, 50) as unknown as Record<string, unknown>).iron ?? null).toBeNull();
  });
});
