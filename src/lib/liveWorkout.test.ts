import { describe, expect, it } from 'vitest';
import { countsSet, guideAuto, guideClock, guideMove, guideToggle, nextSetType, paceOf, volumeOf, withSides, type ActiveWorkout, type LiveExercise } from './liveWorkout';

const ex = (over: Partial<LiveExercise> = {}): LiveExercise => ({ key: 'a', name: 'Squat', muscle: '', kind: 'strength', sets: [{ done: false, reps: 10 }, { done: false, reps: 10 }], ...over });
const workout = (): ActiveWorkout => ({
  name: 'W', startedAt: 0, pausedMs: 0, rest: 60,
  exercises: [ex(), ex({ key: 'b', name: 'Plank', kind: 'time', sets: [{ done: false, seconds: 30 }] })],
  guide: { steps: [{ type: 'work', seconds: 30, key: 'a', set: 1, reps: 10 }, { type: 'set_rest', seconds: 60 }, { type: 'work', seconds: 30, key: 'b', set: 1, reps: null }], index: 0, stepStartedAt: null, stepSpent: 0 },
});

describe('sets that count', () => {
  it('warm-ups and assisted sets leave volume and records alone', () => {
    const e = ex({ sets: [{ done: true, reps: 10, weightKg: 20, type: 'warmup' }, { done: true, reps: 8, weightKg: 60 }, { done: true, reps: 8, weightKg: 0, assistKg: 20 }, { done: false, reps: 8, weightKg: 60 }] });
    expect(volumeOf(e)).toBe(480);
    expect(e.sets.filter(countsSet).length).toBe(2);
  });
  it('set types cycle and come back to working', () => {
    expect([nextSetType(), nextSetType('warmup'), nextSetType('drop'), nextSetType('failure')]).toEqual(['warmup', 'drop', 'failure', 'working']);
  });
  it('left and right', () => {
    const on = withSides(ex(), true);
    expect(on.sets.map((s) => s.side)).toEqual(['left', 'right', 'left', 'right']);
    expect(withSides(on, false).sets).toEqual([{ done: false, reps: 10 }, { done: false, reps: 10 }]);
  });
  it('pace and speed', () => {
    expect(paceOf(30, 5)).toEqual({ pace: '6:00', speed: 10 });
    expect(paceOf(25, 4.2)).toEqual({ pace: '5:57', speed: 10.1 });
    expect(paceOf(30)).toBeNull();
  });
});

describe('follow-along timer', () => {
  it('counts only while running', () => {
    let w = workout();
    expect(guideClock(w, 5000)).toEqual({ spent: 0, left: 30, running: false });
    w = guideToggle(w, 1000);
    expect(guideClock(w, 11000).left).toBe(20);
    w = guideToggle(w, 11000);
    expect(guideClock(w, 99000).left).toBe(20);
  });
  it('moving on ticks the set, rests run by themselves, reps wait for Done', () => {
    let w = guideToggle(workout(), 0);
    expect(guideAuto(w, w.guide!.steps[0])).toBe(false);
    w = guideMove(w, 1, true, 40000);
    expect(w.exercises[0].sets[0].done).toBe(true);
    expect(w.guide!.index).toBe(1);
    expect(guideClock(w, 40000).left).toBe(60);
    expect(guideAuto(w, w.guide!.steps[1])).toBe(true);
    expect(guideAuto(w, w.guide!.steps[2])).toBe(true);
    w = guideMove(guideMove(w, 1, true, 100000), 1, true, 130000);
    expect(w.exercises[1].sets[0].done).toBe(true);
    expect(w.guide!.index).toBe(3);
    expect(w.guide!.stepStartedAt).toBeNull();
    expect(guideMove(w, -1, false).guide!.index).toBe(2);
  });
});
