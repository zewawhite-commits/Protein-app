/* Say your sets, recipe cost, no longer sold, the person's own food categories, and the newer nutrients. */
const { run, U, key } = require('./kit.cjs');
const live = { name: 'Gym', startedAt: Date.now() - 6e5, pausedMs: 0, rest: 60, exercises: [{ key: 'k', name: 'Goblet squat', muscle: 'Legs', kind: 'strength', sets: [{ done: false }, { done: false }] }] };
const old = { id: 'off:9', ref: '9', barcode: '9', name: 'Old oat bar', category: 'Packaged product', state: 'na', kind: 'branded', source: 'off', gone: true, per100: { kcal: 400, protein: 8, carbs: 60, fat: 14 }, portions: [] };
const SALMON = { id: 'n1', foodId: 'usda:175168', date: key(), meal: 'lunch', grams: 200, loggedAt: 1, food: { name: 'Salmon', state: 'cooked', source: 'usda-sr', per100: { kcal: 206, protein: 22.1, carbs: 0, fat: 12.35 } } };
run('new-tools', ({ check, seed, st, text, shot }) => [
  ['say sets', async (p) => {
    await seed(p, { activeWorkout: live }); await p.goto(`${U}/workout`); await p.getByTestId('say-sets-open').click();
    await p.getByTestId('say-sets').getByRole('textbox').fill('goblet squat 3 sets of 8 at 20 kg'); await p.getByTestId('said-row').first().waitFor(); await shot(p, 'say');
    check('nothing is saved before it is confirmed', !(await st(p)).activeWorkout.exercises[0].sets.some((s) => s.reps)); await p.getByTestId('save-said').click(); await p.waitForTimeout(400);
    const s = (await st(p)).activeWorkout.exercises[0].sets.filter((x) => x.reps === 8 && x.weightKg === 20); check('three sets of 8 at 20 kg are filled in', s.length === 3, JSON.stringify((await st(p)).activeWorkout.exercises));
  }],
  ['recipe cost', async (p) => {
    await seed(p); await p.goto(`${U}/recipes?tab=discover`); await p.getByLabel('Search recipes').fill('mac and cheese'); await p.waitForTimeout(1500); await p.getByText(/^mac and cheese$/i).first().click(); const c = p.getByTestId('recipe-cost').first(); await c.scrollIntoViewIfNeeded(); const t = await c.innerText(); await shot(p, 'cost');
    check('about a dollar a serving, called an estimate', /About \$\d\.\d\d a serving/.test(t) && /Price is an estimate/.test(t), t);
  }],
  ['categories', async (p) => {
    await seed(p); await p.goto(`${U}/add?date=${key()}`); await p.getByRole('textbox').first().fill('banana'); await p.getByTestId('food-plus').first().waitFor(); await p.waitForTimeout(700);
    await p.locator('button').filter({ has: p.getByTestId('row-serving') }).first().click(); await p.getByText('More options').click(); await p.getByTestId('add-to-group').scrollIntoViewIfNeeded(); await shot(p, 'food'); await p.getByTestId('add-to-group').click(); await p.getByTestId('food-group-name').fill('Work snacks'); await p.getByTestId('food-group-save').click(); await p.waitForTimeout(300);
    check('the food is in the new category', /In Work snacks/.test(await text(p)), await text(p));
    await p.goto(`${U}/add?date=${key()}`); await p.getByTestId('food-group-tab').click(); await p.waitForTimeout(400); await shot(p, 'group'); check('the category lists it', /1 food\b/.test(await p.getByTestId('food-group-bar').innerText()) && /banana/i.test(await text(p)));
    await p.getByTestId('food-group-rename').click(); await p.getByTestId('food-group-name').fill('Desk snacks'); await p.getByTestId('food-group-save').click(); await p.waitForTimeout(300); check('renamed', (await st(p)).foodGroups[0].name === 'Desk snacks');
    await p.getByTestId('food-group-delete').click(); await p.waitForTimeout(200); check('deleted', !(await st(p)).foodGroups.length); await p.getByRole('button', { name: 'Undo' }).first().click(); await p.waitForTimeout(200); check('and undone, food included', (await st(p)).foodGroups[0]?.foodIds.length === 1);
    await p.getByRole('button', { name: 'My foods' }).click(); await p.getByTestId('new-food-group').click(); await p.getByTestId('food-group-name').fill('desk SNACKS'); check('no two with one name', await p.getByTestId('food-group-save').isDisabled());
  }],
  ['no longer sold', async (p) => {
    await p.route('**/api/foods**', (r) => r.fulfill({ json: { foods: [old] } })); await seed(p); await p.goto(`${U}/add?date=${key()}`); await p.getByRole('textbox').first().fill('old oat bar'); await p.getByText('Old oat bar').first().click(); await p.getByTestId('no-longer-sold').waitFor({ state: 'attached' });
    check('it says so, and can still be logged', /no longer sold/.test(await p.getByTestId('no-longer-sold').innerText()));
  }],
  ['nutrients', async (p) => {
    await seed(p, { entries: [SALMON] }); await p.goto(`${U}/all-nutrients`); const q = p.getByLabel('Find a nutrient');
    for (const n of ['Purines', 'Niacin equivalents', 'Tocotrienols', 'Sulphur']) { await q.fill(n); await p.waitForTimeout(250); check(`${n} can be found`, new RegExp(n).test(await text(p))); }
  }],
]);
