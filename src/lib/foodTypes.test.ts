import { beforeAll, expect, it, vi } from 'vitest'; import { readFileSync } from 'node:fs';
import { TYPES } from './foodTypes'; import { allFoods, loadAllFoods } from './foods';
beforeAll(async () => { vi.stubGlobal('fetch', async (u: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(`public/data/${String(u).split('/').pop()!.split('?')[0]}`, 'utf8')) })); await loadAllFoods(); }, 30000);
it('every kind listed is a real record', () => {
  const names = new Set(allFoods().map((f) => f.name.toLowerCase())), missing: string[] = [];
  for (const [k, t] of Object.entries(TYPES)) for (const e of [...(t.basic ? [t.basic] : []), ...t.types]) { const r = e.split('=')[1] ?? e; if (!names.has(r.toLowerCase())) missing.push(`${k}: ${e}`); }
  expect(missing).toEqual([]);
});
it('a food name on its own starts with exactly that food, then its kinds, then dishes', async () => {
  const { searchSections } = await import('./searchOrder');
  const order = ['basic', 'varieties', 'dishes', 'world', 'more'];
  for (const q of ['rice', 'chicken', 'beef', 'bread', 'eggs', 'milk', 'yam', 'potato', 'beans', 'pasta', 'fish', 'noodles', 'plantain', 'cheese', ...Object.keys(TYPES)]) {
    const s = searchSections(q)!;
    expect(s, q).toBeTruthy();
    expect(s[0].tier, q).toBe('basic'); expect(s[0].rows[0].label?.toLowerCase(), q).toBe(q.toLowerCase());
    expect(s[0].rows[0].food.source === 'recipe', q).toBe(false);
    const at = s.map((x) => order.indexOf(x.tier)); expect(at, q).toEqual([...at].sort((a, b) => a - b));
  }
  expect(searchSections('rice')![1].rows.slice(0, 5).map((r) => r.label)).toEqual(['Jasmine rice', 'Basmati rice', 'White rice, long-grain', 'Brown rice', 'Brown basmati rice']);
});
