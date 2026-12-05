/**
 * Import food history from another app's CSV export (MyFitnessPal, Cronometer, Lose It! and similar).
 * Only the numbers in the file are used: nothing is looked up, guessed or filled in.
 * Each row becomes one diary entry holding exactly that row's calories and nutrients.
 */
import type { BaseMeal } from './types';

export type ImportedRow = {
  date: string;
  meal: BaseMeal;
  name: string;
  kcal: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  fiber: number | null;
  sugar: number | null;
  sodium: number | null;
};

export type DateOrder = 'mdy' | 'dmy';

export type CsvImport = {
  rows: ImportedRow[];
  /** Rows that couldn't be read (no date, or no calories and no protein). */
  skipped: number;
  /** True when dates like 03/04/2026 appear, so the person can say which order they're in. */
  ambiguousDates: boolean;
  from: string | null;
  to: string | null;
  /** Which columns were found, for the preview. */
  found: string[];
};

/** Splits CSV text into rows of cells (quotes, commas or semicolons, CRLF and a leading BOM handled). */
export function parseCsv(text: string): string[][] {
  const t = text.replace(/^﻿/, '');
  const firstLine = t.split(/\r?\n/, 1)[0] ?? '';
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const out: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      row.push(cell); out.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); out.push(row); }
  return out.filter((r) => r.some((x) => x.trim() !== ''));
}

const norm = (h: string) => h.trim().toLowerCase().replace(/\s+/g, ' ');
const COLS: { key: keyof ImportedRow | 'amount'; label: string; test: RegExp }[] = [
  { key: 'date', label: 'Date', test: /^(date|day)$/ },
  { key: 'meal', label: 'Meal', test: /^(meal|group|type|meal type|meal name)$/ },
  { key: 'name', label: 'Food', test: /^(food name|food|name|description|item)$/ },
  { key: 'amount', label: 'Amount', test: /^(amount|quantity|serving|servings)$/ },
  { key: 'kcal', label: 'Calories', test: /^(calories|energy|kcal|energy \(kcal\)|calories \(kcal\)|cals)$/ },
  { key: 'protein', label: 'Protein', test: /^protein( \(g\))?$/ },
  { key: 'carbs', label: 'Carbs', test: /^(carbohydrates|carbs|total carbs|net carbs)( \(g\))?$/ },
  { key: 'fat', label: 'Fat', test: /^(fat|total fat)( \(g\))?$/ },
  { key: 'fiber', label: 'Fibre', test: /^(fiber|fibre|dietary fiber)( \(g\))?$/ },
  { key: 'sugar', label: 'Sugar', test: /^(sugar|sugars|total sugars)( \(g\))?$/ },
  { key: 'sodium', label: 'Sodium', test: /^sodium( \(mg\))?$/ },
];

const num = (v: string | undefined): number | null => {
  if (v == null) return null;
  const s = v.trim().replace(/\s/g, '');
  if (!s || s === '-' || s === '–') return null;
  // "1,234.5" or "1234,5" (decimal comma).
  const clean = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  const n = Number(clean);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

export function mealOf(v: string | undefined): BaseMeal {
  const s = (v ?? '').toLowerCase();
  if (/breakfast/.test(s)) return 'breakfast';
  if (/lunch/.test(s)) return 'lunch';
  if (/dinner|supper/.test(s)) return 'dinner';
  return 'snack';
}

const pad = (n: number) => String(n).padStart(2, '0');
/** YYYY-MM-DD from "2026-03-04", "03/04/2026", "4.3.2026" or "2026/03/04"; null when it can't be read. */
export function dateOf(v: string | undefined, order: DateOrder): string | null {
  const s = (v ?? '').trim().slice(0, 10);
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return valid(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (!m) return null;
  const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
  const [a, b] = [+m[1], +m[2]];
  return order === 'mdy' ? valid(y, a, b) : valid(y, b, a);
}
function valid(y: number, mo: number, d: number): string | null {
  if (y < 1990 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, mo - 1, d);
  return dt.getMonth() === mo - 1 ? `${y}-${pad(mo)}-${pad(d)}` : null;
}

/** Reads an export. `order` decides dates like 03/04/2026 (month/day by default, as US apps write them). */
export function readImport(text: string, order: DateOrder = 'mdy'): CsvImport {
  const grid = parseCsv(text);
  const empty: CsvImport = { rows: [], skipped: 0, ambiguousDates: false, from: null, to: null, found: [] };
  if (grid.length < 2) return empty;
  // The header is the first row that has a date column and a calories or protein column (some exports have a title line first).
  const hi = grid.findIndex((r) => r.some((h) => COLS[0].test.test(norm(h))) && r.some((h) => /^(calories|energy|kcal|protein)/.test(norm(h))));
  if (hi < 0) return empty;
  const head = grid[hi].map(norm);
  const idx = Object.fromEntries(COLS.map((c) => [c.key, head.findIndex((h) => c.test.test(h))])) as Record<string, number>;
  const found = COLS.filter((c) => idx[c.key] >= 0).map((c) => c.label);
  const rows: ImportedRow[] = [];
  let skipped = 0, ambiguous = false;
  for (const r of grid.slice(hi + 1)) {
    const rawDate = r[idx.date];
    const sm = (rawDate ?? '').trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/);
    if (sm && +sm[1] <= 12 && +sm[2] <= 12 && sm[1] !== sm[2]) ambiguous = true;
    const date = dateOf(rawDate, order);
    const kcal = num(r[idx.kcal]), protein = num(r[idx.protein]);
    if (!date || (kcal == null && protein == null)) { skipped++; continue; }
    const mealText = idx.meal >= 0 ? r[idx.meal] : '';
    const food = idx.name >= 0 ? r[idx.name]?.trim() : '';
    const amount = idx.amount >= 0 ? r[idx.amount]?.trim() : '';
    const name = (food || (mealText ? `${mealText.trim()} total` : 'Imported food')).slice(0, 80) + (amount ? ` (${amount.slice(0, 30)})` : '');
    rows.push({
      date, meal: mealOf(mealText), name, kcal, protein,
      carbs: num(r[idx.carbs]), fat: num(r[idx.fat]), fiber: num(r[idx.fiber]), sugar: num(r[idx.sugar]), sodium: num(r[idx.sodium]),
    });
  }
  const dates = rows.map((x) => x.date).sort();
  return { rows, skipped, ambiguousDates: ambiguous, from: dates[0] ?? null, to: dates[dates.length - 1] ?? null, found };
}

/** A key that's the same for the same row, so importing a file twice doesn't add it twice. */
export const importKey = (r: Pick<ImportedRow, 'date' | 'meal' | 'name' | 'kcal' | 'protein'>) => `${r.date}|${r.meal}|${r.name.toLowerCase()}|${r.kcal ?? ''}|${r.protein ?? ''}`;
