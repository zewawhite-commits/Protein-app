"""
Nutivili workouts V1: 5,000 exercises and 35,000 workouts (about 260,000 workout-exercise rows) into Postgres.

Exercises
  * All 876 exercises of free-exercise-db (github.com/yuhonas/free-exercise-db, Unlicense), with their real photos.
  * Our own variations of them, each a real way to train the same movement:
      tempo (3-1-1-0, 4-0-1-0, paused, 3-0-3-0), wide/close grip, wide/narrow stance, single-arm or offset load,
      resistance band in place of a cable, intervals (Tabata 20/10, 30/30, 40/20) and isometric holds,
    and the cardio machines/activities at set speeds or efforts.
  * Every exercise has a MET value from the 2011 Compendium of Physical Activities (met_source says which activity),
    a way to record it (weight + reps, reps, time, hold, distance + time) and a default prescription.
  * The first 3,000 (originals and the simpler variations) are Free; the other 2,000 are Plus.

Workouts
  * 6 goals (strength, muscle, fat loss, endurance, HIIT, mobility) x 3 levels x 4 places (home bodyweight, home with
    equipment, gym, outdoor) x 10 to 60 minutes in 5-minute steps, with a warm-up, the main block(s) and a cool-down.
  * Each workout's timer is exact: every set, rest and change-over is added up (exact_seconds), and it lands within
    30 seconds of the stated length.
  * 21,000 Free (beginner and intermediate) and 14,000 Plus (all expert ones and 3,000 more). Free workouts only use
    Free exercises. Same input + seed = the same workouts.

Run
  python etl_workouts_40k.py                         # writes to DATABASE_URL (apply workout_schema.sql first)
  python etl_workouts_40k.py --dry-run               # build and check everything, write nothing
  python etl_workouts_40k.py --exercises exercises.json --dry-run
Only counts are printed, never rows.
"""
from __future__ import annotations

import argparse
import json
import os
import random
import re
import sys
import time
import urllib.request
from collections import Counter, defaultdict
from dataclasses import dataclass, field

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import normalize  # noqa: E402

FEDB_URL = 'https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/dist/exercises.json'
IMG_BASE = 'https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/'
TOTAL_EXERCISES, FREE_EXERCISES = 5000, 3000
LEVEL_WORKOUTS = {'beginner': 12000, 'intermediate': 12000, 'expert': 11000}  # 35,000
EXTRA_PLUS = 3000  # beginner/intermediate workouts that are Plus too (21,000 Free, 14,000 Plus)
GOALS = ('strength', 'muscle', 'fat_loss', 'endurance', 'hiit', 'mobility')
PLACES = ('home_bodyweight', 'home_equipment', 'gym', 'outdoor')
LEVELS = ('beginner', 'intermediate', 'expert')
DURATIONS = tuple(range(10, 61, 5))
SECONDS_PER_REP = 3  # a controlled rep without a set tempo: about 1.5 s down and 1.5 s up

stats: Counter = Counter()


def log(*a):
    print(time.strftime('%H:%M:%S'), *a, flush=True)


def slugify(text: str) -> str:
    return re.sub(r'[^a-z0-9]+', '-', normalize(text)).strip('-')[:120]


# ======================================================================== MET values (2011 Compendium)

def strength_met(category: str, equipment: str | None, mechanic: str | None) -> tuple[float, str]:
    if category == 'stretching':
        return 2.3, 'Compendium 2011: stretching, mild'
    if category == 'plyometrics':
        return 8.0, 'Compendium 2011: calisthenics (e.g. jumping jacks, burpees), vigorous effort'
    if category in ('powerlifting', 'olympic weightlifting', 'strongman'):
        return 6.0, 'Compendium 2011: weight lifting, power lifting or body building, vigorous effort'
    if equipment in BODYWEIGHT:
        if mechanic == 'compound':
            return 3.8, 'Compendium 2011: calisthenics (e.g. push-ups, sit-ups, pull-ups, lunges), moderate effort'
        return 2.8, 'Compendium 2011: calisthenics (e.g. sit-ups, abdominal crunches), light effort'
    if mechanic == 'compound':
        return 5.0, 'Compendium 2011: resistance (weight) training, squats, slow or explosive effort'
    return 3.5, 'Compendium 2011: resistance (weight) training, multiple exercises, 8-15 repetitions at varied resistance'


INTERVAL_MET = (8.0, 'Compendium 2011: circuit training, including kettlebells, some aerobic movement with minimal rest, vigorous intensity')
HOLD_MET_BODY = (2.8, 'Compendium 2011: calisthenics, light effort')
HOLD_MET_LOAD = (3.5, 'Compendium 2011: resistance (weight) training, multiple exercises, 8-15 repetitions at varied resistance')

# free-exercise-db cardio -> (tracking, [(variation, MET, Compendium activity)], index of the one the original uses)
CARDIO = {
    'Walking, Treadmill': ('distance_time', [('3.0 mph (4.8 km/h)', 3.5, 'walking, 2.8-3.4 mph, level, moderate pace'),
                                             ('3.5 mph (5.6 km/h)', 4.3, 'walking, 3.5 mph, level, brisk, firm surface'),
                                             ('4.0 mph (6.4 km/h)', 5.0, 'walking, 4.0 mph, level, firm surface, very brisk pace')], 1),
    'Jogging, Treadmill': ('distance_time', [('4 mph (6.4 km/h)', 6.0, 'running, 4 mph (15 min/mile)'),
                                             ('5 mph (8 km/h)', 8.3, 'running, 5 mph (12 min/mile)')], 1),
    'Running, Treadmill': ('distance_time', [('6 mph (9.7 km/h)', 9.8, 'running, 6 mph (10 min/mile)'),
                                             ('7 mph (11.3 km/h)', 11.0, 'running, 7 mph (8.5 min/mile)'),
                                             ('8 mph (12.9 km/h)', 11.8, 'running, 8 mph (7.5 min/mile)')], 0),
    'Bicycling': ('distance_time', [('10-11.9 mph, light effort', 6.8, 'bicycling, 10-11.9 mph, leisure, slow, light effort'),
                                    ('12-13.9 mph, moderate effort', 8.0, 'bicycling, 12-13.9 mph, leisure, moderate effort'),
                                    ('14-15.9 mph, vigorous effort', 10.0, 'bicycling, 14-15.9 mph, racing or leisure, fast, vigorous effort')], 1),
    'Bicycling, Stationary': ('time', [('30-50 watts, light effort', 3.5, 'bicycling, stationary, 30-50 watts, very light to light effort'),
                                       ('90-100 watts, moderate effort', 6.8, 'bicycling, stationary, 90-100 watts, moderate to vigorous effort'),
                                       ('101-160 watts, vigorous effort', 8.8, 'bicycling, stationary, 101-160 watts, vigorous effort')], 1),
    'Recumbent Bike': ('time', [('30-50 watts, light effort', 3.5, 'bicycling, stationary, 30-50 watts, very light to light effort'),
                                ('90-100 watts, moderate effort', 6.8, 'bicycling, stationary, 90-100 watts, moderate to vigorous effort'),
                                ('101-160 watts, vigorous effort', 8.8, 'bicycling, stationary, 101-160 watts, vigorous effort')], 1),
    'Rowing, Stationary': ('distance_time', [('50 watts, light effort', 3.5, 'rowing, stationary ergometer, 50 watts, light effort'),
                                             ('100 watts, moderate effort', 7.0, 'rowing, stationary ergometer, 100 watts, moderate effort'),
                                             ('150 watts, vigorous effort', 8.5, 'rowing, stationary ergometer, 150 watts, vigorous effort')], 1),
    'Rope Jumping': ('time', [('slow, under 100 skips a minute', 8.8, 'rope jumping, slow pace, < 100 skips/min'),
                              ('moderate, 100-120 skips a minute', 11.8, 'rope jumping, moderate pace, 100-120 skips/min, general')], 0),
    'Trail Running/Walking': ('distance_time', [('hiking pace', 6.0, 'hiking, cross country'),
                                                ('running pace', 9.0, 'running, cross country')], 0),
    'Elliptical Trainer': ('time', [('moderate effort', 5.0, 'elliptical trainer, moderate effort')], 0),
    'Stairmaster': ('time', [('general', 9.0, 'stair-treadmill ergometer, general')], 0),
    'Step Mill': ('time', [('general', 9.0, 'stair-treadmill ergometer, general')], 0),
    'Skating': ('distance_time', [('general', 7.0, 'roller skating, general')], 0),
    'Prowler Sprint': ('time', [('sprints', 8.0, 'circuit training, vigorous intensity (closest listed activity to sled pushing)')], 0),
}
# Where each cardio activity can be done.
CARDIO_PLACES = {
    'outdoor': {'Bicycling', 'Trail Running/Walking', 'Skating', 'Rope Jumping'},
    'home_equipment': {'Rope Jumping'},
    'home_bodyweight': set(),
    'gym': {'Walking, Treadmill', 'Jogging, Treadmill', 'Running, Treadmill', 'Bicycling, Stationary', 'Recumbent Bike',
            'Rowing, Stationary', 'Elliptical Trainer', 'Stairmaster', 'Step Mill', 'Rope Jumping', 'Prowler Sprint'},
}
PLACE_EQUIPMENT = {
    'home_bodyweight': {None, 'body only'},
    'home_equipment': {None, 'body only', 'dumbbell', 'kettlebells', 'bands', 'exercise ball', 'medicine ball', 'foam roll'},
    'gym': None,  # everything
    'outdoor': {None, 'body only'},
}


# ======================================================================== exercises

@dataclass
class Ex:
    slug: str
    name: str
    base_id: str | None
    variation: str | None
    category: str
    equipment: str | None
    mechanic: str | None
    force: str | None
    level: str
    primary: list
    secondary: list
    instructions: list
    tempo: str | None
    tracking: str
    met: float
    met_source: str
    sets: int
    reps: int | None
    seconds: int | None
    rest: int
    visual_tag: str
    photos: list
    source: str
    kind: str = 'base'  # which variation family, for the priority order
    is_plus: bool = False
    id: int = 0


def level_max(a: str, b: str) -> str:
    return a if LEVELS.index(a) >= LEVELS.index(b) else b


def default_prescription(cat: str, tracking: str, mechanic: str | None) -> tuple[int, int | None, int | None, int]:
    """(sets, reps, seconds, rest seconds)."""
    if tracking in ('hold',):
        return (2, None, 30, 15) if cat == 'stretching' else (3, None, 30, 60)
    if tracking in ('time', 'distance_time'):
        return 1, None, 600, 0
    if cat == 'powerlifting':
        return 5, 5, None, 180
    if cat == 'olympic weightlifting':
        return 5, 3, None, 120
    if cat == 'strongman':
        return 4, 5, None, 120
    if cat == 'plyometrics':
        return 3, 8, None, 60
    return (3, 10, None, 90) if mechanic == 'compound' else (3, 12, None, 60)


# free-exercise-db lists these as "body only", but you can't do them on the floor: they need something to hang from
# or push down on. Labelled with the kit they really need, so "home, no equipment" workouts never include them.
NEEDS_BAR = re.compile(r'pull ?-?ups?\b|pullup|chin ?-?up|hanging|muscle ?-?up|toes to bar|inverted row|bar hang')
NEEDS_DIP_BARS = re.compile(r'^dips\b|\bdips? - |parallel bar dip|ring dip')


# Your own body weight is the load, even when you need a bar to hang from.
BODYWEIGHT = (None, 'body only', 'pull-up bar', 'dip bars')


def real_equipment(name: str, equipment: str | None) -> str | None:
    if equipment not in (None, 'body only'):
        return equipment
    n = name.lower()
    if NEEDS_BAR.search(n):
        return 'pull-up bar'
    if NEEDS_DIP_BARS.search(n):
        return 'dip bars'
    return equipment


def base_exercise(r: dict) -> Ex | None:
    name = (r.get('name') or '').strip()
    cat = r.get('category')
    if not name or cat not in ('strength', 'powerlifting', 'olympic weightlifting', 'strongman', 'plyometrics', 'stretching', 'cardio'):
        return None
    eq, mech, force = real_equipment(name, r.get('equipment')), r.get('mechanic'), r.get('force')
    level = r.get('level') if r.get('level') in LEVELS else 'beginner'
    if cat == 'cardio':
        tracking, opts, i = CARDIO.get(name, ('time', [('general', 7.0, 'general')], 0))
        _, met, src = opts[i]
        met_source = f'Compendium 2011: {src}'
    else:
        met, met_source = strength_met(cat, eq, mech)
        if cat == 'stretching' or force == 'static':
            tracking = 'hold'
        elif eq in BODYWEIGHT or cat == 'plyometrics':
            tracking = 'reps'
        else:
            tracking = 'weight_reps'
    sets, reps, secs, rest = default_prescription(cat, tracking, mech)
    return Ex(slug=slugify(name), name=name, base_id=r.get('id'), variation=None, category=cat, equipment=eq, mechanic=mech,
              force=force, level=level, primary=list(r.get('primaryMuscles') or []), secondary=list(r.get('secondaryMuscles') or []),
              instructions=[s.strip() for s in r.get('instructions') or [] if s and s.strip()], tempo=None, tracking=tracking,
              met=met, met_source=met_source, sets=sets, reps=reps, seconds=secs, rest=rest, visual_tag=slugify(name),
              photos=[IMG_BASE + p for p in r.get('images') or []], source='free-exercise-db')


def variant(b: Ex, kind: str, name: str, variation: str, note: str, **kw) -> Ex:
    return Ex(**{**b.__dict__, 'slug': slugify(name), 'name': name, 'variation': variation, 'instructions': b.instructions + [note],
                 'source': 'nutivili', 'kind': kind, **kw})


TEMPOS = {  # kind -> (label, tempo for compound, tempo for isolation, how it helps)
    'tempo_slow_lower': ('3-1-1-0', '3-1-1-0', '3-1-1-0', 'a controlled lowering for more time under tension'),
    'tempo_eccentric': ('4-0-1-0', '4-0-1-0', '4-0-1-0', 'a slow 4-second lowering to build strength on the way down'),
    'tempo_paused': ('paused', '2-2-1-0', '2-0-1-2', 'a full stop at the hardest point, with no bounce'),
    'tempo_steady': ('3-0-3-0', '3-0-3-0', '3-0-3-0', 'slow, even reps with no momentum'),
}
INTERVALS = {  # kind -> (label, seconds on, seconds off, rounds)
    'interval_3030': ('30/30 intervals', 30, 30, 8),
    'interval_4020': ('40/20 intervals', 40, 20, 6),
    'interval_tabata': ('Tabata 20/10', 20, 10, 8),
}


def tempo_text(t: str) -> str:
    down, p1, up, p2 = (int(x) for x in t.split('-'))
    parts = [f'take {down} seconds to lower', f'pause {p1} seconds' if p1 else 'no pause at the bottom',
             f'take {up} second{"s" if up != 1 else ""} to lift', f'pause {p2} seconds at the top' if p2 else 'go straight into the next rep']
    return f'Tempo {t}: ' + ', '.join(parts) + '.'


def expand(bases: list[Ex]) -> list[Ex]:
    """Every variation candidate, in priority order (the first 5,000 are kept, the first 3,000 are Free)."""
    fam: dict[str, list[Ex]] = defaultdict(list)
    for b in bases:
        if b.category == 'cardio' and b.name in CARDIO:
            tracking, opts, i = CARDIO[b.name]
            for k, (label, met, src) in enumerate(opts):
                if len(opts) > 1:
                    fam['cardio'].append(variant(b, 'cardio', f'{b.name} ({label})', label,
                                                 f'Keep to {label} for the whole time.', met=met, met_source=f'Compendium 2011: {src}'))
        if b.category == 'cardio' and b.name in CARDIO and CARDIO[b.name][1][-1][1] >= 6.8:
            hard = CARDIO[b.name][1][-1]
            for kind, on, off, rounds in (('cardio_interval_3030', 30, 30, 10), ('cardio_interval_4020', 40, 20, 8)):
                fam['cardio_interval'].append(variant(b, 'cardio_interval', f'{b.name} ({on}/{off} intervals)', f'{on}/{off} intervals',
                                                      f'Intervals: {on} seconds hard ({hard[0]}), {off} seconds easy; {rounds} rounds.',
                                                      tracking='time', sets=rounds, reps=None, seconds=on, rest=off, met=hard[1],
                                                      met_source=f'Compendium 2011: {hard[2]} (hard parts only)',
                                                      level=level_max(b.level, 'intermediate')))
        if b.category == 'stretching':
            fam['stretch_dynamic'].append(variant(b, 'stretch_dynamic', f'{b.name} (dynamic)', 'dynamic',
                                                  'Dynamic version: move slowly into the stretch and back out again, 10 times on each side, '
                                                  'without bouncing. Good as a warm-up.', tracking='reps', sets=1, reps=10, seconds=None, rest=10))
        reps_based = b.tracking in ('weight_reps', 'reps') and b.category in ('strength', 'powerlifting')
        if reps_based:
            for kind, (label, tc, ti, why) in TEMPOS.items():
                t = tc if b.mechanic != 'isolation' else ti
                fam[kind].append(variant(b, kind, f'{b.name} (tempo {t})' if label != 'paused' else f'Paused {b.name}', f'tempo {t}',
                                         tempo_text(t) + f' This gives {why}.', tempo=t, reps=8 if b.reps and b.reps > 8 else b.reps))
        body_ok = b.category == 'plyometrics' or (b.category == 'strength' and b.equipment in BODYWEIGHT and b.tracking == 'reps')
        if body_ok:
            for kind, (label, on, off, rounds) in INTERVALS.items():
                fam[kind].append(variant(b, kind, f'{b.name} ({label})', label,
                                         f'{label}: as many good reps as you can in {on} seconds, rest {off} seconds; {rounds} rounds.',
                                         tracking='time', sets=rounds, reps=None, seconds=on, rest=off, met=INTERVAL_MET[0],
                                         met_source=INTERVAL_MET[1], level=level_max(b.level, 'intermediate') if kind == 'interval_tabata' else b.level))
        if b.equipment == 'cable' and b.category == 'strength':
            name = re.sub(r'\bcable\b', 'Band', b.name, flags=re.I) if re.search(r'\bcable\b', b.name, re.I) else f'{b.name} (band)'
            fam['band'].append(variant(b, 'band', name, 'resistance band',
                                       'Band version: anchor a resistance band where the cable pulley would be and use it in place of the cable.',
                                       equipment='bands', tracking='reps'))
        uni_text = ' '.join([b.name] + b.instructions).lower()
        if (b.equipment in ('dumbbell', 'kettlebells') and b.category == 'strength' and re.search(r'\b(dumbbells|kettlebells)\b', uni_text)
                and not re.search(r'one[- ]arm|single|alternat|one[- ]leg|unilateral', b.name, re.I)):
            lower = bool(set(b.primary) & {'quadriceps', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors'})
            if lower:
                fam['unilateral'].append(variant(b, 'unilateral', f'Offset {b.name}', 'offset load',
                                                 'Offset load: hold one weight on one side only and keep your body square against the pull. Switch sides each set.'))
            else:
                fam['unilateral'].append(variant(b, 'unilateral', f'Single-Arm {b.name}', 'single arm',
                                                 'One arm at a time: do every rep with one arm, then switch. Keep your body still.'))
        if (reps_based and b.equipment in ('barbell', 'cable', 'e-z curl bar', 'machine', 'body only', 'pull-up bar', 'dip bars', None)
                and re.search(r'press|row|pulldown|pull-?up|chin|curl', b.name, re.I)
                and not re.search(r'grip|wide|close|narrow|leg press|calf|hammer|one[- ]arm|single', b.name, re.I)):
            fam['grip_wide'].append(variant(b, 'grip_wide', f'Wide-Grip {b.name}', 'wide grip',
                                            'Wide grip: hands about one and a half times shoulder width apart.'))
            fam['grip_close'].append(variant(b, 'grip_close', f'Close-Grip {b.name}', 'close grip',
                                             'Close grip: hands about shoulder width apart or a little closer.'))
        if (reps_based and re.search(r'squat|deadlift|good morning', b.name, re.I)
                and not re.search(r'sumo|wide|narrow|stance|split|single|one[- ]leg|pistol|jump', b.name, re.I)):
            fam['stance_wide'].append(variant(b, 'stance_wide', f'Wide-Stance {b.name}', 'wide stance',
                                              'Wide stance: feet about one and a half times shoulder width, toes turned out a little.'))
            fam['stance_narrow'].append(variant(b, 'stance_narrow', f'Narrow-Stance {b.name}', 'narrow stance',
                                                'Narrow stance: feet about hip width apart, knees tracking over your toes.'))
        if reps_based:
            met, src = HOLD_MET_BODY if b.equipment in BODYWEIGHT else HOLD_MET_LOAD
            fam['hold'].append(variant(b, 'hold', f'{b.name} (isometric hold)', 'isometric hold',
                                       'Hold: go to the hardest point of the movement (usually halfway) and stay still for the set time, breathing steadily.',
                                       tracking='hold', reps=None, seconds=20 if b.level == 'beginner' else 30, rest=60, met=met, met_source=src))
    order = ('cardio', 'tempo_slow_lower', 'interval_3030', 'band', 'unilateral', 'tempo_eccentric', 'grip_wide', 'stance_wide',
             'interval_4020', 'tempo_paused', 'grip_close', 'stance_narrow', 'interval_tabata', 'tempo_steady', 'cardio_interval', 'stretch_dynamic', 'hold')
    return [e for k in order for e in fam[k]]


def build_exercises(raw: list[dict], total: int = TOTAL_EXERCISES, free: int = FREE_EXERCISES) -> list[Ex]:
    bases = [b for b in (base_exercise(r) for r in raw) if b]
    out, seen = [], set()
    for e in bases + expand(bases):
        if e.slug in seen or not e.slug:
            stats['exercise_duplicate_slug'] += 1
            continue
        seen.add(e.slug)
        out.append(e)
        if len(out) == total:
            break
    if len(out) < total:
        raise SystemExit(f'Only {len(out)} exercises could be made; {total} are needed.')
    for i, e in enumerate(out):
        e.is_plus = i >= free
        e.id = i + 1  # temporary; the database gives the real id
    return out


# ======================================================================== timing

def rep_seconds(tempo: str | None) -> int:
    return sum(int(x) for x in tempo.split('-')) if tempo else SECONDS_PER_REP


def timeline(rows: list[dict]) -> list[dict]:
    """The workout second by second: work, set_rest (between sets/rounds) and transition_rest (moving on).
    rows: position, group_no, exercise_id, sets, reps, work_seconds, rest_seconds, transition_seconds (any order)."""
    rows = sorted(rows, key=lambda r: r['position'])
    groups: list[list[dict]] = []
    for r in rows:
        if groups and groups[-1][0]['group_no'] == r['group_no']:
            groups[-1].append(r)
        else:
            groups.append([r])
    out: list[dict] = []
    for gi, g in enumerate(groups):
        rounds = max(r['sets'] for r in g)
        for rnd in range(1, rounds + 1):
            doing = [r for r in g if r['sets'] >= rnd]
            for i, r in enumerate(doing):
                out.append({'type': 'work', 'position': r['position'], 'exercise_id': r['exercise_id'], 'set_no': rnd,
                            'reps': r.get('reps'), 'seconds': r['work_seconds']})
                if i < len(doing) - 1 and r['transition_seconds']:
                    out.append({'type': 'transition_rest', 'position': r['position'], 'seconds': r['transition_seconds']})
            if rnd < rounds and g[-1]['rest_seconds']:
                out.append({'type': 'set_rest', 'position': g[-1]['position'], 'seconds': g[-1]['rest_seconds']})
        if gi < len(groups) - 1 and g[-1]['transition_seconds']:
            out.append({'type': 'transition_rest', 'position': g[-1]['position'], 'seconds': g[-1]['transition_seconds']})
    t = 0
    for step in out:
        step['starts_at'] = t
        t += step['seconds']
    return out


def total_seconds(rows: list[dict]) -> tuple[int, int]:
    tl = timeline(rows)
    return sum(s['seconds'] for s in tl), sum(s['seconds'] for s in tl if s['type'] == 'work')


def kcal(met: float, weight_kg: float, active_minutes: float) -> float:
    """ACSM: kcal/min = MET x 3.5 x body weight (kg) / 200."""
    return met * 3.5 * weight_kg / 200 * active_minutes


# ======================================================================== workouts

FOCUS_MUSCLES = {
    'full_body': None,
    'upper': {'chest', 'shoulders', 'triceps', 'biceps', 'lats', 'middle back', 'traps', 'forearms', 'neck'},
    'lower': {'quadriceps', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors', 'lower back'},
    'push': {'chest', 'shoulders', 'triceps'},
    'pull': {'lats', 'middle back', 'biceps', 'traps', 'forearms'},
    'core': {'abdominals', 'lower back'},
}
GOAL_FOCUS = {'strength': ('full_body', 'upper', 'lower', 'push', 'pull'), 'muscle': ('full_body', 'upper', 'lower', 'push', 'pull', 'core'),
              'fat_loss': ('full_body', 'upper', 'lower', 'core'), 'endurance': ('full_body', 'upper', 'lower', 'core'),
              'hiit': ('full_body', 'lower', 'core'), 'mobility': ('full_body', 'upper', 'lower')}
GOAL_LABEL = {'strength': 'strength', 'muscle': 'muscle building', 'fat_loss': 'fat-burning circuit', 'endurance': 'endurance',
              'hiit': 'HIIT', 'mobility': 'mobility and stretching'}
FOCUS_LABEL = {'full_body': 'Full-body', 'upper': 'Upper-body', 'lower': 'Lower-body', 'push': 'Push', 'pull': 'Pull', 'core': 'Core'}
PLACE_LABEL = {'home_bodyweight': 'at home, no equipment', 'home_equipment': 'at home with dumbbells, kettlebells or bands',
               'gym': 'in the gym', 'outdoor': 'outdoors'}
LEVEL_LABEL = {'beginner': 'Beginner', 'intermediate': 'Intermediate', 'expert': 'Advanced'}

# Per goal and level: sets, reps, rest between sets, change-over, how rests may stretch to fit the time.
PLAN = {
    'strength': {'beginner': (3, 8, 90), 'intermediate': (4, 6, 120), 'expert': (5, 4, 150)},
    'muscle': {'beginner': (3, 12, 60), 'intermediate': (3, 10, 75), 'expert': (4, 10, 75)},
    'endurance': {'beginner': (2, 15, 30), 'intermediate': (3, 15, 30), 'expert': (3, 20, 30)},
}
REST_RANGE = {'strength': (60, 240), 'muscle': (45, 120), 'fat_loss': (30, 120), 'endurance': (20, 90), 'hiit': (30, 120), 'mobility': (5, 30)}


def cardio_name(e: Ex) -> str:
    return e.name.split(' (')[0]


def focus_ok(e: Ex, focus: str) -> bool:
    m = FOCUS_MUSCLES[focus]
    return m is None or bool(set(e.primary) & m)


class Builder:
    def __init__(self, exercises: list[Ex]):
        self.ex = exercises
        self.cache: dict[tuple, list[Ex]] = {}

    def pool(self, key: str, level: str, place: str, free: bool, pred) -> list[Ex]:
        k = (key, level, place, free)
        if k not in self.cache:
            allowed = PLACE_EQUIPMENT[place]
            lv = LEVELS.index(level)
            out = []
            for e in self.ex:
                if (free and e.is_plus) or LEVELS.index(e.level) > lv:
                    continue
                if e.category == 'cardio':
                    if cardio_name(e) not in CARDIO_PLACES[place]:
                        continue
                elif allowed is not None and e.equipment not in allowed:
                    continue
                if pred(e):
                    out.append(e)
            self.cache[k] = out
        return self.cache[k]

    # ---- blocks -------------------------------------------------------------------------------------
    @staticmethod
    def row(e: Ex, block: str, sets: int, reps: int | None, work: int, rest: int, trans: int) -> dict:
        return {'ex': e, 'block': block, 'sets': sets, 'reps': reps, 'work_seconds': max(5, int(work)), 'rest_seconds': int(rest),
                'transition_seconds': int(trans), 'tempo': e.tempo}

    def warm_up(self, rnd: random.Random, goal: str, level: str, place: str, free: bool, target: int) -> list[dict]:
        cardio = [e for e in self.pool('cardio', level, place, free, lambda e: e.category == 'cardio') if e.met <= 7.0]
        stretches = self.pool('stretch', level, place, free, lambda e: e.category == 'stretching')
        if goal != 'mobility' and cardio and rnd.random() < 0.6:
            cap = max(120, target // 8 // 30 * 30)  # about an eighth of the workout
            return [self.row(rnd.choice(cardio), 'warm_up', 1, None, min(cap, rnd.choice((180, 240, 300))), 0, 30)]
        picks = rnd.sample(stretches, min(2, len(stretches)))
        return [self.row(e, 'warm_up', 1, None, 30, 0, 10) for e in picks]

    def cool_down(self, rnd: random.Random, level: str, place: str, free: bool, focus: str, used: set) -> list[dict]:
        stretches = [e for e in self.pool('stretch', level, place, free, lambda e: e.category == 'stretching') if e.visual_tag not in used]
        near = [e for e in stretches if focus_ok(e, focus)] or stretches
        picks = rnd.sample(near, min(2, len(near)))
        return [self.row(e, 'cool_down', 1, None, 30, 0, 10) for e in picks]

    def main_block(self, rnd: random.Random, goal: str, level: str, place: str, free: bool, focus: str, used: set) -> list[dict] | None:
        lv = LEVELS.index(level)

        def fresh(pool):
            return [e for e in pool if e.visual_tag not in used and focus_ok(e, focus)]

        if goal in ('strength', 'muscle'):
            def strong(e: Ex) -> bool:
                return e.tracking in ('weight_reps', 'reps') and e.category in ('strength', 'powerlifting', 'olympic weightlifting', 'strongman') \
                    and (goal == 'muscle' or e.mechanic == 'compound' or e.category != 'strength')
            pool = fresh(self.pool(goal, level, place, free, strong))
            if not pool:
                return None
            sets, reps, rest = PLAN[goal][level]
            superset = goal == 'muscle' and lv >= 1 and len(pool) > 1 and rnd.random() < 0.5
            picks = rnd.sample(pool, 2) if superset else [rnd.choice(pool)]
            rows = []
            for i, e in enumerate(picks):
                r = e.reps if e.category in ('powerlifting', 'olympic weightlifting') and e.reps else reps
                if e.tempo:
                    r = min(r, 8)
                first_of_pair = superset and i == 0
                rows.append(self.row(e, 'main', sets, r, r * rep_seconds(e.tempo), 0 if first_of_pair else rest, 15 if first_of_pair else 60))
            return rows
        if goal in ('fat_loss', 'endurance'):
            def moving(e: Ex) -> bool:
                return (e.tracking in ('reps', 'weight_reps') and e.category in ('strength', 'plyometrics') and e.variation is None
                        and (e.mechanic == 'compound' or e.category == 'plyometrics'))
            pool = fresh(self.pool(goal + '_moves', level, place, free, moving))
            n = 3 if level == 'beginner' else 4
            if len(pool) < n:
                return None
            picks = rnd.sample(pool, n)
            rounds = PLAN['endurance'][level][0] + (0 if goal == 'endurance' else 1)
            rows = []
            for i, e in enumerate(picks):
                last = i == n - 1
                if goal == 'fat_loss':
                    work = {'beginner': 30, 'intermediate': 40, 'expert': 45}[level]
                    rows.append(self.row(e, 'main', rounds, None, work, 60 if last else 0, 60 if last else (20 if level == 'beginner' else 15)))
                else:
                    reps = PLAN['endurance'][level][1]
                    rows.append(self.row(e, 'main', rounds, reps, reps * SECONDS_PER_REP, 45 if last else 0, 60 if last else 15))
            return rows
        if goal == 'hiit':
            def interval(e: Ex) -> bool:
                return e.variation is not None and e.kind.startswith('interval')
            pool = fresh(self.pool('hiit', level, place, free, interval))
            cardio = [e for e in self.pool('cardio', level, place, free, lambda e: e.category == 'cardio') if e.met >= 8.0]
            if cardio and rnd.random() < 0.25:
                e = rnd.choice(cardio)
                on, off = rnd.choice(((30, 30), (40, 20), (20, 40)))
                return [self.row(e, 'main', 6, None, on, off, 60)]
            if not pool:
                return None
            e = rnd.choice(pool)
            return [self.row(e, 'main', e.sets, None, e.seconds or 30, e.rest, 60)]
        # mobility
        pool = fresh(self.pool('stretch', level, place, free, lambda e: e.category == 'stretching'))
        if not pool:
            return None
        e = rnd.choice(pool)
        return [self.row(e, 'main', rnd.choice((2, 3)), None, rnd.choice((45, 60)), 10, 10)]

    # ---- one workout ----------------------------------------------------------------------------------
    def workout(self, rnd: random.Random, goal: str, level: str, place: str, minutes: int, free: bool) -> tuple[str, list[dict]] | None:
        target = minutes * 60
        focus = rnd.choice(GOAL_FOCUS[goal])
        used: set = set()
        warm = self.warm_up(rnd, goal, level, place, free, target)
        used |= {r['ex'].visual_tag for r in warm}
        cool = self.cool_down(rnd, level, place, free, focus, used)
        used |= {r['ex'].visual_tag for r in cool}
        main: list[list[dict]] = []

        def assemble() -> list[dict]:
            out, pos = [], 0
            for g, block in enumerate([[x] for x in warm] + main + [[x] for x in cool], 1):
                for r in block:
                    pos += 1
                    out.append({**r, 'position': pos, 'group_no': g, 'exercise_id': r['ex'].id})
            return out

        def secs() -> int:
            return total_seconds(assemble())[0]

        fails = 0
        while fails < 6:
            b = self.main_block(rnd, goal, level, place, free, focus, used)
            if not b:
                fails += 1
                continue
            main.append(b)
            while secs() > target + 30 and b[0]['sets'] > 1:  # fewer sets or rounds before giving up on it
                for r in b:
                    r['sets'] -= 1
            if secs() > target + 30:
                main.pop()
                fails += 1
                continue
            used |= {r['ex'].visual_tag for r in b}
            fails = 0
        if not main:
            return None
        lo, hi = REST_RANGE[goal]
        # Fill the time: more sets first, then longer rests, then longer cool-down stretches.
        for _ in range(40):
            gap = target - secs()
            if abs(gap) <= 30:
                break
            grew = False
            if gap > 0:
                for b in sorted(main, key=lambda b: b[0]['sets']):
                    if b[0]['sets'] >= 6:
                        continue
                    for r in b:
                        r['sets'] += 1
                    if secs() <= target + 30:
                        grew = True
                        break
                    for r in b:
                        r['sets'] -= 1
                if grew:
                    continue
            rests = [b[-1] for b in main if b[-1]['sets'] > 1]
            n_rests = sum(b[-1]['sets'] - 1 for b in main)
            if rests and n_rests:
                step = int(gap / n_rests)
                changed = False
                for r in rests:
                    new = min(hi, max(lo, r['rest_seconds'] + step))
                    changed |= new != r['rest_seconds']
                    r['rest_seconds'] = new
                if changed and abs(target - secs()) < abs(gap):
                    continue
            last = cool[-1] if cool else None
            if last:
                last['work_seconds'] = min(90, max(15, last['work_seconds'] + (target - secs())))
            if abs(target - secs()) <= 30:
                break
            if target - secs() > 0 and last:
                extra = self.cool_down(rnd, level, place, free, focus, used | {r['ex'].visual_tag for r in cool})
                if extra:
                    cool.append(extra[0])
                    used.add(extra[0]['ex'].visual_tag)
                    continue
            break
        rows = assemble()
        exact, _ = total_seconds(rows)
        if abs(exact - target) > 30:
            return None
        return focus, rows


def plan_cells(seed: int) -> list[tuple[str, str, str, int, int]]:
    """(level, goal, place, minutes, how many), adding up exactly to LEVEL_WORKOUTS."""
    out = []
    cells = [(g, p, m) for g in GOALS for p in PLACES for m in DURATIONS]
    for level, n in LEVEL_WORKOUTS.items():
        each, extra = divmod(n, len(cells))
        order = cells[:]
        random.Random(f'{seed}:{level}').shuffle(order)
        bonus = set(order[:extra])
        for g, p, m in cells:
            out.append((level, g, p, m, each + (1 if (g, p, m) in bonus else 0)))
    return out


def build_workouts(exercises: list[Ex], seed: int = 40000, scale: float = 1.0) -> tuple[list[dict], list[dict]]:
    """All workouts and their exercise rows. scale < 1 makes a smaller set (tests)."""
    b = Builder(exercises)
    workouts, rows = [], []
    signatures: set = set()
    level_made: Counter = Counter()
    every = (LEVEL_WORKOUTS['beginner'] + LEVEL_WORKOUTS['intermediate']) // EXTRA_PLUS  # 8: every 8th is Plus
    for level, goal, place, minutes, count in plan_cells(seed):
        count = round(count * scale) if scale < 1 else count
        rnd = random.Random(f'{seed}:{level}:{goal}:{place}:{minutes}')
        made = tries = 0
        while made < count:
            tries += 1
            if tries > count * 40 + 200:
                raise SystemExit(f'Could not make {count} different {level} {goal} workouts {place} for {minutes} min (made {made}).')
            n = len(workouts)
            # Expert = Plus. Of beginner/intermediate, every 8th is Plus (3,000 in all), the rest Free.
            plus = level == 'expert' or (scale == 1.0 and level_made[level] % every == every - 1) or (scale < 1 and made % every == every - 1)
            got = b.workout(rnd, goal, level, place, minutes, free=not plus)
            if not got:
                stats['workout_retry'] += 1
                continue
            focus, wrows = got
            sig = tuple((r['exercise_id'], r['sets'], r['reps'], r['work_seconds']) for r in wrows)
            if sig in signatures:
                stats['workout_duplicate'] += 1
                continue
            signatures.add(sig)
            level_made[level] += 1
            exact, active = total_seconds(wrows)
            main = [r['ex'] for r in wrows if r['block'] == 'main']
            kpk = sum(kcal(r['ex'].met, 1.0, r['work_seconds'] * r['sets'] / 60) for r in wrows)
            equipment = sorted({e.equipment for e in (r['ex'] for r in wrows) if e.equipment and e.equipment != 'body only'})
            star = max(main, key=lambda e: (e.mechanic == 'compound', e.met)).name
            name = f'{FOCUS_LABEL[focus]} {GOAL_LABEL[goal]}: {star} ({minutes} min)'
            desc = (f'{LEVEL_LABEL[level]} {GOAL_LABEL[goal]} workout {PLACE_LABEL[place]}. {len(wrows)} exercises in '
                    f'{exact // 60} min {exact % 60:02d} s, warm-up and cool-down included. About {round(kpk * 70)} kcal for a 70 kg person.')
            wid = n + 1
            workouts.append({'id': wid, 'slug': f'{goal}-{place}-{level}-{minutes}m-{made + 1:03d}'.replace('_', '-'), 'name': name,
                             'description': desc, 'goal': goal, 'level': level, 'place': place, 'focus': focus, 'duration_minutes': minutes,
                             'exact_seconds': exact, 'active_seconds': active, 'equipment': equipment,
                             'tags': [f'{goal}:{place}', f'goal:{goal}', f'place:{place}', f'focus:{focus}', f'level:{level}',
                                      'plus' if plus else 'free'] + [f'equipment:{e}' for e in equipment],
                             'kcal_per_kg': round(kpk, 3), 'is_plus': plus})
            for r in wrows:
                rows.append({'workout_id': wid, 'position': r['position'], 'group_no': r['group_no'], 'block': r['block'],
                             'exercise_id': r['exercise_id'], 'sets': r['sets'], 'reps': r['reps'], 'work_seconds': r['work_seconds'],
                             'rest_seconds': r['rest_seconds'], 'transition_seconds': r['transition_seconds'], 'tempo': r['tempo']})
            made += 1
    return workouts, rows


def check(exercises: list[Ex], workouts: list[dict], rows: list[dict], full: bool = True):
    """Refuse to write anything that breaks the rules."""
    if full:
        assert len(exercises) == TOTAL_EXERCISES, len(exercises)
        assert sum(not e.is_plus for e in exercises) == FREE_EXERCISES
        assert len(workouts) == sum(LEVEL_WORKOUTS.values()), len(workouts)
        assert sum(not w['is_plus'] for w in workouts) == sum(LEVEL_WORKOUTS.values()) - LEVEL_WORKOUTS['expert'] - EXTRA_PLUS
    by_id = {e.id: e for e in exercises}
    by_w = defaultdict(list)
    for r in rows:
        by_w[r['workout_id']].append(r)
    for w in workouts:
        wr = by_w[w['id']]
        assert wr, w['slug']
        assert abs(w['exact_seconds'] - w['duration_minutes'] * 60) <= 30, w['slug']
        assert total_seconds(wr)[0] == w['exact_seconds']
        for r in wr:
            e = by_id[r['exercise_id']]
            assert not (e.is_plus and not w['is_plus']), f"Free workout {w['slug']} uses Plus exercise {e.slug}"
            assert LEVELS.index(e.level) <= LEVELS.index(w['level'])
    assert len({e.slug for e in exercises}) == len(exercises)
    assert len({w['slug'] for w in workouts}) == len(workouts)


# ======================================================================== database

def write(dsn: str, exercises: list[Ex], workouts: list[dict], rows: list[dict]):
    import psycopg
    with psycopg.connect(dsn) as conn, conn.cursor() as cur:
        cur.execute('CREATE TEMP TABLE ex_stage (LIKE exercises INCLUDING DEFAULTS) ON COMMIT DROP')
        cols = ('slug', 'name', 'search_name', 'base_id', 'variation', 'category', 'equipment', 'mechanic', 'force', 'level', 'primary_muscles',
                'secondary_muscles', 'instructions', 'tempo', 'tracking', 'met', 'met_source', 'default_sets', 'default_reps', 'default_seconds',
                'default_rest_seconds', 'visual_tag', 'photo_urls', 'source', 'is_plus')
        with cur.copy(f"COPY ex_stage ({', '.join(cols)}) FROM STDIN") as cp:
            for e in exercises:
                cp.write_row((e.slug, e.name, normalize(e.name), e.base_id, e.variation, e.category, e.equipment, e.mechanic, e.force, e.level,
                              e.primary, e.secondary, json.dumps(e.instructions, ensure_ascii=False), e.tempo, e.tracking, e.met, e.met_source,
                              e.sets, e.reps, e.seconds, e.rest, e.visual_tag, e.photos, e.source, e.is_plus))
        upd = ', '.join(f'{c} = EXCLUDED.{c}' for c in cols if c != 'slug')
        cur.execute(f"INSERT INTO exercises ({', '.join(cols)}) SELECT {', '.join(cols)} FROM ex_stage "
                    f"ON CONFLICT (slug) DO UPDATE SET {upd}, updated_at = now()")
        cur.execute('SELECT slug, id FROM exercises WHERE slug = ANY(%s)', ([e.slug for e in exercises],))
        ex_ids = dict(cur.fetchall())
        # Pictures already made for a movement apply to every exercise with that tag.
        cur.execute('UPDATE exercises x SET image_url = i.image_url, image_license = i.image_license FROM exercise_images i '
                    'WHERE x.visual_tag = i.visual_tag AND x.image_url IS DISTINCT FROM i.image_url')
        log(f'  exercises written: {len(ex_ids):,}')

        cur.execute('CREATE TEMP TABLE w_stage (LIKE workouts INCLUDING DEFAULTS) ON COMMIT DROP')
        wcols = ('slug', 'name', 'description', 'goal', 'level', 'place', 'focus', 'duration_minutes', 'exact_seconds', 'active_seconds',
                 'equipment', 'tags', 'kcal_per_kg', 'is_plus')
        with cur.copy(f"COPY w_stage ({', '.join(wcols)}) FROM STDIN") as cp:
            for w in workouts:
                cp.write_row(tuple(w[c] for c in wcols))
        wupd = ', '.join(f'{c} = EXCLUDED.{c}' for c in wcols if c != 'slug')
        cur.execute(f"INSERT INTO workouts ({', '.join(wcols)}) SELECT {', '.join(wcols)} FROM w_stage "
                    f"ON CONFLICT (slug) DO UPDATE SET {wupd}, updated_at = now()")
        cur.execute('SELECT slug, id FROM workouts WHERE slug = ANY(%s)', ([w['slug'] for w in workouts],))
        w_ids = dict(cur.fetchall())
        local_ex = {e.id: ex_ids[e.slug] for e in exercises}
        local_w = {w['id']: w_ids[w['slug']] for w in workouts}
        cur.execute('DELETE FROM workout_exercises WHERE workout_id = ANY(%s)', (list(w_ids.values()),))
        rcols = ('workout_id', 'position', 'group_no', 'block', 'exercise_id', 'sets', 'reps', 'work_seconds', 'rest_seconds',
                 'transition_seconds', 'tempo')
        with cur.copy(f"COPY workout_exercises ({', '.join(rcols)}) FROM STDIN") as cp:
            for r in rows:
                cp.write_row((local_w[r['workout_id']], r['position'], r['group_no'], r['block'], local_ex[r['exercise_id']], r['sets'],
                              r['reps'], r['work_seconds'], r['rest_seconds'], r['transition_seconds'], r['tempo']))
        conn.commit()
        log(f'  workouts written: {len(w_ids):,}; workout exercises: {len(rows):,}')


def load_raw(src: str) -> list[dict]:
    if src.startswith('http'):
        req = urllib.request.Request(src, headers={'User-Agent': 'NutiviliWorkoutImport/1.0'})
        return json.load(urllib.request.urlopen(req, timeout=120))
    return json.load(open(src, encoding='utf-8'))


def main(argv: list[str] | None = None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--exercises', default=FEDB_URL, help='free-exercise-db dist/exercises.json (file or URL)')
    ap.add_argument('--dry-run', action='store_true', help='build and check, write nothing')
    ap.add_argument('--seed', type=int, default=40000)
    ap.add_argument('--report', help='write the counts to this JSON file')
    a = ap.parse_args(argv)
    t0 = time.time()
    raw = load_raw(a.exercises)
    log(f'free-exercise-db: {len(raw):,} exercises read')
    exercises = build_exercises(raw)
    log(f'exercises: {len(exercises):,} ({sum(not e.is_plus for e in exercises):,} Free), by kind {dict(Counter(e.kind for e in exercises))}')
    workouts, rows = build_workouts(exercises, a.seed)
    check(exercises, workouts, rows)
    report = {
        'exercises': len(exercises), 'exercises_free': sum(not e.is_plus for e in exercises),
        'workouts': len(workouts), 'workouts_free': sum(not w['is_plus'] for w in workouts), 'workout_exercises': len(rows),
        'by_goal': dict(Counter(w['goal'] for w in workouts)), 'by_level': dict(Counter(w['level'] for w in workouts)),
        'by_place': dict(Counter(w['place'] for w in workouts)), 'max_timer_gap_seconds': max(abs(w['exact_seconds'] - w['duration_minutes'] * 60) for w in workouts),
        **{k: v for k, v in stats.items()},
    }
    log('checked:', json.dumps(report))
    if a.report:
        json.dump(report, open(a.report, 'w'), indent=1)
    dsn = os.getenv('DATABASE_URL')
    if a.dry_run or not dsn:
        log('dry run: nothing written' if a.dry_run else 'DATABASE_URL is not set: nothing written')
    else:
        write(dsn, exercises, workouts, rows)
    log(f'done in {time.time() - t0:.0f} s')


if __name__ == '__main__':
    main()
