/**
 * Recent scan results on this device, so a meal scanned before can be added again
 * (to the diary, a meal plan or saved meals) without another AI scan. Nothing here
 * counts as eaten: it's only a list of what was scanned.
 */
import type { Food } from './types.js';
import { addDays, formatDay, todayKey } from './dates.js';

/** What the person did with a scan: shown on the result screen and in Scan history, and kept when they come back. */
export interface ScanStatus { kind: 'logged' | 'saved' | 'planned'; date?: string; at: number }
export interface ScanRecord { id: string; at: number; dish: string; photoId?: string; items: { food: Food; grams: number }[]; status?: ScanStatus }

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
  const old = scanHistory().find((x) => x.id === r.id);
  write([{ ...r, status: r.status ?? old?.status }, ...scanHistory().filter((x) => x.id !== r.id)]);
}

/** Remember what happened to a scan (Added to Diary / Saved for later / Planned for …). */
export function setScanStatus(id: string, status: ScanStatus) {
  write(scanHistory().map((x) => (x.id === id ? { ...x, status } : x)));
}

export function scanStatusLabel(s?: ScanStatus): string {
  if (!s) return 'Not logged yet';
  if (s.kind === 'logged') return 'Added to Diary';
  if (s.kind === 'saved') return 'Saved for later';
  const d = s.date ?? todayKey(), t = todayKey();
  if (d === t) return 'Planned for today';
  if (d === addDays(t, 1)) return 'Planned for tomorrow';
  const within = d > t && d <= addDays(t, 6);
  return `Planned for ${formatDay(d, within ? { weekday: 'long' } : { weekday: 'long', day: 'numeric', month: 'long' })}`;
}

export function removeScan(id: string) { write(scanHistory().filter((x) => x.id !== id)); }
export function clearScans() { write([]); }
