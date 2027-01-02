import { expect, it } from 'vitest';
import { inQuiet } from './alertKinds';
import { steadyWeight } from './energy';
import { addDays } from './dates';
import { cleanWorkoutRequest, workoutPrompt } from './workout';
it('quiet hours use the person’s own clock and run over midnight', () => {
  const q = { from: '22:00', to: '07:00', tz: 'Asia/Dubai' }, at = (h: string) => Date.parse(`2027-01-02T${h}:00Z`);
  expect(inQuiet(q, at('18:00'))).toBe(true); expect(inQuiet(q, at('17:59'))).toBe(false); expect(inQuiet(q, at('02:59'))).toBe(true); expect(inQuiet(q, at('03:00'))).toBe(false);
  expect(inQuiet({ ...q, from: '13:00', to: '15:00' }, at('10:00'))).toBe(true); expect(inQuiet({ ...q, from: '13:00', to: '15:00' }, at('12:00'))).toBe(false);
  for (const bad of [undefined, null, {}, { ...q, tz: 'Nowhere/Here' }, { ...q, from: '25:00' }, { ...q, to: '22:00' }, 'x']) expect(inQuiet(bad, at('20:00'))).toBe(false);
});
it('a stalled weight is only mentioned when it really has stalled', () => {
  const today = '2027-01-02', w = (f: (i: number) => number, n = 9) => Array.from({ length: n }, (_, i) => ({ date: addDays(today, -3 * (n - 1 - i)), kg: f(i) })), me = { goalWeightKg: 70, age: 30 };
  expect(steadyWeight(w((i) => 80 + (i % 2 ? 0.4 : -0.4)), today, me)).toMatchObject({ weeks: 3, down: true });
  expect(steadyWeight(w((i) => 80 - i * 0.2), today, me)).toBeNull(); expect(steadyWeight(w(() => 80, 5), today, me)).toBeNull(); expect(steadyWeight(w(() => 70.5), today, me)).toBeNull();
  for (const p of [{ ...me, age: 16 }, { ...me, pregnant: true }, { age: 30 }, null]) expect(steadyWeight(w(() => 80), today, p)).toBeNull();
  expect(steadyWeight(w(() => 80), addDays(today, 10), me)).toBeNull();
});
it('equipment typed by hand reaches the workout request, and is kept short', () => {
  const r = cleanWorkoutRequest({ otherKit: `sandbag ${'x'.repeat(300)}` }); expect(r.otherKit).toHaveLength(120); expect(workoutPrompt(r)).toContain('I also have: sandbag'); expect(workoutPrompt(cleanWorkoutRequest({}))).not.toContain('I also have');
});
