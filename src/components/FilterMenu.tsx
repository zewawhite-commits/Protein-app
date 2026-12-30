import { useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { Sheet, cx } from './ui';
import { haptic } from './fx';

export interface FilterGroup {
  title: string;
  options: [string, string][];
  /** The picked values. A group with `multi` lets people pick several. */
  value: string[];
  onChange: (v: string[]) => void;
  multi?: boolean;
}

/** The one search box. */
export function SearchField({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <label className="relative block min-w-0 flex-1">
      <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-silver" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="field !h-12 !pl-11 !pr-10" aria-label={label} />
      {value && <button type="button" onClick={() => onChange('')} className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full text-silver" aria-label="Clear search"><X size={16} /></button>}
    </label>
  );
}

/**
 * Search box + one Filter button. The choices open in a panel; what's picked shows underneath as
 * chips that come off with a tap. Used wherever a list can be narrowed (workouts, recipes, dishes…).
 */
export function SearchAndFilter({ q, setQ, placeholder, label, groups, title = 'Filter' }: { q?: string; setQ?: (v: string) => void; placeholder?: string; label?: string; groups: FilterGroup[]; title?: string }) {
  const [open, setOpen] = useState(false);
  const active = groups.flatMap((g) => g.value.map((v) => ({ g, v, l: g.options.find(([x]) => x === v)?.[1] ?? v })));
  const clear = () => { haptic(); groups.forEach((g) => g.value.length && g.onChange([])); };
  const toggle = (g: FilterGroup, v: string) => {
    haptic();
    const on = g.value.includes(v);
    g.onChange(on ? g.value.filter((x) => x !== v) : g.multi ? [...g.value, v] : [v]);
  };
  return (
    <div>
      <div className="flex items-center gap-2">
        {setQ && <SearchField value={q ?? ''} onChange={setQ} placeholder={placeholder ?? 'Search'} label={label ?? 'Search'} />}
        <button type="button" onClick={() => { haptic(); setOpen(true); }} className={cx('flex h-12 shrink-0 items-center gap-1.5 rounded-2xl px-4 text-[15px] font-semibold transition active:scale-95', active.length ? 'bg-accent/10 text-accent' : 'bg-raised')} aria-label={active.length ? `Filter, ${active.length} on` : 'Filter'} data-testid="filter-menu">
          <SlidersHorizontal size={17} /> Filter
          {active.length > 0 && <span className="num grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[12px] font-bold text-on-primary">{active.length}</span>}
        </button>
      </div>
      {active.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2" data-testid="active-filters">
          {active.map(({ g, v, l }) => (
            <button key={g.title + v} type="button" onClick={() => toggle(g, v)} className="flex h-9 items-center gap-1.5 rounded-full bg-raised px-3 text-[14px] font-semibold" aria-label={`Remove filter ${l}`}>{l} <X size={14} strokeWidth={2.6} /></button>
          ))}
        </div>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        <div data-testid="filter-panel">
          {groups.map((g) => (
            <section key={g.title} className="mb-5" role="group" aria-label={g.title}>
              <h3 className="mb-2 text-[14px] font-semibold text-silver">{g.title}</h3>
              <div className="flex flex-wrap gap-2">
                {g.options.map(([v, l]) => { const on = g.value.includes(v); return <button key={v} type="button" onClick={() => toggle(g, v)} aria-pressed={on} className={cx('chip', on && 'chip-on')}>{l}</button>; })}
              </div>
            </section>
          ))}
          <div className="sticky bottom-0 -mx-5 flex gap-2 bg-bg px-5 pb-1 pt-3">
            <button type="button" onClick={clear} disabled={!active.length} className="btn-ghost !h-12 flex-1 !px-3" data-testid="filter-clear">Clear all</button>
            <button type="button" onClick={() => setOpen(false)} className="btn-primary !h-12 flex-[1.6] !px-3" data-testid="filter-apply">Show results</button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
