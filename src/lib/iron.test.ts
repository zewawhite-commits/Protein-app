import { describe, expect, it } from 'vitest';
import { ironForCoach, ironTarget } from './iron';
import type { Profile } from './types';

const base = { name: 'A', bodyWeightKg: 60, goalMode: 'fixed', goalGrams: 100, gramsPerKg: 1.6, createdAt: 1 } as Profile;
describe('iron support', () => {
  it('uses NIH daily amounts', () => {
    expect(ironTarget({ ...base, sex: 'female', age: 30 })).toBe(18);
    expect(ironTarget({ ...base, sex: 'female', age: 60 })).toBe(8);
    expect(ironTarget({ ...base, sex: 'male', age: 30 })).toBe(8);
    expect(ironTarget({ ...base, sex: 'female', age: 30, pregnant: true })).toBe(27);
    expect(ironTarget({ ...base, sex: 'female', age: 30, iron: { plantBased: true } })).toBe(32);
    expect(ironTarget({ ...base })).toBeNull();
  });
  it('tells the coach only when switched on, and never to prescribe', () => {
    expect(ironForCoach({ ...base, sex: 'female', age: 30 }, 5, false)).toEqual([]);
    const lines = ironForCoach({ ...base, sex: 'female', age: 30, iron: { heavyPeriods: true } }, 5, true).join(' ');
    expect(lines).toMatch(/Iron support is ON/);
    expect(lines).toMatch(/never suggest supplements/);
    expect(lines).toMatch(/may be higher/);
  });
});
