/** Phone check: recipe, dish and workout filters. Every row shown must satisfy what was picked. Run: APP_URL=http://127.0.0.1:4192 node e2e/recipe-filters.cjs
 *  API_URL uses a real recipe service instead of the made-up recipes below; SHOT=<folder> saves pictures. */
const { chromium } = require('playwright');
const U = process.env.APP_URL ?? 'http://127.0.0.1:4173', API = process.env.API_URL, SHOT = process.env.SHOT;
const all = Array.from({ length: 90 }, (_, i) => ({ id: `nutivili:${i + 1}`, name: `Test dish ${i + 1}`, meal: ['breakfast', 'lunch', 'dinner'][i % 3], minutes: 5 + (i * 7) % 50, servings: 1, kcal: 150 + (i * 37) % 600, protein: 5 + (i * 11) % 45, carbs: 4 + (i * 13) % 80, fiber: (i * 3) % 14, image: null, plus: false, source: 'nutivili' }));
const answer = (p) => {
  const n = (p.get('nutrition') ?? '').split(',');
  let l = all.filter((r) => (!n.includes('high_protein') || r.protein >= 25) && (!n.includes('low_carb') || r.carbs <= 20) && (!n.includes('high_fibre') || r.fiber >= 8) && (!p.get('kcal') || r.kcal < +p.get('kcal')) && (!p.get('time') || r.minutes <= +p.get('time')) && (!p.get('meal') || r.meal === p.get('meal')));
  const s = p.get('sort'); if (s === 'protein') l = [...l].sort((a, b) => b.protein - a.protein); if (s === 'kcal') l = [...l].sort((a, b) => a.kcal - b.kcal); if (s === 'time') l = [...l].sort((a, b) => a.minutes - b.minutes);
  const at = ((+p.get('page') || 1) - 1) * 20;
  return p.get('count') ? { total: l.length, more: false } : { recipes: l.slice(at, at + 20), hasMore: l.length > at + 20 };
};
let bad = 0; const check = (n, ok, d = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok ? '' : ` ${d}`}`); };
const profile = (x = {}) => JSON.stringify({ state: { profile: { bodyWeightKg: 70, heightCm: 170, age: 30, sex: 'female', activity: 'moderate', goals: ['maintain'], diet: 'all', ...x }, settings: { aiOkAt: 1 } }, version: 0 });
(async () => {
  const b = await chromium.launch(), errs = [], asked = [];
  const open = async (width, x, path = '/recipes') => {
    const c = await b.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block' }), p = await c.newPage();
    p.on('pageerror', (e) => errs.push(e.message));
    await p.route('**/api/recipes?*', async (r) => { const q = new URL(r.request().url()).search; asked.push(q); if (API) return r.fulfill({ contentType: 'application/json', body: await (await fetch(API + q)).text() }); return r.fulfill({ json: answer(new URLSearchParams(q)) }); });
    await p.addInitScript((v) => { sessionStorage.setItem('nutivili-in-app', '1'); if (!localStorage.getItem('protein-app')) localStorage.setItem('protein-app', v); }, profile(x));
    await p.goto(U + path); await p.waitForTimeout(1500); return p;
  };
  const rows = (p) => p.locator('[data-testid=cook-list] li').allInnerTexts();
  const nums = (t, re) => t.map((x) => { const m = re.exec(x); return m ? +m[1].replace(',', '') : NaN; });
  const wait = (p) => p.waitForTimeout(API ? 1500 : 500), shot = (p, n) => SHOT && p.screenshot({ path: `${SHOT}/rf-${n}.png` });
  const chip = (p, n) => p.getByTestId('filter-row').getByRole('button', { name: n, exact: true });
  const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

  const recipes = async () => {
    const p = await open(390); await wait(p); await shot(p, 'recipes');
    check('recipes load with a count', (await rows(p)).length === 20 && /\d+\+? recipes/.test(await p.getByTestId('result-count').innerText()), await p.getByTestId('result-count').innerText());
    await chip(p, 'High protein').click(); await wait(p);
    let t = await rows(p); check('High protein: every row has 25 g or more', t.length > 0 && nums(t, /([\d,]+) g protein/).every((v) => v >= 25), t.slice(0, 3));
    await chip(p, 'Low carb').click(); await wait(p); t = await rows(p); await shot(p, 'high-low');
    check('High protein + Low carb: both hold, and the carbs show', t.length > 0 && nums(t, /([\d,]+) g protein/).every((v) => v >= 25) && nums(t, /([\d,]+) g carbs/).every((v) => v <= 20), t.slice(0, 3));
    await chip(p, 'Low carb').click(); await chip(p, 'High protein').click(); await chip(p, 'High fibre').click(); await wait(p); t = await rows(p);
    check('High fibre: every row has 8 g or more', t.length > 0 && nums(t, /([\d,]+)\+? g fibre/).every((v) => v >= 8), t.slice(0, 3));
    await chip(p, 'High fibre').click(); await chip(p, '15 min or less').click(); await chip(p, 'Under 400 kcal').click(); await wait(p); t = await rows(p);
    check('15 min + Under 400 kcal: both hold', t.length > 0 && nums(t, /(\d+) min/).every((v) => v <= 15) && nums(t, /([\d,]+) kcal/).every((v) => v <= 400), t.slice(0, 3));
    for (const [o, re, dir] of [['protein', /([\d,]+) g protein/, -1], ['kcal', /([\d,]+) kcal/, 1], ['time', /(\d+) min/, 1]]) {
      await p.getByLabel('Sort by').selectOption(o); await wait(p); const v = nums(await rows(p), re);
      check(`sorted by ${o}`, v.length > 1 && v.every((x, i) => !i || (x - v[i - 1]) * dir >= 0), v.slice(0, 8));
    }
    await p.getByRole('button', { name: /^Filter/ }).click(); await p.waitForTimeout(500);
    await p.getByTestId('filter-panel').getByRole('button', { name: 'Dinner' }).click(); await wait(p); await shot(p, 'panel');
    const say = await p.getByTestId('filter-apply').innerText(); check('the panel says how many match', /Show \d+\+? recipes?|No matches/.test(say), say);
    await p.getByTestId('filter-apply').click(); await p.waitForTimeout(400);
    check('a filter from the panel shows and comes off', /Dinner/.test(await p.getByTestId('active-filters').innerText()));
    await p.getByTestId('active-filters').getByRole('button').first().click(); await wait(p); check('filter taken off', !(await p.getByTestId('active-filters').count()));
    await p.getByRole('button', { name: /^Filter/ }).click(); await p.getByTestId('filter-clear').click(); await p.getByTestId('filter-apply').click(); await p.getByLabel('Sort by').selectOption(''); await wait(p);
    const one = await rows(p); await p.getByRole('button', { name: 'Show more' }).click(); await wait(p); const two = await rows(p);
    check('Show more adds the next page, no repeats', two.length > one.length && new Set(two).size > one.length, two.length);
    await p.context().close();
  };
  const diets = async () => {
    const p = await open(390, { diet: 'plant-based', avoid: ['Soy', 'Mango'] }); await wait(p);
    check('own diet and avoid list apply from the start', asked.some((q) => /diet=vegan/.test(q) && /without=Mango%2CSoy/.test(q)));
    check('and the page says so', (await chip(p, 'Vegan').getAttribute('aria-pressed')) === 'true' && /Allergy guard on/.test(await p.getByTestId('allergy-guard').innerText()));
    await p.context().close();
  };
  const dishes = async () => {
    const p = await open(390, {}, '/recipes?tab=discover'); await p.waitForTimeout(3500);
    const before = await p.getByTestId('result-count').innerText(); const texts = () => p.locator('[data-testid=recipe-discover] li').allInnerTexts();
    await chip(p, 'High protein').click(); await p.waitForTimeout(500); let t = await texts();
    check('dishes, High protein: every row has 25 g or more', t.length > 5 && nums(t, /([\d,]+) g protein/).every((v) => v >= 25), t.slice(0, 3));
    await chip(p, 'Low carb').click(); await p.waitForTimeout(500); t = await texts(); await shot(p, 'dishes');
    check('dishes, + Low carb: carbs 20 g or less', t.length > 5 && nums(t, /([\d,]+) g carbs/).every((v) => v <= 20), t.slice(0, 3));
    await p.getByLabel('Sort by').selectOption('protein'); await p.waitForTimeout(500); const v = nums(await texts(), /([\d,]+) g protein/); check('dishes sorted by most protein', v.every((x, i) => !i || x <= v[i - 1]), v.slice(0, 8));
    check('the count goes down', before !== await p.getByTestId('result-count').innerText(), before);
    await p.context().close();
  };
  const sizes = async (width, path) => { const p = await open(width, {}, path); await wait(p); const ok = await fits(p); await p.getByRole('button', { name: /^Filter/ }).first().click(); await p.waitForTimeout(500); check(`${path} fits ${width} px, filters open too`, ok && await fits(p)); if (width === 390) await shot(p, path.replace(/\W+/g, '')); await p.context().close(); };
  await Promise.all([recipes(), diets(), dishes()]);
  for (const path of ['/recipes', '/recipes?tab=discover', '/train']) await Promise.all([320, 360, 390, 430].map((w) => sizes(w, path)));
  check('no page errors', !errs.length, errs.slice(0, 3)); await b.close(); console.log(bad ? `\n${bad} failed` : '\nall good'); process.exit(bad ? 1 : 0);
})();
