import { useState } from 'react';
import { Feather } from 'lucide-react';
import { addDays, formatDay, todayKey } from '@/lib/dates';
import { isLighter, nextLighter } from '@/lib/lighterWeek';
import { useStore } from '@/store/useStore';
import { haptic, toast } from './fx';
import { Sheet, cx } from './ui';

/** Every nth week: n − 1 normal weeks (this one counts), then the light one. */
const EVERY: [number, string][] = [[4, 'Every 4th week'], [5, 'Every 5th week'], [6, 'Every 6th week'], [8, 'Every 8th week']];
/** Plan lighter training weeks, or start one now. */
export function LighterWeekRow() {
  const l = useStore((s) => s.settings.lighterWeeks), update = useStore((s) => s.updateSettings);
  const [open, setOpen] = useState(false), today = todayKey(), on = isLighter(l, today), next = nextLighter(l, today);
  return (
    <>
      <button onClick={() => { haptic(); setOpen(true); }} className="flex min-h-14 w-full items-center gap-3 px-1 text-left" data-testid="lighter-row">
        <Feather size={20} className="text-accent" />
        <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold">Lighter weeks</span><span className="block text-[14px] text-silver">{on ? 'This week is a lighter one' : next ? `Next: week of ${formatDay(next, { day: 'numeric', month: 'short' })}` : 'Plan an easier week now and then'}</span></span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Lighter weeks">
        <p className="text-[15px] leading-relaxed text-silver">A week with fewer sets and a little less weight gives your body time to recover after a few hard ones. Your workouts only change when you tap “Make it lighter”.</p>
        <div className="mt-4 space-y-2">{EVERY.map(([n, label]) => <button key={n} onClick={() => { haptic(); update({ lighterWeeks: { every: n, from: on ? l!.from : addDays(today, 7 * (n - 1)) } }); }} aria-pressed={l?.every === n} className={cx('chip !h-12 w-full justify-center', l?.every === n && 'chip-on')}>{label}</button>)}</div>
        {!on && <button onClick={() => { haptic(15); update({ lighterWeeks: { every: l?.every ?? 0, from: today } }); toast('This is a lighter week'); setOpen(false); }} className="btn-primary mt-4 w-full">Start one this week</button>}
        {l && <button onClick={() => { haptic(); update({ lighterWeeks: undefined }); toast('Lighter weeks are off'); setOpen(false); }} className="btn-ghost mt-2 w-full">Turn off</button>}
      </Sheet>
    </>
  );
}
