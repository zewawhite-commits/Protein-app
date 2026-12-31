/* A phone that refuses to save: nothing disappears, the person is told, and Try again keeps it. */
const { run, key, food, entry } = require('./kit.cjs');
const T = key();
run('saves', ({ U, check, text, st, seed, shot }) => {
  const full = (p) => p.evaluate(() => { const real = Storage.prototype.setItem; window.__full = true; Storage.prototype.setItem = function (k, v) { if (window.__full && this === localStorage && k === 'protein-app') throw new DOMException('full', 'QuotaExceededError'); return real.call(this, k, v); }; });
  const space = async (p) => { await p.evaluate(() => { window.__full = false; }); await p.getByTestId('save-failed').getByRole('button', { name: 'Try again' }).click(); await p.waitForTimeout(300); };
  const warned = async (p, what) => { await p.waitForTimeout(400); check(`${what}: says it isn’t saved`, await p.getByTestId('save-failed').count() === 1, await text(p)); };
  const kept = async (p, what, ok) => { await space(p); const s = await st(p); check(`${what}: Try again saves it`, ok(s) && await p.getByTestId('save-failed').count() === 0, JSON.stringify(s).slice(0, 300)); await p.reload(); await p.waitForTimeout(500); check(`${what}: still there after a refresh`, ok(await st(p))); };
  return [
    ['add', async (p) => {
      await seed(p); await p.goto(`${U}/add?date=${T}&meal=lunch`); await full(p); await p.getByRole('textbox').first().fill('white rice'); await p.getByTestId('food-plus').first().click(); await warned(p, 'adding a food'); await shot(p, 'warn');
      if (await p.getByTestId('sheet-save').count()) await p.getByTestId('sheet-save').click(); await p.waitForTimeout(300); await kept(p, 'adding a food', (s) => s.entries.length === 1);
    }],
    ['change', async (p) => {
      await seed(p, { entries: [entry()] }); await p.goto(`${U}/history`); await p.getByText('Rice').first().click(); await p.getByTestId('customise-portion').click().catch(() => 0); await full(p);
      const box = p.getByRole('dialog').locator('input[inputmode="decimal"], input[inputmode="numeric"]').first(); await box.fill('3'); await p.getByTestId('sheet-save').click(); await warned(p, 'changing an entry'); const now = await text(p);
      check('changing an entry: the old entry isn’t lost or doubled', (now.match(/Rice/g) || []).length === 1, now); await kept(p, 'changing an entry', (s) => s.entries.length === 1 && s.entries[0].grams !== 200);
    }],
    ['delete', async (p) => {
      await seed(p, { entries: [entry(), entry({ id: 'e2', food: food('Beans') })] }); await p.goto(`${U}/history`); await full(p); await p.getByRole('button', { name: /^(Delete|Remove) .*rice/i }).first().click(); await warned(p, 'deleting'); const before = await st(p);
      check('deleting: what’s saved on the phone is untouched until it can save', before.entries.length === 2); await p.getByRole('button', { name: 'Undo' }).click(); await p.waitForTimeout(300); await kept(p, 'deleting, then Undo', (s) => s.entries.length === 2);
    }],
    ['plate', async (p) => {
      await seed(p); await p.goto(`${U}/meal`); await p.waitForTimeout(500); await p.locator('[data-testid^="dish-"]').first().click(); await p.getByTestId('plate-part').first().waitFor(); const parts = await p.getByTestId('plate-part').count(); await full(p);
      await p.getByTestId('meal-next').click(); const box = p.getByTestId('plate-finish'); await box.waitFor(); await box.getByTestId('meal-field').click(); await p.getByRole('radio', { name: 'Lunch', exact: true }).click(); check('plate: the meal and the day can be chosen', await p.getByTestId('diary-or-plan').count() > 0, await box.innerText()); await p.getByTestId('plate-log').click(); await warned(p, 'plate');
      await kept(p, 'plate', (s) => s.entries.length === parts && s.entries.every((e) => e.meal === 'lunch'));
    }],
    ['planner', async (p) => {
      await seed(p); await p.goto(`${U}/history?view=week`); await p.getByTestId('week-add-workout').click(); await full(p); await p.getByTestId('plan-name').fill('Evening walk'); await p.getByTestId('plan-save').click(); await warned(p, 'planner'); check('planner: the plan stays on screen', /Evening walk/.test(await text(p))); await kept(p, 'planner', (s) => s.scheduledWorkouts.length === 1);
    }],
    ['grocery', async (p) => {
      const now = Date.now(); await seed(p, { groceryLists: [{ id: 'l1', name: 'Weekly shop', createdAt: now, updatedAt: now, source: 'manual', status: 'active', items: [{ id: 'i1', name: 'Rice', qty: 1, unit: 'kg', aisle: 'Pantry & Grains' }] }] }); await p.goto(`${U}/grocery?list=l1`); await full(p); await p.getByTestId('grocery-tick').click(); await warned(p, 'grocery'); check('grocery: the tick stays', await p.getByTestId('grocery-tick').getAttribute('aria-checked') === 'true'); await kept(p, 'grocery', (s) => s.groceryLists[0].items[0].bought === true);
    }],
    ['workout', async (p) => {
      const ex = { key: 'k1', name: 'Squat', muscle: 'Legs', kind: 'strength', sets: [{ weightKg: 40, reps: 8, done: true }] }; await seed(p, { activeWorkout: { id: 'w1', name: 'Leg day', startedAt: Date.now() - 6e5, exercises: [ex] } }); await p.goto(`${U}/workout`); await p.waitForTimeout(400); await full(p); await p.getByLabel('Workout note').fill('Knees felt good'); await warned(p, 'workout'); await kept(p, 'workout', (s) => s.activeWorkout?.note === 'Knees felt good' && s.activeWorkout.exercises[0].sets[0].weightKg === 40);
    }],
    ['favourite', async (p) => {
      await seed(p, { entries: [entry({ foodId: 'custom:q' })], favoriteFoodIds: ['custom:q'], customFoods: [{ id: 'custom:q', name: 'Rice', category: 'My foods', state: 'na', source: 'custom', per100: { kcal: 130, protein: 3, carbs: 28, fat: 0 }, portions: [{ label: '1 bowl', grams: 200 }], createdAt: 1, updatedAt: 1 }] });
      await p.goto(`${U}/my/custom%3Aq`); await p.getByRole('button', { name: 'Remove from favourites' }).click(); await p.waitForTimeout(300); const s = await st(p); check('removing a favourite leaves the diary and the food alone', s.favoriteFoodIds.length === 0 && s.entries.length === 1 && s.customFoods.length === 1);
    }],
    ['interrupted', async (p) => {
      await seed(p); await p.goto(`${U}/history?view=week`); await p.getByTestId('week-add-workout').click(); await p.getByTestId('plan-name').fill('Swim club'); await Promise.all([p.waitForEvent('load'), p.evaluate(() => { document.querySelector('[data-testid="plan-save"]').click(); location.reload(); })]); await p.waitForTimeout(500); check('leaving the second you press Save still keeps it', (await st(p)).scheduledWorkouts.length === 1);
      await seed(p, { entries: [entry()] }); await p.goto(`${U}/history`); await p.getByTestId(`note-${T}|lunch`).click(); await p.getByRole('textbox').last().fill('Shared with a friend'); await p.reload(); await p.waitForTimeout(500); const s = await st(p); check('a meal note typed halfway is kept, and changes no food', s.dayNotes[`${T}|lunch`]?.text === 'Shared with a friend' && s.entries[0].grams === 200, JSON.stringify(s.dayNotes));
    }],
    ['damaged picture', async (p) => {
      await seed(p); await p.addInitScript(() => { window.__noPhotos = false; const real = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (...a) { if (window.__noPhotos) throw new DOMException('full', 'QuotaExceededError'); return real.apply(this, a); }; });
      await p.goto(`${U}/insights`); await p.getByTestId('fold-body').click(); const px = { name: 'me.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') }; const input = p.locator('section', { hasText: 'Progress photos' }).locator('input[type="file"]').last();
      await p.evaluate(() => { window.__noPhotos = true; }); await input.setInputFiles(px); await p.waitForTimeout(500); check('a photo that can’t be stored says so and offers another try', /wasn’t saved/.test(await text(p)) && await p.getByRole('button', { name: 'Try again' }).count() === 1, await text(p)); await p.evaluate(() => { window.__noPhotos = false; }); await p.getByRole('button', { name: 'Try again' }).click(); await p.getByText('Progress photo saved').waitFor(); check('and the same photo then saves', (await st(p)).progressPhotos?.length === 1, JSON.stringify((await st(p)).progressPhotos));
    }],
  ];
}, { at: 3 });
