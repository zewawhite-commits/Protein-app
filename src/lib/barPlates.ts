/** Which plates to put on each side of the bar for a total weight. Worked in the person's own unit (kg or lb). */
export const PLATES = { kg: [25, 20, 15, 10, 5, 2.5, 1.25], lb: [45, 35, 25, 10, 5, 2.5] } as const;
export const BARS = { kg: [20, 15, 10, 7], lb: [45, 35, 25, 15] } as const;
export interface Loading { side: number[]; total: number; /** What can't be made with these plates (0 when it's exact). */ short: number }

/** `own` is the sizes they have; plenty of each. Never goes over the target. */
export function platesFor(target: number, bar: number, unit: 'kg' | 'lb', own: readonly number[] = PLATES[unit]): Loading {
  let left = Math.round(((target - bar) / 2) * 1000);
  if (!(left > 0)) return { side: [], total: bar, short: 0 };
  const side: number[] = [];
  for (const p of [...own].sort((a, b) => b - a)) while (left >= Math.round(p * 1000) && side.length < 20) { side.push(p); left -= Math.round(p * 1000); }
  const total = Math.round((bar + side.reduce((a, p) => a + p, 0) * 2) * 100) / 100;
  return { side, total, short: Math.round((target - total) * 100) / 100 };
}

/** Exercises done with a loaded bar. */
export const usesBar = (name: string, equipment?: readonly string[]) => (equipment?.some((e) => /barbell|ez bar|^rack$/i.test(e)) ?? false)
  || (/\b(barbell|ez-?bar|back squat|front squat|deadlift|bench press|military press|power clean|hang clean|clean and jerk|snatch|t-bar|hip thrust)\b/i.test(name) && !/\b(dumbbell|db|kettlebell|machine|smith|cable|band|bodyweight|single-leg|b-stance)/i.test(name));
