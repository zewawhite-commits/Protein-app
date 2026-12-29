import { Link } from 'react-router-dom';
import { BookOpen, Camera, ChefHat, Dumbbell, Mic, Pencil, Search, ShoppingBasket } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { outstanding } from '@/lib/grocery';
import { haptic } from './fx';

/**
 * Home's one place to log food: the search bar with Voice log, Manual log and Scan food inside the
 * same card, then shortcuts to the other everyday screens. Nothing here is repeated further down.
 */
export function QuickActions({ dateQuery = '' }: { dateQuery?: string }) {
  const list = useStore((s) => s.groceryLists.find((l) => l.status === 'active' && outstanding(l) > 0));
  const left = list ? outstanding(list) : 0;
  const log = [
    { to: `/add${dateQuery ? `${dateQuery}&` : '?'}voice=1`, icon: Mic, label: 'Voice log', primary: true },
    { to: `/add${dateQuery}`, icon: Pencil, label: 'Manual log' },
    { to: `/snap${dateQuery}`, icon: Camera, label: 'Scan food' },
  ];
  const shortcuts = [
    { to: '/history', icon: BookOpen, label: 'Diary' },
    { to: '/recipes', icon: ChefHat, label: 'Recipes' },
    // Straight to the list you're shopping from, when there is one.
    { to: list ? `/grocery?list=${list.id}` : '/grocery', icon: ShoppingBasket, label: 'Grocery', count: left },
    { to: '/train', icon: Dumbbell, label: 'Exercises' },
  ];
  return (
    <div>
      <div className="card p-2" role="group" aria-label="Log food" data-testid="home-log">
        <Link to="/search" onClick={() => haptic()} className="flex h-12 items-center gap-3 rounded-2xl bg-raised px-4 text-silver transition active:scale-[0.99]" aria-label="Search foods, recipes, ingredients" data-testid="home-search">
          <Search size={19} className="shrink-0" /><span className="truncate text-base">Search any food or dish</span>
        </Link>
        <div className="mt-2 grid grid-cols-3 gap-2 text-sm font-semibold">
          {log.map((t) => (
            <Link key={t.label} to={t.to} onClick={() => haptic()} className={`flex h-12 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl px-1 transition active:scale-95 ${t.primary ? 'bg-primary text-on-primary' : 'bg-raised'}`}>
              <t.icon size={17} className="hidden shrink-0 min-[350px]:block" /> {t.label}
            </Link>
          ))}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-4 gap-2" role="group" aria-label="Shortcuts">
        {shortcuts.map((t) => (
          <Link key={t.label} to={t.to} onClick={() => haptic()} className="flex flex-col items-center gap-1.5 rounded-2xl py-1.5 text-center transition active:scale-95" data-testid={`shortcut-${t.label.toLowerCase()}`} aria-label={t.count ? `${t.label}, ${t.count} to buy` : t.label}>
            <span className="relative grid h-12 w-12 place-items-center rounded-full bg-surface text-ink" style={{ boxShadow: 'var(--shadow)' }}>
              <t.icon size={20} />
              {!!t.count && <span className="num absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-bold text-on-primary">{t.count}</span>}
            </span>
            <span className="text-[13px] font-semibold leading-tight">{t.label}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
