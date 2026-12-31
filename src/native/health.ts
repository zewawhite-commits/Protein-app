/** Steps, distance and active calories from Apple Health or Android's Health Connect. Read only, and only once switched on. */
import { Capacitor } from '@capacitor/core';
import { Health, type HealthDataType } from '@capgo/capacitor-health';
import { registerHealthAdapter, type HealthAdapter } from '@/lib/activity';
import { toKey } from '@/lib/dates';

const READ: HealthDataType[] = ['steps', 'distance', 'calories'];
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
    const [steps, distance, calories] = await Promise.all(READ.map((dataType) => Health.queryAggregated({ dataType, ...range }).then((r) => r.samples, () => [])));
    const by = (list: typeof steps) => new Map(list.map((s) => [toKey(new Date(s.startDate)), s.value]));
    const km = by(distance), kcal = by(calories);
    return [...by(steps)].filter(([, n]) => n > 0).map(([date, n]) => ({
      date, steps: Math.round(n),
      ...(km.get(date) ? { km: Math.round(km.get(date)! / 10) / 100 } : {}),
      ...(kcal.get(date) ? { activeKcal: Math.round(kcal.get(date)!) } : {}),
    }));
  },
};
export const giveHealth = () => registerHealthAdapter(adapter);
