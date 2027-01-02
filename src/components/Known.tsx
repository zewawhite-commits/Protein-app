import { useMemo } from 'react';
import { MAIN_NUTRIENTS, dataQuality } from '@/lib/foods';
import { NUTRIENTS, type ExtraKey } from '@/lib/nutrients';
import { sourceShare } from '@/lib/known';
import type { Food, LogEntry } from '@/lib/types';
import { cx } from './ui';

const WORD = { measured: 'Verified', label: 'From the pack', calculated: 'Estimated', yours: 'Your own numbers' } as const;
const DOT = { measured: 'bg-accent', label: 'bg-[#6B9BD1]', calculated: 'bg-[#E9B949]', yours: 'bg-silver' } as const;
const nameOf = (k: string) => (k === 'kcal' ? 'Calories' : k === 'carbs' ? 'Carbs' : k === 'fat' ? 'Fat' : k === 'fiber' ? 'Fibre' : NUTRIENTS[k as ExtraKey].label);

/** How complete one food's numbers are: where they come from, how many are known, and which ones nobody has measured. */
export function KnownBar({ food }: { food: Pick<Food, 'source' | 'per100' | 'corrected'> }) {
  const q = dataQuality(food), total = MAIN_NUTRIENTS.length, known = total - q.missing;
  const gone = MAIN_NUTRIENTS.filter((k) => (food.per100 as unknown as Record<string, number | null | undefined>)[k] == null);
  return (
    <details className="mb-2 mt-2 rounded-2xl bg-raised px-4 py-3 text-[14px]" data-testid="known-bar">
      <summary className="cursor-pointer list-none">
        <span className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 font-bold"><i className={cx('h-2.5 w-2.5 rounded-full', DOT[q.level])} />{WORD[q.level]}</span><span className="num text-silver">{known} of {total} nutrients known</span></span>
        <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true"><i className={cx('block h-full rounded-full', DOT[q.level])} style={{ width: `${(known / total) * 100}%` }} /></span>
      </summary>
      <p className="mt-2 leading-relaxed text-silver">{q.text}.</p>
      {food.corrected && <p className="mt-1 leading-relaxed text-silver">Corrected on {new Date(food.corrected).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })} after someone reported it.</p>}
      {gone.length > 0 && <p className="mt-1 leading-relaxed" data-testid="not-known"><b>Not known:</b> {gone.map(nameOf).join(', ')}. We show “unknown” and never count it as zero.</p>}
    </details>
  );
}

/** A day's calories by how sure the numbers are. */
export function DayKnown({ entries }: { entries: LogEntry[] }) {
  const parts = useMemo(() => sourceShare(entries), [entries]);
  if (!parts.length) return null;
  return (
    <div className="mb-4 rounded-2xl bg-raised px-4 py-3" data-testid="day-known">
      <p className="text-[14px] font-bold">Where these numbers come from</p>
      <div className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">{parts.map((p) => <i key={p.level} className={DOT[p.level]} style={{ width: `${p.pct}%` }} />)}</div>
      <p className="num mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">{parts.map((p) => <span key={p.level} className="flex items-center gap-1.5"><i className={cx('h-2 w-2 rounded-full', DOT[p.level])} />{WORD[p.level]} {p.pct}%</span>)}</p>
    </div>
  );
}
