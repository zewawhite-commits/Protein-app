import { energy } from '@/lib/show';
import { useEffect, useState } from 'react';
import { Loader2, Package, X } from 'lucide-react';
import type { Food } from '@/lib/types';
import type { GroceryItem } from '@/lib/grocery';
import { searchExternal } from '@/lib/foodSearch';
import { packCode } from '@/lib/packPhotos';
import { haptic } from '../fx';
import { fmt } from '../ui';

/** Link a grocery item to the exact product someone buys, found by name. */
export function PickProduct({ item, onPatch }: { item: GroceryItem; onPatch: (p: Partial<GroceryItem>) => void }) {
  const [open, setOpen] = useState(false), [q, setQ] = useState(''), [list, setList] = useState<Food[] | null | 'failed'>(null);
  useEffect(() => { setOpen(false); }, [item.id]);
  useEffect(() => {
    if (!open || q.trim().length < 2) { setList([]); return; }
    const ctl = new AbortController(); setList(null);
    const t = setTimeout(() => searchExternal(q, 1, ctl.signal, true).then((r) => setList(r.foods.filter((f) => f.per100.kcal != null).slice(0, 8)), (e: Error) => e.name !== 'AbortError' && setList('failed')), 350);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [q, open]);
  if (item.product && !open) return (
    <div className="mt-3 flex items-center gap-3 rounded-2xl bg-raised px-4 py-2.5" data-testid="item-product">
      <Package size={17} className="shrink-0 text-accent" /><span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{item.product.name}</span>
      <button onClick={() => { haptic(); onPatch({ product: undefined }); }} className="grid h-10 w-10 place-items-center text-silver" aria-label="Remove product"><X size={17} /></button>
    </div>
  );
  if (!open) return <button onClick={() => { haptic(); setQ([item.brand, item.name].filter(Boolean).join(' ')); setOpen(true); }} className="hit mt-3 text-[14px] font-semibold text-accent" data-testid="item-pick-product">Choose the exact product</button>;
  return (
    <div className="mt-3" data-testid="pick-product">
      <label className="block text-[13px] font-semibold text-silver">Find the product<input value={q} onChange={(e) => setQ(e.target.value)} maxLength={60} className="field mt-1 !h-11" /></label>
      {list === null && <p className="flex items-center gap-2 py-3 text-[14px] text-silver"><Loader2 size={16} className="animate-spin" /> Looking…</p>}
      {list === 'failed' && <p className="py-3 text-[14px] text-silver">Couldn’t search. Check your connection.</p>}
      {Array.isArray(list) && (list.length
        ? <ul className="divide-y divide-line">{list.map((f) => <li key={f.id}><button onClick={() => { haptic(); const code = packCode(f); onPatch({ product: { id: f.id, name: f.name.slice(0, 80), ...(code && { code }) }, ...(f.brand && !item.brand && { brand: f.brand.slice(0, 40) }) }); setOpen(false); }} className="w-full py-2.5 text-left"><span className="block text-[15px] font-semibold leading-snug">{f.name}</span><span className="num block text-[13px] text-silver">{energy(f.per100.kcal!)} · {fmt(f.per100.protein, 1)} g protein per 100 g</span></button></li>)}</ul>
        : q.trim().length > 1 && <p className="py-3 text-[14px] text-silver">No product found. Try fewer words.</p>)}
      <button onClick={() => setOpen(false)} className="hit mt-1 text-[14px] font-semibold text-silver">Cancel</button>
    </div>
  );
}
