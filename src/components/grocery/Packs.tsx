import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { UNITS, UNIT_LABEL, bestPack, packCost, priceFromPack, unitWord, type GroceryItem, type GroceryUnit, type Pack } from '@/lib/grocery';
import { money, moneySign } from '@/lib/shopCountry';
import { haptic, toast } from '../fx';
import { cx } from '../ui';
import { Amount } from './Amount';

/** Compare pack sizes or brands with the prices the person reads on the shelf. Nothing here is looked up or guessed. */
export function Packs({ x, cur, onPatch }: { x: GroceryItem; cur: string; onPatch: (p: Partial<GroceryItem>) => void }) {
  const packs = x.packs ?? [], [open, setOpen] = useState(packs.length > 0);
  const save = (list: Pack[]) => onPatch({ packs: list.length ? list : undefined });
  const blank = (): Pack => ({ id: crypto.randomUUID(), name: '', amount: 0, qty: 0, unit: x.unit === 'pcs' || x.unit === 'dozen' ? 'pcs' : x.unit === 'ml' || x.unit === 'L' ? 'ml' : 'g', cur });
  const edit = (id: string, p: Partial<Pack>) => save(packs.map((k) => (k.id === id ? { ...k, ...p } : k)));
  const best = bestPack(packs), priced = packs.filter(packCost).length;
  if (!open) return <button onClick={() => { haptic(); setOpen(true); if (!packs.length) save([blank(), blank()]); }} className="hit mt-3 text-[14px] font-semibold text-accent" data-testid="packs-open">Compare brands or pack sizes</button>;
  return (
    <section className="mt-4" data-testid="packs">
      <p className="text-[14px] font-semibold">Which is better value?</p>
      <p className="text-[13px] text-silver">Type the prices you see on the shelf.</p>
      <div className="mt-1 divide-y divide-line">
        {packs.map((p, i) => {
          const c = packCost(p), won = best?.id === p.id;
          return (
            <div key={p.id} className="py-3" data-testid="pack">
              <div className="flex items-center gap-2">
                <input value={p.name} onChange={(e) => edit(p.id, { name: e.target.value.slice(0, 40) })} placeholder={i ? 'e.g. Big bag' : 'e.g. Small bag'} className="field !h-11 min-w-0 flex-1 text-[15px]" aria-label={`Brand or size, choice ${i + 1}`} />
                <button onClick={() => save(packs.filter((k) => k.id !== p.id))} className="grid h-11 w-11 shrink-0 place-items-center text-silver" aria-label={`Remove choice ${i + 1}`}><Trash2 size={16} /></button>
              </div>
              <div className="mt-2 flex items-center gap-1.5 text-[14px] text-silver">
                <span>{moneySign(p.cur)}</span><Amount qty={p.amount} placeholder="Price" onChange={(amount) => edit(p.id, { amount })} label={`Price, choice ${i + 1}`} className="field !h-11 min-w-0 flex-1 !px-2 !py-0 text-center text-[15px]" testId="pack-price" />
                <span>for</span><Amount qty={p.qty} placeholder="Size" onChange={(qty) => edit(p.id, { qty })} label={`Size, choice ${i + 1}`} className="field !h-11 min-w-0 flex-1 !px-2 !py-0 text-center text-[15px]" testId="pack-size" />
                <select value={p.unit} onChange={(e) => edit(p.id, { unit: e.target.value as GroceryUnit })} className="field !h-11 !w-auto !px-2 !py-0 text-[14px]" aria-label={`Unit, choice ${i + 1}`}>{UNITS.map((u) => <option key={u} value={u}>{u === 'pcs' ? unitWord('pcs', 2) : UNIT_LABEL[u]}</option>)}</select>
              </div>
              {c && <div className="mt-2 flex min-h-9 items-center justify-between gap-2">
                <p className={cx('num text-[14px]', won ? 'font-bold text-accent' : 'text-silver')} data-testid="pack-each">{money(c.each, p.cur)} for {c.per}{won ? `. Best value${best!.saves >= 1 ? `, ${best!.saves}% less` : ''}` : ''}</p>
                <button onClick={() => { const price = priceFromPack(x, p); haptic(); onPatch({ ...(p.name.trim() && { brand: p.name.trim() }), ...(price && { price }) }); toast(price ? 'Used for this item' : 'Brand saved. The price is for a different kind of amount.'); }} className="hit shrink-0 text-[14px] font-semibold text-accent" data-testid="pack-use">Use this</button>
              </div>}
            </div>
          );
        })}
      </div>
      {priced > 1 && !best && <p className="text-[13px] text-silver">{new Set(packs.map((p) => packCost(p)?.base).filter(Boolean)).size > 1 ? 'Measure them the same way (all in g, or all in ml) to compare.' : 'Same value.'}</p>}
      {packs.length < 6 && <button onClick={() => { haptic(); save([...packs, blank()]); }} className="hit mt-1 flex items-center gap-1.5 text-[14px] font-semibold text-accent" data-testid="pack-add"><Plus size={15} /> Add another</button>}
    </section>
  );
}
