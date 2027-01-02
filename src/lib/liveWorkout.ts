/**
 * Live workouts: start blank, from a routine or from the AI guide; tick sets, rest timer,
 * add / replace / skip / reorder exercises; finish to save a session to history.
 * Exercise guides are written instructions (no videos, no AI-generated images).
 */

export type ExerciseKind = 'strength' | 'cardio' | 'time';
export interface CustomExercise { id: string; name: string; muscle: string; category: ExerciseKind; equipment: string; createdAt: number; updatedAt?: number }
/** Warm-up sets don't count towards records or volume; drop and to-failure sets are marked as such. */
export type SetType = 'warmup' | 'working' | 'drop' | 'failure';
export const SET_TYPES: Record<SetType, { short: string; label: string }> = {
  warmup: { short: 'W', label: 'Warm-up' }, working: { short: '', label: 'Working' }, drop: { short: 'D', label: 'Drop set' }, failure: { short: 'F', label: 'To failure' },
};
export interface LiveSet {
  weightKg?: number; reps?: number; seconds?: number; done: boolean;
  /** Default: a working set. */
  type?: SetType;
  /** For one-side exercises: which side this set was. */
  side?: 'left' | 'right';
  /** Help from a machine or band (assisted pull-up, dip): kg taken off your body weight. */
  assistKg?: number;
  /** How hard it was: RPE 1–10, or reps left in reserve. */
  rpe?: number; rir?: number;
  note?: string;
}
export interface LiveExercise {
  key: string; name: string; muscle: string; kind: ExerciseKind; sets: LiveSet[]; minutes?: number; km?: number; note?: string; skipped?: boolean;
  /** Cardio extras: incline (%), resistance level, average heart rate (bpm). Pace and speed come from minutes and km. */
  incline?: number; resistance?: number; heartRate?: number;
  /** Rest after each set of this exercise (seconds); else the workout's rest length. */
  rest?: number;
  /** Exercises with the same group letter are a superset or circuit: one set of each in turn. */
  group?: string;
  /** Where it sits: warm-up, main part or cool-down. */
  block?: 'warm_up' | 'main' | 'cool_down';
  /** Log left and right sides separately. */
  sides?: boolean;
  /** From the workout library: its id, MET value (for calories), tempo and equipment. */
  exerciseId?: number; met?: number; tempo?: string; equipment?: string; photo?: string;
}
export type Feel = 'easy' | 'right' | 'hard';
/** One step of a guided workout: work on an exercise (by key and set number) or rest. */
export interface GuideStep { type: 'work' | 'set_rest' | 'transition_rest'; seconds: number; key?: string; set?: number; reps?: number | null }
export interface ActiveWorkout {
  name: string; startedAt: number; pausedAt?: number; pausedMs: number; rest: number; exercises: LiveExercise[]; note?: string; feel?: Feel; /** Cut down for a lighter week. */ lighter?: boolean;
  /** Library workout id and its follow-along timer (optional). */
  workoutId?: number; routineId?: string; /** The workout programme and which of its days this is. */ planId?: string; planDay?: number; guide?: { steps: GuideStep[]; index: number; stepStartedAt: number | null; stepSpent: number };
}
export interface WorkoutLog { id: string; date: string; name: string; startedAt: number; minutes: number; exercises: LiveExercise[]; note?: string; feel?: Feel; planId?: string; planDay?: number; createdAt: number; updatedAt?: number }

/** Ticking a set off with its boxes empty saves the numbers shown in grey: last time's. */
export const fillFrom = (s: LiveSet, prev?: LiveSet): LiveSet => (prev ? { ...s, ...(s.weightKg == null && prev.weightKg ? { weightKg: prev.weightKg } : {}), ...(s.reps == null && prev.reps ? { reps: prev.reps } : {}), ...(s.seconds == null && prev.seconds ? { seconds: prev.seconds } : {}) } : s);

/** Seconds the workout has been running (pauses don't count). */
export function elapsed(w: ActiveWorkout, now = Date.now()): number {
  const end = w.pausedAt ?? now;
  return Math.max(0, Math.round((end - w.startedAt - w.pausedMs) / 1000));
}
export const clock = (s: number) => `${Math.floor(s / 3600) ? `${Math.floor(s / 3600)}:` : ''}${String(Math.floor((s % 3600) / 60)).padStart(Math.floor(s / 3600) ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`;

/** Estimated one-rep max (Epley), for spotting personal records. An estimate, labelled as such. */
export const est1rm = (kg: number, reps: number) => (reps <= 1 ? kg : kg * (1 + reps / 30));

/** Sets that count for records and volume: done, and not warm-ups. */
export const countsSet = (s: LiveSet) => s.done && s.type !== 'warmup';

/** kg × reps over the sets that count. Assisted sets don't add volume (the machine took part of the load). */
export const volumeOf = (e: LiveExercise) => e.sets.reduce((a, s) => a + (countsSet(s) && !s.assistKg ? (s.weightKg ?? 0) * (s.reps ?? 0) : 0), 0);

/** Pace (min per km) and speed (km/h) from time and distance; null when either is missing. */
export function paceOf(minutes?: number, km?: number): { pace: string; speed: number } | null {
  if (!minutes || !km) return null;
  const secPerKm = Math.round((minutes * 60) / km);
  return { pace: `${Math.floor(secPerKm / 60)}:${String(secPerKm % 60).padStart(2, '0')}`, speed: Math.round((km / (minutes / 60)) * 10) / 10 };
}

export const CATEGORY_LABEL: Record<ExerciseKind, string> = { strength: 'Sets & reps', cardio: 'Time & distance', time: 'Timed' };

/**
 * Read a pasted workout plan ("Squat 3x8 60kg", "Bench press – 4 sets of 10 @ 50 kg",
 * "Plank 3 x 45s") into routine exercises. Lines that don't look like exercises are skipped.
 */
export function parseRoutineText(text: string): { name: string; sets: number; reps: string; weightKg?: number }[] {
  return text.split(/\n|;/).map((l) => l.replace(/^[\s\-•*\d.)]+(?=[a-z])/i, '').trim()).filter((l) => l.length > 2).map((l) => {
    const sxr = /(\d+)\s*(?:x|×|sets? of)\s*(\d+(?:\s*-\s*\d+)?)\s*(s|sec|secs|seconds|reps?)?/i.exec(l);
    const kg = /(\d+(?:[.,]\d+)?)\s*(kg|kgs|lb|lbs)\b/i.exec(l);
    const name = l.split(/\s+[-–]\s+|\s*[–:@(]\s*|\s+\d/)[0].trim();
    if (!name || !sxr) return null;
    const w = kg ? Number(kg[1].replace(',', '.')) * (/lb/i.test(kg[2]) ? 0.45359237 : 1) : undefined;
    return { name: name.slice(0, 40), sets: Math.min(20, Number(sxr[1])), reps: `${sxr[2].replace(/\s/g, '')}${sxr[3] && /^s/i.test(sxr[3]) ? 's' : ''}`, ...(w ? { weightKg: Math.round(w * 1000) / 1000 } : {}) };
  }).filter((x): x is NonNullable<typeof x> => !!x);
}

/** The next set type when the set number is tapped: working → warm-up → drop → to failure → working. */
export const nextSetType = (t: SetType = 'working'): SetType => (({ working: 'warmup', warmup: 'drop', drop: 'failure', failure: 'working' }) as const)[t];

/** Turn left/right logging on (each set becomes a left and a right set) or off (one set each again). */
export function withSides(e: LiveExercise, on: boolean): LiveExercise {
  if (on) return { ...e, sides: true, sets: e.sets.flatMap((s) => (s.side ? [s] : [{ ...s, side: 'left' as const }, { ...s, side: 'right' as const, done: false }])) };
  return { ...e, sides: false, sets: e.sets.filter((s) => s.side !== 'right').map(({ side: _s, ...rest }) => rest) };
}

// ---- follow-along timer ------------------------------------------------------------------------------

/** Seconds spent on the current step and seconds left (never below 0). */
export function guideClock(w: ActiveWorkout, now = Date.now()): { spent: number; left: number; running: boolean } {
  const g = w.guide;
  if (!g || g.index >= g.steps.length) return { spent: 0, left: 0, running: false };
  const spent = g.stepSpent + (g.stepStartedAt != null ? (now - g.stepStartedAt) / 1000 : 0);
  return { spent, left: Math.max(0, Math.ceil(g.steps[g.index].seconds - spent)), running: g.stepStartedAt != null };
}

/** Start or pause the follow-along timer. */
export function guideToggle(w: ActiveWorkout, now = Date.now()): ActiveWorkout {
  const g = w.guide;
  if (!g) return w;
  return g.stepStartedAt != null
    ? { ...w, guide: { ...g, stepSpent: g.stepSpent + (now - g.stepStartedAt) / 1000, stepStartedAt: null } }
    : { ...w, guide: { ...g, stepStartedAt: now } };
}

/** Move to the next step (or back one). Moving on from a work step can tick that set as done. Keeps running if it was. */
export function guideMove(w: ActiveWorkout, by: 1 | -1, markDone: boolean, now = Date.now()): ActiveWorkout {
  const g = w.guide;
  if (!g) return w;
  const step = g.steps[g.index];
  let exercises = w.exercises;
  if (by === 1 && markDone && step?.type === 'work' && step.key && step.set) {
    exercises = exercises.map((e) => (e.key === step.key ? { ...e, sets: e.sets.map((s, i) => (i === step.set! - 1 ? { ...s, done: true } : s)) } : e));
  }
  const index = Math.max(0, Math.min(g.steps.length, g.index + by));
  return { ...w, exercises, guide: { ...g, index, stepSpent: 0, stepStartedAt: g.stepStartedAt != null && index < g.steps.length ? now : null } };
}

/** Does this step end by itself? Rests and timed work do; a set of reps waits for "Done". */
export function guideAuto(w: ActiveWorkout, step: GuideStep): boolean {
  if (step.type !== 'work') return true;
  const e = w.exercises.find((x) => x.key === step.key);
  return !!e && (e.kind === 'time' || e.kind === 'cardio' || !step.reps);
}

/** "3 × 10 at 20 kg, 30 Dec": the latest finished workout with this exercise, or null. */
export function lastDone(logs: WorkoutLog[], name: string, kg: (v: number) => string): string | null {
  const n = name.trim().toLowerCase();
  for (const l of [...logs].sort((a, b) => b.startedAt - a.startedAt)) {
    const sets = l.exercises.find((e) => e.name.trim().toLowerCase() === n)?.sets.filter((x) => countsSet(x) && (x.reps || x.seconds));
    if (!sets?.length) continue;
    const reps = sets.map((x) => x.reps ?? 0), top = Math.max(...sets.map((x) => x.weightKg ?? 0));
    const what = reps.some(Boolean) ? (new Set(reps).size === 1 ? `${sets.length} × ${reps[0]}` : `${reps.join(', ')} reps`) : `${sets.length} × ${Math.max(...sets.map((x) => x.seconds ?? 0))} s`;
    return `${what}${top ? ` at ${kg(top)}` : ''}, ${new Date(l.startedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;
  }
  return null;
}
