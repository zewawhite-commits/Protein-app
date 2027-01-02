import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NEEDS_KIT, RAISED_TO, hardest, moveKit, moveLevel, moveSlug } from './moveLevels';

const rows = JSON.parse(readFileSync('public/data/exercises.json', 'utf8')).exercises as [string, string, string, string, 1 | 2 | 3, string][];
const NAMES = ['beginner', 'intermediate', 'expert'];
const by = new Map(rows.map((r) => [moveSlug(r[1]), r]));

describe('exercise levels', () => {
  it('every corrected move is a real exercise, listed once', () => {
    const all = [...RAISED_TO.intermediate, ...RAISED_TO.expert];
    expect(new Set(all).size).toBe(all.length);
    for (const s of [...all, ...NEEDS_KIT.map(([m]) => m)]) expect(by.has(s), s).toBe(true);
  });
  it('never calls lifting your own body by the arms, an Olympic lift or a one-limb strength move Beginner', () => {
    const HARD = /pull-?ups?$|pullup|chin-?up|chins$|muscle-up|dips?$|dips-|handstand|pistol|snatch|\bjerk|(^|-)cleans?($|-)|get-up|one-arm-(push|chin|dumbbell-bench)|single-arm-push|jump|\bbox-|hurdle|bound|rope-climb/;
    const OK = new Set(['star-jump', 'jumping-jack', 'standing-long-jump', 'side-standing-long-jump', 'band-assisted-pull-up', 'side-to-side-box-shuffle', 'scapular-pull-up', 'rope-jumping', 'lying-close-grip-barbell-triceps-press-to-chin']);
    const left = rows.map((r) => ({ s: moveSlug(r[1]), l: r[4] })).filter((r) => HARD.test(r.s) && !OK.has(r.s) && moveLevel(r.s, NAMES[r.l - 1]) === 'beginner').map((r) => r.s);
    expect(left).toEqual([]);
  });
  it('levels only ever go up, and the well-known ones are right', () => {
    for (const r of rows) expect(NAMES.indexOf(moveLevel(moveSlug(r[1]), NAMES[r[4] - 1]))).toBeGreaterThanOrEqual(r[4] - 1);
    const lv = (s: string) => moveLevel(s, NAMES[by.get(s)![4] - 1]);
    expect(['pullups', 'muscle-up', 'power-clean', 'single-arm-push-up'].map(lv)).toEqual(Array(4).fill('expert'));
    expect(['chin-up', 'dips-triceps-version', 'barbell-squat', 'bench-dips'].map(lv)).toEqual(Array(4).fill('intermediate'));
    expect(['pushups', 'incline-push-up', 'bodyweight-squat', 'plank', 'dumbbell-bicep-curl', 'leg-press'].map(lv)).toEqual(Array(6).fill('beginner'));
    expect(hardest(['beginner', 'expert', 'intermediate'])).toBe('expert');
  });
  it('says what kit a move really needs', () => {
    expect(moveKit('pullups', 'body only')).toBe('pull-up bar');
    expect(moveKit('inverted-row', null)).toBe('pull-up bar');
    expect(moveKit('dips-triceps-version', 'body only')).toBe('dip bars');
    expect(moveKit('pushups', 'body only')).toBe('body only');
    expect(moveKit('weighted-pull-ups', 'other')).toBe('other');
  });
});
