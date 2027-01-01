import { useEffect } from 'react';
import { useStore } from '@/store/useStore';
import { todayKey } from './dates';
import { dueRepeats } from './grocery';

/** Runs in the app shell: makes the next copy of a repeating grocery list once its day has come. */
export function useRepeatLists() {
  const lists = useStore((s) => s.groceryLists);
  useEffect(() => {
    const run = () => {
      if (document.visibilityState === 'hidden') return;
      const st = useStore.getState(), { fresh, old } = dueRepeats(st.groceryLists, todayKey(), st.pantry);
      // The old list first, so the new one ends up on top.
      for (const l of [...old, ...fresh]) st.saveGroceryList(l);
    };
    run();
    document.addEventListener('visibilitychange', run);
    return () => document.removeEventListener('visibilitychange', run);
  }, [lists]);
}
