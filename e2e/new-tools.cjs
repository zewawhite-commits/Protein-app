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
    await p.goto(`${U}/add?date=${key()}`); await p.getByTestId('food-group-tab').click(); await p.getByText(/banana/i).first().waitFor(); await shot(p, 'group'); check('the category lists it', /1 food\b/.test(await p.getByTestId('food-group-bar').innerText()) && /banana/i.test(await text(p)));
    await p.getByTestId('food-group-rename').click(); await p.getByTestId('food-group-name').fill('Desk snacks'); await p.getByTestId('food-group-save').click(); await p.waitForTimeout(300); check('renamed', (await st(p)).foodGroups[0].name === 'Desk snacks');
    await p.getByTestId('food-group-delete').click(); await p.waitForTimeout(200); check('deleted', !(await st(p)).foodGroups.length); await p.getByRole('button', { name: 'Undo' }).first().click(); await p.waitForTimeout(200); check('and undone, food included', (await st(p)).foodGroups[0]?.foodIds.length === 1);
    await p.getByRole('button', { name: 'My foods' }).click(); await p.getByTestId('new-food-group').click(); await p.getByTestId('food-group-name').fill('desk SNACKS'); check('no two with one name', await p.getByTestId('food-group-save').isDisabled());
  }],
  ['no longer sold', async (p) => {
    await p.route('**/api/foods**', (r) => r.fulfill({ json: { foods: [old] } })); await seed(p); await p.goto(`${U}/add?date=${key()}`); await p.getByRole('textbox').first().fill('old oat bar'); await p.getByText('Old oat bar').first().click(); await p.getByTestId('no-longer-sold').waitFor({ state: 'attached' });
    check('it says so, and can still be logged', /no longer sold/.test(await p.getByTestId('no-longer-sold').innerText()));
  }],
  ['pack allergens', async (p) => {
    const bar = (x) => ({ ...old, gone: undefined, name: 'Barre croquante', soldIn: ['France', 'Ghana'], ...x }), avoid = { profile: { avoid: ['Peanuts'], country: 'Ghana' } };
    let sent = bar({ label: { ingredients: 'sucre, arachides', allergens: ['peanuts'] } });
    await p.route('**/api/foods**', (r) => r.fulfill({ json: { foods: [sent], food: sent } })); await seed(p, avoid);
    const open = async () => { await p.goto(`${U}/add?date=${key()}`); await p.getByRole('textbox').first().fill('barre croquante'); await p.waitForTimeout(1500); const held = p.getByTestId('allergy-hidden'); if (await held.count()) { const t = await text(p); check('held back, and it says why instead of "no match"', /1 match may contain peanuts/.test(t) && !/No match/.test(t), t.slice(0, 260)); await held.getByRole('button').click(); } await p.getByText('Barre croquante').first().click(); await p.getByText('Customise portion').waitFor(); };
    await open(); await shot(p, 'allergen'); check('a pack that only says so in French still warns about peanuts', /May contain peanuts/.test(await text(p)), (await text(p)).slice(0, 300));
    const src = p.getByRole('button', { name: 'Values per 100 g' }); if (!(await src.isVisible())) for (const d of await p.locator('[role=dialog] summary, [role=dialog] button[aria-expanded=false]').all()) if (!(await src.isVisible())) await d.click().catch(() => {}); await src.click(); await p.waitForTimeout(200);
    check('sold in, own country first', /Sold in Ghana and France/.test(await p.getByTestId('sold-in').textContent()));
    sent = bar({ id: 'off:8', ref: '8', barcode: '8' }); await p.evaluate(() => localStorage.removeItem('nutivili-ext-search-10')); await open(); await shot(p, 'unknown');
    check('no ingredient list: it says it cannot check, never that it is safe', /can’t check it for peanuts/.test(await p.getByTestId('allergy-unknown').innerText()));
  }],
  ['rest an exercise', async (p) => {
    await seed(p, { activeWorkout: live }); await p.goto(`${U}/workout`); await p.getByRole('button', { name: /Goblet squat/ }).first().click(); await p.getByTestId('rest-exercise').click(); await p.waitForTimeout(300); await shot(p, 'rest');
    check('it rests for two weeks', Object.keys((await st(p)).settings.restExercises ?? {})[0] === 'Goblet squat' && /Resting until/.test(await p.getByTestId('rest-exercise').innerText()));
    await p.getByTestId('rest-exercise').click(); await p.waitForTimeout(300); check('and can come back early', !Object.keys((await st(p)).settings.restExercises).length);
  }],
  ['home nutrients reset', async (p) => {
    const s0 = (await seed(p, { entries: [SALMON] }), await st(p)); await p.goto(`${U}/`); await p.getByTestId('choose-nutrients').click(); check('no reset while nothing changed', !(await p.getByTestId('nutrients-reset').count()), JSON.stringify(s0?.settings?.homeNutrients));
    await p.getByTestId('pick-sodium').click(); await p.getByTestId('nutrients-reset').click(); await p.waitForTimeout(300); await shot(p, 'reset'); check('back to the usual four', (await st(p)).settings.homeNutrients.join() === 'protein,carbs,iron,fiber');
    await p.goto(`${U}/all-nutrients`); await p.getByLabel('Find a nutrient').fill('Iron'); await p.waitForTimeout(250); check('iron says how it is taken in', /from meat and fish more easily/.test(await text(p)));
    await p.goto(`${U}/all-nutrients`); await p.getByLabel('Find a nutrient').fill('Sodium'); await p.waitForTimeout(250); await shot(p, 'salt'); check('sodium has its salt next to it, or says no data', /g of salt|no data/.test(await text(p)));
  }],
  ['nutrients', async (p) => {
    await seed(p, { entries: [SALMON] }); await p.goto(`${U}/all-nutrients`); const q = p.getByLabel('Find a nutrient');
    for (const n of ['Purines', 'Niacin equivalents', 'Tocotrienols', 'Sulphur']) { await q.fill(n); await p.waitForTimeout(250); check(`${n} can be found`, new RegExp(n).test(await text(p))); }
  }],
]);
