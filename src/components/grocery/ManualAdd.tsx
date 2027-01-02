import { typed } from '@/lib/typed';
import { useMemo, useRef, useState } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useAllFoods, useFoodDb } from '@/lib/hooks';
import { splitName } from '@/lib/foods';
import { searchInOrder } from '@/lib/searchOrder';
import { UNITS, applyPantry, buyAgain, fmtQty, frequentItems, makeItem, mergeItems, newList, sameItem, unitWord, type GroceryList, type GroceryUnit } from '@/lib/grocery';
import { listed, searchCatalog } from '@/lib/groceryCatalog';
import { haptic, toast } from '@/components/fx';
import { AISLE_ORDER, aisleOf, type Aisle } from '@/lib/mealPlan';
import { GroceryShell, outline } from './Shell';
import { BrowseSheet, useListEdits } from './Browse';

/** How each unit reads in the Unit menu. */
export const UNIT_PICK: Record<GroceryUnit, string> = { pcs: 'item', g: 'g', kg: 'kg', ml: 'ml', L: 'L', dozen: 'dozen', tsp: 'tsp', tbsp: 'tbsp', cup: 'cup', pack: 'pack', tin: 'tin', jar: 'jar', bottle: 'bottle', bag: 'bag', bunch: 'bunch' };
const PICK_ORDER: GroceryUnit[] = ['pcs', ...UNITS.filter((u) => u !== 'pcs')];

/**
 * "Add groceries": type an item (suggestions are optional; anything can be typed), how many and the
 * unit, then "Add item to list". Works without AI. With no list yet, the list is saved with its title
 * on the first item.
 */
export function ManualAdd({ list, draft, onList, onView }: {
  list?: GroceryList;
  draft?: { name?: string } & Partial<GroceryList>;
  /** The list was just made (keep adding to it). */
  onList: (id: string) => void;
  /** "View my list". */
  onView: (id: string) => void;
}) {
  const { db } = useFoodDb();
  const save = useStore((s) => s.saveGroceryList);
  const lists = useStore((s) => s.groceryLists);
  const custom = useStore((s) => s.customFoods);
  const [title, setTitle] = useState(list?.name ?? draft?.name ?? 'My grocery list');
  const [name, setName] = useState('');
  const [via, setVia] = useState<'db' | 'typed'>('typed');
  const [qty, setQty] = useState('1');
  const [unit, setUnit] = useState<GroceryUnit>('pcs');
  const [unitSet, setUnitSet] = useState(false);
  const [focus, setFocus] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const edits = useListEdits(list);
  const [more, setMore] = useState(false);
  const [aisle, setAisle] = useState<Aisle | ''>('');
  const [note, setNote] = useState('');
  const input = useRef<HTMLInputElement>(null);
  /** Focus moved back to the field after adding: keep the keyboard up without opening the suggestions again. */
  const quiet = useRef(false);
  const q = name.trim().toLowerCase();
  const often = useMemo(() => frequentItems(lists, 6), [lists]);
  const again = useMemo(() => buyAgain(lists, list), [lists, list]);
  const all = useAllFoods(); // more dishes arrive just after the app opens: search again then
  const results = useMemo(() => (db && q.length > 1 ? searchInOrder(q, { limit: 8, custom: custom.filter((c) => !c.archived) }) : []), [db, all, q, custom]); // eslint-disable-line react-hooks/exhaustive-deps
  const suggestions = useMemo(() => {
    if (!q) return [];
    const has = (n: string) => n.toLowerCase().includes(q);
    const names = [...often.filter(has), ...searchCatalog(q, 6).map((i) => i.name), ...results.map((f) => splitName(f.name).title)];
    const seen = new Set<string>();
    return names.filter((n) => { const k = n.toLowerCase(); if (seen.has(k) || k === q) return false; seen.add(k); return true; }).slice(0, 6);
  }, [q, often, results]);

  /** How it's usually sold: a jar of cumin, a bunch of parsley, a tin of tuna. */
  const usualUnit = (n: string): GroceryUnit => listed(n)?.unit ?? 'pcs';
  const rename = () => { const t = title.trim(); if (list && t && t !== list.name) save({ ...list, name: t }); if (!t) setTitle(list?.name ?? 'My grocery list'); };
  const pick = (n: string) => {
    setName(n); setVia('db'); setFocus(false);
    if (!unitSet) setUnit(usualUnit(n));
  };
  /** Adds what's typed, or `quick`: a "Buy again" item, one of it in its usual unit. */
  const add = (quick?: string, silent?: boolean) => {
    const n = (quick ?? name).trim();
    if (!n) return;
    const amount = !quick && Number(qty) > 0 ? Number(qty) : 1;
    const item = makeItem(n.charAt(0).toUpperCase() + n.slice(1), amount, quick ? usualUnit(n) : unit, { manual: true, via: quick ? 'db' : via, ...(!quick && aisle && { aisle }), ...(!quick && note.trim() && { note: note.trim() }) });
    const pantry = useStore.getState().pantry;
    // Already on the list: the amounts are added up, and it says so.
    const had = list && sameItem(list.items, item);
    let id = list?.id;
    const before = list?.items ?? [];
    if (list) save({ ...list, name: title.trim() || list.name, items: applyPantry(mergeItems(list.items, [item]), pantry) });
    else { const l = newList(title.trim() || 'My grocery list', 'manual', applyPantry([item], pantry), { ...(draft?.period && { period: draft.period, from: draft.from, to: draft.to }) }); save(l); id = l.id; onList(l.id); }
    haptic();
    const now = had && useStore.getState().groceryLists.find((x) => x.id === id)?.items.find((x) => x.id === had.id);
    if (!silent) toast(now ? `${had.name} was already on your list. Now ${now.unit === 'pcs' ? `${fmtQty(now)} ${unitWord('pcs', now.qty)}` : fmtQty(now)}` : `${item.name} added`, { action: { label: 'Undo', run: () => { const cur = useStore.getState().groceryLists.find((x) => x.id === id); if (cur) save({ ...cur, items: before }); } } });
    if (quick) return;
    setName(''); setQty('1'); setVia('typed'); setUnitSet(false); setUnit('pcs'); setAisle(''); setNote('');
    quiet.current = true; setFocus(false);
    input.current?.focus();
    quiet.current = false;
  };
  const view = () => {
    if (list) { rename(); onView(list.id); return; }
    const l = newList(title.trim() || 'My grocery list', 'manual', [], { ...(draft?.period && { period: draft.period, from: draft.from, to: draft.to }) });
    save(l); onView(l.id);
  };
  const count = list?.items.length ?? 0;

  return (
    <GroceryShell title="Add groceries" tab="manual" testId="manual-add">
      <form onSubmit={(e) => { e.preventDefault(); add(); }} className="space-y-4">
        <label className="block">
          <span className="text-[17px] font-semibold text-silver">List title</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} onBlur={rename} maxLength={60} className="field mt-2" data-testid="manual-title" />
        </label>
        <div>
          <label className="block">
            <span className="text-[17px] font-semibold text-silver">Item name</span>
            <input ref={input} value={name} onChange={(e) => { setName(e.target.value); setVia('typed'); setFocus(true); }} onFocus={() => { if (!quiet.current) setFocus(true); }} onClick={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)}
              placeholder="What do you want to buy?" autoComplete="off" maxLength={60} className="field mt-2" role="combobox" aria-expanded={focus && suggestions.length > 0} aria-autocomplete="list" data-testid="manual-name" />
          </label>
          {focus && suggestions.length > 0 && (
            <ul role="listbox" className="mt-2 overflow-hidden rounded-2xl border border-line bg-surface py-1" data-testid="manual-suggestions">
              {suggestions.map((s) => (
                <li key={s}><button type="button" role="option" aria-selected={false} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(s)} className="block w-full px-4 py-2.5 text-left text-[15px] active:bg-raised" data-testid="manual-suggestion">{s}</button></li>
              ))}
            </ul>
          )}
          {!q && again.length > 0 && (
            <div className="mt-3" data-testid="buy-again">
              <p className="text-[13px] font-semibold text-silver" id="buy-again">Buy again</p>
              <div role="group" aria-labelledby="buy-again" className="mt-2 flex flex-wrap gap-2">
                {again.map((n) => <button key={n} type="button" onClick={() => add(n)} className="chip !h-11 max-w-full" aria-label={`Add ${n}`}><Plus size={15} className="shrink-0" /><span className="truncate">{n}</span></button>)}
              </div>
            </div>
          )}
        </div>
        <button type="button" onClick={() => setBrowsing(true)} className={`${outline} w-full`} data-testid="manual-browse">Browse ingredients and seasonings</button>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-[17px] font-semibold text-silver">Quantity</span>
            <input inputMode="decimal" value={qty} onChange={(e) => setQty(typed(e.target.value).slice(0, 7))} className="field mt-2" aria-label="Quantity" data-testid="manual-qty" />
          </label>
          <label className="block">
            <span className="text-[17px] font-semibold text-silver">Unit</span>
            <select value={unit} onChange={(e) => { setUnit(e.target.value as GroceryUnit); setUnitSet(true); }} className="field mt-2" aria-label="Unit" data-testid="manual-unit">
              {PICK_ORDER.map((u) => <option key={u} value={u}>{UNIT_PICK[u]}</option>)}
            </select>
          </label>
        </div>
        <button type="button" onClick={() => setMore((m) => !m)} aria-expanded={more} className="flex min-h-11 w-full items-center text-left text-[15px] font-semibold text-silver" data-testid="manual-more">
          <span className="flex-1">Category and what it’s for <span className="font-normal text-dim">(optional)</span></span><ChevronDown size={18} className={more ? 'rotate-180 transition' : 'transition'} />
        </button>
        {more && (
          <div className="space-y-3" data-testid="manual-more-panel">
            <label className="block text-[15px] font-semibold text-silver">Category
              <select value={aisle || (name.trim() ? aisleOf(name) : 'Other')} onChange={(e) => setAisle(e.target.value as Aisle)} className="field mt-2" data-testid="manual-aisle">{AISLE_ORDER.map((a) => <option key={a} value={a}>{a}</option>)}</select>
            </label>
            <label className="block text-[15px] font-semibold text-silver">What’s it for?
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={60} placeholder="e.g. Sunday dinner" className="field mt-2" data-testid="manual-note" />
            </label>
          </div>
        )}
        <button disabled={!name.trim()} className="btn-primary w-full" data-testid="manual-add-item">Add item to list</button>
      </form>
      <BrowseSheet open={browsing} onClose={() => setBrowsing(false)} names={(list?.items ?? []).map((x) => x.name)} onAdd={(i) => add(i.name, true)} onRemove={edits.remove} />
      <button onClick={view} className={`${outline} mt-3 w-full`} data-testid="manual-view">View my list ({count})</button>
    </GroceryShell>
  );
}
