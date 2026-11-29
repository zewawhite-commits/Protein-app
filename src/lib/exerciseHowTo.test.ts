import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { howTo, patternOf } from './exerciseHowTo';
import type { Exercise } from './exerciseDb';

const db = JSON.parse(readFileSync('public/data/exercises.json', 'utf8')).exercises as [string, string, Exercise['category'], Exercise['kind'], 1 | 2 | 3, string, string[], string[], string[], string[]][];
const all: Exercise[] = db.map(([id, name, category, kind, level, eq, primary, secondary, steps]) => ({ id, name, category, kind, level, equipment: [eq], primary, secondary, steps, images: [] }));

describe('exercise how-to', () => {
  it('gives every exercise a start, steps, breathing, dose, mistakes and tips', () => {
    for (const e of all) {
      const h = howTo(e);
      expect(h.start.length, e.name).toBeGreaterThan(10);
      expect(h.steps.length, e.name).toBeGreaterThan(0);
      expect(h.breathing.length).toBeGreaterThan(10);
      expect(h.dose.length).toBeGreaterThan(3);
      expect(h.mistakes.length, e.name).toBeGreaterThanOrEqual(2);
      expect(h.tips.length, e.name).toBeGreaterThanOrEqual(2);
    }
  });
  it('recognises movement patterns', () => {
    expect(patternOf('Crunches')).toBe('crunch');
    expect(patternOf('Tricep Dumbbell Kickback')).toBe('triceps');
    expect(patternOf('Glute Kickback')).toBe('bridge');
    expect(patternOf('Box Squat')).toBe('squat');
    expect(patternOf('Narrow Stance Squats')).toBe('squat');
    expect(patternOf('Bent Over Barbell Row')).toBe('pull');
    expect(patternOf('Romanian Deadlift')).toBe('hinge');
    expect(patternOf('Standing Military Press')).toBe('overhead');
    expect(patternOf('Dumbbell Bench Press')).toBe('push');
    expect(patternOf('Hamstring Stretch')).toBe('stretch');
  });
  it('most database exercises get a specific pattern, not the general fallback', () => {
    const general = all.filter((e) => e.kind === 'strength' && patternOf(e.name) === 'general');
    expect(general.length / all.length).toBeLessThan(0.15);
  });
});
