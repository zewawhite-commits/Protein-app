import { addDays } from './dates';
import type { ExerciseType } from './exercise';

/** Race distances (km): the standard ones. */
export const RACES = [
  { id: 'super', name: 'Super sprint', swim: 0.4, bike: 10, run: 2.5, weeks: 8, start: 150 },
  { id: 'sprint', name: 'Sprint', swim: 0.75, bike: 20, run: 5, weeks: 12, start: 170 },
  { id: 'olympic', name: 'Olympic', swim: 1.5, bike: 40, run: 10, weeks: 16, start: 240 },
] as const;
export type RaceId = (typeof RACES)[number]['id'];
export const RACE_WEEKS = [8, 12, 16];
export interface TriSession { date: string; week: number; name: string; activity: ExerciseType; minutes: number; note: string }

const round5 = (n: number) => Math.max(15, Math.round(n / 5) * 5);
const dow = (d: string) => (new Date(`${d}T12:00:00`).getDay() + 6) % 7; // Monday = 0

/** Weeks that build up (about 7% more a week), every fourth one lighter, and the last one light before the race. */
export function weekMinutes(race: (typeof RACES)[number], weeks: number, week: number): number {
  if (week === weeks) return Math.round(race.start * 0.5);
  const easy = Math.floor((week - 1) / 4), builds = week - 1 - easy;
  const top = race.start * 1.07 ** builds;
  return Math.round(week % 4 === 0 ? top * 0.7 : top);
}

/** Which days each number of sessions uses, Monday = 0: always at least one full rest day. */
const DAYS: Record<number, { d: number; k: 'swim' | 'bike' | 'run' | 'brick' | 'strength'; part: number }[]> = {
  3: [{ d: 1, k: 'swim', part: 0.28 }, { d: 3, k: 'run', part: 0.27 }, { d: 5, k: 'brick', part: 0.45 }],
  4: [{ d: 0, k: 'swim', part: 0.2 }, { d: 2, k: 'run', part: 0.2 }, { d: 4, k: 'swim', part: 0.2 }, { d: 5, k: 'brick', part: 0.4 }],
  5: [{ d: 0, k: 'swim', part: 0.17 }, { d: 1, k: 'run', part: 0.17 }, { d: 3, k: 'bike', part: 0.2 }, { d: 4, k: 'swim', part: 0.16 }, { d: 5, k: 'brick', part: 0.3 }],
  6: [{ d: 0, k: 'swim', part: 0.16 }, { d: 1, k: 'run', part: 0.15 }, { d: 2, k: 'strength', part: 0.1 }, { d: 3, k: 'bike', part: 0.17 }, { d: 4, k: 'swim', part: 0.14 }, { d: 5, k: 'brick', part: 0.28 }],
};

/** Every session from `start` to race day. The race itself is the last item. */
export function triathlonPlan(raceId: RaceId, start: string, weeks: number, days: number): TriSession[] {
  const race = RACES.find((r) => r.id === raceId)!, out: TriSession[] = [];
  const monday = addDays(start, (7 - dow(start)) % 7);
  for (let w = 1; w <= weeks; w++) {
    const total = weekMinutes(race, weeks, w), last = w === weeks, easy = !last && w % 4 === 0;
    const add = (d: number, name: string, activity: ExerciseType, minutes: number, note: string) => out.push({ date: addDays(monday, (w - 1) * 7 + d), week: w, name, activity, minutes: round5(minutes), note });
    for (const s of DAYS[days] ?? DAYS[3]) {
      if (last && s.d >= 4) continue; // the last days before the race are rest
      const m = total * s.part, soft = last ? 'Short and easy. Save your legs for race day.' : easy ? 'Lighter week: keep it easy.' : '';
      if (s.k === 'swim') add(s.d, 'Swim', 'swim', m, soft || 'Easy lengths with short rests. Work on breathing and technique.');
      else if (s.k === 'run') add(s.d, 'Run', 'run', m, soft || 'Easy pace: you should be able to talk. Walk breaks are fine.');
      else if (s.k === 'bike') add(s.d, 'Bike', 'cycle', m, soft || 'Steady and easy, sitting comfortably.');
      else if (s.k === 'strength') add(s.d, 'Strength', 'weights', m, soft || 'Squats, lunges, rows and planks. Light and controlled.');
      else { add(s.d, 'Bike, then run', 'cycle', m * 0.72, soft || 'Go straight into the run after this ride.'); add(s.d, 'Run off the bike', 'run', m * 0.28, soft || 'Start slowly. Heavy legs are normal.'); }
    }
  }
  out.push({ date: addDays(monday, (weeks - 1) * 7 + 6), week: weeks, name: `${race.name} triathlon`, activity: 'run', minutes: 0, note: `Race day: swim ${race.swim * 1000} m, bike ${race.bike} km, run ${race.run} km.` });
  return out;
}
