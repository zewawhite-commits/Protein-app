import { energy } from '@/lib/show';
import { mayOffer } from '@/lib/tastes';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Dumbbell, Play } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useAllFoods } from '@/lib/hooks';
import { buildIndex } from '@/lib/recipeIndex';
import { fitsDiet } from '@/lib/goals';
import { WORKOUTS } from '@/data/workouts';
import { DishPhoto } from './FoodIcon';
import { fmt } from './ui';

const n = (v: number | null | undefined) => v ?? 0;

/** Recipe ideas on Home: a few dishes from around the world that fit the person's diet, changing every day. */
export function HomeRecipes() {
  const foods = useAllFoods();
  const diet = useStore((s) => s.profile?.diet);
  const cuisines = useStore((s) => s.profile?.cuisines);
  const day = Math.floor(Date.now() / 864e5);
  const picks = useMemo(() => {
    if (!foods) return [];
    const list = buildIndex(foods).filter((r) => (!diet || diet === 'all' || fitsDiet(r.food, diet)) && (r.food.per100.protein ?? 0) >= 5 && mayOffer(r.food.name, cuisines, r.country, r.cuisine));
    // A different handful each day, spread across the world.
    return Array.from({ length: 8 }, (_, i) => list[(day * 37 + i * 389) % Math.max(1, list.length)]).filter((r, i, a) => r && a.findIndex((x) => x?.food.id === r.food.id) === i);
  }, [foods, diet, day, cuisines]);
  if (!picks.length) return null;
  return (
    <section className="mt-6" data-testid="home-recipes">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-[17px] font-bold">Recipe ideas</h2>
        <Link to="/recipes" className="text-[14px] font-semibold text-accent">All recipes</Link>
      </div>
      <div className="no-scrollbar -mx-5 mt-2 flex gap-3 overflow-x-auto px-5 pb-1">
        {picks.map((r) => {
          const g = r.food.portions?.[0]?.grams ?? 300;
          return (
            <Link key={r.food.id} to={`/recipes?open=${encodeURIComponent(r.food.id)}`} className="card w-[156px] shrink-0 overflow-hidden transition active:scale-[.98]">
              <DishPhoto name={r.food.name} category={r.food.category} className="h-[104px] w-full" />
              <div className="p-3">
                <p className="line-clamp-2 text-[14px] font-bold leading-snug">{r.name}</p>
                <p className="mt-1 truncate text-[13px] text-silver">{r.country ?? r.cuisine}</p>
                <p className="num mt-1 text-[13px] font-semibold">{energy((n(r.food.per100.kcal) * g) / 100)} · {fmt((n(r.food.per100.protein) * g) / 100)} g protein</p>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

/** Today's workout on Home: a free, guided workout that changes each day, with exactly what to do. */
export function HomeWorkout() {
  const day = Math.floor(Date.now() / 864e5);
  const easy = WORKOUTS.filter((w) => w.level <= 2 && w.kit === 'none');
  const w = easy[day % easy.length];
  if (!w) return null;
  return (
    <section className="card mt-6 p-4" data-testid="home-workout">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-accent/10 text-accent"><Dumbbell size={20} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-silver">Today’s workout</p>
          <p className="truncate text-[17px] font-bold">{w.name}</p>
        </div>
        <span className="num shrink-0 text-[13px] text-silver">{w.minutes} min</span>
      </div>
      <ol className="mt-3 space-y-1 text-[14px]">
        {w.moves.slice(0, 4).map(([name, sets, amount], i) => <li key={i} className="flex justify-between gap-3"><span className="truncate">{i + 1}. {name}</span><span className="shrink-0 text-silver">{sets > 1 ? `${sets} × ` : ''}{amount}</span></li>)}
        {w.moves.length > 4 && <li className="text-silver">+ {w.moves.length - 4} more</li>}
      </ol>
      <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
        <Link to={`/train?tab=workouts&w=${w.id}`} className="btn-primary !h-11 text-[14px]"><Play size={16} /> See how & start</Link>
        <Link to="/train" className="btn-ghost !h-11 !px-4 text-[14px]">More <ChevronRight size={16} /></Link>
      </div>
    </section>
  );
}
