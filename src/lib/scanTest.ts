/**
 * The owner's scan accuracy test, third round: photos of real meals that were weighed ingredient by ingredient, put through
 * the app's own scanner. It spends the owner's Claude credit, so it can never go past LIMIT_USD in total: the most
 * a scan could cost is set aside before it starts, and only given back once the real cost is known.
 */
import plates from '@/data/scanTest.json';
import { aiHeaders } from './premium';
import { matchItems } from './recognize-client';
import type { RecognitionResult } from './recognition';

export const LIMIT_USD = 1.5;
/** The most one scan can cost (a full-length answer): set aside for each scan, and kept if its real cost never comes back. */
export const SET_ASIDE = 0.18;
/** A phone cuts the connection when someone switches to another app. The test picks itself up again when they're back. */
export const DROPPED = 'The connection dropped. Press the button to carry on.';
/** At most ten scans a minute, under the app's own speed limit. */
const PACE_MS = 6000;
export interface Plate { id: number; kcal: number; grams: number; protein: number; foods: [string, number][] }
/** Twelve meals the scanner has never seen. Plates with dry-listed grains are left out: their true calories are wrong in the source. */
const ROUND = [33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44];
export const PLATES = ROUND.map((id) => (plates as unknown as Plate[]).find((p) => p.id === id)!);
/** What the first two rounds really cost, from the server's own record ($0.993), rounded up: it counts towards the limit too. */
export const SPENT_BEFORE = 1;
export interface Scanned { id: number; kcal: number; grams: number; protein: number; foods: { name: string; grams: number; record: string }[] }
export interface TestState { spent: number; done: Scanned[] }

const KEY = 'nutivili-scan-test-v3';
export const loadTest = (): TestState => { try { const s = JSON.parse(localStorage.getItem(KEY) ?? '') as TestState; return Number.isFinite(s.spent) && Array.isArray(s.done) ? s : { spent: SPENT_BEFORE, done: [] }; } catch { return { spent: SPENT_BEFORE, done: [] }; } };
export const saveTest = (s: TestState) => localStorage.setItem(KEY, JSON.stringify(s));
export const canScan = (s: TestState) => s.spent + SET_ASIDE <= LIMIT_USD + 1e-9;

export function score(done: Scanned[]) {
  const rows = done.flatMap((d) => { const p = PLATES.find((x) => x.id === d.id); return p ? [{ p, d }] : []; });
  const mean = (f: (r: (typeof rows)[number]) => number) => (rows.length ? rows.reduce((a, r) => a + f(r), 0) / rows.length : 0);
  return {
    n: rows.length,
    kcalOff: mean((r) => Math.abs(r.d.kcal - r.p.kcal)), kcalPct: 100 * mean((r) => Math.abs(r.d.kcal - r.p.kcal) / r.p.kcal),
    gramsPct: 100 * mean((r) => Math.abs(r.d.grams - r.p.grams) / r.p.grams),
    lean: 100 * mean((r) => (r.d.kcal - r.p.kcal) / r.p.kcal),
    within25: rows.filter((r) => Math.abs(r.d.kcal - r.p.kcal) / r.p.kcal <= 0.25).length,
  };
}

/** What a scan comes to, the way the app adds it up before the person changes anything. */
export function total(id: number, r: RecognitionResult): Scanned {
  const rows = matchItems(r, []).map((m) => ({ name: m.item.name, grams: m.item.estimatedGrams, food: m.candidates[0] }));
  const sum = (k: 'kcal' | 'protein') => Math.round(rows.reduce((a, x) => a + ((x.food?.per100[k] ?? 0) * x.grams) / 100, 0));
  return { id, kcal: sum('kcal'), protein: sum('protein'), grams: Math.round(rows.reduce((a, x) => a + x.grams, 0)), foods: rows.map((x) => ({ name: x.name, grams: x.grams, record: x.food?.name ?? 'no record' })) };
}

/** Scans the plates not done yet, one at a time. Stops at the limit, on the first error, or when asked. */
export async function runTest(onStep: (s: TestState) => void, stopped: () => boolean, pace = PACE_MS): Promise<string | null> {
  let s = loadTest(), last = 0;
  for (const p of PLATES) {
    if (stopped()) return null;
    if (s.done.some((d) => d.id === p.id)) continue;
    if (!canScan(s)) return `Stopped before the $${LIMIT_USD.toFixed(2)} limit.`;
    const wait = last + pace - Date.now();
    if (last && wait > 0) await new Promise((r) => setTimeout(r, wait));
    if (stopped()) return null;
    last = Date.now();
    const photo = await fetch(`${import.meta.env.BASE_URL}scan-test/${p.id}.jpg`);
    if (!photo.ok) return 'Couldn’t load the test photos. Nothing was spent on this one.';
    const bytes = new Uint8Array(await photo.arrayBuffer());
    let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    const headers = await aiHeaders();
    const before = s.spent;
    s = { ...s, spent: before + SET_ASIDE }; saveTest(s);
    let data: (RecognitionResult & { costUsd?: number | null; cached?: boolean; error?: string }) | null = null;
    try {
      const res = await fetch('/api/recognize', { method: 'POST', headers, body: JSON.stringify({ image: btoa(bin), mediaType: 'image/jpeg' }) });
      data = await res.json();
      // Turned away before the AI saw the photo (signed out, or too many in a minute): nothing was charged.
      if ([401, 403, 429].includes(res.status)) { s = { ...s, spent: before }; saveTest(s); }
      if (!res.ok || !data?.items) return data?.error ?? 'The scan failed.';
    } catch { return DROPPED; } finally { onStep(s); }
    const cost = typeof data.costUsd === 'number' ? data.costUsd : data.cached ? 0 : SET_ASIDE;
    s = { spent: before + cost, done: [...s.done, total(p.id, data)] }; saveTest(s); onStep(s);
  }
  return null;
}
