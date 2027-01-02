/* Own foods from start to finish, notes, list options, Home nutrients, every kind of measure, big plates. */
const { chromium } = require('playwright');
const U = process.env.APP_URL || 'http://127.0.0.1:4173';
const T = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
let fails = 0; const check = (n, ok, x = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${ok ? '' : ` [${String(x).replace(/\s+/g, ' ').slice(0, 420)}]`}`); };
(async () => {
  const b = await chromium.launch(), errs = [];
  const phone = async () => { const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })).newPage(); p.setDefaultTimeout(6000); p.on('pageerror', (e) => errs.push(e.message)); await p.addInitScript(() => { try { sessionStorage.setItem('nutivili-in-app', '1'); } catch { /* blocked */ } }); await p.route('**/api/**', (r) => r.fulfill({ json: { foods: [], hasMore: false, unavailable: [] } })); return p; };
  const base = { profile: { bodyWeightKg: 70, heightCm: 170, age: 30, sex: 'female', activity: 'moderate', goals: ['maintain'] }, settings: { aiOkAt: 1, theme: 'light', onboarded: true }, entries: [], exercises: [], scheduledWorkouts: [], workoutLogs: [], water: {}, sleep: {}, steps: {}, groceryLists: [], pantry: [] };
  const seed = async (p, o = {}) => { await p.goto(U); await p.evaluate((s) => localStorage.setItem('protein-app', JSON.stringify({ state: s, version: 2 })), { ...base, ...o }); };
  const st = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('protein-app')).state), text = (p) => p.evaluate(() => document.body.innerText);
  const job = async (name, f) => { const p = await phone(); try { await f(p); } catch (e) { check(`${name}: finished`, false, `${e.message.split('\n').slice(0, 3).join(' ')} · ${await text(p).catch(() => '')}`); } };
  const mine = async (p) => (await st(p)).customFoods ?? [];
  await Promise.all([
    job('own food', async (p) => {
      await seed(p); await p.goto(`${U}/add?tab=myfoods`); await p.getByRole('button', { name: /create (a |your own )?food|add your own food|create/i }).first().click();
      if (await p.getByTestId('create-choose').count()) { await p.locator('[data-testid^="create-how-"]').first().click(); await p.getByLabel('Food name').fill('Test bean bar'); await p.getByTestId('create-continue').click(); }
      if (!(await p.getByLabel('Calories', { exact: true }).count())) throw new Error('no numbers form');
      if (!(await p.getByLabel('Food name').inputValue())) await p.getByLabel('Food name').fill('Test bean bar');
      for (const [k, v] of [['Calories', '400'], ['Protein', '20'], ['Carbohydrates', '50'], ['Fat', '13']]) await p.getByLabel(k, { exact: true }).fill(v);
      if (await p.getByTestId('more-nutrients').count()) await p.getByTestId('more-nutrients').click(); await p.getByLabel('Iron', { exact: true }).fill('5'); await p.getByLabel('Serving size in grams').fill('50');
      await p.getByRole('button', { name: 'Save to My foods' }).click(); await p.waitForTimeout(600);
      let f = (await mine(p)).find((x) => /bean bar/i.test(x.name)); check('own food is created with calories, protein, carbs, fat and a mineral', f && f.per100.kcal === 400 && f.per100.iron === 5, JSON.stringify(f));
      check('its serving size is kept', f?.portions?.some((x) => x.grams === 50), JSON.stringify(f?.portions)); check('a nutrient left empty stays unknown, not zero', f && f.per100.calcium == null, f?.per100?.calcium);
      await p.goto(`${U}/my/${encodeURIComponent(f.id)}`); await p.getByRole('button', { name: 'Edit' }).click(); await p.getByLabel('Calories', { exact: true }).fill('380'); await p.getByRole('button', { name: 'Save to My foods' }).click(); await p.waitForTimeout(500);
      f = (await mine(p)).find((x) => x.id === f.id); check('own food can be edited, without a copy', f.per100.kcal === 380 && (await mine(p)).filter((x) => /bean bar/i.test(x.name)).length === 1, JSON.stringify(f.per100));
      await p.goto(`${U}/add?date=${T}`); await p.getByRole('textbox').first().fill('test bean bar'); await p.getByText(/Test bean bar/i).first().waitFor({ timeout: 8000 }).catch(() => 0); check('own food is found in search', /Test bean bar/i.test(await text(p)), await text(p));
      await p.goto(`${U}/my/${encodeURIComponent(f.id)}`); await p.getByRole('button', { name: 'Duplicate' }).click(); await p.waitForTimeout(500); check('own food can be duplicated', (await mine(p)).filter((x) => /bean bar/i.test(x.name)).length === 2, (await mine(p)).length);
      await p.goto(`${U}/my/${encodeURIComponent(f.id)}`); await p.getByRole('button', { name: /^Delete$/ }).click(); await p.waitForTimeout(500); check('own food can be deleted, with Undo', (await mine(p)).find((x) => x.id === f.id)?.archived === true && await p.getByRole('button', { name: 'Undo' }).count() > 0, JSON.stringify((await mine(p)).map((x) => [x.id, x.archived])));
    }),
    job('measures', async (p) => {
      await seed(p); const units = async (q) => { await p.goto(`${U}/add?date=${T}`); await p.getByRole('textbox').first().fill(q); await p.getByTestId('food-plus').first().waitFor(); await p.waitForTimeout(700); await p.getByText(new RegExp(`^${q}`, 'i')).first().click(); await p.getByTestId('customise-portion').click(); await p.getByTestId('unit-button').click(); await p.waitForTimeout(300); if (await p.getByTestId('more-units').count()) { await p.getByTestId('more-units').click(); await p.waitForTimeout(300); } return (await p.getByTestId('unit-list').innerText()).toLowerCase().replace(/\s+/g, ' '); };
      const rice = await units('white rice'); for (const w of ['gram', 'kilogram', 'milligram', 'ounce', 'bowl', 'cup', 'plate']) check(`rice offers ${w}`, new RegExp(w === 'gram' ? '\\bgrams?\\b' : w).test(rice), rice);
      check('rice offers half and quarter plate, half bowl', /(half|½)[^,]{0,12}plate/.test(rice) && /(quarter|¼)[^,]{0,12}plate/.test(rice) && /(half|½)[^,]{0,12}bowl/.test(rice), rice);
      const milk = await units('whole milk'); for (const w of ['millilit', 'lit(re|er)', 'fluid ounce', 'glass|cup']) check(`milk offers ${w}`, new RegExp(w).test(milk), milk);
    }),
    job('note', async (p) => {
      await seed(p, { entries: [{ id: 'a', foodId: 'x', date: T, meal: 'lunch', grams: 100, loggedAt: 1, food: { name: 'Rice', state: 'cooked', per100: { kcal: 130, protein: 3 }, source: 'custom' } }] }); await p.goto(`${U}/history`); const n = p.locator('[data-testid^="note-"]').first(); await n.scrollIntoViewIfNeeded(); await n.click(); await p.locator('textarea').first().fill('Felt great'); await p.getByRole('button', { name: 'Done' }).first().click(); await p.reload(); await p.waitForTimeout(700);
      const s = await st(p); check('a diary note is kept and changes no food', /Felt great/.test(await text(p)) && s.entries.length === 1 && s.entries[0].grams === 100, await text(p));
    }),
    job('home nutrients', async (p) => {
      await seed(p); await p.goto(U); await p.waitForTimeout(800); const t = await text(p); check('Home starts with protein, carbs, iron and fibre', /protein/i.test(t) && /carb/i.test(t) && /iron/i.test(t) && /fibre/i.test(t), t);
      await p.goto(`${U}/nutrients`); await p.locator('[data-testid="nutrient-calcium"]').first().waitFor(); check('All nutrients lists vitamins and minerals', /calcium/i.test(await text(p)) && /vitamin c/i.test(await text(p)), await text(p));
      await seed(p, { settings: { aiOkAt: 1, theme: 'light', onboarded: true, homeNutrients: ['protein', 'carbs', 'calcium', 'fiber'] } }); await p.goto(U); await p.waitForTimeout(800); check('a changed Home nutrient shows', /calcium/i.test(await text(p)), await text(p));
    }),
    job('lists', async (p) => {
      const now = Date.now(); await seed(p, { groceryLists: [{ id: 'l1', name: 'Weekly shop', createdAt: now, updatedAt: now, source: 'manual', status: 'active', items: [{ id: 'i1', name: 'Rice', qty: 1, unit: 'kg', aisle: 'Pantry & Grains', done: false }] }] });
      const open = async () => { await p.goto(`${U}/grocery`); await p.waitForTimeout(700); await p.getByTestId('grocery-row-menu').first().click(); await p.waitForTimeout(300); }; await open(); const m = await text(p);
      for (const w of ['List name', 'Duplicate', 'Share', 'Delete']) check(`a list can be: ${w}`, new RegExp(w).test(m), m);
      await p.getByText(/^Duplicate/).first().click(); await p.waitForTimeout(500); check('duplicating a list makes one copy with its items', (await st(p)).groceryLists.length === 2 && (await st(p)).groceryLists.every((l) => l.items.length === 1), JSON.stringify((await st(p)).groceryLists.map((l) => l.name)));
      await p.goto(`${U}/grocery`); await p.getByTestId('grocery-row-open').first().click(); await p.getByTestId('list-menu').click(); await p.getByText('Archive', { exact: true }).click(); await p.waitForTimeout(500);
      check('a list can be archived, and nothing is lost', (await st(p)).groceryLists.filter((l) => l.status === 'archived').length === 1 && (await st(p)).groceryLists.length === 2, JSON.stringify((await st(p)).groceryLists.map((l) => l.status)));
    }),
  ]);
  check('no page errors', !errs.length, errs[0]); await b.close(); console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
