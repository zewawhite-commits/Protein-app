"""Workouts V1: timer maths, calories, the generator's rules, and (with TEST_DATABASE_URL) the database and API.

Unit tests always run. The build and database tests need free-exercise-db's dist/exercises.json: set FEDB_JSON to it.
"""
import os
import uuid

import pytest

import etl_workouts_40k as W
from workout_routes import burn

FEDB = os.getenv('FEDB_JSON')
DSN = os.getenv('TEST_DATABASE_URL')
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def row(pos, group, sets, work, rest, trans, reps=None, ex=None):
    return {'position': pos, 'group_no': group, 'exercise_id': ex or pos, 'sets': sets, 'reps': reps,
            'work_seconds': work, 'rest_seconds': rest, 'transition_seconds': trans}


# ------------------------------------------------------------------ timer
def test_straight_sets_timeline():
    tl = W.timeline([row(1, 1, 3, 30, 60, 20), row(2, 2, 2, 40, 45, 0)])
    kinds = [s['type'] for s in tl]
    # 3 sets with 2 rests, change-over, then 2 sets with 1 rest; no rest after the very last set
    assert kinds == ['work', 'set_rest', 'work', 'set_rest', 'work', 'transition_rest', 'work', 'set_rest', 'work']
    assert sum(s['seconds'] for s in tl) == 3 * 30 + 2 * 60 + 20 + 2 * 40 + 45
    assert W.total_seconds([row(1, 1, 3, 30, 60, 20), row(2, 2, 2, 40, 45, 0)]) == (355, 170)


def test_starts_at_runs_without_gaps():
    tl = W.timeline([row(1, 1, 2, 30, 60, 15), row(2, 2, 3, 20, 30, 0)])
    t = 0
    for s in tl:
        assert s['starts_at'] == t
        t += s['seconds']


def test_superset_alternates_and_rests_after_each_round():
    # A1/A2 superset: A1 has no rest of its own, a 15 s change-over to A2; A2 holds the round rest.
    tl = W.timeline([row(1, 1, 3, 30, 0, 15), row(2, 1, 3, 30, 90, 20), row(3, 2, 1, 60, 0, 0)])
    work = [(s['position'], s['set_no']) for s in tl if s['type'] == 'work']
    assert work == [(1, 1), (2, 1), (1, 2), (2, 2), (1, 3), (2, 3), (3, 1)]
    assert [s['seconds'] for s in tl if s['type'] == 'set_rest'] == [90, 90]
    assert sum(s['seconds'] for s in tl if s['type'] == 'transition_rest') == 3 * 15 + 20


def test_rows_out_of_order_are_sorted():
    a = W.timeline([row(2, 2, 1, 30, 0, 0), row(1, 1, 1, 30, 0, 10)])
    assert [s['position'] for s in a if s['type'] == 'work'] == [1, 2]


def test_rep_seconds_uses_tempo():
    assert W.rep_seconds('3-1-1-0') == 5
    assert W.rep_seconds(None) == W.SECONDS_PER_REP


# ------------------------------------------------------------------ calories
def test_acsm_formula():
    # 8 MET, 70 kg, 30 min: 8 x 3.5 x 70 / 200 x 30 = 294 kcal
    assert W.kcal(8, 70, 30) == pytest.approx(294)
    assert W.kcal(3.5, 100, 0) == 0


PLANNED = [
    {'exercise_id': 1, 'name': 'Squat', 'met': 5.0, 'row_tempo': '3-1-1-0', 'work_seconds': 50, 'sets': 3},
    {'exercise_id': 2, 'name': 'Plank', 'met': 2.8, 'row_tempo': None, 'work_seconds': 45, 'sets': 2},
]


def test_burn_with_nothing_logged_counts_the_plan():
    out = burn(PLANNED, [], 80)
    assert out['active_seconds'] == 150 + 90
    assert out['kcal'] == pytest.approx(round(W.kcal(5, 80, 2.5), 1) + round(W.kcal(2.8, 80, 1.5), 1))


def test_burn_counts_logged_seconds_reps_and_blank_sets():
    logs = [
        {'exercise_id': 1, 'set_no': 1, 'reps': 8, 'seconds': None},   # 8 reps x 5 s (tempo)
        {'exercise_id': 1, 'set_no': 2, 'reps': None, 'seconds': None},  # ticked off: the planned 50 s
        {'exercise_id': 2, 'set_no': 1, 'reps': None, 'seconds': 60},   # held for 60 s
        {'exercise_id': 99, 'set_no': 1, 'reps': 5, 'seconds': None},   # not in the workout: ignored
    ]
    out = burn(PLANNED, logs, 60)
    by = {i['exercise_id']: i for i in out['by_exercise']}
    assert out['active_seconds'] == 40 + 50 + 60
    assert by[1]['kcal'] == pytest.approx(round(W.kcal(5, 60, 90 / 60), 1))
    assert by[2]['active_minutes'] == 1
    assert 'MET x 3.5' in out['formula']


# ------------------------------------------------------------------ generator (needs free-exercise-db)
needs_fedb = pytest.mark.skipif(not FEDB, reason='set FEDB_JSON to free-exercise-db dist/exercises.json')


@pytest.fixture(scope='module')
def built():
    raw = W.load_raw(FEDB)
    exercises = W.build_exercises(raw)
    workouts, rows = W.build_workouts(exercises, scale=0.02)
    return exercises, workouts, rows


@needs_fedb
def test_exercise_counts_and_free_split(built):
    ex, _, _ = built
    assert len(ex) == 5000 and sum(not e.is_plus for e in ex) == 3000
    assert len({e.slug for e in ex}) == 5000
    assert all(e.met >= 1 and e.met_source.startswith('Compendium') for e in ex)
    assert all(e.tempo is None or len(e.tempo.split('-')) == 4 for e in ex)


@needs_fedb
def test_variations_keep_their_original_picture(built):
    ex, _, _ = built
    originals = {e.visual_tag for e in ex if e.variation is None}
    assert all(e.visual_tag in originals for e in ex)
    orig = [e for e in ex if e.source == 'free-exercise-db' and e.variation is None]
    assert sum(not e.photos for e in orig) <= 3  # free-exercise-db has 3 entries without photos (kettlebell halo...)


@needs_fedb
def test_small_build_follows_every_rule(built):
    ex, workouts, rows = built
    W.check(ex, workouts, rows, full=False)  # timer within 30 s, no Plus exercise in a Free workout, levels
    assert any(w['is_plus'] for w in workouts) and any(not w['is_plus'] for w in workouts)
    assert all(w['is_plus'] for w in workouts if w['level'] == 'expert')
    assert not any('pro' in t.lower().split(':') for w in workouts for t in w['tags'])


@needs_fedb
def test_home_bodyweight_workouts_need_no_equipment(built):
    ex, workouts, rows = built
    by_id = {e.id: e for e in ex}
    home = {w['id'] for w in workouts if w['place'] == 'home_bodyweight'}
    used = {by_id[r['exercise_id']].equipment for r in rows if r['workout_id'] in home}
    assert used <= set(W.PLACE_EQUIPMENT['home_bodyweight'])
    names = {by_id[r['exercise_id']].name.lower() for r in rows if r['workout_id'] in home}
    assert not [n for n in names if W.NEEDS_BAR.search(n) or W.NEEDS_DIP_BARS.search(n)]


def test_bar_exercises_need_a_bar():
    assert W.real_equipment('Pullups', 'body only') == 'pull-up bar'
    assert W.real_equipment('Chin-Up', 'body only') == 'pull-up bar'
    assert W.real_equipment('Hanging Leg Raise', None) == 'pull-up bar'
    assert W.real_equipment('Inverted Row', 'body only') == 'pull-up bar'
    assert W.real_equipment('Dips - Triceps Version', 'body only') == 'dip bars'
    assert W.real_equipment('Bench Dips', 'body only') == 'body only'  # a chair or bench at home works
    assert W.real_equipment('Pushups', 'body only') == 'body only'
    assert W.real_equipment('Weighted Pull Ups', 'other') == 'other'


# ------------------------------------------------------------------ database + API
needs_db = pytest.mark.skipif(not (DSN and FEDB), reason='set TEST_DATABASE_URL and FEDB_JSON')


@pytest.fixture(scope='module')
def db(built):
    import psycopg
    ex, workouts, rows = built
    with psycopg.connect(DSN, autocommit=True) as c:
        c.execute('DROP TABLE IF EXISTS workout_set_logs, workout_sessions, workout_exercises, workouts, exercise_images, exercises CASCADE')
        c.execute(open(os.path.join(HERE, 'workout_schema.sql')).read())
    W.write(DSN, ex, workouts, rows)
    W.write(DSN, ex, workouts, rows)  # a second run updates, never duplicates
    return built


@pytest.fixture(scope='module')
def api(db):
    os.environ['DATABASE_URL'] = DSN
    os.environ['PREMIUM_TOKEN_SECRET'] = 'test-secret'
    import main
    from fastapi.testclient import TestClient
    from test_db_api import make_pass

    async def fake_user(token):
        return {'id': f'user-{token}', 'email': 'someone@example.org', 'app_metadata': {}} if token in ('a', 'b') else None
    main.user_from_token = fake_user
    plus = make_pass('test-secret', 'user-a')
    with TestClient(main.app) as c:
        c.free = {'x-user-token': 'a'}
        c.plus = {'x-user-token': 'a', 'authorization': f'Bearer {plus}'}
        c.other = {'x-user-token': 'b'}
        yield c


@needs_db
def test_reimport_counts(db):
    import psycopg
    ex, workouts, rows = db
    with psycopg.connect(DSN) as c:
        assert c.execute('SELECT count(*) FROM exercises').fetchone()[0] == len(ex)
        assert c.execute('SELECT count(*) FROM workouts').fetchone()[0] == len(workouts)
        assert c.execute('SELECT count(*) FROM workout_exercises').fetchone()[0] == len(rows)
        # every stored workout's exact_seconds still matches its rows
        bad = 0
        for wid, secs in c.execute('SELECT id, exact_seconds FROM workouts').fetchall():
            r = c.execute('SELECT position, group_no, exercise_id, sets, reps, work_seconds, rest_seconds, transition_seconds '
                          'FROM workout_exercises WHERE workout_id = %s', (wid,)).fetchall()
            keys = ('position', 'group_no', 'exercise_id', 'sets', 'reps', 'work_seconds', 'rest_seconds', 'transition_seconds')
            bad += W.total_seconds([dict(zip(keys, x)) for x in r])[0] != secs
        assert bad == 0


@needs_db
def test_search_exercises(api):
    r = api.get('/api/search-exercises', params={'q': 'squat', 'limit': 10}).json()
    assert r['results'] and all('squat' in x['name'].lower() for x in r['results'][:3])
    r = api.get('/api/search-exercises', params={'muscle': 'hamstrings', 'equipment': 'dumbbell', 'level': 'beginner', 'limit': 50}).json()
    assert r['results']
    for x in r['results']:
        assert 'hamstrings' in x['primary_muscles'] and x['equipment'] == 'dumbbell' and x['level'] == 'beginner'
    r = api.get('/api/search-exercises', params={'q': 'push up', 'originals_only': 'true'}).json()
    assert all(x['variation'] is None for x in r['results'])


@needs_db
def test_workout_filters(api):
    r = api.get('/api/workouts', params={'goal': 'strength', 'place': 'gym', 'min_minutes': 20, 'max_minutes': 40, 'weight_kg': 80}).json()
    assert r['results']
    for w in r['results']:
        assert w['goal'] == 'strength' and w['place'] == 'gym' and 20 <= w['duration_minutes'] <= 40 and w['est_kcal'] > 0
    free = api.get('/api/workouts', params={'free_only': 'true', 'limit': 50}).json()['results']
    assert free and not any(w['is_plus'] for w in free)
    kit = api.get('/api/workouts', params={'equipment': 'body only', 'limit': 50}).json()['results']
    assert kit and all(set(w['equipment']) <= {'body only'} for w in kit)


def _first(api, plus: bool):
    r = api.get('/api/workouts', params={'level': 'expert' if plus else 'beginner', 'free_only': str(not plus).lower(), 'limit': 5}).json()
    return next(w for w in r['results'] if w['is_plus'] == plus)


@needs_db
def test_plus_workout_is_a_two_exercise_preview_for_free_users(api):
    w = _first(api, plus=True)
    r = api.get(f"/api/workout/{w['id']}", headers=api.free).json()
    assert r['locked'] and len(r['exercises']) == 2 and 'interactive_timeline' not in r
    assert all('instructions' not in x for x in r['exercises'])
    assert r['exercise_count'] > 2 and r['exact_timer_seconds'] > 0
    full = api.get(f"/api/workout/{w['id']}", headers=api.plus).json()
    assert not full['locked'] and len(full['exercises']) == full['exercise_count']


@needs_db
def test_timeline_adds_up_to_the_exact_timer(api):
    w = _first(api, plus=False)
    r = api.get(f"/api/workout/{w['id']}").json()
    tl = r['interactive_timeline']
    assert sum(s['seconds'] for s in tl) == r['exact_timer_seconds']
    assert abs(r['exact_timer_seconds'] - r['duration_minutes'] * 60) <= 30
    assert {s['type'] for s in tl} <= {'work', 'set_rest', 'transition_rest'}
    assert all(s['name'] for s in tl if s['type'] == 'work')


@needs_db
def test_session_start_log_complete(api):
    w = _first(api, plus=False)
    detail = api.get(f"/api/workout/{w['id']}").json()
    assert api.post(f"/api/workout/{w['id']}/start").status_code == 401
    s = api.post(f"/api/workout/{w['id']}/start", json={'body_weight_kg': 70}, headers=api.free).json()
    sid = s['session_id']
    assert sum(x['seconds'] for x in s['interactive_timeline']) == detail['exact_timer_seconds']
    ex = detail['exercises'][0]
    ok = api.post(f'/api/workout-session/{sid}/log-set', json={'exercise_id': ex['exercise_id'], 'set_no': 1, 'seconds': 60}, headers=api.free)
    assert ok.status_code == 200 and ok.json()['sets_logged'] == 1
    # the same set again replaces it (no duplicates)
    again = api.post(f'/api/workout-session/{sid}/log-set', json={'exercise_id': ex['exercise_id'], 'set_no': 1, 'seconds': 120, 'weight_kg': 10}, headers=api.free)
    assert again.json()['sets_logged'] == 1
    bad = api.post(f'/api/workout-session/{sid}/log-set', json={'exercise_id': 987654321, 'set_no': 1, 'reps': 5}, headers=api.free)
    assert bad.status_code == 422
    # someone else's session is invisible
    assert api.post(f'/api/workout-session/{sid}/log-set', json={'exercise_id': ex['exercise_id'], 'set_no': 2, 'reps': 5}, headers=api.other).status_code == 404
    assert api.post(f'/api/workout-session/{uuid.uuid4()}/complete', headers=api.free).status_code == 404
    assert api.post('/api/workout-session/not-a-uuid/complete', headers=api.free).status_code == 404
    done = api.post(f'/api/workout-session/{sid}/complete', headers=api.free).json()
    assert done['body_weight_kg'] == 70 and done['active_seconds'] == 120
    assert done['kcal'] == pytest.approx(round(W.kcal(ex['met'], 70, 2), 1))
    assert api.post(f'/api/workout-session/{sid}/log-set', json={'exercise_id': ex['exercise_id'], 'set_no': 2, 'reps': 5}, headers=api.free).status_code == 409


@needs_db
def test_plus_workout_cannot_be_started_without_plus(api):
    w = _first(api, plus=True)
    assert api.post(f"/api/workout/{w['id']}/start", headers=api.free).status_code == 403
    assert api.post(f"/api/workout/{w['id']}/start", headers=api.plus).status_code == 200


@needs_db
def test_complete_needs_a_body_weight(api):
    w = _first(api, plus=False)
    sid = api.post(f"/api/workout/{w['id']}/start", headers=api.free).json()['session_id']
    assert api.post(f'/api/workout-session/{sid}/complete', headers=api.free).status_code == 422
    r = api.post(f'/api/workout-session/{sid}/complete', json={'body_weight_kg': 90}, headers=api.free).json()
    assert r['kcal'] == pytest.approx(w['est_kcal'] * 90 / 70, rel=0.02)  # nothing logged: done as planned
