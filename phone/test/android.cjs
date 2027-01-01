/* Opens the real Android app on a pretend phone and uses it. Needs adb, one running phone and the debug build:
   node phone/test/android.cjs path/to/app-debug.apk [folder for pictures] */
const { _android } = require('playwright');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const [apk, out = '.'] = process.argv.slice(2), APP = 'com.nutivili.app', SITE = 'https://nutiviliai.vercel.app';
fs.mkdirSync(out, { recursive: true });
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 27 });
const sh = (c) => { try { return adb('shell', c); } catch (e) { return String(e.stdout ?? '') + String(e.stderr ?? ''); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (n, ok, x = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${ok ? '' : ` [${String(x).replace(/\s+/g, ' ').slice(0, 500)}]`}`); };
const until = async (f, ms, every = 1000) => { const end = Date.now() + ms; for (;;) { const v = await f(); if (v) return v; if (Date.now() > end) return null; await wait(every); } };
const notices = () => sh('dumpsys notification --noredact');

(async () => {
  adb('install', '-r', '-g', apk);
  const [phone] = await _android.devices(); phone.setDefaultTimeout(60000);
  const open = async () => { sh(`am start -W -n ${APP}/.MainActivity`); const v = await phone.webView({ pkg: APP }); const p = await v.page(); p.setDefaultTimeout(20000); return p; };
  const pic = async (n) => { fs.writeFileSync(`${out}/android-${n}.png`, await phone.screenshot()); };
  let p = await open();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const words = () => p.evaluate(() => document.body.innerText);
  check('the app opens to its own first screen', await until(async () => (await words()).length > 40, 40000), await words());
  check('it is the phone app, not the website', await p.evaluate(() => location.origin === 'https://localhost' && !!window.Capacitor?.isNativePlatform() && navigator.standalone === true), p.url());
  await pic('1-first');

  // A person with a plan already, and a lunch reminder a few minutes from now.
  const due = await p.evaluate(() => {
    const t = new Date(Date.now() + 3 * 60000), hhmm = `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
    localStorage.setItem('protein-app', JSON.stringify({ version: 2, state: { profile: { bodyWeightKg: 70, heightCm: 170, age: 30, sex: 'female', activity: 'moderate', goals: ['maintain'], country: 'United States' },
      settings: { theme: 'light', onboarded: true, reminders: { enabled: true, breakfast: '03:33', lunch: hhmm, dinner: '03:34', streakOn: false, waterOn: false } },
      entries: [], exercises: [], scheduledWorkouts: [], workoutLogs: [], water: {}, sleep: {}, steps: {}, weights: [] } }));
    location.reload(); return hhmm;
  });
  await wait(6000);
  check('Home shows', await until(async () => /kcal|calories/i.test(await words()), 30000), await words()); await pic('2-home');
  const sizes = await p.evaluate(() => ({ wide: document.documentElement.scrollWidth - innerWidth, nav: document.querySelector('nav')?.getBoundingClientRect().bottom, h: innerHeight }));
  check('nothing runs off the side', sizes.wide <= 0, JSON.stringify(sizes));
  const foods = await p.evaluate(async () => { const r = await fetch('/data/foods.json'); return r.ok ? (await r.text()).length : 0; });
  check('the food list is on the phone', foods > 100000, foods);
  const server = await p.evaluate(async () => { try { const r = await fetch('/api/foods?q=banana'); return `${r.status} ${(await r.text()).slice(0, 60)}`; } catch (e) { return String(e); } });
  check('the phone app reaches the server', /^200 [{[]/.test(server), server);

  // Links.
  sh(`am start -W -a android.intent.action.VIEW -d '${SITE}/add' ${APP}`);
  check('a shared link opens that screen in the app', await until(() => p.evaluate(() => location.pathname === '/add'), 15000), await p.evaluate(() => location.pathname)); await wait(1500); await pic('3-add');
  sh(`am start -W -a android.intent.action.VIEW -d '${APP}://signin?error=access_denied' ${APP}`);
  check('coming back from sign-in lands in the app', await until(async () => /sign.?in|try again|cancel/i.test(await words()), 10000), await words());
  sh('input keyevent 4'); await wait(1500);
  check('the back button goes back a screen', await p.evaluate(() => location.pathname) !== '/add', await p.evaluate(() => location.pathname));
  check('no errors on the page', !errs.length, errs.join(' | '));
  const health = await p.evaluate(async () => { try { return JSON.stringify(await window.Capacitor.Plugins.Health.isAvailable()); } catch (e) { return `error ${e.message}`; } });
  check('Health Connect answers', !health.startsWith('error'), health); console.log('health', health);

  // The reminder, with the app closed.
  const queued = await until(() => /nutivili/.test(sh('dumpsys alarm')) && sh('dumpsys alarm').split('\n').filter((l) => l.includes(APP)).length, 10000);
  check('the phone itself holds the reminders', queued, queued);
  sh('input keyevent 3'); await wait(5000); sh(`am kill ${APP}`); await wait(2000);
  // What the phone does when it needs the memory. (Force stop is different: that is the person switching the app off.)
  { const id = sh(`pidof ${APP}`).trim(); if (id) { sh(`su 0 kill -9 ${id}`); await wait(3000); } }
  check('the app is fully closed', !sh(`pidof ${APP}`).trim(), sh(`pidof ${APP}`));
  console.log(`due ${due}, phone says ${sh('date +%H:%M:%S').trim()}`);
  const came = await until(() => /Time to log your lunch/.test(notices()), 14 * 60000, 5000);
  console.log(`seen ${sh('date +%H:%M:%S').trim()}`);
  check('the lunch reminder arrives with the app closed', came, notices().split('\n').filter((l) => l.includes(APP)).slice(0, 6).join(' '));
  sh('cmd statusbar expand-notifications'); await wait(2500); await pic('4-reminder');
  const at = await until(() => { sh('uiautomator dump /sdcard/u.xml'); const m = /text="Time to log your lunch"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(sh('cat /sdcard/u.xml')); return m && [(+m[1] + +m[3]) / 2, (+m[2] + +m[4]) / 2]; }, 20000, 2000);
  if (at) { sh(`input tap ${at[0]} ${at[1]}`); await wait(9000); const v = await phone.webView({ pkg: APP }); p = await v.page(); }
  check('tapping it opens Add food', at && await until(() => p.evaluate(() => location.pathname === '/add'), 25000), at ? await p.evaluate(() => location.pathname) : 'not on screen'); await pic('5-from-reminder');

  // A restart must not lose the reminders still to come.
  const before = sh('dumpsys alarm').split('\n').filter((l) => l.includes(APP)).length;
  adb('reboot'); await wait(20000); adb('wait-for-device');
  await until(() => sh('getprop sys.boot_completed').trim() === '1', 240000, 4000);
  sh('input keyevent 82');
  const after = await until(() => sh('dumpsys alarm').split('\n').filter((l) => l.includes(APP)).length, 120000, 5000);
  check('reminders survive a restart', !!after, `${before} → ${after}`);
  console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL finished', e.message); process.exit(1); });
