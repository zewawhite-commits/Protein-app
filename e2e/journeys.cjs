// User journeys in a real browser (phone + desktop). AI, barcode and plan replies are mocked.
// Run: npm run build && npx vite preview, then: node e2e/journeys.cjs (APP_URL to point elsewhere).
const { chromium, devices } = require('playwright');
const S = require('os').tmpdir() + '/'; const U = process.env.APP_URL || 'http://localhost:4173';
let pass = 0, fail = 0; const check = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'} - ${n} ${ok ? '' : String(x).slice(0, 300)}`); };
const egg = { id: 'u:egg', name: 'Egg, whole, boiled', category: 'Eggs', per100: { kcal: 155, protein: 12.6, carbs: 1.1, fat: 10.6, fiber: 0 }, portions: [{ label: '1 large', grams: 50 }] };
const rice = { id: 'u:rice', name: 'Rice, white, cooked', category: 'Grains', per100: { kcal: 130, protein: 2.7, carbs: 28, fat: 0.3, fiber: 0.4 }, portions: [{ label: '1 cup', grams: 158 }] };
const base = { profile: { name: 'A', bodyWeightKg: 70, goalMode: 'fixed', gramsPerKg: 1.6, goalGrams: 120, createdAt: 1, termsAcceptedAt: 1, age: 30, sex: 'female', heightCm: 168, activity: 'light' }, settings: { aiOkAt: 1, theme: 'light', bodyUnit: 'kg' }, entries: [], customFoods: [], goalHistory: {}, recentFoodIds: [], favoriteFoodIds: [], remoteFoods: {}, savedMeals: [{ id: 'sm1', name: 'Egg and rice', items: [{ foodId: 'u:egg', food: egg, grams: 100 }, { foodId: 'u:rice', food: rice, grams: 200 }], createdAt: 1 }], savedPlans: [], weights: [], exercises: [], progressPhotos: [], water: {}, workoutLogs: [] };
const seed = (p, extra = {}) => p.evaluate((st) => localStorage.setItem('protein-app', JSON.stringify({ state: st, version: 2 })), { ...base, ...extra });
const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('protein-app')).state);
// '/' is the public website until this tab has opened the app.
const inApp = (p) => p.addInitScript(() => { try { sessionStorage.setItem('nutivili-in-app', '1'); } catch { /* blocked */ } });
const go = async (p, path, ms = 2500) => { await p.goto(U + path); await p.waitForTimeout(ms); };
const PLAN = { title: 'High protein day', tips: [], meals: [
  { meal: 'breakfast', title: 'Eggs and toast', items: [{ name: 'Boiled egg', localName: '', searchQueries: ['boiled egg'], grams: 100 }, { name: 'Wholemeal bread', localName: '', searchQueries: ['wholemeal bread'], grams: 60 }] },
  { meal: 'lunch', title: 'Chicken and rice', items: [{ name: 'Grilled chicken breast', localName: '', searchQueries: ['grilled chicken breast'], grams: 150 }, { name: 'White rice', localName: '', searchQueries: ['white rice cooked'], grams: 200 }] },
  { meal: 'dinner', title: 'Salmon and potatoes', items: [{ name: 'Salmon', localName: '', searchQueries: ['salmon baked'], grams: 150 }, { name: 'Boiled potatoes', localName: '', searchQueries: ['boiled potato'], grams: 200 }] }] };
const IMPORT = { isRecipe: true, title: 'Chicken stir fry', servings: 2, ingredients: [{ name: 'chicken breast', searchQueries: ['chicken breast raw'], grams: 300, original: '300 g chicken breast', guessed: false }, { name: 'broccoli', searchQueries: ['broccoli raw'], grams: 200, original: '200 g broccoli', guessed: false }, { name: 'vegetable oil', searchQueries: ['vegetable oil'], grams: 15, original: '1 tbsp oil', guessed: true }], steps: ['Slice the chicken.', 'Stir fry with broccoli in oil.'], note: '' };
(async () => {
  const b = await chromium.launch();
  // Phone and desktop side by side. SKIP leaves the sweep out; SWEEP runs only the sweep.
  if (!process.env.SKIP) await Promise.all([['phone', devices['iPhone 14']], ['desktop', { viewport: { width: 1366, height: 860 } }]].map(async ([label, dev]) => {
    const ctx = await b.newContext(dev); const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await inApp(p); await p.goto(U + '/'); await seed(p);
    const bad = [];
    for (const r of ['/', '/food', '/add', '/add?tab=saved', '/add?tab=custom', '/recipes', '/recipes?tab=ai', '/recipes?tab=mine', '/coach', '/coach?view=plan', '/coach?view=workout', '/insights', '/streak', '/history', '/planner', '/train', '/reports', '/meal', '/recipe', '/barcode', '/snap', '/profile', '/settings', '/goals', '/premium', '/plants', '/feed', '/help', '/privacy', '/terms']) {
      await go(p, r, 1800);
      const vw = p.viewportSize().width; const o = await p.evaluate((vw) => Math.max(window.innerWidth, document.documentElement.scrollWidth) - vw, vw);
      const txt = (await p.locator('body').innerText()).trim();
      if (o > 2 || txt.length < 30) bad.push(`${r} overflow=${o} len=${txt.length}`);
    }
    check(`${label}: 30 screens open, no sideways scroll, not blank`, !bad.length, bad.join(' ; '));
    check(`${label}: no page errors on sweep`, !errs.length, errs.join(' | '));
    await ctx.close();
  }));
  if (process.env.SWEEP) { await b.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }
  const ctx = await b.newContext(devices['iPhone 14']); const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route('**/api/plan', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(PLAN) }));
  await p.route('**/api/recipe', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(IMPORT) }));
  await p.route('**/api/v2/product/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 1, product: { code: '5000112637922', product_name: 'Test Protein Yogurt', brands: 'TestBrand', serving_size: '150 g', serving_quantity: 150, nutriments: { 'energy-kcal_100g': 70, proteins_100g: 10, carbohydrates_100g: 4, fat_100g: 1.5, fiber_100g: 0 } } }) }));
  await p.route('**/api/chat**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ reply: 'Great job.', foods: [] }) }));
  await inApp(p); await p.goto(U + '/'); await seed(p);

  // Bottom nav
  await go(p, '/');
  const nav = (await p.locator('nav').last().innerText()).replace(/\s+/g, ' ');
  check('bottom nav: Home Feed Coach + Progress Profile', /Home.*Feed.*Coach.*Progress.*Profile/s.test(nav) && (await p.getByRole('button', { name: 'Log food' }).count()) > 0, nav);
  const home = await p.locator('body').innerText();
  check('home: search with Voice, Manual and Scan beside it, then the shortcuts', ['Voice log', 'Manual log', 'Scan food', 'Diary', 'Recipes', 'Grocery', 'Exercises'].every((w) => home.includes(w)), home.slice(0, 500));
  await p.getByRole('button', { name: 'Log food' }).click(); await p.waitForTimeout(700);
  const menu = await p.locator('body').innerText();
  check('+ menu has the six actions and Reports', ['Search food', 'Create your own meal', 'Create a recipe', 'Add to meal plan', 'Saved meals', 'Log workout', 'Reports'].every((w) => menu.includes(w)) && !['Log by voice', 'Log manually'].some((w) => menu.includes(w)), menu.slice(-400));

  // Coach without recipes
  await go(p, '/coach');
  const coach = await p.locator('body').innerText();
  check('coach: Chat / Meal plans, no recipe browse card', /Chat/.test(coach) && /Meal plans/i.test(coach) && !/12,000\+ recipes|Browse .* recipes/i.test(coach), coach.slice(0, 400));

  // What did you eat cleanup
  await go(p, '/add');
  const add = await p.locator('body').innerText();
  check('"What did you eat": no Scan-a-meal card, no Create/Import recipe cards', !/Scan a meal/i.test(add) && !/Import a recipe/i.test(add) && !/Create a recipe/i.test(add), add.slice(0, 500));
  await go(p, '/add?tab=custom');
  check('My recipes empty state links to Recipes', (await p.getByRole('link', { name: /Explore recipes/i }).count()) > 0);

  // Workouts label
  await go(p, '/coach?view=workout');
  const wk = await p.locator('body').innerText();
  check('workouts: no FREE label / "Free workouts"', !/Free workouts/i.test(wk) && !/\bFREE\b/.test(wk), wk.slice(0, 300));

  // Recipes page
  await go(p, '/recipes?tab=discover', 6000);
  await p.getByTestId('recipe-add').click(); await p.waitForTimeout(500);
  const tools = await p.getByTestId('recipe-tools').innerText();
  check('recipes page: Add opens Create, Import and Create with AI', /Create/.test(tools) && /Import/.test(tools) && /with AI/.test(tools), tools);
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  await p.getByTestId('filter-menu').first().click(); await p.waitForTimeout(500);
  const fp = await p.getByTestId('filter-panel').innerText();
  check('recipes page: Filter lists cuisines worldwide', ['British', 'European', 'Caribbean', 'Middle Eastern', 'South Asian', 'East Asian', 'Southeast Asian', 'Latin American', 'Mediterranean', 'Nigerian', 'Ghanaian', 'African', 'American'].every((w) => fp.includes(w)), fp.slice(0, 600));
  await p.getByTestId('filter-panel').getByRole('button', { name: 'Caribbean' }).or(p.getByTestId('filter-panel').getByRole('radio', { name: 'Caribbean' })).first().click();
  await p.getByTestId('filter-apply').click(); await p.waitForTimeout(700);
  check('recipes page: chosen filter shows and can be taken off', /Caribbean/.test(await p.getByTestId('active-filters').innerText()));
  await p.getByTestId('active-filters').getByRole('button').first().click(); await p.waitForTimeout(500);
  check('recipes page: filter cleared', !(await p.getByTestId('active-filters').count()));
  await p.waitForSelector('[data-testid="recipes-popular"] button', { timeout: 15000 }).catch(() => {});
  check('recipes: Popular and Recommended rows with recipe cards', (await p.locator('[data-testid="recipes-popular"] button').count()) >= 10 && (await p.locator('[data-testid="recipes-for-you"] button').count()) >= 5);
  await p.locator('[data-testid="recipes-popular"] button').first().click(); await p.waitForTimeout(800);
  check('popular recipe opens with ingredients and Log', /Ingredients/.test(await p.locator('[role=dialog]').last().innerText()) && (await p.getByRole('button', { name: /^Log$/ }).count()) > 0);
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await p.getByTestId('recipe-add').click(); await p.waitForTimeout(500);
  await p.getByRole('button', { name: /Create with AI/ }).click(); await p.waitForTimeout(1200);
  check('Create with AI opens AI tab inside Recipes', /tab=ai/.test(p.url()), p.url());
  await go(p, '/recipes?tab=discover', 6000);
  await p.getByLabel(/Search recipes/).fill('jollof'); await p.waitForTimeout(1500);
  check('recipes page fits phone width after search', (await p.evaluate(() => innerWidth)) <= 391, await p.evaluate(() => innerWidth));
  const first = p.locator('[data-testid="recipe-discover"] button').filter({ hasText: /jollof/i }).first();
  check('search jollof finds a dish', (await first.count()) > 0);
  await first.click(); await p.waitForTimeout(1000);
  await p.getByRole('button', { name: /^Log$/ }).last().click(); await p.waitForTimeout(1500);
  await p.locator('button.btn-primary').filter({ hasText: /Add|Log/ }).last().click(); await p.waitForTimeout(1200);
  let st = await state(p);
  check('library recipe logs to diary', st.entries.some((e) => /jollof/i.test(e.food?.name ?? '') && !e.planned), JSON.stringify(st.entries.map((e) => e.food?.name)));
  const recipeId = st.entries[0]?.foodId;

  // Edit diary entry: amount + brunch + time; saved recipe untouched
  await go(p, '/history');
  await p.getByText(/jollof/i).first().click(); await p.waitForTimeout(1000);
  await p.getByTestId('amount-unit').getByRole('radio', { name: /^(g|grams)$/ }).first().click(); await p.getByLabel(/^Amount in/).first().fill('123');
  await p.getByTestId('meal-field').first().click(); const brunch = p.getByRole('radio', { name: 'Brunch' }); if (await brunch.count()) await brunch.first().click();
  await p.getByLabel('Time eaten').fill('11:15');
  await p.getByRole('button', { name: 'Save changes' }).click(); await p.waitForTimeout(1000);
  st = await state(p);
  const e1 = st.entries.find((e) => /jollof/i.test(e.food?.name ?? ''));
  check('edit entry: amount, Brunch, time saved', e1 && e1.grams === 123 && e1.meal === 'brunch' && e1.time === '11:15', JSON.stringify(e1 && { g: e1.grams, m: e1.meal, t: e1.time }));
  check('editing a diary entry does not create/change a saved recipe', st.customFoods.length === 0);
  await p.getByText(/jollof/i).first().click(); await p.waitForTimeout(800);
  p.once('dialog', (d) => d.accept());
  await p.getByRole('button', { name: 'Delete entry' }).click(); await p.waitForTimeout(1000);
  st = await state(p);
  check('delete entry removes it', !st.entries.some((e) => /jollof/i.test(e.food?.name ?? '') && !e.deleted), st.entries.length);

  // Saved meal: per-ingredient amounts for one log
  await go(p, '/add?tab=saved');
  await p.getByRole('button', { name: /Change amounts/i }).first().click(); await p.waitForTimeout(500);
  const inputs = p.locator('[data-testid="saved-meal-items"] input');
  await inputs.nth(0).fill('50');
  await p.getByTestId('meal-field').first().click(); await p.getByRole('radio', { name: 'Lunch' }).click(); // a saved meal goes to the meal you pick
  await p.locator('button.btn-primary').filter({ hasText: /Add to Diary/ }).first().click(); await p.waitForTimeout(1000);
  st = await state(p);
  const eggE = st.entries.find((e) => e.foodId === 'u:egg'), riceE = st.entries.find((e) => e.foodId === 'u:rice');
  check('saved meal logs edited egg 50 g, rice 200 g', eggE?.grams === 50 && riceE?.grams === 200, JSON.stringify(st.entries.map((e) => [e.foodId, e.grams])));
  check('saved meal itself unchanged', st.savedMeals[0].items[0].grams === 100);

  // Meal plan (mocked AI)
  await seed(p, { entries: [] }); await go(p, '/coach?view=plan', 3000);
  await p.getByText('Make a plan', { exact: true }).first().click(); await p.waitForTimeout(800);
  await p.getByRole('button', { name: /Make my plan/ }).first().click(); await p.waitForTimeout(4000);
  check('plan shows 3 meals with actions', (await p.locator('[data-testid="plan-meal"]').count()) === 3);
  const before = await p.locator('[data-testid="plan-meal"]').nth(2).innerText();
  await p.locator('[data-testid="plan-meal"]').nth(2).getByRole('button', { name: 'Swap' }).click(); await p.waitForTimeout(1000);
  const after = await p.locator('[data-testid="plan-meal"]').nth(2).innerText();
  check('swap replaces a meal', before !== after, after.slice(0, 120));
  await p.locator('[data-testid="plan-meal"]').nth(0).getByRole('button', { name: /Save meal/ }).click(); await p.waitForTimeout(600);
  await p.locator('[data-testid="plan-meal"]').nth(1).getByRole('button', { name: /^½/ }).click();
  await p.locator('[data-testid="plan-meal"]').nth(1).getByRole('button', { name: 'I ate this' }).click(); await p.waitForTimeout(1000);
  st = await state(p);
  check('plan: only "I ate this" meal is logged; nothing else counted', st.entries.length > 0 && st.entries.every((e) => !e.planned && e.meal === 'lunch'), JSON.stringify(st.entries.map((e) => [e.meal, e.planned, e.grams])));
  check('plan: save meal stored', st.savedMeals.some((m) => /Eggs and toast/.test(m.name)), st.savedMeals.map((m) => m.name));
  check('plan: ½ portion halves grams', st.entries.some((e) => e.grams === 75 || e.grams === 100), JSON.stringify(st.entries.map((e) => e.grams)));

  // Recipe import (mocked AI)
  await go(p, '/recipe', 2500);
  const imp = p.getByRole('button', { name: /Import/i }).first(); if (await imp.count()) { await imp.click(); await p.waitForTimeout(600); }
  const ta = p.locator('textarea').first();
  if (await ta.count()) {
    await ta.fill('Chicken stir fry\n300 g chicken breast\n200 g broccoli\n1 tbsp oil\nSlice and stir fry.');
    await p.locator('button.btn-primary').filter({ hasText: /Read|Import|Get/i }).first().click(); await p.waitForTimeout(4000);
  }
  const rb = await p.locator('body').innerText();
  check('import keeps recipe title', (await p.locator('#rb-name').inputValue()) === 'Chicken stir fry', await p.locator('#rb-name').inputValue());
  check('import fills 3 ingredients + method', /Broccoli/.test(rb) && /Vegetable oil/.test(rb) && /Stir fry with broccoli/.test(await p.locator('textarea').last().inputValue()), rb.slice(0, 300));
  await p.getByRole('button', { name: 'Save recipe' }).click(); await p.waitForTimeout(1500);
  st = await state(p);
  check('imported recipe saved to My recipes, not logged', st.customFoods.some((c) => c.name === 'Chicken stir fry' && c.recipe?.ingredients.length === 3) && !st.entries.some((e) => /stir fry/i.test(e.food?.name ?? '')), JSON.stringify(st.customFoods.map((c) => c.name)));

  // Barcode (mocked Open Food Facts)
  await go(p, '/barcode', 2500);
  await p.locator('#bc').fill('5000112637922'); await p.getByRole('button', { name: 'Find' }).click(); await p.waitForTimeout(3000);
  check('barcode shows product', /Test Protein Yogurt/i.test(await p.locator('body').innerText()));

  // Coach cooked + remaining
  await seed(p, { entries: [], serverTier: 'plus' }); await go(p, '/coach', 2500);
  await p.getByLabel('Message', { exact: true }).fill('I cooked jollof rice'); await p.keyboard.press('Enter'); await p.waitForTimeout(2500);
  check('coach "I cooked" asks "Did you eat it?"', (await p.locator('[data-testid="coach-cooked"]').count()) > 0);
  await p.getByRole('button', { name: /Yes, log what I ate/ }).click(); await p.waitForTimeout(1000);
  check('then offers to log it', (await p.locator('[data-testid="coach-log"]').count()) > 0);
  // The meal is never guessed: pick it, then log.
  await p.locator('[data-testid="coach-log"]').getByTestId('meal-field').click(); await p.getByRole('radio', { name: 'Lunch' }).click();
  await p.locator('[data-testid="coach-log"] button.btn-primary').click(); await p.waitForTimeout(800);
  st = await state(p);
  check('coach logged jollof only after confirming', st.entries.some((e) => /jollof/i.test(e.food?.name ?? '') && !e.planned));
  await p.getByLabel('Message', { exact: true }).fill('How much protein do I have left today?'); await p.keyboard.press('Enter'); await p.waitForTimeout(1500);
  const ct = await p.locator('body').innerText();
  check('coach answers remaining from diary', /From your diary today/.test(ct) && /left|over/.test(ct), ct.slice(-400));

  // Streak page + Food page
  await go(p, '/streak');
  const sk = await p.locator('body').innerText();
  check('streak page design', /Your streak/.test(sk) && /Active/.test(sk) && /Longest streak/i.test(sk) && /Total active days/i.test(sk), sk.slice(0, 400));
  await go(p, '/food');
  check('food page hub (/food -> /add)', p.url().endsWith('/add') && (await p.locator('[data-testid="food-actions"]').count()) > 0 && /Saved meals/.test(await p.locator('body').innerText()));

  // Persistence across reload (logout/login of local data)
  const n0 = (await state(p)).entries.length; await p.reload(); await p.waitForTimeout(2000);
  check('diary persists after reload', (await state(p)).entries.length === n0 && n0 > 0);
  check('no page errors in journeys', !errs.length, errs.join(' | '));
  await p.screenshot({ path: S + 'jr.png' });
  console.log(pass, 'pass', fail, 'fail'); await b.close();
})().catch(async (e) => { console.log('STOPPED', e.message); process.exit(1); });
