import { useMemo, useState } from 'react';
import { CheckCircle2, CircleHelp, XCircle } from 'lucide-react';
import { veganCheck, type Verdict } from '@/lib/veganCheck';
import { searchFoods, splitName } from '@/lib/foods';
import { fitsDiet, plantLevel } from '@/lib/goals';
import { useStore } from '@/store/useStore';
import type { Food } from '@/lib/types';
import { cx, fmt } from './ui';

const ICON: Record<Verdict, typeof CheckCircle2> = { yes: CheckCircle2, no: XCircle, unsure: CircleHelp, unknown: CircleHelp };
const WORD: Record<Verdict, string> = { yes: 'Yes', no: 'No', unsure: 'Not sure', unknown: 'Unknown' };
const TONE: Record<Verdict, string> = { yes: 'text-accent', no: 'text-red-600 dark:text-red-400', unsure: 'text-amber-600 dark:text-amber-400', unknown: 'text-silver' };

/** Plant-based swaps for common animal products, from the food database. */
const SWAPS: [RegExp, string[]][] = [
  [/\bmilk\b|\bmilk drink\b/i, ['soy milk', 'oat milk', 'almond milk']],
  [/yogh?urt/i, ['coconut yogurt', 'soy yogurt']],
  [/cheese/i, ['cheese substitute', 'tofu']],
  [/burger|patty|mince|sausage|nugget|chicken|beef|pork|ham|bacon/i, ['veggie burger', 'tofu', 'tempeh', 'seitan']],
  [/\begg/i, ['tofu', 'chickpea flour']],
  [/protein (powder|shake)|whey/i, ['soy protein isolate', 'pea protein']],
  [/butter\b/i, ['margarine', 'olive oil']],
  [/ice cream/i, ['sorbet']],
];

/** "Is this vegan?" for packaged products: reads the ingredient list and explains the answer. Free for everyone. */
export function VeganCheck({ food, onSwitchFood }: { food: Food; onSwitchFood?: (f: Food) => void }) {
  const diet = useStore((s) => s.profile?.diet);
  const level = plantLevel(diet);
  const [open, setOpen] = useState(!!level);
  const c = useMemo(() => veganCheck(food.label?.ingredients, food.label?.tags), [food]);
  const mine = level === 'vegetarian' ? c.vegetarian : c.vegan;
  const alts = useMemo(() => {
    if (!onSwitchFood || mine === 'yes') return [];
    const words = SWAPS.find(([re]) => re.test(food.name))?.[1] ?? [];
    const seen = new Set<string>();
    return words.flatMap((w) => searchFoods(w, { limit: 3 })).filter((f) => fitsDiet(f, level ?? 'vegan') && !seen.has(f.id) && seen.add(f.id)).slice(0, 5);
  }, [food, mine, level, onSwitchFood]);
  if (!food.label && food.source !== 'off' && food.source !== 'usda-branded') return null;
  const Row = ({ label, v }: { label: string; v: Verdict }) => { const I = ICON[v]; return <span className={cx('flex items-center gap-1.5 font-semibold', TONE[v])}><I size={18} />{label}: {WORD[v]}</span>; };
  return (
    <section className="rounded-2xl bg-raised p-4" data-testid="vegan-check">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full flex-col gap-1.5 text-left" aria-expanded={open}>
        <span className="text-[15px] font-bold">Is this vegan?</span>
        <span className="flex flex-wrap gap-x-4 gap-y-1 text-[14px]"><Row label="Vegan" v={c.vegan} /><Row label="Vegetarian" v={c.vegetarian} /></span>
      </button>
      {open && (
        <div className="mt-2 space-y-2 text-[14px] leading-relaxed text-silver">
          <p>{c.why} <span className="text-dim">Checked from {c.source}.</span></p>
          {c.animal.length > 0 && <p><b className="text-ink">Animal ingredients:</b> {c.animal.join(', ')}</p>}
          {c.unsure.length > 0 && <p><b className="text-ink">Could be animal-derived:</b> {c.unsure.join('; ')}</p>}
          {food.label?.ingredients && <details><summary className="cursor-pointer font-semibold text-ink">Ingredients</summary><p className="mt-1 text-[13px]">{food.label.ingredients}</p></details>}
          <p className="text-[12px] text-dim">From the pack data in Open Food Facts, which can be out of date or incomplete. Recipes change, and “may contain” warnings aren’t checked, so read the pack if it matters to you.</p>
          {alts.length > 0 && (
            <div>
              <p className="mb-1.5 font-semibold text-ink">Plant-based alternatives (per 100 g)</p>
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 no-scrollbar">
                {alts.map((a) => (
                  <button key={a.id} onClick={() => onSwitchFood?.(a)} className="chip shrink-0 !bg-surface !text-ink">
                    <span className="max-w-[11rem] truncate">{splitName(a.name).title}</span>
                    <span className="num text-[12px] text-silver">{fmt(a.per100.protein, 0)}g protein · {a.per100.kcal != null ? `${fmt(a.per100.kcal)} kcal` : '– kcal'}{a.per100.sugar != null ? ` · ${fmt(a.per100.sugar, 0)} g sugar` : ''}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
