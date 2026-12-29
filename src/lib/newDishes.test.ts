import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadAllFoods, searchFoods } from './foods';

beforeAll(async () => {
  (globalThis as { fetch: unknown }).fetch = async (u: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(`public/data/${String(u).split('/').pop()!.split('?')[0]}`, 'utf8')) });
  await loadAllFoods();
}, 30_000);

describe('regional dishes added in December 2026', () => {
  it.each([['mpotompoto', /mpotompoto/i], ['gari soakings', /gari soak/i], ['chinchinga', /chinchinga/i], ['adalu', /adalu/i], ['smorrebrod', /sm[øo]rrebr[øo]d/i]])('%s is found by its own name', (q, re) => {
    const top = searchFoods(q).slice(0, 5);
    expect(top.some((f) => re.test(`${f.name} ${(f as { aliases?: string[] }).aliases?.join(' ') ?? ''}`)), top.map((f) => f.name).join(' | ')).toBe(true);
  });
  it('Türkiye is one country, not two', () => {
    const c = JSON.stringify(JSON.parse(readFileSync('public/data/coverage.json', 'utf8')));
    expect(c).toContain('Türkiye');
    expect(c).not.toContain('"Turkey"');
  });
});
