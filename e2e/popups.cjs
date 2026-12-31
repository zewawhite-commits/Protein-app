/* Every button inside every pop-up does something, and no screen says the same sentence twice. PART=0..5 runs a sixth of the pages. */
const { run, key, entry } = require('./kit.cjs'); const T = key(), opened = new Set(), pressed = new Set();
const P = ['/', '/add', '/barcode', '/coach', '/credits', '/feed', '/food', '/goals', '/grocery', '/help', '/history', '/history?view=week', '/insights', '/reports', '/meal', '/messages', '/nutrients', '/planner', '/plants', '/premium', '/privacy', '/privacy-settings', '/profile', '/recipes', '/routines', '/search', '/settings', '/streak', '/terms', '/train', '/wellness/cycle', '/workout'];
const data = { groceryLists: [{ id: 'l1', name: 'Weekly shop', createdAt: 1, updatedAt: 1, source: 'manual', status: 'active', items: ['Rice', 'Milk', 'Eggs'].map((n, i) => ({ id: `i${i}`, name: n, qty: 1, unit: 'pcs', aisle: 'Other' })) }], entries: [entry()], scheduledWorkouts: [{ id: 'w', date: T, name: 'Run', activity: 'run', minutes: 30, createdAt: 1 }] };
const only = process.env.PART === undefined ? null : +process.env.PART;
const NAME = (e) => (e.getAttribute('aria-label') || e.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40);
run('popups', ({ U, check, seed }) => P.map((u, i) => [u, i]).filter(([, i]) => only === null || i % 6 === only).map(([u]) => [`popups ${u}`, async (p) => {
  await seed(p, data); p.setDefaultTimeout(2500); const still = [], twice = []; let n = 0; p.on('dialog', (d) => d.dismiss().catch(() => 0));
  const go = async () => { await p.goto(U + u); await p.waitForTimeout(550); };
  // Sentences shown more than once on the same screen (rows of a list repeat short labels; sentences shouldn't).
  const repeats = () => p.evaluate(() => { const c = {}; const root = [...document.querySelectorAll('[role=dialog]')].pop() ?? document.body; for (const e of root.querySelectorAll('p, h1, h2, h3, li > span, button')) { if (e.children.length > 1 || !e.getClientRects().length) continue; const t = e.innerText?.replace(/\s+/g, ' ').trim(); if (t?.length > 24) c[t] = (c[t] ?? 0) + 1; } return Object.entries(c).filter(([, k]) => k > 1).map(([t, k]) => `${k}× ${t.slice(0, 90)}`); });
  await go(); twice.push(...(await repeats()));
  const outer = await p.evaluate((f) => [...document.querySelectorAll('main button, #root button')].filter((e) => e.getClientRects().length && !e.disabled).map(new Function(`return ${f}`)()).slice(0, 40), NAME.toString()), done = new Set();
  const open = async (name, k) => { const b = p.locator('main button:visible, #root button:visible').filter({ has: p.locator(':scope') }); const all = await p.evaluateHandle(([f, name]) => [...document.querySelectorAll('main button, #root button')].filter((e) => e.getClientRects().length && new Function(`return ${f}`)()(e) === name)[0] ?? null, [NAME.toString(), name]); void b; void k; const el = all.asElement(); if (!el) return false; await el.click({ timeout: 900 }).catch(() => 0); await p.waitForTimeout(380); return (await p.getByRole('dialog').count()) > 0; };
  for (const name of outer) {
    if (!name || done.has(name) || opened.has(name) || /sign out|delete|log out|clear|remove|print|share|export|download/i.test(name)) continue; done.add(name);
    if (p.url() !== U + u) await go(); if (!await open(name)) { if (p.url() !== U + u) await go(); continue; } opened.add(name); twice.push(...(await repeats()).map((x) => `[${name}] ${x}`));
    const list = () => p.evaluate((f) => [...([...document.querySelectorAll('[role=dialog]')].pop()?.querySelectorAll('button:not([tabindex="-1"])') ?? [])].filter((e) => e.getClientRects().length && !e.disabled).map(new Function(`return ${f}`)()), NAME.toString());
    const inside = (await list()).slice(0, 16);
    for (let i = 0; i < inside.length; i++) {
      const id = `${name}>${inside[i]}`; if (!inside[i] || pressed.has(id) || /sign out|delete|log out|print|share|export|download/i.test(inside[i])) continue; pressed.add(id);
      if (!(await p.getByRole('dialog').count()) || p.url() !== U + u || (await list())[i] !== inside[i]) { await go(); if (!await open(name)) break; }
      const b = p.getByRole('dialog').last().locator('button:not([tabindex="-1"]):visible').nth(await p.evaluate(([f, want]) => { const v = [...([...document.querySelectorAll('[role=dialog]')].pop()?.querySelectorAll('button:not([tabindex="-1"])') ?? [])].filter((e) => e.getClientRects().length); return Math.max(0, v.findIndex((e) => new Function(`return ${f}`)()(e) === want)); }, [NAME.toString(), inside[i]]));
      const chosen = await b.evaluate((e) => ['aria-pressed', 'aria-selected', 'aria-checked', 'aria-current'].some((a) => ['true', 'page'].includes(e.getAttribute(a))) || getComputedStyle(e).cursor === 'not-allowed').catch(() => true);
      await p.evaluate(() => { window.__c = 0; new MutationObserver((m) => { window.__c += m.length; }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true }); }).catch(() => 0); const at = p.url(); let picker = false; const fc = () => { picker = true; }; p.once('filechooser', fc);
      await b.click({ timeout: 900 }).catch(() => 0); await p.waitForTimeout(240); p.off('filechooser', fc); n++;
      if (!chosen && !picker && p.url() === at && !await p.evaluate(() => window.__c > 0 || window.__c === undefined || /INPUT|TEXTAREA/.test(document.activeElement?.tagName)).catch(() => true)) still.push(id);
    }
    await go();
  }
  check(`${u}: every pop-up button does something (${n})`, !still.length, still.join(' ; ')); check(`${u}: nothing said twice`, !twice.length, [...new Set(twice)].join(' ; '));
}]), { at: 2 });
