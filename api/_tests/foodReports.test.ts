import { describe, expect, it } from 'vitest';
import { addReport, cleanValues, decide, fixes, groupReports, readReport, waiting, wrongTotal } from '../_lib/foodReports';

/** A small stand-in for the two tables. */
function fake() {
  const rows: Record<string, unknown>[] = []; const config = new Map<string, string>(); let id = 0;
  const db = { from(table: string) {
    const f: ((r: Record<string, unknown>) => boolean)[] = []; let patch: Record<string, unknown> | null = null, head = false;
    const hit = () => rows.filter((r) => f.every((x) => x(r)));
    const q: Record<string, unknown> = {
      select(_: string, o?: { head?: boolean }) { head = !!o?.head; return q; }, order: () => q, limit: () => q,
      eq(k: string, v: unknown) { f.push((r) => r[k] === v); return q; }, in(k: string, v: unknown[]) { f.push((r) => v.includes(r[k])); return q; },
      maybeSingle: async () => ({ data: config.has('food_fixes') ? { value: config.get('food_fixes') } : null, error: null }),
      insert: async (r: Record<string, unknown>) => { rows.push({ id: ++id, created_at: `2027-01-0${id}`, ...r }); return { error: null }; },
      upsert: async (r: { key: string; value: string }) => { config.set(r.key, r.value); return { error: null }; },
      update(p: Record<string, unknown>) { patch = p; return q; },
      then(ok: (v: unknown) => void) { const l = hit(); if (patch) l.forEach((r) => Object.assign(r, patch)); ok({ data: head ? null : l, count: l.length, error: null }); },
    };
    void table; return q;
  } };
  return { db: db as never, rows, config };
}
const body = (o = {}) => ({ foodId: 'off:5000159461122', name: 'Oat bar', what: ['calories'], now: { kcal: 90, protein: 8, carbs: 60, fat: 16 }, should: { kcal: 416 }, note: 'Pack says 416', ...o });

describe('food corrections', () => {
  it('takes a sensible report and refuses nonsense', () => {
    expect(readReport(body())).toMatchObject({ foodId: 'off:5000159461122', what: ['calories'], should: { kcal: 416 } });
    for (const bad of [{ foodId: 'custom:1' }, { foodId: '<script>' }, { what: [] }, { what: ['hack'] }, { should: { kcal: 5000 } }, { should: { protein: -1 } }, { should: { kcal: '416' } }, { name: '' }]) expect(readReport(body(bad)), JSON.stringify(bad)).toBeNull();
    expect(readReport(body({ note: 'x'.repeat(900) }))!.note).toHaveLength(300);
  });
  it('knows numbers that cannot be right', () => {
    expect(cleanValues({ kcal: 901 })).toBeNull(); expect(cleanValues({ kcal: 100, junk: 5 })).toEqual({ kcal: 100 });
    expect(wrongTotal({ protein: 50, carbs: 50, fat: 50 })).toMatch(/more than 100/); expect(wrongTotal({ kcal: 50, protein: 10, carbs: 20, fat: 20 })).toMatch(/about 300/);
    expect(wrongTotal({ kcal: 416, protein: 8, carbs: 60, fat: 16 })).toBeNull(); expect(wrongTotal({ kcal: 240, protein: 15, carbs: 60, fat: 5 })).toBeNull(); // bran: mostly fibre
  });
  it('nothing changes for anyone until the owner publishes it', async () => {
    const { db, rows } = fake(); const r = readReport(body())!;
    await addReport(db, r); await addReport(db, { ...r, note: 'Same here' });
    expect(await fixes(db)).toEqual({});
    const w = await waiting(db); expect(w).toHaveLength(1); expect(w[0]).toMatchObject({ people: 2, note: 'Pack says 416 · Same here' });
    expect(await decide(db, { action: 'fix', ...w[0], per100: { kcal: 9000 } })).toMatch(/can’t be right/); expect(await decide(db, { action: 'fix', ...w[0], per100: { kcal: 100 } })).toMatch(/calories, not 100/);
    expect(await fixes(db)).toEqual({});
    expect(await decide(db, { action: 'fix', ...w[0], per100: { kcal: 416 } })).toBeNull();
    expect((await fixes(db))['off:5000159461122'].per100).toEqual({ kcal: 416 }); expect(await waiting(db)).toEqual([]); expect(rows.every((x) => x.ai_name === 'FOOD-REPORT-DONE')).toBe(true);
    expect(JSON.stringify(await fixes(db))).not.toMatch(/Pack says/); // what people wrote stays private
    await decide(db, { action: 'undo', foodId: 'off:5000159461122', name: 'Oat bar' }); expect(await fixes(db)).toEqual({});
  });
  it('a record that is right is marked as checked, and a flood is stopped', async () => {
    const { db, rows } = fake(); await addReport(db, readReport(body())!); const [w] = await waiting(db);
    await decide(db, { action: 'keep', ...w }); const f = (await fixes(db))['off:5000159461122']; expect(f.at).toBeTruthy(); expect(f.per100).toBeUndefined();
    for (let i = 0; i < 500; i++) rows.push({ id: 1000 + i, ai_name: 'FOOD-REPORT', chosen_food_id: 'x', chosen_name: '{}' });
    expect(await addReport(db, readReport(body())!)).toBe('busy'); expect(groupReports([{ id: 1, created_at: '', chosen_food_id: 'a', chosen_name: 'broken' }])).toEqual([]);
  });
});
