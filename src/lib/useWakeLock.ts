import { useEffect } from 'react';

/** Keeps the screen on while cooking or training (where the phone allows it). */
export function useWakeLock() {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null, gone = false;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    const get = () => { nav.wakeLock?.request('screen').then((l) => { if (gone) void l.release().catch(() => undefined); else lock = l; }, () => undefined); };
    get();
    const again = () => { if (document.visibilityState === 'visible') get(); };
    document.addEventListener('visibilitychange', again);
    return () => { gone = true; document.removeEventListener('visibilitychange', again); void lock?.release().catch(() => undefined); };
  }, []);
}
