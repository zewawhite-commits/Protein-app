/* Setup from the first screen to Home, on a small and a large phone: every question answered, both colours, the pregnancy
   question only for the people it's for, and what was answered saved. APP_URL=http://127.0.0.1:4192 node e2e/onboarding.cjs */
const { chromium, devices } = require('playwright');
const URL = process.env.APP_URL || 'http://127.0.0.1:4192', SHOTS = process.env.SHOTS;
const PEOPLE = [
  { who: 'iPhone SE', scheme: 'light', name: 'Sam', sex: 'Male', age: '31', kg: '88', cm: '181', goal: /Lose fat/, dir: /Lose weight/, target: '80', move: /3–5 a week/, diet: /^Vegetarian/, colour: 'Green', avoid: 'Peanuts', food: 'Banana' },
  { who: 'iPhone 13', scheme: 'dark', name: 'Mei', sex: 'Female', age: '28', kg: '58', cm: '165', goal: /Build muscle/, dir: /Gain weight/, target: '61', move: /6\+ a week/, diet: /No dietary/, colour: 'Pink', pregnant: 'No', food: 'Banana' },
  { who: 'Pixel 7', scheme: 'light', name: '', sex: 'Female', age: '63', kg: '70', cm: '160', goal: /Maintain/, dir: /Stay where I am/, move: /0 workouts/, diet: null, colour: 'Green', food: null },
];
(async () => {
  const b = await chromium.launch(); let bad = 0;
  const run = async (P) => {
    const out = [], ok = (t, v, more = '') => { if (!v) bad++; out.push(`${v ? 'PASS' : 'FAIL'} ${P.who}: ${t} ${v ? '' : more}`); };
    const c = await b.newContext({ ...devices[P.who], colorScheme: P.scheme }), p = await c.newPage(), errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.setDefaultTimeout(6000);
    let n = 0;
    const see = async (t) => {
      await p.waitForTimeout(450);
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (over > 1) ok(`${t} fits the screen`, false, `${over}px too wide`);
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/on-${P.who.replace(/\W/g, '')}-${String(++n).padStart(2, '0')}-${t}.png`, scale: 'css' });
    };
    const tap = (re) => p.getByRole('button', { name: re }).first().click(), title = (re) => p.getByRole('heading', { name: re }).waitFor();
    try {
      await p.goto(`${URL}/welcome`, { waitUntil: 'load' }); await see('welcome'); await tap(/get started|start/i);
      await title(/I’m Nuvi/); await p.getByRole('radio', { name: P.colour }).click(); await see('buddy');
      ok('the colour changes straight away', (await p.evaluate(() => document.documentElement.dataset.accent)) === P.colour.toLowerCase());
      await tap(/Let’s go/); await title(/your goals/); await see('goals'); await tap(P.goal); await tap(/^Continue/);
      await title(/accomplish/); await see('aim'); await tap(/More energy/);
      await title(/gets in your way/); await see('obstacles'); await tap(/Busy schedule/); await tap(/^Continue/);
      await title(/call you/); await p.fill('#ob-name', P.name); await see('name'); await tap(P.name ? /^Next/ : /Skip/);
      await title(/your sex/); if (P.name) ok('greets them by name', /Nice to meet you, /.test(await p.getByTestId('buddy-says').innerText())); await see('sex'); await tap(new RegExp(`^${P.sex}$`));
      await title(/How old/); await p.fill('#ob-age', '9'); ok('an impossible age is stopped', await p.getByRole('button', { name: /Enter your age/ }).isDisabled()); await p.fill('#ob-age', P.age); await see('age'); await tap(/^Next/);
      if (P.pregnant) { await title(/pregnant/); await see('pregnant'); await tap(new RegExp(`^${P.pregnant}$`)); }
      await title(/How tall/); ok('asked about pregnancy only when it applies', true);
      await tap(/kg · cm/); await p.fill('#ob-height', P.cm); await see('height'); await tap(/^Next/);
      await title(/weigh now/); await p.fill('#ob-weight', P.kg); await tap(/lb · ft/); const lb = await p.inputValue('#ob-weight'); ok('pounds match the kilos', Math.abs(Number(lb) - P.kg * 2.20462) < 0.6, lb); await tap(/kg · cm/); await see('weight'); await tap(/^Next/);
      await title(/lose or gain/); await see('direction'); await tap(P.dir);
      if (P.target) { await title(/goal weight/); await p.locator('#ob-goalweight-slide').fill(P.target); await see('goalweight'); await tap(/^Continue/); }
      await title(/How many workouts/); await see('activity'); await tap(P.move);
      await title(/How do you eat/); await see('diet'); await tap(P.diet ?? /Skip/);
      await title(/Anything else/); await tap(/^High-protein/); await see('prefs'); await tap(/^Next/);
      await title(/Where do you live/); await p.selectOption('#ob-country', 'Canada'); await see('country'); await tap(/^Next/);
      await title(/cuisines/); await p.getByTestId('cuisine').click(); await p.getByTestId('cuisine-Japanese').click(); await see('cuisines'); await p.keyboard.press('Escape'); await tap(/^Next/);
      await title(/allergies/); if (P.avoid) { await p.getByTestId('avoid').click(); await p.getByTestId(`avoid-${P.avoid}`).click(); await p.keyboard.press('Escape'); } await see('avoid'); await tap(P.avoid ? /^Next/ : /^None/);
      await title(/Terms/); await see('terms'); await p.getByLabel(/I agree to the Terms/).check(); await tap(/I agree and continue/); await see('building');
      await p.getByRole('button', { name: /I’m in/ }).waitFor(); await see('plan'); await tap(/I’m in/);
      await title(/eaten today/); await p.getByTestId('first-plate').locator('button').first().waitFor(); await see('plate0');
      if (P.food) { await p.getByLabel(new RegExp(`^Add ${P.food}`)).click(); ok('Nuvi says thanks when fed', /thank you/.test(await p.getByTestId('buddy-says').innerText())); await see('plate1'); await tap(/Add to my diary/); } else await tap(/Nothing yet/);
      if (await p.getByRole('button', { name: /See plans/ }).count()) { await see('tryfree'); await tap(/See plans/); }
      await title(/Choose your plan/); await see('choose'); await tap(/Start for free/); await p.getByTestId('home-greeting').waitFor(); await see('home');
      const st = await p.evaluate(() => { for (const k of Object.keys(localStorage)) try { const s = JSON.parse(localStorage[k]).state; if (s?.profile) return { p: s.profile, e: s.entries, a: s.settings.accent, left: localStorage['nutivili-onboarding'] }; } catch { /* not ours */ } });
      const q = st.p;
      ok('answers are saved', q.name === P.name && q.age === Number(P.age) && q.sex === P.sex.toLowerCase() && Math.abs(q.bodyWeightKg - P.kg) < 0.2 && Math.abs(q.heightCm - P.cm) <= 1 && q.country === 'Canada' && q.cuisines[0] === 'Japanese' && q.dietPrefs[0] === 'High-protein' && !q.pregnant && (!P.target || Math.abs(q.goalWeightKg - P.target) < 0.3) && q.obstacles[0] === 'Busy schedule' && !!q.termsAcceptedAt, JSON.stringify(q));
      ok('the allergy is saved', P.avoid ? q.avoid?.[0] === P.avoid : !q.avoid, JSON.stringify(q.avoid));
      ok('the food is in the diary once', st.e.length === (P.food ? 1 : 0), JSON.stringify(st.e.length));
      ok('the colour stays inside the app', (await p.evaluate(() => document.documentElement.dataset.accent)) === P.colour.toLowerCase() && (st.a ?? 'green') === P.colour.toLowerCase());
      ok('the setup draft is cleared', !st.left);
    } catch (e) { ok('finishes', false, `${await p.locator('h1').first().innerText().catch(() => '')} ${e.message.slice(0, 260)}`); if (SHOTS) await p.screenshot({ path: `${SHOTS}/on-err-${P.who.replace(/\W/g, '')}.png` }); }
    ok('no errors', !errors.length, errors.join(' | ')); console.log(out.join('\n')); await c.close();
  };
  await Promise.all(PEOPLE.map(run)); await b.close(); console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
})();
