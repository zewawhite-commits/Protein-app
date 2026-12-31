import { beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadAllFoods } from './foods';
import { mealSaid, numbers } from './spokenText';
import { amountText, answer, bestHeard, joinHeard, listenLang, nextAsk, reread, step, understand, type VoiceCtx, type VoiceLine } from './voiceMeal';

const ctx: VoiceCtx = { custom: [], entries: [], cache: new Map() };
beforeAll(async () => {
  vi.stubGlobal('fetch', async (u: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(`public/data/${String(u).split('/').pop()!.split('?')[0]}`, 'utf8')) }));
  await loadAllFoods();
}, 30000);
const hear = (s: string) => understand(s, ctx);
const brief = (ls: VoiceLine[]) => ls.map((l) => [l.said.text, l.grams]);
/** Answer each question in turn; stops when nothing is left to ask. */
const talk = (s: string, ...answers: string[]) => { let ls = hear(s); const asked: string[] = []; for (const a of answers) { const q = nextAsk(ls, ctx)!; asked.push(q.text); ls = answer(ls, q, a, ctx).lines; } return { ls, asked, next: nextAsk(ls, ctx) }; };

describe('numbers people say', () => {
  it.each([
    ['one and a half cups', '1.5 cups'], ['two hundred and fifty grams', '250 grams'], ['a hundred grams', '100 grams'], ['half a cup', '0.5 cup'], ['three quarters of a cup', '0.75 cup'],
    ['one point five cups', '1.5 cups'], ['half a dozen', '6'], ['a dozen', '12'], ['1 1/2 cups', '1.5 cups'], ['2½ slices', '2.5 slices'], ['twenty five grams', '25 grams'], ['a couple of eggs', '2 eggs'],
  ])('"%s" is %s', (said, is) => expect(numbers(said)).toBe(is));
});

describe('a kind of food said on its own', () => {
  const names = (s: string, c: VoiceCtx) => { const q = nextAsk(understand(s, c), c)!; return q.chips.map((x) => x.food?.name ?? x.label); };
  it('stew, soup and sauce ask which one, without starting with Nigerian dishes', () => {
    for (const s of ['stew', 'soup', 'sauce', 'fish', 'rice', 'pasta']) expect(names(`I had ${s}`, ctx)[0]).not.toMatch(/nigerian|egusi|okro|jollof|shito/i);
    expect(names('I had stew', ctx)[0]).toBe('Stew, beef');
    for (const s of ['beef stew', 'chicken stew']) expect(hear(`I had ${s}`)[0].food!.name).toBe(`Stew, ${s.split(' ')[0]}`);
    expect(names('I had soup', ctx)[0]).toMatch(/chicken noodle/i);
    expect(hear('I had fried rice')[0].food!.name).not.toMatch(/nigerian/i);
  });
  it('someone who enjoys West African food gets theirs, and naming a dish always works', () => {
    const wa: VoiceCtx = { ...ctx, cache: new Map(), westAfrican: true };
    expect(understand('I had stew', wa)[0].food!.name).toMatch(/nigerian stew/i);
    expect(names('I had soup', wa)[0]).toMatch(/egusi/i);
    for (const s of ['egusi soup', 'jollof rice', 'nigerian stew']) expect(hear(`I had ${s}`)[0].food!.name.toLowerCase()).toContain(s.split(' ')[0]);
  });
});

describe('the sentences voice logging has to understand', () => {
  it('two boiled eggs and two slices of wholegrain toast: ready to log', () => {
    const ls = hear('I ate two boiled eggs and two slices of wholegrain toast.');
    expect(ls.map((l) => l.food!.name)).toEqual([expect.stringMatching(/boiled egg/i), expect.stringMatching(/whole wheat, toasted/i)]);
    expect(ls[0].grams).toBe(100);
    expect(ls[1].count).toBe(2);
    expect(nextAsk(ls, ctx)).toBeNull();
  });
  it('one and a half cups of rice with grilled chicken and a little stew: asks the cut and the amounts', () => {
    const { ls, asked, next } = talk('I had one and a half cups of rice with grilled chicken and a little stew.', 'beef stew', 'thigh, no skin', '150 grams', '2 tablespoons');
    expect(asked[0]).toMatch(/which one is .stew/i);
    expect(asked[1]).toMatch(/which part of the chicken/i);
    expect(ls[0].count).toBe(1.5);
    expect(ls[1].food!.name).toMatch(/chicken thigh, grilled.*not eaten/i);
    expect(ls[1].grams).toBe(150);
    expect(ls[2].food!.name).toMatch(/stew/i);
    expect(ls[2].grams).toBeGreaterThan(10);
    expect(next).toBeNull();
  });
  it('amala with ewedu, gbegiri and beef: every part, and palm oil counted once', () => {
    const ls = hear('I ate two wraps of amala with ewedu, gbegiri and two pieces of beef. The soup had palm oil.');
    expect(ls.map((l) => l.said.text)).toEqual(['amala', 'ewedu', 'gbegiri', 'beef']);
    expect(ls[0].grams).toBe(500);
    expect(ls[1].food!.name).toMatch(/^Ewedu soup/);
    expect(ls[1].food!.name).not.toMatch(/eba/);
    expect(ls[2].includes).toEqual(['palm oil']);
    expect(ls[3].count).toBe(2);
    expect(nextAsk(ls, ctx)).toMatchObject({ kind: 'amount', text: expect.stringMatching(/ewedu/) });
  });
  it('250 grams of jollof rice and 150 grams of grilled chicken', () => {
    expect(brief(hear('I had 250 grams of jollof rice and 150 grams of grilled chicken.'))).toEqual([['jollof rice', 250], ['grilled chicken', 150]]);
  });
  it('some oatmeal with milk, a banana and a spoon of peanut butter: asks only for what was not said', () => {
    const ls = hear('I had some oatmeal with milk, a banana and a spoon of peanut butter.');
    expect(ls.map((l) => l.said.text)).toEqual(['oatmeal', 'milk', 'banana', 'peanut butter']);
    expect(ls.map((l) => l.grams == null)).toEqual([true, true, false, expect.any(Boolean)]);
  });
  it('some beef: asks how much, and a typed answer fills it in', () => {
    const { ls, asked, next } = talk('I ate two wraps of amala with ewedu and gbegiri and some beef.', '1 ladle', 'two ladles', '120g');
    expect(asked[2]).toMatch(/beef/);
    expect(ls[3].grams).toBe(120);
    expect(ls[1].grams).toBe(150);
    expect(ls[2].grams).toBe(300);
    expect(next).toBeNull();
  });
});

describe('never invents', () => {
  it('no amount said means no amount, whatever they ate last time', () => {
    const before: VoiceCtx = { ...ctx, cache: undefined, entries: [{ id: '1', date: '2026-01-01', meal: 'lunch', food: hear('jollof rice')[0].food!, grams: 320, createdAt: 1 } as unknown as VoiceCtx['entries'][number]] };
    const ls = understand('I had jollof rice', before);
    expect(ls[0].grams).toBeNull();
    const q = nextAsk(ls, before)!;
    expect(q.chips[0]).toMatchObject({ label: 'Same as last time (320 g)' });
    expect(answer(ls, q, q.chips[0], before).lines[0].grams).toBe(320);
  });
  it.each(['a few biscuits', 'some rice', 'a little stew', 'cups of rice'])('"%s" has no number in it', (s) => expect(hear(`I had ${s}`)[0].grams).toBeNull());
  it('a food we don’t have stays on the list until they say what it was', () => {
    const ls = hear('two eggs and flibbertigibbet');
    expect(ls[1].food).toBeNull();
    const q = nextAsk(ls, ctx)!;
    expect(q.kind).toBe('missing');
    const fixed = answer(ls, q, 'jollof rice', ctx).lines;
    expect(fixed[1].food!.name).toMatch(/^Jollof rice/);
    expect(answer(ls, q, q.chips[0], ctx).lines).toHaveLength(1);
  });
  it('a drink we don’t carry is not swapped for a cereal', () => expect(hear('a bottle of malt')[0].food).toBeNull());
  it('cut or cooking not known: the record measured for that, not a cut we picked', () => {
    const { ls } = talk('some chicken', 'not sure');
    expect(ls[0].food!.name).toMatch(/NS as to part and cooking method/);
  });
  it('an answer with no amount in it is asked again', () => {
    const ls = hear('some jollof rice');
    const r = answer(ls, nextAsk(ls, ctx)!, 'the usual kind', ctx);
    expect(r.again).toBeTruthy();
    expect(r.lines[0].grams).toBeNull();
  });
  it('left out or taken back: not added', () => {
    expect(hear('coffee without milk').map((l) => l.said.text)).toEqual(['coffee']);
    expect(hear('tea with no sugar').map((l) => l.said.text)).toEqual(['tea']);
  });
});

describe('the right record', () => {
  it.each([
    ['kenkey', /^Maize dough, fermented \(kenkey\)/], ['gari', /^Cassava, grated/], ['naan', /^Bread, naan$/], ['paneer', /^Cheese, paneer/], ['tea', /^Tea, hot, leaf, black$/], ['akamu', /\(ogi\)/],
    ['black beans', /^Beans, black.*boiled/], ['basmati rice', /white, basmati, boiled/], ['fried tilapia', /^Fish, tilapia, fried/], ['macaroni and cheese', /macaroni.*cheese/i], ['quinoa', /^Quinoa, cooked/], ['dodo', /^Plantains, yellow, fried/],
    ['pounded yam', /^Pounded yam/], ['doro wat', /^Doro wat/], ['nyama choma', /^Nyama choma/], ['waakye', /^Waakye/], ['suya', /^Suya/],
  ])('%s', (s, re) => { const l = hear(`I had ${s}`)[0]; expect(l.food?.name).toMatch(re); expect(l.unsure).toBeFalsy(); });
  it('slices and pieces are never whole ones', () => {
    expect(hear('four slices of pepperoni pizza')[0].grams).toBeLessThan(500);
    expect(hear('two pieces of fried plantain')[0].grams).toBeLessThan(120);
  });
});

describe('hearing', () => {
  it('fixes the way phones write African dishes', () => {
    expect(hear('two wraps of a mala with eway do and begiri').map((l) => l.said.text)).toEqual(['amala', 'ewedu', 'gbegiri']);
    expect(hear('jolof rice')[0].food!.name).toMatch(/^Jollof rice/);
  });
  it('takes the hearing with the most foods in it', () => expect(bestHeard(['too boiled legs and roast', 'two boiled eggs and toast'], ctx)).toBe('two boiled eggs and toast'));
  it('Android repeats itself; the sentence doesn’t', () => { expect(joinHeard(['two', 'two eggs', 'two eggs and toast'])).toBe('two eggs and toast'); expect(joinHeard(['two eggs', 'and toast'])).toBe('two eggs and toast'); });
  it('listens in the English of where they live', () => { expect(listenLang('en-US', 'Nigeria')).toBe('en-NG'); expect(listenLang('fr-FR', 'Ghana')).toBe('fr-FR'); expect(listenLang('en-GB', undefined)).toBe('en-GB'); });
  it('hears the meal', () => { expect(mealSaid('for breakfast I had two eggs')).toBe('breakfast'); expect(mealSaid('I had two eggs')).toBeNull(); });
});

describe('correcting', () => {
  it('changing one word keeps the other answers', () => {
    const { ls } = talk('some beef and two eggs fried', '100 grams');
    expect(reread('some beef and three boiled eggs', ctx, ls).map((l) => l.grams)).toEqual([100, 150]);
  });
  it('− and + count in the serving', () => {
    const [egg] = hear('two boiled eggs');
    expect(step(egg, true).grams).toBe(150);
    expect(amountText(step(egg, false))).toBe('1 · 50 g');
    const [rice] = hear('250 grams of jollof rice');
    expect(step(rice, true).grams).toBe(260);
  });
  it('soup on its own: asks about meat and swallow once each', () => {
    const { asked, next, ls } = talk('a bowl of egusi soup', 'no', '1 wrap of eba');
    expect(asked).toEqual([expect.stringMatching(/meat or fish/), expect.stringMatching(/eba/)]);
    expect(ls).toHaveLength(2);
    expect(next).toBeNull();
  });
});

describe('small and large helpings, and the sentences from the testing brief', () => {
  it.each([['vegetables', 'bowl'], ['rice', 'bowl'], ['salad', 'bowl'], ['egusi soup', 'bowl'], ['porridge', 'bowl'], ['pasta', 'plate'], ['orange juice', 'glass']])('a small, regular and large serving of %s are three amounts', (f, u) => {
    const g = (z: string) => hear(`I had a ${z} ${u} of ${f}`)[0].grams!;
    expect(g('small')).toBeGreaterThan(0); expect(g('small')).toBeLessThan(g('')); expect(g('')).toBeLessThan(g('large'));
  });
  it('500 millilitres of milk, half a banana and two slices of toast need no questions', () => {
    expect(brief(hear('I drank 500 millilitres of milk'))[0][1]).toBe(500);
    const t = hear('I had half a banana and two slices of toast'); expect(t.map((l) => l.grams)).toEqual([63, 50]); expect(nextAsk(t, ctx)).toBeFalsy();
  });
  it('finds every food, and asks for the amounts not said', () => {
    expect(hear('I had rice, chicken, salad and a glass of orange juice').map((l) => l.grams != null)).toEqual([false, false, false, true]);
    expect(hear('I had a plate of pasta with minced beef').map((l) => l.food!.name)).toEqual([expect.stringMatching(/^Pasta, cooked/), expect.stringMatching(/^Beef, ground/)]);
    expect(hear('I ate chicken and a small bowl of vegetables')).toHaveLength(2);
  });
});
