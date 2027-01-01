/* The Notifications page: reminders, updates and their filters, reading, removing and getting back. */
const { run, key, entry, food } = require('./kit.cjs');
const now = new Date(), t = `${String(now.getHours()).padStart(2, '0')}:00`;
const protein = (o) => entry({ food: food('Chicken', 165, 31), grams: 400, ...o });
const week = Array.from({ length: 7 }, (_, i) => protein({ id: `w${i}`, date: key(-i), loggedAt: i ? 1 : Date.now() - 20 * 60e3 }));
const person = { entries: week, goalHistory: { '2020-01-01': 100 }, settings: { waterGoalMl: 2500, routineTimes: { 'simple-morning-face': { time: t, title: 'Morning routine' } } } };
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

run('notif', ({ U, check, text, seed, shot }) => [
  ['page', async (p) => {
    await seed(p, person); await p.goto(`${U}/`);
    await p.getByRole('link', { name: /notification/i }).first().click(); await p.getByRole('heading', { name: 'Notifications', exact: true }).waitFor();
    check('opens as its own page', p.url().endsWith('/notifications') && !(await p.getByRole('dialog').count()));
    const rows = p.getByTestId('notif-list').locator('li'), all = await rows.count(), body = await text(p);
    check('shows the week’s protein', /Goal progress/.test(body) && /weekly protein goal/.test(body), body); check('shows the routine and the streak', /Routine reminder\s*[\s\S]*Time for: Morning routine/.test(body) && /You’re on a 7-day logging streak! 🎉/.test(body), body);
    check('says how long ago in short', /\b(Now|\d+m ago|\dh ago)\b/.test(body) && /(19|20|21)m ago/.test(body), body); await shot(p, 'all'); const last = await p.getByRole('tab').last().boundingBox(); check('all four filters fit on one row', last.x + last.width <= 390, last.x + last.width);
    const n = async (name) => Number((await p.getByRole('tab', { name }).innerText()).match(/\d+/)[0]);
    const sizes = [await n(/^Reminders/), await n(/^Social/), await n(/^Updates/)];
    check('the filter numbers add up', (await n(/^All/)) === all && sizes.reduce((a, x) => a + x, 0) === all && sizes[0] > 0 && sizes[2] > 0, `${all} ${sizes}`);
    await p.getByRole('tab', { name: /^Updates/ }).click(); check('Updates shows only updates', (await rows.count()) === sizes[2] && !/Routine reminder/.test(await p.getByTestId('notif-list').innerText()));
    await p.getByRole('tab', { name: /^Social/ }).click(); check('Social explains itself when empty', /No social activity yet/.test(await text(p))); await shot(p, 'empty');
    await p.getByRole('tab', { name: /^All/ }).click();
    const dots = p.getByTestId('notif-new'), before = await dots.count(); await p.getByRole('link', { name: /Routine reminder/ }).click(); await p.waitForURL(/library\/simple-morning-face/);
    await p.goBack(); await p.getByTestId('notif-list').waitFor(); check('opening one marks only that one read', before === all && (await dots.count()) === all - 1, `${before} ${await dots.count()}`);
    await p.getByTestId('mark-all-read').click(); check('mark all read clears the dots', (await dots.count()) === 0 && !(await p.getByTestId('mark-all-read').count()));
    const r = await rows.filter({ hasText: 'Streak update' }).boundingBox(); await p.mouse.move(r.x + 250, r.y + 20); await p.mouse.down(); await p.mouse.move(r.x + 20, r.y + 20, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(700);
    check('swiping removes one', (await rows.count()) === all - 1, `${await rows.count()} of ${all}`); await p.getByRole('button', { name: 'Undo' }).click(); await p.waitForTimeout(300); check('and Undo brings it back', (await rows.count()) === all);
    await p.getByTestId('notif-settings').click(); await p.waitForURL(/s=notifications/); await p.goBack(); await p.getByRole('button', { name: 'Back' }).click(); await p.waitForTimeout(400); check('Back returns to Home', new URL(p.url()).pathname === '/' && !(await p.getByTestId('bell-unread').count()), p.url());
    await p.goto(`${U}/notifications`); await p.getByTestId('open-messages').click(); await p.waitForURL(/messages/); check('the Messages bar opens Messages', true);
  }],
  ...[['small', 320, 'light', 'green'], ['dark', 390, 'dark', 'green'], ['pink', 390, 'light', 'pink']].map(([name, width, theme, accent]) => [name, async (p) => {
    await seed(p, { ...person, settings: { ...person.settings, theme, accent } }); await p.goto(`${U}/notifications`); await p.getByTestId('notif-list').waitFor(); await shot(p, name); check(`${name}: fits the screen`, await wide(p));
    const small = await p.evaluate(() => [...document.querySelectorAll('header a,header button,[role=tab],[data-testid=mark-all-read]')].filter((e) => e.getBoundingClientRect().height < 44).length); check(`${name}: buttons are easy to press`, small === 0, small);
  }, { viewport: { width, height: 844 } }]),
], { at: 3 });
