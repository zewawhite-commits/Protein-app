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
    const plusW = (await get('level=expert')).body.workouts[0];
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
});
