import { energy } from '@/lib/show';
import { useMemo } from 'react';
import { useStore } from '@/store/useStore';
import { todayKey, fromKey } from '@/lib/dates';
import { planFollowed } from '@/lib/mealPlan';
import { cx, fmt } from './ui';

/** How closely the meal plan was followed over these days. Nothing shows when nothing was planned. */
export function PlanFollowed({ dates, title = 'Your meal plan' }: { dates: string[]; title?: string }) {
  const entries = useStore((s) => s.entries);
  const r = useMemo(() => planFollowed(entries, dates, todayKey()), [entries, dates]);
  if (!r.total) return null;
  const planned = r.days.reduce((t, d) => t + d.planned, 0) / r.days.length, actual = r.days.reduce((t, d) => t + d.actual, 0) / r.days.length;
  return (
    <section className="card mb-4 p-5" data-testid="plan-followed" aria-label={title}>
      <p className="text-[17px] font-bold">{title}</p>
      <p className="mt-1 text-[15px]"><b className="num text-[28px] font-extrabold">{r.full}</b> of <b className="num">{r.total}</b> planned meals eaten{r.part ? `, ${r.part} partly` : ''}</p>
      <div className="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-raised" role="img" aria-label={`${r.share}% followed`}>
        {([[r.full, 'bg-primary'], [r.part, 'bg-accent/40']] as const).map(([n, c]) => n > 0 && <span key={c} className={cx('h-full', c)} style={{ width: `${(n / r.total) * 100}%` }} />)}
      </div>
      <p className="num mt-3 text-[14px] text-silver">On average {energy(planned)} planned and {energy(actual)} eaten a day, over {r.days.length} planned day{r.days.length === 1 ? '' : 's'}.</p>
      {r.days.length > 1 && r.days.length <= 7 && (
        <ul className="mt-2 divide-y divide-line text-[14px]">{r.days.map((d) => <li key={d.date} className="num flex justify-between py-2"><span className="text-silver">{fromKey(d.date).toLocaleDateString(undefined, { weekday: 'long' })}</span><span>{fmt(d.actual)} of {energy(d.planned)}</span></li>)}</ul>
      )}
    </section>
  );
}
