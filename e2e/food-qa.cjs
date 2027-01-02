// Food screens under stress, in a real browser: odd amounts, fast taps, no internet, slow or failing lookups, every phone size.
// Run: npm run build && npx vite preview, then: APP_URL=http://127.0.0.1:4173 node e2e/food-qa.cjs
const { chromium, devices } = require('playwright');
const U = process.env.APP_URL || 'http://127.0.0.1:4173', SHOT = process.env.SHOT;
let pass = 0, fail = 0;
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const per100 = { kcal: 200, protein: 10, carbs: 20, fat: 8, fiber: 4, iron: 2, calcium: 100, sodium: 300 };
const test = { id: 'custom:qa', name: 'Qa test food', per100, protein: 10, category: 'My foods', createdAt: 1, updatedAt: 1 };
const base = { profile: { name: 'A', bodyWeightKg: 70, goalMode: 'fixed', gramsPerKg: 1.6, goalGrams: 120, createdAt: 1, termsAcceptedAt: 1, age: 30, sex: 'female', heightCm: 168, activity: 'light', calorieGoal: 2000 }, settings: { aiOkAt: 1, theme: 'light' }, entries: [], customFoods: [], savedMeals: [] };
const entry = (id, name, kcal, grams, date, meal = 'lunch') => ({ id, foodId: id, food: { name, per100: { ...per100, kcal }, category: 'Food' }, grams, meal, date, loggedAt: 1700000000000 });
const TECH = /undefined|NaN|\[object|error \d|\bHTTP|status|fetch|exception|timeout|null/i;
(async () => {
  const b = await chromium.launch();
  const open = async (o = {}) => { const c = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, ...o }); const p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); p.setDefaultTimeout(8000); await p.addInitScript(() => { try { sessionStorage.setItem('nutivili-in-app', '1'); } catch { /* blocked */ } }); p.api = (r) => r.fulfill({ json: { foods: [] } }); await p.route('**/api/**', (r) => p.api(r)); await p.goto(U); return p; };
  const seed = (p, x = {}) => p.evaluate((s) => localStorage.setItem('protein-app', JSON.stringify({ state: s, version: 2 })), { ...base, ...x });
  const st = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('protein-app')).state);
  const find = async (p, q, wait = 1100) => { await p.goto(`${U}/add`); const i = p.getByRole('textbox').first(); await i.fill(q); await p.getByText('Loading foods…').waitFor({ state: 'hidden', timeout: 12000 }).catch(() => {}); await p.waitForTimeout(wait); };
  const text = (p) => p.locator('body').innerText();
  const run = async (name, fn) => { const out = []; const check = (n, ok, x = '') => { ok ? pass++ : fail++; out.push(`${ok ? 'PASS' : 'FAIL'} - ${name}: ${n}${ok ? '' : ` :: ${String(x).slice(0, 260)}`}`); }; const p = await open(); try { await fn(p, check); check('no page errors', !p.errs.length, p.errs.join()); } catch (e) { check('finished', false, e.message.split('\n').slice(0, 3).join(' ')); if (SHOT) await p.screenshot({ path: `${SHOT}/fail-${name.replace(/\W+/g, '-')}.png` }).catch(() => {}); } console.log(out.join('\n')); await p.context().close(); };
  const sheet = (p) => p.getByRole('dialog').last();
  const amount = (p) => sheet(p).getByLabel(/^Amount in|How many/).first();
  const save = (p) => sheet(p).getByRole('button', { name: /^add/i }).last();

  const jobs = [
    () => run('amounts', async (p, check) => {
      await seed(p, { entries: [entry('e0', 'Qa test food', 200, 100, day(0))] });
      const D = day(0); const edit = async (v) => { await p.goto(`${U}/history?date=${D}`); await p.getByText('Qa test food').first().click(); await amount(p).fill(v); await p.waitForTimeout(150); };
      for (const [g, kcal] of [['50', 100], ['150', 300], ['250', 500], ['33.3', 67], ['4000', 8000]]) { await edit(g); const t = await sheet(p).innerText(); check(`${g} g shows ${kcal} kcal`, new RegExp(`\\b${kcal}\\s*kcal`).test(t.replace(/,/g, '')), t.slice(0, 200)); }
      for (const v of ['0', '', '-50', 'abc', '99999999']) { await edit(v); const btn = sheet(p).getByRole('button', { name: /^(save|update)/i }).last(); if (await btn.isEnabled().catch(() => false)) await btn.click(); await p.waitForTimeout(250); const g = (await st(p)).entries[0]?.grams; check(`"${v}" can’t save a wrong amount`, g > 0 && g <= 10000, g); const t = await text(p); check(`"${v}" shows no broken numbers`, !/NaN|Infinity|undefined/.test(t)); }
    }),
    () => run('adding', async (p, check) => {
      await seed(p); await find(p, 'banana'); await p.getByText(/^Banana/).first().click(); await save(p).dblclick().catch(() => {}); await p.waitForTimeout(700); check('a double tap adds it once', (await st(p)).entries.length === 1, (await st(p)).entries.length);
      const e = (await st(p)).entries[0]; check('no meal needed', !!e && e.grams > 0, JSON.stringify(e)); await p.reload(); await p.waitForTimeout(500); check('still there after a refresh', (await st(p)).entries.length === 1);
      await find(p, 'apple'); await p.getByText(/^Apple/).first().click(); await sheet(p).getByLabel('Day to add this food').fill(day(-1)); await save(p).click(); await p.waitForTimeout(500); check('added to the day picked on its own page', (await st(p)).entries.some((x) => /apple/i.test(x.food.name) && x.date === day(-1)));
      await find(p, 'orange'); await p.getByText(/^Orange/).first().click(); await sheet(p).getByLabel('Time eaten').fill(''); await save(p).click(); await p.waitForTimeout(400); check('time is optional', (await st(p)).entries.length === 3);
    }),
    () => run('no internet', async (p, check) => {
      await seed(p); await find(p, 'rice'); await p.context().setOffline(true); await p.getByRole('textbox').first().fill('chicken breast'); await p.waitForTimeout(1600); let t = await text(p); check('foods are still found', /chicken/i.test(t) && /kcal/.test(t), t.slice(0, 300)); check('no technical words', !TECH.test(t), t.match(TECH));
      await p.getByText(/chicken.*breast/i).first().click(); await save(p).click(); await p.waitForTimeout(500); check('food can still be added', (await st(p)).entries.length === 1);
      await p.context().setOffline(false);
    }),
    () => run('slow lookup', async (p, check) => {
      await seed(p); p.api = async (r) => { await new Promise((x) => setTimeout(x, 5000)); await r.fulfill({ json: { foods: [] } }).catch(() => {}); }; await p.goto(`${U}/add`); await p.waitForTimeout(900); const t0 = Date.now(); await p.getByRole('textbox').first().fill('spaghetti'); await p.getByText(/spaghetti.*boiled/i).first().waitFor(); const ms = Date.now() - t0; check(`first foods in ${ms} ms while the lookup is slow`, ms < 1500, ms);
    }),
    () => run('failing lookup', async (p, check) => {
      await seed(p); p.api = (r) => r.fulfill({ status: 500, body: 'Internal error: connection refused' }); await find(p, 'tomato', 2500); let t = await text(p); check('own foods still show', /Tomato/.test(t)); check('no technical words', !TECH.test(t), t.match(TECH));
      await p.getByRole('textbox').first().fill('zxqwv kjhgf'); await p.waitForTimeout(3500); t = await text(p); check('a missing food offers a way on', /add|describe/i.test(t) && !TECH.test(t), t.slice(0, 300));
    }),
    () => run('searching', async (p, check) => {
      await seed(p); await p.goto(`${U}/add`); await p.waitForTimeout(800); const i = p.getByRole('textbox').first(); for (const q of ['r', 'ri', 'bread', 'mil', 'milk', 'egg', 'salmon']) { await i.fill(q); await p.waitForTimeout(40); } await p.waitForTimeout(1300); let t = await text(p); check('typing fast ends on the last word', /salmon/i.test(t) && !/^Milk/m.test(t), t.slice(0, 300));
      for (const q of ['a'.repeat(400), '🍕🍕', '<img src=x onerror=alert(1)>', "' OR 1=1 --", '%%%', '    ']) { await i.fill(q); await p.waitForTimeout(500); t = await text(p); check(`"${q.slice(0, 14)}" is handled`, !/NaN|undefined/.test(t) && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); }
      p.api = (r) => r.fulfill({ json: { foods: [{ id: 'off:1', name: 'Broken photo bar', brand: 'Test', category: 'Packaged product', kind: 'branded', per100: { kcal: 400, protein: 20, carbs: 40, fat: 15, fiber: 5 }, portions: [], source: 'off', image: `${U}/nope.jpg`, imageUrl: `${U}/nope.jpg` }], page: 1, hasMore: false, unavailable: [] } }); await i.fill('broken photo bar'); await p.waitForTimeout(2500); check('a missing picture leaves no broken image', await p.evaluate(() => [...document.images].every((x) => !x.offsetParent || !x.complete || x.naturalWidth > 0)));
    }),
    () => run('same numbers everywhere', async (p, check) => {
      const E = [entry('a1', 'Oat test', 150, 250, day(0), 'breakfast'), entry('a2', 'Stew test', 121, 330, day(0)), entry('a3', 'Nut test', 607, 27, day(0), 'snack'), entry('a4', 'Old test', 300, 100, day(-1))]; const kcal = Math.round(375) + Math.round(399.3) + Math.round(163.89), iron = (250 + 330 + 27) * 0.02, protein = (607 * 0.1);
      await seed(p, { entries: E }); const flat = async (u) => { await p.goto(U + u); await p.waitForTimeout(1300); return (await text(p)).replace(/,/g, ''); };
      const home = await flat('/'), diary = await flat(`/history?date=${day(0)}`), nut = (await flat(`/history?date=${day(0)}&focus=nutrients`)).replace(/\s+/g, ' '); check(`Home shows ${kcal} kcal`, home.includes(String(kcal)), home.slice(0, 300)); check(`Diary shows ${kcal} kcal`, diary.includes(String(kcal)), diary.slice(0, 300));
      check(`All nutrients: iron ${iron.toFixed(1)} mg and protein ${protein.toFixed(1)} g`, /Iron\s*(Yours)?\s*12\s*mg/.test(nut) && new RegExp(`\\b(${protein.toFixed(1)}|${Math.round(protein)})\\b`).test(nut), nut.slice(600, 1500)); check('Home shows iron and fibre to start with', /iron/i.test(home) && /fib(re|er)/i.test(home) && /protein/i.test(home) && /carb/i.test(home));
      check('what’s left on Home matches (protein 59 g, iron 5.9 mg)', /59\s*g\s*left/.test(home) && /5\.9\s*mg\s*left/.test(home), home.slice(300, 700));
    }),
    () => run('own foods and recipes', async (p, check) => {
      const pot = { id: 'custom:pot', name: 'Qa lentil pot', source: 'custom', sourceNote: 'Yours', category: 'My foods', createdAt: 1, updatedAt: 1, per100: { ...per100, kcal: 150 }, portions: [{ label: '1 serving', grams: 400 }], recipe: { servings: 4, ingredients: [], steps: [] } };
      await seed(p, { customFoods: [pot] }); await find(p, 'qa lentil'); check('own recipe is found', /600 kcal/.test(await text(p)), (await text(p)).slice(0, 300)); check('not called vegan from its name alone', !/Vegan/.test((await text(p)).split('Can’t find')[0]));
      await p.getByText('Qa lentil pot').first().click(); await sheet(p).getByTestId('customise-portion').click(); check('own recipe opens on 1 serving', (await sheet(p).getByLabel('How many').inputValue().catch(() => 'grams')) === '1'); await sheet(p).getByLabel('How many').fill('1.5'); await p.waitForTimeout(200); const t = (await sheet(p).innerText()).replace(/,/g, ''); check('1½ of 4 portions is 900 kcal', /\b900\s*kcal/.test(t), t.slice(0, 200)); await save(p).click(); await p.waitForTimeout(500);
      let s = await st(p); check('the diary gets 600 g, exactly 1.5 portions', s.entries.length === 1 && Math.abs(s.entries[0].grams - 600) < 0.5, JSON.stringify(s.entries.map((e) => e.grams)));
      await seed(p, { ...s, customFoods: [{ ...pot, updatedAt: 2, per100: { ...per100, kcal: 999 } }] }); await p.goto(`${U}/history?date=${day(0)}`); await p.waitForTimeout(900); check('changing the recipe later leaves the diary alone', /900/.test(await text(p)) && !/5,?994/.test(await text(p)));
    }),
    () => run('phone sizes', async (p, check) => {
      await seed(p, { entries: [entry('a1', 'A very long food name that keeps going, cooked, with extra words, family size pack', 150, 250, day(0)), entry('a2', 'Rice', 130, 150, day(0), 'dinner')] });
      for (const [w, h] of [[320, 568], [360, 740], [390, 844], [430, 932], [768, 1024]]) { await p.setViewportSize({ width: w, height: h }); const bad = []; for (const u of ['/', '/add', `/history?date=${day(0)}`, '/nutrients', '/meal', '/planner', '/grocery', '/recipes', '/progress']) { await p.goto(U + u); await p.waitForTimeout(450); const o = await p.evaluate(() => ({ w: document.documentElement.scrollWidth - innerWidth, t: document.body.innerText.trim().length })); if (o.w > 0 || o.t < 15) bad.push(`${u} +${o.w}`); } await find(p, 'banana', 900); await p.getByText(/^Banana/).first().click(); await p.waitForTimeout(400); const box = await save(p).boundingBox(); if (!box || box.y + box.height > h + 1 || box.x + box.width > w + 1) bad.push(`Add button off screen ${JSON.stringify(box)}`); check(`${w}×${h}: 9 screens and the food page fit`, !bad.length, bad.join(' ; ')); }
    }),
  ];
  // Three at a time: more than that and the browsers slow each other down, which looks like a slow app.
  await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await jobs.shift()(); }));
  await b.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
