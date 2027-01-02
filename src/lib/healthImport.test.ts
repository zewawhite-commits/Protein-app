import { describe, expect, it } from 'vitest';
import { nightsFrom, nightsToSave, workoutsToAdd, type PhoneWorkout } from './healthImport';
import { dayActivity } from './activity';

const at = (d: number, h: number, m = 0) => new Date(2027, 0, d, h, m).getTime();
const run = (o: Partial<PhoneWorkout> = {}): PhoneWorkout => ({ id: 'a', type: 'running', start: at(2, 7), end: at(2, 7, 30), kcal: 300, metres: 5000, ...o });
const none = { exercises: [], logs: [], deleted: {} };

describe('workouts from the phone', () => {
  it('keeps what the phone measured', () => expect(workoutsToAdd([run()], none, 70, 'healthkit')).toEqual([{ id: 'health:a', externalId: 'a', source: 'healthkit', date: '2027-01-02', type: 'run', intensity: 'medium', minutes: 30, kcal: 300, manual: true, km: 5 }]));
  it('estimates calories, marked as an estimate, when the phone has none', () => {
    const [e] = workoutsToAdd([run({ kcal: undefined })], none, 70, 'healthkit');
    expect(e.manual).toBe(false); expect(e.kcal).toBeGreaterThan(200);
  });
  it('never adds one twice: again, deleted, done in the app, typed, or recorded by two devices', () => {
    const first = workoutsToAdd([run()], none, 70, 'healthkit');
    expect(workoutsToAdd([run()], { ...none, exercises: first }, 70, 'healthkit')).toEqual([]);
    expect(workoutsToAdd([run()], { ...none, deleted: { 'health:a': 1 } }, 70, 'healthkit')).toEqual([]);
    expect(workoutsToAdd([run()], { ...none, logs: [{ startedAt: at(2, 7, 2), minutes: 29 }] }, 70, 'healthkit')).toEqual([]);
    expect(workoutsToAdd([run()], { ...none, exercises: [{ id: 'x', date: '2027-01-02', type: 'run', intensity: 'high', minutes: 32, kcal: 320 }] }, 70, 'healthkit')).toEqual([]);
    expect(workoutsToAdd([run(), run({ id: 'b', start: at(2, 7, 1), kcal: 290 })], none, 70, 'healthkit')).toHaveLength(1);
  });
  it('keeps two different workouts on one day, even when one matches a typed one', () => {
    const typed = [{ id: 'x', date: '2027-01-02', type: 'run' as const, intensity: 'high' as const, minutes: 30, kcal: 320 }];
    expect(workoutsToAdd([run(), run({ id: 'b', start: at(2, 18), end: at(2, 18, 30) })], { ...none, exercises: typed }, 70, 'healthkit')).toHaveLength(1);
  });
  it('names kinds it has no group for, and skips what isn’t exercise', () => {
    expect(workoutsToAdd([run({ type: 'rockClimbing' }), run({ id: 'c', type: 'guidedBreathing', start: at(2, 9), end: at(2, 10) })], none, 70, 'healthconnect').map((e) => e.detail?.name)).toEqual(['Rock climbing']);
  });
  it('doesn’t count a phone run’s steps a second time', () => {
    const [e] = workoutsToAdd([run()], none, 70, 'healthconnect');
    expect(dayActivity('2027-01-02', { steps: 6667, source: 'healthconnect', updatedAt: 0 }, [e], 70).activeKcal).toBe(300);
  });
});

describe('sleep from the phone', () => {
  const s = (start: number, end: number, state: 'asleep' | 'awake' | 'inBed' = 'asleep') => ({ start, end, state });
  it('adds up sleep, without time awake or lying in bed, and counts two devices once', () => {
    const n = nightsFrom([s(at(1, 22, 30), at(2, 7), 'inBed'), s(at(1, 23), at(2, 2)), s(at(2, 2), at(2, 2, 30), 'awake'), s(at(2, 2, 30), at(2, 6, 30)), s(at(1, 23, 10), at(2, 2))]);
    expect(n).toEqual({ '2027-01-02': { hours: 7, bed: '23:00', wake: '06:30' } });
  });
  it('leaves naps and time only in bed out', () => expect(nightsFrom([s(at(2, 14), at(2, 15)), s(at(1, 23), at(2, 7), 'inBed')])).toEqual({}));
  it('never replaces a night that was typed or removed', () => {
    const n = { '2027-01-02': { hours: 7, bed: '23:00', wake: '06:30' } };
    expect(nightsToSave(n, {})).toHaveLength(1);
    expect(nightsToSave(n, { '2027-01-02': { hours: 8, updatedAt: 1 } })).toEqual([]);
    expect(nightsToSave(n, { '2027-01-02': { hours: 0, source: 'typed', updatedAt: 1 } })).toEqual([]);
    expect(nightsToSave(n, { '2027-01-02': { hours: 0, naps: [{ id: 'n', minutes: 20 }], updatedAt: 1 } })).toHaveLength(1);
    expect(nightsToSave(n, { '2027-01-02': { hours: 6, source: 'phone', updatedAt: 1 } })).toHaveLength(1);
    expect(nightsToSave(n, { '2027-01-02': { hours: 7, bed: '23:00', wake: '06:30', source: 'phone', updatedAt: 1 } })).toEqual([]);
  });
});
