import { energyNum, energyUnit } from '@/lib/show';
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { Food } from '@/lib/types';
import { otherPacks, similarProducts } from '@/lib/foodSearch';
import { barcodeCountry } from '@/lib/barcodeCountry';
import { packCode } from '@/lib/packPhotos';
import { useStore } from '@/store/useStore';
import { fitsDiet } from '@/lib/goals';
import { foodAllergens } from '@/lib/allergens';
import { useAvoid } from './Allergy';
import { haptic } from './fx';
import { fmt } from './ui';

const line = (f: Food) => `${f.per100.kcal == null ? '–' : fmt(energyNum(f.per100.kcal))} ${energyUnit()} · ${fmt(f.per100.protein, 1)} g protein · ${f.per100.carbs == null ? '–' : fmt(f.per100.carbs, 1)} g carbs · ${f.per100.fat == null ? '–' : fmt(f.per100.fat, 1)} g fat`;

/** A packaged product beside the same one from other countries, and beside similar products. Per 100 g, from each pack's own record. */
export function ProductCompare({ food, onPick }: { food: Food; onPick: (f: Food) => void }) {
  const [open, setOpen] = useState(false), [got, setGot] = useState<{ packs: { country: string; food: Food }[]; like: Food[] } | null | 'failed'>(null);
  const avoid = useAvoid(), diet = useStore((s) => s.profile?.diet ?? 'all');
  useEffect(() => { setOpen(false); setGot(null); }, [food.id]);
  useEffect(() => {
    if (!open) return;
    let live = true;
    Promise.all([otherPacks(food), similarProducts(food)]).then(([packs, like]) => live && setGot({ packs, like: like.filter((f) => !foodAllergens(f, avoid).length && fitsDiet(f, diet)) }), () => live && setGot('failed'));
    return () => { live = false; };
  }, [open, food.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return <button onClick={() => { haptic(); setOpen(true); }} className="chip h-11 w-full justify-center !bg-surface !text-ink" data-testid="product-compare">Compare with similar products</button>;
  const here = barcodeCountry(packCode(food));
  const row = (f: Food, label: string, small?: string) => (
    <li key={f.id}><button onClick={() => { haptic(); onPick(f); }} className="w-full py-3 text-left"><span className="block text-[15px] font-semibold">{label}</span>{small && <span className="block text-[13px] text-silver">{small}</span>}<span className="num block text-[13px] text-silver">{line(f)}</span></button></li>
  );
  return (
    <div data-testid="product-compare-list">
      <p className="text-[14px] font-semibold">This one, per 100 g</p>
      <p className="num text-[13px] text-silver">{line(food)}</p>
      {got === null && <p className="flex items-center gap-2 py-4 text-[14px] text-silver"><Loader2 size={16} className="animate-spin" /> Looking…</p>}
      {got === 'failed' && <p className="py-4 text-[14px] text-silver">Couldn’t load these. Check your connection and try again.</p>}
      {got && got !== 'failed' && <>
        {got.packs.length > 0 && <><p className="mt-4 text-[14px] font-semibold">The same product in other countries</p><p className="text-[13px] text-silver">{here ? `Yours has a barcode from ${here}. ` : ''}Recipes can differ by country.</p><ul className="divide-y divide-line">{got.packs.map((p) => row(p.food, p.country))}</ul></>}
        {got.like.length > 0 && <><p className="mt-4 text-[14px] font-semibold">Similar products</p><ul className="divide-y divide-line">{got.like.map((f) => row(f, f.name.split(',')[0], f.brand))}</ul></>}
        {!got.packs.length && !got.like.length && <p className="py-4 text-[14px] text-silver">Nothing similar found yet.</p>}
      </>}
    </div>
  );
}
