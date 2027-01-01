/* Workout pictures: only ones we may use, with their licence; every other exercise shows its steps; nothing plays; nothing is asked of the old photo host. */
const { run } = require('./kit.cjs');
run('exercise-photos', ({ U, check, seed, text, shot }) => [['photos', async (p) => {
  const asked = []; p.on('request', (r) => { if (/jsdelivr|free-exercise-db/.test(r.url())) asked.push(r.url()); });
  await seed(p); await p.goto(`${U}/train`); await p.waitForTimeout(600); await shot(p, 'workouts');
  await p.getByRole('tab', { name: 'Exercises' }).or(p.getByRole('button', { name: 'Exercises' })).first().click(); await p.waitForTimeout(500);
  await p.getByRole('button', { name: 'Show exercises that work offline' }).click({ timeout: 2500 }).catch(() => 0); await p.waitForTimeout(500); await shot(p, 'list');
  const open = async (q) => { await p.getByPlaceholder('Search exercises').fill(q); await p.waitForTimeout(400); await p.locator('ul button').filter({ hasText: new RegExp(q, 'i') }).first().click(); await p.getByRole('dialog').waitFor(); await p.waitForTimeout(300); };
  await open('Trail Running'); const f = p.getByTestId('exercise-photo');
  check('a photo we may use shows, with its licence', await f.count() === 1 && /Pexels licence/.test(await f.innerText()) && await f.locator('img').evaluate((i) => i.complete && i.naturalWidth > 0)); await shot(p, 'photo');
  await p.getByRole('dialog').getByRole('button', { name: /close/i }).last().click(); await open('Barbell Curl');
  check('without one: no picture, no empty box, and the steps', await p.getByTestId('exercise-photo').count() === 0 && await p.getByRole('dialog').locator('img, video').count() === 0 && /step by step/i.test(await text(p)), await text(p)); await shot(p, 'steps');
  check('nothing loads from the old photo source', !asked.length, asked[0]);
}]]);
