/* Shared by the browser tests: a phone-sized page, a person with data, and PASS / FAIL lines. */
const { chromium } = require('playwright');
const U = process.env.APP_URL || 'http://127.0.0.1:4173', SHOT = process.env.SHOT;
const key = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const base = { profile: { bodyWeightKg: 70, heightCm: 170, age: 30, sex: 'female', activity: 'moderate', goals: ['maintain'], country: 'United States' }, settings: { theme: 'light', onboarded: true, aiOkAt: 1 }, entries: [], exercises: [], scheduledWorkouts: [], workoutLogs: [], water: {}, sleep: {}, steps: {}, groceryLists: [], pantry: [], recipeCollections: [], savedCooks: [], savedMeals: [] };
const food = (name, kcal = 130, protein = 3) => ({ name, state: 'cooked', per100: { kcal, protein, carbs: 28, fat: 0.3 }, source: 'usda' });
const entry = (o = {}) => ({ id: 'e1', foodId: 'x1', date: key(), meal: 'lunch', grams: 200, loggedAt: 1, food: food('Rice'), ...o });
async function run(name, jobs, { at = 2 } = {}) {
  const b = await chromium.launch(), errs = []; let fails = 0, passes = 0;
  const check = (n, ok, x = '') => { if (ok) passes++; else fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${ok ? '' : ` [${String(x).replace(/\s+/g, ' ').slice(0, 420)}]`}`); };
  const text = (p) => p.evaluate(() => document.body.innerText);
  const st = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('protein-app')).state);
  const seed = async (p, o = {}) => { await p.goto(U); await p.evaluate((s) => localStorage.setItem('protein-app', JSON.stringify({ state: s, version: 2 })), { ...base, ...o, settings: { ...base.settings, ...o.settings }, profile: { ...base.profile, ...o.profile } }); };
  const shot = async (p, n) => { if (SHOT) { await p.waitForTimeout(350); await p.screenshot({ path: `${SHOT}/${name}-${n}.png` }); } };
  const one = async ([n, f, ctx]) => {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', acceptDownloads: true, ...ctx })).newPage(); p.setDefaultTimeout(7000);
    p.on('pageerror', (e) => errs.push(`${n}: ${e.message}`)); await p.addInitScript(() => { try { sessionStorage.setItem('nutivili-in-app', '1'); } catch { /* blocked */ } });
    try { await f(p); } catch (e) { check(`${n}: finished`, false, `${e.message.split('\n').slice(0, 4).join(' ')} · ${await text(p).catch(() => '')}`); if (SHOT) await p.screenshot({ path: `${SHOT}/fail-${name}-${n.replace(/\W+/g, '-')}.png` }).catch(() => 0); }
    await p.context().close();
  };
  const only = process.env.ONLY, q = jobs({ U, check, text, st, seed, shot }).filter(([n]) => !only || n.includes(only));
  await Promise.all(Array.from({ length: at }, async () => { while (q.length) await one(q.shift()); }));
  check('no page errors', !errs.length, errs.join(' | ')); await b.close(); console.log(`${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
}
module.exports = { run, key, food, entry, U };
