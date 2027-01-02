/** Steps, distance, active calories, workouts and sleep from Apple Health or Android's Health Connect. Read only, and only once switched on. */
import { Capacitor } from '@capacitor/core';
import { Health, type HealthDataType } from '@capgo/capacitor-health';
import { registerHealthAdapter, type HealthAdapter } from '@/lib/activity';
import { toKey } from '@/lib/dates';
import type { PhoneWorkout, SleepSpan } from '@/lib/healthImport';

const DAYS: HealthDataType[] = ['steps', 'distance', 'calories'];
const READ: HealthDataType[] = [...DAYS, 'workouts', 'sleep'];
const midnight = (key: string, plus = 0) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d + plus).toISOString(); };

const adapter: HealthAdapter = {
  name: Capacitor.getPlatform() === 'ios' ? 'Apple Health' : 'Health Connect',
  available: () => Health.isAvailable().then((r) => r.available, () => false),
  requestPermission: async () => {
    const r = await Health.requestAuthorization({ read: READ });
    // An iPhone never says whether reading was allowed, so there it counts as yes and simply reads nothing if not.
    return Capacitor.getPlatform() === 'ios' || r.readAuthorized.includes('steps');
  },
  readDays: async (from, to) => {
    const range = { startDate: midnight(from), endDate: midnight(to, 1), bucket: 'day' as const, aggregation: 'sum' as const };
    const [steps, distance, calories] = await Promise.all(DAYS.map((dataType) => Health.queryAggregated({ dataType, ...range }).then((r) => r.samples, () => [])));
    const by = (list: typeof steps) => new Map(list.map((s) => [toKey(new Date(s.startDate)), s.value]));
    const km = by(distance), kcal = by(calories);
    return [...by(steps)].filter(([, n]) => n > 0).map(([date, n]) => ({
      date, steps: Math.round(n),
      ...(km.get(date) ? { km: Math.round(km.get(date)! / 10) / 100 } : {}),
      ...(kcal.get(date) ? { activeKcal: Math.round(kcal.get(date)!) } : {}),
    }));
  },
  readWorkouts: async (from, to) => {
    const out: PhoneWorkout[] = [];
    let anchor: string | undefined;
    for (let page = 0; page < 5; page++) {
      const r = await Health.queryWorkouts({ startDate: midnight(from), endDate: midnight(to, 1), limit: 100, ascending: true, ...(anchor ? { anchor } : {}) });
      for (const w of r.workouts) {
        const start = Date.parse(w.startDate), end = Date.parse(w.endDate);
        out.push({ id: w.platformId ?? `${w.workoutType}-${start}`, type: w.workoutType, start, end, seconds: w.duration, kcal: w.totalEnergyBurned, metres: w.totalDistance });
      }
      if (!r.anchor || !r.workouts.length) break;
      anchor = r.anchor;
    }
    return out;
  },
  readSleep: async (from, to) => {
    const r = await Health.readSamples({ dataType: 'sleep', startDate: midnight(from), endDate: midnight(to, 1), limit: 5000, ascending: true });
    const state = (s?: string) => (s === 'awake' || s === 'inBed' ? s : 'asleep');
    return r.samples.flatMap((s) => (s.stages?.length ? s.stages.map((g) => ({ start: Date.parse(g.startDate), end: Date.parse(g.endDate), state: state(g.stage) }))
      : [{ start: Date.parse(s.startDate), end: Date.parse(s.endDate), state: state(s.sleepState) }])) as SleepSpan[];
  },
};
export const giveHealth = () => registerHealthAdapter(adapter);
