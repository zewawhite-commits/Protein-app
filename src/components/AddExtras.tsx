import { useState } from 'react';
import { Minus, Plus, Search, X } from 'lucide-react';
import { asExtra, countedIn, extraAmount, extraGrams, extraUnits, stepExtra, usualExtras, type Extra } from '@/lib/extras';
import { searchFoods, splitName } from '@/lib/foods';
import { useFoodDb } from '@/lib/hooks';
import { energy } from '@/lib/show';
import { useStore } from '@/store/useStore';
import type { Food } from '@/lib/types';
import { AllergyTag } from './Allergy';
import { MacroSplit, part, together } from './MacroSplit';
import { NumField } from './NumField';
import { haptic } from './fx';
import { Sheet } from './ui';

/** "Add extras": oil, butter, sauce, sugar or any food, in spoons or grams. The meal's numbers change at once. */
export function AddExtras({ value, onChange, foods, className }: { value: Extra[]; onChange: (to: Extra[]) => void; foods: Food[]; className?: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const { db } = useFoodDb();
  const custom = useStore((s) => s.customFoods);
  const usual = open && db ? usualExtras(db.foods.length) : [];
  const has = new Set(value.map((x) => x.id));
  const term = q.trim().toLowerCase();
  const near = term.length < 2 ? [] : searchFoods(term, { custom, limit: 8 });
  const picks: Extra[] = (term.length < 2 ? usual : [...usual.filter((x) => x.name.toLowerCase().includes(term)), ...near.filter((f) => !usual.some((u) => u.id === f.id)).map((f) => asExtra(f, splitName(f.name).title))]).filter((x) => !has.has(x.id));
  const put = (x: Extra) => onChange(value.map((y) => (y.id === x.id ? x : y)));
  const sum = together(value.map((x) => ({ food: x.food, grams: extraGrams(x) })));
  const round = 'grid h-11 w-11 shrink-0 place-items-center rounded-full bg-raised disabled:opacity-30';
  return (
    <>
      <button onClick={() => { haptic(); setOpen(true); }} className={className ?? 'flex min-h-12 w-full items-center gap-3 rounded-2xl bg-accent/10 px-4 py-3 text-left text-[15px]'} data-testid="add-extras">
        <Plus size={18} strokeWidth={2.6} className="shrink-0 text-accent" />
        <span className="min-w-0 flex-1"><b>{value.length ? 'Extras' : 'Add extras'}</b> <span className="text-silver">{value.length ? value.map((x) => `${x.name}, ${extraAmount(x)}`).join(' · ') : 'Oil, butter, sauce, sugar…'}</span></span>
        {value.length > 0 && <span className="num shrink-0 font-bold">+{energy(part(sum, 'kcal'))}</span>}
      </button>
      <Sheet open={open} onClose={() => { setOpen(false); setQ(''); }} title="Add extras">
        <div data-testid="extras-sheet">
          {value.length > 0 && (
            <ul className="divide-y divide-line">
              {value.map((x) => {
                const inIt = countedIn(x, foods);
                return (
                  <li key={x.id} className="py-3" data-testid="extra-row">
                    <div className="flex items-center justify-between gap-3">
                      <p className="min-w-0 text-[16px] font-semibold">{x.name} <AllergyTag food={x.food} /></p>
                      <span className="flex shrink-0 items-center gap-1"><span className="num text-[16px] font-bold">{energy(part({ food: x.food, grams: extraGrams(x) }, 'kcal'))}</span>
                        <button onClick={() => { haptic(); onChange(value.filter((y) => y.id !== x.id)); }} className="grid h-11 w-11 place-items-center text-silver" aria-label={`Remove ${x.name}`}><X size={18} /></button></span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button onClick={() => { haptic(); put({ ...x, qty: stepExtra(x, false) }); }} className={round} aria-label={`Less ${x.name}`}><Minus size={16} strokeWidth={2.6} /></button>
                      <NumField value={x.qty} onValue={(v) => put({ ...x, qty: Math.min(2000, v ?? 0) })} className="field num !h-11 w-20 !px-2 text-center font-bold" aria-label={`How much ${x.name}`} />
                      <button onClick={() => { haptic(); put({ ...x, qty: stepExtra(x, true) }); }} className={round} aria-label={`More ${x.name}`}><Plus size={16} strokeWidth={2.6} /></button>
                      <select value={x.unit.key} onChange={(e) => { const u = extraUnits(x.food).find((y) => y.key === e.target.value)!; haptic(); put({ ...x, unit: u, qty: u.key === 'g' ? Math.max(1, Math.round(extraGrams(x))) : x.unit.key === 'g' ? 1 : x.qty }); }} className="field !h-11 min-w-0 flex-1 !px-3" aria-label={`Unit for ${x.name}`}>
                        {extraUnits(x.food).map((u) => <option key={u.key} value={u.key}>{u.key === 'g' ? 'grams' : u.label}</option>)}
                      </select>
                    </div>
                    <MacroSplit r={{ food: x.food, grams: extraGrams(x) }} />
                    {inIt && <p className="mt-1 text-[14px] text-warn">{splitName(inIt.name).title} already counts some. Only add what was extra.</p>}
                  </li>
                );
              })}
            </ul>
          )}
          <label className="field mt-2 flex items-center gap-2"><Search size={18} className="shrink-0 text-silver" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search anything else" aria-label="Search extras" className="min-w-0 flex-1 bg-transparent outline-none" /></label>
          <div className="mt-3 flex flex-wrap gap-2">
            {picks.map((x) => <button key={x.id} onClick={() => { haptic(); onChange([...value, x]); setQ(''); }} className="chip !h-11 max-w-full text-[15px]"><Plus size={14} className="shrink-0" /> <span className="truncate">{x.name}</span></button>)}
            {term.length > 1 && !picks.length && <p className="py-2 text-[15px] text-silver">Nothing found for “{q.trim()}”.</p>}
          </div>
          <div className="sheet-foot sticky bottom-0 -mx-5 mt-4 bg-bg px-5 pb-1 pt-3">
            <button onClick={() => { setOpen(false); setQ(''); }} className="btn-primary w-full" data-testid="extras-done">{value.length ? `Done · +${energy(part(sum, 'kcal'))}` : 'Done'}</button>
          </div>
        </div>
      </Sheet>
    </>
  );
}
