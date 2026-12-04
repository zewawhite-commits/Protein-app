import type { LogEntry } from './types';

/** Food you deleted from the Diary, kept on this device for 30 days so it can be restored. */
const KEY = 'nutivili-trash';
const KEEP_MS = 30 * 86400e3;
export interface Trashed { entry: LogEntry; at: number }

export function trashList(now = Date.now()): Trashed[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]') as Trashed[];
    return Array.isArray(list) ? list.filter((t) => t?.entry?.id && now - t.at < KEEP_MS) : [];
  } catch { return []; }
}
function save(list: Trashed[]) { try { localStorage.setItem(KEY, JSON.stringify(list.slice(-200))); } catch { /* storage full or blocked */ } }
export function toTrash(entry: LogEntry, now = Date.now()) { save([...trashList(now).filter((t) => t.entry.id !== entry.id), { entry, at: now }]); }
export function fromTrash(id: string) { save(trashList().filter((t) => t.entry.id !== id)); }
export function emptyTrash() { save([]); }
