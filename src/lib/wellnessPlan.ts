/** Habit, drinking and mobility routines: suggestions, wording and today's tick. */
import { fromKey } from './dates';
import type { WellnessKind, WellnessPlan } from './planShelf';
import { LIBRARY } from '@/data/exerciseLibrary';

const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const daysList = (d?: number[]) => (!d?.length || d.length === 7 ? 'Every day' : d.length === 1 ? `${DAY[d[0]]}s` : [...d].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((x) => DAY[x].slice(0, 3)).join(', '));
export const isDay = (p: Pick<WellnessPlan, 'weekdays'>, key: string) => !p.weekdays?.length || p.weekdays.includes(fromKey(key).getDay());
export const KIND_TITLE: Record<WellnessKind, string> = { habit: 'Habit routine', hydration: 'Hydration plan', mobility: 'Mobility routine' };
export const HABITS = ['Add vegetables to one meal', 'Walk for 10 minutes after a meal', 'Have a glass of water when I wake up', 'Put my phone away 30 minutes before bed', 'Go to bed at the same time', 'Prepare tomorrow’s lunch', 'Log my meals', 'Stretch for 5 minutes'];
export const MOVES = LIBRARY.filter((e) => e.category === 'mobility' || e.category === 'flexibility');
/** The day's goal split into drinks of the same size, tied to moments of the day. */
export function drinks(goalMl: number, times: number): string[] {
  const at = ['When you wake up', 'With breakfast', 'Mid-morning', 'Before lunch', 'With lunch', 'Mid-afternoon', 'Before dinner', 'With dinner'];
  const pick = Array.from({ length: times }, (_, i) => at[Math.round((i * (at.length - 1)) / Math.max(1, times - 1))]);
  const each = Math.floor(goalMl / times / 10) * 10;
  return pick.map((p, i) => `${p}: ${i === times - 1 ? goalMl - each * (times - 1) : each} ml`);
}
