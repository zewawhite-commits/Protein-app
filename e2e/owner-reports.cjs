/* The owner's reports list: long names and words fit, Keep and Remove act on the right one, suspending asks first. Pretend answers; the server side is tested in api/_tests. */
const { run } = require('./kit.cjs');
run('owner-reports', ({ U, check, seed }) => [['reports', async (p) => {
  await seed(p); const acts = [], at = new Date().toISOString();
  const rows = [{ id: 1, who: 'Ama Stone', words: 'First post', category: 'spam' }, { id: 2, who: 'x'.repeat(60), words: 'y'.repeat(300), category: 'harassment', details: 'z'.repeat(200) }, { id: 3, who: 'Ben', words: 'Third', category: 'other' }].map((r) => ({ target_type: 'post', details: null, created_at: at, pictures: [], gone: false, ...r }));
  await p.route('**/api/**', (r) => {
    const u = r.request().url(), b = r.request().postData() ?? '';
    if (u.includes('/usage')) return r.fulfill({ json: { tier: 'pro', admin: true, used: {}, limits: {} } });
    if (u.includes('reports=1')) return r.fulfill({ json: { reports: rows.filter((x) => !acts.some((a) => a.id === x.id)) } });
    if (b.includes('"report"')) { acts.push(JSON.parse(b).report); return r.fulfill({ json: { ok: true } }); }
    return r.fulfill({ json: {} });
  });
  await p.goto(`${U}/owner`); const box = p.getByTestId('owner-reports'); await box.getByText('First post').waitFor();
  check('long names and words fit the screen', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); if (process.env.SHOT) await box.screenshot({ path: `${process.env.SHOT}/reports.png` });
  await box.getByRole('button', { name: 'Keep' }).first().click(); await box.getByText('First post').waitFor({ state: 'detached' });
  await box.getByRole('button', { name: 'Remove' }).first().click(); await box.getByText('yyyy').waitFor({ state: 'detached' });
  await box.getByRole('button', { name: 'Suspend account' }).click(); await p.waitForTimeout(300); check('suspending asks first', acts.length === 2); await p.getByRole('dialog').getByRole('button', { name: 'Suspend', exact: true }).click(); await box.getByText('Nothing waiting for you.').waitFor();
  check('each button acts on the right report', JSON.stringify(acts) === '[{"id":1,"action":"keep"},{"id":2,"action":"remove"},{"id":3,"action":"suspend"}]', JSON.stringify(acts));
}]]);
