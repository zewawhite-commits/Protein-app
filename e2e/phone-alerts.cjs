// Phone alerts while the app is closed. Needs the scratch accounts service (never the live one) with /test/pushes listing what went out.
// APP_URL=<app + service> PSQL=<psql command>. The browser's own alert service is stood in for; the database, server and app are real.
const { chromium } = require('playwright'); const { execSync } = require('child_process'); const crypto = require('crypto');
const U = process.env.APP_URL, run = Date.now().toString(36).slice(-6);
if (!/127\.0\.0\.1|localhost/.test(U || '')) { console.log('Only runs against a service on this machine.'); process.exit(1); }
const sql = (q) => execSync(process.env.PSQL + ' -Atq', { input: q }).toString().trim();
let bad = 0; const check = (n, ok, x = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : String(x).replace(/\s+/g, ' ').slice(0, 260)); };
const text = (p) => p.evaluate(() => document.body.innerText);
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--headless=new'] }), errs = [];
  const phone = async (who, sw) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: sw ? 'allow' : 'block', permissions: sw ? ['notifications'] : [] });
    const p = await c.newPage(); p.setDefaultTimeout(12000); p.on('dialog', (d) => d.accept()); p.on('pageerror', (e) => /sessionStorage/.test(e.message) || errs.push(`${who}: ${e.message}`));
    const ec = crypto.createECDH('prime256v1'); ec.generateKeys();
    await p.addInitScript(([who, k]) => {
      sessionStorage.setItem('nutivili-in-app', '1');
      if (!localStorage.getItem('protein-app')) localStorage.setItem('protein-app', JSON.stringify({ state: { profile: { name: who, bodyWeightKg: 70, heightCm: 170, age: 30, sex: 'female', goals: ['maintain'], termsAcceptedAt: 1, createdAt: 1 }, settings: { aiOkAt: 1, onboarded: true } }, version: 2 }));
      const kept = () => JSON.parse(localStorage.getItem('test-sub') ?? 'null'), sub = (o) => o && { ...o, toJSON: () => o, unsubscribe: async () => { localStorage.removeItem('test-sub'); return true; } };
      PushManager.prototype.subscribe = async function (o) { if (!o.userVisibleOnly || o.applicationServerKey.length !== 65) throw new Error('bad key'); localStorage.setItem('test-sub', JSON.stringify(k)); return sub(k); };
      PushManager.prototype.getSubscription = async () => sub(kept());
    }, [who, { endpoint: `https://fcm.googleapis.com/fcm/send/${who}-${Date.now()}`, keys: { p256dh: ec.getPublicKey('base64url'), auth: crypto.randomBytes(16).toString('base64url') } }]);
    return p;
  };
  const signIn = async (p, email) => {
    await p.goto(`${U}/messages`); await p.getByPlaceholder(/email/i).first().fill(email); await p.getByRole('button', { name: /Send me a code/ }).click(); await p.getByLabel('6-digit code').fill('123456');
    await p.getByRole('button', { name: /^Continue$/ }).click({ timeout: 1500 }).catch(() => {}); await p.getByText(/Set up your profile|No chats yet/).first().waitFor();
  };
  const ada = await phone('Ada', true), ben = await phone('Ben'); const A = `pa-${run}@test.invalid`, B = `pb-${run}@test.invalid`;
  await Promise.all([signIn(ada, A), signIn(ben, B)]);
  const [ia, ib] = [A, B].map((e) => sql(`select id from auth.users where email='${e}'`));
  sql(`insert into profiles_public (user_id, display_name, username) values ('${ia}','Ada','pa${run}'),('${ib}','Ben','pb${run}') on conflict (user_id) do update set display_name=excluded.display_name, username=excluded.username`);
  await Promise.all([ada.reload(), ben.reload()]); await ben.getByTestId('new-message').waitFor();
  const pushes = async () => (await fetch(`${U}/test/pushes`)).json(), phones = () => sql(`select count(*) from push_subscriptions where user_id='${ia}'`);
  const start = (await pushes()).length;
  const say = async (t) => { await ben.getByRole('textbox', { name: 'Message' }).fill(t); await ben.getByRole('button', { name: 'Send', exact: true }).click(); await ben.waitForTimeout(1200); };
  await ben.getByTestId('new-message').click(); await ben.getByTestId('pick-person').fill(`@pa${run}`); await ben.getByRole('dialog').getByRole('button').filter({ hasText: `@pa${run}` }).first().click(); await ben.waitForTimeout(900); await say('Before she switched alerts on');
  check('nothing goes out before she switches alerts on', (await pushes()).length === start);

  await ada.goto(`${U}/settings?s=notifications`); const sw = ada.getByRole('switch', { name: 'Phone alerts' }); await sw.waitFor(); check('alerts start off', (await sw.getAttribute('aria-checked')) === 'false');
  await sw.click(); await ada.locator('[aria-label="Phone alerts"][aria-checked="true"]').waitFor(); check('switching on saves this phone to her account', phones() === '1', phones());
  if (process.env.SHOT) await ada.screenshot({ path: `${process.env.SHOT}/phone-alerts.png` });
  await ada.reload(); await sw.waitFor(); check('still on after closing and opening', (await sw.getAttribute('aria-checked')) === 'true');
  sql(`insert into dm_accepts (owner, other) values ('${ia}','${ib}') on conflict do nothing`); await say('Lunch at one?'); let out = await pushes();
  check('Ben’s message alerts her phone once, encrypted and signed', out.length === start + 1 && out.at(-1).path.includes('Ada') && out.at(-1).enc === 'aes128gcm' && /vapid/i.test(out.at(-1).auth), JSON.stringify(out.slice(start)));
  sql(`insert into dm_muted (owner, other) values ('${ia}','${ib}')`); await say('Muted now'); check('a muted chat stays quiet', (await pushes()).length === start + 1); sql(`delete from dm_muted where owner='${ia}'`);

  // What the phone does when an alert arrives.
  const cdp = await b.newBrowserCDPSession().catch(() => null), page = await ada.context().newCDPSession(ada); let reg; page.on('ServiceWorker.workerRegistrationUpdated', (e) => { reg = e.registrations.find((r) => !r.isDeleted) ?? reg; }); await page.send('ServiceWorker.enable'); await ada.waitForTimeout(400); void cdp;
  const deliver = (d) => page.send('ServiceWorker.deliverPushMessage', { origin: U, registrationId: reg.registrationId, data: JSON.stringify(d) }); const shown = () => ada.evaluate(async () => (await (await navigator.serviceWorker.getRegistration()).getNotifications()).map((n) => ({ t: n.title, l: n.data?.link })));
  await ada.evaluate(() => Object.defineProperty(document, 'x', { value: 1 })); await deliver({ title: 'Ben sent you a message', link: `/messages?with=${ib}`, tag: 'message-1' }); await ada.waitForTimeout(700); const open = await shown();
  const other = await ada.context().newPage(); await other.goto('about:blank'); await other.bringToFront(); await ada.goto('about:blank'); await deliver({ title: 'Ben sent you a message', link: `/messages?with=${ib}`, tag: 'message-1' }).catch(() => 0); await other.waitForTimeout(900);
  await ada.goto(`${U}/settings?s=notifications`); const closed = await shown();
  check('with the app on screen, no extra alert', !open.length, JSON.stringify(open)); check('with the app closed, the alert shows and links to the chat', closed.length === 1 && closed[0].t === 'Ben sent you a message' && closed[0].l === `/messages?with=${ib}`, JSON.stringify(closed));

  await sw.waitFor(); await sw.click(); await ada.locator('[aria-label="Phone alerts"][aria-checked="false"]').waitFor(); await ada.waitForTimeout(500); check('switching off removes her phone', phones() === '0', phones());
  await sw.click(); await ada.locator('[aria-label="Phone alerts"][aria-checked="true"]').waitFor(); const before = phones();
  await ada.evaluate(() => 0); await ada.goto(`${U}/settings?s=account`); const outBtn = ada.getByRole('button', { name: /^(Sign out|Log out)/i }).first(); await outBtn.click().catch(() => 0); await ada.getByRole('dialog').getByRole('button', { name: /sign out|log out/i }).click({ timeout: 2500 }).catch(() => 0); await ada.waitForTimeout(2500);
  check('signing out removes her phone too', before === '1' && phones() === '0', `${before} ${phones()} ${await text(ada)}`);
  check('no page errors', !errs.length, errs.join(' | ')); await b.close(); console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 600)); process.exit(1); });
