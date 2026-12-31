import { useMemo, useState } from 'react';
import { Check, ChevronDown, Plus, Search, X } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { SECTIONS, listed, searchCatalog, type CatalogItem } from '@/lib/groceryCatalog';
import { applyPantry, makeItem, mergeItems, type GroceryList } from '@/lib/grocery';
import { seasoningsFor } from '@/lib/seasonings';
import { isStaple } from '@/lib/mealPlan';
import { haptic, toast } from '@/components/fx';
import { Sheet, cx } from '@/components/ui';
import { staplesOf } from './WeekPlanList';

const key = (name: string) => (listed(name)?.name ?? name).toLowerCase();

/** Every ingredient and seasoning by kind. One tap puts it on the list, another takes it off again. */
export function BrowseSheet({ open, onClose, names, onAdd, onRemove }: { open: boolean; onClose: () => void; /** What's on the list now. */ names: string[]; onAdd: (i: CatalogItem) => void; onRemove: (name: string) => void }) {
  const [q, setQ] = useState('');
  const [shown, setShown] = useState<string>('spices');
  const on = useMemo(() => new Map(names.map((n) => [key(n), n])), [names]);
  const found = useMemo(() => searchCatalog(q), [q]);
  const row = (i: CatalogItem) => {
    const had = on.get(i.name.toLowerCase());
    return (
      <button key={`${i.section}${i.name}`} type="button" aria-pressed={!!had} onClick={() => { haptic(); if (had) onRemove(had); else onAdd(i); }} className={cx('chip !h-auto min-h-11 max-w-full py-2 text-left', had && 'chip-on')} data-testid="browse-item">
        {had ? <Check size={15} className="shrink-0" /> : <Plus size={15} className="shrink-0" />}<span className="min-w-0">{i.name}</span>
      </button>
    );
  };
  return (
    <Sheet open={open} onClose={onClose} title="Ingredients and seasonings">
      <div data-testid="browse-sheet">
        <label className="flex h-12 items-center gap-2 rounded-2xl bg-raised px-4"><Search size={17} className="shrink-0 text-dim" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find an ingredient or spice" className="min-w-0 flex-1 bg-transparent text-[16px] outline-none" aria-label="Find an ingredient or spice" data-testid="browse-search" />{q && <button type="button" onClick={() => setQ('')} aria-label="Clear" className="grid h-11 w-8 place-items-center"><X size={16} /></button>}</label>
        {q.trim() ? (
          <div className="mt-4 flex flex-wrap gap-2">{found.map(row)}
            {!found.some((i) => key(q.trim()) === i.name.toLowerCase()) && !on.has(key(q.trim())) && <button type="button" onClick={() => { haptic(); const n = q.trim(); onAdd({ name: n.charAt(0).toUpperCase() + n.slice(1), also: [], unit: 'pcs', aisle: makeItem(n, 1).aisle, section: 'own' }); setQ(''); }} className="chip !h-auto min-h-11 max-w-full py-2 !text-accent" data-testid="browse-own"><Plus size={15} className="shrink-0" /><span className="min-w-0 truncate">Add “{q.trim()}”</span></button>}
          </div>
        ) : (
          <div className="mt-2 divide-y divide-line">
            {SECTIONS.map((s) => {
              const is = shown === s.id, n = s.items.filter((i) => on.has(i.name.toLowerCase())).length;
              return (
                <section key={s.id}>
                  <button type="button" aria-expanded={is} onClick={() => { haptic(); setShown(is ? '' : s.id); }} className="flex min-h-[52px] w-full items-center gap-2 text-left" data-testid={`browse-${s.id}`}>
                    <span className="flex-1 text-[16px] font-bold">{s.title}</span>{n > 0 && <span className="text-[13px] font-semibold text-accent">{n} on your list</span>}<ChevronDown size={18} className={cx('shrink-0 text-dim transition', is && 'rotate-180')} />
                  </button>
                  {is && <div className="flex flex-wrap gap-2 pb-4">{s.items.map(row)}</div>}
                </section>
              );
            })}
          </div>
        )}
        <button type="button" onClick={onClose} className="btn-primary mt-5 w-full" data-testid="browse-done">Done</button>
      </div>
    </Sheet>
  );
}

/** Adds and removes on a saved list, for the sheet above. */
export function useListEdits(list: GroceryList | undefined) {
  const save = useStore((s) => s.saveGroceryList);
  const now = () => (list ? useStore.getState().groceryLists.find((l) => l.id === list.id) : undefined);
  return {
    add: (i: CatalogItem, note?: string) => { const l = now(); if (l) save({ ...l, items: applyPantry(mergeItems(l.items, [makeItem(i.name, 1, i.unit, { aisle: i.aisle, manual: true, via: 'db', ...(note && { note }) })]), useStore.getState().pantry) }); },
    remove: (name: string) => { const l = now(); if (l) save({ ...l, items: l.items.filter((x) => x.name !== name) }); },
  };
}

/** "Seasonings your dishes usually use": recipes rarely list them, so they're offered here, one tap each. */
export function SeasoningTips({ list }: { list: GroceryList }) {
  const [all, setAll] = useState(false);
  const pantry = useStore((s) => s.pantry);
  const { add } = useListEdits(list);
  const dishes = useMemo(() => [...new Set(list.items.flatMap((x) => (x.from ?? []).map((f) => f.split(' · ')[0])))], [list.items]);
  const tips = useMemo(() => {
    const have = [...list.items.map((x) => x.name), ...pantry.map((p) => p.name)];
    return seasoningsFor(dishes, have, 20).filter((t) => !(list.opts?.staples && isStaple(t.name, staplesOf())));
  }, [dishes, list.items, list.opts, pantry]);
  if (!tips.length || list.status !== 'active') return null;
  return (
    <section className="mt-4" data-testid="seasoning-tips">
      <h2 className="text-[15px] font-bold">Seasonings your dishes usually use</h2>
      <div className="mt-2 flex flex-wrap gap-2">
        {tips.slice(0, all ? 20 : 6).map((t) => <button key={t.name} type="button" onClick={() => { haptic(); add(listed(t.name)!, t.dishes.slice(0, 2).join(', ').slice(0, 60)); toast(`${t.name} added`); }} className="chip !h-11" aria-label={`Add ${t.name}`} title={`For ${t.dishes.join(', ')}`}><Plus size={15} className="shrink-0" />{t.name}</button>)}
        {tips.length > 6 && <button type="button" onClick={() => setAll(!all)} className="chip !h-11 !text-accent" aria-expanded={all}>{all ? 'Fewer' : `${tips.length - 6} more`}</button>}
      </div>
    </section>
  );
}
