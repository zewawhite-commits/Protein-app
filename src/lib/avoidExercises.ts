import type { Settings } from './types';
type Kept = Pick<Settings, 'avoidExercises' | 'restExercises'>;

/** Exercises to leave out of plans and swaps today: the "never" list, plus those being rested until a later day. */
export function avoidedExercises(s: Kept, today: string): string[] {
  const resting = Object.entries(s.restExercises ?? {}).filter(([, until]) => until > today).map(([name]) => name);
  return [...new Set([...(s.avoidExercises ?? []), ...resting])];
}
/** The day a rested exercise comes back, or null when it isn't being rested. */
export const restedUntil = (s: Kept, name: string, today: string): string | null => { const d = s.restExercises?.[name]; return d && d > today ? d : null; };
/** Rest an exercise until a day, or bring it back with null. Past rests are cleared at the same time. */
export function restExercise(s: Kept, name: string, until: string | null, today: string): Record<string, string> {
  const left = Object.fromEntries(Object.entries(s.restExercises ?? {}).filter(([n, d]) => n !== name && d > today));
  return until ? { ...left, [name]: until } : left;
}
