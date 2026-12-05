-- Nutivili workouts V1: 5,000 exercises, 35,000 workouts, and people's workout sessions.
-- Safe to run again (IF NOT EXISTS everywhere). Run after schema.sql (it needs pg_trgm).
--
-- Free and Plus: is_plus = TRUE means the workout (or exercise) is part of Plus. About 60% of workouts are Free.
-- Exercises come from free-exercise-db (github.com/yuhonas/free-exercise-db, Unlicense), plus our own variations
-- of them (tempo, grip, stance, single-arm, band, interval and hold versions) and cardio at set speeds or efforts.
-- Calories: MET values from the 2011 Compendium of Physical Activities; kcal = MET x 3.5 x kg / 200 x active minutes.

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN CREATE TYPE exercise_level AS ENUM ('beginner', 'intermediate', 'expert'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
-- How a set is recorded: weight and reps, reps only, a timed effort, a timed hold, or distance and time.
DO $$ BEGIN CREATE TYPE tracking_mode AS ENUM ('weight_reps', 'reps', 'time', 'hold', 'distance_time'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE workout_goal AS ENUM ('strength', 'muscle', 'fat_loss', 'endurance', 'hiit', 'mobility'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE workout_place AS ENUM ('home_bodyweight', 'home_equipment', 'gym', 'outdoor'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS exercises (
  id                  BIGSERIAL PRIMARY KEY,
  slug                TEXT NOT NULL UNIQUE,          -- stable key, e.g. "barbell-squat--tempo-3-1-1-0"
  name                TEXT NOT NULL,
  search_name         TEXT NOT NULL,                 -- lower case, plain letters, for search
  base_id             TEXT,                          -- the free-exercise-db id it comes from (NULL for none)
  variation           TEXT,                          -- NULL for the original, e.g. 'tempo 3-1-1-0', 'wide grip', 'tabata 20/10'
  category            TEXT NOT NULL CHECK (category IN ('strength', 'powerlifting', 'olympic weightlifting', 'strongman', 'plyometrics', 'stretching', 'cardio')),
  equipment           TEXT,                          -- free-exercise-db names: barbell, dumbbell, body only, cable, bands, ...
  mechanic            TEXT CHECK (mechanic IS NULL OR mechanic IN ('compound', 'isolation')),
  force               TEXT CHECK (force IS NULL OR force IN ('push', 'pull', 'static')),
  level               exercise_level NOT NULL,
  primary_muscles     TEXT[] NOT NULL DEFAULT '{}',
  secondary_muscles   TEXT[] NOT NULL DEFAULT '{}',
  instructions        JSONB NOT NULL,                -- ["step one", "step two", ...]
  tempo               TEXT CHECK (tempo IS NULL OR tempo ~ '^\d-\d-\d-\d$'),  -- lower-pause-lift-pause, in seconds
  tracking            tracking_mode NOT NULL,
  met                 NUMERIC(4,1) NOT NULL CHECK (met BETWEEN 1 AND 20),
  met_source          TEXT NOT NULL,                 -- which Compendium activity the MET is from
  default_sets        INT NOT NULL CHECK (default_sets BETWEEN 1 AND 10),
  default_reps        INT CHECK (default_reps IS NULL OR default_reps BETWEEN 1 AND 100),
  default_seconds     INT CHECK (default_seconds IS NULL OR default_seconds BETWEEN 5 AND 3600),
  default_rest_seconds INT NOT NULL CHECK (default_rest_seconds BETWEEN 0 AND 600),
  visual_tag          TEXT NOT NULL,                 -- the movement the picture shows (variations share their original's picture)
  photo_urls          TEXT[] NOT NULL DEFAULT '{}',  -- real photos from free-exercise-db (Unlicense)
  image_url           TEXT,                          -- our own picture (colab_exercise_images.py, Cloudflare R2)
  image_license       TEXT,
  source              TEXT NOT NULL,                 -- 'free-exercise-db' or 'nutivili'
  is_plus             BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS exercises_search_trgm ON exercises USING gin (search_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS exercises_muscles     ON exercises USING gin (primary_muscles);
CREATE INDEX IF NOT EXISTS exercises_browse      ON exercises (category, equipment, level);
CREATE INDEX IF NOT EXISTS exercises_tag         ON exercises (visual_tag);

-- One picture per movement, shared by every exercise with that visual_tag.
CREATE TABLE IF NOT EXISTS exercise_images (
  visual_tag     TEXT PRIMARY KEY,
  image_url      TEXT NOT NULL,
  image_license  TEXT NOT NULL,                      -- 'open_ai_free' = made with FLUX.1-schnell (Apache 2.0)
  prompt         TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS workouts (
  id                BIGSERIAL PRIMARY KEY,
  slug              TEXT NOT NULL UNIQUE,
  name              TEXT NOT NULL,
  description       TEXT NOT NULL,
  goal              workout_goal NOT NULL,
  level             exercise_level NOT NULL,
  place             workout_place NOT NULL,
  focus             TEXT NOT NULL CHECK (focus IN ('full_body', 'upper', 'lower', 'push', 'pull', 'core')),
  duration_minutes  INT NOT NULL CHECK (duration_minutes BETWEEN 5 AND 120),
  exact_seconds     INT NOT NULL CHECK (exact_seconds > 0),  -- every work, rest and change-over added up
  active_seconds    INT NOT NULL CHECK (active_seconds > 0), -- work only
  equipment         TEXT[] NOT NULL DEFAULT '{}',
  tags              TEXT[] NOT NULL DEFAULT '{}',            -- "goal:place", "focus:lower", "equipment:dumbbell", ...
  kcal_per_kg       NUMERIC(6,3) NOT NULL,                   -- planned kcal for 1 kg of body weight (x weight = estimate)
  is_plus           BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS workouts_browse ON workouts (goal, level, place, duration_minutes, is_plus);
CREATE INDEX IF NOT EXISTS workouts_tags   ON workouts USING gin (tags);

-- The exercises in a workout, in order. Exercises with the same group_no are done together as a superset or
-- circuit: one set of each in turn, then the group's rest, for `sets` rounds.
CREATE TABLE IF NOT EXISTS workout_exercises (
  workout_id          BIGINT NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
  position            INT NOT NULL CHECK (position >= 1),
  group_no            INT NOT NULL CHECK (group_no >= 1),
  block               TEXT NOT NULL CHECK (block IN ('warm_up', 'main', 'cool_down')),
  exercise_id         BIGINT NOT NULL REFERENCES exercises(id),
  sets                INT NOT NULL CHECK (sets BETWEEN 1 AND 10),
  reps                INT CHECK (reps IS NULL OR reps BETWEEN 1 AND 100),
  work_seconds        INT NOT NULL CHECK (work_seconds BETWEEN 5 AND 3600),  -- one set (for reps: reps x seconds per rep)
  rest_seconds        INT NOT NULL CHECK (rest_seconds BETWEEN 0 AND 600),   -- between sets (or rounds, on the group's last exercise)
  transition_seconds  INT NOT NULL CHECK (transition_seconds BETWEEN 0 AND 300), -- moving on to the next exercise
  tempo               TEXT,
  PRIMARY KEY (workout_id, position)
);
CREATE INDEX IF NOT EXISTS workout_exercises_exercise ON workout_exercises (exercise_id);

-- People's workouts: started, sets logged, finished. user_id is the Supabase user id.
CREATE TABLE IF NOT EXISTS workout_sessions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         TEXT NOT NULL,
  workout_id      BIGINT REFERENCES workouts(id) ON DELETE SET NULL,
  started_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at    TIMESTAMPTZ,
  body_weight_kg  NUMERIC(5,1),
  active_seconds  INT,
  kcal            NUMERIC(7,1)
);
CREATE INDEX IF NOT EXISTS workout_sessions_user ON workout_sessions (user_id, started_at DESC);

CREATE TABLE IF NOT EXISTS workout_set_logs (
  session_id   UUID NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
  exercise_id  BIGINT NOT NULL REFERENCES exercises(id),
  set_no       INT NOT NULL CHECK (set_no BETWEEN 1 AND 50),
  reps         INT CHECK (reps IS NULL OR reps BETWEEN 0 AND 500),
  weight_kg    NUMERIC(6,2) CHECK (weight_kg IS NULL OR weight_kg BETWEEN 0 AND 1000),
  seconds      INT CHECK (seconds IS NULL OR seconds BETWEEN 0 AND 86400),
  distance_m   NUMERIC(8,1) CHECK (distance_m IS NULL OR distance_m BETWEEN 0 AND 1000000),
  rpe          NUMERIC(3,1) CHECK (rpe IS NULL OR rpe BETWEEN 1 AND 10),
  logged_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, exercise_id, set_no)
);

-- The API reads and writes with the server's own connection; nobody reaches these tables directly.
ALTER TABLE exercises         ENABLE ROW LEVEL SECURITY;
ALTER TABLE exercise_images   ENABLE ROW LEVEL SECURITY;
ALTER TABLE workouts          ENABLE ROW LEVEL SECURITY;
ALTER TABLE workout_exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE workout_sessions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE workout_set_logs  ENABLE ROW LEVEL SECURITY;
