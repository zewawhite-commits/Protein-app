import { useStore } from '@/store/useStore';
import { recipeCost } from '@/lib/recipeCost';
import { money, pricesFor } from '@/lib/shopCountry';

/** One line under a recipe's ingredients. Only where official average prices exist, and never for a recipe they barely cover. */
export function RecipeCost({ ingredients, servings }: { ingredients: { name: string; grams: number }[]; servings: number }) {
  const country = pricesFor(useStore((s) => s.settings.shopCountry), useStore((s) => s.profile?.country));
  const c = country && servings > 0 ? recipeCost(ingredients, country.code) : null;
  if (!country || !c) return null;
  return (
    <p className="mt-3 text-[14px]" data-testid="recipe-cost"><b className="num">{c.total / servings < 0.25 ? 'Under' : 'About'} {money(Math.max(0.25, c.total / servings), country.cur)}</b> a serving
      <span className="block text-[13px] text-silver">{c.priced < c.of ? `Counts ${c.priced} of ${c.of} ingredients. ` : ''}Price is an estimate from national averages.</span></p>
  );
}
