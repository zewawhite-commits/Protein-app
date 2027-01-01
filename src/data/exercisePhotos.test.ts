import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { PHOTOS, photoOf } from './exercisePhotos';

it('only shows workout photos whose licence allows it, and has every file', () => {
  for (const p of Object.values(PHOTOS)) { expect(p.lic).toMatch(/^(CC0|CC BY(-SA)? [\d.]+|Public domain|Pexels licence)$/); expect(p.page).toMatch(/^https:/); expect(existsSync(`public/${p.file}`)).toBe(true); }
  expect(photoOf('Trail Running/Walking')).toBe('jogging'); expect(photoOf('Running, Treadmill')).toBeUndefined();
});
it('keeps the unconfirmed photos out of the exercise file', () => expect(readFileSync('public/data/exercises.json', 'utf8')).not.toMatch(/\.jpg|jsdelivr|imageBase/));
