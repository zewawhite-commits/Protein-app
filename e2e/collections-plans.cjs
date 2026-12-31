/* Recipe collections, copies of meals, triathlon plan, currency, how amounts were worked out, saving a list as a file. */
const { run, key, food, entry } = require('./kit.cjs');
const fs = require('fs');
const own = { id: 'custom:r1', name: 'My bean stew', category: 'My recipes', state: 'na', source: 'custom', per100: { kcal: 90, protein: 6, carbs: 12, fat: 2 }, portions: [{ label: '1 serving', grams: 300 }], createdAt: 1, updatedAt: 1, recipe: { servings: 2, cookedGrams: 600, ingredients: [{ foodId: 'a', name: 'Beans', grams: 400 }], steps: ['Cook.'] } };
run('plans', ({ U, check, text, st, seed, shot }) => [
  ['collections', async (p) => {
    await seed(p, { customFoods: [own] }); await p.goto(`${U}/my/custom%3Ar1`);
    await p.getByTestId('add-to-collection').click(); await p.getByTestId('collection-new').fill('Quick lunches'); await p.getByTestId('collection-make').click(); await p.waitForTimeout(250);
    check('a collection is made with the recipe in it', (await st(p)).recipeCollections[0]?.name === 'Quick lunches' && (await st(p)).recipeCollections[0].recipeIds[0] === 'custom:r1', JSON.stringify((await st(p)).recipeCollections));
    await p.getByTestId('collection-new').fill('quick lunches'); check('two collections can’t share a name', /already have/.test(await text(p)) && await p.getByTestId('collection-make').isDisabled()); await shot(p, 'pick'); await p.getByRole('button', { name: 'Done' }).click();
    await p.goto(`${U}/recipes?tab=discover`); await p.getByRole('textbox').first().fill('beef tacos'); await p.waitForTimeout(700); await p.getByRole('listitem').getByRole('button').first().click(); await p.getByTestId('add-to-collection').click(); await p.getByTestId('collection-pick').first().click(); await p.getByRole('button', { name: 'Done' }).click();
    check('a dish joins the same collection', (await st(p)).recipeCollections[0].recipeIds.length === 2, JSON.stringify((await st(p)).recipeCollections[0]));
    await p.goto(`${U}/recipes?tab=saved`); await p.getByTestId('collection-row').click(); await p.waitForTimeout(500); let t = await p.getByTestId('collection-sheet').innerText(); await shot(p, 'open');
    check('both show by name with calories', /bean stew/i.test(t) && /taco/i.test(t) && /kcal/.test(t), t);
    await p.getByTestId('collection-rename').click(); await p.getByTestId('collection-name').fill('Lunches'); await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.waitForTimeout(200); check('renamed', (await st(p)).recipeCollections[0].name === 'Lunches');
    await p.getByRole('button', { name: /Take My bean stew out/ }).click(); await p.waitForTimeout(200); check('one recipe comes out, the recipe itself stays', (await st(p)).recipeCollections[0].recipeIds.length === 1 && (await st(p)).customFoods.length === 1);
    await p.getByTestId('collection-recipe').first().click(); await p.waitForTimeout(500); check('tapping one opens it', /taco/i.test(await p.getByRole('dialog').innerText()) && /Ingredients/i.test(await p.getByRole('dialog').innerText()), await text(p));
    await p.reload(); await p.getByTestId('collection-row').click(); await p.getByTestId('collection-delete').click(); await p.waitForTimeout(200); check('deleted, with Undo', (await st(p)).recipeCollections.length === 0 && await p.getByRole('button', { name: 'Undo' }).count() === 1);
    await p.getByRole('button', { name: 'Undo' }).click(); await p.waitForTimeout(200); check('Undo brings it back', (await st(p)).recipeCollections[0]?.recipeIds.length === 1);
  }],
  ['old saved recipes', async (p) => {
    await seed(p); await p.evaluate(() => { localStorage.setItem('nutivili-saved-cook', JSON.stringify([{ id: 'nutivili:1', name: 'Old saved soup', meal: 'lunch', minutes: 20, servings: 2, kcal: 300, protein: 12, image: null, plus: false, source: 'nutivili' }])); });
    await p.goto(`${U}/recipes?tab=saved`); await p.waitForTimeout(500); const s = await st(p);
    check('recipes saved before the update are still there', /Old saved soup/.test(await text(p)) && s.savedCooks.length === 1, await text(p)); await p.reload(); await p.waitForTimeout(400); check('and are not doubled', (await st(p)).savedCooks.length === 1);
  }],
  ['library recipe', async (p) => {
    const r = { id: 'nutivili:7', name: 'Lemon chicken rice', meal: 'dinner', minutes: 30, servings: 2, kcal: 500, protein: 35, image: null, plus: false, source: 'nutivili' };
    await p.route('**/api/recipes?**', (x) => x.fulfill({ json: /[?&]id=/.test(x.request().url()) ? { recipe: { ...r, servingGrams: 400, totalGrams: 800, difficulty: 1, per100: { kcal: 125, protein: 8.75, carbs: 15, fat: 3, fiber: 1 }, ingredients: [{ text: '300 g chicken breast', grams: 300 }, { text: '150 g rice', grams: 150 }], steps: [{ text: 'Cook it.' }], imageCredit: null, sourceUrl: null, note: null } } : { recipes: [r], total: 1 } }));
    await seed(p); await p.goto(`${U}/recipes`); await p.getByRole('textbox').first().fill('lemon chicken'); await p.getByText('Lemon chicken rice').first().click(); await p.getByRole('button', { name: 'Save recipe' }).click(); await p.waitForTimeout(250);
    check('a library recipe is saved to the account', (await st(p)).savedCooks[0]?.name === 'Lemon chicken rice', JSON.stringify((await st(p)).savedCooks));
    await p.getByRole('button', { name: 'More servings' }).click(); check('ingredients scale sensibly', /450 g chicken breast/.test(await text(p)), await text(p));
    await p.getByRole('button', { name: 'Add to diary' }).click(); await p.waitForTimeout(500); const pick = p.getByRole('button', { name: /^Lunch$/ }); if (await pick.count()) await pick.first().click(); await p.getByRole('button', { name: /add to diary/i }).last().click(); await p.waitForTimeout(500);
    const e = (await st(p)).entries[0]; check('found, opened and eaten in one go: one diary entry', (await st(p)).entries.length === 1 && Math.round(e.grams) === 400, JSON.stringify(e)); 
    await p.goto(`${U}/recipes?tab=saved`); await p.waitForTimeout(400); check('it’s under Saved', /Lemon chicken rice/.test(await text(p)));
  }],
  ['copy meal and recipe', async (p) => {
    await seed(p, { customFoods: [own], savedMeals: [{ id: 'm1', name: 'Usual breakfast', createdAt: 1, items: [{ foodId: 'x', food: food('Oats'), grams: 60 }, { foodId: 'y', food: food('Milk'), grams: 200 }] }] }); await p.goto(`${U}/add?tab=saved`); await p.waitForTimeout(400);
    if (!(await p.getByRole('button', { name: 'Duplicate Usual breakfast' }).count())) { const b = p.getByText(/^Saved( meals)?$/).first(); if (await b.count()) await b.click(); }
    await p.getByRole('button', { name: 'Duplicate Usual breakfast' }).click(); await p.waitForTimeout(250); const m = (await st(p)).savedMeals; check('a saved meal can be copied with every food', m.length === 2 && m.every((x) => x.items.length === 2 && x.items[1].grams === 200) && m[0].id !== m[1].id, JSON.stringify(m)); await shot(p, 'meals');
    await p.goto(`${U}/my/custom%3Ar1`); await p.getByRole('button', { name: 'Duplicate' }).click(); await p.waitForTimeout(400); const c = (await st(p)).customFoods; check('a recipe can be copied with its ingredients', c.length === 2 && c.every((x) => x.recipe.ingredients.length === 1) && c.some((x) => /copy/.test(x.name)), JSON.stringify(c.map((x) => x.name)));
  }],
  ['triathlon', async (p) => {
    await seed(p); await p.goto(`${U}/train`); await p.waitForTimeout(600); if (!(await p.getByTestId('tri-open').count())) { for (const n of ['Saved', 'My plan', 'History']) { const b = p.getByRole('radio', { name: n }).or(p.getByRole('tab', { name: n })).or(p.getByRole('button', { name: n, exact: true })); if (await b.count()) { await b.first().click(); await p.waitForTimeout(300); if (await p.getByTestId('tri-open').count()) break; } } }
    await p.getByTestId('tri-open').click(); const t = await p.getByTestId('tri-preview').innerText(); check('the plan is shown before it’s added', /Swim/.test(t) && /Run/.test(t) && /Race day/.test(t), t); await shot(p, 'tri');
    await p.getByTestId('tri-add').click(); await p.waitForTimeout(600); const s = (await st(p)).scheduledWorkouts; check('swims, rides and runs go in the planner', s.length > 40 && ['swim', 'cycle', 'run'].every((a) => s.some((x) => x.activity === a)), s.length); check('nothing is logged by planning', (await st(p)).exercises.length === 0);
    const d = s.map((x) => x.date).sort()[0]; await p.goto(`${U}/history?view=week&date=${d}`); await p.waitForTimeout(500); check('they show in the week planner', /Swim/.test(await text(p)), await text(p)); await shot(p, 'tri-week');
    await p.goto(`${U}/train`); await p.waitForTimeout(500); await p.getByTestId('tri-open').click(); await p.getByTestId('tri-remove').click(); await p.waitForTimeout(500); check('the plan can be stopped', (await st(p)).scheduledWorkouts.length === 0, (await st(p)).scheduledWorkouts.length); await p.getByRole('button', { name: 'Undo' }).click(); await p.waitForTimeout(500); check('and Undo brings it back', (await st(p)).scheduledWorkouts.length === s.length);
  }],
  ['grocery amounts', async (p) => {
    const now = Date.now(); await seed(p, { settings: { priceNoteAt: 1 }, groceryLists: [{ id: 'l1', name: 'Weekly shop', createdAt: now, updatedAt: now, source: 'recipes', status: 'active', items: [{ id: 'i1', name: 'Rice', qty: 500, unit: 'g', aisle: 'Pantry & Grains', from: ['Chicken stew', 'Curry'], parts: [{ from: 'Chicken stew', qty: 300 }, { from: 'Curry', qty: 200 }], price: { amount: 3, qty: 500, cur: 'USD', at: 1 } }] }] });
    await p.goto(`${U}/grocery?list=l1`); await p.getByTestId('grocery-item-open').first().click(); const t = await p.getByTestId('item-sheet').innerText(); check('shows how much each meal needs', /Chicken stew\s*300 g/.test(t) && /Curry\s*200 g/.test(t) && /Added together: 500 g/.test(t), t); await shot(p, 'parts');
    await p.getByTestId('shop-currency').selectOption('GBP'); await p.waitForTimeout(250); const s = await st(p); check('the currency changes on its own', s.settings.currency === 'GBP' && !s.settings.shopCountry, JSON.stringify(s.settings)); check('an old price is kept, never converted', s.groceryLists[0].items[0].price.cur === 'USD' && /isn’t converted/.test(await text(p)), await text(p));
    await p.getByTestId('item-sheet').getByLabel('Unit').waitFor(); await p.keyboard.press('Escape'); await p.getByTestId('list-menu').click(); const [d] = await Promise.all([p.waitForEvent('download'), p.getByTestId('menu-file').click()]); const f = fs.readFileSync(await d.path(), 'utf8'); check('the list saves as a file', /Weekly shop/.test(d.suggestedFilename()) && /Rice/.test(f) && /500 g/.test(f), f);
  }],
]);
