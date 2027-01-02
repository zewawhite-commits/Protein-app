/** What to keep from Apple Health or Health Connect: workouts and nights the person hasn't logged themselves, each once. */
import { burnedKcal, type ExerciseEntry, type ExerciseType, type Intensity } from './exercise';
import type { SleepEntry } from './types';
import type { WorkoutLog } from './liveWorkout';
import { toKey } from './dates';

export interface PhoneWorkout { id: string; type: string; start: number; end: number; /** Seconds, without pauses, when the phone knows. */ seconds?: number; kcal?: number; metres?: number }
export interface SleepSpan { start: number; end: number; state: 'asleep' | 'awake' | 'inBed' }

const KIND: [RegExp, ExerciseType][] = [
  [/^(running|trackAndField|wheelchairRun)/i, 'run'], [/^(walking|wheelchair)/i, 'walk'], [/^(hiking|snowshoeing)/i, 'hike'], [/^(cycling|biking|handCycling)/i, 'cycle'],
  [/^(swimming|waterFitness|waterPolo)/i, 'swim'], [/strengthtraining|weightlifting|bench|deadlift|dumbbell|barbell|latPull|lunge|crunch|plank|calisthenics|coreTraining|backExtension/i, 'weights'],
  [/highIntensity|crossTraining|bootCamp|burpee|jumpRope|jumpingJack|mixedCardio/i, 'hiit'], [/yoga|pilates|barre|stretching|flexibility|taiChi|mindAndBody/i, 'yoga'], [/dance|dancing/i, 'dance'],
  [/football|soccer|basketball|tennis|badminton|baseball|softball|cricket|hockey|volleyball|handball|rugby|squash|racquetball|lacrosse|boxing|kickboxing|martialArts|wrestling|pickleball|golf|fencing/i, 'sport'],
];
/** Not exercise: a rest, a breathing session or the change between two sports. */
const NOT = /^(transition|guidedBreathing|meditation|preparationAndRecovery|cooldown|fishing|hunting)$/;
const words = (t: string) => { const w = t.replace(/([A-Z])/g, ' $1').toLowerCase().trim(); return w.charAt(0).toUpperCase() + w.slice(1); };
export const importId = (id: string) => `health:${id}`;

/** New workouts from the phone. One that overlaps a workout done in the app, repeats one typed for that day, or was deleted before is left out. */
export function workoutsToAdd(read: PhoneWorkout[], have: { exercises: ExerciseEntry[]; logs: Pick<WorkoutLog, 'startedAt' | 'minutes'>[]; deleted: Record<string, number> }, kg: number, source: 'healthkit' | 'healthconnect'): ExerciseEntry[] {
  const out: ExerciseEntry[] = [], taken: { start: number; end: number }[] = have.logs.map((l) => ({ start: l.startedAt, end: l.startedAt + l.minutes * 60_000 }));
  const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }) => Math.min(a.end, b.end) - Math.max(a.start, b.start) > Math.min(a.end - a.start, b.end - b.start) / 2;
  const typed = new Set<string>();
  for (const w of [...read].sort((a, b) => (b.kcal ?? 0) - (a.kcal ?? 0) || a.start - b.start)) {
    const id = importId(w.id), minutes = Math.round((w.seconds ?? (w.end - w.start) / 1000) / 60);
    if (NOT.test(w.type) || minutes < 1 || minutes > 1440 || have.deleted[id]) continue;
    if (have.exercises.some((x) => x.externalId === w.id || x.id === id)) { taken.push(w); continue; }
    if (taken.some((t) => overlaps(w, t))) continue; // a watch and a phone app often record the same run
    const date = toKey(new Date(w.start)), type = KIND.find(([re]) => re.test(w.type))?.[1] ?? 'other';
    const mine = have.exercises.find((x) => x.date === date && x.type === type && !x.externalId && !typed.has(x.id) && Math.abs(x.minutes - minutes) <= Math.max(5, minutes * 0.25));
    if (mine) { typed.add(mine.id); continue; }
    taken.push(w);
    const intensity: Intensity = 'medium', known = (w.kcal ?? 0) >= 1;
    out.push({
      id, externalId: w.id, source, date, type, intensity, minutes, kcal: known ? Math.round(w.kcal!) : burnedKcal(type, intensity, minutes, kg), manual: known,
      ...(type === 'other' ? { detail: { name: words(w.type) } } : {}), ...(w.metres && w.metres > 0 ? { km: Math.round(w.metres / 10) / 100 } : {}),
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

const hhmm = (t: number) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
/** Each night's sleep by the day they woke up. Time awake and time only lying in bed don't count, and two devices recording the same night count once. */
export function nightsFrom(spans: SleepSpan[]): Record<string, { hours: number; bed: string; wake: string }> {
  const joined: { start: number; end: number }[] = [];
  for (const s of spans.filter((x) => x.state === 'asleep' && x.end > x.start).sort((a, b) => a.start - b.start)) {
    const last = joined.at(-1);
    if (last && s.start <= last.end) last.end = Math.max(last.end, s.end); else joined.push({ start: s.start, end: s.end });
  }
  const blocks: { start: number; end: number; slept: number }[] = [];
  for (const j of joined) {
    const last = blocks.at(-1);
    if (last && j.start - last.end <= 90 * 60_000) { last.end = j.end; last.slept += j.end - j.start; } else blocks.push({ ...j, slept: j.end - j.start });
  }
  const out: Record<string, { hours: number; bed: string; wake: string; slept: number }> = {};
  for (const b of blocks) {
    const hours = b.slept / 3_600_000, date = toKey(new Date(b.end));
    if (hours < 3 || hours > 16) continue; // shorter is a nap or a gap in the recording
    if (!out[date] || b.slept > out[date].slept) out[date] = { hours, bed: hhmm(b.start), wake: hhmm(b.end), slept: b.slept };
  }
  return Object.fromEntries(Object.entries(out).map(([d, { slept: _s, ...n }]) => [d, n]));
}
/** Nights to save: never over one the person typed or removed. */
export function nightsToSave(nights: ReturnType<typeof nightsFrom>, have: Record<string, SleepEntry>): [string, { hours: number; bed: string; wake: string }][] {
  return Object.entries(nights).filter(([d, n]) => {
    const old = have[d];
    if (!old) return true;
    if (old.source === 'phone') return Math.abs(old.hours - n.hours) > 0.05 || old.bed !== n.bed || old.wake !== n.wake;
    return !old.source && !old.hours && !!old.naps?.length; // only a nap logged so far
  });
}
