/* Workouts: numbers are saved exactly as typed, in the person's own units, and finished workouts can be corrected. */
const { run, U, key } = require('./kit.cjs');
const live = (o = {}) => ({ name: 'Gym', startedAt: Date.now() - 6e5, pausedMs: 0, rest: 60, exercises: [{ key: 'k', name: 'Goblet squat', muscle: 'Legs', kind: 'strength', sets: [{ done: false }, { done: false }] }, { key: 'r', name: 'Running', muscle: '', kind: 'cardio', sets: [] }], ...o });
const log = { id: 'l1', date: key(-1), name: 'Leg day', startedAt: Date.now() - 864e5, minutes: 40, createdAt: 1, exercises: [{ key: 'a', name: 'Goblet squat', muscle: 'Legs', kind: 'strength', sets: [{ done: true, weightKg: 60, reps: 8 }, { done: true, weightKg: 62.5, reps: 7 }] }] };
const line = { id: 'x1', date: key(-1), type: 'weights', intensity: 'medium', minutes: 40, kcal: 200, note: 'Leg day', detail: { name: 'Goblet squat', sets: 2, reps: 8, weightKg: 60 } };
run('workout-log', ({ check, seed, st, text, shot }) => [
  ['decimals', async (p) => {
    await seed(p, { activeWorkout: live() }); await p.goto(`${U}/workout`);
    await p.getByLabel('Set 1 kg').click(); await p.keyboard.type('22.5'); await p.getByLabel('Set 2 kg').click(); await p.keyboard.type('7,25');
    await p.getByLabel('Running distance').click(); await p.keyboard.type('5.25'); await p.waitForTimeout(400);
    const w = (await st(p)).activeWorkout; check('22.5 stays 22.5', w.exercises[0].sets[0].weightKg === 22.5, JSON.stringify(w.exercises[0].sets)); check('a comma works: 7,25', w.exercises[0].sets[1].weightKg === 7.25, JSON.stringify(w.exercises[0].sets)); check('5.25 km', w.exercises[1].km === 5.25, w.exercises[1].km);
    await p.getByLabel('Set 1 kg').fill(''); await p.waitForTimeout(200); check('a box can be emptied', (await st(p)).activeWorkout.exercises[0].sets[0].weightKg == null);
  }],
  ['pounds', async (p) => {
    await seed(p, { activeWorkout: live(), workoutLogs: [log], settings: { bodyUnit: 'lb' } }); await p.goto(`${U}/workout`);
    await p.getByLabel('Set 1 lb').click(); await p.keyboard.type('135'); await p.getByLabel('Running distance').click(); await p.keyboard.type('3.1'); await p.getByLabel('Running minutes').fill('30'); await p.waitForTimeout(400);
    const w = (await st(p)).activeWorkout; check('135 lb is saved as 61.2 kg', Math.abs(w.exercises[0].sets[0].weightKg - 61.235) < 0.01, w.exercises[0].sets[0].weightKg); check('3.1 miles is saved as 4.99 km', Math.abs(w.exercises[1].km - 4.989) < 0.01, w.exercises[1].km);
    const t = await text(p); check('the page speaks pounds and miles', /\bLB\b/i.test(t) && /Distance \(mi\)/i.test(t) && /\/mi/.test(t) && !/\bkg\b/i.test(t), t.match(/.{0,40}\bkg\b.{0,40}/i)?.[0] ?? t); await shot(p, 'pounds');
  }],
  ['tick', async (p) => {
    await seed(p, { activeWorkout: live(), workoutLogs: [log] }); await p.goto(`${U}/workout`); await p.getByLabel('Set 1 done').click(); await p.getByLabel('Set 2 reps').fill('9'); await p.getByLabel('Set 2 done').click(); await p.waitForTimeout(400);
    const s = (await st(p)).activeWorkout.exercises[0].sets; check('ticking an empty set saves last time’s numbers', s[0].done && s[0].weightKg === 60 && s[0].reps === 8, JSON.stringify(s)); check('what was typed is kept', s[1].reps === 9 && s[1].weightKg === 62.5, JSON.stringify(s));
  }],
  ['edit', async (p) => {
    await seed(p, { workoutLogs: [log], exercises: [line] }); await p.goto(`${U}/workout`); await p.getByText('Leg day').first().click(); await p.getByTestId('edit-workout').click();
    await p.getByLabel('Goblet squat set 1 kg').fill('72.5'); await p.getByTestId('edit-log').getByLabel('Minutes').fill('50'); await shot(p, 'edit'); await p.getByTestId('save-log').click(); await p.waitForTimeout(500);
    const s = await st(p); check('the set is corrected', s.workoutLogs[0].exercises[0].sets[0].weightKg === 72.5 && s.workoutLogs[0].minutes === 50, JSON.stringify(s.workoutLogs[0]));
    check('the Diary follows, without a second copy', s.exercises.length === 1 && s.exercises[0].minutes === 50 && s.exercises[0].detail.weightKg === 72.5, JSON.stringify(s.exercises)); check('the record follows', /72\.5 kg × 8/.test(await text(p)), await text(p));
    p.on('dialog', (d) => d.accept()); await p.getByRole('button', { name: 'Delete', exact: true }).click(); await p.waitForTimeout(400); const e = await st(p); check('deleting takes it off the Diary too', !e.workoutLogs.length && !e.exercises.length, JSON.stringify(e.exercises));
  }],
  ['avoid', async (p) => {
    await seed(p, { activeWorkout: live() }); await p.goto(`${U}/workout`); await p.getByRole('button', { name: 'This hurts' }).first().click(); await p.getByTestId('hurt-avoid').click(); await p.waitForTimeout(400);
    const s = await st(p); check('it is skipped and never suggested again', s.activeWorkout.exercises[0].skipped && s.settings.avoidExercises?.[0] === 'Goblet squat', JSON.stringify(s.settings.avoidExercises));
    await p.getByRole('button', { name: /Goblet squat/ }).first().click(); await p.getByTestId('avoid-exercise').click(); await p.waitForTimeout(300); check('and can be allowed again', !(await st(p)).settings.avoidExercises?.length);
  }],
  ['nutrients reset', async (p) => {
    await seed(p, { settings: { priorityNutrients: ['zinc', 'iron'], homeNutrients: ['zinc', 'iron'] } }); await p.goto(`${U}/nutrients`); const b = p.getByTestId('nutrients-reset'); await b.click(); await p.waitForTimeout(300);
    check('Home goes back to protein, carbs, iron and fibre', (await st(p)).settings.homeNutrients.join() === 'protein,carbs,iron,fiber', JSON.stringify((await st(p)).settings.homeNutrients)); check('and the button goes away', !(await b.isVisible()));
  }],
  ['pantry', async (p) => {
    await seed(p, { pantry: [{ id: 'a', name: 'Rice', updatedAt: 1, qty: 500, unit: 'g' }, { id: 'b', name: 'Milk', updatedAt: 1 }] }); await p.goto(`${U}/grocery?pantry=1`); await p.getByLabel('Use-by date for Milk').fill(key(1)); await p.waitForTimeout(300);
    const t = await p.getByTestId('pantry').innerText(); check('the food to use first is on top, with its day', /Milk[\s\S]*Use by tomorrow[\s\S]*Rice[\s\S]*500 g/.test(t), t); await shot(p, 'pantry');
    await p.getByLabel('Remove Milk from pantry').click(); await p.getByRole('button', { name: 'Undo' }).click(); await p.waitForTimeout(300); check('removing can be undone', (await st(p)).pantry.length === 2);
  }],
  ['fewer words', async (p) => {
    await p.route('**/api/foods?*', (r) => { const q = new URL(r.request().url()).searchParams.get('q'); return r.fulfill({ json: { hasMore: false, unavailable: [], foods: q === 'magerquark' ? [{ id: 'off:1', source: 'off', kind: 'branded', name: 'Magerquark', brand: 'Milram', per100: { kcal: 67, protein: 12, carbs: 4, fat: 0.2 }, portions: [] }] : [] } }); });
    await seed(p, {}); await p.goto(`${U}/add?q=rewe%20magerquark`); await p.getByTestId('near-words').waitFor(); const t = await text(p); check('an unknown shop in the search still finds the food, and says so', /Nothing matches every word\. Here’s magerquark\.[\s\S]*Magerquark/.test(t), t.slice(0, 300)); await shot(p, 'near');
  }],
  ['late gaps', async (p) => {
    const day = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    await seed(p, { weights: [24, 20, 16, 12, 8, 4, 0].map((n, i) => ({ date: day(n), kg: 80 + (i % 2 ? 0.3 : -0.3) })), profile: { goalWeightKg: 70 } });
    await p.goto(`${U}/insights`); const s = p.getByTestId('steady-weight'); await s.scrollIntoViewIfNeeded(); await s.locator('summary').click(); check('a stalled weight is explained kindly', /Steady for about 3 weeks[\s\S]*isn’t failure/.test(await s.innerText())); await shot(p, 'steady');
    await p.goto(`${U}/settings#notifications`); const q = p.getByTestId('quiet-hours'); await q.scrollIntoViewIfNeeded(); await q.getByRole('switch').click(); await q.getByLabel('Quiet hours to').fill('06:30'); await p.waitForTimeout(400);
    const r = (await st(p)).settings.reminders?.quiet; check('quiet hours are kept with the phone’s own time zone', r?.from === '22:00' && r?.to === '06:30' && !!r?.tz, JSON.stringify(r)); await shot(p, 'quiet');
  }],
  ['ask exercise', async (p) => {
    let sent = ''; await p.route('**/api/feedback', (r) => { sent = r.request().postData(); return r.fulfill({ json: { ok: true } }); });
    await seed(p, { activeWorkout: live() }); await p.route('**/api/workouts?*', (r) => r.fulfill({ json: { exercises: [], hasMore: false } })); await p.goto(`${U}/train?tab=exercises`); await p.getByPlaceholder('Search exercises').fill('zercher carry thing'); await p.getByTestId('ask-exercise').click(); await p.waitForTimeout(300);
    check('a missing exercise can be asked for', /Missing exercise: zercher carry thing/.test(sent), sent);
  }],
], { at: 3 });
