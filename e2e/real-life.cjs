// What a hand-held phone does: the camera sees a meal, a voice comes in word by word, Coach answers in pieces, a keyboard opens.
// PHOTO=<file.y4m> is what the camera sees (without it, the browser's test picture). SHOTS=<folder> saves pictures.
const { chromium, devices } = require('playwright'); const U = process.env.APP_URL || 'http://127.0.0.1:4173', SH = process.env.SHOTS;
let bad = 0; const check = (n, ok, x = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : String(x).slice(0, 320)); };
const text = async (p) => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
const seed = { profile: { name: 'Sam', bodyWeightKg: 70, heightCm: 170, age: 30, sex: 'female', goals: ['maintain'], goalMode: 'perKg', gramsPerKg: 1.6, diet: 'all', termsAcceptedAt: 1, createdAt: 1 }, settings: { aiOkAt: 1 }, serverTier: 'plus' };
const entries = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('protein-app')).state.entries);
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(process.env.PHOTO ? ['--use-file-for-fake-video-capture=' + process.env.PHOTO] : [])] });
  const phone = async (o = {}) => {
    const c = await b.newContext({ ...devices[o.dev ?? 'Pixel 7'], serviceWorkers: 'block', permissions: o.deny ? [] : ['camera', 'microphone'], ...(o.size && { viewport: o.size }) }); const p = await c.newPage(); p.setDefaultTimeout(9000); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
    await p.route('**/api/**', (r) => r.fulfill({ json: { foods: [] } })); if (o.init) await p.addInitScript(o.init);
    await p.addInitScript((s) => { sessionStorage.setItem('nutivili-in-app', '1'); localStorage.setItem('nutivili-upsell-at', String(Date.now())); if (!localStorage.getItem('protein-app')) localStorage.setItem('protein-app', JSON.stringify({ state: s, version: 2 })); }, seed); return p;
  };
  const job = async (n, f) => { try { await f(); } catch (e) { check(n + ' finished', false, e.message); } };
  const it = (name, g) => ({ name, localName: '', cuisine: '', searchQueries: [name], state: 'cooked', estimatedGrams: g, confidence: 'medium', method: 'none', size: 'medium', gramsLow: g - 30, gramsHigh: g + 30, hidden: [], ingredients: [] });
  const mic = () => { class R { start() { window.__r = this; window.__starts = (window.__starts || 0) + 1; } stop() { setTimeout(() => this.onend && this.onend(), 30); } abort() {} } window.SpeechRecognition = R; window.webkitSpeechRecognition = R; };
  await Promise.all([
    job('camera', async () => {
      const p = await phone(); let sent = null; await p.route('**/api/recognize', (r) => { sent = JSON.parse(r.request().postData()); r.fulfill({ json: { isFood: true, photoQuality: 'good', note: '', items: [it('grilled chicken breast', 150), it('white rice', 180)] } }); });
      await p.goto(U + '/snap'); await p.waitForFunction(() => document.querySelector('video')?.videoWidth > 0); if (SH) await p.screenshot({ path: SH + '/r-cam.png' });
      await p.getByRole('button', { name: /Take (a )?photo|Scan food|Capture|shutter/i }).last().click(); const t0 = Date.now(); for (let i = 0; i < 100 && !(sent && /grilled chicken/i.test(await text(p)) && !/Estimating portions/.test(await text(p))); i++) await p.waitForTimeout(200);
      console.log(`     scan to answer: ${((Date.now() - t0) / 1000).toFixed(1)} s`);
      const size = sent?.image ? await p.evaluate((d) => new Promise((r) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const q = x.getImageData(0, 0, i.width, i.height).data; let lo = 255, hi = 0; for (let k = 0; k < q.length; k += 400) { lo = Math.min(lo, q[k]); hi = Math.max(hi, q[k]); } r([i.width, i.height, hi - lo]); }; i.src = 'data:image/jpeg;base64,' + d; }), sent.image) : [0, 0, 0];
      check('the photo the camera took is sent: sharp enough and not black', size[0] >= 640 && size[2] > 60 && sent.image.length < 3e6, size.join() + ' ' + (await text(p)));
      const t = await text(p); check('both foods found, called estimates', /chicken/i.test(t) && /rice/i.test(t) && /estimate/i.test(t), t); if (SH) await p.screenshot({ path: SH + '/r-scan.png' });
      await p.getByRole('button', { name: 'Add to Diary', exact: true }).click(); await p.waitForTimeout(700); if (!(await entries(p)).length) { if (SH) await p.screenshot({ path: SH + '/r-add.png' }); await p.getByRole('dialog').last().getByRole('button', { name: /Meal/ }).first().click(); await p.waitForTimeout(400); await p.getByText('Lunch', { exact: true }).last().click(); await p.waitForTimeout(700); if (!(await entries(p)).length) await p.getByRole('dialog').last().getByRole('button', { name: /^(Add|Log|Save)/ }).last().click(); await p.waitForTimeout(700); } const e = await entries(p); check('and they go in the diary with real food records', e.length >= 1 && e.every((x) => x.food?.per100?.kcal > 0), JSON.stringify(e).slice(0, 300) + (await text(p)).slice(0, 200)); check('camera: no page errors', !p.errs.length, p.errs);
    }),
    job('voice', async () => {
      const p = await phone({ init: mic }); await p.goto(U + '/add?voice=1'); await p.waitForFunction(() => window.__starts > 0);
      // Real phones send growing guesses, change their mind, then finish.
      for (const w of ['I', 'I ate to', 'I ate two boiled', 'I ate two boiled eggs', 'I ate two boiled eggs and a ban', 'I ate two boiled eggs and a banana for breakfast']) { await p.evaluate((w) => { const r = [{ transcript: w, confidence: 0.8 }]; r.isFinal = false; window.__r.onresult({ results: [r] }); }, w); await p.waitForTimeout(220); }
      const live = await text(p); check('words show while you speak', /two boiled eggs and a banana/.test(live), live); await p.waitForTimeout(4500);
      const t = await text(p); check('both foods found once, breakfast understood', /egg/i.test(t) && /banana/i.test(t), t); if (SH) await p.screenshot({ path: SH + '/r-voice.png' });
      await p.getByRole('button', { name: /^Add to Diary/ }).click(); await p.waitForTimeout(700); const e = await entries(p); check('2 eggs and 1 banana saved to breakfast', e.length === 2 && e.every((x) => x.meal === 'breakfast'), JSON.stringify(e.map((x) => [x.meal, x.food.name, x.grams]))); check('voice: no page errors', !p.errs.length, p.errs);
      const q = await phone({ init: mic }); await q.goto(U + '/add?voice=1'); await q.waitForFunction(() => window.__starts > 0); await q.evaluate(() => { window.__r.onerror({ error: 'network' }); window.__r.onend(); }); await q.waitForTimeout(400); check('internet drops while speaking: says so', /Voice needs the internet/.test(await text(q)), await text(q));
    }),
    job('coach', async () => {
      const init = () => { const f = window.fetch; window.fetch = async (u, o) => { if (!String(u).includes('/api/chat')) return f(u, o); const cut = JSON.parse(o.body).turns.slice(-1)[0].content.includes('cut'); const reply = 'Try salmon with rice 🍚 and greens. It’s about 520 kcal.'; const e = new TextEncoder(); const raw = JSON.stringify({ reply, foods: [] }); let s = ''; for (let i = 0; i < raw.length; i += 6) s += JSON.stringify({ t: raw.slice(i, i + 6) }) + '\n'; if (!cut) s += JSON.stringify({ done: { reply, foods: [] } }) + '\n'; const by = e.encode(cut ? s.slice(0, 200) : s);
        // Pieces cut anywhere, even inside a letter or an emoji.
        return new Response(new ReadableStream({ async start(c) { for (let i = 0; i < by.length; i += 11) { c.enqueue(by.slice(i, i + 11)); await new Promise((r) => setTimeout(r, 60)); } c.close(); } }), { headers: { 'content-type': 'application/x-ndjson' } }); }; };
      const p = await phone({ init }); await p.goto(U + '/coach'); await p.waitForTimeout(900); const box = p.locator('main textarea, main input[type=text], main input:not([type])').last(); const ask = async (q) => { await box.fill(q); await box.press('Enter'); };
      await ask('Which dinner has lots of omega 3?'); const seen = new Set(); for (let i = 0; i < 45; i++) { const m = /Try salmon[^]*?(kcal\.|$)/.exec(await p.locator('main').innerText()); if (m) seen.add(m[0].length); await p.waitForTimeout(90); }
      const t = await text(p); check('Coach’s answer appears bit by bit and ends complete', seen.size > 3 && t.includes('Try salmon with rice 🍚 and greens. It’s about 520 kcal.') && !t.includes('�'), [...seen].join() + ' ' + t); if (SH) await p.screenshot({ path: SH + '/r-coach.png' });
      await ask('Please cut this one, which lunch has zinc?'); await p.waitForTimeout(2500); check('a reply that breaks off says so', /cut off/.test(await text(p)), await text(p)); check('Coach: no page errors', !p.errs.length, p.errs);
    }),
    ...[[393, 851, 330], [360, 640, 280]].map(([w, h, kb]) => job('keyboard ' + w, async () => {
      const p = await phone({ size: { width: w, height: h } }); const T = `keyboard open, ${w} wide: `;
      const free = async (n, box) => {
        await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150); await box.click(); await p.setViewportSize({ width: w, height: h - kb }); await p.waitForTimeout(450);
        const r = await box.evaluate((e) => { const q = e.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2, at = document.elementFromPoint(x, y); return { ok: q.top >= 0 && q.bottom <= innerHeight + 1 && !!at && (at === e || e.contains(at) || at.contains(e)), top: q.top, bottom: q.bottom, H: innerHeight, at: at?.outerHTML.slice(0, 90), bar: getComputedStyle(document.querySelector('nav.bottom-bar') ?? document.body).display }; });
        check(T + n, r.ok, JSON.stringify(r)); if (SH && w === 360) await p.screenshot({ path: `${SH}/r-kb-${n.replace(/\W/g, '')}.png` });
      };
      await p.goto(U + '/coach'); await p.waitForTimeout(900); await free('Coach', p.locator('main textarea, main input[type=text], main input:not([type])').last());
      check(T + 'the bottom bar steps aside', !(await p.locator('nav.bottom-bar').isVisible())); await p.evaluate(() => document.activeElement.blur()); await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(300); check(T + 'and comes back after', await p.locator('nav.bottom-bar').isVisible());
      await p.goto(U + '/add'); await p.waitForTimeout(900); await free('food search', p.getByPlaceholder(/Search any food/));
      await p.setViewportSize({ width: w, height: h }); await p.goto(U + '/add?q=banana'); await p.locator('#root button', { hasText: /^\s*Banana/ }).first().click(); await p.getByTestId('customise-portion').click(); await p.getByTestId('amount-unit').waitFor(); await free('amount of a food', p.getByLabel(/^Amount in|How many/).first());
      await p.setViewportSize({ width: w, height: h }); await p.goto(U + '/grocery'); await p.waitForTimeout(1200); const g = p.locator('#root input:visible').first(); if (await g.count()) await free('grocery', g);
      await p.setViewportSize({ width: w, height: h }); await p.goto(U + '/barcode'); await p.waitForTimeout(700); await free('barcode number', p.locator('#bc')); check(T + 'no page errors', !p.errs.length, p.errs);
    })),
  ]);
  console.log(bad ? `${bad} failed` : 'ALL PASSED'); await b.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 400)); process.exit(1); });
