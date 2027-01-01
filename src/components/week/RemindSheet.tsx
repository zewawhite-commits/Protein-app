import { NATIVE } from '@/lib/web';
import { CalendarPlus } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { todayKey } from '@/lib/dates';
import { mealLabel } from '@/lib/meals';
import { calendarFile, planItems, routineItems } from '@/lib/planReminders';
import { DEFAULT_REMINDERS } from '../Notifications';
import { Sheet, cx } from '../ui';
import { haptic, toast } from '../fx';

/** Reminders for the week: while the app is open, or in the phone's own calendar, which works when it's closed too. */
export function RemindSheet({ open, days, onClose }: { open: boolean; days: string[]; onClose: () => void }) {
  const s = useStore(), reminders = s.settings.reminders ?? DEFAULT_REMINDERS, on = !!reminders.planOn;
  const ahead = days.filter((d) => d >= todayKey());
  const items = open ? [...planItems(ahead, { entries: s.entries, plans: s.scheduledWorkouts, exercises: s.exercises, workoutLogs: s.workoutLogs }, mealLabel, (m) => reminders[m as 'lunch']), ...routineItems(ahead, s.settings.routineTimes, s.routineDays)] : [];
  const timed = items.filter((i) => i.time), rest = items.length - timed.length;
  const toggle = async () => {
    haptic();
    const set = (planOn: boolean) => s.updateSettings({ reminders: { ...reminders, planOn } });
    if (on) return set(false);
    const has = 'Notification' in window, ok = has && (Notification.permission === 'granted' || (await Notification.requestPermission().catch(() => 'denied')) === 'granted');
    set(true);
    toast(ok ? 'Planner reminders on' : 'You’ll see them in the bell. This phone isn’t allowing notifications.');
  };
  const calendar = async () => {
    haptic();
    const file = new File([calendarFile(timed)], 'nutivili-week.ics', { type: 'text/calendar' });
    // The home screen app on iPhone can't download files, but it can hand them to Calendar.
    if (navigator.canShare?.({ files: [file] }) && /iphone|ipad|android/i.test(navigator.userAgent)) { try { await navigator.share({ files: [file] }); onClose(); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
    const url = URL.createObjectURL(file), a = document.createElement('a');
    a.href = url; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 30_000);
    toast('Open the file to add it to your calendar'); onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title="Remind me">
      <div className="divide-y divide-line pb-2" data-testid="remind-sheet">
        <div className="flex items-center gap-3 py-3">
          <div className="min-w-0 flex-1"><p className="text-[16px] font-semibold">Notifications</p><p className="text-[14px] text-silver">{NATIVE ? 'At the time you set, even when the app is closed.' : 'At the time you set, while Nutivili is open.'}</p></div>
          <button onClick={() => void toggle()} role="switch" aria-checked={on} aria-label="Planner notifications" className={cx('relative h-8 w-14 shrink-0 rounded-full transition', on ? 'bg-accent' : 'bg-line')}><span className={cx('absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all', on ? 'left-7' : 'left-1')} /></button>
        </div>
        <div className="py-4">
          <p className="text-[16px] font-semibold">Your phone’s calendar</p>
          <p className="text-[14px] text-silver">{NATIVE ? 'Puts your week beside everything else you have on.' : 'Reminds you even when the app is closed.'}</p>
          <button onClick={() => void calendar()} disabled={!timed.length} className="btn-primary mt-3 flex w-full items-center justify-center gap-2" data-testid="to-calendar"><CalendarPlus size={18} /> {timed.length ? `Add ${timed.length} to my calendar` : 'Nothing with a time yet'}</button>
          {rest > 0 && <p className="mt-2 text-[13px] text-silver">{rest} without a time {rest === 1 ? 'isn’t' : 'aren’t'} included. Set a time to add {rest === 1 ? 'it' : 'them'}.</p>}
        </div>
      </div>
    </Sheet>
  );
}
