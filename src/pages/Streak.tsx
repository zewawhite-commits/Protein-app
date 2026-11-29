import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Flame, Trophy } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { addDays, fromKey, todayKey } from '@/lib/dates';
import { MILESTONES, loggedDays, loggingStreak } from '@/lib/streak';
import { cx } from '@/components/ui';

/** Dedicated streak page: consecutive days with food logged, longest streak, calendar and milestones. */
export default function Streak() {
  const nav = useNavigate();
  const entries = useStore((s) => s.entries);
  const today = todayKey();
  const s = useMemo(() => loggingStreak(entries, today), [entries, today]);
  const days = useMemo(() => loggedDays(entries), [entries]);
  // This week, Monday first.
  const dow = (fromKey(today).getDay() + 6) % 7;
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - dow));
  // Last 5 weeks as a calendar, Monday first.
  const start = addDays(today, -dow - 28);
  const cal = Array.from({ length: 35 }, (_, i) => addDays(start, i));
  const next = MILESTONES.find((m) => m > s.current);
  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-16">
      <header className="pt-safe flex items-center gap-3 pb-4">
        <button onClick={() => (history.length > 1 ? nav(-1) : nav('/'))} className="grid h-11 w-11 place-items-center rounded-full bg-surface" style={{ boxShadow: 'var(--shadow)' }} aria-label="Back"><ArrowLeft size={20} /></button>
        <h1 className="text-[24px] font-extrabold tracking-tight">Your streak</h1>
      </header>
      <section className="card p-6 text-center" data-testid="streak-card">
        <div className="-mt-1 mb-3 flex items-center justify-between text-left"><span className="text-[17px] font-bold">Your streak</span>{s.current > 0 && <span className="rounded-full bg-good/12 px-2.5 py-0.5 text-[13px] font-semibold text-good">Active</span>}</div>
        <p className="flex items-center justify-center gap-2 text-[44px] font-extrabold leading-none"><Flame size={40} className="text-orange-500" fill="currentColor" /> <span className="num text-accent">{s.current} {s.current === 1 ? 'day' : 'days'}</span></p>
        <p className="mt-2 text-[14px] text-silver">Your current logging streak</p>
        {s.current === 0 && <p className="mt-3 text-[20px] font-extrabold">Build your consistency!</p>}
        <p className="mt-2 text-[16px] font-semibold">
          {s.current === 0 ? 'Log a meal today to start your streak.' : s.loggedToday ? 'Today is logged. See you tomorrow!' : 'Log something today to keep it going.'}
        </p>
        {!s.loggedToday && <Link to="/add" className="btn-primary mt-4 w-full">Log food</Link>}
      </section>
      <section className="card mt-4 p-5">
        <p className="text-[17px] font-bold">This week</p>
        <div className="mt-3 grid grid-cols-7 gap-2 text-center">
          {week.map((d, i) => (
            <div key={d}>
              <p className="text-[13px] font-semibold text-silver">{'MTWTFSS'[i]}</p>
              <span className={cx('mx-auto mt-1 grid h-10 w-10 place-items-center rounded-full', days.has(d) ? 'bg-accent text-on-primary' : d > today ? 'bg-raised text-dim' : 'bg-raised text-silver')}>{days.has(d) ? <Check size={18} strokeWidth={3} /> : '–'}</span>
            </div>
          ))}
        </div>
        <div className="mt-5 space-y-3 border-t border-line pt-4 text-left text-[16px]">
          <p className="flex items-center justify-between"><span className="text-silver">Longest streak</span><b className="num text-[20px]">{s.longest} {s.longest === 1 ? 'day' : 'days'}</b></p>
          <p className="flex items-center justify-between"><span className="text-silver">Total active days</span><b className="num text-[20px]">{s.total} {s.total === 1 ? 'day' : 'days'}</b></p>
        </div>
      </section>
      <section className="card mt-4 p-5">
        <p className="text-[17px] font-bold">Last 5 weeks</p>
        <div className="mt-3 grid grid-cols-7 gap-1.5">
          {cal.map((d) => (
            <span key={d} title={d} className={cx('grid aspect-square place-items-center rounded-lg text-[12px] font-semibold', days.has(d) ? 'bg-accent text-on-primary' : d > today ? 'bg-raised/40 text-dim' : 'bg-raised text-silver', d === today && 'ring-2 ring-ink')}>{fromKey(d).getDate()}</span>
          ))}
        </div>
      </section>
      <section className="card mt-4 p-5">
        <p className="text-[17px] font-bold">Milestones</p>
        {next && <p className="mt-1 text-[14px] text-silver">{next - s.current} more {next - s.current === 1 ? 'day' : 'days'} to reach {next}.</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {MILESTONES.map((m) => { const got = s.longest >= m; return <span key={m} className={cx('chip !h-10', got ? 'chip-on' : 'opacity-60')}>{got && <Trophy size={15} />}{m} days</span>; })}
        </div>
      </section>
      <Link to="/insights" className="mt-4 block text-center text-sm font-semibold text-accent">See all your progress</Link>
    </div>
  );
}
