import { describe, expect, it } from 'vitest';
import { addSaid, digits, matchExercise, parseSets, placeSets, type SaidRow } from './saySets';
import { LIBRARY, findExercise } from '@/data/exerciseLibrary';

describe('saying your sets', () => {
  it('turns spoken numbers into digits', () => {
    expect(digits('three sets of ten at one hundred and twenty two point five kilos')).toBe('3 sets of 10 at 122.5 kilos');
    expect(digits('twenty five reps')).toBe('25 reps');
    expect(digits('three ten')).toBe('3 10');
  });
  it.each([
    ['bench press 3 sets of 10 at 60 kilos', { name: 'bench press', sets: 3, reps: 10, kg: 60 }],
    ['three sets of ten bench press at sixty kilos', { name: 'bench press', sets: 3, reps: 10, kg: 60 }],
    ['I did squats 5x5 100kg', { name: 'squats', sets: 5, reps: 5, kg: 100 }],
    ['12 reps at 22.5 kg', { name: '', sets: 1, reps: 12, kg: 22.5 }],
    ['push ups 3 sets of 15', { name: 'push ups', sets: 3, reps: 15 }],
    ['plank for 45 seconds', { name: 'plank', sets: 1, seconds: 45 }],
    ['plank 3 sets of 1 minute', { name: 'plank', sets: 3, seconds: 60 }],
  ])('%s', (said, want) => expect(parseSets(said)).toEqual([want]));
  it('uses pounds when they say pounds or train in pounds', () => {
    expect(parseSets('deadlift 5 reps at 225 pounds')[0].kg).toBeCloseTo(102.058, 2);
    expect(parseSets('deadlift 5 reps at 225', 'lb')[0].kg).toBeCloseTo(102.058, 2);
    expect(parseSets('deadlift 5 reps at 100', 'kg')[0].kg).toBe(100);
  });
  it('reads several exercises in one go', () => expect(parseSets('bench press 3 sets of 8 at 50 kilos, then push ups 2 sets of 12').map((x) => x.name)).toEqual(['bench press', 'push ups']));
  it('never saves what was not said or is impossible', () => {
    expect(parseSets('bench press')).toEqual([]);
    expect(parseSets('bench press 10 reps at 6000 kilos')).toEqual([]);
    expect(parseSets('push ups 10 reps')[0]).not.toHaveProperty('kg');
  });
  it('finds the exercise they meant', () => {
    const m = (s: string) => matchExercise(s, LIBRARY, findExercise)?.name;
    expect(m('squats')).toBe('Squat');
    expect(m('push ups')).toMatch(/push-up/i);
    expect(m('romanian deadlifts')).toBe('Romanian deadlift');
    expect(m('flying carpet')).toBeUndefined();
  });
  const ex = (key: string, name: string, done: boolean[]) => ({ key, name, muscle: '', kind: 'strength' as const, sets: done.map((d) => ({ done: d })) });
  const make = (r: SaidRow) => ({ ...ex('new', r.name, []), kind: r.kind });
  const known = LIBRARY.map((e) => ({ name: e.name, muscle: '', kind: e.kind }));
  it('ticks open sets, never touches done ones, and adds the rest', () => {
    const now = [{ ...ex('a', 'Bench press', [true, false]) }];
    now[0].sets[0] = { done: true, reps: 9 } as never;
    const out = addSaid(now, placeSets(parseSets('bench press 3 sets of 10 at 60 kilos'), now, known, findExercise), make);
    expect(out[0].sets).toEqual([{ done: true, reps: 9 }, { done: true, reps: 10, weightKg: 60 }, { done: true, reps: 10, weightKg: 60 }, { done: true, reps: 10, weightKg: 60 }]);
  });
  it('numbers alone go to the exercise being done now', () => {
    const now = [ex('a', 'Squat', [true, true]), ex('b', 'Bench press', [true, false])];
    expect(placeSets(parseSets('10 reps at 40 kilos'), now, known, findExercise)[0].key).toBe('b');
    expect(placeSets(parseSets('10 reps'), [], known, findExercise)).toEqual([]);
  });
  it('adds a new exercise, and keeps an unknown one in their own words', () => {
    const rows = placeSets(parseSets('push ups 2 sets of 12, then sled drag 3 sets of 5'), [], known, findExercise);
    expect(rows.map((r) => [r.name, !!r.unknown])).toEqual([['Push-up', false], ['Sled drag', true]]);
    expect(addSaid([], rows, make).map((e) => e.sets.length)).toEqual([2, 3]);
  });
});
