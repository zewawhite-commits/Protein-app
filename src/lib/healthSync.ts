/** Copies steps from the phone's health app into Nutivili. Only in the phone app, and only on a phone where it was switched on. */
import { useStore } from '@/store/useStore';
import { healthAdapter, type StepDay } from './activity';
import { addDays, todayKey } from './dates';

const KEY = 'nutivili-health';
export const healthOn = () => { try { return localStorage.getItem(KEY) === 'on'; } catch { return false; } };
const keep = (on: boolean) => { try { if (on) localStorage.setItem(KEY, 'on'); else localStorage.removeItem(KEY); } catch { /* storage blocked */ } };

/** What to save from the phone. Steps someone typed for a day stay unless the phone counted more. */
export function daysToSave(read: { date: string; steps: number; km?: number; activeKcal?: number }[], have: Record<string, StepDay>, source: StepDay['source']): [string, Omit<StepDay, 'updatedAt'>][] {
  return read.flatMap((d) => {
    const old = have[d.date], day = { steps: d.steps, ...(d.km != null && { km: d.km }), ...(d.activeKcal != null && { activeKcal: d.activeKcal }), source };
    if (old?.source === 'manual' && old.steps >= d.steps) return [];
    if (old && old.steps === day.steps && old.km === day.km && old.activeKcal === day.activeKcal) return [];
    return [[d.date, day] as [string, Omit<StepDay, 'updatedAt'>]];
  });
}

let busy = false;
export async function syncHealth(days = 7): Promise<number> {
  if (!healthAdapter || !healthOn() || busy || !useStore.getState().profile) return 0;
  busy = true;
  try {
    const today = todayKey(), read = await healthAdapter.readDays(addDays(today, 1 - days), today), st = useStore.getState();
    const save = daysToSave(read, st.steps ?? {}, healthAdapter.name === 'Apple Health' ? 'healthkit' : 'healthconnect');
    for (const [date, day] of save) st.setSteps(date, day as StepDay);
    return read.length;
  } finally { busy = false; }
}
/** Asks the phone, then reads the last 30 days. */
export async function healthStart(): Promise<'on' | 'missing' | 'no'> {
  if (!healthAdapter || !(await healthAdapter.available())) return 'missing';
  if (!(await healthAdapter.requestPermission())) return 'no';
  keep(true);
  await syncHealth(30).catch(() => 0);
  return 'on';
}
export const healthStop = () => keep(false);
