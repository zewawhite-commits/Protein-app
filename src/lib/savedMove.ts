import { useStore } from '@/store/useStore';
import type { CookSave } from './schedule';
import { saveFailed } from './safeStorage';

/** Saved recipes used to live only on this phone. Moved once into the account's data, so they sync and are backed up. */
export function moveSavedRecipes() {
  const read = (k: string): unknown[] => { try { const v = JSON.parse(localStorage.getItem(k) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
  const cooks = read('nutivili-saved-cook') as CookSave[], dishes = read('nutivili-saved-recipes').filter((x): x is string => typeof x === 'string');
  if (!cooks.length && !dishes.length) return;
  const have = new Set(useStore.getState().savedCooks.map((c) => c.id)), now = Date.now();
  const add: CookSave[] = [...cooks.filter((c) => c?.id && c.name).map((c, i) => ({ ...c, createdAt: now - i })), ...dishes.map((id, i) => ({ id, name: '', kind: 'dish' as const, createdAt: now - i }))].filter((c) => !have.has(c.id));
  if (add.length) useStore.setState((s) => ({ savedCooks: [...add, ...s.savedCooks] }));
  if (saveFailed()) return;
  try { localStorage.removeItem('nutivili-saved-cook'); localStorage.removeItem('nutivili-saved-recipes'); } catch { /* blocked: moved again next time, nothing doubles */ }
}
