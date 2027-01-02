/* Units, week start, Ramadan times, Jain diet, and the gym tools: plates, muscles, lighter weeks. */
const { run, U, key, entry } = require('./kit.cjs');
const egg = (o = {}) => ({ id: 'e1', date: key(0), meal: 'lunch', grams: 100, loggedAt: Date.now() - 3e5, createdAt: 1, food: { id: 't:1', name: 'Test rice', source: 'usda', per100: { protein: 10, kcal: 500, carbs: 50, fat: 10, fiber: 2 }, portions: [] }, ...o });
const live = (o = {}) => ({ name: 'Gym', startedAt: Date.now() - 6e5, pausedMs: 0, rest: 60, exercises: [{ key: 'k', name: 'Barbell Squat', muscle: 'Legs', kind: 'strength', sets: Array.from({ length: 5 }, () => ({ done: false, weightKg: 100, reps: 5 })) }], ...o });
const pad = (n) => String(n).padStart(2, '0');
run('my-choices', ({ check, seed, st, text, shot }) => [
  ['units', async (p) => {
    await seed(p, { entries: [egg()], weights: [{ date: key(0), kg: 72.5 }], water: { [key(0)]: 1500 } });
    await p.goto(`${U}/`); check('starts in kcal', /kcal/.test(await text(p)));
    await p.goto(`${U}/settings?s=tracking`); const pick = async (n) => { const b = p.getByRole('button', { name: n, exact: true }).or(p.getByRole('radio', { name: n, exact: true })).or(p.getByRole('tab', { name: n, exact: true })).first(); await b.scrollIntoViewIfNeeded(); await b.click(); };
    for (const n of ['stone', 'kJ', 'fl oz', 'Sun']) await pick(n);
    await shot(p, 'settings'); const s = (await st(p)).settings; check('the four choices are kept', s.stone && s.bodyUnit === 'lb' && s.energyUnit === 'kJ' && s.waterUnit === 'oz' && s.weekStart === 0, JSON.stringify(s));
    for (const [at, name] of [['/', 'home'], ['/history', 'diary'], ['/insights', 'progress'], ['/add?q=egg', 'add'], ['/reports', 'reports'], ['/food/t%3A1', 'food']]) {
      await p.goto(`${U}${at}`); await p.waitForTimeout(900); const t = await text(p); await shot(p, name);
      check(`${name} has no kcal left`, !/\d\s*kcal\b/i.test(t) && !/\bkcal (left|eaten|over)/i.test(t), t.match(/.{0,50}kcal.{0,30}/i)?.[0]);
      if (name === 'home') check('home shows kJ', /2,092/.test(t) && /kJ/.test(t), t.slice(0, 400));
      if (name === 'progress') check('weight is in stone', /11 st 5\.8 lb/.test(t), t.match(/.{0,40}\bst\b.{0,20}/)?.[0]);
    }
    check('nothing stored has changed', (await st(p)).entries[0].food.per100.kcal === 500 && (await st(p)).weights[0].kg === 72.5);
  }],
  ['quick kj', async (p) => {
    await seed(p, { settings: { energyUnit: 'kJ' } }); await p.route('**/api/foods?*', (r) => r.fulfill({ json: { foods: [], hasMore: false } })); await p.goto(`${U}/add?q=zzqy&meal=lunch`); const box = p.getByLabel('Calories', { exact: true });
    await p.getByRole('button', { name: 'Enter it yourself' }).click(); await p.getByRole('button', { name: /quick|calories/i }).first().click(); await box.waitFor();
    if (await box.count()) { const sheet = p.getByRole('dialog').last(); await sheet.getByRole('button', { name: /Choose meal|Which meal|Meal/i }).first().click(); await p.getByTestId('meal-list').getByRole('radio').nth(1).click(); await box.fill('2092'); await p.waitForTimeout(200); check('typing kJ shows kJ', /2,092 kJ/.test(await p.getByTestId('quick-preview').innerText())); await shot(p, 'quick'); await p.getByRole('button', { name: /^Add 2,092/ }).click(); await p.waitForTimeout(300); const e = (await st(p)).entries.at(-1); check('and saves it as 500 kcal', Math.abs((e.food.per100.kcal * e.grams) / 100 - 500) < 1, JSON.stringify(e.food.per100)); }
    else check('the quick calories box opens', false);
  }],
  ['week', async (p) => {
    await seed(p, { settings: { weekStart: 6 } }); await p.goto(`${U}/history?view=week`); await p.waitForTimeout(600); const t = await text(p); check('the week starts on Saturday', /S\s+\d+[\s\S]{0,40}S\s+\d+[\s\S]{0,40}M\s+\d+/.test(t) || /Sat[\s\S]*Sun[\s\S]*Mon/.test(t), t.slice(0, 500)); await shot(p, 'week');
  }],
  ['ramadan', async (p) => {
    const now = new Date(), h = now.getHours(), at = h >= 4 && h < 20; const suhoor = `${pad(Math.max(0, h - 3))}:00`, iftar = `${pad(Math.min(23, h + 3))}:30`;
    await seed(p, {}); await p.goto(`${U}/insights#fasting`); const c = p.getByRole('region', { name: 'Fasting' }).first(); await c.scrollIntoViewIfNeeded(); await c.getByRole('button', { name: 'Start fast' }).click();
    await p.getByRole('switch', { name: 'Ramadan times' }).click(); await p.getByLabel('Suhoor ends').fill(suhoor); await p.getByLabel('Iftar').fill(iftar); await p.waitForTimeout(300); await shot(p, 'ramadan-sheet');
    const s = (await st(p)).settings; check('times are kept and the meals renamed', s.ramadan.on && s.ramadan.iftar === iftar && s.mealSetup.names.breakfast === 'Suhoor' && s.mealSetup.names.dinner === 'Iftar', JSON.stringify([s.ramadan, s.mealSetup]));
    await p.goto(`${U}/`); await p.waitForTimeout(500); if (at) check('Home counts down to iftar', /Fasting until iftar/.test(await text(p)), (await text(p)).slice(0, 600)); await p.getByTestId('ramadan-now').scrollIntoViewIfNeeded(); await shot(p, 'ramadan-home');
    await p.goto(`${U}/history`); await p.waitForTimeout(400); check('the Diary says Suhoor and Iftar', /Suhoor/.test(await text(p)) && /Iftar/.test(await text(p)));
    await p.goto(`${U}/`); await p.getByRole('button', { name: 'Ramadan times' }).first().click(); await p.getByRole('switch', { name: 'Ramadan times' }).click(); await p.waitForTimeout(300); check('switching off puts the names back', !Object.keys((await st(p)).settings.mealSetup?.names ?? {}).length);
  }],
  ['jain', async (p) => {
    await seed(p, { profile: { diet: 'jain' } }); await p.goto(`${U}/recipes`); await p.waitForTimeout(1200); const t = await text(p); await shot(p, 'jain');
    check('recipes open for a Jain diet', /recipes?/i.test(t)); await p.goto(`${U}/add?q=potato`); await p.waitForTimeout(900); check('potato is held back, and it says so', /hidden|don.t fit|not .*vegetarian|show/i.test(await text(p)), (await text(p)).slice(0, 500));
    await p.goto(`${U}/settings?s=diet`); await p.waitForTimeout(300); check('Settings lists Jain', /Jain/.test(await text(p)));
  }],
  ['plates', async (p) => {
    await seed(p, { activeWorkout: live() }); await p.goto(`${U}/workout`); await p.getByRole('button', { name: 'Plates' }).click(); const d = p.getByTestId('plates');
    check('100 kg is 25 + 15 a side', /Each side: 25 \+ 15 kg/.test(await d.innerText()), await d.innerText()); await shot(p, 'plates');
    await p.getByRole('button', { name: '25', exact: true }).click(); check('without 25s it is 2 × 20', /Each side: 2 × 20 kg/.test(await d.innerText()), await d.innerText()); await p.getByLabel('Total weight in kg').fill('61'); await p.waitForTimeout(200); check('it says when it can’t be made', /1 kg under/.test(await d.innerText()), await d.innerText());
  }],
  ['lighter', async (p) => {
    await seed(p, {}); await p.goto(`${U}/workout`); await p.getByTestId('lighter-row').click(); await shot(p, 'lighter-sheet'); await p.getByRole('button', { name: 'Start one this week' }).click(); await p.waitForTimeout(300); check('this week is a lighter one', /This week is a lighter one/.test(await text(p)));
    await seed(p, { activeWorkout: live(), settings: { lighterWeeks: { every: 4, from: key(0) } } }); await p.goto(`${U}/workout`); await shot(p, 'lighter-offer'); await p.getByRole('button', { name: 'Make it lighter' }).click(); await p.waitForTimeout(300); const w = (await st(p)).activeWorkout.exercises[0].sets; check('5 sets at 100 kg become 3 at 90', w.length === 3 && w.every((x) => x.weightKg === 90), JSON.stringify(w));
    await p.getByRole('button', { name: 'Undo' }).click(); await p.waitForTimeout(300); check('undo brings them back', (await st(p)).activeWorkout.exercises[0].sets.length === 5);
  }],
  ['muscles', async (p) => {
    await seed(p, {}); for (const [q, n] of [['Barbell Front Squat', 'front-squat'], ['Banded Row', 'row'], ['Medicine Ball Push-Up', 'pushup']]) {
      await p.goto(`${U}/train?tab=exercises`); await p.getByPlaceholder('Search exercises').fill(q); await p.getByText(q, { exact: true }).first().click(); const m = p.getByTestId('muscle-map'); await m.scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await shot(p, `muscle-${n}`);
      check(`${q} lights its muscles`, (await m.locator('[data-on=main]').count()) > 0, q);
    }
  }],
  ['exact first', async (p) => {
    await p.route('**/api/foods?*', (r) => r.fulfill({ json: { foods: [], hasMore: false } })); await seed(p, {});
    for (const [q, want] of [['orange', 'Orange'], ['almonds', 'Almonds'], ['apple', 'Apple'], ['olives', 'Olives'], ['fries', 'Fries']]) {
      await p.goto(`${U}/add?q=${q}`); await p.getByTestId('row-serving').first().waitFor(); await p.getByTestId('search-web').waitFor(); const t = (await text(p)).split(/\bSort\n/)[1] ?? '';
      const lines = t.split('\n').map((x) => x.trim()).filter(Boolean); check(`"${q}" shows ${want} first`, lines.slice(0, 2).includes(want), lines.slice(0, 8).join(' | ')); if (q === 'orange') { await shot(p, 'orange'); check('no orange dish before the kinds of orange', t.indexOf('Orange beef') < 0 || t.indexOf('Orange beef') > t.indexOf('raw'), t.slice(0, 400)); }
      if (['orange', 'apple'].includes(q)) check(`"${q}": the further search is right under it`, (await p.getByTestId('search-web').boundingBox()).y < 620, JSON.stringify(await p.getByTestId('search-web').boundingBox()));
    }
    await p.goto(`${U}/add?q=zorblax%20crunchy%20bites`); const b = p.getByTestId('search-web'); await b.waitFor(); check('with no match the further search is at the top', (await b.boundingBox()).y < 420, JSON.stringify(await b.boundingBox())); await shot(p, 'nomatch');
    check('and nothing says it is online', !/online|internet|\bweb\b/i.test(await text(p)), (await text(p)).match(/.{0,30}(online|internet|web).{0,20}/i)?.[0]);
  }],
  ['leftovers', async (p) => {
    const dish = entry({ planned: true, meal: 'dinner', grams: 350, food: { ...egg().food, name: 'Chicken curry', source: 'recipe' } }); await seed(p, { premium: { code: 'x', exp: Date.now() + 9e9, plan: 'pro' }, entries: [dish] }); await p.goto(`${U}/planner`);
    await p.getByTestId('plan-leftovers').first().click(); await p.waitForTimeout(300); const e = (await st(p)).entries; const l = e.find((x) => x.id !== 'e1'); check('leftovers go to lunch the next day', l?.date === key(1) && l.meal === 'lunch' && l.planned && l.grams === 350, JSON.stringify(l)); await shot(p, 'leftovers');
    await p.getByRole('button', { name: 'Undo' }).click(); await p.waitForTimeout(200); check('Undo takes them back', (await st(p)).entries.length === 1);
  }],
  ['twice', async (p) => {
    await p.route('**/api/foods?*', (r) => r.fulfill({ json: { foods: [], hasMore: false } })); await seed(p, {}); await p.goto(`${U}/add?q=banana&meal=lunch`); const add = p.getByTestId('food-plus').first();
    await add.click(); await p.waitForTimeout(1500); await p.goto(`${U}/add?q=banana&meal=lunch`); await add.click(); await p.waitForTimeout(700); const t = await text(p); check('says it is there twice', /twice now/.test(t) && (await st(p)).entries.length === 2, t.slice(-300)); await shot(p, 'twice');
    await p.getByRole('button', { name: 'Undo' }).last().click(); await p.waitForTimeout(200); check('Undo removes only the second', (await st(p)).entries.length === 1);
  }],
]);
