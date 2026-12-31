import type { StateStorage } from 'zustand/middleware';

/**
 * Where the app's data is kept on the phone. If the phone refuses (storage full or blocked), the data stays on screen,
 * copies the app can fetch again are cleared to make room, and the person is told, with a way to try again. Never a
 * silent loss, and never a crash halfway through adding a meal.
 */
const CAN_FETCH_AGAIN = ['nutivili-photos-v5', 'nutivili-ext-search-9', 'nutivili-pack-photos', 'nutivili-shop-prices-3', 'nutivili-search-history', 'nutivili-recent-cook'];

let pending: { name: string; value: string } | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((f) => f());
/** True while the latest change is only on screen, not yet kept on the phone. */
export const saveFailed = () => pending != null;
export const onSaveState = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

function write(name: string, value: string): boolean {
  try { localStorage.setItem(name, value); return true; } catch { /* full or blocked */ }
  for (const k of CAN_FETCH_AGAIN) { try { localStorage.removeItem(k); } catch { return false; } }
  try { localStorage.setItem(name, value); return true; } catch { return false; }
}

export const safeStorage: StateStorage = {
  getItem: (name) => { try { return localStorage.getItem(name); } catch { return null; } },
  setItem: (name, value) => {
    const was = pending != null;
    pending = write(name, value) ? null : { name, value };
    if (was !== (pending != null)) tell();
  },
  removeItem: (name) => { try { localStorage.removeItem(name); } catch { /* blocked */ } },
};

/** Try the unsaved change again. True when it's kept now. */
export function retrySave(): boolean {
  if (pending && write(pending.name, pending.value)) { pending = null; tell(); }
  return pending == null;
}
