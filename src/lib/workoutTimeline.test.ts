import { describe, expect, it } from 'vitest';
import { metKcal, repSeconds, timeline, totalSeconds, type TimelineRow } from './workoutTimeline';

const row = (position: number, group_no: number, sets: number, work_seconds: number, rest_seconds: number, transition_seconds: number): TimelineRow =>
  ({ position, group_no, exercise_id: position, sets, reps: null, work_seconds, rest_seconds, transition_seconds });

// Same cases as pipeline/tests/test_workouts.py, so app and importer agree to the second.
describe('workout timer', () => {
  it('straight sets', () => {
    const rows = [row(1, 1, 3, 30, 60, 20), row(2, 2, 2, 40, 45, 0)];
    expect(timeline(rows).map((s) => s.type)).toEqual(['work', 'set_rest', 'work', 'set_rest', 'work', 'transition_rest', 'work', 'set_rest', 'work']);
    expect(totalSeconds(rows)).toBe(355);
  });
  it('superset alternates, rests after each round', () => {
    const tl = timeline([row(1, 1, 3, 30, 0, 15), row(2, 1, 3, 30, 90, 20), row(3, 2, 1, 60, 0, 0)]);
    expect(tl.filter((s) => s.type === 'work').map((s) => [s.position, s.set_no])).toEqual([[1, 1], [2, 1], [1, 2], [2, 2], [1, 3], [2, 3], [3, 1]]);
    expect(tl.filter((s) => s.type === 'set_rest').map((s) => s.seconds)).toEqual([90, 90]);
    let t = 0;
    for (const s of tl) { expect(s.starts_at).toBe(t); t += s.seconds; }
  });
  it('calories and tempo', () => {
    expect(metKcal(8, 70, 30)).toBeCloseTo(294);
    expect(repSeconds('3-1-1-0')).toBe(5);
    expect(repSeconds(null)).toBe(3);
  });
});
