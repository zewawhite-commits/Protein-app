import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { platesFor, usesBar } from './barPlates';
import { isLighter, makeLighter, nextLighter } from './lighterWeek';
import { areasOf } from '@/components/MuscleMap';
import { LIBRARY } from '@/data/exerciseLibrary';
import type { LiveExercise } from './liveWorkout';

describe('plate calculator', () => {
  it('loads each side', () => {
    expect(platesFor(100, 20, 'kg')).toEqual({ side: [25, 15], total: 100, short: 0 });
    expect(platesFor(62.5, 20, 'kg').side).toEqual([20, 1.25]);
    expect(platesFor(135, 45, 'lb').side).toEqual([45]); expect(platesFor(315, 45, 'lb').side).toEqual([45, 45, 45]);
  });
  it('never goes over, and says what is missing', () => {
    for (let t = 20; t <= 300; t += 0.5) { const r = platesFor(t, 20, 'kg'); expect(r.total).toBeLessThanOrEqual(t); expect(r.total + r.short).toBeCloseTo(t, 2); expect(r.short).toBeLessThan(2.5); }
    expect(platesFor(61, 20, 'kg')).toEqual({ side: [20], total: 60, short: 1 });
    expect(platesFor(100, 20, 'kg', [20, 10]).side).toEqual([20, 20]); expect(platesFor(10, 20, 'kg')).toEqual({ side: [], total: 20, short: 0 });
  });
  it('is offered for bar exercises only', () => {
    for (const n of ['Barbell Squat', 'Deadlift', 'EZ-Bar Curl', 'Power Clean', 'Barbell Hip Thrust']) expect(usesBar(n), n).toBe(true);
    for (const n of ['Dumbbell Bench Press', 'Push-Up', 'Kettlebell Deadlift', 'Lat Pulldown', 'Cable Row']) expect(usesBar(n), n).toBe(false);
  });
});

describe('lighter weeks', () => {
  const l = { every: 4, from: '2027-01-25' };
  it('comes round every fourth week', () => {
    expect(['2027-01-04', '2027-01-25', '2027-01-31', '2027-02-01', '2027-02-22', '2027-03-22'].map((d) => isLighter(l, d))).toEqual([false, true, true, false, true, true]);
    expect(nextLighter(l, '2027-01-04')).toBe('2027-01-25'); expect(nextLighter(l, '2027-01-26')).toBe('2027-02-22'); expect(nextLighter(l, '2027-02-10')).toBe('2027-02-22');
    expect(isLighter({ every: 0, from: '2027-01-25' }, '2027-02-22')).toBe(false); expect(nextLighter({ every: 0, from: '2027-01-25' }, '2027-01-26')).toBe(null); expect(isLighter(undefined, '2027-01-25')).toBe(false);
  });
  it('stays on the calendar across a clock change', () => { expect(isLighter({ every: 4, from: '2027-03-01' }, '2027-03-29')).toBe(true); expect(isLighter({ every: 4, from: '2027-03-01' }, '2027-04-05')).toBe(false); });
  it('cuts sets and weight, and leaves done sets, warm-ups and cardio alone', () => {
    const set = (x = {}) => ({ done: false, reps: 8, weightKg: 100, ...x }), ex = (x: Partial<LiveExercise>) => ({ key: 'a', name: 'Squat', kind: 'strength', sets: [set(), set(), set(), set(), set()], ...x }) as LiveExercise;
    const [a] = makeLighter([ex({})]); expect(a.sets).toHaveLength(3); expect(a.sets[0].weightKg).toBe(90); expect(a.sets[0].reps).toBe(8);
    expect(makeLighter([ex({ sets: [set({ type: 'warmup', weightKg: 40 }), set(), set(), set()] })])[0].sets.map((s) => s.weightKg)).toEqual([40, 90, 90]);
    expect(makeLighter([ex({ sets: [set({ done: true }), set()] })])[0].sets).toHaveLength(2); expect(makeLighter([ex({ sets: [set()] })])[0].sets).toHaveLength(1);
    expect(makeLighter([ex({ sides: true, sets: ['left', 'right', 'left', 'right', 'left', 'right'].map((side) => set({ side })) })])[0].sets.map((s) => s.side)).toEqual(['left', 'right', 'left', 'right']);
    const c = ex({ kind: 'cardio', sets: [], minutes: 20 }); expect(makeLighter([c])[0]).toEqual(c);
  });
});

describe('muscle picture', () => {
  it('knows every muscle name the exercises use', () => {
    const db = JSON.parse(readFileSync('public/data/exercises.json', 'utf8')).exercises as [string, string, string, string, number, string, string[], string[]][];
    const names = new Set([...db.flatMap((e) => [...e[6], ...e[7]]), ...LIBRARY.flatMap((e) => [...e.primary, ...e.secondary])]);
    // These aren't muscles, so there's nothing to colour in.
    expect([...names].filter((n) => !areasOf([n]).size && !/^(heart and lungs|mobility|balance)$/i.test(n))).toEqual([]);
  });
});
describe('our own exercises', () => {
  it('each has clear separate steps and a unique name', () => {
    const db = JSON.parse(readFileSync('public/data/exercises.json', 'utf8')).exercises as [string, string, string, string, number, string, string[], string[], string[]][];
    const own = db.filter((e) => e[0].startsWith('own_')); expect(own.length).toBeGreaterThan(70);
    for (const e of own) { expect(e[8].length, e[1]).toBeGreaterThanOrEqual(5); expect(e[6].length, e[1]).toBeGreaterThan(0); }
    expect(new Set(db.map((e) => e[1].toLowerCase())).size).toBe(db.length); expect(new Set(db.map((e) => e[0])).size).toBe(db.length);
    expect(db.filter((e) => e[8].length === 1).map((e) => e[1])).toEqual([]);
  });
});
