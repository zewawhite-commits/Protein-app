/** The main screens in WebKit, the browser engine iPhones use (Chromium can't show Safari-only faults).
 * Needs WebKitWebDriver (Linux: apt install webkit2gtk-driver xvfb). APP_URL=http://127.0.0.1:4192 xvfb-run -a node e2e/safari.cjs */
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const URL0 = process.env.APP_URL || 'http://127.0.0.1:4192', PORT = 4455, SHOT = process.env.SHOT;
const PAGES = ['/', '/add', '/search?q=rice', '/snap', '/coach', '/recipes', '/train', '/grocery', '/insights', '/feed', '/profile', '/barcode', '/meal'];
const PROFILE = JSON.stringify({ state: { profile: { name: 'Sam', bodyWeightKg: 70, heightCm: 170, age: 30, sex: 'female', activity: 'active', goals: ['maintain'], goal: 'maintain', diet: 'all', goalMode: 'fixed', goalGrams: 110, gramsPerKg: 1.6 } }, version: 0 });
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const call = async (method, path, body) => { const r = await fetch(`http://127.0.0.1:${PORT}${path}`, { method, body: body ? JSON.stringify(body) : undefined, headers: { 'content-type': 'application/json' } }); const d = await r.json(); if (d.value?.error) throw new Error(`${path} ${d.value.error}: ${d.value.message}`); return d.value; };
(async () => {
  const drv = spawn('WebKitWebDriver', [`--port=${PORT}`], { stdio: 'ignore' });
  try {
    await wait(800);
    const bin = process.env.MINIBROWSER || '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser';
    const { sessionId: id, capabilities } = await call('POST', '/session', { capabilities: { alwaysMatch: { 'webkitgtk:browserOptions': { binary: bin, args: ['--automation'] } } } });
    console.log('WebKit', capabilities.browserVersion);
    const s = `/session/${id}`, run = (script) => call('POST', `${s}/execute/sync`, { script, args: [] }), go = (u) => call('POST', `${s}/url`, { url: URL0 + u });
    await call('POST', `${s}/window/rect`, { width: 390, height: 844 }).catch(() => undefined);
    await go('/'); await run(`localStorage.setItem('protein-app', ${JSON.stringify(PROFILE)}); sessionStorage.setItem('nutivili-in-app', '1');`);
    const seen = new Map();
    for (const u of PAGES) {
      await go(u); await run("window.__e = []; addEventListener('error', (e) => __e.push(e.message)); addEventListener('unhandledrejection', (e) => __e.push(String(e.reason)));"); await wait(1100);
      const r = await run("return { over: document.documentElement.scrollWidth - document.documentElement.clientWidth, w: innerWidth, text: document.body.innerText.replace(/\\s+/g, ' ').slice(0, 300), errs: window.__e ?? ['the page reloaded itself'], path: location.pathname, nan: /NaN|undefined|\\[object/.test(document.body.innerText) };");
      if (SHOT) fs.writeFileSync(`${SHOT}/safari${u.replace(/\W/g, '_')}.png`, Buffer.from(await call('GET', `${s}/screenshot`), 'base64'));
      const same = seen.get(r.text); seen.set(r.text, u);
      ok(r.over <= 1 && r.text.length > 20 && !r.errs.length && !same && !r.nan && r.path === u.split('?')[0], `${u} (${r.w}px) ${r.over > 1 ? `too wide by ${r.over}` : ''}${same ? ` same as ${same}` : ''}${r.nan ? ' NaN shown' : ''} ${r.errs.slice(0, 2).join(' | ')} ${r.path !== u.split('?')[0] ? r.path : ''}`);
    }
    await call('DELETE', s);
  } finally { drv.kill(); }
  console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
