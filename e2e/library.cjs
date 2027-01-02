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
  async function person(name, { plus, out, owner } = {}) {
    const s = out ? null : await (await fetch(U + '/auth/v1/verify', { method: 'POST', body: JSON.stringify({ email: owner ? `boss-${THEME}@test.invalid` : `${name}-${run}@test.invalid`, token: '123456' }) })).json(), id = s?.user.id;
    if (s) { sql(`insert into profiles_public (user_id, display_name, username) values ('${id}','${name} Stone','${name.toLowerCase()}_${run}') on conflict (user_id) do nothing`); await fetch(`${U}/test/plus?id=${id}${plus || owner ? '' : '&off=1'}`); }
    const c = await b.newContext({ viewport: { width: W, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] });
    await c.addInitScript(([s, name, theme, adminMode]) => {
      sessionStorage.setItem('nutivili-in-app', '1'); if (localStorage.getItem('protein-app')) return;
      if (s) localStorage.setItem('sb-127-auth-token', JSON.stringify(s));
      const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      localStorage.setItem('protein-app', JSON.stringify({ state: { profile: { name, bodyWeightKg: 70, heightCm: 170, age: 30, sex: 'female', activity: 'moderate', goals: ['maintain'], country: 'United States' }, settings: { aiOkAt: 1, theme, adminMode, onboarded: true }, entries: [{ id: 'e1', foodId: 'x', date: day, meal: 'lunch', grams: 200, loggedAt: Date.now(), food: { name: 'Lentils', state: 'cooked', per100: { kcal: 116, protein: 9, carbs: 20, fat: 0.4, fiber: 7.9, iron: 3.3, zinc: 1.3 }, source: 'usda' } }] }, version: 2 }));
    }, [s, name, THEME, !!owner]);
    const p = await c.newPage(); p.setDefaultTimeout(7000); p.on('pageerror', (e) => errs.push(`${name}: ${e.message}`)); p.on('dialog', (d) => d.accept());
    return Object.assign(p, { id, go: async (u) => { await p.goto(U + u); await p.waitForTimeout(600); } });
  }
  const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const count = (p, t) => p.getByTestId(t).count();
  const member = async () => {
    const [ada, ben] = await Promise.all([person('Ada', { plus: true }), person('Ben')]);
    await ada.go('/'); check('Plus: Home has one Wellness Library card', await until(ada, /Wellness Library/) && (await count(ada, 'wellness-card')) === 1, await text(ada));
    await ada.getByTestId('wellness-card').click();
    check('the front page: line, eight cards, Discover and suggestions', await until(ada, /Explore, learn and build healthier routines\..*Hair & Scalp.*Skin & Beauty.*Natural Ingredients.*Women’s Wellness.*Body Care.*Daily Habits.*Sleep & Recovery.*Nutrition & Beauty.*Discover.*All topics.*Saved guides and routines.*My wellness routines.*Recently viewed.*For you/) && (await ada.locator('[data-testid^=cat-]').count()) === 8, await text(ada)); await shot(ada, 'front', true);
    check('the page fits the phone', await fits(ada));
    await ada.getByTestId('all-topics').click(); await ada.getByTestId('topic-list').waitFor(); check('All topics lists 15, each with guides', (await ada.locator('[data-testid^=topic-]').count()) >= 15 && !/\b0\b/.test(await ada.getByTestId('topic-list').innerText()), await text(ada)); await shot(ada, 'topics', true); check('it fits', await fits(ada));
    for (const c of ['oral', 'eyes', 'supplements', 'lifestyle', 'women']) { await ada.go(`/library?cat=${c}`); check(`${c}: opens with topics and guides`, (await count(ada, 'guide-row')) >= 9 && (await ada.getByTestId('subs').locator('button').count()) >= 3 && await fits(ada), await text(ada)); }
    await ada.go('/library'); await ada.getByTestId('cat-skin').click(); await ada.getByTestId('guide-list').waitFor(); const all = await count(ada, 'guide-row'); await shot(ada, 'skin');
    await ada.getByTestId('subs').getByText('Skin concerns').click(); await ada.waitForTimeout(200); const some = await count(ada, 'guide-row'); check('a subcategory narrows the list', some > 0 && some < all, `${some} of ${all}`);
    await ada.getByTestId('filters').click(); await ada.getByTestId('filter-sheet').getByText('Good for beginners').click(); await ada.getByTestId('filter-sheet').getByText('Concerns', { exact: true }).click(); await ada.waitForTimeout(200); await shot(ada, 'filters'); const say = +(await ada.getByTestId('show-results').innerText()).replace(/\D/g, ''); await ada.getByTestId('show-results').click(); await ada.waitForTimeout(400);
    check('filters narrow further, and the button told the truth', say > 0 && say < some && (await count(ada, 'guide-row')) === say && /kind=concern/.test(ada.url()), `${say} ${await text(ada)}`);
    await ada.getByText('Clear filters').click(); await ada.waitForTimeout(200); check('clearing filters keeps the category', (await count(ada, 'guide-row')) === some, await text(ada));
    await ada.goBack(); check('Back returns to the front page', await until(ada, /Discover.*For you/), await text(ada));
    await ada.getByTestId('filters').click(); await ada.getByTestId('filter-sheet').getByText('Evening', { exact: true }).click(); await ada.getByTestId('filter-sheet').getByText('Oral Health').click(); await ada.getByTestId('show-results').click(); check('filters work from the front page too', await until(ada, /Evening mouth routine/) && (await count(ada, 'guide-row')) === 1, await text(ada));
    await ada.go('/library'); const box1 = ada.getByLabel('Search the library');
    for (const [q, re] of [['pimples', /acne|spots/i], ['bleeding gums', /Healthy gums/], ['creatine', /Creatine/], ['night sweats menopause', /menopause/i]]) { await box1.fill(q); check(`search: ${q}`, await until(ada, re) && (await count(ada, 'guide-row')) > 0, await text(ada)); }
    await box1.fill('qqzz'); check('a search with no result says so and offers a way on', await until(ada, /Nothing found.*See everything/), await text(ada));
    // A routine, from finding it to seeing it done.
    await ada.go('/library?view=routines'); check('My routines explains itself when empty', await until(ada, /Save a routine and it shows up here/), await text(ada));
    await ada.go('/library/oral-routine'); check('a routine opens with steps, related guides and its checked date', await until(ada, /Steps 0 of \d.*Related guides.*Sources and labels.*Sources checked .*2027/), await text(ada)); await shot(ada, 'routine', true);
    await ada.getByTestId('step').first().click(); check('a step can be ticked', await until(ada, /Steps 1 of/)); await ada.reload(); check('and it stays ticked today', await until(ada, /Steps 1 of/), await text(ada));
    const n = await count(ada, 'step'); for (let i = 1; i < n; i++) await ada.getByTestId('step').nth(i).click(); check('ticking the last step marks it done', await until(ada, /Done today\. Undo/) && /Done on 1 of/.test(await ada.getByTestId('week').getAttribute('aria-label')), await text(ada));
    await ada.getByTestId('save-guide').click(); await ada.go('/library'); check('the front page counts it', await until(ada, /My wellness routines 1 of 1 done/), await text(ada));
    // A reminder for it: on at the usual evening time, moved, and still there after a reload.
    await ada.go('/library/oral-routine'); await ada.getByTestId('routine-remind').getByRole('switch').click(); const remindAt = () => ada.evaluate(() => JSON.parse(localStorage.getItem('protein-app')).state.settings.routineTimes?.['oral-routine']?.time);
    await ada.getByTestId('routine-time').waitFor(); check('a routine reminder starts at its usual time', (await remindAt()) === '21:00', await remindAt()); await ada.getByTestId('routine-time').fill('20:15'); await ada.getByTestId('routine-remind').scrollIntoViewIfNeeded(); await shot(ada, 'routine-remind');
    await ada.reload(); await ada.getByTestId('routine-time').waitFor(); check('and keeps the time chosen', (await remindAt()) === '20:15' && (await ada.getByTestId('routine-time').inputValue()) === '20:15', await remindAt());
    await ada.getByTestId('routine-remind').getByRole('switch').click(); check('and goes off', (await remindAt()) === undefined); await ada.go('/library');
    await ada.getByTestId('my-routines').click(); await ada.getByTestId('routine-list').waitFor(); await shot(ada, 'my-routines'); await ada.getByTestId('routine-row').locator('button').click(); await ada.goto(`${U}/library`); check('and it can be undone there', await until(ada, /My wellness routines 0 of 1 done/), await text(ada));
    await ada.getByTestId('recent-guides').click(); check('Recently viewed has what was opened', await until(ada, /Evening mouth routine/), await text(ada));
    await ada.go('/library?saved=1'); check('a saved routine is in Saved', (await count(ada, 'guide-row')) === 1, await text(ada));
    await ada.go('/library/iron-hair'); check('a nutrition guide shows today’s own numbers', await ada.getByTestId('guide-nutrients').waitFor().then(() => true, () => false) && /Iron/.test(await ada.getByTestId('guide-nutrients').innerText()), await text(ada));
    await ada.go('/library/rosemary-oil'); await ada.getByTestId('safety').waitFor(); check('an ingredient page: fixed questions, a grade, tradition marked as tradition, and safety', /What it is.*Traditional uses Traditional use.*What studies show (Limited|Insufficient|Strong) evidence.*On hair.*On skin.*Safety.*Allergy and irritation.*Ask first/.test(await text(ada)), await text(ada)); await shot(ada, 'ingredient', true); check('it fits', await fits(ada));
    await ada.go('/search?q=dark spots'); const box = ada.locator('input').first(); if (!(await box.inputValue())) await box.fill('dark spots'); check('the app’s own search finds guides', await ada.getByTestId('search-section-wellness-library').waitFor().then(() => true, () => false), await text(ada));
    await ada.go('/'); await ada.getByTestId('nav-plus').first().click().catch(() => 0); check('the + menu has Explore Wellness', await until(ada, /Explore Wellness/), await text(ada));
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
  const owner = async () => {
    const [boss, cat] = await Promise.all([person('Boss', { owner: true }), person('Cat', { plus: true })]), id = `rice-water-${run}`;
    await cat.go('/library/manage'); check('a member can’t open the editor', await until(cat, /only for the app owner/) && (await count(cat, 'manage-list')) === 0, await text(cat));
    await cat.go('/library/manage/honey'); check('or an article in it', await until(cat, /only for the app owner/), await text(cat));
    await boss.go('/library'); await boss.getByTestId('manage-library').click(); await boss.getByTestId('manage-list').waitFor(); check('the owner sees every article and where it stands', /All 2\d\d.*Published 2\d\d.*Drafts.*Unpublished.*Needs a review/.test(await text(boss)), await text(boss)); await shot(boss, 'manage');
    await boss.getByTestId('new-article').click(); await boss.getByTestId('a-title').fill(`Rice water ${run}`); await boss.getByTestId('publish').click(); check('an unfinished article is refused, with the reasons', await until(boss, /Not ready to publish yet.*Add at least one source/), await text(boss)); await shot(boss, 'refused');
    await boss.getByTestId('a-sum').fill('The water left after you wash or soak rice.'); await boss.getByTestId('a-sub').fill('Hair care'); await boss.getByLabel(/Search words/).fill(`rice water, rice rinse, ${run}`);
    await boss.getByLabel('Heading 1').fill('What it is'); await boss.getByLabel('Text 1').fill('Cloudy water with a little starch in it. People in parts of Asia have rinsed their hair with it for a very long time, and it has become popular online. It is cheap and easy to make at home from rice you were going to cook anyway.');
    await boss.getByText('Add a section').click(); await boss.getByLabel('Heading 2').fill('How to try it'); await boss.getByLabel('Text 2').fill('- Use it after shampoo\n- Leave it for five minutes\n- Rinse well and use conditioner\n- Once a week is plenty');
    await boss.getByLabel(/^Sources\s*One/).fill('American Academy of Dermatology: healthy hair tips | https://www.aad.org/public/everyday-care/hair-scalp-care/hair/healthy-hair-tips'); await boss.getByLabel(/Related guides/).fill('hair-growth-myths, wash-straight'); await boss.getByTestId('checked-today').click();
    await boss.getByText('Preview', { exact: true }).click(); check('the preview shows it as members will see it', await until(boss, /What it is.*Cloudy water.*How to try it.*Related guides/), await text(boss)); await shot(boss, 'preview', true); await boss.getByText('Edit', { exact: true }).click(); await shot(boss, 'editor', true); check('the editor fits the phone', await fits(boss));
    await boss.getByTestId('save-draft').click(); check('a draft is saved', await until(boss, /Edit article Draft/), await text(boss));
    const reach = (p, x) => p.evaluate(async (x) => { const s = JSON.parse(localStorage.getItem('sb-127-auth-token')); return (await fetch(`/api/usage?guide=${x}`, { headers: { 'x-user-token': s.access_token } })).status; }, x);
    const before = await reach(cat, id); await cat.go(`/library/${id}`); await cat.waitForTimeout(900); check('a member can’t reach the draft by its address or the API', before === 404 && /\/library$/.test(new URL(cat.url()).pathname), `${before} ${cat.url()}`);
    await boss.getByTestId('publish').click(); check('it publishes', await until(boss, /Edit article Published/), await text(boss));
    await cat.evaluate(() => localStorage.removeItem('nutivili-library')); await cat.go('/library'); await cat.waitForTimeout(500); await cat.getByLabel('Search the library').fill('rice water'); check('members find it by searching, with no app update', await until(cat, new RegExp(`Rice water ${run}`, 'i')), await text(cat));
    await cat.getByText(`Rice water ${run}`).click(); check('and read it', await until(cat, /Cloudy water.*Leave it for five minutes/), await text(cat));
    await boss.getByTestId('unpublish').click(); check('it can be taken down', await until(boss, /Edit article Unpublished/), await text(boss)); const after = await reach(cat, id); check('and is closed to members straight away', after === 404, after);
    await boss.getByTestId('republish').click(); check('and put back', await until(boss, /Edit article Published/) && (await reach(cat, id)) === 200, await text(boss));
    sql(`delete from wellness_articles where id='${id}'`);
  };
  const visitor = async () => { const v = await person('Vic', { out: true }); await v.go('/library/acne'); await v.waitForTimeout(600); check('signed out: the guide stays closed', /Sign in|comes with Plus/.test(await text(v)) && !/Sources and labels/.test(await text(v)), await text(v)); await shot(v, 'signed-out'); };
  const ONLY = process.env.ONLY;
  await Promise.all([ONLY === 'member' ? 0 : owner().catch((e) => check('owner finished', false, e.message)), ONLY === 'owner' ? 0 : member().catch((e) => check('member finished', false, e.message)), visitor().catch((e) => check('visitor finished', false, e.message))]);
  check('no page errors', !errs.length, errs.join(' | ')); await b.close(); console.log(`${good} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})();
