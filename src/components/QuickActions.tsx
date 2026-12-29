import { Link } from 'react-router-dom';
import { BookOpen, Camera, ChefHat, Dumbbell, Mic, Pencil, ScanLine, Search, Soup, Utensils } from 'lucide-react';
import { haptic } from './fx';

/** Home's way in to logging: a search bar with the mic, then big shortcuts for the things people use most. */
export function QuickActions({ dateQuery = '' }: { dateQuery?: string }) {
  const join = (path: string, q: string) => `${path}${dateQuery ? `${dateQuery}&` : '?'}${q}`;
  const tiles = [
    { to: `/snap${dateQuery}`, icon: Camera, label: 'Scan food', primary: true },
    { to: '/recipes', icon: ChefHat, label: 'Recipes' },
    { to: '/search?db=1', icon: Utensils, label: 'Food' },
    { to: '/history', icon: BookOpen, label: 'Diary' },
    { to: '/train', icon: Dumbbell, label: 'Exercises' },
  ];
  return (
    <div className="mb-6">
      <div className="flex items-center gap-2">
        <Link to="/search" onClick={() => haptic()} className="flex h-14 min-w-0 flex-1 items-center gap-3 rounded-full bg-surface px-5 text-silver transition active:scale-[0.98]" style={{ boxShadow: 'var(--shadow)' }} aria-label="Search foods, recipes, ingredients" data-testid="home-search">
          <Search size={19} className="shrink-0" /><span className="truncate text-[16px]">Search foods, recipes and the app…</span>
        </Link>
        <Link to={join('/add', 'voice=1')} onClick={() => haptic()} className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-surface text-ink transition active:scale-95" style={{ boxShadow: 'var(--shadow)' }} aria-label="Say what you ate"><Mic size={21} /></Link>
      </div>
      <div className="mt-3 grid grid-cols-5 gap-1.5" role="group" aria-label="Shortcuts">
        {tiles.map((t) => (
          <Link key={t.label} to={t.to} onClick={() => haptic()} className="flex flex-col items-center gap-1.5 rounded-[22px] bg-surface px-1 py-3 text-center transition active:scale-95" style={{ boxShadow: 'var(--shadow)' }}>
            <span className={t.primary ? 'grid h-11 w-11 place-items-center rounded-full bg-primary text-on-primary' : 'grid h-11 w-11 place-items-center rounded-full bg-raised text-ink'}><t.icon size={20} /></span>
            <span className="text-[13px] font-semibold leading-tight">{t.label}</span>
          </Link>
        ))}
      </div>
      <div className="mt-3 rounded-[24px] bg-primary/[0.09] p-4" role="group" aria-label="Log your food" data-testid="home-log">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-surface text-accent" aria-hidden><Soup size={24} /></span>
          <div className="min-w-0"><p className="text-[17px] font-bold leading-tight">Log your food</p><p className="mt-0.5 text-[14px] text-silver">Add what you ate in seconds.</p></div>
        </div>
        <div className="mt-3 grid grid-cols-[1.15fr_1.15fr_0.8fr] gap-1.5 text-[13px] min-[380px]:gap-2 min-[380px]:text-[14px] font-semibold">
          <Link to={join('/add', 'voice=1')} onClick={() => haptic()} className="flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-primary px-2 text-on-primary transition active:scale-95"><Mic size={16} className="hidden shrink-0 min-[360px]:block" /> Voice log</Link>
          <Link to={`/add${dateQuery}`} onClick={() => haptic()} className="flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-surface px-2 transition active:scale-95"><Pencil size={15} className="hidden shrink-0 min-[360px]:block" /> Manual log</Link>
          <Link to={`/snap${dateQuery}`} onClick={() => haptic()} className="flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-surface px-2 transition active:scale-95"><ScanLine size={16} className="hidden shrink-0 min-[360px]:block" /> Scan</Link>
        </div>
      </div>
    </div>
  );
}
