// Two people with separate accounts on three phones, through the app's own screens and the real database rules.
// Needs a scratch accounts service (never the live one): APP_URL=<app + service> ADA=<email> BEN=<email> PSQL=<psql command>.
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const U = process.env.APP_URL, SH = process.env.SHOTS, run = Date.now().toString(36).slice(-6) + (process.env.PART ?? '');
if (!/127\.0\.0\.1|localhost/.test(U || '')) { console.log('Only runs against a service on this machine.'); process.exit(1); }
const sql = (q) => execSync(process.env.PSQL + ' -Atq', { input: q }).toString().trim();
let bad = 0; const check = (n, ok, x = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : String(x).slice(0, 260)); };
const text = async (p) => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
const until = async (p, re, ms = 18000) => { const t = Date.now(); while (Date.now() - t < ms) { if (re.test(await text(p))) return true; await p.waitForTimeout(250); } return false; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  async function phone(who, fresh) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }); const p = await c.newPage(); p.setDefaultTimeout(9000);
    p.on('pageerror', (e) => errs.push(who + ': ' + e.message)); p.on('dialog', (d) => d.accept());
    await p.addInitScript(([who, fresh]) => { sessionStorage.setItem('nutivili-in-app', '1'); if (!fresh && !localStorage.getItem('protein-app')) localStorage.setItem('protein-app', JSON.stringify({ state: { profile: { name: who, bodyWeightKg: 70, heightCm: 170, age: 30, sex: 'female', goals: ['maintain'], goalMode: 'perKg', gramsPerKg: 1.6, diet: 'all', termsAcceptedAt: 1, createdAt: 1 }, settings: { aiOkAt: 1 } }, version: 2 })); }, [who, fresh]);
    p.go = async (u) => { await p.goto(U + u); await p.waitForTimeout(900); }; return p;
  }
  const signIn = async (p, email) => {
    await p.getByPlaceholder(/email/i).first().fill(email); await p.getByRole('button', { name: /Send me a code/ }).click();
    const box = p.getByLabel('6-digit code'); await box.fill('000000'); await p.waitForTimeout(700); const wrong = await text(p);
    await box.fill('123456'); await p.waitForTimeout(300); await p.getByRole('button', { name: /^Continue$/ }).click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(1500); return wrong;
  };
  const ada = await phone('Ada'), ben = await phone('Ben'); const A = `ada-${run}@test.invalid`, B = `ben-${run}@test.invalid`;
  await Promise.all([ada.go('/messages'), ben.go('/messages')]);
  const [wrong] = await Promise.all([signIn(ada, A), signIn(ben, B)]);
  check('a wrong code is refused, the right one signs in', /code/i.test(wrong) && !/No chats yet/.test(wrong) && await until(ada, /No chats yet|Set up your profile/) && await until(ben, /No chats yet|Set up your profile/), wrong);
  const [ia, ib] = [A, B].map((e) => sql(`select id from auth.users where email='${e}'`));
  sql(`insert into profiles_public (user_id, display_name, username) values ('${ia}','Ada','ada${run}'),('${ib}','Ben','ben${run}') on conflict (user_id) do update set display_name=excluded.display_name, username=excluded.username`);
  const say = async (p, t) => { await p.getByRole('textbox', { name: 'Message' }).fill(t); await p.getByRole('button', { name: 'Send', exact: true }).click(); await p.waitForTimeout(900); };
  const find = async (p, u) => { await p.go('/messages'); await p.getByTestId('new-message').click(); await p.getByTestId('pick-person').fill('@' + u); await p.getByRole('dialog').getByRole('button').filter({ hasText: '@' + u }).first().click(); await p.waitForTimeout(1200); };
  // PART=chat or PART=phones runs one half.
  const part = process.env.PART;
  if (part !== 'phones') {
  // First message, request, accept
  await ben.go('/messages'); await ben.getByTestId('new-message').click(); await ben.getByTestId('pick-person').fill('@ben' + run); await ben.waitForTimeout(1200); check('you can’t message yourself', /Nobody found/.test(await text(ben)));
await find(ben, 'ada' + run); await say(ben, 'Hi Ada, want to train on Saturday?'); check('Ben’s first message is sent', /(Sent|Delivered)/.test(await text(ben)), await text(ben));
  await ada.go('/messages'); check('Ada gets it as a request', await until(ada, /Requests \(1\)/), await text(ada)); if (SH) await ada.screenshot({ path: SH + '/m1.png' });
  await ada.getByRole('button', { name: /Requests \(1\)/ }).click(); await ada.getByText('Hi Ada, want to train').click(); await ada.waitForTimeout(900);
  check('she must accept before she can reply', /wants to message you/.test(await text(ada)) && !(await ada.getByRole('textbox', { name: 'Message' }).count()));
  await ben.reload(); await ben.waitForTimeout(1200); check('Ben can’t tell she has seen it', !/\bRead\b/.test(await text(ben)));
  await ada.getByRole('button', { name: 'Accept', exact: true }).click(); await ada.waitForTimeout(800); await say(ada, 'Yes! 9 am?');
  check('Ada’s answer reaches Ben with nobody pressing anything', await until(ben, /Yes! 9 am\?/)); if (SH) await ben.screenshot({ path: SH + '/m2.png' });
  check('Ben now sees that his message was read', await (async () => { await say(ben, 'Perfect'); await ada.waitForTimeout(400); return await until(ada, /Perfect/) && await until(ben, /\bRead\b/); })(), await text(ben));
  // Edit, react, photo, delete
  await ben.getByText('Perfect', { exact: true }).click(); await ben.getByRole('dialog').getByRole('button', { name: 'Edit' }).click(); await ben.getByRole('textbox', { name: 'Message' }).fill('Perfect, see you at 9'); await ben.getByRole('button', { name: 'Save edit' }).click();
  check('an edit shows on the other phone', await until(ada, /Perfect, see you at 9/) && /Edited/.test(await text(ada)));
  await ada.getByText('Perfect, see you at 9').click(); await ada.getByRole('dialog').getByRole('button', { name: /💪/ }).click(); check('a reaction shows on the other phone', await until(ben, /💪/));
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAAE0lEQVR4nGNkmMdAGmAiUf2ohqGrAQCQNgCKX6rjkgAAAABJRU5ErkJggg==', 'base64');
  await ada.getByTestId('pick-photos').setInputFiles({ name: 'lunch.png', mimeType: 'image/png', buffer: png }); await ada.getByTestId('picks').locator('img').waitFor(); await ada.getByRole('button', { name: 'Send', exact: true }).click();
  check('a photo arrives', await (async () => { const t = Date.now(); while (Date.now() - t < 18000) { if (await ben.locator('img[src*="dm-files"], img[src*="/object/file/"], button[aria-label="Open photo"] img').count()) return true; await ben.waitForTimeout(300); } return false; })(), await text(ada));
  }
  if (part !== 'chat') {
  // Privacy: saved to the account, seen on a second phone, and obeyed
  await ada.go('/privacy-settings'); await until(ada, /Who can message me/i); await ada.getByTestId('privacy-dm_from').click(); await ada.getByRole('radio', { name: /^Nobody/ }).click(); await ada.getByLabel(/Read receipts/).uncheck(); await ada.waitForTimeout(900);
  const ada2 = await phone('', true); await ada2.go('/'); await ada2.getByText(/Log in|already have an account/i).first().click().catch(() => {}); await ada2.waitForTimeout(500); await signIn(ada2, A); await ada2.waitForTimeout(1500);
  const home2 = await text(ada2); check('a second phone opens Ada’s account with no setup questions', !/I’m Nuvi|What are your goals/.test(home2) && /Ada/.test(home2), home2);
  await ada2.go('/privacy-settings'); await until(ada2, /Who can message me/i); check('her privacy settings are there too', /Nobody/.test(await ada2.getByTestId('privacy-dm_from').innerText()) && !(await ada2.getByLabel(/Read receipts/).isChecked()));
  // Food logged on one phone appears on the other, both ways, and nothing is lost
  const log = async (p, food) => { await p.go('/add?q=' + food); await p.getByText(food, { exact: true }).first().click(); await p.getByRole('button', { name: /^Add to Diary/ }).click(); await p.waitForTimeout(500); };
  const names = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('protein-app')).state.entries.map((e) => e.food?.name ?? e.name));
  await log(ada, 'Garlic naan'); await ada.waitForTimeout(4200); await ada2.go('/'); await ada2.waitForTimeout(1500); check('food from phone 1 is on phone 2', (await names(ada2)).includes('Garlic naan'), await names(ada2));
  await Promise.all([log(ada, 'Banana'), log(ada2, 'Waakye')]); await ada.waitForTimeout(5000); await Promise.all([ada.go('/'), ada2.go('/')]); await ada.waitForTimeout(4500); await Promise.all([ada.go('/'), ada2.go('/')]); await ada.waitForTimeout(1500);
  if (SH) await ada2.screenshot({ path: SH + '/m3.png' });
  const [n1, n2] = [await names(ada), await names(ada2)]; check('food logged on both at the same moment is kept on both', [n1, n2].every((n) => n.length === 3 && ['Garlic naan', 'Banana', 'Waakye'].every((f) => n.some((x) => x.startsWith(f)))), JSON.stringify([n1, n2]));
  // Edited or deleted on one phone: the other phone agrees
  const row = (p, food) => p.locator('[data-entry-id]').filter({ hasText: food }).first();
  await ada2.go('/history'); await ada2.getByTestId('tab-food').click(); await row(ada2, 'Banana').getByRole('button', { name: /^Delete/ }).click(); await ada2.waitForTimeout(8000);
  await ada.go('/'); await ada.waitForTimeout(4500); const gone = await names(ada); check('food deleted on phone 2 is gone from phone 1', gone.length === 2 && !gone.some((n) => n.startsWith('Banana')), JSON.stringify(gone));
  await ada.go('/history'); await ada.getByText('Garlic naan').first().click(); await ada.waitForTimeout(900); await ada.getByTestId('amount-unit').getByRole('radio', { name: /^(g|grams)$/ }).first().click(); await ada.getByLabel(/^Amount in/).first().fill('123'); await ada.getByRole('button', { name: 'Save changes' }).click(); await ada.waitForTimeout(5000);
  await ada2.go('/'); await ada2.waitForTimeout(4500); const g2 = await ada2.evaluate(() => JSON.parse(localStorage.getItem('protein-app')).state.entries.map((e) => [e.food?.name, e.grams])); check('an amount edited on phone 1 shows on phone 2', g2.some(([n, g]) => n === 'Garlic naan' && g === 123) && g2.length === 2, JSON.stringify(g2));
  check('Ben’s phone has none of Ada’s food', (await names(ben)).length === 0);
  // Block
  await ada.go('/messages?with=' + ib); await ada.getByTestId('chat-options').click(); await ada.getByTestId('info-block').click(); await ada.waitForTimeout(1200);
  await ben.go('/messages?with=' + ia); if (await ben.getByRole('textbox', { name: 'Message' }).count()) await say(ben, 'Hello again?'); await ben.waitForTimeout(700); const bt = await text(ben); check('after a block, Ben’s message is not sent', /Not sent|can’t message/.test(bt), bt);
  check('and it never reached the database', sql(`select count(*) from direct_messages where sender='${ib}' and body='Hello again?'`) === '0');
  }
  check('no page errors on any phone', !errs.length, errs.join(' ; '));
  console.log(bad ? `${bad} failed` : 'ALL PASSED'); await b.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 500)); process.exit(1); });
