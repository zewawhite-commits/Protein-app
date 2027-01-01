/* Recipe times, swaps and safety; meal plan choices and how a plan was followed; cooking methods, tins and products; workout equipment; alert switches. */
const { run, key, food, entry, U } = require('./kit.cjs');
const json = (body) => (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
const item = (name, grams) => ({ name, localName: '', searchQueries: [name], grams });
const day = (n, dish) => ({ title: `Day ${n}`, tips: [], meals: [{ meal: 'breakfast', title: 'Oats with banana', minutes: 8, items: [item('Oats, cooked', 250), item('Banana, raw', 120)] }, { meal: 'lunch', title: dish, minutes: 35, items: [item('Lentils, cooked, boiled', 250), item('Rice, white, cooked', 200)] }, { meal: 'dinner', title: `Chicken ${n}`, minutes: 20, items: [item('Chicken breast, roasted', 180), item('Potatoes, boiled', 300)] }] });
const pack = (id, name, brand, barcode, kcal) => ({ id: `off:${barcode}`, ref: barcode, barcode, name: `${name}, ${brand}`, brand, category: 'Packaged product', state: 'na', kind: 'branded', source: 'off', per100: { kcal, protein: 6, carbs: 57, fat: 31, fiber: null }, portions: [], asOf: '2026-12-30' });
const PRO = { code: 'x', exp: Date.now() + 9e9, plan: 'pro' };
run('choices', ({ check, text, st, seed, shot }) => [
  ['plan', async (p) => {
    const asked = []; let n = 0; await p.route('**/api/plan', (r) => { asked.push(r.request().postDataJSON().request); n++; return json(day(n, n < 3 ? 'Lentil rice bowl' : `Lunch ${n}`))(r); });
    await seed(p, { premium: PRO, settings: { planBudget: '5 a day', shopCountry: 'US' } }); await p.goto(`${U}/coach?view=plan`); await p.getByText('Make a plan', { exact: true }).first().click(); await p.getByTestId('plan-more').locator('summary').click();
    for (const k of ['fiber', 'iron', 'calcium']) await p.getByTestId(`plan-focus-${k}`).click(); await p.getByTestId('plan-focus-zinc').click(); check('a plan can focus on up to 3 nutrients', (await p.getByTestId('plan-focus-zinc').getAttribute('aria-pressed')) === 'false');
    await p.getByTestId('plan-minutes-20').click(); await shot(p, 'plan-choices'); await p.getByRole('radio', { name: 'Today' }).click(); await p.getByTestId('plan-make').click(); await p.getByTestId('plan-rich').waitFor();
    check('the AI is told the nutrients, the time and the budget', /fibre/.test(asked[0]) && /iron/.test(asked[0]) && /20 minutes/.test(asked[0]) && /5 a day/.test(asked[0]), asked[0]);
    const rich = await p.getByTestId('plan-rich').innerText(); check('each chosen nutrient shows its total and target', /Fibre[\s\S]*of/.test(rich) && /Iron[\s\S]*mg of/.test(rich) && !/NaN|undefined/.test(rich), rich);
    const t = await text(p); check('each meal shows about how long it takes', /about 35 min/.test(t) && /about 20 min/.test(t), t); check('the day’s cost is an estimate that says how many foods it covers', /About \$\d+\.\d\d for \d of 6 foods/.test(t), t); await shot(p, 'plan-day');
  }],
  ['week', async (p) => {
    const asked = []; let n = 0; await p.route('**/api/plan', (r) => { asked.push(r.request().postDataJSON().request); n++; return json(day(n, n < 8 ? 'Lentil rice bowl' : 'Bean stew'))(r); });
    await seed(p, { premium: PRO }); await p.goto(`${U}/coach?view=plan`); await p.getByText('Make a plan', { exact: true }).first().click(); await p.getByRole('radio', { name: '7 days' }).click(); await p.getByTestId('plan-make').click(); await p.getByTestId('plan-new-day').waitFor();
    check('a dish planned on several days is pointed out', /Lentil rice bowl is also planned on/.test(await text(p)), await text(p)); await p.getByTestId('plan-new-day').click(); await p.getByText('Bean stew').first().waitFor();
    check('one day can be made again, told what the other days have', asked.length === 8 && /Lentil rice bowl/.test(asked[7]) && /different dishes/.test(asked[7]), asked[7]); await shot(p, 'week');
  }],
  ['followed', async (p) => {
    const y = key(-1), yy = key(-2); await seed(p, { entries: [entry({ id: 'a', date: y, planGrams: 200 }), entry({ id: 'b', date: y, meal: 'dinner', planned: true, skipped: true }), entry({ id: 'c', date: yy, planGrams: 200, grams: 100 }), entry({ id: 'd', date: yy, meal: 'dinner' })] });
    await p.goto(`${U}/insights`); await p.getByTestId('plan-followed').waitFor(); const t = await p.getByTestId('plan-followed').innerText(); check('Progress shows how well the meal plan was followed', /2\s*of\s*3\s*planned meals eaten/.test(t) && !/NaN/.test(t), t); await shot(p, 'followed');
    await seed(p, { entries: [entry({ date: y })] }); await p.goto(`${U}/insights`); await p.waitForTimeout(1200); check('nothing about a plan when nothing was planned', !(await p.getByTestId('plan-followed').count()));
  }],
  ['cooking', async (p) => {
    await seed(p); await p.goto(`${U}/add?date=${key()}`); await p.getByRole('textbox').first().fill('cod flesh only baked'); await p.getByText(/Cod/).first().waitFor(); await p.waitForTimeout(800); await p.getByText(/^Cod/).first().click();
    await p.getByTestId('cooked-how').waitFor(); const before = await p.getByTestId('sheet-summary').innerText(); await p.getByTestId('cooked-how').getByRole('button', { name: 'Grilled' }).click(); await p.waitForTimeout(400);
    const after = await p.getByTestId('sheet-summary').innerText(); check('changing how it was cooked changes the numbers', before !== after && (await p.getByTestId('cooked-how').getByRole('button', { name: 'Grilled' }).getAttribute('aria-pressed')) === 'true', `${before} ${after}`); await shot(p, 'cooking');
  }],
  ['tin', async (p) => {
    await seed(p); await p.goto(`${U}/add?date=${key()}`); await p.getByRole('textbox').first().fill('kidney beans canned drained solids'); await p.waitForTimeout(1500); await p.getByText(/kidney/i).first().click();
    await p.getByTestId('tin-how').waitFor(); const a = await p.getByTestId('sheet-summary').innerText(); const other = p.getByTestId('tin-how').locator('[aria-pressed="false"]').first(); await other.click(); await p.waitForTimeout(400); check('a tin can be drained or with the liquid', a !== (await p.getByTestId('sheet-summary').innerText()), a); await shot(p, 'tin');
  }],
  ['products', async (p) => {
    const spread = pack(1, 'Hazelnut spread', 'Testa', '3017620422003', 539);
    await p.route('**/api/foods?**', (r) => { const u = r.request().url(); return json(/others=1/.test(u) ? { foods: [pack(2, 'Hazelnut spread', 'Testa', '4008400404127', 546), pack(3, 'Hazelnut spread', 'Testa', '80177173000', 530)] } : /barcode=/.test(u) ? { food: spread } : { foods: [spread, pack(4, 'Hazelnut spread', 'Otra', '5000159407236', 560), pack(5, 'Cocoa hazelnut spread', 'Nutso', '8410000000003', 510)], hasMore: false })(r); });
    await seed(p, { groceryLists: [{ id: 'l1', name: 'Shop', createdAt: Date.now(), updatedAt: Date.now(), source: 'manual', status: 'active', items: [{ id: 'i1', name: 'Hazelnut spread', qty: 1, unit: 'jar', aisle: 'Other', manual: true }] }] });
    await p.goto(`${U}/barcode?code=3017620422003`); await p.waitForTimeout(800); await p.locator('#bc').fill('3017620422003'); await p.getByRole('button', { name: 'Find' }).click();
    await p.getByTestId('sheet-summary').waitFor(); await p.getByText('More options').first().click(); await p.getByTestId('product-compare').click(); await p.getByText('Similar products').last().waitFor(); const t = await p.getByTestId('product-compare-list').innerText();
    check('the same product in another country is compared', /other countries/.test(t) && /Germany/.test(t) && /546 kcal/.test(t) && /barcode from France/.test(t), t); check('similar products from other makers are offered', /Otra/.test(t) && /Nutso/.test(t), t); await shot(p, 'compare');
    await p.goto(`${U}/grocery`); await p.getByTestId('grocery-row-open').first().click(); await p.getByText('Hazelnut spread').first().click(); await p.getByTestId('item-sheet').waitFor(); await p.getByTestId('item-pick-product').click(); await p.getByTestId('pick-product').getByText(/Otra/).first().click(); await p.waitForTimeout(400);
    const i = (await st(p)).groceryLists[0].items[0]; check('a grocery item can be linked to the exact product', i.product?.code === '5000159407236' && i.brand === 'Otra', JSON.stringify(i)); await shot(p, 'picked'); await p.getByRole('button', { name: 'Remove product' }).click(); await p.waitForTimeout(300); check('and unlinked again', !(await st(p)).groceryLists[0].items[0].product);
  }],
  ['switches', async (p) => {
    await seed(p); await p.goto(`${U}/settings#notifications`); await p.getByTestId('social-like').getByRole('switch').click(); await p.waitForTimeout(300); check('likes can be switched off on their own', JSON.stringify((await st(p)).settings.reminders?.socialOff) === '["like"]', JSON.stringify((await st(p)).settings.reminders)); await p.getByTestId('social-like').scrollIntoViewIfNeeded(); await shot(p, 'switches');
    await p.getByTestId('social-like').getByRole('switch').click(); await p.waitForTimeout(300); check('and on again', (await st(p)).settings.reminders.socialOff.length === 0);
  }],
  ['equipment', async (p) => {
    const asked = []; await p.route('**/api/workouts?**', (r) => { asked.push(r.request().url()); return json({ workouts: [], hasMore: false })(r); }); await seed(p); await p.goto(`${U}/train`); await p.waitForTimeout(800);
    await p.getByRole('button', { name: /library|browse|find a workout/i }).first().click().catch(() => 0); await p.getByRole('button', { name: /filter/i }).first().click(); await p.getByText('Equipment I have').first().click().catch(() => 0); await p.getByRole('button', { name: 'Kettlebell', exact: true }).click(); await shot(p, 'equipment');
    await p.getByRole('button', { name: /show|apply|done/i }).last().click().catch(() => 0); await p.waitForTimeout(900); check('workouts can be found by equipment', asked.some((u) => /have=kettlebells/.test(u) && /uses=1/.test(u)), asked.slice(-2).join(' '));
  }],
  ['recipe', async (p) => {
    const asked = [], card = { id: 'nutivili:1', name: 'Chicken and rice bake', meal: 'dinner', minutes: 50, servings: 4, kcal: 520, protein: 38, carbs: 52, fiber: 3, image: null, plus: false, source: 'x' };
    const full = { ...card, servingGrams: 400, totalGrams: 1600, difficulty: 2, level: 'easy', per100: { kcal: 130, protein: 9.5, carbs: 13, fat: 4, fiber: 0.8 }, imageCredit: null, sourceUrl: null, note: null, ingredients: [{ text: '500 g chicken breast', grams: 500 }, { text: '300 g white rice', grams: 300 }, { text: '200 ml milk', grams: 200 }, { text: '50 g butter', grams: 50 }], steps: [{ text: 'Chop the chicken and wash the rice.' }, { text: 'Bake for 35 minutes.', minutes: 35, oven_c: 200 }] };
    await p.route('**/api/recipes?*', (r) => { const u = r.request().url(); asked.push(u); return json(/id=/.test(u) ? { recipe: full } : /count=1/.test(u) ? { total: 1, more: false } : { recipes: [card], hasMore: false })(r); });
    await seed(p); await p.goto(`${U}/recipes`); await p.getByTestId('cook-list').waitFor(); await p.getByRole('button', { name: /^Filter/ }).click(); await p.getByTestId('filter-panel').getByRole('button', { name: 'Chinese', exact: true }).click(); await p.getByTestId('filter-panel').getByRole('button', { name: /No cooking/ }).click(); await shot(p, 'recipe-filters'); await p.getByTestId('filter-apply').click(); await p.waitForTimeout(500);
    check('recipes can be found by cuisine and by cooking time', asked.some((u) => /cuisine=chinese/i.test(u) && /cook=0/.test(u)), asked.slice(-2).join(' ')); await p.getByTestId('cook-list').locator('li button').first().click(); await p.getByTestId('cook-split').waitFor();
    const split = await p.getByTestId('cook-split').innerText(); check('a recipe shows prep and cooking time apart', /Prep 15 min · Cook 35 min/.test(split), split); await shot(p, 'recipe'); await p.getByTestId('cook-swaps').click(); await p.waitForTimeout(300); const t = await text(p);
    check('it offers stand-ins for what’s missing', /soy milk|oat milk|olive oil/i.test(t), t); check('and says how to cook chicken and keep rice safely', /74\s*°C/.test(await p.getByTestId('cook-safety').innerText()) && /rice/i.test(await p.getByTestId('cook-safety').innerText()), await p.getByTestId('cook-safety').innerText()); await p.getByTestId('cook-safety').scrollIntoViewIfNeeded(); await shot(p, 'safety');
  }],
], { at: 3 });
