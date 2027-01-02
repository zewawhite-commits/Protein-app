/* A seafood boil in Coach: the foods that were in it, shells left out, sauce on its own, saved to log again. */
const { run, U } = require('./kit.cjs');
const SAID = 'I ate a seafood boil containing 200g shrimp, 150g crab meat, one corn cob, 150g potatoes, two boiled eggs and 30g garlic butter sauce';
run('seafood-boil', ({ check, seed, st, shot }) => {
  const open = async (p, said) => {
    await p.route('**/api/chat', (r) => r.fulfill({ json: { reply: 'Sounds good.', foods: [], profileUpdates: [] } }));
    await seed(p, { entries: [], savedMeals: [], serverTier: 'plus' }); await p.goto(`${U}/coach`);
    await p.getByLabel('Message', { exact: true }).fill(said); await p.keyboard.press('Enter');
    const card = p.getByTestId('coach-log'); await card.waitFor(); await p.waitForTimeout(600); return card;
  };
  const kcal = async (c) => Number((await c.getByTestId('coach-total').innerText()).match(/([\d,]+)\s*kcal/)[1].replace(',', ''));
  const pick = async (p, c) => { await c.getByTestId('meal-field').click(); await p.getByRole('radio', { name: 'Dinner' }).click(); };
  return [
    ['full list', async (p) => {
      const c = await open(p, SAID); await c.scrollIntoViewIfNeeded(); await shot(p, 'boil');
      check('six foods, each with its own calories', (await c.getByTestId('coach-row').count()) === 6 && ((await c.innerText()).match(/kcal\s+Carbs/g) ?? []).length === 6, await c.innerText());
      const total = await kcal(c); check('the total is the sum of its parts (about 886)', total >= 880 && total <= 892, String(total));
      check('says what is a usual size and what is worked out', /Usual size, not weighed/.test(await c.getByTestId('coach-notes').innerText()) && /Worked out from a recipe: garlic butter sauce/.test(await c.getByTestId('coach-notes').innerText()), await c.getByTestId('coach-notes').innerText());
      await c.getByRole('button', { name: 'Weighed with shells?' }).first().click(); check('shell choices open when wanted', await c.getByRole('button', { name: 'Heads and shells' }).isVisible());
      await c.getByLabel('Grams of Garlic butter sauce').fill('60'); await p.waitForTimeout(200); const more = await kcal(c); check('more sauce changes only the sauce', more - total >= 176 && more - total <= 180, `${total} ${more}`);
      await c.getByLabel(/^Take out .*potato/i).click(); await p.waitForTimeout(200); check('a food can be taken out', (await kcal(c)) < more - 130 && (await c.getByTestId('coach-row').count()) === 5);
      await c.getByTestId('coach-add').click(); await c.getByTestId('coach-parts').getByRole('button', { name: 'Clams' }).click(); await p.waitForTimeout(200); check('and another added', (await c.getByTestId('coach-row').count()) === 6 && /Clams/.test(await c.innerText()));
      await pick(p, c); await c.getByTestId('coach-keep').check(); await shot(p, 'boil-ready'); await c.locator('button.btn-primary').click(); await p.waitForTimeout(600);
      const s = await st(p); const plate = new Set(s.entries.map((e) => e.plate?.id));
      check('logged as one meal with its parts', s.entries.length === 6 && plate.size === 1 && s.entries.every((e) => e.plate?.name === 'Seafood boil' && e.meal === 'dinner'), JSON.stringify(s.entries.map((e) => [e.food.name, e.plate])));
      check('saved to log again', s.savedMeals.length === 1 && s.savedMeals[0].name === 'Seafood boil' && s.savedMeals[0].items.length === 6);
      check('the standard recipe was never added', !s.entries.some((e) => e.foodId === 'recipe:r198'));
    }],
    ['nothing listed', async (p) => {
      const c = await open(p, 'I had a seafood boil'); await shot(p, 'boil-pick'); check('asks what was in it, with no calorie count', /What was in your seafood boil/.test(await c.innerText()) && !(await c.getByTestId('coach-total').count()), await c.innerText());
      for (const n of ['Snow crab meat', 'Corn on the cob', 'Cajun butter sauce']) await c.getByTestId('coach-parts').getByRole('button', { name: n }).click();
      check('tapped foods add up', (await c.getByTestId('coach-row').count()) === 3 && (await kcal(c)) > 200); await c.getByTestId('coach-plate').click(); await p.waitForURL(/\/meal/); await p.waitForTimeout(900); await shot(p, 'boil-plate');
      check('opens on the plate screen with the same three', /Snow crab meat/.test(await p.locator('body').innerText()) && /Cajun butter sauce/.test(await p.locator('body').innerText()));
    }],
    ['shells', async (p) => {
      const c = await open(p, 'I had 500g snow crab legs and 30g cajun butter'); await shot(p, 'boil-shells');
      check('asks how it was weighed and doesn’t count it yet', /How was it weighed/.test(await c.innerText()) && /1 food isn’t counted yet/.test(await c.innerText()), await c.innerText()); const before = await kcal(c);
      await c.getByRole('button', { name: 'With shells' }).click(); await p.waitForTimeout(200); check('only the meat counts (225 g of 500 g)', /225 g eaten/.test(await c.innerText()) && Math.abs((await kcal(c)) - before - 259) < 4, await c.innerText());
      await c.getByRole('button', { name: 'Meat only' }).click(); await p.waitForTimeout(200); check('meat only counts all of it', Math.abs((await kcal(c)) - before - 575) < 4);
    }],
    ['not sure', async (p) => {
      const c = await open(p, 'I had 100g andouille sausage'); check('asks which one, logs nothing by itself', (await c.getByTestId('coach-which').count()) === 1 && await c.locator('button.btn-primary').isDisabled());
      await c.getByTestId('coach-which').getByRole('button').first().click(); await p.waitForTimeout(200); check('then counts the 100 g', (await kcal(c)) > 150);
      check('nothing runs off the side', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }],
    ['steps', async (p) => {
      await seed(p, { activeWorkout: { name: 'Gym', startedAt: Date.now() - 6e4, pausedMs: 0, rest: 60, exercises: [{ key: 'k', name: 'Bicycling', muscle: 'Legs', kind: 'cardio', sets: [{ done: false }] }] } });
      await p.goto(`${U}/workout`); await p.getByText('How to do it').first().click(); await p.getByTestId('how-to').first().waitFor(); await shot(p, 'steps');
      check('a set-up and numbered steps during the workout', (await p.getByTestId('how-to').first().locator('ol li').count()) >= 3 && /Set the seat/.test(await p.getByTestId('how-to').first().innerText()), await p.getByTestId('how-to').first().innerText());
    }],
  ];
});
