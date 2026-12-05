import { describe, expect, it } from 'vitest';
import { easier, minutesOf, shorten, toActive, type PlanRow } from './adaptWorkout';
import { totalSeconds } from './workoutTimeline';

const r = (position: number, group_no: number, block: string, sets: number, work: number, rest: number, trans: number, extra: Partial<PlanRow> = {}): PlanRow => ({
  position, group_no, block, sets, reps: 10, work_seconds: work, rest_seconds: rest, transition_seconds: trans, exercise_id: position,
  name: `Move ${position}`, tracking: 'weight_reps', category: 'strength', met: 5, equipment: 'dumbbell', primary_muscles: ['chest'], ...extra,
});
const W = [
  r(1, 1, 'warm_up', 1, 180, 0, 15, { tracking: 'distance_time', category: 'cardio' }),
  r(2, 2, 'main', 4, 40, 120, 30), r(3, 3, 'main', 4, 40, 120, 30),
  r(4, 4, 'main', 3, 40, 0, 15), r(5, 4, 'main', 3, 40, 90, 30), // superset
  r(6, 5, 'main', 3, 40, 90, 30),
  r(7, 6, 'cool_down', 1, 45, 0, 10, { tracking: 'hold', category: 'stretching' }), r(8, 7, 'cool_down', 1, 45, 0, 0, { tracking: 'hold', category: 'stretching' }),
];

describe('adapting a workout', () => {
  it('shorter version fits the time and keeps the warm-up and first lifts', () => {
    const full = minutesOf(W);
    for (const m of [full - 5, full - 10, 10]) {
      const s = shorten(W, m);
      expect(totalSeconds(s)).toBeLessThanOrEqual(m * 60);
      expect(s[0].block).toBe('warm_up');
      expect(s.filter((x) => x.block === 'main').length).toBeGreaterThanOrEqual(2);
      expect(s.every((x, i) => x.position === i + 1)).toBe(true);
    }
  });
  it('a superset keeps equal rounds', () => {
    const s = shorten(W, minutesOf(W) - 3);
    const ss = s.filter((x) => x.group_no === 4);
    if (ss.length === 2) expect(ss[0].sets).toBe(ss[1].sets);
  });
  it('already short enough: unchanged', () => {
    expect(shorten(W, 999)).toEqual(W);
  });
  it('easier: fewer sets and reps, more rest, warm-up untouched', () => {
    const e = easier(W);
    expect(e[1].sets).toBe(3); expect(e[1].reps).toBe(8); expect(e[1].rest_seconds).toBe(150);
    expect(e[0]).toEqual(W[0]);
  });
  it('to a live workout: supersets lettered, steps follow the timer', () => {
    const a = toActive('Test', 9, W);
    expect(a.exercises.map((x) => x.group ?? '')).toEqual(['', '', '', 'A', 'A', '', '', '']);
    expect(a.exercises[3].rest).toBe(0);
    expect(a.exercises[0].kind).toBe('cardio');
    expect(a.exercises[6].kind).toBe('time');
    expect(a.guide!.steps.reduce((t, s) => t + s.seconds, 0)).toBe(totalSeconds(W));
    expect(a.guide!.steps.filter((s) => s.type === 'work').every((s) => a.exercises.some((x) => x.key === s.key))).toBe(true);
  });
});
