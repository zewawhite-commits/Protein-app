import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Row = [string | number, string, number, string, number, number, number, number, number, unknown, string, (number | null)[]?, string?];
const main = JSON.parse(readFileSync('public/data/foods.json', 'utf8')) as { extraFields: string[]; foods: Row[] };
const rows = [...main.foods, ...(JSON.parse(readFileSync('public/data/foods-more.json', 'utf8')) as { foods: Row[] }).foods];
const X = main.extraFields, byId = new Map([...rows].sort((a, b) => Number(a[10] !== 'r') - Number(b[10] !== 'r')).map((r) => [String(r[0]), r]));

describe('nutrients of every food on the phone', () => {
  it('every dish equals the sum of its ingredients, for every nutrient, and hides what is mostly unknown', () => {
    const off: string[] = [];
    let checked = 0;
    for (const r of rows) {
      if (r[10] !== 'r') continue;
      const m = /per ([\d.]+) g[^:]*: ([\s\S]*)/.exec(r[12] ?? '');
      if (!m) continue;
      const list = [...m[2].matchAll(/(?:^|; )([\d.]+) g .+?\[(?:USDA|UK|AU|MADE|NG) ([^\]]+)\]/g)].map((x) => ({ g: +x[1], f: byId.get(x[2])! }));
      if (!list.length || list.some((x) => !x.f)) { off.push(`${r[1]}: ingredient missing`); continue; }
      const all = list.reduce((t, x) => t + x.g, 0);
      [[r[4], 4], [r[5], 5], [r[6], 6], [r[7], 7]].forEach(([have, i]) => {
        const want = list.reduce((t, x) => t + x.g * ((x.f[i!] as number) ?? 0), 0) / +m[1];
        if (Math.abs((have ?? 0) - want) > Math.max(i === 5 ? 5 : 0.4, want * 0.06)) off.push(`${r[1]}: main ${i} ${have} vs ${want.toFixed(1)}`);
      });
      X.forEach((n, i) => {
        const have = r[11]?.[i];
        if (have == null || n === 'addedSugar') return;
        checked++;
        let sum = 0, known = 0;
        for (const x of list) { const v = x.f[11]?.[i]; if (v != null) { sum += x.g * v; known += x.g; } else if (!x.f[5] && /water/i.test(x.f[1])) known += x.g; }
        if (known / all < 0.9) off.push(`${r[1]}: ${n} shown but mostly unknown`);
        else if (Math.abs(have - sum / +m[1]) > 0.03 * Math.max(have, sum / +m[1]) + 0.021) off.push(`${r[1]}: ${n} ${have} vs ${(sum / +m[1]).toFixed(2)}`);
      });
    }
    expect(checked).toBeGreaterThan(200_000);
    expect(off).toEqual([]);
  });
  it('no food breaks the rules of arithmetic', () => {
    const at = (r: Row, n: string) => r[11]?.[X.indexOf(n)] ?? null;
    const bad = rows.filter((r) => {
      const [, , , , p, k, f, c] = r, over = (a: number | null, b: number, slack: number) => a != null && a > b + slack;
      return k > 905 || [p, k, f, c, ...(r[11] ?? [])].some((v) => v != null && v < 0) || p + f + c > 110
        || over(at(r, 'sugar'), c, 1) || over(at(r, 'satFat'), f, 0.5) || over(at(r, 'starch'), c, 2)
        || (at(r, 'satFat') ?? 0) + (at(r, 'monoFat') ?? 0) + (at(r, 'polyFat') ?? 0) > f * 1.1 + 0.51;
    });
    expect(bad.map((r) => `${r[0]} ${r[1]}`)).toEqual([]);
  });
});
