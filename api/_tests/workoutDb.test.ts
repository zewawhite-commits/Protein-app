/** Runs the workouts route's real SQL against a database: set WORKOUTS_SQL_URL to a Neon-style /sql endpoint (see pipeline/README). */
import { describe, expect, it } from 'vitest';
import { workoutsHandler } from '../_lib/workoutDb';
process.env.DATABASE_URL = 'postgresql://u:p@ep-test-123.us-east-2.aws.neon.tech/db';
const shim: typeof fetch = (_u, init) => fetch(SHIM!, init as RequestInit);
const get = async (qs: string, plus = false) => {
  const r = await workoutsHandler(new Request(`https://x/api/photos?route=workouts&${qs}`), shim, async () => plus);
  return { status: r.status, body: await r.json() as any };
};
const SHIM = process.env.WORKOUTS_SQL_URL;
describe.skipIf(!SHIM)('workouts route against the real 35,000 workouts', () => {
  it('lists with filters', async () => {
    const { status, body } = await get('goal=strength&level=beginner&place=gym&min=20&max=30&kg=80');
    expect(status).toBe(200);
    expect(body.workouts.length).toBe(20);
    for (const w of body.workouts) { expect(w.goal).toBe('strength'); expect(w.place).toBe('gym'); expect(w.duration_minutes).toBeGreaterThanOrEqual(20); expect(w.est_kcal).toBeGreaterThan(0); }
    expect(body.hasMore).toBe(true);
  });
  it('equipment I have', async () => {
    const { body } = await get('have=body%20only&size=40');
    expect(body.workouts.length).toBeGreaterThan(0);
    for (const w of body.workouts) expect(w.equipment.every((e: string) => e === 'body only')).toBe(true);
  });
  it('free only + paging', async () => {
    const a = (await get('free=1&page=1')).body.workouts; const b = (await get('free=1&page=2')).body.workouts;
    expect(a.every((w: any) => !w.is_plus)).toBe(true);
    expect(new Set([...a, ...b].map((w: any) => w.id)).size).toBe(a.length + b.length);
  });
  it('detail: timer adds up, Plus preview', async () => {
    const free = (await get('free=1&level=intermediate')).body.workouts[0];
    const d = (await get(`id=${free.id}`)).body;
    expect(d.locked).toBe(false);
    expect(d.interactive_timeline.reduce((a: number, s: any) => a + s.seconds, 0)).toBe(d.exact_timer_seconds);
    expect(d.exact_timer_seconds).toBe(free.exact_seconds);
    const plusW = (await get('level=expert&page=400&size=40')).body.workouts[0];
    const locked = (await get(`id=${plusW.id}`)).body;
    expect(locked.locked).toBe(true); expect(locked.exercises.length).toBe(2); expect(locked.interactive_timeline).toBeUndefined();
    expect((await get(`id=${plusW.id}`, true)).body.exercises.length).toBe(locked.exercise_count);
  });
  it('exercise search, detail, alternatives', async () => {
    const s = (await get('exercises=1&q=squat')).body.exercises;
    expect(s.length).toBeGreaterThan(5); expect(s[0].name.toLowerCase()).toContain('squat');
    const m = (await get('exercises=1&muscle=hamstrings&equipment=dumbbell&level=beginner')).body.exercises;
    expect(m.every((e: any) => e.primary_muscles.includes('hamstrings') && e.equipment === 'dumbbell' && e.level === 'beginner')).toBe(true);
    const one = (await get(`exercise=${s[0].id}`)).body;
    expect(one.instructions.length).toBeGreaterThan(0); expect(Array.isArray(one.versions)).toBe(true);
    const alt = (await get(`alternatives=${s[0].id}&have=body%20only,dumbbell`)).body;
    expect(alt.alternatives.length).toBeGreaterThan(0);
    expect(alt.alternatives.every((a: any) => ['body only', 'dumbbell', null].includes(a.equipment))).toBe(true);
    expect((await get('id=999999999')).status).toBe(404);
  });
  it('a workout is as hard as its hardest exercise, at every level and place', async () => {
    const order = ['beginner', 'intermediate', 'expert'];
    for (const place of ['home_bodyweight', 'home_equipment', 'gym', 'outdoor']) for (const level of order) for (const page of [1, 9]) {
      const { body } = await get(`level=${level}&place=${place}&size=20&page=${page}`);
      expect(body.workouts.length, `${place} ${level}`).toBe(20);
      for (const w of body.workouts) { expect(w.level).toBe(level); expect(w.place).toBe(place); expect(w.description.startsWith({ beginner: 'Beginner', intermediate: 'Intermediate', expert: 'Advanced' }[level]!), w.description).toBe(true); }
      const d = (await get(`id=${body.workouts[page % 20].id}`, true)).body;
      expect(d.level).toBe(level); expect(d.place).toBe(place);
      for (const e of d.exercises) expect(order.indexOf(e.level), `${d.name}: ${e.name}`).toBeLessThanOrEqual(order.indexOf(level));
    }
  }, 30_000);
  it('"no equipment" never needs a bar', async () => {
    for (const page of [1, 5, 20]) for (const w of (await get(`place=home_bodyweight&size=20&page=${page}`)).body.workouts) {
      expect(w.equipment).toEqual([]); expect(w.name).not.toMatch(/pull-?up|chin-?up|inverted row|^.*: dips/i);
    }
    const bar = (await get('q=pullups&place=home_equipment')).body.workouts;
    expect(bar.length).toBeGreaterThan(0);
    for (const w of bar) { expect(w.equipment).toContain('pull-up bar'); expect(w.description).not.toContain('no equipment'); }
  });
  it('exercise filters and swaps use the right level and kit', async () => {
    const p = (await get('exercises=1&q=pullups&originals=1')).body.exercises[0];
    expect([p.level, p.equipment]).toEqual(['expert', 'pull-up bar']);
    expect((await get('exercises=1&q=pullups&level=beginner&originals=1')).body.exercises.map((e: any) => e.name)).not.toContain('Pullups');
    expect((await get('exercises=1&equipment=pull-up%20bar&size=50')).body.exercises.length).toBeGreaterThan(10);
    const alt = (await get(`alternatives=${p.id}&have=body%20only`)).body.alternatives;
    expect(alt.every((a: any) => a.equipment !== 'pull-up bar')).toBe(true);
  });
});
