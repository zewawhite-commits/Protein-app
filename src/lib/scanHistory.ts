/**
 * Recent scan results on this device, so a meal scanned before can be added again
 * (to the diary, a meal plan or saved meals) without another AI scan. Nothing here
 * counts as eaten: it's only a list of what was scanned.
 */
import type { Food } from './types.js';

export interface ScanRecord { id: string; at: number; dish: string; photoId?: string; items: { food: Food; grams: number }[] }

const KEY = 'nutivili-scan-history';
const MAX = 30;

export function scanHistory(): ScanRecord[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? (v as ScanRecord[]) : []; } catch { return []; }
}

function write(list: ScanRecord[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); } catch { /* storage full: skip */ }
}

/** Add or update one scan (follow-ups change the same scan, so it's kept once). */
export function recordScan(r: ScanRecord) {
  if (!r.items.length) return;
  write([r, ...scanHistory().filter((x) => x.id !== r.id)]);
}

export function removeScan(id: string) { write(scanHistory().filter((x) => x.id !== id)); }
export function clearScans() { write([]); }
