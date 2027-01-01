/* Wellness Library: a Plus member, a Free member and sharing between them, against the private accounts server.
   APP_URL=http://127.0.0.1:4300 PSQL="psql -h 127.0.0.1 -p 5499 -U postgres -d app" node e2e/library.cjs */
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const U = process.env.APP_URL, SHOT = process.env.SHOT, THEME = process.env.THEME || 'light', W = +(process.env.WIDTH || 390);
const sql = (q) => execSync(process.env.PSQL + ' -Atq', { input: q }).toString().trim();
const run = Math.random().toString(36).slice(2, 8); let bad = 0, good = 0;
const check = (n, ok, x = '') => { if (ok) good++; else bad++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : '[' + String(x).replace(/\s+/g, ' ').slice(0, 400) + ']'); };
(async () => {
  const b = await chromium.launch(), errs = [];
  const text = async (p) => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
  const until = async (p, re, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (re.test(await text(p))) return true; await p.waitForTimeout(120); } return false; };
  const shot = async (p, n, full) => { if (SHOT) { await p.waitForTimeout(450); await p.screenshot({ path: `${SHOT}/lib-${n}-${THEME}-${W}.png`, fullPage: !!full }); } };
  async function person(name, { plus, out } = {}) {
    const s = out ? null : await (await fetch(U + '/auth/v1/verify', { method: 'POST', body: JSON.stringify({ email: `${name}-${run}@test.invalid`, token: '123456' }) })).json(), id = s?.user.id;
    if (s) { sql(`insert into profiles_public (user_id, display_name, username) values ('${id}','${name} Stone','${name.toLowerCase()}_${run}') on conflict (user_id) do nothing`); await fetch(`${U}/test/plus?id=${id}${plus ? '' : '&off=1'}`); }
    const c = await b.newContext({ viewport: { width: W, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] });
    await c.addInitScript(([s, name, theme]) => {
      sessionStorage.setItem('nutivili-in-app', '1'); if (localStorage.getItem('protein-app')) return;
      if (s) localStorage.setItem('sb-127-auth-token', JSON.stringify(s));
      const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      localStorage.setItem('protein-app', JSON.stringify({ state: { profile: { name, bodyWeightKg: 70, heightCm: 170, age: 30, sex: 'female', activity: 'moderate', goals: ['maintain'], country: 'United States' }, settings: { theme, onboarded: true }, entries: [{ id: 'e1', foodId: 'x', date: day, meal: 'lunch', grams: 200, loggedAt: Date.now(), food: { name: 'Lentils', state: 'cooked', per100: { kcal: 116, protein: 9, carbs: 20, fat: 0.4, fiber: 7.9, iron: 3.3, zinc: 1.3 }, source: 'usda' } }] }, version: 2 }));
    }, [s, name, THEME]);
    const p = await c.newPage(); p.setDefaultTimeout(7000); p.on('pageerror', (e) => errs.push(`${name}: ${e.message}`)); p.on('dialog', (d) => d.accept());
    return Object.assign(p, { id, go: async (u) => { await p.goto(U + u); await p.waitForTimeout(600); } });
  }
  const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const member = async () => {
    const [ada, ben] = await Promise.all([person('Ada', { plus: true }), person('Ben')]);
    await ada.go('/'); check('Plus: Home has one Wellness Library card', await until(ada, /Wellness Library/) && (await ada.getByTestId('wellness-card').count()) === 1, await text(ada)); await shot(ada, 'home');
    await ada.getByTestId('wellness-card').click(); check('it opens the library as its own page', await until(ada, /Hair & scalp.*Skin & beauty.*Nails & hands.*Natural ingredients.*Healthy habits.*Body & lifestyle.*Beauty nutrition.*Good places to start/) && new URL(ada.url()).pathname === '/library', await text(ada)); await shot(ada, 'browse', true);
    check('the page fits the phone', await fits(ada));
    await ada.getByTestId('cat-skin').click(); await ada.getByTestId('guide-list').waitFor(); const all = await ada.getByTestId('guide-row').count();
    await shot(ada, 'skin'); const sub = ada.getByTestId('subs').locator('button').nth(1); await sub.click(); await ada.waitForTimeout(200); const some = await ada.getByTestId('guide-row').count(); check('a subcategory narrows the list', some > 0 && some < all, `${all} → ${some}`);
    await ada.getByTestId('subs').locator('button').first().click(); await ada.getByTestId('kinds').getByText('Routines').click(); await ada.waitForTimeout(200); const rows = await ada.getByTestId('guide-row').allInnerTexts(); check('the Routines filter shows only routines', rows.length > 0 && rows.every((r) => /Routine ·/.test(r)), rows.join('|'));
    await ada.goBack(); check('Back returns to all topics', await until(ada, /Good places to start/), await text(ada));
    await ada.getByLabel('Search the library').fill('pimples'); check('search understands everyday words', await until(ada, /acne|spots/i) && (await ada.getByTestId('guide-row').count()) > 0, await text(ada));
    await ada.getByLabel('Search the library').fill('qqzz'); check('a search with no result says so and offers a way on', await until(ada, /Nothing found.*See everything/), await text(ada));
    await ada.go('/library/simple-skincare'); check('a routine opens with steps, labels and sources', await until(ada, /Steps 0 of \d/) && (await ada.locator('[data-testid^=basis-]').count()) > 0 && /Sources and labels/.test(await text(ada)) && /not medical advice/.test(await text(ada)), await text(ada)); await shot(ada, 'routine', true); check('the guide fits the phone', await fits(ada));
    await ada.getByTestId('step').first().click(); check('a step can be ticked', await until(ada, /Steps 1 of/)); await ada.reload(); check('and it stays ticked today', await until(ada, /Steps 1 of/), await text(ada));
    await ada.getByTestId('save-guide').click(); await ada.go('/library?saved=1'); check('a saved routine is in Saved', await until(ada, /Saved/) && (await ada.getByTestId('guide-row').count()) === 1, await text(ada));
    await ada.go('/library/iron-hair'); check('a nutrition guide shows today’s own numbers', await ada.getByTestId('guide-nutrients').waitFor().then(() => true, () => false) && /Iron/.test(await ada.getByTestId('guide-nutrients').innerText()), await text(ada)); await shot(ada, 'iron', true);
    await ada.go('/library/rosemary-oil'); check('an ingredient guide has a safety note', await ada.getByTestId('safety').waitFor().then(() => true, () => false), await text(ada)); await shot(ada, 'ingredient', true);
    await ada.go('/search?q=dark spots'); const box = ada.locator('input').first(); if (!(await box.inputValue())) await box.fill('dark spots'); check('the app’s own search finds guides', await ada.getByTestId('search-section-wellness-library').waitFor().then(() => true, () => false), await text(ada)); await shot(ada, 'search');
    await ada.go('/'); await ada.getByTestId('nav-plus').first().click().catch(() => 0); check('the + menu has Explore Wellness', await until(ada, /Explore Wellness/), await text(ada)); await shot(ada, 'plus-menu');
    // Sharing
    await ada.go('/library/acne'); await until(ada, /Sources/); await ada.getByLabel('Share').click(); check('Share offers Feed, message and link', await until(ada, /Post to Feed.*Send in a message.*Share a link/)); await shot(ada, 'share');
    await ada.getByText('Post to Feed').click(); await ada.getByTestId('attached-guide').waitFor(); await shot(ada, 'compose'); await ada.getByTestId('post-text').fill(`This helped ${run}`); await ada.getByRole('button', { name: /^Post$/ }).first().click(); await ada.waitForTimeout(1200);
    const cap = sql(`select coalesce(title,'')||' '||coalesce(caption,'') from posts where user_id='${ada.id}'`); check('the post carries the guide', cap.includes(`This helped ${run}`) && /\/library\/acne/.test(cap), cap);
    await ada.go('/library/acne'); await until(ada, /Sources/); await ada.getByLabel('Share').click(); await ada.getByText('Send in a message').click(); check('sending asks who to', await until(ada, /Choose who to send/), await text(ada));
    await ada.goto(`${U}/messages?with=${ben.id}&guide=acne`); await ada.getByTestId('chat-guide').waitFor(); await ada.getByTestId('send').click(); check('the message shows a guide card, not a raw link', await ada.getByTestId('guide-card').waitFor().then(() => true, () => false) && !/https?:/.test(await text(ada)), await text(ada)); await shot(ada, 'message');
    // Ben, on Free
    let leaked = false; ben.on('response', async (r) => { if (r.url().includes('guide=') && r.status() === 200) leaked = true; });
    await ben.go('/'); await ben.waitForTimeout(600); check('Free: no library card on Home', (await ben.getByTestId('wellness-card').count()) === 0);
    await ben.go('/feed'); const post = ben.getByTestId('post').filter({ hasText: run }); await post.getByTestId('guide-card').waitFor(); check('Free: the shared post shows the card marked Plus', /Plus/.test(await post.getByTestId('guide-card').innerText()) && !/https?:/.test(await post.innerText()), await post.innerText()); await shot(ben, 'free-post');
    await post.getByTestId('guide-card').click(); check('Free: opening it gives the Plus page, not the guide', await until(ben, /comes with Plus.*See Plus/) && !/Sources and labels/.test(await text(ben)), await text(ben)); await shot(ben, 'free-guide');
    await ben.go(`/messages?with=${ada.id}`); check('Free: same in a message', await ben.getByTestId('guide-card').waitFor().then(() => true, () => false) && /Plus/.test(await ben.getByTestId('guide-card').innerText()), await text(ben));
    await ben.go('/library'); check('Free: the library is one tidy Plus page', await until(ben, /comes with Plus.*See Plus/) && (await ben.getByTestId('guide-row').count()) === 0 && (await ben.getByLabel('Search the library').count()) === 0, await text(ben)); await shot(ben, 'free-library', true);
    await ben.evaluate(() => { const s = JSON.parse(localStorage.getItem('protein-app')); s.state.serverTier = 'plus'; localStorage.setItem('protein-app', JSON.stringify(s)); }); await ben.go('/library/acne'); await ben.waitForTimeout(800); check('Free: changing the phone’s own data doesn’t open a guide', !/Sources and labels/.test(await text(ben)) && !leaked, await text(ben));
    // Ada's plan ends
    await fetch(`${U}/test/plus?id=${ada.id}&off=1`); await ada.go('/library/dark-spots'); await ada.waitForTimeout(600); check('when Plus ends, guides close', await until(ada, /comes with Plus/) && !/Sources and labels/.test(await text(ada)), await text(ada));
  };
  const visitor = async () => { const v = await person('Vic', { out: true }); await v.go('/library/acne'); await v.waitForTimeout(600); check('signed out: the guide stays closed', /Sign in|comes with Plus/.test(await text(v)) && !/Sources and labels/.test(await text(v)), await text(v)); await shot(v, 'signed-out'); };
  await Promise.all([member().catch((e) => check('member finished', false, e.message)), visitor().catch((e) => check('visitor finished', false, e.message))]);
  check('no page errors', !errs.length, errs.join(' | ')); await b.close(); console.log(`${good} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})();
