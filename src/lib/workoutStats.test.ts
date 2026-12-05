import { describe, expect, it } from 'vitest';
import { cardioSeries, chartable, muscleWeeks, strengthSeries, weekStart, weeklyCount } from './workoutStats';
import type { WorkoutLog } from './liveWorkout';

const log = (date: string, exercises: WorkoutLog['exercises']): WorkoutLog => ({ id: date, date, name: 'W', startedAt: new Date(`${date}T10:00:00`).getTime(), minutes: 40, exercises, createdAt: 0 });
const logs: WorkoutLog[] = [
  log('2026-11-23', [
    { key: 'a', name: 'Squat', muscle: 'Quadriceps', kind: 'strength', sets: [{ done: true, weightKg: 40, reps: 10, type: 'warmup' }, { done: true, weightKg: 80, reps: 5 }, { done: true, weightKg: 70, reps: 8 }] },
    { key: 'b', name: 'Run', muscle: '', kind: 'cardio', sets: [], minutes: 30, km: 5 },
  ]),
  log('2026-12-01', [
    { key: 'a', name: 'squat', muscle: 'Quadriceps', kind: 'strength', sets: [{ done: true, weightKg: 85, reps: 5 }, { done: false, weightKg: 100, reps: 5 }] },
    { key: 'c', name: 'Lunge', muscle: 'Glutes, Quadriceps', kind: 'strength', sets: [{ done: true, reps: 10, side: 'left' }, { done: true, reps: 10, side: 'right' }] },
    { key: 'b', name: 'Run', muscle: '', kind: 'cardio', sets: [], minutes: 28, km: 5 },
  ]),
];

describe('workout progress', () => {
  it('strength over time ignores warm-ups and unfinished sets', () => {
    const s = strengthSeries(logs, 'Squat');
    expect(s.map((p) => [p.date, p.kg, p.reps])).toEqual([['2026-11-23', 80, 5], ['2026-12-01', 85, 5]]);
    expect(s[0].e1rm).toBeCloseTo(93.3, 1);
    expect(s[0].volume).toBe(80 * 5 + 70 * 8);
  });
  it('cardio pace gets faster', () => {
    expect(cardioSeries(logs, 'run').map((p) => p.secPerKm)).toEqual([360, 336]);
  });
  it('chartable picks lifts with weight and cardio with distance', () => {
    expect(chartable(logs).map((c) => c.name)).toEqual(['Run', 'Squat']);
  });
  it('sets per muscle group per week (a left + right pair is one set)', () => {
    const m = muscleWeeks(logs, 2, '2026-12-05');
    expect(m.weeks).toEqual(['2026-11-23', '2026-11-30']);
    expect(m.rows).toEqual([{ muscle: 'Quadriceps', sets: [2, 1] }, { muscle: 'Glutes', sets: [0, 1] }]);
    expect(weeklyCount(logs, 2, '2026-12-05')).toEqual([1, 1]);
    expect(weekStart('2026-12-06')).toBe('2026-11-30');
  });
});
