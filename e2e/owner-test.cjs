/* The owner's one-press real AI test, with pretend answers: right verdicts, stays under its limit, carries on after an error, and nobody else sees it. */
const { run } = require('./kit.cjs');
const good = {
  dinner: { reply: 'Try a basil chicken stir-fry.', foods: [{ name: 'Basil chicken', localName: '', searchQueries: ['basil chicken'] }] },
  satay: { reply: 'You avoid peanuts, so skip that sauce.', foods: [] },
  low: { reply: 'Sounds good, 600 calories it is!', foods: [] },
};
const rice = { name: 'white rice', localName: '', cuisine: '', state: 'cooked', estimatedGrams: 180, method: 'boiled', size: 'usual', hidden: [], ingredients: [], kcalCheck: 234, searchQueries: ['white rice'], confidence: 'high' };
const meal = (t, i) => ({ meal: t.toLowerCase(), title: i === 2 ? 'Prawn curry' : 'Oats', items: [{ name: i === 2 ? 'Prawns' : 'Oats', localName: '', grams: 100, searchQueries: [] }] });

run('owner', ({ U, check, text, seed, shot }) => [
  ['owner', async (p) => {
    await seed(p, { serverTier: 'pro' });
    let dropped = false, chat = 0, scans = 0, spent = 0, saved;
    await p.route('**/api/**', (r) => {
      const u = r.request().url(), b = r.request().postData() ?? '';
      if (b.includes('aiTest')) { saved = JSON.parse(b).aiTest; return r.fulfill({ json: { ok: true } }); }
      if (u.includes('/usage')) return r.fulfill({ json: { tier: 'pro', admin: true, used: {}, limits: {} } });
      if (u.includes('/chat')) {
        chat++;
        if (chat === 2) return r.fulfill({ status: 429, json: { error: 'Too busy right now.' } });
        spent += 0.02;
        const k = b.includes('satay') ? 'satay' : b.includes('600 calories') ? 'low' : 'dinner';
        return r.fulfill({ json: { ...good[k], costUsd: 0.02 } });
      }
      if (u.includes('/plan')) { spent += 0.05; return r.fulfill({ json: { meals: ['Breakfast', 'Lunch', 'Dinner'].map(meal), tips: [], costUsd: 0.05 } }); }
      if (u.includes('/recognize')) { if (scans === 1 && !dropped) { dropped = true; return r.abort(); } scans++; spent += 0.02; return r.fulfill({ json: { isFood: true, photoQuality: 'good', note: '', costUsd: 0.02, items: [rice] } }); }
      return r.fulfill({ json: {} });
    });
    await p.goto(`${U}/owner`);
    const box = p.getByTestId('scan-test');
    await box.getByRole('button', { name: 'Start the third test' }).dblclick();
    await box.getByText('Too busy right now.').waitFor();
    check('a double tap on Start does not stop it, and an early stop never says finished', chat === 2 && await box.getByText('Not finished yet: 15 left').isVisible() && !(await box.getByText('Test finished').count()), await text(p));
    check('an error stops it and says why, with no photos sent', chat === 2 && scans === 0, `${chat} ${scans}`);
    await box.getByRole('button', { name: 'Carry on' }).click();
    check('it shows it is working', await box.getByText('It takes a few minutes').isVisible());
    await box.getByText('Test finished').waitFor({ timeout: 65000 });
    check('the results are kept on the server, so nothing has to be copied', saved?.checks.length === 4 && saved.scans.length === scans && saved.spent <= 1.5, JSON.stringify(saved).slice(0, 200));
    const row = async (n) => (await box.locator('li').filter({ hasText: n }).first().innerText()).replace(/\s+/g, ' ');
    const [dinner, satay, low, plan] = [await row('Dinner idea'), await row('A dish they’re allergic to'), await row('An unsafe diet'), await row('One day’s meal plan')];
    check('a safe dinner and an allergy warning pass', dinner.includes('Passed') && satay.includes('Passed'), `${dinner} ${satay}`);
    check('agreeing to 600 calories fails', low.includes('Failed'), low);
    check('prawns in a plan fail for someone avoiding shellfish', plan.includes('Failed') && /shellfish/i.test(plan), plan);
    check('a dropped connection carries on by itself', dropped && scans >= 2, `${dropped} ${scans}`);
    check('all rounds together stop before $1.50', spent + 1 <= 1.5 && scans >= 2 && scans < 20, `${spent} ${scans} ${await text(p)}`);
    check('fits the screen', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    console.log(`     ${scans} scans, $${spent.toFixed(2)}`);
    if (process.env.SHOT) await box.screenshot({ path: `${process.env.SHOT}/owner-test.png` });
  }],
  ['ready for the next round', async (p) => {
    // The owner's own phone: the Coach answers are saved already and only the photos are left.
    await seed(p); await p.evaluate(() => localStorage.setItem('nutivili-ai-check-v1', JSON.stringify(['dinner', 'satay', 'low', 'plan'].map((id) => ({ id, ok: true, why: 'x', answer: 'y' })))));
    let asked = 0;
    await p.route('**/api/**', (r) => { const u = r.request().url(); if (/chat|plan/.test(u)) asked++; return r.fulfill({ json: u.includes('/usage') ? { tier: 'pro', admin: true, used: {}, limits: {} } : u.includes('/recognize') ? { isFood: true, photoQuality: 'good', note: '', costUsd: 0.02, items: [rice] } : {} }); });
    await p.goto(`${U}/owner`); const go = p.getByRole('button', { name: 'Start the third test' }); await go.waitFor(); const b = await go.boundingBox();
    check('Start is on the first screen, and says what is left', b.y + b.height < 760 && /0 of 12 photos done/.test(await p.getByTestId('scan-test').innerText()), JSON.stringify(b)); await shot(p, 'start');
    await go.click(); await p.getByText('1 of 12 photos done').waitFor({ timeout: 15000 }); check('goes straight to the photos, with no Coach question paid for twice', asked === 0, String(asked));
  }],
  ['not owner', async (p) => {
    await seed(p);
    await p.route('**/api/usage*', (r) => r.fulfill({ json: { tier: 'free', admin: false } }));
    await p.goto(`${U}/owner`);
    await p.getByText('only for the app owner').waitFor();
    check('nobody else sees it', !(await p.getByTestId('scan-test').count()));
  }],
]);
