/**
 * The workout library in Neon (pipeline/workout_schema.sql, loaded by pipeline/etl_workouts_40k.py):
 * 5,000 exercises and 35,000 workouts. Served at /api/workouts (vercel.json rewrite to api/photos).
 *
 *   GET /api/workouts?goal=strength&level=beginner&place=gym&min=20&max=40&page=1   → { workouts, hasMore }
 *   GET /api/workouts?id=123&kg=70        → one workout: exercises, exact timer and timeline (Plus: 2-exercise preview for Free)
 *   GET /api/workouts?exercises=1&q=squat&muscle=quadriceps&equipment=dumbbell     → { exercises, hasMore }
 *   GET /api/workouts?exercise=45         → one exercise with every step (Plus exercises: first step only for Free)
 *   GET /api/workouts?alternatives=45&have=dumbbell,body%20only                    → similar moves for the same muscles
 *
 * Free or Plus is decided here on the server from the caller's account and pass, never trusted from the app.
 */
import { foodDb, searchKey, type Query } from './foodDb.js';
import { timeline, type TimelineRow } from '../../src/lib/workoutTimeline.js';

export const GOALS = ['strength', 'muscle', 'fat_loss', 'endurance', 'hiit', 'mobility'] as const;
export const LEVELS = ['beginner', 'intermediate', 'expert'] as const;
export const PLACES = ['home_bodyweight', 'home_equipment', 'gym', 'outdoor'] as const;
export const FOCI = ['full_body', 'upper', 'lower', 'push', 'pull', 'core'] as const;
export const CATEGORIES = ['strength', 'powerlifting', 'olympic weightlifting', 'strongman', 'plyometrics', 'stretching', 'cardio'] as const;
export const PREVIEW = 2;

const EX = `e.id, e.slug, e.name, e.variation, e.category, e.equipment, e.mechanic, e.force, e.level::text AS level, e.primary_muscles,
  e.secondary_muscles, e.tempo, e.tracking::text AS tracking, e.met::float AS met, e.default_sets, e.default_reps, e.default_seconds,
  e.default_rest_seconds, e.visual_tag, e.photo_urls, e.image_url, e.image_license, e.is_plus`;
const WK = `w.id, w.slug, w.name, w.description, w.goal::text AS goal, w.level::text AS level, w.place::text AS place, w.focus,
  w.duration_minutes, w.exact_seconds, w.active_seconds, w.equipment, w.tags, w.kcal_per_kg::float AS kcal_per_kg, w.is_plus`;

export interface ExerciseCard {
  id: number; slug: string; name: string; variation: string | null; category: string; equipment: string | null; mechanic: string | null;
  force: string | null; level: string; primary_muscles: string[]; secondary_muscles: string[]; tempo: string | null; tracking: string;
  met: number; default_sets: number; default_reps: number | null; default_seconds: number | null; default_rest_seconds: number;
  visual_tag: string; photo_urls: string[]; image_url: string | null; image_license: string | null; is_plus: boolean;
}
export interface WorkoutCard {
  id: number; slug: string; name: string; description: string; goal: string; level: string; place: string; focus: string;
  duration_minutes: number; exact_seconds: number; active_seconds: number; equipment: string[]; tags: string[]; is_plus: boolean; est_kcal: number;
}
export interface WorkoutRow extends ExerciseCard, TimelineRow { block: string; row_tempo: string | null; instructions?: string[] }

/** Rows as JSON objects (Neon's HTTP endpoint returns text; one JSON column keeps arrays and numbers intact). */
async function rows<T>(run: Query, sql: string, params: unknown[]): Promise<T[]> {
  const out = await run(`SELECT row_to_json(x)::text AS j FROM (${sql}) x`, params);
  return out.map((r) => JSON.parse(r.j ?? 'null') as T).filter(Boolean);
}
const pick = <T extends string>(v: string | null, list: readonly T[]): T | null => (v && (list as readonly string[]).includes(v) ? v as T : null);
const int = (v: string | null, lo: number, hi: number, d: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, n)) : d; };
const kgOf = (v: string | null) => { const n = Number(v); return Number.isFinite(n) && n > 20 && n < 400 ? n : 70; };

export async function listWorkouts(p: URLSearchParams, run: Query): Promise<{ workouts: WorkoutCard[]; hasMore: boolean }> {
  const params: unknown[] = [];
  const add = (v: unknown) => { params.push(v); return `$${params.length}`; };
  const where = [`w.duration_minutes BETWEEN ${add(int(p.get('min'), 5, 120, 5))} AND ${add(int(p.get('max'), 5, 120, 120))}`];
  const goal = pick(p.get('goal'), GOALS); if (goal) where.push(`w.goal = ${add(goal)}::workout_goal`);
  const level = pick(p.get('level'), LEVELS); if (level) where.push(`w.level = ${add(level)}::exercise_level`);
  const place = pick(p.get('place'), PLACES); if (place) where.push(`w.place = ${add(place)}::workout_place`);
  const focus = pick(p.get('focus'), FOCI); if (focus) where.push(`w.focus = ${add(focus)}`);
  // "have": the equipment someone has; only workouts that need nothing else.
  const have = (p.get('have') ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).slice(0, 20);
  if (have.length) where.push(`w.equipment <@ ${add(have)}::text[]`);
  if (p.get('free') === '1') where.push('NOT w.is_plus');
  const q = searchKey(p.get('q') ?? '').slice(0, 60);
  for (const word of q.split(' ').filter((x) => x.length > 2).slice(0, 4)) where.push(`lower(w.name || ' ' || w.description) LIKE ${add(`%${word}%`)}`);
  const page = int(p.get('page'), 1, 500, 1);
  const size = int(p.get('size'), 5, 40, 20);
  const kg = kgOf(p.get('kg'));
  const list = await rows<WorkoutCard & { kcal_per_kg: number }>(run, `SELECT ${WK} FROM workouts w WHERE ${where.join(' AND ')}
    ORDER BY w.is_plus, w.duration_minutes, w.id LIMIT ${add(size + 1)} OFFSET ${add((page - 1) * size)}`, params);
  const workouts = list.slice(0, size).map(({ kcal_per_kg, ...w }) => ({ ...w, est_kcal: Math.round(kcal_per_kg * kg) }));
  return { workouts, hasMore: list.length > size };
}

export async function workoutById(id: number, plus: boolean, kg: number, run: Query) {
  const [w] = await rows<WorkoutCard & { kcal_per_kg: number }>(run, `SELECT ${WK} FROM workouts w WHERE w.id = $1`, [id]);
  if (!w) return null;
  const list = await rows<WorkoutRow>(run, `SELECT we.position, we.group_no, we.block, we.exercise_id, we.sets, we.reps, we.work_seconds,
    we.rest_seconds, we.transition_seconds, we.tempo AS row_tempo, ${EX}, e.instructions FROM workout_exercises we
    JOIN exercises e ON e.id = we.exercise_id WHERE we.workout_id = $1 ORDER BY we.position`, [id]);
  const steps = timeline(list);
  const { kcal_per_kg, ...card } = w;
  const base = { ...card, est_kcal: Math.round(kcal_per_kg * kg), exact_timer_seconds: steps.reduce((a, s) => a + s.seconds, 0), exercise_count: list.length };
  if (w.is_plus && !plus) {
    return { ...base, locked: true, exercises: list.slice(0, PREVIEW).map(({ instructions: _i, ...r }) => r),
      message: 'This workout comes with Plus. Upgrade to see every exercise and use the timer.' };
  }
  const names = new Map(list.map((r) => [r.position, r.name]));
  return { ...base, locked: false, exercises: list, interactive_timeline: steps.map((s) => (s.type === 'work' ? { ...s, name: names.get(s.position) } : s)) };
}

export async function searchExercises(p: URLSearchParams, run: Query): Promise<{ exercises: ExerciseCard[]; hasMore: boolean }> {
  const params: unknown[] = [];
  const add = (v: unknown) => { params.push(v); return `$${params.length}`; };
  const where: string[] = [];
  const q = searchKey(p.get('q') ?? '').slice(0, 80);
  let order = '';
  if (q) {
    const like = add(`${q}%`); const any = add(`%${q}%`); const qq = add(q);
    where.push(`(e.search_name LIKE ${any} OR ${qq} <% e.search_name)`);
    order = `(e.search_name = ${qq}) DESC, (e.search_name LIKE ${like}) DESC, word_similarity(${qq}, e.search_name) DESC,`;
  }
  const muscle = (p.get('muscle') ?? '').toLowerCase().slice(0, 40);
  if (muscle) where.push(`${add(muscle)} = ANY(e.primary_muscles)`);
  const equipment = (p.get('equipment') ?? '').toLowerCase().slice(0, 40);
  if (equipment) where.push(`e.equipment = ${add(equipment)}`);
  const cat = pick(p.get('category'), CATEGORIES); if (cat) where.push(`e.category = ${add(cat)}`);
  const level = pick(p.get('level'), LEVELS); if (level) where.push(`e.level <= ${add(level)}::exercise_level`);
  if (p.get('originals') === '1') where.push('e.variation IS NULL');
  if (p.get('free') === '1') where.push('NOT e.is_plus');
  const page = int(p.get('page'), 1, 250, 1);
  const size = int(p.get('size'), 5, 50, 25);
  const list = await rows<ExerciseCard>(run, `SELECT ${EX} FROM exercises e ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY ${order} (e.variation IS NOT NULL), e.is_plus, length(e.name), e.id LIMIT ${add(size + 1)} OFFSET ${add((page - 1) * size)}`, params);
  return { exercises: list.slice(0, size), hasMore: list.length > size };
}

export async function exerciseById(id: number, plus: boolean, run: Query) {
  const [e] = await rows<ExerciseCard & { instructions: string[]; met_source: string; base_id: string | null }>(run,
    `SELECT ${EX}, e.instructions, e.met_source, e.base_id FROM exercises e WHERE e.id = $1`, [id]);
  if (!e) return null;
  // The other versions of the same movement (tempo, grip, stance, intervals…), shown under the main exercise.
  const versions = await rows<Pick<ExerciseCard, 'id' | 'name' | 'variation' | 'is_plus' | 'tracking'>>(run,
    `SELECT e.id, e.name, e.variation, e.is_plus, e.tracking::text AS tracking FROM exercises e WHERE e.visual_tag = $1 AND e.id <> $2 ORDER BY e.variation NULLS FIRST, e.id LIMIT 30`, [e.visual_tag, id]);
  if (e.is_plus && !plus) return { ...e, instructions: e.instructions.slice(0, 1), versions, locked: true, message: 'This exercise comes with Plus. Upgrade to see every step.' };
  return { ...e, versions, locked: false };
}

/** Moves for the same main muscles and the same kind of movement, with what someone has: for swapping. */
export async function alternatives(id: number, have: string[], run: Query) {
  const [e] = await rows<ExerciseCard>(run, `SELECT ${EX} FROM exercises e WHERE e.id = $1`, [id]);
  if (!e) return null;
  const kinds = e.category === 'stretching' ? ['stretching'] : e.category === 'cardio' ? ['cardio'] : CATEGORIES.filter((c) => c !== 'stretching' && c !== 'cardio');
  const params: unknown[] = [e.primary_muscles, e.id, kinds, e.mechanic, e.level];
  let kit = '';
  if (have.length) { params.push(have); kit = `AND coalesce(e.equipment, 'body only') = ANY($6)`; }
  const list = await rows<ExerciseCard>(run, `SELECT ${EX} FROM exercises e WHERE e.primary_muscles && $1 AND e.id <> $2 AND e.variation IS NULL
    AND e.category = ANY($3) ${kit} ORDER BY (e.mechanic IS NOT DISTINCT FROM $4::text) DESC, (e.level = $5::exercise_level) DESC, e.is_plus, e.id LIMIT 12`, params);
  return { exercise: e, alternatives: list };
}

const reply = (body: unknown, status = 200, cache = 'public, s-maxage=3600, stale-while-revalidate=86400') =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': cache } });

/** Plus for this caller (paid pass, trial, invite reward or admin), checked on the server. */
async function hasPlus(request: Request): Promise<boolean> {
  if (!request.headers.get('x-user-token')) return false;
  try {
    const { whoIs, isAdmin } = await import('./quota.js');
    const who = await whoIs(request);
    return !!who.user && (who.tier !== 'free' || isAdmin(who.user.email));
  } catch { return false; }
}

export async function workoutsHandler(request: Request, f: typeof fetch = fetch, plusCheck = hasPlus): Promise<Response> {
  const p = new URL(request.url).searchParams;
  const run = foodDb(f);
  if (!run) return reply({ error: 'Workouts are not connected yet.' }, 503, 'no-store');
  try {
    const id = int(p.get('id'), 0, 1e9, 0);
    if (id) {
      const plus = await plusCheck(request);
      const w = await workoutById(id, plus, kgOf(p.get('kg')), run);
      return w ? reply(w, 200, 'private, no-store') : reply({ error: 'Workout not found.' }, 404);
    }
    const ex = int(p.get('exercise'), 0, 1e9, 0);
    if (ex) {
      const e = await exerciseById(ex, await plusCheck(request), run);
      return e ? reply(e, 200, 'private, no-store') : reply({ error: 'Exercise not found.' }, 404);
    }
    const alt = int(p.get('alternatives'), 0, 1e9, 0);
    if (alt) {
      const have = (p.get('have') ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).slice(0, 20);
      const a = await alternatives(alt, have, run);
      return a ? reply(a) : reply({ error: 'Exercise not found.' }, 404);
    }
    if (p.get('exercises')) return reply(await searchExercises(p, run));
    return reply(await listWorkouts(p, run));
  } catch {
    return reply({ error: 'Workouts are busy. Try again in a moment.' }, 503, 'no-store');
  }
}
