import { useState } from 'react';
import { Check, ChevronDown, Minus, Plus } from 'lucide-react';
import type { Food } from '@/lib/types';
import { fmtQty, parseQty, quickUnits, type UnitChoice } from '@/lib/units';
import { MAX_GRAMS } from '@/lib/nutrition';
import { useStore } from '@/store/useStore';
import { cx, fmt } from './ui';
import { haptic, toast } from './fx';

const FULL: Record<string, string> = { g: 'grams', kg: 'kilograms', mg: 'milligrams', oz: 'ounces', lb: 'pounds', ml: 'millilitres', L: 'litres', 'fl oz': 'fluid ounces' };
/** How much one tap of + or − changes. */
const STEP: Record<string, number> = { g: 5, ml: 10, mg: 100, kg: 0.05, L: 0.05, oz: 0.5, lb: 0.1, 'fl oz': 1 };
const QUICK: Record<string, number[]> = { g: [50, 100, 150, 200], ml: [100, 250, 330, 500], mg: [250, 500, 1000], kg: [0.25, 0.5, 1], L: [0.25, 0.5, 1], oz: [1, 3, 4, 6], lb: [0.25, 0.5, 1], 'fl oz': [4, 8, 12, 16] };
/** A plain "bowl" is the medium one. */
const short = (u: UnitChoice) => u.label.replace(/^medium (?=\w+$)/, '').replace(/ without refuse$/, '');
const round = (n: number, dp: number) => Math.round(n * 10 ** dp) / 10 ** dp;
/** A weight shown in another unit, without losing it to rounding. */
export const inUnit = (grams: number, u: UnitChoice) => String(round(grams / u.grams, u.key === 'g' || u.key === 'ml' ? 1 : u.key === 'mg' ? 0 : u.key === 'kg' || u.key === 'L' ? 3 : 2));
export const perUnit = (g: number) => fmt(g, g < 10 ? 1 : 0);

/**
 * The amount for the unit just picked. One bowl becomes one plate; a weight stays the same weight ("150 g" is still
 * 150 g in ounces or cups), so changing the unit never multiplies what was eaten.
 */
export function switchAmount(amount: string, from: UnitChoice, to: UnitChoice, typed: boolean): string {
  const q = parseQty(amount), counted = (u: UnitChoice) => u.kind === 'household';
  if (!(q > 0)) return counted(to) ? '1' : '';
  if (counted(from) && counted(to)) return amount;
  if (counted(to) && !typed) return '1';
  const v = inUnit(q * from.grams, to);
  return counted(to) ? fmtQty(Number(v)) : v;
}

/** Amount and unit side by side, the units that suit this food underneath, and every other unit one tap away. */
export function AmountUnit({ food, units: all, unit, amount, onChange, extra, autoFocus, inputRef }: {
  food: Food; units: UnitChoice[]; unit: UnitChoice; amount: string;
  onChange: (amount: string, unit: UnitChoice, typed: boolean) => void;
  /** Other parts of the same food (wing, thigh, egg white), as more chips. */
  extra?: React.ReactNode; autoFocus?: boolean; inputRef?: React.RefObject<HTMLInputElement>;
}) {
  const units = all.filter((u) => !u.alias);
  const [open, setOpen] = useState(false);
  const [sizing, setSizing] = useState(false);
  const [typed, setTyped] = useState(false);
  const counted = unit.kind === 'household', qty = parseQty(amount) || 0, grams = qty * unit.grams;
  const set = (v: string, u = unit, byHand = true) => {
    if ((parseQty(v) || 0) * u.grams > MAX_GRAMS) return void toast('That’s more than 10 kg. Check the amount.');
    if (byHand) setTyped(true);
    onChange(v, u, byHand);
  };
  const pick = (u: UnitChoice) => { haptic(); setOpen(false); setSizing(false); if (u.key !== unit.key) set(switchAmount(amount, unit, u, typed), u, false); };
  const bump = (d: 1 | -1) => {
    haptic();
    if (counted) return set(fmtQty(d > 0 ? (qty < 0.5 ? 0.5 : qty < 1 ? 1 : qty + (unit.part ? 1 : qty < 2 ? 0.5 : 1)) : Math.max(0.25, qty - (qty > 2 ? 1 : qty > 0.5 ? 0.5 : 0.25))));
    const s = STEP[unit.key] ?? 1; set(String(round(Math.max(0, qty + d * s), 3)));
  };
  // Most useful first: grams, then this food's own measures (one chip per kind of measure), then what else it's sold in.
  const chips = [...new Map([units[0], ...quickUnits(food, units), ...(units[1]?.kind === 'volume' ? [units[1]] : []), unit].map((u) => [u.key, u])).values()];
  const groups: [string, UnitChoice[]][] = [['Household', units.filter((u) => u.kind === 'household')], ['Weight', units.filter((u) => u.kind === 'weight')], ['Volume', units.filter((u) => u.kind === 'volume')]];
  const box = 'flex h-14 min-w-0 items-center rounded-2xl bg-raised';
  return (
    <div data-testid="amount-unit">
      <div className="grid grid-cols-[1.15fr_1fr] gap-2.5">
        <div>
          <p className="mb-1.5 px-1 text-[13px] font-semibold text-silver" aria-hidden>Amount</p>
          <div className={cx(box, 'px-1.5')}>
            <button type="button" onClick={() => bump(-1)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full" aria-label={counted ? 'One less' : 'Less'}><Minus size={18} strokeWidth={2.6} /></button>
            <input ref={inputRef} autoFocus={autoFocus} inputMode={counted ? 'text' : 'decimal'} value={amount} placeholder="0" aria-label={counted ? 'How many' : `Amount in ${FULL[unit.key] ?? unit.label}`}
              onFocus={(e) => e.target.select()} onChange={(e) => set(e.target.value.replace(/[^\d.,/ ½¼¾⅓⅔]/g, '').slice(0, 7))}
              className="num w-full min-w-0 bg-transparent text-center text-[22px] font-extrabold outline-none" />
            <button type="button" onClick={() => bump(1)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full" aria-label={counted ? 'One more' : 'More'}><Plus size={18} strokeWidth={2.6} /></button>
          </div>
        </div>
        <div className="min-w-0">
          <p className="mb-1.5 px-1 text-[13px] font-semibold text-silver" aria-hidden>Unit</p>
          <button type="button" onClick={() => { haptic(); setOpen((o) => !o); }} aria-expanded={open} aria-label={`Unit: ${unit.label}. Change`} data-testid="unit-button" className={cx(box, 'w-full justify-between gap-2 px-4 text-left')}>
            <span className="truncate text-[16px] font-bold">{FULL[unit.key] ?? short(unit)}</span><ChevronDown size={18} className={cx('shrink-0 text-dim transition', open && 'rotate-180')} />
          </button>
        </div>
      </div>

      {!open && (
        <div className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 no-scrollbar" role="radiogroup" aria-label="Unit">
          {chips.map((u) => <button type="button" key={u.key} role="radio" aria-checked={u.key === unit.key} onClick={() => pick(u)} className={cx('chip shrink-0', u.key === unit.key && 'chip-on')}>{short(u)}</button>)}
          {extra}
          <button type="button" onClick={() => { haptic(); setOpen(true); }} className="chip shrink-0 !text-accent" data-testid="more-units">All units</button>
        </div>
      )}
      {open && (
        <div className="mt-3 max-h-[46vh] animate-fade overflow-y-auto overscroll-contain" data-testid="unit-list">
          {groups.filter(([, l]) => l.length).map(([name, l]) => (
            <div key={name} className="mb-2">
              <p className="px-1 pb-1 pt-2 text-[13px] font-semibold text-silver">{name}</p>
              {l.map((u) => (
                <button type="button" key={u.key} role="radio" aria-checked={u.key === unit.key} onClick={() => pick(u)} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-1 text-left text-[15px] active:bg-raised">
                  <span className={cx('min-w-0 flex-1 truncate', u.key === unit.key ? 'font-bold' : 'font-medium')}>{FULL[u.key] ?? u.label}</span>
                  {u.kind === 'household' && <span className="num shrink-0 text-[14px] text-silver">{u.estimated ? 'about ' : ''}{perUnit(u.grams)} g{u.mine ? ' · yours' : ''}</span>}
                  <Check size={17} className={cx('shrink-0 text-accent', u.key !== unit.key && 'invisible')} />
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
      {!open && (
        <div className="mt-3 flex gap-1.5 overflow-x-auto no-scrollbar">
          {(counted ? ['¼', '½', '1', '1½', '2', '3'] : (QUICK[unit.key] ?? []).map(String)).map((c) => <button type="button" key={c} onClick={() => { haptic(); set(c); }} className={cx('num h-10 min-w-11 flex-1 rounded-full px-2 text-[14px] font-semibold transition', Math.abs(qty - parseQty(c)) < 0.001 && amount !== '' ? 'bg-accent/15 text-accent' : 'text-silver')}>{c}</button>)}
        </div>
      )}
      {!open && (counted || unit.kind === 'volume' || !['g'].includes(unit.key)) && (
        <div className="mt-2 flex min-h-8 flex-wrap items-center justify-center gap-x-2 text-[13px] text-silver" data-testid="measure-note">
          {counted && !sizing && <span className="num">1 {unit.label} = {unit.estimated ? 'about ' : ''}{perUnit(unit.grams)} g{unit.mine ? ' (yours)' : unit.estimated ? ' · estimate' : ''}</span>}
          {!counted && grams > 0 && <span className="num">= {fmt(grams, grams < 10 ? 1 : 0)} g</span>}
          {counted && !unit.part && !sizing && <button type="button" onClick={() => setSizing(true)} className="min-h-8 font-semibold text-accent" data-testid="set-size">Change size</button>}
          {sizing && <OwnSize food={food} unit={unit} onDone={(u) => { setSizing(false); if (u) onChange(amount || '1', u, typed); }} />}
        </div>
      )}
    </div>
  );
}

/** "My bowl of rice weighs 320 g": saved for this food, and used from then on wherever it's measured. */
function OwnSize({ food, unit, onDone }: { food: Food; unit: UnitChoice; onDone: (u?: UnitChoice) => void }) {
  const [v, setV] = useState(unit.mine ? String(unit.grams) : '');
  const save = (grams: number | null) => {
    const { settings, updateSettings } = useStore.getState(), all = settings.myMeasures ?? {}, mine = { ...(all[food.id] ?? {}) };
    if (grams) mine[unit.key] = grams; else delete mine[unit.key];
    // The newest 300 foods are kept, so settings stay small.
    const next = Object.fromEntries([...Object.entries(all).filter(([k]) => k !== food.id), ...(Object.keys(mine).length ? [[food.id, mine] as const] : [])].slice(-300));
    updateSettings({ myMeasures: next }); haptic();
    onDone(grams ? { ...unit, grams, mine: true, estimated: false } : undefined);
  };
  const n = Number(v.replace(',', '.'));
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (n > 0 && n <= 5000) save(n); }} className="flex flex-wrap items-center justify-center gap-2">
      <label className="flex items-center gap-2">1 {unit.label} =<input autoFocus inputMode="decimal" value={v} onChange={(e) => setV(e.target.value.replace(/[^\d.,]/g, '').slice(0, 6))} className="field !h-11 !w-20 !px-2 text-center" aria-label={`Weight of your ${unit.label} in grams`} placeholder={perUnit(unit.grams)} />g</label>
      <button type="submit" disabled={!(n > 0 && n <= 5000)} className="chip chip-on !h-11">Save</button>
      {unit.mine && <button type="button" onClick={() => save(null)} className="min-h-11 font-semibold text-silver">Reset</button>}
    </form>
  );
}
