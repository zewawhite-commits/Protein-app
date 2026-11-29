import { Link, useNavigate } from 'react-router-dom';
import { Apple, BookOpen, Bookmark, Camera, ChefHat, ChevronRight, Layers, Mic, PlusSquare, ScanBarcode, Search } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { todayKey } from '@/lib/dates';
import { sumEntries } from '@/lib/nutrition';
import { fmt } from '@/components/ui';
import { haptic } from '@/components/fx';

/**
 * Food: everything about eating in one place. Log what you ate (search, scan, voice, barcode), your diary,
 * and your own food library (My foods, Saved meals, My recipes), with Recipes one tap away.
 */
export default function Food() {
  const nav = useNavigate();
  const entries = useStore((s) => s.entries);
  const custom = useStore((s) => s.customFoods);
  const savedMeals = useStore((s) => s.savedMeals);
  const today = entries.filter((e) => e.date === todayKey() && !e.planned);
  const t = sumEntries(today);
  const myFoods = custom.filter((c) => !c.archived && !c.recipe).length;
  const myRecipes = custom.filter((c) => !c.archived && c.recipe).length;
  const row = 'card flex items-center gap-3 p-4 transition active:scale-[.99]';
  return (
    <div className="animate-fade-up" data-testid="food-page">
      <header className="pt-safe pb-3"><h1 className="text-[28px] font-extrabold tracking-tight">Food</h1></header>

      <div className="flex items-center gap-2">
        <button onClick={() => nav('/add')} className="flex h-14 flex-1 items-center gap-3 rounded-full bg-surface px-5 text-left text-silver" style={{ boxShadow: 'var(--shadow)' }}><Search size={20} /> What did you eat?</button>
        <button onClick={() => nav('/snap?mode=describe')} aria-label="Log by voice or text" className="grid h-14 w-14 place-items-center rounded-full bg-surface" style={{ boxShadow: 'var(--shadow)' }}><Mic size={20} /></button>
        <button onClick={() => nav('/snap')} aria-label="Scan food" className="grid h-14 w-14 place-items-center rounded-full bg-primary text-on-primary"><Camera size={20} /></button>
      </div>
      <button onClick={() => nav('/barcode')} className="mt-2 flex items-center gap-1.5 px-2 text-[14px] font-semibold text-accent"><ScanBarcode size={16} /> Scan a barcode or nutrition label</button>

      <Link to="/history" className={`${row} mt-5`}>
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-accent/10 text-accent"><BookOpen size={20} /></span>
        <span className="min-w-0 flex-1"><span className="block font-bold">Food diary</span><span className="num block text-[13px] text-silver">Today: {today.length} item{today.length === 1 ? '' : 's'} · {fmt(t.kcal)} kcal · {fmt(t.protein)} g protein</span></span>
        <ChevronRight size={18} className="text-dim" />
      </Link>

      <Link to="/recipes" onClick={() => haptic()} className={`${row} mt-3`} data-testid="food-recipes">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-accent/10 text-accent"><ChefHat size={20} /></span>
        <span className="min-w-0 flex-1"><span className="block font-bold">Recipes</span><span className="block text-[13px] text-silver">Discover, create, import and save recipes</span></span>
        <ChevronRight size={18} className="text-dim" />
      </Link>

      <h2 className="mt-6 px-1 text-[18px] font-bold">Your food library</h2>
      <div className="mt-2 grid gap-2">
        <Link to="/add?tab=myfoods" className={row}><Apple size={20} className="text-accent" /><span className="flex-1 font-semibold">My foods</span><span className="text-[13px] text-silver">{myFoods}</span><ChevronRight size={18} className="text-dim" /></Link>
        <Link to="/add?tab=saved" className={row}><Bookmark size={20} className="text-accent" /><span className="flex-1 font-semibold">Saved meals</span><span className="text-[13px] text-silver">{savedMeals.length}</span><ChevronRight size={18} className="text-dim" /></Link>
        <Link to="/recipes?tab=mine" className={row}><ChefHat size={20} className="text-accent" /><span className="flex-1 font-semibold">My recipes</span><span className="text-[13px] text-silver">{myRecipes}</span><ChevronRight size={18} className="text-dim" /></Link>
      </div>

      <h2 className="mt-6 px-1 text-[18px] font-bold">Create</h2>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Link to="/meal" className="card p-4"><Layers size={20} className="text-accent" /><p className="mt-2 font-bold">Build a meal</p><p className="text-[13px] text-silver">Combine foods, see totals</p></Link>
        <Link to="/add?create=1" className="card p-4"><PlusSquare size={20} className="text-accent" /><p className="mt-2 font-bold">Create a food</p><p className="text-[13px] text-silver">One that’s missing</p></Link>
      </div>
    </div>
  );
}
