// Plan → eat → diary, in a real browser: planned food is never counted as eaten, and is never counted twice.
// Run: npm run build && npx vite preview, then: APP_URL=http://127.0.0.1:4173 node e2e/diary-plan.cjs
const { chromium, devices } = require('playwright');
const U = process.env.APP_URL || 'http://127.0.0.1:4173', SHOT = process.env.SHOT;
let pass = 0, fail = 0; const check = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'} - ${n}${ok ? '' : ` :: ${String(x).slice(0, 300)}`}`); };
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const food = (id, name, category, kcal, protein, carbs, fat, iron) => ({ id, name, category, per100: { kcal, protein, carbs, fat, fiber: 1, iron }, portions: [] });
const F = { toast: food('t', 'Eggs and toast', 'Eggs', 200, 10, 18, 9, 2), rice: food('r', 'Rice, white, cooked', 'Grains', 130, 2.7, 28, 0.3, 0.2), chicken: food('c', 'Chicken breast, grilled', 'Poultry', 165, 31, 0, 3.6, 1), salmon: food('s', 'Salmon, baked', 'Fish', 200, 22, 0, 12, 0.4), potato: food('p', 'Potatoes, boiled', 'Vegetables', 80, 2, 18, 0.1, 0.3) };
let n = 0; const entry = (f, meal, grams, date, x = {}) => ({ id: `e${++n}`, foodId: f.id, food: { name: f.name, per100: f.per100, category: f.category }, grams, meal, date, loggedAt: 1700000000000 + n, ...x });
const base = { profile: { name: 'A', bodyWeightKg: 70, goalMode: 'fixed', gramsPerKg: 1.6, goalGrams: 120, createdAt: 1, termsAcceptedAt: 1, age: 30, sex: 'female', heightCm: 168, activity: 'light', calorieGoal: 2000 }, settings: { aiOkAt: 1, theme: 'light', bodyUnit: 'kg' }, entries: [], customFoods: Object.values(F).map((f) => ({ ...f, id: `x${f.id}` })), goalHistory: {}, recentFoodIds: [], favoriteFoodIds: [], remoteFoods: {}, savedMeals: [], savedPlans: [], weights: [], exercises: [], progressPhotos: [], water: {}, workoutLogs: [], deleted: {} };
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ ...devices['iPhone 13'] }); const p = await c.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); await p.addInitScript(() => { try { sessionStorage.setItem('nutivili-in-app', '1'); } catch { /* blocked */ } });
  await p.route('**/api/**', (r) => r.fulfill({ json: { foods: [] } })); p.setDefaultTimeout(8000);
  await p.goto(U); const D0 = day(0), D1 = day(1), Y = day(-1);
  const seed = async (entries, date = D0) => { await p.evaluate((st) => localStorage.setItem('protein-app', JSON.stringify({ state: st, version: 2 })), { ...base, entries }); await p.goto(`${U}/history?date=${date}&tab=planned`); await p.getByTestId('day-numbers').waitFor(); };
  const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('protein-app')).state.entries);
  const num = async (id) => { await p.waitForTimeout(150); return Number((await p.getByTestId(id).innerText()).replace(/\D/g, '')); };
  const eaten = () => num('day-kcal-eaten'), planned = () => num('day-kcal-planned');
  const home = async () => { await p.goto(U); await p.waitForTimeout(1300); return (await p.locator('body').innerText()).replace(/,/g, ''); };
  const menu = async (meal) => p.getByTestId(`planned-${meal}`).getByTestId('plan-menu').click();
  const dinner = (x = {}) => [entry(F.salmon, 'dinner', 250, D0, { planned: true, ...x }), entry(F.potato, 'dinner', 250, D0, { planned: true, ...x })];
  const day1 = () => [entry(F.toast, 'breakfast', 200, D0), entry(F.toast, 'lunch', 300, D0), entry(F.toast, 'snack', 75, D0), ...dinner()];
  // 400 + 600 + 150 eaten, 700 planned (the worked example in the brief)
  await seed(day1());
  check('example: 1150 eaten, not 1850', (await eaten()) === 1150, await eaten()); check('example: 700 planned shown apart', (await planned()) === 700, await planned());
  check('planner section says Not eaten', /Not eaten/.test(await p.getByTestId('day-planned').innerText()));
  check('no page errors, no sideways scroll', !errs.length && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), errs.join());
  if (SHOT) await p.screenshot({ path: `${SHOT}/diary1.png`, fullPage: true });
  const h = await home(); check('Home shows 1150 eaten, not 1850', /1150/.test(h) && !/1850/.test(h), h.slice(0, 300));
  // Mark as eaten, twice, then refresh
  await seed(day1()); const btn = p.getByTestId('planned-dinner').getByTestId('plan-mark-eaten'); await btn.dblclick().catch(() => {});
  check('mark dinner as eaten: 1850 eaten', (await eaten()) === 1850, await eaten()); check('nothing left planned', (await planned()) === 0);
  check('double tap made no copies', (await st()).length === 5, (await st()).length); await p.reload(); await p.getByTestId('day-numbers').waitFor(); check('same after refresh', (await eaten()) === 1850 && (await st()).length === 5);
  check('Home agrees with Diary (1850)', /1850/.test(await home()));
  // Undo
  await seed(day1()); await p.getByTestId('plan-mark-eaten').click(); await p.getByRole('button', { name: 'Undo' }).click(); check('undo puts dinner back in the plan', (await eaten()) === 1150 && (await planned()) === 700, `${await eaten()} ${await planned()}`);
  // Partly eaten: 200 g rice → 100 g, all 150 g chicken
  await seed([entry(F.rice, 'lunch', 200, D0, { planned: true }), entry(F.chicken, 'lunch', 150, D0, { planned: true })]); await menu('lunch'); await p.getByTestId('plan-other-amount').click();
  await p.getByLabel('Rice: grams eaten', { exact: false }).first().fill('100'); if (SHOT) await p.screenshot({ path: `${SHOT}/diary2.png` }); await p.getByTestId('eat-meal-save').click();
  { const s = await st(); check('half the rice, all the chicken', s.find((e) => e.foodId === 'r').grams === 100 && s.find((e) => e.foodId === 'c').grams === 150 && s.every((e) => !e.planned), JSON.stringify(s)); check('nutrition follows the real amounts (378)', (await eaten()) === 130 + 248, await eaten()); check('the plan keeps 200 g', s.find((e) => e.foodId === 'r').planGrams === 200); }
  // One part not eaten at all
  await seed(dinner()); await menu('dinner'); await p.getByTestId('plan-other-amount').click(); await p.getByLabel(/Potatoes.*grams eaten/).fill('0'); await p.getByTestId('eat-meal-save').click(); check('a part not eaten is not counted', (await eaten()) === 500 && (await st()).find((e) => e.foodId === 'p').skipped === true, await eaten());
  // Half of a planned recipe
  await seed([entry({ ...F.toast, id: 'rec', name: 'My lasagne' }, 'dinner', 400, D0, { planned: true })]); await menu('dinner'); await p.getByTestId('plan-other-amount').click(); await p.getByRole('button', { name: 'Half' }).click(); await p.getByTestId('eat-meal-save').click(); check('half of a planned recipe', (await eaten()) === 400, await eaten());
  // Skip, plan again, move, remove
  await seed(dinner()); await menu('dinner'); await p.getByTestId('plan-skip').click(); check('skipped: nothing eaten, nothing planned', (await eaten()) === 0 && (await planned()) === 0); await p.getByRole('button', { name: 'Plan again' }).first().click(); check('a skipped food can be planned again', (await planned()) > 0);
  await seed(dinner()); await menu('dinner'); await p.getByTestId('plan-remove').click(); check('remove from plan', (await st()).length === 0 && (await planned()) === 0); await p.getByRole('button', { name: 'Undo' }).click(); check('remove can be undone', (await planned()) === 700);
  await seed(dinner()); await menu('dinner'); await p.getByTestId('plan-reschedule').click(); await p.waitForTimeout(400); { const dn = new Date(); dn.setDate(dn.getDate() + 1); const d = p.locator('input[type=date]').last(); await d.fill(D1); await p.getByRole('button', { name: 'Move here' }).click(); const s = await st(); check('moved to tomorrow, still planned', s.every((e) => e.date === D1 && e.planned), JSON.stringify(s.map((e) => [e.date, e.planned]))); check('today has nothing planned', (await planned()) === 0); }
  // Tomorrow's breakfast
  await seed([entry(F.toast, 'breakfast', 200, D1, { planned: true })], D1); check('tomorrow: planned 400, eaten 0', (await planned()) === 400 && (await eaten()) === 0); check('Home today stays at 0 for tomorrow’s plan', !/\b400\b/.test((await home()).split('Goal')[0]));
  await p.goto(`${U}/history?date=${D1}`); await p.getByTestId('plan-mark-eaten').click(); await p.getByTestId('eat-meal-save').click(); { const s = await st(); check('eaten early counts on the day it was eaten', s.length === 1 && s[0].date === D0 && !s[0].planned, JSON.stringify(s)); }
  // Old plan, eaten today
  await seed([entry(F.toast, 'lunch', 200, Y, { planned: true })], Y); await menu('lunch'); await p.getByTestId('plan-other-amount').click(); await p.getByRole('radio', { name: 'Ate it today' }).click(); await p.getByTestId('eat-meal-save').click(); check('an old plan eaten today counts today', (await st())[0].date === D0);
  await seed([entry(F.toast, 'lunch', 200, Y, { planned: true })], Y); await p.getByTestId('plan-mark-eaten').click(); check('an old plan confirmed on its own day stays there', (await st())[0].date === Y);
  // Replace / ate something else
  const pick = async () => { const q = p.getByPlaceholder('Search any food').first(); await q.fill('eggs and toast'); await p.waitForTimeout(1200); await p.getByText('Eggs and toast').first().click(); await p.waitForTimeout(700); };
  await seed(dinner()); await menu('dinner'); await p.getByTestId('plan-replace').click(); await p.waitForURL(/plan=1/); check('backing out of Replace keeps the plan', (await st()).length === 2);
  await pick(); if (SHOT) await p.screenshot({ path: `${SHOT}/diary3.png` }); await p.getByRole('dialog').getByRole('button', { name: /plan/i }).last().click(); await p.waitForTimeout(500); { const s = await st(); check('replace: only the new food is planned', s.length === 1 && s[0].planned && /Eggs/.test(s[0].food.name) && s[0].meal === 'dinner', JSON.stringify(s.map((e) => [e.food.name, e.planned, e.meal]))); }
  await seed(dinner()); await menu('dinner'); await p.getByTestId('plan-else').click(); await p.waitForURL(/add\?/); await pick(); await p.getByRole('dialog').getByRole('button', { name: /^(log|add)/i }).last().click(); await p.waitForTimeout(500); { const s = await st(); check('ate something else: old plan skipped, new food eaten', s.filter((e) => e.skipped).length === 2 && s.filter((e) => !e.planned && !e.skipped).length === 1, JSON.stringify(s.map((e) => [e.food.name, e.planned, e.skipped]))); }
  // Same meal twice on purpose
  await seed([entry(F.toast, 'lunch', 100, D0), entry(F.toast, 'lunch', 100, D0)]); check('the same food can be eaten twice', (await eaten()) === 400);
  // Edit and delete an eaten food
  await seed([entry(F.rice, 'lunch', 100, D0), entry(F.chicken, 'lunch', 100, D0)]); await p.getByTestId('tab-food').click(); await p.locator('[data-entry-id]').first().getByRole('button', { name: /^Delete/ }).click(); check('deleting a food takes its calories away', [165, 130].includes(await eaten()), await eaten()); await p.getByRole('button', { name: 'Undo' }).click(); check('delete can be undone', (await eaten()) === 295, await eaten());
  check('no page errors anywhere', !errs.length, errs.join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('ERR', e.message.slice(0, 600)); process.exit(2); });
