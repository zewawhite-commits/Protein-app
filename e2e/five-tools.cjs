/* Recipe calculator with cooking method, changing a copy, food corrections, pantry and leftovers, how complete the numbers are. */
const { run, key, entry, food } = require('./kit.cjs');
const pantry = [{ id: 'p1', name: 'Spinach', qty: 200, unit: 'g', useBy: key(1), updatedAt: 1 }, { id: 'p2', name: 'Rice', qty: 1000, unit: 'g', updatedAt: 1 }, { id: 'p3', name: 'Chicken stew', qty: 400, unit: 'g', useBy: key(2), updatedAt: 1, left: { id: 'r9', name: 'Chicken stew', state: 'cooked', source: 'custom', per100: { kcal: 120, protein: 12, carbs: 5, fat: 6 } } }];
run('five-tools', ({ U, check, text, st, seed, shot }) => [
  ['cooking method', async (p) => {
    await seed(p); await p.goto(`${U}/recipe`);
    const add = async (q) => { const box = p.getByPlaceholder(/search any food/i).first(); await box.fill(q); await p.waitForTimeout(900); await p.locator('button', { hasText: /spinach/i }).filter({ hasText: /raw/i }).first().click(); };
    await p.getByLabel(/Meal or recipe name/i).or(p.getByPlaceholder(/e\.g\./i)).first().fill('Green side'); await add('spinach raw');
    await p.getByTestId('cook-method').getByText('Boiled, water drained').click();
    const t = await p.getByTestId('cook-loss').innerText(); check('says what boiling loses, with the official figure', /vitamin C 45%.*folate \(B9\)/.test(t), t); const w = await p.getByTestId('whole-recipe').innerText(); check('shows the whole recipe too', /Whole recipe \(\d+ g\): \d+ kcal · [\d.]+ g protein/.test(w), w); await p.getByTestId('cook-loss').scrollIntoViewIfNeeded(); await shot(p, 'cook');
    await p.getByTestId('opt-diary').click(); await p.getByTestId('save-options').getByRole('button', { name: /^Meal/ }).click(); await p.getByTestId('meal-list').getByRole('radio', { name: /lunch/i }).click(); await p.getByTestId('keep-rest').check(); await p.getByTestId('save-recipe').click(); await p.waitForTimeout(500);
    const s = await st(p), r = s.customFoods[0]; check('the method is saved with the recipe', r.recipe.cook === 'boiled', JSON.stringify(r.recipe).slice(0, 200)); check('the rest is kept as leftovers', s.pantry.length === 1 && !!s.pantry[0].left && s.pantry[0].useBy === key(3), JSON.stringify(s.pantry));
    await p.goto(`${U}/recipe?id=${r.id}`); await p.waitForTimeout(500); check('it opens again with the method chosen', await p.getByTestId('cook-method').getByText('Boiled, water drained').getAttribute('aria-pressed') === 'true');
  }],
  ['change a copy', async (p) => {
    const y = (id, n, g) => entry({ id, foodId: id, date: key(-1), grams: g, food: food(n) });
    await seed(p, { entries: [y('a', 'Rice', 200), y('b', 'Beans', 100), y('c', 'Salad', 80)] }); await p.goto(U);
    await p.getByTestId('yesterday-edit').click(); await p.getByRole('checkbox', { name: 'Copy Beans' }).click(); await p.getByLabel('Grams of Rice').fill('150'); await shot(p, 'copy'); await p.getByTestId('copy-edit-confirm').click(); await p.waitForTimeout(300);
    let e = (await st(p)).entries.filter((x) => x.date === key()); check('copies only what was ticked, with the new amount', e.length === 2 && e.some((x) => x.food.name === 'Rice' && x.grams === 150) && !e.some((x) => x.food.name === 'Beans'), JSON.stringify(e.map((x) => [x.food.name, x.grams])));
    check('yesterday is untouched', (await st(p)).entries.find((x) => x.id === 'a').grams === 200);
    await p.getByText('Undo').first().click(); await p.waitForTimeout(300); e = (await st(p)).entries.filter((x) => x.date === key()); check('Undo takes the copy back', e.length === 0, e.length);
  }],
  ['leftovers', async (p) => {
    await seed(p, { pantry }); await p.goto(`${U}/grocery?pantry=1`);
    const t = await p.getByTestId('pantry').innerText(); check('soonest first, leftovers marked', t.indexOf('Spinach') < t.indexOf('Chicken stew') && t.indexOf('Chicken stew') < t.indexOf('Rice') && /Leftovers/.test(t), t); await shot(p, 'pantry');
    await p.getByTestId('pantry-eat').click(); await p.getByLabel('Grams to eat').fill('150'); await p.getByTestId('eat-leftover').getByRole('button', { name: /^Meal/ }).click(); await p.getByTestId('meal-list').getByRole('radio', { name: /dinner/i }).click(); await shot(p, 'eat'); await p.getByTestId('eat-confirm').click(); await p.waitForTimeout(300);
    let s = await st(p); check('eating logs it and takes it off', s.entries.length === 1 && s.entries[0].grams === 150 && s.entries[0].food.per100.kcal === 120 && s.pantry.find((x) => x.id === 'p3').qty === 250, JSON.stringify([s.entries.length, s.pantry]));
    await p.getByText('Undo').first().click(); await p.waitForTimeout(300); s = await st(p); check('Undo puts both back', s.entries.length === 0 && s.pantry.find((x) => x.id === 'p3').qty === 400);
    await p.getByTestId('pantry-recipes').click(); await p.waitForTimeout(2500); const r = await text(p); check('finds recipes that use the pantry', /spinach|rice/i.test(r) && !/nothing found|no results/i.test(r), r); await shot(p, 'pantry-recipes');
  }],
  ['keep from diary', async (p) => {
    await seed(p, { entries: [entry()] }); await p.goto(`${U}/history`); await p.getByText('Rice').first().click(); const b = p.getByTestId('keep-leftovers');
    if (!(await b.isVisible().catch(() => false))) await p.getByRole('button', { name: /More options/ }).click();
    await b.click(); await p.getByLabel('Grams left over').fill('120'); await p.getByTestId('leftover-save').click(); await p.waitForTimeout(300);
    const l = (await st(p)).pantry; check('a logged dish can be kept for later', l.length === 1 && l[0].qty === 120 && l[0].left.name === 'Rice', JSON.stringify(l));
  }],
  ['report and correction', async (p) => {
    let sent = null, fixes = {};
    await p.route('**/api/feedback', async (r) => { if (r.request().method() === 'POST') { const b = r.request().postDataJSON(); if (b.type === 'food-report') sent = b; return r.fulfill({ json: { ok: true } }); } return r.fulfill({ json: { fixes } }); });
    await seed(p); await p.goto(`${U}/add?q=banana`); await p.waitForTimeout(1500); await p.locator('button', { hasText: /^Banana/ }).first().click();
    const open = async () => { if (!(await p.getByTestId('known-bar').isVisible().catch(() => false))) for (const f of await p.locator('[role=dialog] button[aria-expanded=false]').all()) await f.click().catch(() => {}); };
    await open(); const k = await p.getByTestId('known-bar').innerText(); check('says how many nutrients are known', /Verified/.test(k) && /\d+ of 17 nutrients known/.test(k), k); await p.getByTestId('known-bar').scrollIntoViewIfNeeded(); await shot(p, 'known');
    await p.getByTestId('report-open').click(); const sheet = p.getByTestId('report-food'); await sheet.getByText('Calories', { exact: true }).click(); await sheet.getByLabel('Calories (kcal)').fill('95'); await shot(p, 'report'); await p.getByTestId('report-send').click(); await p.waitForTimeout(400);
    check('the report carries the food and the right figure', sent?.foodId && sent.what[0] === 'calories' && sent.should.kcal === 95 && sent.now.kcal > 0, JSON.stringify(sent));
    await p.goto(`${U}/food-reports`); await p.waitForTimeout(500); check('shows it is waiting', /Waiting to be checked/.test(await text(p)), await text(p));
    fixes = { [sent.foodId]: { name: 'Banana', at: new Date(Date.now() + 1000).toISOString(), per100: { kcal: 95 } } };
    await p.goto(`${U}/food-reports`); await p.waitForTimeout(900); check('then shows it was corrected', /Corrected for everyone/.test(await text(p)), await text(p)); await shot(p, 'reports');
    await p.goto(`${U}/add?q=banana`); await p.waitForTimeout(4500); await p.locator('button', { hasText: /^Banana/ }).first().click(); await open(); await p.getByTestId('known-bar').click(); const c = await p.getByTestId('known-bar').innerText(); check('everyone gets the corrected food', /Corrected on/.test(c), c);
  }],
  ['a report that fails is not thanked', async (p) => {
    await p.route('**/api/feedback', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 500, json: { error: 'That didn’t send. Try again.' } }) : r.fulfill({ json: { fixes: {} } })));
    await seed(p); await p.goto(`${U}/add?q=banana`); await p.waitForTimeout(1500); await p.locator('button', { hasText: /^Banana/ }).first().click();
    if (!(await p.getByTestId('report-open').isVisible().catch(() => false))) for (const f of await p.locator('[role=dialog] button[aria-expanded=false]').all()) await f.click().catch(() => {});
    await p.getByTestId('report-open').click(); await p.getByTestId('report-food').getByText('Serving size').click(); await p.getByTestId('report-send').click(); await p.waitForTimeout(400); const t = await text(p); check('says it did not send and keeps the form', /didn’t send/.test(t) && await p.getByTestId('report-food').isVisible(), t);
  }],
  ['plan from the pantry', async (p) => {
    const asked = []; await p.route('**/api/plan', (r) => { asked.push(r.request().postDataJSON().request); return r.fulfill({ json: { title: 'Day', tips: [], meals: [{ meal: 'lunch', title: 'Spinach rice', minutes: 15, items: [{ name: 'Rice, white, cooked', localName: '', searchQueries: ['rice cooked'], grams: 200 }] }] } }); });
    await seed(p, { pantry, premium: { code: 'x', exp: Date.now() + 9e9, plan: 'pro' } }); await p.goto(`${U}/coach?view=plan`); await p.getByText('Make a plan', { exact: true }).first().click(); await p.getByRole('radio', { name: 'Today' }).click(); await p.getByTestId('plan-pantry').scrollIntoViewIfNeeded(); await shot(p, 'plan-pantry');
    await p.getByTestId('plan-make').click(); await p.waitForTimeout(1200); check('the plan is asked to use what is at home, soonest first, without leftovers', /at home.*Spinach, Rice/.test(asked[0] || '') && !/Chicken stew/.test(asked[0]), asked[0]);
  }],
  ['a day by source', async (p) => {
    await seed(p, { entries: [entry({ food: { ...food('Rice'), source: 'usda-sr' } }), entry({ id: 'e2', foodId: 'x2', food: { ...food('Bar', 400), source: 'off' }, grams: 50 })] }); await p.goto(`${U}/history`); await p.getByRole('tab', { name: /nutrients/i }).or(p.getByRole('button', { name: /^nutrients/i })).first().click();
    const t = await p.getByTestId('day-known').innerText(); check('the day shows verified and pack shares', /Verified 57%/.test(t) && /From the pack 43%/.test(t), t); await shot(p, 'day-known');
  }],
], { at: 3 });
