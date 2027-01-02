import { fmt } from './ui';
import type { Food } from '@/lib/types';

const SPLIT = [{ k: 'carbs', label: 'Carbs', tone: 'text-[rgb(var(--carbs-ink))]' }, { k: 'protein', label: 'Protein', tone: 'text-accent' }, { k: 'fat', label: 'Fat', tone: 'text-[rgb(var(--fat-ink))]' }] as const;
export type Macro = (typeof SPLIT)[number]['k'];
type Part = { food?: { per100: Pick<Food['per100'], Macro | 'kcal'> }; grams: number };
export const part = (r: Part, k: Macro | 'kcal') => ((r.food?.per100[k] ?? 0) * r.grams) / 100;

/** Several foods that count as one line ("rice and stew"), added up. */
export const together = (all: { food: Pick<Food, 'per100'>; grams: number }[]): Part => {
  const sum = (k: Macro | 'kcal') => all.reduce((a, x) => a + part(x, k), 0);
  return { grams: 100, food: { per100: { kcal: sum('kcal'), protein: sum('protein'), carbs: sum('carbs'), fat: sum('fat') } } };
};

/** Which of carbs, protein and fat this food gives at least half of, in a meal of several foods. */
export function mainFor(r: Part, all: Part[]): Macro[] {
  if (all.length < 2 || !r.food) return [];
  return SPLIT.filter(({ k }) => { const t = all.reduce((a, x) => a + part(x, k), 0); return t >= 5 && part(r, k) / t >= 0.5; }).map((x) => x.k);
}

/** One food's carbs, protein and fat, and which of them it's the main source of. Used after every kind of scan. */
export function MacroSplit({ r, main = [] }: { r: Part; main?: Macro[] }) {
  const words = main.length === 3 ? 'carbs, protein and fat' : main.join(' and ');
  return (
    <span className="block" data-testid="macro-split">
      <span className="num mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[15px]">{SPLIT.map(({ k, label, tone }) => <span key={k} className="whitespace-nowrap"><span className="text-silver">{label}</span> <b className={tone}>{r.food?.per100[k] == null ? '?' : `${fmt(part(r, k))} g`}</b></span>)}</span>
      {main.length > 0 && <span className="mt-1 block text-[14px] font-semibold">Main {words} in this meal</span>}
    </span>
  );
}
