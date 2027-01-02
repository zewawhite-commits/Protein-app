/* After a scan: every food shows its own calories, carbs, protein and fat; and nothing goes to the AI before the person says yes. */
const { run } = require('./kit.cjs');
const item = (name, o) => ({ name, localName: '', cuisine: '', state: 'cooked', method: 'fried', size: 'medium', hidden: [], ingredients: [], searchQueries: [name.toLowerCase()], confidence: 'high', estimatedGrams: 200, gramsLow: 160, gramsHigh: 240, kcalCheck: 160, ...o });
const meal = { isFood: true, photoQuality: 'good', note: '', items: [item('Fried yam chips', { kcalCheck: 220 }), item('Nigerian egg sauce (scrambled eggs in tomato-pepper stew)', { estimatedGrams: 150, searchQueries: ['egg sauce', 'egg stew'] })] };
const num = (s, l) => Number((s.match(new RegExp(`${l}\\s*([\\d.]+) ?g`)) ?? [])[1]);

run('scan-breakdown', ({ U, check, text, seed, st, shot }) => [
  ['photo', async (p) => {
    await seed(p, { serverTier: 'pro', settings: { aiOkAt: undefined } });
    let sent = 0;
    await p.route('**/api/**', (r) => { const u = r.request().url(); if (u.includes('/recognize')) { sent++; return r.fulfill({ json: meal }); } return r.fulfill({ json: u.includes('/usage') ? { tier: 'pro', used: {}, limits: {} } : {} }); });
    const pick = async () => { await p.goto(`${U}/snap`); await p.locator('input[type=file]').first().setInputFiles('public/scan-test/33.jpg'); };
    await pick();
    const ask = p.getByTestId('ai-permission'); await ask.waitFor();
    check('asks first, and names who gets the photo', sent === 0 && /Anthropic/.test(await ask.innerText()), String(sent));
    await shot(p, 'permission');
    await p.getByRole('button', { name: 'Not now' }).click(); await p.getByText('nothing was sent').first().waitFor();
    check('saying no sends nothing', sent === 0);
    await pick(); await ask.waitFor(); await p.getByRole('button', { name: 'Allow' }).click();
    const list = p.getByTestId('scan-breakdown'); await list.waitFor({ timeout: 20000 });
    check('yes is remembered', sent === 1 && !!(await st(p)).settings.aiOkAt);
    const [yam, egg] = (await list.locator(':scope > li').allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
    check('yam is the carbs', /Main carbs/.test(yam) && num(yam, 'Carbs') > num(yam, 'Protein') * 5, yam);
    check('egg sauce is the protein, from an egg record', /Main protein/.test(egg) && num(egg, 'Protein') >= 12 && !/barbecue|garden/i.test(egg), egg);
    const tot = (await p.getByTestId('scan-totals').innerText()).replace(/\s+/g, ' ');
    for (const l of ['Carbs', 'Protein', 'Fat']) check(`${l}: the foods add up to the total`, Math.abs(num(tot, l) - num(yam, l) - num(egg, l)) <= 1.5, `${tot} | ${yam} | ${egg}`);
    const box = await p.getByTestId('scan-totals').boundingBox(), bar = await p.getByTestId('scan-add-diary').boundingBox();
    check('all four numbers are above the buttons without scrolling', box.y + box.height < bar.y, JSON.stringify([box, bar]));
    const title = await p.locator('h1').innerText(); check('a short title, with Nigerian’s capital', title === 'Fried yam chips with Nigerian egg sauce', title);
    check('fits the screen', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await shot(p, 'result');
    await p.getByTestId('add-extras').click(); const sh = p.getByTestId('extras-sheet'); await sh.waitFor(); await shot(p, 'extras-empty');
    await sh.getByRole('button', { name: 'Cooking oil', exact: true }).click(); const row = sh.getByTestId('extra-row').first();
    check('oil: one tablespoon is 126 kcal, 14 g fat', /126 kcal/.test(await row.innerText()) && num(await row.innerText(), 'Fat') === 14, await row.innerText());
    check('says yam and eggs already count some oil', /already counts some/.test(await row.innerText()), await row.innerText());
    await sh.getByRole('button', { name: 'More Cooking oil' }).click(); check('more oil, more calories', /189 kcal/.test(await row.innerText()), await row.innerText());
    await sh.getByLabel('Unit for Cooking oil').selectOption('tsp'); check('or in teaspoons', /63 kcal/.test(await row.innerText()), await row.innerText());
    await sh.getByLabel('Search extras').fill('avocado'); await sh.getByRole('button', { name: /^Avocado/ }).first().click(); check('any other food too', (await sh.getByTestId('extra-row').count()) === 2);
    await shot(p, 'extras'); await sh.getByRole('button', { name: /^Remove Avocado/ }).click(); await p.getByTestId('extras-done').click(); await p.waitForTimeout(400);
    const t2 = (await p.getByTestId('scan-totals').innerText()).replace(/\s+/g, ' ');
    check('the scan’s own numbers change', num(t2, 'Fat') - num(tot, 'Fat') === 7 && num(t2, 'Carbs') === num(tot, 'Carbs'), `${tot} → ${t2}`);
    check('and the oil has its own line', /Cooking oil/.test(await list.innerText()) && /added by you/.test(await list.innerText())); await shot(p, 'result-oil');
    await p.evaluate(() => window.scrollTo(0, 420)); await shot(p, 'result-2');
    await p.getByTestId('scan-edit').click(); await p.getByText('Whole plate', { exact: true }).waitFor();
    check('the edit screen has it too, oil included', (await p.getByTestId('macro-split').count()) >= 6 && /Cooking oil/.test(await text(p))); await shot(p, 'edit');
    await p.goto(`${U}/snap`); await p.getByRole('button', { name: /history/i }).first().click(); const h = p.getByTestId('scan-history-row').first(); await h.waitFor();
    await h.getByText('What each food gives you').click(); check('scan history has it too', /Main carbs/.test(await h.innerText()) && /Main protein/.test(await h.innerText()), await h.innerText()); await shot(p, 'history');
  }, { viewport: { width: 393, height: 690 } }],
  ['turned off again', async (p) => {
    await seed(p); await p.goto(`${U}/privacy-settings`); await p.waitForTimeout(800); let t = p.getByTestId('privacy-ai');
    if (!(await t.count())) { await p.goto(`${U}/settings/privacy`); await p.waitForTimeout(800); }
    await t.click(); check('AI can be switched off in Privacy', !(await st(p)).settings.aiOkAt, await text(p));
  }],
  ['extras on any food', async (p) => {
    // Barcodes, labels, menus and search all open this same sheet.
    await seed(p); await p.goto(`${U}/add?q=boiled+rice`); await p.waitForTimeout(1500);
    await p.getByRole('button', { name: /rice/i }).filter({ hasText: /kcal/ }).first().click(); const sum = p.getByTestId('sheet-summary'); await sum.waitFor();
    const before = Number((await sum.innerText()).match(/([\d,]+)\s*kcal/)[1]);
    await p.getByTestId('add-extras').click(); await p.getByTestId('extras-sheet').getByRole('button', { name: 'Olive oil', exact: true }).click(); await p.getByTestId('extras-done').click(); await p.waitForTimeout(400);
    const after = Number((await sum.innerText()).match(/([\d,]+)\s*kcal/)[1]); check('food sheet: +126 kcal for a tablespoon of olive oil', after - before === 126, `${before} → ${after}`); await shot(p, 'sheet');
    const n0 = (await st(p)).entries.length; await p.getByRole('button', { name: /^(Add|Log)/ }).last().click(); await p.waitForTimeout(600);
    const e = (await st(p)).entries; check('both are saved, oil on its own line', e.length === n0 + 2 && e.some((x) => x.food.name === 'Olive oil' && x.grams === 14), JSON.stringify(e.map((x) => [x.food.name, x.grams])));
    await p.getByRole('button', { name: 'Undo' }).click(); await p.waitForTimeout(300); check('Undo takes both out', (await st(p)).entries.length === n0);
  }],
  ['menu', async (p) => {
    await seed(p, { serverTier: 'pro' });
    await p.route('**/api/**', (r) => r.request().url().includes('/recognize') ? r.fulfill({ json: meal }) : r.fulfill({ json: { tier: 'pro' } }));
    await p.goto(`${U}/snap?mode=menu`); await p.waitForTimeout(500); const m = p.getByRole('button', { name: /^Menu$/ }); if (await m.count()) await m.first().click();
    await p.locator('input[type=file]').first().setInputFiles('public/scan-test/33.jpg'); await p.getByText('dishes on this menu').waitFor({ timeout: 20000 });
    check('every menu dish has its split', (await p.getByTestId('macro-split').count()) >= 4, await text(p)); await shot(p, 'menu');
  }],
]);
