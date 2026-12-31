import { useMemo, useState } from 'react';
import { Medal } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { RACES, RACE_WEEKS, triathlonPlan, type RaceId } from '@/lib/triathlon';
import { formatDay, todayKey } from '@/lib/dates';
import { isOpen } from '@/lib/schedule';
import { Sheet, cx } from './ui';
import { haptic, tappedTwice, toast } from './fx';

const day = (d: string) => formatDay(d, { weekday: 'short', day: 'numeric', month: 'short' });
const SERIES = 'tri:';

/** Train for a triathlon: a week-by-week swim, bike and run plan that goes into the person's own planner. */
export function TriPlan() {
  const list = useStore((s) => s.scheduledWorkouts);
  const schedule = useStore((s) => s.scheduleWorkout);
  const remove = useStore((s) => s.removeScheduledWorkout);
  const [open, setOpen] = useState(false);
  const [race, setRace] = useState<RaceId>('sprint');
  const [weeks, setWeeks] = useState(12);
  const [days, setDays] = useState(4);
  const [start, setStart] = useState(todayKey());
  const plan = useMemo(() => triathlonPlan(race, start, weeks, days), [race, start, weeks, days]);
  const mine = list.filter((w) => w.seriesId?.startsWith(SERIES) && isOpen(w) && w.date >= todayKey());
  const week1 = plan.filter((s) => s.week === 1);
  const hours = (w: number) => { const m = plan.filter((s) => s.week === w).reduce((t, s) => t + s.minutes, 0); return `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ''}`.trim(); };
  const add = () => {
    if (tappedTwice('tri-add')) return;
    const seriesId = SERIES + crypto.randomUUID();
    for (const s of plan) schedule({ date: s.date, name: s.name, activity: s.activity, ...(s.minutes && { minutes: s.minutes }), note: s.note, seriesId });
    haptic([10, 30, 10]); setOpen(false);
    toast(`${plan.length} sessions added to your planner`, { action: { label: 'Undo', run: () => useStore.getState().scheduledWorkouts.filter((w) => w.seriesId === seriesId).forEach((w) => remove(w.id)) } });
  };
  const chip = (on: boolean, label: string, run: () => void) => <button key={label} role="radio" aria-checked={on} onClick={() => { haptic(); run(); }} className={cx('chip !h-11 text-[14px]', on && 'chip-on')}>{label}</button>;
  return (
    <>
      <button onClick={() => { haptic(); setOpen(true); }} className="card flex min-h-16 w-full items-center gap-3 p-4 text-left" data-testid="tri-open">
        <Medal size={20} className="shrink-0 text-accent" />
        <span className="min-w-0 flex-1"><span className="block font-semibold">Train for a triathlon</span><span className="text-[13px] text-silver">{mine.length ? `${mine.length} session${mine.length === 1 ? '' : 's'} left in your plan` : 'Swim, bike and run, week by week'}</span></span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Train for a triathlon">
        {mine.length > 0 ? (
          <div data-testid="tri-mine">
            <p className="text-[15px]">Next: <b>{[...mine].sort((a, b) => a.date.localeCompare(b.date))[0].name}</b>, {day([...mine].sort((a, b) => a.date.localeCompare(b.date))[0].date)}. {mine.length} session{mine.length === 1 ? '' : 's'} left. You’ll find them in your planner, where you can move or change any day.</p>
            <button onClick={() => { mine.forEach((w) => remove(w.id)); haptic(); setOpen(false); toast('Plan removed. Sessions you’ve done stay in your history.', { action: { label: 'Undo', run: () => mine.forEach((w) => { const { id: _i, createdAt: _c, updatedAt: _u, ...rest } = w; schedule(rest); }) } }); }} className="btn-ghost mt-4 w-full !text-warn" data-testid="tri-remove">Stop this plan</button>
          </div>
        ) : (
          <div className="space-y-5 pb-2">
            <div role="radiogroup" aria-label="Distance"><p className="label">Distance</p><div className="flex flex-wrap gap-2">{RACES.map((r) => chip(race === r.id, r.name, () => { setRace(r.id); setWeeks(r.weeks); }))}</div>
              {RACES.filter((r) => r.id === race).map((r) => <p key={r.id} className="num mt-1.5 text-[14px] text-silver">Swim {r.swim * 1000} m · Bike {r.bike} km · Run {r.run} km</p>)}</div>
            <div role="radiogroup" aria-label="Training days a week"><p className="label">Training days a week</p><div className="flex gap-2">{[3, 4, 5, 6].map((d) => chip(days === d, String(d), () => setDays(d)))}</div></div>
            <div role="radiogroup" aria-label="Length"><p className="label">Length</p><div className="flex gap-2">{RACE_WEEKS.filter((w) => w >= RACES.find((r) => r.id === race)!.weeks || race === 'sprint').map((w) => chip(weeks === w, `${w} weeks`, () => setWeeks(w)))}</div></div>
            <label className="block"><span className="label">Start from</span><input type="date" value={start} min={todayKey()} onChange={(e) => e.target.value && setStart(e.target.value)} className="field" data-testid="tri-start" /></label>
            <section data-testid="tri-preview">
              <p className="font-semibold">Week 1 <span className="num font-normal text-silver">· {hours(1)}</span></p>
              <ul className="mt-1 divide-y divide-line">{week1.map((s, i) => <li key={i} className="flex justify-between gap-3 py-2 text-[15px]"><span>{s.name}</span><span className="num shrink-0 text-silver">{day(s.date)} · {s.minutes} min</span></li>)}</ul>
              <p className="mt-2 text-[14px] text-silver">Builds slowly to about {hours(weeks - 1)} in week {weeks - 1}. Every fourth week is lighter. Race day: <b className="text-ink">{day(plan[plan.length - 1].date)}</b>.</p>
            </section>
            <p className="text-[13px] text-silver">A general beginner’s plan. You should already manage {race === 'olympic' ? '45' : '20'} minutes of easy activity. Check with a doctor first if you have a health condition, are pregnant or have been inactive, and stop if you feel chest pain, dizziness or sharp pain. Swim where there’s a lifeguard.</p>
            <button onClick={add} className="btn-primary w-full" data-testid="tri-add">Add to my planner</button>
          </div>
        )}
      </Sheet>
    </>
  );
}
