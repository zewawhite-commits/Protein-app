/* The West African table was replaced with free records: its foods still open, dishes say whose figures they use, and nothing credits the old table. */
const { run, entry, food, U } = require('./kit.cjs');
run('free', ({ check, text, seed, shot }) => [
  ['stand-in', async (p) => {
    await seed(p); await p.goto(`${U}/search?q=pondu`); await p.getByText(/^Pondu/).first().click(); await p.waitForTimeout(900);
    const t = await text(p); check('the dish opens', /Pondu/.test(t), t); await shot(p, 'dish');
    await p.getByText(/closest food is used/).first().scrollIntoViewIfNeeded().catch(() => {});
    check('it says whose figures stand in', /no official figures for cassava leaves, so the closest food is used: drumstick leaves/.test(await p.evaluate(() => document.body.textContent)), t); await shot(p, 'dish-source');
  }],
  ['old entry', async (p) => {
    await seed(p, { entries: [entry({ foodId: 'wafct:02_039', food: { ...food('Gari', 351, 1), source: 'fao-wafct' }, grams: 100 })] });
    await p.goto(`${U}/`); await p.waitForTimeout(700); check('a food logged before keeps its calories', /351/.test(await text(p)), await text(p));
    await p.goto(`${U}/history`); await p.getByText('Gari').first().click(); await p.waitForTimeout(700); check('and still opens', /Gari/.test(await text(p)) && !/something went wrong/i.test(await text(p)), await text(p)); await shot(p, 'old');
  }],
  ...['gari', 'fonio', 'kenkey', 'akamu', 'garden egg', 'indomie', 'coconut water'].map((q) => [`search ${q}`, async (p) => {
    const want = { akamu: /^Pap\b/m, 'garden egg': /^Eggplant/m, indomie: /noodle/i }[q] ?? new RegExp(q, 'i');
    await seed(p); await p.goto(`${U}/search?q=${encodeURIComponent(q)}`); await p.waitForFunction(([a, f]) => new RegExp(a, f).test(document.querySelector('main')?.innerText ?? ''), [want.source, want.flags], { timeout: 25000 }).catch(() => {}); await p.waitForTimeout(300); check(`"${q}" finds it`, want.test(await text(p)) && !/no match|nothing found/i.test(await text(p)), await text(p)); await shot(p, q.replace(' ', '-'));
  }]),
  ['credits', async (p) => {
    await seed(p); for (const u of ['legal', 'settings', 'welcome', 'terms']) { await p.goto(`${U}/${u}`); await p.waitForTimeout(500); const t = await p.evaluate(() => document.body.textContent); check(`${u}: no credit to the old table`, !/FAO|INFOODS/.test(t), t.match(/.{40}(FAO|INFOODS).{40}/)?.[0]); }
  }],
]);
