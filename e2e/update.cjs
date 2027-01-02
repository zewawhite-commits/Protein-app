/* A phone with an older version installed gets the new one: by the update link and by "Check for updates". Needs OLD and NEW: two built folders. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const { OLD, NEW, ONLY } = process.env, T = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
(async () => {
  let dir = OLD, slow = 0, cut = false, hang = false, bad = 0; const check = (n, ok, x = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : String(x).slice(0, 300)); };
  const s = http.createServer((q, r) => {
    const u = q.url.split('?')[0].replace(/^\/newest\/assets\//, '/assets/'); if (u.startsWith('/api/')) { r.setHeader('content-type', 'application/json'); return r.end(JSON.stringify({ tier: 'pro', admin: true, used: {}, limits: {} })); }
    const saving = u.startsWith('/assets/index-') && q.headers['sec-fetch-dest'] === 'empty'; // the update's own download, not the page's
    if (cut && saving) return q.socket.destroy();
    if (hang && saving) return; // never answers
    let f = path.join(dir, u); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dir, 'index.html');
    r.setHeader('content-type', T[path.extname(f)] ?? 'application/octet-stream'); r.setHeader('cache-control', 'no-store');
    setTimeout(() => fs.createReadStream(f).pipe(r), slow && u.startsWith('/assets/index-') ? slow : 0);
  }).listen(0); const U = `http://localhost:${s.address().port}`, b = await chromium.launch();
  const phone = async () => {
    dir = OLD; slow = 0; cut = hang = false; const c = await b.newContext({ viewport: { width: 390, height: 760 } }), p = await c.newPage();
    await p.addInitScript(() => { sessionStorage.setItem('nutivili-in-app', '1'); if (!localStorage.getItem('protein-app')) localStorage.setItem('protein-app', JSON.stringify({ state: { profile: { name: 'Sam', bodyWeightKg: 70, heightCm: 170, age: 30, sex: 'female', goals: ['maintain'], goalMode: 'perKg', gramsPerKg: 1.6, diet: 'all', termsAcceptedAt: 1, createdAt: 1 }, settings: { onboarded: true, theme: 'light' }, entries: [{ id: 'kept', date: '2026-12-30', meal: 'lunch', foodId: 'x', grams: 100, createdAt: 1, loggedAt: 1, food: { id: 'x', name: 'Rice', per100: { kcal: 130, protein: 3, carbs: 28, fat: 0, fiber: 0 }, portions: [] } }] }, version: 2 })); });
    await p.goto(U); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(() => navigator.serviceWorker.controller || navigator.serviceWorker.getRegistration().then((r) => !!r.active)); await p.reload(); await p.waitForFunction(() => !!navigator.serviceWorker.controller);
    return { c, p };
  };
  const ver = (p) => p.evaluate(() => document.querySelector('script[src*="assets/index-"]')?.getAttribute('src')), newest = /assets\/index-[^"]*\.js/.exec(fs.readFileSync(path.join(NEW, 'index.html'), 'utf8'))[0];
  const kept = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('protein-app')).state.entries.some((e) => e.id === 'kept'));
  if (!ONLY || ONLY === 'normal') { const { c, p } = await phone(); check('starts on the older version', !(await ver(p)).includes(newest));
    dir = NEW; slow = 2500; await p.goto(`${U}/app-signin-update.html#owner`); check('the link says what it is doing', await p.getByText('Getting the newest version').isVisible()); if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/update-link.png` });
    await p.waitForURL('**/owner', { timeout: 30000 }); await p.getByRole('button', { name: 'Start the third test' }).waitFor({ timeout: 15000 });
    check('the link ends on the newest version, at the test', (await ver(p)).includes(newest), await ver(p)); check('nothing saved is lost', await kept(p));
    await p.goto(U); check('and it stays on the newest version', (await ver(p)).includes(newest)); await p.goto(`${U}/app-signin-update.html#owner`); await p.waitForURL('**/owner', { timeout: 15000 }); check('opening the link again just opens the app', true); await c.close(); }
  const fallback = async (name, before) => { const { c, p } = await phone(); dir = NEW; await before(c, p); const asked = []; let open = false; p.on('request', (r) => { asked.push(r.url()); if (r.url().includes('app-signin-open')) open = true; }); const t = Date.now(); await p.goto(`${U}/app-signin-update.html#owner`); await p.waitForURL('**/owner', { timeout: 45000, waitUntil: 'commit' }); const s = Math.round((Date.now() - t) / 1000); hang = cut = false;
    await p.getByRole('button', { name: 'Start the third test' }).waitFor({ timeout: 15000 }); check(`${name}: still opens the newest version (${s}s)`, (await ver(p)).includes(newest) && s < 25 && Date.now() - t < 27000, await ver(p)); check(`${name}: food files are the new ones too`, asked.some((x) => x.includes('/data/foods.json?newest=1')) || !open, asked.slice(-3)); check(`${name}: nothing saved is lost`, await kept(p)); await c.close(); };
  if (!ONLY || ONLY === 'broken') await fallback('broken download', async () => { cut = true; });
  if (!ONLY || ONLY === 'hang') await fallback('download that never ends', async () => { hang = true; });
  if (!ONLY || ONLY === 'switch') await fallback('phone that never switches', async (c, p) => { await p.addInitScript(() => { ServiceWorker.prototype.postMessage = () => {}; }); });
  if (!ONLY || ONLY === 'offline') { const { c, p } = await phone(); dir = NEW; await p.goto(`${U}/app-signin-update.html#owner`, { waitUntil: 'commit' }).catch(() => 0); await c.close();
    const two = await phone(); dir = NEW; await two.p.route('**/app-signin-update.html?now=*', (r) => r.abort()); cut = true; await two.p.goto(`${U}/app-signin-update.html#owner`); await two.p.getByText('That didn’t work').waitFor({ timeout: 45000 }); check('no internet: says so, with Try again', await two.p.getByText('Try again', { exact: true }).isVisible());
    check('no internet: the saved app is kept', await two.p.evaluate(async () => !!(await navigator.serviceWorker.getRegistration('/'))?.active)); cut = false; await two.c.close(); }
  if (!ONLY || ONLY === 'button') { // The new app's own button, when the next update is slow to download.
    const { c, p } = await phone(); dir = NEW; await p.goto(`${U}/app-signin-update.html#settings`); await p.waitForURL('**/settings', { timeout: 30000 });
    await p.goto(`${U}/settings`); const btn = p.getByTestId('check-updates'); await btn.waitFor(); await btn.click(); await p.getByText('You have the latest version').waitFor({ timeout: 9000 }); check('the button says "latest" when it is', true);
    dir = OLD; slow = 4000; await btn.click(); await p.waitForTimeout(2500); check('while it downloads it never says "latest"', await p.getByText('Getting the newest version').isVisible());
    await p.waitForFunction((n) => !document.querySelector('script[src*="assets/index-"]').getAttribute('src').includes(n), newest, { timeout: 30000 }); check('then it switches by itself', true); await c.close(); }
  await b.close(); s.close(); console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 500)); process.exit(1); });
