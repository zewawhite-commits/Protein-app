import { energy, energyNum } from '@/lib/show';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { haptic } from '@/components/fx';
import { Ring, cx, fmt } from '@/components/ui';
import { foodAllergens } from '@/lib/allergens';
import type { FoodDb } from '@/lib/foods';
import { fitsPrefs } from '@/lib/goals';
import { useFoodDb } from '@/lib/hooks';
import { usualServing } from '@/lib/usualServing';
import type { Diet, Food } from '@/lib/types';

/** A number that rolls to its new value, so people see what their answer changed. */
export function useRolling(target: number, ms = 450): number {
  const [n, setN] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const a = from.current, still = a === target || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (still) { from.current = target; setN(target); return; }
    let raf = 0; const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms), v = a + (target - a) * (1 - (1 - p) ** 3);
      from.current = v; setN(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return Math.round(n);
}

/** The plan as it stands, above each question: every answer moves it. */
export function PlanSoFar({ kcal, protein }: { kcal: number; protein: number }) {
  const k = useRolling(kcal), p = useRolling(protein);
  return (
    <p className="num mb-4 text-center text-[14px] font-semibold text-silver" data-testid="plan-so-far">
      Your plan: <b className="text-[15px] text-ink">{energy(k)}</b> · <b className="text-[15px] text-accent">{fmt(p)} g protein</b>
    </p>
  );
}

/** Where someone's weight sits against the healthy range for their height. */
export function WeightScale({ healthy, now }: { healthy: [number, number]; now: number }) {
  const lo = Math.min(healthy[0], now) - 12, hi = Math.max(healthy[1], now) + 12, at = (v: number) => ((v - lo) / (hi - lo)) * 100;
  return (
    <div className="relative mx-2 my-7 h-2.5 rounded-full bg-line" aria-hidden>
      <div className="absolute inset-y-0 rounded-full bg-accent" style={{ left: `${at(healthy[0])}%`, right: `${100 - at(healthy[1])}%` }} />
      <div className="absolute top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-surface bg-ink" style={{ left: `${at(now)}%`, boxShadow: 'var(--shadow)' }} />
    </div>
  );
}

/** A number set by dragging, tapping − and +, or typing. */
export function Dial({ id, label, value, show, unit, min, max, step = 1, start, onChange, onType, error, zone }: {
  id: string; label: string; /** Empty until it's been set. */ value: number | null; /** What's typed so far, or how the value reads ("5 ft 7 in"). */ show: string; unit?: string;
  min: number; max: number; step?: number; /** Where the slider rests before anything is set. */ start: number;
  onChange: (v: number) => void; onType?: (v: string) => void; error?: boolean; /** The healthy part of the scale. */ zone?: [number, number];
}) {
  const at = Math.min(max, Math.max(min, value ?? start));
  const move = (v: number) => { haptic(4); onChange(Math.round(Math.min(max, Math.max(min, v)) / step) * step); };
  const pct = (v: number) => ((Math.min(max, Math.max(min, v)) - min) / (max - min)) * 100;
  return (
    <div className="py-2">
      <label htmlFor={id} className="block text-center text-[14px] font-semibold text-silver">{label}</label>
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => move(at - step)} className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-accent transition active:scale-90 active:bg-accent/10" aria-label={`Less ${label.toLowerCase()}`}><Minus size={20} /></button>
        <div className="flex min-w-0 flex-1 items-baseline justify-center gap-1.5">
          {onType
            ? <input id={id} inputMode="decimal" maxLength={5} value={show} onChange={(e) => onType(e.target.value)} placeholder="–" aria-invalid={error} style={{ width: `${Math.max(2, show.length) + 0.25}ch` }} className={cx('num bg-transparent text-center text-[52px] font-extrabold leading-none tracking-tight outline-none placeholder:text-dim', error && 'text-danger')} />
            : <span className={cx('num text-[46px] font-extrabold leading-none tracking-tight', value == null && 'text-dim')}>{show || '–'}</span>}
          {unit && <span className="text-lg font-semibold text-silver">{unit}</span>}
        </div>
        <button type="button" onClick={() => move(at + step)} className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-accent transition active:scale-90 active:bg-accent/10" aria-label={`More ${label.toLowerCase()}`}><Plus size={20} /></button>
      </div>
      <div className="relative mt-1 h-11">
        <div className="pointer-events-none absolute inset-x-3 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-line">
          {!zone && value != null && <div className="absolute inset-y-0 left-0 bg-accent" style={{ width: `${pct(at)}%` }} />}
          {zone && <div className="absolute inset-y-0 bg-accent/45" style={{ left: `${pct(zone[0])}%`, right: `${100 - pct(zone[1])}%` }} />}
        </div>
        <input type="range" id={onType ? `${id}-slide` : id} min={min} max={max} step={step} value={at} onChange={(e) => move(Number(e.target.value))} className="dial-range absolute inset-0 h-11 w-full" aria-label={`${label} slider`} />
      </div>
    </div>
  );
}

export interface PlateItem { food: Food; grams: number; times: number }

/** Tap what you've eaten: the ring fills against the person's own target. These go in the diary when setup ends. */
export function FirstPlate({ kcal, protein, picks, setPicks, diet, dietPrefs, avoid }: {
  kcal: number; protein: number; picks: Record<string, number>; setPicks: (f: (c: Record<string, number>) => Record<string, number>) => void; diet?: Diet; dietPrefs: string[]; avoid: string[];
}) {
  const { db } = useFoodDb();
  const foods = useMemo(() => firstFoods(db, { diet, dietPrefs, avoid }), [db, diet, dietPrefs, avoid]);
  const items = plateItems(foods, picks);
  const sum = (k: 'kcal' | 'protein') => items.reduce((t, i) => t + ((i.food.per100[k] ?? 0) * i.grams * i.times) / 100, 0);
  const p = useRolling(sum('protein')), k = useRolling(sum('kcal'));
  return (
    <>
      <div className="flex flex-col items-center" aria-live="polite">
        <Ring value={protein ? sum('protein') / protein : 0} size={176} stroke={14}>
          <span className="text-center"><span className="num block text-[44px] font-extrabold leading-none tracking-tight">{p}</span><span className="mt-1 block text-[13px] font-semibold text-silver">of {fmt(protein)} g protein</span></span>
        </Ring>
        <p className="num mt-3 text-[15px] font-semibold text-silver">{fmt(energyNum(k))} of {energy(kcal)}</p>
      </div>
      <div className="mt-5 flex flex-wrap justify-center gap-x-2 gap-y-2.5" data-testid="first-plate">
        {foods.map((f) => {
          const n = picks[f.id] ?? 0, name = SHORT.get(f.id)!;
          const change = (by: number) => { haptic(); setPicks((c) => ({ ...c, [f.id]: Math.max(0, Math.min(9, (c[f.id] ?? 0) + by)) })); };
          return (
            <span key={f.id} className={cx('inline-flex h-12 items-center rounded-full text-[15px] font-semibold transition-colors duration-150', n ? 'bg-accent text-white' : 'bg-raised text-ink')}>
              {n > 0 && <button onClick={() => change(-1)} aria-label={`One less ${name}`} className="grid h-12 w-10 place-items-center rounded-full active:scale-90"><Minus size={16} strokeWidth={2.75} /></button>}
              <button onClick={() => change(1)} aria-label={`Add ${name}${n ? `, ${n} added` : ''}`} className={cx('flex h-12 items-center gap-1.5 rounded-full active:scale-95', n ? 'pr-4' : 'px-5')}>
                {name}{n > 1 && <b className="num">×{n}</b>}
              </button>
            </span>
          );
        })}
      </div>
    </>
  );
}

/** Everyday foods, breakfast first, as [id, short name]. */
const EVERYDAY: [string, string][] = [
  ['usda:173424', 'Boiled egg'], ['usda:173905', 'Oatmeal'], ['usda:172688', 'Brown bread'], ['usda:173944', 'Banana'], ['usda:170894', 'Greek yogurt'], ['usda:171265', 'Whole milk'],
  ['usda:171477', 'Chicken breast'], ['usda:168878', 'White rice'], ['usda:175168', 'Salmon'], ['usda:169737', 'Pasta'], ['usda:171688', 'Apple'], ['usda:172470', 'Peanut butter'],
  ['usda:172421', 'Lentils'], ['usda:168483', 'Sweet potato'], ['usda:172448', 'Tofu'], ['usda:171705', 'Avocado'], ['usda:170379', 'Broccoli'], ['usda:169097', 'Orange'], ['usda:173757', 'Chickpeas'], ['usda:168917', 'Quinoa'],
];
const SHORT = new Map(EVERYDAY);
/** The twelve that fit what the person has just told us (diet, allergies). */
export const firstFoods = (db: FoodDb | null, p: { diet?: Diet; dietPrefs?: string[]; avoid: string[] }): Food[] =>
  EVERYDAY.map(([id]) => db?.byId.get(id)).filter((f): f is Food => !!f && fitsPrefs(f, p) && !foodAllergens(f, p.avoid).length).slice(0, 12);
export const plateItems = (foods: Food[], picks: Record<string, number>): PlateItem[] =>
  foods.filter((f) => picks[f.id] > 0).map((food) => ({ food, grams: usualServing(food).grams, times: picks[food.id] }));
