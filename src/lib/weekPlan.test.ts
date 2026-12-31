import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '@/store/useStore';
import { addDays, todayKey, weekOf } from './dates';
import { complete, copyDay, laterInSeries, matchTo, moveItem, reopen, repeatItem, skip } from './weekActions';
import { DEFAULT_CATS, alreadyLogged, statusOf, weekProgress, type WeekCat } from './weekPlan';

const T = todayKey(), s = () => useStore.getState();
const plan = (o: object = {}) => { s().scheduleWorkout({ date: T, name: 'Running', activity: 'run', minutes: 45, ...o }); return s().scheduledWorkouts.at(-1)!; };
const now = (id: string) => s().scheduledWorkouts.find((x) => x.id === id)!;
const rec = () => ({ entries: s().entries, exercises: s().exercises, workoutLogs: s().workoutLogs, water: s().water ?? {}, sleep: s().sleep ?? {}, steps: s().steps ?? {}, plans: s().scheduledWorkouts });
const row = (id: string, cats: WeekCat[] = DEFAULT_CATS) => weekProgress(weekOf(T), cats, rec(), { protein: () => 100, steps: 8000, water: 2000, sleep: 8, workouts: 4 }).find((r) => r.id === id);
const food = { id: 'x', name: 'Rice', state: 'cooked' as const, per100: { kcal: 130, protein: 2.7 }, source: 'usda' as const };
beforeEach(() => useStore.setState({ scheduledWorkouts: [], exercises: [], workoutLogs: [], entries: [], water: {}, sleep: {}, steps: {}, weights: [], deleted: {} }));

describe('weekly planner', () => {
  it('a plan adds nothing until it is done', () => {
    plan(); s().addEntry({ date: T, meal: 'lunch', food: food as never, grams: 200, planned: true });
    expect(s().exercises).toHaveLength(0);
    expect(row('workout')!.value).toBe('0 of 4'); expect(row('meals')!.value).toBe('0'); expect(row('minutes')!.value).toBe('0 min');
  });
  it('records what really happened: 45 planned, 30 done', () => {
    const w = plan(); complete(w.id, { minutes: 30, km: 5 }, 'partial');
    expect(s().exercises).toMatchObject([{ minutes: 30, km: 5, type: 'run', date: T }]);
    expect(now(w.id)).toMatchObject({ minutes: 45, status: 'partial' }); expect(row('minutes')!.value).toBe('30 min'); expect(row('workout')!.value).toBe('1 of 4');
  });
  it('finishing twice or changing it never counts twice', () => {
    const w = plan(); complete(w.id, { minutes: 45 }); complete(w.id, { minutes: 45 }); complete(w.id, { minutes: 20 }, 'partial');
    expect(s().exercises.map((e) => e.minutes)).toEqual([20]);
    reopen(w.id); expect(s().exercises).toHaveLength(0); expect(statusOf(now(w.id), rec())).toBe('open');
  });
  it('a gym session keeps its sets in workout history and counts as one workout', () => {
    const w = plan({ name: 'Legs', activity: 'weights', exercises: [{ name: 'Squat', sets: 3, reps: 8, kg: 60 }] });
    complete(w.id, { minutes: 50, exercises: [{ name: 'Squat', sets: 2, reps: 8, kg: 62.5 }] }, 'partial');
    expect(s().workoutLogs).toHaveLength(1); expect(s().workoutLogs[0].exercises[0].sets).toEqual([{ done: true, reps: 8, weightKg: 62.5 }, { done: true, reps: 8, weightKg: 62.5 }]);
    expect(row('workout')!.value).toBe('1 of 4'); expect(row('minutes')!.value).toBe('50 min');
    reopen(w.id); expect(s().workoutLogs).toHaveLength(0); expect(s().exercises).toHaveLength(0);
  });
  it('an activity already in the Diary is matched, not added again, and undoing keeps it', () => {
    const w = plan(); s().addExercise({ date: T, type: 'run', intensity: 'medium', minutes: 40, kcal: 300 });
    const e = alreadyLogged(w, s().exercises, s().scheduledWorkouts)!; expect(e.minutes).toBe(40);
    matchTo(w.id, e); expect(s().exercises).toHaveLength(1); expect(statusOf(now(w.id), rec())).toBe('done');
    expect(alreadyLogged(plan(), s().exercises, s().scheduledWorkouts)).toBeUndefined();
    reopen(w.id); expect(s().exercises).toHaveLength(1);
  });
  it('deleting the activity from the Diary puts the plan back to do', () => { const w = plan(); complete(w.id, { minutes: 45 }); s().removeExercise(s().exercises[0].id); expect(statusOf(now(w.id), rec())).toBe('open'); expect(row('workout')!.value).toBe('0 of 4'); });
  it('a workout tracked live finishes its plan once and cannot be added again', () => {
    const w = plan({ name: 'Push day', activity: 'weights' });
    s().setActiveWorkout({ name: 'Push day', startedAt: Date.now() - 6e5, pausedMs: 0, rest: 60, exercises: [{ key: 'a', name: 'Bench', muscle: '', kind: 'strength', sets: [{ done: true, reps: 5 }] }] });
    s().finishWorkout(); expect(statusOf(now(w.id), rec())).toBe('done');
    complete(w.id, { minutes: 45 }); skip(w.id); expect(s().workoutLogs).toHaveLength(1); expect(s().exercises).toHaveLength(1); expect(row('workout')!.value).toBe('1 of 4');
  });
  it('moves, skips and remembers the first day', () => {
    const w = plan({ date: addDays(T, 1) }); moveItem(w.id, addDays(T, 3)); expect(now(w.id)).toMatchObject({ date: addDays(T, 3), movedFrom: addDays(T, 1) });
    moveItem(w.id, addDays(T, 1)); expect(now(w.id).movedFrom).toBeUndefined(); skip(w.id); expect(statusOf(now(w.id), rec())).toBe('skipped'); expect(s().exercises).toHaveLength(0);
  });
  it('done early counts on the day it happened', () => { const w = plan({ date: addDays(T, 2) }); complete(w.id, { minutes: 45 }); expect(s().exercises[0].date).toBe(T); expect(now(w.id)).toMatchObject({ date: T, movedFrom: addDays(T, 2) }); });
  it('repeats on chosen days without doubling', () => {
    const w = plan({ date: weekOf(addDays(T, 7))[0] }); expect(repeatItem(w, [0, 2, 4], 2)).toBe(5); expect(repeatItem(now(w.id), [0, 2, 4], 2)).toBe(0);
    expect(laterInSeries(now(w.id))).toHaveLength(6);
  });
  it('copies a day with its meals as plans, once', () => {
    plan(); s().addEntry({ date: T, meal: 'lunch', food: food as never, grams: 200 }); const to = addDays(T, 2);
    expect(copyDay(T, to)).toBe(2); expect(copyDay(T, to)).toBe(0); expect(s().entries.find((e) => e.date === to)!.planned).toBe(true); expect(s().scheduledWorkouts.find((x) => x.date === to)!.status).toBeUndefined();
  });
  it('a weigh-in goes to the weight log, habits stay as habits', () => {
    const w = plan({ name: 'Weigh-in', kind: 'body', activity: undefined }); complete(w.id, { kg: 70.4 }); expect(s().weights).toMatchObject([{ date: T, kg: 70.4 }]); expect(s().exercises).toHaveLength(0);
    const m = plan({ name: 'Meditation', kind: 'wellness', activity: undefined, minutes: 10 }); complete(m.id); expect(row('habits', ['wellness', 'body'])!.value).toBe('2 done');
  });
  it('shows progress only for what is turned on, from real records', () => {
    useStore.setState({ water: { [T]: 2100 }, sleep: { [T]: { hours: 6 } } as never, steps: { [T]: { steps: 9000, source: 'manual', updatedAt: 1 } } });
    expect(row('water')!.value).toBe('1 of 7 days'); expect(row('sleep')!.value).toBe('0 of 7 nights'); expect(row('steps')!.value).toBe((9000).toLocaleString()); expect(row('water', ['meals'])).toBeUndefined();
  });
});
