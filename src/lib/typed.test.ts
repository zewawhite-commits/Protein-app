import { expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { typed, typedNumber } from './typed';
import { distIn, distOut, loadIn, loadOut } from './useUnits';
import { alternativesFor, findExercise } from '@/data/exerciseLibrary';
import { fillFrom, parseRoutineText } from './liveWorkout';

it('reads a comma as a decimal point, never as nothing', () => {
  expect(typed('3,5')).toBe('3.5'); expect(typed('22.')).toBe('22.'); expect(typed('1.2.3')).toBe('1.23'); expect(typed('12 kg')).toBe('12');
  expect(typedNumber('3,5')).toBe(3.5); expect(typedNumber('')).toBeUndefined(); expect(typedNumber('.')).toBeUndefined(); expect(typedNumber('0')).toBe(0);
});
it('pounds and miles come back exactly as typed', () => {
  for (let v = 2.5; v < 600; v += 2.5) expect(loadOut(loadIn(v, true), true)).toBe(v);
  for (let v = 0.1; v < 30; v += 0.1) expect(distOut(distIn(Math.round(v * 10) / 10, true), true)).toBe(Math.round(v * 10) / 10);
  expect(loadOut(parseRoutineText('Squat 3x8 135lb')[0].weightKg!, true)).toBe(135);
});
it('ticking an empty set saves the numbers shown from last time, and keeps what was typed', () => {
  expect(fillFrom({ done: false }, { done: true, weightKg: 60, reps: 8 })).toMatchObject({ weightKg: 60, reps: 8 });
  expect(fillFrom({ done: false, reps: 5 }, { done: true, weightKg: 60, reps: 8 })).toMatchObject({ weightKg: 60, reps: 5 });
  expect(fillFrom({ done: false })).toEqual({ done: false });
});
it('an exercise marked "don’t suggest" is never an alternative', () => {
  const squat = findExercise('Goblet squat') ?? findExercise('Bodyweight squat')!, first = alternativesFor(squat)[0];
  expect(alternativesFor(squat, { avoid: [first.name] }).map((x) => x.name)).not.toContain(first.name);
});
it('no number box shows the saved number back while it is being typed (that turned 22.5 into 225)', () => {
  const files: string[] = [], walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.tsx')) files.push(p); } };
  walk(join(__dirname, '..'));
  const bad = files.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/<input[^>]*inputMode="decimal"[^>]*value=\{[^}]*\?\? ''\}[^/]*?Number\(/g)].map((m) => `${f.split('/src/')[1]}: ${m[0].slice(0, 90)}`));
  expect(bad).toEqual([]);
  expect(files.filter((f) => /\[\^\\d\.\]/.test(readFileSync(f, 'utf8'))).map((f) => f.split('/src/')[1]).filter((f) => !/Amount|Coach\.tsx/.test(f))).toEqual([]);
});
