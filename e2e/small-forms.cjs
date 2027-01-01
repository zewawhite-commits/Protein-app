/* Every form on every page and in every pop-up, filled with nonsense and saved: nothing crashes, nothing impossible is stored,
   and no screen says NaN. PART=0..5 runs a sixth of the pages. */
const { run, key, entry } = require('./kit.cjs'); const T = key(), seen = new Set();
const P = ['/', '/add', '/barcode', '/coach', '/coach?view=workout', '/food', '/goals', '/grocery', '/history', '/history?view=week', '/insights', '/reports', '/meal', '/nutrients', '/planner', '/plants', '/premium', '/profile', '/recipes', '/recipe', '/routines', '/search', '/settings', '/train', '/workout', '/help', '/streak', '/wellness/cycle', '/library', '/all-nutrients'];
const data = { groceryLists: [{ id: 'l1', name: 'Weekly shop', createdAt: 1, updatedAt: 1, source: 'manual', status: 'active', items: ['Rice', 'Milk'].map((n, i) => ({ id: `i${i}`, name: n, qty: 1, unit: 'pcs', aisle: 'Other' })) }], entries: [entry()], weights: [{ date: T, kg: 70 }], scheduledWorkouts: [{ id: 'w', date: T, name: 'Run', activity: 'run', minutes: 30 }] };
const ROUNDS = [['-5', ' '], ['99999999', 'x'.repeat(3000)], ['0', '<b>😀</b> "\'']];
const SAVE = /^(save|add|log|done|set|update|create|apply|ok|next|continue|use|confirm)\b/i, LEAVE = /photo|camera|scan|share|export|download|print|sign|google|apple|calendar|delete|plus|pay/i;
const NAME = "(e) => (e.getAttribute('aria-label') || e.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 40)";
const only = process.env.PART === undefined ? null : +process.env.PART;
/** Numbers no real log can hold, and anything that isn't a number where one belongs. */
const wrong = (s) => {
  const bad = [], keys = /^(grams|kg|kcal|protein|carbs|fat|fiber|minutes|steps|ml|km|qty|reps|sets|weightKg|hours|heightCm|age|bodyWeightKg|goalWeightKg)$/;
  const walk = (v, at) => { if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { const here = `${at}.${k}`; if (keys.test(k) && (x === null || (typeof x === 'number' && (x < 0 || x > 2e6)))) bad.push(`${here}=${x}`); walk(x, here); } };
  for (const k of ['entries', 'exercises', 'weights', 'water', 'sleep', 'steps', 'profile', 'groceryLists', 'scheduledWorkouts', 'workoutLogs', 'customFoods', 'recipes', 'settings']) walk(s[k], k);
  for (const k of ['water', 'steps']) for (const [d, v] of Object.entries(s[k] ?? {})) if (typeof v === 'number' && (v < 0 || v > 2e6)) bad.push(`${k}.${d}=${v}`);
  return bad;
};
run('small-forms', ({ U, check, st, seed }) => P.map((u, i) => [u, i]).filter(([, i]) => only === null || i % 6 === only).map(([u]) => [`forms ${u}`, async (p) => {
  await seed(p, data); p.setDefaultTimeout(1500); p.on('dialog', (d) => d.accept().catch(() => 0)); const faults = []; let forms = 0;
  const go = async () => { await p.goto(U + u); await p.waitForTimeout(500); };
  const inputs = () => p.evaluate(() => { const r = [...document.querySelectorAll('[role=dialog]')].pop() ?? document.querySelector('main') ?? document.body; return [...r.querySelectorAll('input:not([type=file]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=hidden]), textarea')].filter((e) => e.getClientRects().length && !e.disabled && !e.readOnly).length; });
  const look = async (where) => {
    const t = await p.evaluate(() => document.body.innerText).catch(() => ''), m = /(^|[^a-z])(NaN|Infinity|undefined|\[object)/.exec(t); if (m) faults.push(`${where} shows ${t.slice(Math.max(0, m.index - 30), m.index + 30)}`);
    if (/something went wrong|hit a problem/i.test(t)) faults.push(`${where} broke the page`);
    if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1).catch(() => false)) faults.push(`${where} runs off the side`);
    const w = wrong(await st(p).catch(() => ({}))); if (w.length) { faults.push(`${where} stored ${w.slice(0, 3).join(', ')}`); await seed(p, data); }
  };
  const abuse = async (where, again) => {
    for (const [num, word] of ROUNDS) {
      if (!await inputs()) { await again(); if (!await inputs()) return; }
      forms++;
      await p.evaluate(([num, word]) => {
        const r = [...document.querySelectorAll('[role=dialog]')].pop() ?? document.querySelector('main') ?? document.body;
        for (const e of r.querySelectorAll('input:not([type=file]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=hidden]), textarea')) {
          if (!e.getClientRects().length || e.disabled || e.readOnly || ['date', 'time', 'month', 'datetime-local', 'color'].includes(e.type)) continue;
          const v = e.type === 'number' || /numeric|decimal/.test(e.inputMode) ? num : e.maxLength > 0 ? word.slice(0, e.maxLength) : word;
          Object.getOwnPropertyDescriptor(e.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); e.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
        }
      }, [num, word]).catch(() => 0);
      await p.waitForTimeout(120); await look(`${where} [${num}]`);
      const at = await p.evaluate(([f, s, l]) => { const r = [...document.querySelectorAll('[role=dialog]')].pop() ?? document.querySelector('main') ?? document.body; const all = [...r.querySelectorAll('button')].filter((e) => e.getClientRects().length && !e.disabled), n = new Function(`return ${f}`)(); const b = all.filter((e) => new RegExp(s, 'i').test(n(e)) && !new RegExp(l, 'i').test(n(e))).pop(); if (b) { b.click(); return n(b); } return null; }, [NAME, SAVE.source, LEAVE.source]).catch(() => null);
      await p.waitForTimeout(250); await look(`${where} [${num}] after ${at}`);
      await again();
    }
  };
  await go(); if (await inputs()) await abuse('page', go);
  const list = () => p.evaluate((f) => [...document.querySelectorAll('main button, #root button')].filter((e) => e.getClientRects().length && !e.disabled).map(new Function(`return ${f}`)()), NAME);
  const press = (name) => p.evaluate(([f, n]) => { const b = [...document.querySelectorAll('main button, #root button')].find((e) => e.getClientRects().length && !e.disabled && new Function(`return ${f}`)()(e) === n); b?.click(); return !!b; }, [NAME, name]);
  for (const name of [...new Set(await list())].slice(0, 45)) {
    if (!name || seen.has(name) || LEAVE.test(name)) continue; seen.add(name);
    const open = async () => { await go(); await press(name); await p.waitForTimeout(350); };
    await open(); if (await p.getByRole('dialog').count() && await inputs()) await abuse(`"${name}"`, open);
  }
  check(`${u}: nonsense in ${forms} form tries is harmless`, !faults.length, [...new Set(faults)].join(' ; '));
}]), { at: 2 });
