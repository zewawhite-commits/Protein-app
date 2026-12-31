import { BookOpen, CalendarDays } from 'lucide-react';
import { addDays, fromKey, todayKey } from '@/lib/dates';
import { cx } from './ui';
import { haptic } from './fx';

/** "today", "tomorrow", "Friday", "12 Mar": the day a plan is for. */
export function planDay(date: string): string {
  const t = todayKey();
  if (date === t) return 'today';
  if (date === addDays(t, 1)) return 'tomorrow';
  return fromKey(date).toLocaleDateString(undefined, date > t && date < addDays(t, 7) ? { weekday: 'long' } : { day: 'numeric', month: 'short' });
}

/**
 * Eaten or planned: every way of adding food asks this the same way. The Diary counts now (today or a past day); the
 * Meal Plan is for later (today or a day to come) and counts only once it's marked eaten.
 */
export function DiaryOrPlan({ plan, date, onChange, className }: { plan: boolean; date: string; onChange: (plan: boolean, date: string) => void; className?: string }) {
  const t = todayKey(), days = plan ? [t, addDays(t, 1), addDays(t, 2)] : [t, addDays(t, -1)];
  const pick = (p: boolean) => { if (p === plan) return; haptic(); onChange(p, p ? (date < t ? t : date) : date > t ? t : date); };
  const side = (p: boolean, Icon: typeof BookOpen, title: string, sub: string) => (
    <button type="button" role="radio" aria-checked={plan === p} onClick={() => pick(p)} data-testid={p ? 'to-plan' : 'to-diary'} className={cx('flex min-h-14 items-center gap-2.5 rounded-[18px] px-3.5 text-left transition', plan === p ? 'bg-surface shadow-sm' : 'text-silver')}>
      <Icon size={19} className={plan === p ? 'text-accent' : ''} /><span className="min-w-0"><span className="block text-[15px] font-bold leading-tight">{title}</span><span className="block truncate text-[13px] text-silver">{sub}</span></span>
    </button>
  );
  return (
    <div className={className} data-testid="diary-or-plan">
      <div role="radiogroup" aria-label="Diary or Meal Plan" className="grid grid-cols-2 gap-1 rounded-[22px] bg-raised p-1">{side(false, BookOpen, 'Diary', 'Counts now')}{side(true, CalendarDays, 'Meal Plan', 'For later')}</div>
      <div className="mt-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
        {days.map((d) => <button type="button" key={d} aria-pressed={d === date} onClick={() => { haptic(); onChange(plan, d); }} className={cx('chip shrink-0 capitalize', d === date && 'chip-on')}>{d === addDays(t, -1) ? 'Yesterday' : planDay(d)}</button>)}
        <label className={cx('chip relative shrink-0', !days.includes(date) && 'chip-on')} data-testid="log-date">{days.includes(date) ? 'Other day' : planDay(date)}
          <input type="date" value={date} {...(plan ? { min: t } : { max: t })} onChange={(e) => { const d = e.target.value; if (d) onChange(d > t || (plan && d === t), d); }} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label="Day to add this food" />
        </label>
      </div>
    </div>
  );
}
