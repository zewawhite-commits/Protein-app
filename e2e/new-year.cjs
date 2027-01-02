/** Phone check: diary search, recipe difficulty, routine reminders, repeating lists, brands and pack prices. Run: APP_URL=http://127.0.0.1:4192 node e2e/new-year.cjs */
const { chromium } = require('playwright');
const U = process.env.APP_URL ?? 'http://127.0.0.1:4173', SHOT = process.env.SHOT;
let bad = 0; const check = (n, ok, d = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok ? '' : ` ${d}`}`); };
const key = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const food = (name) => ({ id: name, name, per100: { kcal: 130, protein: 3, carbs: 28, fat: 0.3 } });
const item = (name, qty, x = {}) => ({ id: name, name, qty, unit: 'g', aisle: 'Grains & pasta', bought: false, ...x });
const list = (x = {}) => ({ id: 'L', name: 'Weekly shop', createdAt: 1, updatedAt: 1, source: 'manual', status: 'active', items: [item('Rice', 500, { bought: true }), item('Oats', 300)], ...x });
const state = (x = {}) => JSON.stringify({ state: { profile: { bodyWeightKg: 70, heightCm: 170, age: 30, sex: 'female', activity: 'moderate', goals: ['maintain'], diet: 'all', country: 'United States' }, settings: { aiOkAt: 1 }, entries: [{ id: 'e1', date: key(-3), meal: 'lunch', foodId: 'Jasmine rice', food: food('Jasmine rice'), grams: 150, loggedAt: 1 }], groceryLists: [list()], ...x }, version: 0 });
(async () => {
  const b = await chromium.launch(), errs = [];
  const open = async (path, x, o = {}) => {
    const c = await b.newContext({ viewport: { width: 375, height: 760 }, serviceWorkers: 'block', ...o }), p = await c.newPage();
    p.on('pageerror', (e) => errs.push(e.message));
    await p.route('**/api/recipes?*', (r) => { const q = new URL(r.request().url()).searchParams; p.asked = [...(p.asked ?? []), q.get('level')]; const all = [['Easy soup', 'easy'], ['Layer cake', 'hard'], ['Old stew', null]].filter(([, l]) => !q.get('level') || l === q.get('level')); return r.fulfill({ json: q.get('count') ? { total: all.length, more: false } : { recipes: all.map(([name, level], i) => ({ id: `nutivili:${i + 1}`, name, level, meal: 'dinner', minutes: 20, servings: 2, kcal: 400, protein: 20, image: null, plus: false, source: 'nutivili' })), hasMore: false } }); });
    await p.addInitScript((v) => { sessionStorage.setItem('nutivili-in-app', '1'); if (!localStorage.getItem('protein-app')) localStorage.setItem('protein-app', v); }, state(x));
    await p.goto(U + path); await p.waitForTimeout(1300); return p;
  };
  const shot = (p, n) => SHOT && p.screenshot({ path: `${SHOT}/ny-${n}.png` });
  const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const saved = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('protein-app')).state);
  const tests = {
    diary: async () => {
      const p = await open('/history'); await shot(p, 'diary');
      await p.getByTestId('diary-search').click(); await p.waitForTimeout(400);
      await p.getByTestId('days-search').fill('jasmine'); await p.waitForTimeout(400); await shot(p, 'diary-found');
      check('diary search opens from the Diary and finds a food from three days ago', /Jasmine rice/.test(await p.locator('body').innerText()));
      await p.getByTestId('days-search').fill('zzzz'); await p.waitForTimeout(400);
      check('and says when there is nothing', !/Jasmine rice/.test(await p.locator('body').innerText())); check('diary fits the phone', await fits(p));
      await p.context().close();
    },
    recipes: async () => {
      const p = await open('/recipes'); const rows = () => p.locator('[data-testid=cook-list] li').allInnerTexts();
      let t = await rows(); check('the level shows on recipes that have one', /Easy/.test(t[0]) && /Hard/.test(t[1]) && !/Easy|Medium|Hard/.test(t[2]), t);
      await p.getByRole('button', { name: /^Filter/ }).click(); await p.waitForTimeout(400);
      await p.getByTestId('filter-panel').getByRole('button', { name: 'Hard', exact: true }).click(); await p.waitForTimeout(500); await shot(p, 'level');
      await p.getByTestId('filter-apply').click(); await p.waitForTimeout(400); t = await rows();
      check('the difficulty filter asks for and shows only that level', p.asked.includes('hard') && t.length === 1 && /Layer cake/.test(t[0]), t);
      await p.context().close();
    },
    repeat: async () => {
      const p = await open('/grocery?list=L'); await p.getByTestId('list-menu').click(); await p.waitForTimeout(300);
      await p.getByTestId('menu-repeat').click(); await p.waitForTimeout(500); await shot(p, 'repeat');
      check('the first repeat is a week away', (await p.getByTestId('repeat-next').inputValue()) === key(7)); check('repeat sheet fits', await fits(p));
      await p.getByTestId('repeat-save').click(); await p.waitForTimeout(500);
      check('the repeat is saved with the list', (await saved(p)).groceryLists[0].repeat?.next === key(7));
      await p.context().close();
      const q = await open('/grocery', { groceryLists: [list({ repeat: { every: 'week', next: key(-1) } })] }); let g = (await saved(q)).groceryLists; await shot(q, 'repeat-made');
      const made = g.find((l) => l.id !== 'L');
      check('on the day, a fresh list is there with nothing ticked', g.length === 2 && made && made.items.every((x) => !x.bought) && made.repeat.next === key(6) && !g.find((l) => l.id === 'L').repeat, JSON.stringify(g).slice(0, 300));
      await q.reload(); await q.waitForTimeout(1200); g = (await saved(q)).groceryLists; check('opening again makes no second copy', g.length === 2, g.length);
      await q.context().close();
    },
    packs: async () => {
      const p = await open('/grocery?list=L', { settings: { priceNoteAt: 1 } });
      await p.getByText('Oats', { exact: true }).first().click(); await p.waitForTimeout(500);
      await p.getByTestId('item-brand').fill('Jumbo rolled'); await p.getByTestId('packs-open').click(); await p.waitForTimeout(300);
      const price = p.getByTestId('pack-price'), size = p.getByTestId('pack-size');
      for (const [i, a, q] of [[0, '2', '500'], [1, '3', '1000']]) { await price.nth(i).fill(a); await price.nth(i).blur(); await size.nth(i).fill(q); await size.nth(i).blur(); }
      await p.waitForTimeout(300); await p.getByTestId('packs').scrollIntoViewIfNeeded(); await shot(p, 'packs');
      const each = await p.getByTestId('pack-each').allInnerTexts();
      check('each pack shows its price for 100 g, and the better one is named', /0\.40 for 100 g$/.test(each[0]) && /0\.30 for 100 g\. Best value, 25% less/.test(each[1]), each); check('packs fit the phone', await fits(p));
      await p.getByTestId('pack-use').nth(1).click(); await p.waitForTimeout(300); const x = (await saved(p)).groceryLists[0].items[1];
      check('the chosen pack becomes the price, and the brand is kept', x.price.amount === 3 && x.price.qty === 1000 && x.brand === 'Jumbo rolled', JSON.stringify(x));
      await p.context().close();
    },
    abroad: async () => {
      const p = await open('/grocery?list=L', { profile: { bodyWeightKg: 70, heightCm: 170, age: 30, sex: 'female', activity: 'moderate', goals: ['maintain'], diet: 'all', country: 'Ghana' } });
      await p.getByText('Oats', { exact: true }).first().click(); await p.waitForTimeout(500);
      check('outside the three countries no prices are asked for', await p.getByTestId('item-brand').count() === 1 && !(await p.getByTestId('packs-open').count()));
      await p.context().close();
    },
    twice: async () => {
      const p = await open('/recipe'), box = p.getByPlaceholder(/Add item/), list = p.locator('main li, [data-testid=rb-item]');
      for (let i = 0; i < 2; i++) { await box.fill('white rice cooked'); await p.waitForTimeout(900); await p.locator('button:visible').filter({ hasText: /rice/i }).first().click(); await p.waitForTimeout(400); }
      check('adding the same ingredient twice says so', /already in this recipe/.test(await p.locator('body').innerText()), (await p.locator('body').innerText()).slice(0, 300)); await shot(p, 'twice');
      await p.context().close();
    },
    pdf: async () => {
      const fs = require('fs'), p = await open('/reports');
      for (const id of ['report-download', 'report-all']) {
        const [d] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.getByTestId(id).click()]), f = fs.readFileSync(await d.path());
        check(`${id} saves a real PDF`, f.subarray(0, 5).toString() === '%PDF-' && f.length > 2000, `${d.suggestedFilename()} ${f.length}`);
        if (SHOT) fs.writeFileSync(`${SHOT}/${id}.pdf`, f);
      }
      await p.context().close();
    },
    bell: async () => {
      const now = new Date(), t = `${String(now.getHours()).padStart(2, '0')}:00`, rt = { 'simple-morning-face': { time: t, title: 'A simple morning face routine' } };
      const p = await open('/', { settings: { routineTimes: rt } }); await p.getByRole('link', { name: /notification/i }).first().click(); await p.getByText(/Time for: A simple morning/).first().waitFor({ timeout: 10000 }).catch(() => {}); await shot(p, 'bell');
      check('a routine’s reminder is in the bell at its time', /Time for: A simple morning face routine/.test(await p.locator('body').innerText()));
      await p.context().close();
      const q = await open('/', { settings: { routineTimes: rt }, routineDays: [{ id: `simple-morning-face:${key()}`, createdAt: 1 }] }); await q.getByRole('link', { name: /notification/i }).first().click(); await q.waitForTimeout(500);
      check('and not once it is done', !/Time for:/.test(await q.locator('body').innerText())); await q.context().close();
    },
  };
  await Promise.all(Object.entries(tests).map(async ([n, t]) => { try { await t(); } catch (e) { check(n, false, e.message.slice(0, 300)); } }));
  check('no errors on any screen', !errs.length, errs.slice(0, 3));
  await b.close(); process.exit(bad ? 1 : 0);
})();
