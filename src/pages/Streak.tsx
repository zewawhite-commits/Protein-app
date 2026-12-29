import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { goBack } from '@/lib/back';
import { ArrowLeft, Check } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { addDays, fromKey, todayKey } from '@/lib/dates';
import { loggedDays, loggingStreak } from '@/lib/streak';
import { cx } from '@/components/ui';

/** Streak page: one card. Current logging streak, this week, longest streak and total active days. */
export default function Streak() {
  const nav = useNavigate();
  const entries = useStore((s) => s.entries);
  const today = todayKey();
  const s = useMemo(() => loggingStreak(entries, today), [entries, today]);
  const days = useMemo(() => loggedDays(entries), [entries]);
  // This week, Monday first.
  const dow = (fromKey(today).getDay() + 6) % 7;
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - dow));
  const unit = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-16">
      <header className="pt-safe pb-4">
        <button onClick={() => goBack(nav)} className="grid h-11 w-11 place-items-center rounded-full bg-surface" style={{ boxShadow: 'var(--shadow)' }} aria-label="Back"><ArrowLeft size={20} /></button>
      </header>
      <section className="card p-6" data-testid="streak-card">
        <div className="flex items-center justify-between">
          <h1 className="text-[20px] font-bold">Your streak</h1>
          <span className="rounded-full bg-good/12 px-3 py-1 text-[14px] font-semibold text-good">Active</span>
        </div>

        <div className="mt-7 text-center">
          <p className="flex items-center justify-center gap-3 text-[40px] font-extrabold leading-none"><span aria-hidden>🔥</span><span className="num text-accent">{unit(s.current)}</span></p>
          <p className="mt-3 text-[15px] text-silver">Your current logging streak</p>
          <p className="mt-3 text-[22px] font-extrabold">{s.current === 0 ? 'Build your consistency!' : s.loggedToday ? 'Keep it going!' : 'Don’t break the chain!'}</p>
          <p className="mt-1 text-[16px] text-silver">
            {s.current === 0 ? 'Log a meal today to start your streak.' : s.loggedToday ? 'Today is logged. See you tomorrow.' : 'Log a meal today to keep your streak.'}
          </p>
        </div>

        <div className="mt-7 border-t border-line pt-6">
          <p className="text-[18px] font-bold">This week</p>
          <div className="mt-4 grid grid-cols-7 gap-2 text-center">
            {week.map((d, i) => (
              <div key={d}>
                <p className="text-[14px] text-silver">{'MTWTFSS'[i]}</p>
                <span className={cx('mx-auto mt-2 grid h-10 w-10 place-items-center rounded-full', days.has(d) ? 'bg-accent text-on-primary' : 'bg-raised text-silver')}>{days.has(d) ? <Check size={18} strokeWidth={3} /> : '–'}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-6 space-y-4 border-t border-line pt-5 text-[16px]">
          <p className="flex items-center justify-between"><span className="text-silver">Longest streak</span><b className="num text-[20px]">{unit(s.longest)}</b></p>
          <p className="flex items-center justify-between"><span className="text-silver">Total active days</span><b className="num text-[20px]">{unit(s.total)}</b></p>
        </div>
      </section>
    </div>
  );
}
