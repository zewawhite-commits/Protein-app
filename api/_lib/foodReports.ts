/**
 * Food corrections. Anyone can report a wrong food; the owner checks it; an approved correction then reaches everybody.
 * Reports wait in recognition_feedback (server-only). What was decided is kept in app_config under "food_fixes".
 */
import type { SupabaseClient } from '@supabase/supabase-js';

export const WAITING = 'FOOD-REPORT', DONE = 'FOOD-REPORT-DONE';
export const WHATS = ['calories', 'protein', 'carbs', 'fat', 'serving', 'ingredients', 'product', 'name', 'other'] as const;
export const NUTS = ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'satFat', 'sodium'] as const;
export type Nut = (typeof NUTS)[number];
export type Values = Partial<Record<Nut, number>>;
export interface FoodReport { foodId: string; name: string; what: (typeof WHATS)[number][]; now: Values; should: Values; note: string }
export interface Waiting extends FoodReport { ids: number[]; people: number; at: string }
export interface Fix { name: string; at: string; per100?: Values }

const MAX: Record<Nut, number> = { kcal: 900, protein: 100, carbs: 100, fat: 100, fiber: 100, sugar: 100, satFat: 100, sodium: 40000 };
const text = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n) : '');

/** Only numbers a food can have per 100 g, or null when one of them is impossible. */
export function cleanValues(v: unknown): Values | null {
  const out: Values = {};
  if (v && typeof v === 'object') for (const k of NUTS) {
    const x = (v as Record<string, unknown>)[k];
    if (x == null || x === '') continue;
    if (typeof x !== 'number' || !Number.isFinite(x) || x < 0 || x > MAX[k]) return null;
    out[k] = Math.round(x * 100) / 100;
  }
  return out;
}
/** Why a correction can't be right, or null. Checked against the whole record as it will be. */
export function wrongTotal(v: Values): string | null {
  const g = (v.protein ?? 0) + (v.carbs ?? 0) + (v.fat ?? 0);
  if (g > 105) return 'Protein, carbs and fat add up to more than 100 g.';
  if ((v.sugar ?? 0) > (v.carbs ?? 100) + 1) return 'Sugar is more than the carbs.';
  if ((v.satFat ?? 0) > (v.fat ?? 100) + 1) return 'Saturated fat is more than the fat.';
  if (v.kcal != null && v.protein != null && v.carbs != null && v.fat != null) {
    const made = v.protein * 4 + v.carbs * 4 + v.fat * 9, low = made - Math.max(v.carbs, 0) * 4 * 0.9 - 30;
    if (v.kcal > made * 1.25 + 30 || v.kcal < Math.min(low, made * 0.7 - 30)) return `Those nutrients make about ${Math.round(made)} calories, not ${Math.round(v.kcal)}.`;
  }
  return null;
}

export function readReport(b: Record<string, unknown>): FoodReport | null {
  const foodId = text(b.foodId, 80), name = text(b.name, 160);
  const what = Array.isArray(b.what) ? WHATS.filter((w) => (b.what as unknown[]).includes(w)) : [];
  const should = cleanValues(b.should), now = cleanValues(b.now);
  if (!/^[a-z-]+:[\w.-]+/i.test(foodId) || /^(custom|once)/.test(foodId) || !name || !what.length || !should) return null;
  return { foodId, name, what, now: now ?? {}, should, note: text(b.note, 300) };
}

export async function addReport(db: SupabaseClient, r: FoodReport): Promise<'ok' | 'busy' | 'failed'> {
  // A flood of reports can't fill the table: past 500 waiting, no more are taken until some are looked at.
  const { count } = await db.from('recognition_feedback').select('id', { count: 'exact', head: true }).eq('ai_name', WAITING);
  if ((count ?? 0) >= 500) return 'busy';
  const { error } = await db.from('recognition_feedback').insert({ ai_name: WAITING, chosen_food_id: r.foodId, chosen_name: JSON.stringify({ name: r.name, what: r.what, now: r.now, should: r.should, note: r.note }), candidate_rank: -1, kind: 'item' });
  return error ? 'failed' : 'ok';
}

/** One line per food, the most reported first. */
export function groupReports(rows: { id: number; created_at: string; chosen_food_id: string; chosen_name: string | null }[]): Waiting[] {
  const by = new Map<string, Waiting>();
  for (const row of rows) {
    let d: Omit<FoodReport, 'foodId'>;
    try { d = JSON.parse(row.chosen_name ?? ''); } catch { continue; }
    const had = by.get(row.chosen_food_id);
    if (!had) { by.set(row.chosen_food_id, { foodId: row.chosen_food_id, ...d, ids: [row.id], people: 1, at: row.created_at }); continue; }
    had.ids.push(row.id); had.people++;
    had.what = [...new Set([...had.what, ...d.what])];
    had.should = { ...d.should, ...had.should };
    if (d.note) had.note = [had.note, d.note].filter(Boolean).join(' · ').slice(0, 900);
  }
  return [...by.values()].sort((a, b) => b.people - a.people || a.at.localeCompare(b.at));
}
export async function waiting(db: SupabaseClient): Promise<Waiting[]> {
  const { data } = await db.from('recognition_feedback').select('id, created_at, chosen_food_id, chosen_name').eq('ai_name', WAITING).order('id').limit(500);
  return groupReports((data ?? []) as never);
}

export async function fixes(db: SupabaseClient): Promise<Record<string, Fix>> {
  const { data, error } = await db.from('app_config').select('value').eq('key', 'food_fixes').maybeSingle();
  if (error) throw new Error(error.message);
  try { return data?.value ? (JSON.parse(data.value as string) as Record<string, Fix>) : {}; } catch { throw new Error('The saved corrections can’t be read.'); }
}

/** The owner's decision: publish corrected numbers, take a correction back, or say the record is right. */
export async function decide(db: SupabaseClient, b: Record<string, unknown>): Promise<string | null> {
  const foodId = text(b.foodId, 80), name = text(b.name, 160), ids = Array.isArray(b.ids) ? b.ids.filter((x): x is number => Number.isInteger(x)).slice(0, 500) : [];
  if (!foodId || !name || (b.action !== 'fix' && b.action !== 'keep' && b.action !== 'undo')) return 'Nothing to do.';
  const all = await fixes(db);
  if (b.action === 'undo') delete all[foodId];
  else if (b.action === 'keep') all[foodId] = { ...all[foodId], name, at: new Date().toISOString() };
  else {
    const v = cleanValues(b.per100);
    if (!v || !Object.keys(v).length) return 'Check the numbers: one of them can’t be right for 100 g.';
    const bad = wrongTotal({ ...(cleanValues(b.now) ?? {}), ...v });
    if (bad) return bad;
    all[foodId] = { name, at: new Date().toISOString(), per100: v };
  }
  const { error } = await db.from('app_config').upsert({ key: 'food_fixes', value: JSON.stringify(all) });
  if (error) return 'That didn’t save. Try again.';
  if (ids.length) {
    const r = await db.from('recognition_feedback').update({ ai_name: DONE }).in('id', ids).eq('ai_name', WAITING);
    if (r.error) return 'The decision is saved, but the report is still on your list. Try again.';
  }
  return null;
}
