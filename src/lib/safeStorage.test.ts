import { afterEach, describe, expect, it, vi } from 'vitest';
import { onSaveState, retrySave, safeStorage, saveFailed } from './safeStorage';

const full = () => { throw new DOMException('full', 'QuotaExceededError'); };
function fake(set: (k: string, v: string) => void) {
  const m = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, removeItem: (k: string) => { m.delete(k); }, setItem: (k: string, v: string) => { set(k, v); m.set(k, v); } });
  return m;
}
afterEach(() => { vi.unstubAllGlobals(); });

describe('saving on the phone', () => {
  it('never throws when storage is full, says so once, and saves on retry', () => {
    let blocked = true; const seen: boolean[] = [];
    const m = fake(() => { if (blocked) full(); });
    const stop = onSaveState(() => seen.push(saveFailed()));
    expect(() => safeStorage.setItem('protein-app', '1')).not.toThrow();
    safeStorage.setItem('protein-app', '2');
    expect(saveFailed()).toBe(true); expect(retrySave()).toBe(false);
    blocked = false;
    expect(retrySave()).toBe(true);
    expect(m.get('protein-app')).toBe('2');
    expect(seen).toEqual([true, false]); stop();
  });
  it('makes room by clearing pictures it can fetch again, never the diary', () => {
    const m = fake((k) => { if (k === 'protein-app' && m.has('nutivili-photos-v5')) full(); });
    m.set('nutivili-photos-v5', 'x'); m.set('nutivili-trash', 'keep');
    safeStorage.setItem('protein-app', 'diary');
    expect(m.get('protein-app')).toBe('diary'); expect(m.has('nutivili-photos-v5')).toBe(false); expect(m.get('nutivili-trash')).toBe('keep'); expect(saveFailed()).toBe(false);
  });
});
