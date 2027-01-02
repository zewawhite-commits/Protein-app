import { energy } from '@/lib/show';
import { MealPrepSheet } from '@/components/MealPrep';
import { makeItem } from '@/lib/grocery';
import { useAddToGrocery } from '@/components/grocery/AddToGrocery';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { goBack } from '@/lib/back';
import { ArrowLeft, CalendarPlus, Copy, Heart, Pencil, Plus, ShoppingBasket, Trash2 } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { DishPhoto } from '@/components/FoodIcon';
import { FoodSheet } from '@/components/FoodSheet';
import { CreateFood } from '@/components/CreateFood';
import { todayKey } from '@/lib/dates';
import type { CustomFood } from '@/lib/types';
import { fmt } from '@/components/ui';
import { haptic, toast } from '@/components/fx';
import { AddToCollection } from '@/components/Collections';

const n = (v: number | null | undefined) => v ?? 0;

/**
 * One thing you saved, on its own page: a recipe (photo, servings, nutrition per serving and in total,
 * ingredients, method) or one of your foods (numbers per serving). Every action is here: log a serving,
 * add to the meal plan, edit, duplicate, favourite, delete. Saving never logged it; logging is your choice.
 */
export default function MyItem() {
  const [toGrocery, grocerySheet] = useAddToGrocery();
  const { id = '' } = useParams();
  const nav = useNavigate();
  const item = useStore((s) => s.customFoods.find((c) => c.id === decodeURIComponent(id)));
  const upsert = useStore((s) => s.upsertCustomFood);
  const archive = useStore((s) => s.archiveCustomFood);
  const favs = useStore((s) => s.favoriteFoodIds);
  const toggleFav = useStore((s) => s.toggleFavorite);
  const [servings, setServings] = useState<number | null>(null);
  const [prep, setPrep] = useState(false);
  const [log, setLog] = useState<{ plan: boolean } | null>(null);
  const [editing, setEditing] = useState(false);
  if (!item || item.archived) {
    return <div className="mx-auto max-w-lg px-5 pt-safe"><p className="card mt-6 p-5 text-silver">This item was deleted or isn’t on this device yet. <Link to="/recipes?tab=mine" className="font-semibold text-accent">Back to My recipes</Link></p></div>;
  }
  const r = item.recipe;
  const serving = item.portions?.[0] ?? { label: '100 g', grams: 100 };
  const sv = servings ?? r?.servings ?? 1;
  const totalGrams = r ? r.cookedGrams : serving.grams;
  const per = (k: 'kcal' | 'protein' | 'carbs' | 'fat' | 'fiber', grams: number) => (item.per100[k] == null ? null : (n(item.per100[k]) * grams) / 100);
  const scale = r ? sv / r.servings : 1;
  const fav = favs.includes(item.id);
  const duplicate = () => {
    const { id: _i, createdAt: _c, updatedAt: _u, source: _s, changes: _ch, ...rest } = item as CustomFood;
    const copy = upsert({ ...rest, name: `${item.name} (copy)` });
    toast('Copy saved'); nav(`/my/${encodeURIComponent(copy.id)}`, { replace: true });
  };

  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up pb-28">
      <div className="relative">
        <DishPhoto name={item.name} category={item.category} className="aspect-[16/10] w-full" width={800} fallback={<div className="pt-safe h-16" />} />
        <button onClick={() => goBack(nav, '/add?tab=myfoods')} className="pt-safe absolute left-4 top-3 grid h-11 w-11 place-items-center rounded-full bg-surface" style={{ boxShadow: 'var(--shadow)' }} aria-label="Back"><ArrowLeft size={20} /></button>
        <button onClick={() => { haptic(); toggleFav(item.id); }} className="absolute right-4 top-3 grid h-11 w-11 place-items-center rounded-full bg-surface" style={{ boxShadow: 'var(--shadow)' }} aria-label={fav ? 'Remove from favourites' : 'Add to favourites'}><Heart size={20} className={fav ? 'fill-accent text-accent' : ''} /></button>
      </div>
      <div className="px-5">
        <p className="mt-4 text-[13px] font-semibold uppercase tracking-wide text-accent">{r ? 'My recipe' : 'My food'}</p>
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight" data-testid="item-name">{item.name}</h1>
        <p className="mt-1 text-[14px] text-silver">{r ? `${r.servings} ${serving.label.replace(/^1 /, '')}${r.servings === 1 ? '' : 's'} · ${fmt(r.cookedGrams)} g cooked · ${fmt(serving.grams)} g each` : `Serving: ${serving.label}${/\d\s*g/.test(serving.label) ? '' : ` (${fmt(serving.grams)} g)`}`}</p>

        <section className="card mt-4 p-4" data-testid="per-serving">
          <p className="text-[13px] font-semibold text-silver">Per {serving.label.replace(/^1 /, '')} ({fmt(serving.grams)} g)</p>
          <div className="mt-2 grid grid-cols-4 gap-2 text-center">
            {([['kcal', 'kcal', ''], ['protein', 'Protein', 'g'], ['carbs', 'Carbs', 'g'], ['fat', 'Fat', 'g']] as const).map(([k, l, u]) => (
              <div key={k} className="rounded-2xl bg-raised py-2"><p className="num text-[17px] font-extrabold">{per(k, serving.grams) == null ? '–' : `${fmt(per(k, serving.grams)!, k === 'kcal' ? 0 : 1)}${u}`}</p><p className="text-[13px] text-silver">{l}</p></div>
            ))}
          </div>
          {r && <p className="num mt-2 text-[13px] text-silver">Whole recipe: {energy(per('kcal', totalGrams) ?? 0)} · {fmt(per('protein', totalGrams) ?? 0)} g protein · {fmt(per('carbs', totalGrams) ?? 0)} g carbs · {fmt(per('fat', totalGrams) ?? 0)} g fat</p>}
        </section>

        {r && (
          <>
            <div className="mt-5 flex items-center justify-between">
              <h2 className="text-[17px] font-bold">Ingredients</h2>
              <div className="flex items-center gap-2" aria-label="Servings">
                <button onClick={() => setServings(Math.max(1, sv - 1))} className="grid h-8 w-8 place-items-center rounded-full bg-raised" aria-label="Fewer servings">−</button>
                <span className="num min-w-[86px] text-center text-[14px] font-semibold">{sv} serving{sv === 1 ? '' : 's'}</span>
                <button onClick={() => setServings(sv + 1)} className="grid h-8 w-8 place-items-center rounded-full bg-raised" aria-label="More servings">+</button>
              </div>
            </div>
            <ul className="card mt-2 divide-y divide-line p-1" data-testid="ingredients">
              {r.ingredients.map((i, k) => <li key={k} className="flex justify-between gap-3 px-3 py-2.5 text-[15px]"><span className="min-w-0">{i.name}</span><span className="num shrink-0 font-semibold">{fmt(i.grams * scale)} g</span></li>)}
            </ul>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button onClick={() => { haptic(); toGrocery(r.ingredients.map((i) => makeItem(i.name, i.grams * scale, 'g', { from: [item.name] })), item.name, (n) => `Ingredients for ${sv} serving${sv === 1 ? '' : 's'} added to “${n}”`); }} className="btn-ghost !h-11 text-[14px]" data-testid="my-recipe-grocery"><ShoppingBasket size={15} /> Grocery list</button>
              <button onClick={() => setPrep(true)} className="btn-ghost !h-11 text-[14px]" data-testid="my-recipe-prep"><CalendarPlus size={15} /> Meal prep</button>
            </div>
            <AddToCollection card={{ id: item.id, name: item.name, kind: 'mine', kcal: per('kcal', serving.grams), protein: per('protein', serving.grams) }} />
            <MealPrepSheet food={item} servingGrams={serving.grams} maxServings={r.servings} open={prep} onClose={() => setPrep(false)} />
            {grocerySheet}
            <p className="mt-1 px-1 text-[13px] text-dim">Ingredient weights are as added (raw). The finished dish weighs {fmt(r.cookedGrams * scale)} g for {sv} serving{sv === 1 ? '' : 's'}.</p>
            <h2 className="mt-5 text-[17px] font-bold">Method</h2>
            {r.steps?.length ? <ol className="mt-2 space-y-2.5">{r.steps.map((s, k) => <li key={k} className="flex gap-3 text-[15px] leading-relaxed"><span className="num grid h-7 w-7 shrink-0 place-items-center rounded-full bg-raised text-[13px] font-bold">{k + 1}</span><span>{s.replace(/^\d+[.)]\s*/, '')}</span></li>)}</ol>
              : <p className="mt-1 text-[14px] text-silver">No method written yet. <Link to={`/recipe?id=${encodeURIComponent(item.id)}`} className="font-semibold text-accent">Add the steps</Link></p>}
          </>
        )}

        <div className="mt-6 grid grid-cols-3 gap-2">
          {r ? <Link to={`/recipe?id=${encodeURIComponent(item.id)}`} className="btn-ghost !h-11 text-[14px]"><Pencil size={15} /> Edit</Link>
            : <button onClick={() => setEditing(true)} className="btn-ghost !h-11 text-[14px]"><Pencil size={15} /> Edit</button>}
          <button onClick={duplicate} className="btn-ghost !h-11 text-[14px]"><Copy size={15} /> Duplicate</button>
          <button onClick={() => { archive(item.id, true); toast(`${item.name} deleted. Days you logged it keep their numbers.`, { action: { label: 'Undo', run: () => archive(item.id, false) } }); nav(r ? '/recipes?tab=mine' : '/add?tab=myfoods', { replace: true }); }} className="btn-ghost !h-11 text-[14px] !text-warn"><Trash2 size={15} /> Delete</button>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg/95 px-5 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 backdrop-blur">
        <div className="mx-auto grid max-w-lg grid-cols-[1fr_auto] gap-2">
          <button onClick={() => { haptic(); setLog({ plan: false }); }} className="btn-primary" data-testid="log-serving"><Plus size={18} /> {r ? 'Log a serving' : 'Add to Diary'}</button>
          <button onClick={() => { haptic(); setLog({ plan: true }); }} className="btn-ghost !px-4" data-testid="add-to-plan"><CalendarPlus size={18} /> Plan</button>
        </div>
      </div>
      <FoodSheet food={log ? item : null} date={todayKey()} preset={log ? { grams: serving.grams, plan: log.plan } : undefined} onClose={() => setLog(null)} onSaved={() => setLog(null)} />
      <CreateFood open={editing} onClose={() => setEditing(false)} from={item} onSaved={() => setEditing(false)} />
    </div>
  );
}

