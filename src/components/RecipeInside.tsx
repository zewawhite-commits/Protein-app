import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { recipePer100 } from '@/lib/recipeMath';
import type { Per100, RecipeDef } from '@/lib/types';
import { cx, fmt } from './ui';

/**
 * A saved recipe opened for logging: what's in the amount you picked, ingredient by ingredient,
 * and (for this time only) change any ingredient's amount. The recipe itself is never changed.
 */
export function RecipeInside({ recipe, grams, onAdjust }: { recipe: RecipeDef; grams: number; onAdjust: (per100: Per100 | null, grams: number) => void }) {
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<{ amounts: number[]; gAt: number } | null>(null);
  const raw = recipe.ingredients.reduce((s, i) => s + i.grams, 0);
  const cooked = recipe.cookedGrams || raw;
  const shown = recipe.ingredients.map((ing, i) => (edit ? (edit.amounts[i] * grams) / (edit.gAt || 1) : (ing.grams * grams) / cooked));
  const change = (i: number, v: number) => {
    const amounts = shown.map((a, k) => (k === i ? Math.max(0, v) : a));
    const sum = amounts.reduce((a, b) => a + b, 0);
    if (!sum) return;
    // The portion's weight follows its ingredients (with the same cooking loss or gain as the recipe).
    const newG = Math.round(((sum * cooked) / raw) * 10) / 10;
    const per100 = recipePer100(recipe.ingredients.map((ing, k) => ({ ...ing, grams: amounts[k] })), newG);
    setEdit({ amounts, gAt: newG });
    onAdjust(per100, newG);
  };
  const reset = () => { setEdit(null); onAdjust(null, grams); };
  return (
    <section className="rounded-2xl bg-raised px-4 py-3" data-testid="recipe-inside">
      <button onClick={() => setOpen((x) => !x)} className="flex w-full items-center justify-between text-left" aria-expanded={open}>
        <span className="text-[15px] font-semibold">What’s in it <span className="font-normal text-silver">· {recipe.ingredients.length} ingredients</span></span>
        <ChevronDown size={18} className={cx('text-silver transition', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="mt-2">
          <p className="text-[13px] text-silver">{grams > 0 ? `In your ${fmt(grams)} g (the whole recipe makes ${fmt(cooked)} g, ${recipe.servings} serving${recipe.servings === 1 ? '' : 's'}):` : 'Pick an amount above to see what’s in it.'}</p>
          {grams > 0 && (
            <ul className="mt-2 divide-y divide-line">
              {recipe.ingredients.map((ing, i) => {
                const a = shown[i];
                const kcal = ing.per100.kcal != null ? (ing.per100.kcal * a) / 100 : null;
                return (
                  <li key={ing.foodId + i} className="flex items-center gap-2 py-2 text-[14px]">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{ing.name}</span>
                      <span className="num block text-[12px] text-silver">{kcal != null ? `${fmt(kcal)} kcal` : 'kcal unknown'} · {fmt((ing.per100.protein * a) / 100, 1)} g protein</span>
                    </span>
                    <span className="relative">
                      <input inputMode="decimal" value={String(Math.round(a))} onChange={(e) => change(i, Number(e.target.value.replace(/[^\d.]/g, '')) || 0)} className="field !h-9 !w-20 pr-6 text-right text-[14px]" aria-label={`${ing.name} grams`} />
                      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[12px] text-silver">g</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {edit ? (
            <p className="mt-2 text-[13px]"><span className="text-accent">Changed for this time only.</span> <button onClick={reset} className="font-semibold text-silver underline">Use the recipe’s amounts</button></p>
          ) : grams > 0 && <p className="mt-2 text-[12px] text-dim">Change an amount to log it your way this time; your saved recipe stays as it is.</p>}
        </div>
      )}
    </section>
  );
}
