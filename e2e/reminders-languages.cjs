/* Planner reminders (bell, notification, calendar file), foods in other languages, and records with wrong numbers. */
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const U = process.env.APP_URL || 'http://127.0.0.1:4173', SHOT = process.env.SHOT;
const two = (n) => String(n).padStart(2, '0'), key = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
let fails = 0; const check = (n, ok, x = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${ok ? '' : ` [${x}]`}`); };
const food = (code, name, kcal, fat) => ({ id: `off:${code}`, ref: code, barcode: code, name, category: 'Packaged product', state: 'na', kind: 'branded', source: 'off', per100: { kcal, protein: 0, carbs: 0, fat, fiber: null }, portions: [] });
const inApp = (p) => p.addInitScript(() => { try { sessionStorage.setItem('nutivili-in-app', '1'); } catch { /* blocked */ } });
(async () => {
  const b = await chromium.launch(), T = key(), errs = [];
  const base = { profile: { bodyWeightKg: 70, heightCm: 170, age: 30, sex: 'female', activity: 'moderate', goals: ['maintain'] }, settings: { aiOkAt: 1, theme: 'light', onboarded: true }, exercises: [], workoutLogs: [], water: {}, sleep: {}, steps: {} };
  const run = { id: 'w1', date: T, name: 'Morning run', minutes: 45, time: '12:00', createdAt: 1 }, rest = { id: 'w2', date: T, name: 'Stretching', kind: 'recovery', createdAt: 2 };
  const rice = { id: 'r1', foodId: 'x1', date: T, meal: 'lunch', time: '12:15', grams: 200, planned: true, loggedAt: 1, food: { name: 'Rice', state: 'cooked', per100: { kcal: 130, protein: 2.7, carbs: 28, fat: 0.3 }, source: 'usda' } };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, serviceWorkers: 'block', acceptDownloads: true, permissions: ['notifications'] });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.setDefaultTimeout(7000); await inApp(p);
  await p.clock.install({ time: new Date(new Date().setHours(12, 30, 0, 0)) });
  await p.addInitScript(() => { window.__sent = []; const N = window.Notification; class M { constructor(t, o) { window.__sent.push([t, o && o.body, o && o.data && o.data.link]); } static get permission() { return 'granted'; } static requestPermission() { return Promise.resolve('granted'); } } window.Notification = M; void N; });
  await p.route('**/api/foods**', (r) => { const u = new URL(r.request().url()), code = u.searchParams.get('barcode');
    return r.fulfill({ json: code ? { food: food(code, 'Olive oil', 130, 14) } : { foods: [food('1', 'Olive oil', 130, 14), food('2', 'Olive oil, Good', 824, 91.6), food('3', 'Fish and chips', 0, 0)], hasMore: false, unavailable: [] } }); });
  await p.goto(U); await p.evaluate((s) => localStorage.setItem('protein-app', JSON.stringify({ state: s, version: 2 })), { ...base, entries: [rice], scheduledWorkouts: [run, rest] });
  const shot = async (n) => { if (SHOT) { await p.clock.runFor(500); await p.screenshot({ path: `${SHOT}/rl-${n}.png` }); } };
  await p.goto(`${U}/`); await p.waitForTimeout(1500); if (SHOT) await p.screenshot({ path: `${SHOT}/rl-home.png` }); await p.getByRole('link', { name: /notification/i }).first().click(); await p.getByText('Planned: Morning run').waitFor();
  const bell = await p.evaluate(() => document.body.innerText); check('bell lists the run, lunch and the untimed one', /Planned: Lunch/.test(bell) && /Planned today: Stretching/.test(bell), bell.slice(0, 300)); await shot('bell');
  check('nothing is sent until it is switched on', (await p.evaluate(() => window.__sent.length)) === 0);
  await p.goto(`${U}/history?view=week`); await p.getByTestId('week-remind').click(); await p.getByTestId('remind-sheet').waitFor(); await shot('sheet');
  const text = await p.getByTestId('to-calendar').innerText(); check('two things have a time', /Add 2 to my calendar/.test(text), text);
  await p.getByRole('switch', { name: 'Planner notifications' }).click(); await p.clock.runFor(1500);
  let sent = await p.evaluate(() => window.__sent); check('one notification for both', sent.length === 1 && /2 things planned now/.test(sent[0][0]) && sent[0][2].startsWith('/history'), JSON.stringify(sent));
  await p.clock.runFor(180000); sent = await p.evaluate(() => window.__sent); check('never sent twice', sent.length === 1, JSON.stringify(sent));
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByTestId('to-calendar').click()]); const ics = readFileSync(await dl.path(), 'utf8');
  check('calendar file has both, with alerts', (ics.match(/BEGIN:VALARM/g) || []).length === 2 && ics.includes(`DTSTART:${T.replace(/-/g, '')}T120000`) && ics.includes('SUMMARY:Lunch'), ics.slice(0, 300));
  const top = async (q) => { await p.goto(`${U}/add?q=${encodeURIComponent(q)}`); await p.waitForTimeout(900); await p.clock.runFor(1200); await p.waitForTimeout(500); return (await p.locator('#root').innerText()).replace(/\s+/g, ' '); };
  const row = async (q) => { await top(q); return (await p.locator('#root button').filter({ hasText: /kcal/ }).first().innerText()).replace(/\s+/g, ' '); };
  const en = await row('spinach'); for (const q of ['espinacas', 'epinards', '菠菜', 'سبانخ', 'шпинат']) { const r = await row(q), n = (s) => (s.match(/\d+ kcal/) || [''])[0]; check(`${q} opens spinach`, n(r) === n(en) && n(r) !== '', `${r} | ${en}`); }
  await shot('lang');
  const oil = await top('olive oil'); check('the 130 kcal oil is left out, the good one stays', /Good/.test(oil) && !/\b130 kcal/.test(oil), oil.slice(0, 900)); await shot('oil');
  await p.goto(`${U}/barcode`); await p.locator('#bc').fill('8034105890015'); await p.getByRole('button', { name: 'Find' }).click(); await p.waitForTimeout(700); await p.clock.runFor(1500); await p.waitForTimeout(500);
  const bc = await p.locator('body').innerText(); check('barcode opens with a warning', /normally has 700 to 900 kcal/.test(bc), bc.slice(0, 500));
  const note = await p.getByTestId('check-note').boundingBox(); check('the warning is seen without scrolling', note && note.y + note.height < 760, JSON.stringify(note)); await shot('barcode');
  await p.getByTestId('check-note').getByRole('button').click(); await p.waitForTimeout(600); await p.clock.runFor(600); check('its button opens the form for the pack’s numbers', /calories|kcal/i.test(await p.locator('[role=dialog]').last().innerText()) && await p.locator('[role=dialog] input').count() > 2); await shot('fix');
  const d = p.locator('[role=dialog]').last(); await d.getByLabel(/^Calories/).fill('884'); await d.getByLabel(/^Fat/).fill('100'); await d.getByRole('button', { name: /^Save/ }).last().click(); await p.waitForTimeout(500); await p.clock.runFor(800);
  await p.goto(`${U}/barcode`); await p.locator('#bc').fill('8034105890015'); await p.getByRole('button', { name: 'Find' }).click(); await p.waitForTimeout(700); await p.clock.runFor(1500); const again = await p.getByTestId('sheet-summary').innerText(); check('the corrected numbers are used at the next scan', /884/.test(again) && !(await p.getByTestId('check-note').count()), again);
  for (const w of [320, 430]) { await p.setViewportSize({ width: w, height: 740 }); await p.goto(`${U}/history?view=week`); await p.getByTestId('week-remind').click(); const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); check(`${w}px fits`, o <= 0, o); }
  check('no errors', !errs.length, errs.join('|')); await ctx.close();

  // The real background worker: tapping a notification opens the page it's about.
  const c2 = await b.newContext({ permissions: ['notifications'] }), q = await c2.newPage(); await q.goto(U); await q.evaluate((s) => localStorage.setItem('protein-app', JSON.stringify({ state: s, version: 2 })), { ...base, entries: [], scheduledWorkouts: [run] });
  const reg = await q.evaluate(async () => { await navigator.serviceWorker.register('/sw.js'); const r = await navigator.serviceWorker.ready; return !!r.active; }); await q.reload(); await q.waitForTimeout(1500);
  const sw = c2.serviceWorkers()[0]; const handled = sw && await sw.evaluate(async () => { const n = { close() {}, data: { link: '/history?view=week' } }; const e = new Event('notificationclick'); e.notification = n; let done; e.waitUntil = (x) => { done = x; }; self.dispatchEvent(e); await Promise.race([Promise.resolve(done).catch(() => 0), new Promise((r) => setTimeout(r, 3000))]); return !!done; }).catch((e) => String(e.message).slice(0, 200));
  await q.waitForTimeout(1200); check('tapping a notification is handled', reg && handled === true, `${reg} ${handled}`); check('and opens the planner', c2.pages().some((x) => /view=week/.test(x.url())), c2.pages().map((x) => x.url()).join());
  console.log(fails ? `${fails} failed` : 'all good'); await b.close(); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL crashed', e.message.slice(0, 600)); process.exit(1); });
