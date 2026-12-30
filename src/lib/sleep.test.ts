import { beforeEach, describe, expect, it } from 'vitest';
import { hasSleep, mergeSleepDay, napHours, sleepAverage, sleepTotal } from './sleep';
import { mergeSnapshots } from './sync';
import { homeShows, setHomeShows } from './homeSections';
import { useStore } from '@/store/useStore';

const D = '2026-12-30';
beforeEach(() => useStore.setState({ sleep: {}, favWorkouts: [], deleted: {} }));

describe('naps', () => {
  it('add to the day without changing the night', () => {
    const s = useStore.getState();
    s.logSleep(D, 7, 'good', { bed: '23:00', wake: '06:00' });
    s.addNap(D, 30, '14:00'); s.addNap(D, 45);
    const e = useStore.getState().sleep[D];
    expect(e.hours).toBe(7); expect(napHours(e)).toBe(1.25); expect(sleepTotal(e)).toBe(8.25);
    s.logSleep(D, 6);
    expect(useStore.getState().sleep[D].naps).toHaveLength(2);
    s.removeNap(D, e.naps![0].id);
    expect(sleepTotal(useStore.getState().sleep[D])).toBe(6.75);
  });
  it('work with no night logged, and are not counted as a night', () => {
    useStore.getState().addNap(D, 20);
    const all = useStore.getState().sleep;
    expect(hasSleep(all[D])).toBe(true);
    expect(sleepAverage(all, D)).toBeNull();
    expect(sleepAverage({ ...all, '2026-12-29': { hours: 8, updatedAt: 1 } }, D)).toEqual({ avg: 8, nights: 1 });
  });
  it('from two phones are both kept, and a removed one stays removed', () => {
    const a = { hours: 7, updatedAt: 5, naps: [{ id: 'x', minutes: 20 }] }, b = { hours: 8, updatedAt: 9, naps: [{ id: 'y', minutes: 30 }] };
    expect(mergeSleepDay(a, b)).toEqual({ hours: 8, updatedAt: 9, naps: [{ id: 'x', minutes: 20 }, { id: 'y', minutes: 30 }] });
    expect(mergeSleepDay(a, b, { x: 1 }).naps).toEqual([{ id: 'y', minutes: 30 }]);
  });
  it('a removed night does not come back from another phone', () => {
    const now = Date.now();
    useStore.setState({ sleep: { [D]: { hours: 7, updatedAt: now - 1000 } } });
    useStore.getState().logSleep(D, null);
    const m = mergeSnapshots({ sleep: useStore.getState().sleep }, { sleep: { [D]: { hours: 7, updatedAt: now - 1000 } } }, now, now);
    expect(hasSleep(m.sleep![D])).toBe(false);
  });
});

it('favourite workouts go on, come off, and sync', () => {
  const w = { id: 'lib-7', name: 'Full body', detail: '30 min' }, t = useStore.getState().toggleFavWorkout;
  expect(t(w)).toBe(true); expect(useStore.getState().favWorkouts).toHaveLength(1);
  const other = { favWorkouts: useStore.getState().favWorkouts };
  expect(t(w)).toBe(false);
  const { favWorkouts, deleted } = useStore.getState();
  expect(mergeSnapshots({ favWorkouts, deleted }, other, Date.now(), Date.now()).favWorkouts).toEqual([]);
});

it('Home sections hide and come back; suggestions keep their older switch', () => {
  let s: Parameters<typeof homeShows>[0] = {};
  expect(homeShows(s, 'sleep')).toBe(true);
  s = { ...s, ...setHomeShows(s, 'sleep', false) }; expect(homeShows(s, 'sleep')).toBe(false); expect(homeShows(s, 'water')).toBe(true);
  s = { ...s, ...setHomeShows(s, 'sleep', true) }; expect(homeShows(s, 'sleep')).toBe(true);
  expect(setHomeShows(s, 'suggestions', false)).toEqual({ quietAi: true });
});
