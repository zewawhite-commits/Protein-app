import { useMemo, useState } from 'react';
import { NUTRIENTS } from '@/lib/nutrients';
import { nutrientSources } from '@/lib/dayTargets';
import { splitName } from '@/lib/foods';
import type { LogEntry, Per100 } from '@/lib/types';
import { cx, fmt } from './ui';

const MAIN: [keyof Per100, string, string][] = [
  ['protein', 'Protein', 'g'], ['kcal', 'Calories', 'kcal'], ['carbs', 'Carbohydrates', 'g'], ['fat', 'Fat', 'g'], ['fiber', 'Fibre', 'g'],
  ['sugar', 'Sugar', 'g'], ['sodium', 'Sodium', 'mg'], ['satFat', 'Saturated fat', 'g'],
];
const OTHER = (Object.keys(NUTRIENTS) as (keyof typeof NUTRIENTS)[]).filter((k) => !MAIN.some(([m]) => m === k)).map((k) => [k, NUTRIENTS[k].label, NUTRIENTS[k].unit] as [keyof Per100, string, string]);

/** "Where did my protein come from?": the foods behind any nutrient, biggest first. */
export function NutrientSources({ entries, initial = 'protein', title = 'Where it came from' }: { entries: LogEntry[]; initial?: keyof Per100; title?: string }) {
  const [key, setKey] = useState<keyof Per100>(initial);
  const all = [...MAIN, ...OTHER];
  const [, label, unit] = all.find(([k]) => k === key) ?? MAIN[0];
  const r = useMemo(() => nutrientSources(entries, key), [entries, key]);
  return (
    <section data-testid="nutrient-sources">
      <p className="text-[15px] font-bold">{title}</p>
      <div className="no-scrollbar -mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label="Nutrient">
        {MAIN.map(([k, l]) => <button key={k} onClick={() => setKey(k)} aria-pressed={key === k} className={cx('chip !h-8 shrink-0 !px-3 text-[13px]', key === k && 'chip-on')}>{l}</button>)}
        <select value={MAIN.some(([k]) => k === key) ? '' : key} onChange={(e) => e.target.value && setKey(e.target.value as keyof Per100)} className="chip !h-8 shrink-0 !px-3 text-[13px]" aria-label="More nutrients">
          <option value="">More…</option>
          {OTHER.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      {r.list.length === 0 ? (
        <p className="mt-2 text-[14px] text-silver">{r.unknown ? `None of the food logged has a ${label.toLowerCase()} value in its source data.` : `No ${label.toLowerCase()} from food logged yet.`}</p>
      ) : (
        <ul className="mt-2 space-y-2" data-testid="sources-list">
          {r.list.slice(0, 12).map((s) => (
            <li key={s.name}>
              <div className="flex items-baseline justify-between gap-2 text-[14px]">
                <span className="min-w-0 flex-1 truncate font-semibold">{splitName(s.name).title}{s.ids.length > 1 && <span className="font-normal text-silver"> ×{s.ids.length}</span>}</span>
                <span className="num shrink-0">{fmt(s.amount, unit === 'g' && s.amount < 10 ? 1 : 0)} {unit} <span className="text-silver">· {Math.round(s.share * 100)}%</span></span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(2, s.share * 100)}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
      {r.list.length > 0 && <p className="mt-2 text-[12px] text-dim">Total {fmt(r.total, unit === 'g' ? 1 : 0)} {unit}{r.unknown ? ` · ${r.unknown} food${r.unknown > 1 ? 's have' : ' has'} no value for this, so the real total may be higher` : ''}.</p>}
    </section>
  );
}
