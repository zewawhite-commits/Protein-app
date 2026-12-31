import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { BackButton } from '@/components/BackHeader';
import { DayNutrients } from '@/components/DayNutrients';
import { goBack } from '@/lib/back';
import { addDays, formatDay, todayKey } from '@/lib/dates';

/** All Nutrients: one day, every nutrient by group, with what's eaten, the daily amount and what's left. */
export default function AllNutrients() {
  const nav = useNavigate();
  const [q, setQ] = useSearchParams();
  const today = todayKey();
  const asked = q.get('date') ?? '';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= today ? asked : today;
  const [find, setFind] = useState('');
  const go = (d: string) => setQ({ date: d }, { replace: true });
  const arrow = 'grid h-11 w-11 place-items-center rounded-full bg-raised disabled:opacity-30';
  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-12" data-testid="all-nutrients">
      <header className="pt-safe flex items-center gap-3 pb-3">
        <BackButton onClick={() => goBack(nav, '/')} />
        <h1 className="page-title min-w-0 flex-1">All nutrients</h1>
        <Link to="/nutrients" className="hit text-[14px] font-semibold text-accent">Choose mine</Link>
      </header>
      <div className="flex items-center justify-between">
        <button className={arrow} onClick={() => go(addDays(date, -1))} aria-label="Day before"><ChevronLeft size={18} /></button>
        <p className="text-[16px] font-bold">{date === today ? 'Today' : date === addDays(today, -1) ? 'Yesterday' : formatDay(date, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
        <button className={arrow} onClick={() => go(addDays(date, 1))} disabled={date >= today} aria-label="Day after"><ChevronRight size={18} /></button>
      </div>
      <label className="my-3 flex h-11 items-center gap-2 rounded-2xl bg-raised px-3">
        <Search size={16} className="text-silver" />
        <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a nutrient" aria-label="Find a nutrient" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
      </label>
      <DayNutrients date={date} find={find} />
    </div>
  );
}
