import { existsSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GUIDES } from '../../api/_lib/wellness/index';
import { CAT_PHOTO, GUIDE_PHOTO, SUB_PHOTO } from '@/data/wellnessPhotos';
import { photoId } from './wellnessPhotos';
import { CATS, type Cat } from './wellness';

const dir = new URL('../../public/wellness/', import.meta.url).pathname, files = readdirSync(dir);
describe('library photographs', () => {
  it('has a large and a small file for every guide and category', () => {
    for (const id of [...GUIDES.map(photoId), ...Object.values(CAT_PHOTO), ...Object.values(SUB_PHOTO).flatMap((s) => Object.values(s)), 1580226, 8101674, 8055485]) for (const s of ['', '-s']) expect(existsSync(`${dir}${id}${s}.webp`), `${id}${s}`).toBe(true);
  });
  it('names only guides and topics that exist', () => {
    const ids = new Set(GUIDES.map((g) => g.id)); expect(Object.keys(GUIDE_PHOTO).filter((k) => !ids.has(k))).toEqual([]);
    for (const c of CATS) { const subs = new Set(GUIDES.filter((g) => g.cat === c.id).map((g) => g.sub)); expect([...subs].filter((s) => !SUB_PHOTO[c.id as Cat]?.[s]), c.id).toEqual([]); expect(Object.keys(SUB_PHOTO[c.id as Cat] ?? {}).filter((s) => !subs.has(s)), c.id).toEqual([]); }
  });
  it('never puts the same picture twice side by side in a topic', () => {
    const by = new Map<string, number[]>(); for (const g of GUIDES) by.set(`${g.cat}/${g.sub}`, [...(by.get(`${g.cat}/${g.sub}`) ?? []), photoId(g)]);
    expect([...by].filter(([, l]) => l.some((x, i) => x === l[i + 1])).map(([k]) => k)).toEqual([]);
  });
  it('stays light enough for a phone', () => {
    const size = (f: string) => statSync(dir + f).size; expect(files.filter((f) => size(f) > 200_000)).toEqual([]);
    expect(files.filter((f) => f.endsWith('-s.webp') && size(f) > 40_000)).toEqual([]); expect(files.reduce((a, f) => a + size(f), 0)).toBeLessThan(14_000_000);
  });
});
