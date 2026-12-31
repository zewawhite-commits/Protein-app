import { useEffect } from 'react';
import { useStore } from '@/store/useStore';
import { useSession } from './account';
import { todayKey } from './dates';
import { loggedDays, loggingStreak } from './streak';
import { saveActivity } from './social';
import { touchSeen } from './dm';

const KEY = 'nutivili-activity';
/** My activity, counted from the days I actually logged food. */
export function myActivity() {
  const { entries } = useStore.getState(), today = todayKey();
  const last = [...loggedDays(entries)].filter((d) => d <= today).sort().pop() ?? null;
  return { ...loggingStreak(entries.filter((e) => e.date <= today), today), last };
}
/** Saves those figures for my profile, only when they changed. */
export async function syncActivity(force = false): Promise<void> {
  const a = myActivity(), now = JSON.stringify([a.current, a.longest, a.total, a.last]);
  let was = ''; try { was = localStorage.getItem(KEY) ?? ''; } catch { /* storage off */ }
  if (!force && was === now) return;
  await saveActivity(a);
  try { localStorage.setItem(KEY, now); } catch { /* storage off */ }
}
/** Runs quietly while signed in; a failed save is tried again after the next change. */
export function useActivitySync() {
  const session = useSession(), entries = useStore((s) => s.entries);
  useEffect(() => {
    if (!session) return;
    const t = setTimeout(() => { void syncActivity().catch(() => undefined); }, 3000);
    return () => clearTimeout(t);
  }, [session, entries]);
  // "Online", only for people who switched it on.
  useEffect(() => {
    if (!session) return;
    const here = () => { if (document.visibilityState === 'visible') void touchSeen(); };
    here(); const t = setInterval(here, 60_000);
    return () => clearInterval(t);
  }, [session]);
}
