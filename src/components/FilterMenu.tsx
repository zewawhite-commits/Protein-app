import { useState } from 'react';
import { ArrowUpDown, Search, SlidersHorizontal, X } from 'lucide-react';
import { Sheet, cx } from './ui';
import { haptic } from './fx';

export interface FilterGroup {
  title: string;
  options: [string, string][];
  /** The picked values. A group with `multi` lets people pick several. */
  value: string[];
  onChange: (v: string[]) => void;
  multi?: boolean;
  /** A short line under the choices. */
  note?: string;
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
 * Search box + one Filter button, with the most-used filters (`quick`: group title and value) one tap away in a
 * row underneath. Everything else opens in a panel; what's picked there joins the row and comes off with a tap.
 * Used wherever a list can be narrowed (workouts, recipes, dishes…).
 */
export function SearchAndFilter({ q, setQ, placeholder, label, groups, title = 'Filter', quick = [], result }: { q?: string; setQ?: (v: string) => void; placeholder?: string; label?: string; groups: FilterGroup[]; title?: string; quick?: [string, string][]; /** What the panel's button says, e.g. "Show 48 recipes". */ result?: string }) {
  const [open, setOpen] = useState(false);
  const active = groups.flatMap((g) => g.value.map((v) => ({ g, v, l: g.options.find(([x]) => x === v)?.[1] ?? v })));
  const isQuick = (g: FilterGroup, v: string) => quick.some(([t, x]) => t === g.title && x === v);
  const picked = active.filter(({ g, v }) => !isQuick(g, v));
  const shortcuts = quick.flatMap(([t, v]) => { const g = groups.find((x) => x.title === t), o = g?.options.find(([x]) => x === v); return g && o ? [{ g, v, l: o[1] }] : []; });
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
      {(picked.length > 0 || shortcuts.length > 0) && (
        <div className="no-scrollbar -mx-5 mt-2.5 flex gap-2 overflow-x-auto px-5" role="group" aria-label="Filters" data-testid="filter-row">
          {picked.length > 0 && (
            <div className="flex gap-2" data-testid="active-filters">
              {picked.map(({ g, v, l }) => (
                <button key={g.title + v} type="button" onClick={() => toggle(g, v)} className="chip chip-on !pr-3" aria-label={`Remove filter ${l}`}>{l} <X size={14} strokeWidth={2.6} /></button>
              ))}
            </div>
          )}
          {shortcuts.map(({ g, v, l }) => { const on = g.value.includes(v); return <button key={g.title + v} type="button" onClick={() => toggle(g, v)} aria-pressed={on} className={cx('chip', on && 'chip-on')}>{l}</button>; })}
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
              {g.note && <p className="mt-2 text-[13px] text-silver">{g.note}</p>}
            </section>
          ))}
          <div className="sheet-foot sticky bottom-0 -mx-5 flex gap-2 bg-bg px-5 pb-1 pt-3">
            <button type="button" onClick={clear} disabled={!active.length} className="btn-ghost !h-12 flex-1 !px-3" data-testid="filter-clear">Clear all</button>
            <button type="button" onClick={() => setOpen(false)} className="btn-primary !h-12 flex-[1.6] !px-3" data-testid="filter-apply">{result ?? 'Show results'}</button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}

/** "48 recipes" on the left, the order they're in on the right. */
export function ResultBar({ text, sort, setSort, options }: { text: string; sort: string; setSort: (v: string) => void; options: [string, string][] }) {
  return (
    <div className="mt-2 flex min-h-11 items-center justify-between gap-3">
      <p className="num min-w-0 truncate text-[14px] text-silver" role="status" data-testid="result-count">{text}</p>
      <label className="relative flex h-11 shrink-0 items-center gap-1.5 text-[14px] font-semibold">
        <ArrowUpDown size={15} className="text-silver" />
        <span>{options.find(([v]) => v === sort)?.[1]}</span>
        <select value={sort} onChange={(e) => { haptic(); setSort(e.target.value); }} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label="Sort by">
          {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
    </div>
  );
}
