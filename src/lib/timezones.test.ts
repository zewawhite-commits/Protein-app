import { afterEach, expect, it } from 'vitest';
import { addDays, lastNDays, todayKey, weekOf } from './dates';
import { groupKey } from './diary';
import { sleepAverage } from './sleep';

const home = process.env.TZ;
afterEach(() => { if (home === undefined) delete process.env.TZ; else process.env.TZ = home; });
// Furthest ahead, 13 hours ahead, half-hour zones, clocks that change, and furthest behind.
for (const tz of ['Pacific/Kiritimati', 'Pacific/Auckland', 'Asia/Kolkata', 'Africa/Lagos', 'Europe/London', 'America/Toronto', 'America/Los_Angeles', 'Pacific/Pago_Pago']) {
  it(`days, weeks and sleep land on the right date in ${tz}`, () => {
    process.env.TZ = tz;
    const n = new Date(); expect(todayKey()).toBe(`${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`);
    // Every day of a year, clock changes included.
    let d = '2026-01-01';
    for (let i = 0; i < 365; i++) {
      const next = addDays(d, 1); expect(next > d).toBe(true); expect(addDays(next, -1)).toBe(d);
      const w = weekOf(d); expect(w).toContain(d); expect(groupKey(d, 'week')).toBe(w[0]); expect(new Set(w).size).toBe(7);
      d = next;
    }
    expect(d).toBe('2027-01-01'); expect(groupKey('2026-12-06', 'week')).toBe('2026-11-30'); expect(lastNDays('2026-03-30', 3)).toEqual(['2026-03-28', '2026-03-29', '2026-03-30']);
    expect(sleepAverage({ '2026-12-10': { hours: 8 }, '2026-12-04': { hours: 6 }, '2026-12-03': { hours: 1 }, '2026-12-11': { hours: 1 } } as never, '2026-12-10')).toEqual({ avg: 7, nights: 2 });
  });
}
