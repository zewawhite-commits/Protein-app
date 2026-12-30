import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { targetsFor } from './dayTargets';
import { dailyTargets } from './energy';
import type { Profile } from './types';

const p = { name: 'A', bodyWeightKg: 80, heightCm: 180, age: 30, sex: 'male', activity: 'active', goals: ['health'] } as unknown as Profile;
const base = dailyTargets(p, 150)!.kcal;
const ex = [{ date: '2026-03-04', kcal: 300 }, { date: '2026-03-04', kcal: 100 }, { date: '2026-03-05', kcal: 999 }];

describe('one daily target for every screen', () => {
  it('adds only that day’s exercise, and only when asked', () => {
    expect(targetsFor('2026-03-04', { profile: p, settings: { addBurned: true }, exercises: ex }, 150)!.kcal).toBe(base + 400);
    expect(targetsFor('2026-03-04', { profile: p, settings: { addBurned: true, burnedPct: 50 }, exercises: ex }, 150)!.kcal).toBe(base + 200);
    expect(targetsFor('2026-03-04', { profile: p, settings: { addBurned: false }, exercises: ex }, 150)!.kcal).toBe(base);
    expect(targetsFor('2026-03-04', { profile: null, settings: { addBurned: true }, exercises: ex }, 150)).toBeNull();
  });
  it('adds training-day calories on the chosen weekday', () => {
    const wed = { addBurned: false, trainingDays: [3], trainingExtraKcal: 250 };
    expect(targetsFor('2026-03-04', { profile: p, settings: wed, exercises: [] }, 150)!.kcal).toBe(base + 250);
    expect(targetsFor('2026-03-05', { profile: p, settings: wed, exercises: [] }, 150)!.kcal).toBe(base);
  });
  it('is what the screens that talk about "today" use', () => {
    for (const f of ['pages/Coach.tsx', 'pages/Snap.tsx', 'pages/Search.tsx', 'pages/Planner.tsx', 'components/FoodSheet.tsx', 'components/MenuFits.tsx', 'components/Notifications.tsx'])
      expect(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), f).not.toMatch(/\bdailyTargets\(/);
  });
});
