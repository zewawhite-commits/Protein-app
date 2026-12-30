import { useState } from 'react';
import { useStore } from '@/store/useStore';
import { todayKey } from '@/lib/dates';
import { useMealOptions } from '@/lib/meals';
import { AddMealChip } from './AddMeal';
import type { Food, Meal } from '@/lib/types';
import { Sheet, cx } from './ui';
import { haptic, tappedTwice, toast } from './fx';

/** Units for a manual entry: grams per unit where it is a weight or volume; null = no fixed weight. */
const UNITS = { g: 1, kg: 1000, oz: 28.35, ml: 1, piece: null, serving: null, cup: null, tbsp: null, tsp: null, plate: null } as const satisfies Record<string, number | null>;
const UNIT_LABEL: Record<keyof typeof UNITS, string> = { g: 'g', kg: 'kg', oz: 'oz', ml: 'ml', piece: 'piece(s)', serving: 'serving(s)', cup: 'cup(s)', tbsp: 'tablespoon(s)', tsp: 'teaspoon(s)', plate: 'plate(s)' };

/**
 * Quick calorie entry: type the calories (and macros if you know them) without picking a food,
 * e.g. from a restaurant menu. Saved as one diary entry; missing macros stay unknown, not zero.
 */
export function QuickCalories({ open, onClose, date = todayKey() }: { open: boolean; onClose: () => void; date?: string }) {
  const addEntry = useStore((s) => s.addEntry);
  const meals = useMealOptions();
  const [meal, setMeal] = useState<Meal | undefined>();
  const [name, setName] = useState('');
  const [v, setV] = useState({ kcal: '', protein: '', carbs: '', fat: '' });
  // How much was eaten, in a unit that suits the food; numbers are for that amount or per 100 g/ml.
  const [qty, setQty] = useState('');
  const [unit, setUnit] = useState<keyof typeof UNITS>('g');
  const [basis, setBasis] = useState<'total' | '100'>('total');
  const num = (s: string) => (s.trim() === '' ? null : Math.max(0, Number(s.replace(',', '.'))));
  const kcal = num(v.kcal);
  const q = num(qty);
  const g = q != null && q > 0 && UNITS[unit] ? q * UNITS[unit]! : null;
  const per100Basis = basis === '100' && g != null;
  // What gets counted: the numbers typed, scaled to the amount when they are per 100 g/ml.
  const scaleBy = per100Basis ? g! / 100 : 1;
  const eaten = (x: number | null) => (x == null ? null : x * scaleBy);
  const ok = kcal != null && kcal > 0 && (eaten(kcal) ?? 0) <= 5000;
  const save = () => {
    if (!ok) return;
    // Stored as 100 g of a one-off food so every total and report treats it like any other entry.
    // With a weight, the entry is that many grams (so totals and reports see the real amount);
    // without one (1 cup, 1 plate) it is stored as one 100 g "portion" holding exactly the numbers typed.
    const grams = g ?? 100;
    const toPer100 = (x: number | null) => (x == null ? null : Math.round(((per100Basis ? x : (x * 100) / grams)) * 100) / 100);
    const amountText = q != null && q > 0 ? `${q} ${UNIT_LABEL[unit]}` : '';
    const food = {
      id: `quick:${crypto.randomUUID()}`, name: `Quick add: ${name.trim() || 'calories'}${amountText ? ` (${amountText})` : ''}`, category: 'Quick add', state: 'na',
      per100: { kcal: toPer100(kcal), protein: toPer100(num(v.protein)) ?? 0, carbs: toPer100(num(v.carbs)), fat: toPer100(num(v.fat)), fiber: null },
      portions: [], source: 'custom', sourceNote: per100Basis ? 'Entered by you, per 100 g' : 'Entered by you',
    } as unknown as Food;
    if (!meal) { toast('Choose which meal first'); return; }
    if (tappedTwice('manual')) return;
    addEntry({ date, meal, food, grams: Math.round(grams * 10) / 10, note: num(v.protein) == null ? 'Protein not entered' : undefined });
    haptic(15); toast(`Added ${Math.round(eaten(kcal)!)} kcal to ${meals.find((m) => m.value === meal)?.label ?? 'your diary'}`);
    setName(''); setV({ kcal: '', protein: '', carbs: '', fat: '' }); setQty(''); setBasis('total'); onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title="Manual entry">
      <input className="field" maxLength={60} placeholder="What was it? (optional)" value={name} onChange={(e) => setName(e.target.value)} aria-label="Name" />
      <div className="mt-3 flex gap-2" role="group" aria-label="How much you had">
        <input inputMode="decimal" className="field !h-11 w-24" placeholder="Amount" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d.,]/g, ''))} aria-label="Amount eaten" />
        <select value={unit} onChange={(e) => { const u = e.target.value as keyof typeof UNITS; setUnit(u); if (!UNITS[u]) setBasis('total'); }} className="field !h-11 flex-1" aria-label="Unit">
          {(Object.keys(UNITS) as (keyof typeof UNITS)[]).map((u) => <option key={u} value={u}>{UNIT_LABEL[u]}</option>)}
        </select>
      </div>
      {UNITS[unit] && (
        <div className="mt-2 flex gap-1.5" role="group" aria-label="The numbers are">
          <button onClick={() => setBasis('total')} aria-pressed={basis === 'total'} className={cx('chip !h-9 flex-1 justify-center text-[13px]', basis === 'total' && 'chip-on')}>For the amount I had</button>
          <button onClick={() => setBasis('100')} aria-pressed={basis === '100'} className={cx('chip !h-9 flex-1 justify-center text-[13px]', basis === '100' && 'chip-on')}>Per 100 {unit === 'ml' ? 'ml' : 'g'}</button>
        </div>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2">
        {([['kcal', 'Calories', 'kcal'], ['protein', 'Protein', 'g'], ['carbs', 'Carbs', 'g'], ['fat', 'Fat', 'g']] as const).map(([k, l, u]) => (
          <label key={k} className="rounded-2xl bg-raised px-3 py-2">
            <span className="block text-xs font-semibold text-silver">{l} ({u}){k === 'kcal' ? '' : ' · optional'}</span>
            <input inputMode="decimal" autoFocus={k === 'kcal'} aria-label={l} className="num mt-0.5 w-full bg-transparent text-[22px] font-bold outline-none" placeholder="—" value={v[k]} onChange={(e) => setV((x) => ({ ...x, [k]: e.target.value.replace(/[^\d.,]/g, '').slice(0, 6) }))} />
          </label>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Meal">
        {meals.map((m) => <button key={m.value} onClick={() => setMeal(m.value)} className={cx('chip !h-9 !px-3 text-[13px]', meal === m.value && 'chip-on')}>{m.label}</button>)}
        <AddMealChip onAdded={setMeal} className="chip !h-9 !px-3 text-[13px]" />
      </div>
      <p className="mt-2 text-xs text-dim">Macros you leave empty stay unknown in your totals, not zero.</p>
      {ok && (
        <p className="num mt-3 rounded-2xl bg-raised px-3 py-2 text-[13px]" data-testid="quick-preview">You’re adding{q ? ` ${q} ${UNIT_LABEL[unit]}` : ''}: <b>{Math.round(eaten(kcal)!)} kcal</b>{num(v.protein) != null ? ` · Protein ${Math.round(eaten(num(v.protein))! * 10) / 10} g` : ''}{num(v.carbs) != null ? ` · Carbs ${Math.round(eaten(num(v.carbs))! * 10) / 10} g` : ''}{num(v.fat) != null ? ` · Fat ${Math.round(eaten(num(v.fat))! * 10) / 10} g` : ''}</p>
      )}
      <button onClick={save} disabled={!ok} className="btn-primary mt-4 w-full">Add{ok ? ` ${Math.round(eaten(kcal)!)} kcal` : ''}</button>
    </Sheet>
  );
}
