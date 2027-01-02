/**
 * Ramadan times: the person types their own suhoor and iftar times (from their mosque or calendar), and the
 * fasting card, meal names and reminders follow them. We never guess prayer times.
 */
import { sectionsFor, type MealSetup } from './meals';

export interface RamadanTimes { suhoor: string; iftar: string }
export const mins = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0); };
const clock = (min: number) => `${String(Math.floor((((min % 1440) + 1440) % 1440) / 60)).padStart(2, '0')}:${String((((min % 1440) + 1440) % 1440) % 60).padStart(2, '0')}`;
export const goodTimes = (r?: Partial<RamadanTimes> | null): r is RamadanTimes => !!r?.suhoor && !!r.iftar && mins(r.iftar) - mins(r.suhoor) >= 240;

/** Fasting now (until iftar) or eating time (until suhoor ends), and how far along it is. */
export function ramadanNow(r: RamadanTimes, now: Date): { fasting: boolean; until: string; left: number; share: number } {
  const n = now.getHours() * 60 + now.getMinutes(), s = mins(r.suhoor), i = mins(r.iftar);
  if (n >= s && n < i) return { fasting: true, until: r.iftar, left: i - n, share: (n - s) / (i - s) };
  const left = n < s ? s - n : 1440 - n + s;
  return { fasting: false, until: r.suhoor, left, share: 1 - left / (1440 - (i - s)) };
}
/** Meal reminders in Ramadan: half an hour before suhoor ends, and at iftar. Nothing about lunch. */
export const ramadanMeals = (r: RamadanTimes) => [
  { meal: 'breakfast' as const, time: clock(mins(r.suhoor) - 30), title: 'Suhoor ends soon', body: `Eat and drink before ${r.suhoor}.` },
  { meal: 'dinner' as const, time: r.iftar, title: 'Iftar time', body: 'Log it when you’re ready.' },
];

const NAMES = { breakfast: 'Suhoor', dinner: 'Iftar' } as const;
/** Breakfast and Dinner become Suhoor and Iftar. Food already logged stays in its meal, and a name the person chose themselves is kept. */
export function nameMeals(setup: MealSetup | undefined, perDay: number, on: boolean, r?: RamadanTimes): MealSetup | undefined {
  const names = { ...setup?.names }, times = { ...setup?.times };
  for (const m of ['breakfast', 'dinner'] as const) {
    if (on && !names[m]?.trim()) { names[m] = NAMES[m]; if (r) times[m] = m === 'breakfast' ? clock(mins(r.suhoor) - 30) : r.iftar; }
    else if (on && names[m] === NAMES[m] && r) times[m] = m === 'breakfast' ? clock(mins(r.suhoor) - 30) : r.iftar;
    else if (!on && names[m] === NAMES[m]) { delete names[m]; delete times[m]; }
  }
  if (!on && !setup) return undefined;
  return { ...(setup ?? { order: [...sectionsFor(undefined, perDay)], quick: true }), names, times };
}

/** The times to use now, or null when it's off or they don't make sense. */
export const ramadanOf = (r?: { on: boolean; suhoor: string; iftar: string }): RamadanTimes | null => (r?.on && goodTimes(r) ? r : null);
