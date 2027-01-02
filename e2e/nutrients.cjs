/* All nutrients: real foods through to totals, targets, what's left, search, the Home picker and food pages. */
const { run, key } = require('./kit.cjs');
const f = (id, name, per100, grams, n, extra = {}) => ({ id: `n${n}`, foodId: id, date: key(), meal: 'lunch', grams, loggedAt: n, food: { name, state: 'cooked', source: 'usda-sr', per100, ...extra } });
const SALMON = f('usda:175168', 'Salmon', { kcal: 206, protein: 22.1, carbs: 0, fat: 12.35, fiber: 0, vitK: null }, 200, 1);
const APPLE = f('usda:171688', 'Apple', { kcal: 52, protein: 0.26, carbs: 13.81, fat: 0.17, fiber: 2.4 }, 100, 2);
const PACK = f('off:1', 'Snack bar', { kcal: 400, protein: 10, carbs: 50, fat: 12, fiber: 4 }, 50, 3);
const row = (p, k) => p.locator(`[data-nutrient="${k}"]`).first();
run('nutrients', ({ U, check, text, st, seed, shot }) => [
  ['all nutrients', async (p) => {
    await seed(p, { entries: [SALMON, APPLE, PACK] }); await p.goto(`${U}/all-nutrients`);
    await p.getByTestId('breakdown-amino').waitFor();
    for (const g of ['macros', 'carbs', 'fat', 'vitamins', 'minerals', 'amino', 'other']) check(`group ${g} is there`, await p.getByTestId(`breakdown-${g}`).count() === 1);
    await shot(p, 'all'); await p.getByTestId('breakdown-amino').locator('summary').click(); await p.getByTestId('breakdown-amino').scrollIntoViewIfNeeded();
    const leu = await row(p, 'leucine').innerText(); check('leucine is added up from the foods, with the adult amount for 70 kg', /3,613 mg\*/.test(leu) && /2,940 mg/.test(leu), leu); check('it says how many foods have a figure', /known for 2 of 3 foods/.test(leu), leu); await shot(p, 'amino');
    await p.getByTestId('breakdown-other').locator('summary').click(); const ch = await row(p, 'choline').innerText(); check('choline: eaten, daily amount and what’s left', /184 mg\*/.test(ch) && /425 mg/.test(ch) && /241 mg left/.test(ch), ch);
    await shot(p, 'other');
    await p.getByTestId('breakdown-carbs').locator('summary').click(); check('a nutrient no food has a figure for says no data, not 0', /no data/.test(await row(p, 'solubleFiber').innerText()));
    await p.getByLabel('Find a nutrient').fill('omega-3'); check('search finds EPA, DHA and ALA', /EPA/.test(await text(p)) && /DHA/.test(await text(p)) && /ALA/.test(await text(p)));
    await p.getByLabel('Find a nutrient').fill('flavonoid'); check('flavonoids show a real total', /\d/.test(await row(p, 'flavonoids').innerText()), await text(p)); await shot(p, 'flavonoids');
    await p.getByLabel('Find a nutrient').fill('creatine'); check('creatine is honest', /don’t measure this one/.test(await text(p)), await text(p));
    await p.getByLabel('Day before').click(); await p.getByLabel('Find a nutrient').fill(''); await p.getByText('Log food for this day').waitFor(); check('an empty day says so', /Yesterday/.test(await text(p)) && /Log food for this day/.test(await text(p)));
    check('nothing runs off the side', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }],
  ['home picker', async (p) => {
    await seed(p, { entries: [SALMON] }); await p.goto(U); await p.getByTestId('choose-nutrients').click(); await p.getByTestId('nutrient-picker').waitFor(); await shot(p, 'picker');
    await p.getByLabel('Search nutrients').fill('choline'); await p.getByTestId('pick-choline').click(); check('choline can be put on Home', (await st(p)).settings.homeNutrients.includes('choline'));
    await p.goto(U); await p.getByTestId('nutrition-overview').getByText('Choline').waitFor(); await p.waitForTimeout(1500); const t = (await p.getByTestId('nutrition-overview').innerText()).replace(/\s+/g, ' '); check('Home shows choline from today’s food against their own amount', /Choline (244|181)/.test(t), t); await shot(p, 'home');
    await p.getByTestId('view-all-nutrients').click(); await p.getByTestId('all-nutrients').waitFor(); check('Home opens All nutrients', true);
  }],
  ['food page', async (p) => {
    await seed(p, { entries: [SALMON] }); await p.goto(`${U}/search?q=salmon`); await p.waitForTimeout(2500);
    await p.goto(`${U}/history?date=${key()}`); await p.getByText('Salmon').first().click(); await p.getByTestId('group-amino').waitFor(); await p.getByTestId('group-amino').scrollIntoViewIfNeeded(); check('a food page lists its amino acids', /Leucine/.test(await p.getByTestId('group-amino').innerText())); check('and leaves out detailed ones with no figure', !(await p.locator('[data-nutrient="solubleFiber"]').count())); await shot(p, 'food');
  }],
  ['dark small phone', async (p) => { await seed(p, { entries: [SALMON, APPLE], settings: { aiOkAt: 1, theme: 'dark' } }); await p.goto(`${U}/all-nutrients`); await p.getByTestId('breakdown-fat').locator('summary').click(); await p.getByTestId('breakdown-fat').scrollIntoViewIfNeeded(); await shot(p, 'dark'); check('nothing runs off a small screen', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); }, { viewport: { width: 320, height: 640 } }],
]);
