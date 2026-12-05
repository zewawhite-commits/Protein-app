"""
Nutivili workouts API (FastAPI router, added to main.py's app).

  GET  /api/search-exercises?q=squat&muscle=quadriceps&equipment=barbell&category=strength&level=beginner&limit=25
  GET  /api/exercise/{id}
  GET  /api/workouts?goal=strength&level=beginner&place=gym&min_minutes=20&max_minutes=45&focus=lower&weight_kg=70
  GET  /api/workout/{id}?weight_kg=70
       Every exercise with sets, reps, timings and how-to, exact_timer_seconds (every set, rest and change-over added up)
       and interactive_timeline: the workout step by step, each step 'work', 'set_rest' or 'transition_rest' with its
       seconds and the second it starts at. Free users opening a Plus workout get a preview of the first 2 exercises.
  POST /api/workout/{id}/start                     {"body_weight_kg": 70}            (signed in)
  POST /api/workout-session/{session_id}/log-set   {"exercise_id": 1, "set_no": 1, "reps": 10, "weight_kg": 40}
  POST /api/workout-session/{session_id}/complete  {"body_weight_kg": 70}
       Calories, ACSM: kcal = MET x 3.5 x body weight (kg) / 200 x active minutes, added up per exercise. Active minutes
       come from the sets logged (their seconds, or reps x seconds per rep); with nothing logged, the planned work.

Same sign-in and Plus headers as the rest of the API: x-user-token and Authorization: Bearer <Plus pass>.
main.py calls setup(get_pool, caller) once, so this file never imports main.py.
"""
from __future__ import annotations

import re
from typing import Any, Awaitable, Callable, Literal

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, Field

from common import normalize
from etl_workouts_40k import kcal, rep_seconds, timeline

router = APIRouter()
_get_pool: Callable[[], Any] | None = None
_caller: Callable[[Request], Awaitable[tuple[dict | None, bool]]] | None = None

Goal = Literal['strength', 'muscle', 'fat_loss', 'endurance', 'hiit', 'mobility']
Level = Literal['beginner', 'intermediate', 'expert']
Place = Literal['home_bodyweight', 'home_equipment', 'gym', 'outdoor']
Focus = Literal['full_body', 'upper', 'lower', 'push', 'pull', 'core']
Category = Literal['strength', 'powerlifting', 'olympic weightlifting', 'strongman', 'plyometrics', 'stretching', 'cardio']
PREVIEW = 2  # exercises a Free user sees of a Plus workout

EX_FIELDS = ('e.id, e.slug, e.name, e.variation, e.category, e.equipment, e.mechanic, e.force, e.level::text AS level, e.primary_muscles, '
             'e.secondary_muscles, e.tempo, e.tracking::text AS tracking, e.met::float AS met, e.default_sets, e.default_reps, '
             'e.default_seconds, e.default_rest_seconds, e.visual_tag, e.photo_urls, e.image_url, e.image_license, e.is_plus')
W_FIELDS = ('w.id, w.slug, w.name, w.description, w.goal::text AS goal, w.level::text AS level, w.place::text AS place, w.focus, '
            'w.duration_minutes, w.exact_seconds, w.active_seconds, w.equipment, w.tags, w.kcal_per_kg::float AS kcal_per_kg, w.is_plus')


def setup(get_pool: Callable[[], Any], caller: Callable[[Request], Awaitable[tuple[dict | None, bool]]]):
    global _get_pool, _caller
    _get_pool, _caller = get_pool, caller


def pool():
    p = _get_pool() if _get_pool else None
    if p is None:
        raise HTTPException(503, 'The workout database is not ready.')
    return p


async def who(request: Request) -> tuple[dict | None, bool]:
    return await _caller(request) if _caller else (None, False)


async def signed_in(request: Request) -> tuple[dict, bool]:
    user, plus = await who(request)
    if not user or not user.get('id'):
        raise HTTPException(401, 'Sign in to start and save workouts.')
    return user, plus


def _like(q: str) -> str:
    return q.replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_') + '%'


# ======================================================================== exercises

@router.get('/api/search-exercises')
async def search_exercises(request: Request, q: str = Query('', max_length=100), muscle: str | None = Query(None, max_length=40),
                           equipment: str | None = Query(None, max_length=40), category: Category | None = None, level: Level | None = None,
                           originals_only: bool = False, limit: int = Query(25, ge=1, le=100), offset: int = Query(0, ge=0, le=10000)) -> dict[str, Any]:
    _, plus = await who(request)
    where, args = [], {'lim': limit + 1, 'off': offset}
    qn = normalize(q)
    if qn:
        where.append('(e.search_name LIKE %(like)s OR %(q)s <%% e.search_name)')
        args.update(q=qn, like=_like(qn))
    if muscle:
        where.append('%(muscle)s = ANY(e.primary_muscles)')
        args['muscle'] = muscle.lower()
    if equipment:
        where.append('e.equipment = %(eq)s')
        args['eq'] = equipment.lower()
    if category:
        where.append('e.category = %(cat)s')
        args['cat'] = category
    if level:
        where.append("e.level <= %(lv)s::exercise_level")
        args['lv'] = level
    if originals_only:
        where.append('e.variation IS NULL')
    score = ('(CASE WHEN e.search_name = %(q)s THEN 100 ELSE 0 END + CASE WHEN e.search_name LIKE %(like)s THEN 40 ELSE 0 END '
             '+ 25 * word_similarity(%(q)s, e.search_name)) DESC,' if qn else '')
    sql = (f"SELECT {EX_FIELDS} FROM exercises e {'WHERE ' + ' AND '.join(where) if where else ''} "
           f"ORDER BY {score} (e.variation IS NOT NULL), e.is_plus, length(e.name), e.id LIMIT %(lim)s OFFSET %(off)s")
    async with pool().connection() as conn:
        async with conn.transaction():
            await conn.execute('SET LOCAL pg_trgm.word_similarity_threshold = 0.45')
            rows = await (await conn.execute(sql, args)).fetchall()
    more = len(rows) > limit
    return {'query': q, 'results': [{**r, 'locked': r['is_plus'] and not plus} for r in rows[:limit]], 'has_more': more}


@router.get('/api/exercise/{exercise_id}')
async def exercise(exercise_id: int, request: Request) -> dict[str, Any]:
    async with pool().connection() as conn:
        row = await (await conn.execute(f'SELECT {EX_FIELDS}, e.instructions, e.met_source FROM exercises e WHERE e.id = %s', (exercise_id,))).fetchone()
    if not row:
        raise HTTPException(404, 'Exercise not found.')
    _, plus = await who(request)
    if row['is_plus'] and not plus:
        return {**row, 'instructions': row['instructions'][:1], 'locked': True,
                'message': 'This exercise comes with Plus. Upgrade to see every step.'}
    return {**row, 'locked': False}


# ======================================================================== workouts

@router.get('/api/workouts')
async def workouts(request: Request, goal: Goal | None = None, level: Level | None = None, place: Place | None = None, focus: Focus | None = None,
                   min_minutes: int = Query(5, ge=5, le=120), max_minutes: int = Query(120, ge=5, le=120),
                   equipment: str | None = Query(None, max_length=40, description='only workouts that use this (or nothing)'),
                   free_only: bool = False, weight_kg: float = Query(70, gt=20, lt=400),
                   limit: int = Query(20, ge=1, le=50), offset: int = Query(0, ge=0, le=50000)) -> dict[str, Any]:
    _, plus = await who(request)
    where = ['w.duration_minutes BETWEEN %(lo)s AND %(hi)s']
    args: dict[str, Any] = {'lo': min_minutes, 'hi': max_minutes, 'lim': limit + 1, 'off': offset}
    for k, v in (('goal', goal), ('level', level), ('place', place), ('focus', focus)):
        if v:
            where.append(f'w.{k} = %({k})s' + {'goal': '::workout_goal', 'level': '::exercise_level', 'place': '::workout_place'}.get(k, ''))
            args[k] = v
    if equipment:
        where.append('w.equipment <@ ARRAY[%(eq)s]::text[]')
        args['eq'] = equipment.lower()
    if free_only:
        where.append('NOT w.is_plus')
    sql = (f"SELECT {W_FIELDS} FROM workouts w WHERE {' AND '.join(where)} "
           f"ORDER BY w.is_plus, w.duration_minutes, w.id LIMIT %(lim)s OFFSET %(off)s")
    async with pool().connection() as conn:
        rows = await (await conn.execute(sql, args)).fetchall()
    out = [{**r, 'locked': r['is_plus'] and not plus, 'est_kcal': round(r.pop('kcal_per_kg') * weight_kg)} for r in rows[:limit]]
    return {'results': out, 'has_more': len(rows) > limit}


async def _load(workout_id: int) -> tuple[dict, list[dict]]:
    async with pool().connection() as conn:
        w = await (await conn.execute(f'SELECT {W_FIELDS} FROM workouts w WHERE w.id = %s', (workout_id,))).fetchone()
        if not w:
            raise HTTPException(404, 'Workout not found.')
        rows = await (await conn.execute(
            f'SELECT we.position, we.group_no, we.block, we.exercise_id, we.sets, we.reps, we.work_seconds, we.rest_seconds, '
            f'we.transition_seconds, we.tempo AS row_tempo, {EX_FIELDS}, e.instructions FROM workout_exercises we '
            f'JOIN exercises e ON e.id = we.exercise_id WHERE we.workout_id = %s ORDER BY we.position', (workout_id,))).fetchall()
    return w, rows


def _exercise_out(r: dict, full: bool) -> dict:
    keep = ('position', 'group_no', 'block', 'exercise_id', 'sets', 'reps', 'work_seconds', 'rest_seconds', 'transition_seconds',
            'name', 'variation', 'category', 'equipment', 'level', 'primary_muscles', 'secondary_muscles', 'tracking', 'met',
            'visual_tag', 'photo_urls', 'image_url', 'image_license')
    out = {k: r[k] for k in keep}
    out['tempo'] = r['row_tempo']
    if full:
        out['instructions'] = r['instructions']
    return out


@router.get('/api/workout/{workout_id}')
async def workout(workout_id: int, request: Request, weight_kg: float = Query(70, gt=20, lt=400)) -> dict[str, Any]:
    w, rows = await _load(workout_id)
    _, plus = await who(request)
    exact = sum(s['seconds'] for s in timeline(rows))
    base = {k: v for k, v in w.items() if k != 'kcal_per_kg'} | {
        'exact_timer_seconds': exact, 'est_kcal': round(w['kcal_per_kg'] * weight_kg), 'exercise_count': len(rows)}
    if w['is_plus'] and not plus:
        return base | {'locked': True, 'exercises': [_exercise_out(r, False) for r in rows[:PREVIEW]],
                       'message': 'This workout comes with Plus. Upgrade to see every exercise and use the timer.'}
    names = {r['position']: r['name'] for r in rows}
    steps = [s | ({'name': names[s['position']]} if s['type'] == 'work' else {}) for s in timeline(rows)]
    return base | {'locked': False, 'exercises': [_exercise_out(r, True) for r in rows], 'interactive_timeline': steps}


# ======================================================================== sessions

class StartBody(BaseModel):
    body_weight_kg: float | None = Field(None, gt=20, lt=400)


class SetBody(BaseModel):
    exercise_id: int
    set_no: int = Field(ge=1, le=50)
    reps: int | None = Field(None, ge=0, le=500)
    weight_kg: float | None = Field(None, ge=0, le=1000)
    seconds: int | None = Field(None, ge=0, le=86400)
    distance_m: float | None = Field(None, ge=0, le=1_000_000)
    rpe: float | None = Field(None, ge=1, le=10)


class CompleteBody(BaseModel):
    body_weight_kg: float | None = Field(None, gt=20, lt=400)


UUID_RE = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')


@router.post('/api/workout/{workout_id}/start')
async def start(workout_id: int, request: Request, body: StartBody | None = None) -> dict[str, Any]:
    user, plus = await signed_in(request)
    w, rows = await _load(workout_id)
    if w['is_plus'] and not plus:
        raise HTTPException(403, 'This workout comes with Plus.')
    async with pool().connection() as conn:
        sid = (await (await conn.execute('INSERT INTO workout_sessions (user_id, workout_id, body_weight_kg) VALUES (%s, %s, %s) RETURNING id::text AS id',
                                         (user['id'], workout_id, body.body_weight_kg if body else None))).fetchone())['id']
    steps = timeline(rows)
    return {'session_id': sid, 'workout_id': workout_id, 'exact_timer_seconds': sum(s['seconds'] for s in steps), 'interactive_timeline': steps}


async def _session(sid: str, user: dict) -> dict:
    if not UUID_RE.match(sid):
        raise HTTPException(404, 'Workout session not found.')
    async with pool().connection() as conn:
        s = await (await conn.execute('SELECT id::text AS id, user_id, workout_id, completed_at, body_weight_kg::float AS body_weight_kg '
                                      'FROM workout_sessions WHERE id = %s', (sid,))).fetchone()
    if not s or s['user_id'] != user['id']:
        raise HTTPException(404, 'Workout session not found.')
    return s


@router.post('/api/workout-session/{session_id}/log-set')
async def log_set(session_id: str, body: SetBody, request: Request) -> dict[str, Any]:
    user, _ = await signed_in(request)
    s = await _session(session_id, user)
    if s['completed_at']:
        raise HTTPException(409, 'This workout is already finished.')
    async with pool().connection() as conn:
        if s['workout_id']:
            ok = await (await conn.execute('SELECT 1 FROM workout_exercises WHERE workout_id = %s AND exercise_id = %s LIMIT 1',
                                           (s['workout_id'], body.exercise_id))).fetchone()
            if not ok:
                raise HTTPException(422, 'That exercise is not in this workout.')
        await conn.execute(
            'INSERT INTO workout_set_logs (session_id, exercise_id, set_no, reps, weight_kg, seconds, distance_m, rpe) '
            'VALUES (%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (session_id, exercise_id, set_no) DO UPDATE SET reps = EXCLUDED.reps, '
            'weight_kg = EXCLUDED.weight_kg, seconds = EXCLUDED.seconds, distance_m = EXCLUDED.distance_m, rpe = EXCLUDED.rpe, logged_at = now()',
            (session_id, body.exercise_id, body.set_no, body.reps, body.weight_kg, body.seconds, body.distance_m, body.rpe))
        n = (await (await conn.execute('SELECT count(*) AS n FROM workout_set_logs WHERE session_id = %s', (session_id,))).fetchone())['n']
    return {'ok': True, 'sets_logged': n}


def burn(planned: list[dict], logs: list[dict], weight_kg: float) -> dict[str, Any]:
    """Active minutes and kcal per exercise. Logged sets count their seconds (or reps x seconds per rep, or the planned
    time for that set); with nothing logged, the workout counts as done as planned."""
    by_ex: dict[int, dict] = {}
    for r in planned:
        by_ex.setdefault(r['exercise_id'], {'exercise_id': r['exercise_id'], 'name': r['name'], 'met': r['met'],
                                            'per_rep': rep_seconds(r.get('row_tempo') or r.get('tempo')), 'set_seconds': r['work_seconds'],
                                            'planned_seconds': 0, 'seconds': 0})
        by_ex[r['exercise_id']]['planned_seconds'] += r['work_seconds'] * r['sets']
    if logs:
        for lg in logs:
            e = by_ex.get(lg['exercise_id'])
            if not e:
                continue
            e['seconds'] += lg['seconds'] if lg.get('seconds') is not None else (lg['reps'] * e['per_rep'] if lg.get('reps') is not None else e['set_seconds'])
    else:
        for e in by_ex.values():
            e['seconds'] = e['planned_seconds']
    items = []
    for e in by_ex.values():
        if not e['seconds']:
            continue
        mins = e['seconds'] / 60
        items.append({'exercise_id': e['exercise_id'], 'name': e['name'], 'met': e['met'], 'active_minutes': round(mins, 2),
                      'kcal': round(kcal(e['met'], weight_kg, mins), 1)})
    active = sum(e['seconds'] for e in by_ex.values())
    return {'active_seconds': active, 'kcal': round(sum(i['kcal'] for i in items), 1), 'by_exercise': items,
            'formula': 'kcal = MET x 3.5 x body weight (kg) / 200 x active minutes (ACSM), per exercise'}


@router.post('/api/workout-session/{session_id}/complete')
async def complete(session_id: str, request: Request, body: CompleteBody | None = None) -> dict[str, Any]:
    user, _ = await signed_in(request)
    s = await _session(session_id, user)
    weight = (body.body_weight_kg if body and body.body_weight_kg else None) or s['body_weight_kg']
    if not weight:
        raise HTTPException(422, 'Add your body weight to work out the calories.')
    planned: list[dict] = []
    if s['workout_id']:
        _, planned = await _load(s['workout_id'])
    async with pool().connection() as conn:
        logs = await (await conn.execute('SELECT exercise_id, set_no, reps, seconds FROM workout_set_logs WHERE session_id = %s', (session_id,))).fetchall()
        if not planned and logs:
            ids = sorted({lg['exercise_id'] for lg in logs})
            planned = await (await conn.execute(
                'SELECT id AS exercise_id, name, met::float AS met, tempo, 1 AS sets, coalesce(default_seconds, coalesce(default_reps, 10) * 3) AS work_seconds '
                'FROM exercises WHERE id = ANY(%s)', (ids,))).fetchall()
        out = burn(planned, logs, weight)
        await conn.execute('UPDATE workout_sessions SET completed_at = coalesce(completed_at, now()), body_weight_kg = %s, active_seconds = %s, kcal = %s '
                           'WHERE id = %s', (weight, out['active_seconds'], out['kcal'], session_id))
    return {'session_id': session_id, 'body_weight_kg': weight, **out}
