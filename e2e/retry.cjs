/** Phone check: one failed answer mends itself; two show "Try again", and the button works. Run: APP_URL=http://127.0.0.1:4192 node e2e/retry.cjs */
const { chromium, devices } = require('playwright');
const U = process.env.APP_URL ?? 'http://127.0.0.1:4173';
let bad = 0; const check = (n, ok, d = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok ? '' : ` ${d}`}`); };
const card = { id: 'nutivili:0', name: 'Test turkey plate', meal: 'dinner', minutes: 20, servings: 2, kcal: 500, protein: 40, carbs: 40, fat: 10 };
const n100 = { kcal: 150, protein: 12, carbs: 12, fat: 3, fiber: 1 };
const full = { ...card, difficulty: 1, source: 'nutivili', image: null, plus: false, servingGrams: 330, totalGrams: 660, per100: n100, ingredients: [{ text: '200 g turkey', grams: 200, food: 'Turkey', per100: n100 }], steps: ['Cook it.'], tips: [], tags: [], diets: [], allergens: [] };
const work = { id: 7, name: 'Test workout', goal: 'strength', level: 'beginner', location: 'gym', minutes: 20, focus: 'full_body', exercise_count: 1, equipment: [], calories: 100, is_plus: false };
(async () => {
  const b = await chromium.launch(), errs = [];
  const run = async (name, path, api, fails, body, after) => {
    const c = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' }), p = await c.newPage(); let left = fails, asked = 0; p.on('pageerror', (e) => errs.push(e.message));
    await p.route('**/api/recipes?*', (r) => r.fulfill({ json: { recipes: [card], hasMore: false, total: 1, more: false } }));
    await p.route('**/api/workouts?*', (r) => r.fulfill({ json: { workouts: [work], exercises: [], hasMore: false } }));
    await p.route(api, (r) => { asked++; return left-- > 0 ? r.fulfill({ status: 503, json: { error: 'busy' } }) : r.fulfill({ json: body }); });
    await p.addInitScript(() => { sessionStorage.setItem('nutivili-in-app', '1'); localStorage.setItem('protein-app', JSON.stringify({ state: { profile: { bodyWeightKg: 70, heightCm: 170, age: 30, sex: 'female', activity: 'moderate', goals: ['maintain'], diet: 'all' } }, version: 0 })); });
    await p.goto(U + path); await after(p, () => asked); await c.close();
  };
  const again = (p) => p.getByTestId('try-again');
  const open = async (p) => { const x = p.getByText('Test turkey plate').first(); await x.waitFor(); await x.click(); };
  const one = '**/api/recipes?id=*', list = /api\/recipes\?(?!.*(count|id=)).*/;
  await run('recipe', '/recipes', one, 1, { recipe: full }, async (p) => { await open(p); await p.getByText('Add to diary').waitFor({ timeout: 6000 }).catch(() => 0); check('one failed answer: the recipe opens by itself', await p.getByText('Add to diary').isVisible()); });
  await run('recipe', '/recipes', one, 2, { recipe: full }, async (p) => { await open(p); await again(p).waitFor({ timeout: 6000 }).catch(() => 0); check('two failures: Try again shows', await again(p).isVisible()); await again(p).click(); await p.getByText('Add to diary').waitFor({ timeout: 6000 }).catch(() => 0); check('Try again opens the recipe', await p.getByText('Add to diary').isVisible()); });
  await run('list', '/recipes', list, 2, { recipes: [card], hasMore: false }, async (p) => { await again(p).waitFor({ timeout: 6000 }).catch(() => 0); check('recipe list: Try again shows', await again(p).isVisible()); await again(p).click(); await p.getByText('Test turkey plate').first().waitFor({ timeout: 6000 }).catch(() => 0); check('Try again fills the list', await p.getByText('Test turkey plate').first().isVisible() && !(await again(p).count())); });
  await run('missing', '/recipes', one, 0, {}, async (p, n) => { await p.unroute(one); let k = 0; await p.route(one, (r) => { k++; return r.fulfill({ status: 404, json: {} }); }); await open(p); await again(p).waitFor({ timeout: 6000 }).catch(() => 0); check('a recipe that is gone is asked for once', k === 1, k); });
  await run('workouts', '/train', /api\/workouts\?page.*/, 2, { workouts: [work], hasMore: false }, async (p, n) => { await again(p).first().waitFor({ timeout: 8000 }).catch(() => 0); check('workouts: Try again shows, after asking twice', await again(p).first().isVisible() && n() === 2, n()); await again(p).first().click(); await p.getByText('Test workout').first().waitFor({ timeout: 6000 }).catch(() => 0); check('Try again fills the workouts', await p.getByText('Test workout').first().isVisible()); });
  check('no errors', !errs.length, errs[0]);
  await b.close(); console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('ERR', e.message.slice(0, 400)); process.exit(2); });
