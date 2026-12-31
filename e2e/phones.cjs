/** Real phone settings (size, pixel density, touch, browser name) on every main screen: nothing cut off,
 * nothing wider than the phone, buttons big enough to tap, slow internet and no internet handled.
 * APP_URL=http://127.0.0.1:4192 node e2e/phones.cjs   (PHONE="iPhone SE" for one phone) */
const { chromium, devices } = require('playwright');
const URL0 = process.env.APP_URL || 'http://127.0.0.1:4192';
const PHONES = process.env.PHONE ? [process.env.PHONE] : ['iPhone SE', 'iPhone 13', 'iPhone 14 Pro Max', 'Pixel 7', 'Galaxy S9+'];
const PAGES = ['/', '/add', '/snap', '/coach', '/recipes', '/train', '/grocery', '/insights', '/feed', '/profile', '/settings', '/barcode', '/meal'];
const PROFILE = JSON.stringify({ state: { profile: { name: 'Sam', bodyWeightKg: 70, heightCm: 170, age: 30, sex: 'female', activity: 'active', goals: ['maintain'], goal: 'maintain', diet: 'all', goalMode: 'fixed', goalGrams: 110, gramsPerKg: 1.6 } }, version: 0 });
let bad = 0;
const ok = (c, m) => { if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); };

(async () => {
  const b = await chromium.launch();
  await Promise.all(PHONES.map(async (name) => {
    const ctx = await b.newContext({ ...devices[name] });
    await ctx.addInitScript((v) => { sessionStorage.setItem('nutivili-in-app', '1'); if (!localStorage.getItem('protein-app')) localStorage.setItem('protein-app', v); }, PROFILE);
    const p = await ctx.newPage(); const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    const wide = [], small = [], lost = [], seenText = new Map();
    for (const u of PAGES) {
      await p.goto(URL0 + u, { waitUntil: 'load' }); await p.waitForTimeout(900);
      const r = await p.evaluate(() => {
        const W = document.documentElement.clientWidth;
        const scrolls = (e) => { for (let x = e.parentElement; x; x = x.parentElement) { const o = getComputedStyle(x).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') return true; } return false; };
        const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
        return {
          page: document.documentElement.scrollWidth - W,
          out: [...document.querySelectorAll('button,a,input,h1,h2,p')].filter((e) => seen(e) && !scrolls(e) && e.getBoundingClientRect().right > W + 1).map((e) => (e.textContent || e.tagName).trim().slice(0, 30)).slice(0, 3),
          tiny: [...document.querySelectorAll('button')].filter((e) => { const r = e.getBoundingClientRect(), hit = e.classList.contains('hit') || e.className.includes('before:-inset') ? 24 : 0; /* these have an invisible, wider tap edge */ return seen(e) && (r.width + hit < 32 || r.height + hit < 32); }).map((e) => (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30)).slice(0, 4),
          blank: document.body.innerText.trim().length < 20 || /NaN|undefined|\[object/.test(document.body.innerText), path: location.pathname, text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 400),
        };
      });
      if (seenText.has(r.text)) lost.push(`${u} looks the same as ${seenText.get(r.text)}`); seenText.set(r.text, u);
      if (r.path !== u) lost.push(`${u} went to ${r.path}`);
      if (process.env.SHOW) console.log(name, u, r.text.slice(0, 110));
      if (r.page > 1 || r.out.length || r.blank) wide.push(`${u} +${r.page} ${r.out.join(' / ')}${r.blank ? ' BLANK' : ''}`);
      if (r.tiny.length) small.push(`${u}: ${r.tiny.join(', ')}`);
    }
    ok(!lost.length, `${name}: each address opens its own screen${lost.length ? ' -> ' + lost.join(' | ') : ''}`);
    ok(!wide.length, `${name}: every screen fits${wide.length ? ' -> ' + wide.join(' | ') : ''}`);
    ok(!small.length, `${name}: every button is big enough to tap${small.length ? ' -> ' + small.join(' | ') : ''}`);
    ok(!errors.length, `${name}: no errors${errors.length ? ' -> ' + [...new Set(errors)].slice(0, 3).join(' | ') : ''}`);
    await ctx.close();
  }));
  // Slow phone internet: something shows straight away, and the screen works in the end. Then no internet at all.
  if (!process.env.PHONE) {
    const ctx = await b.newContext({ ...devices['iPhone 13'] });
    await ctx.addInitScript((v) => { sessionStorage.setItem('nutivili-in-app', '1'); if (!localStorage.getItem('protein-app')) localStorage.setItem('protein-app', v); }, PROFILE);
    const p = await ctx.newPage(), cdp = await ctx.newCDPSession(p);
    await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: 1.6e6 / 8, uploadThroughput: 0.75e6 / 8 });
    const t = Date.now(); await p.goto(URL0 + '/recipes', { waitUntil: 'commit' });
    await p.locator('#boot img, [data-booting], h1').first().waitFor({ state: 'visible', timeout: 15000 }); ok(Date.now() - t < 4000, `slow internet: something shows after ${((Date.now() - t) / 1000).toFixed(1)} s`);
    await p.getByRole('button', { name: 'High protein' }).first().waitFor({ timeout: 30000 }); ok(true, `slow internet: Recipes ready after ${((Date.now() - t) / 1000).toFixed(1)} s`);
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await p.goto(URL0 + '/'); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(6000);
    await ctx.setOffline(true);
    for (const u of ['/', '/add', '/recipes', '/train', '/grocery']) { await p.goto(URL0 + u, { waitUntil: 'load' }).catch(() => undefined); await p.waitForTimeout(700); ok((await p.locator('body').innerText()).trim().length > 20 && !(await p.locator('[data-booting]').count()), `no internet: ${u} still opens`); }
    await ctx.close();
  }
  await b.close();
  console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
