import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, ListChecks, Plus, ShoppingBasket } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { periodText, purchased } from '@/lib/grocery';

/**
 * Grocery lists inside the Week Plan: the same saved lists as Grocery (one store, so a change in
 * either place shows in both). Lists whose dates overlap this week come first.
 */
export function WeekGrocery({ from, to }: { from: string; to: string }) {
  const nav = useNavigate();
  const lists = useStore((s) => s.groceryLists);
  const week = lists.filter((l) => l.from && l.to && l.from <= to && l.to >= from).sort((a, b) => b.updatedAt - a.updatedAt);
  const other = lists.filter((l) => l.status === 'active' && !week.includes(l)).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 2);
  const shown = [...week, ...other].slice(0, 4);
  return (
    <section className="card mt-4 p-4" data-testid="week-grocery">
      <div className="flex items-center gap-2">
        <ShoppingBasket size={18} className="text-accent" />
        <p className="flex-1 text-[17px] font-bold">Grocery lists</p>
        <Link to="/grocery" className="hit text-[13px] font-semibold text-accent">All lists</Link>
      </div>
      {shown.length === 0 ? <p className="mt-2 text-[13px] text-silver">No list for this week yet. Make one from these planned meals, or start your own.</p> : (
        <ul className="mt-2 divide-y divide-line">
          {shown.map((l) => (
            <li key={l.id}>
              <button onClick={() => nav(`/grocery?list=${l.id}`)} className="flex w-full items-center gap-3 py-2.5 text-left" data-testid="week-grocery-row">
                <ListChecks size={18} className="shrink-0 text-accent" />
                <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{l.name}</span><span className="block text-[13px] text-silver">{l.items.length} items · {purchased(l)} purchased{periodText(l) ? ` · ${periodText(l)}` : ''}{l.status !== 'active' ? ` · ${l.status}` : ''}</span></span>
                <ChevronRight size={16} className="text-dim" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button onClick={() => { const ex = lists.find((l) => l.source === 'planner' && l.from === from && l.to === to && l.status === 'active'); nav(ex ? `/grocery?list=${ex.id}` : `/grocery?plan=1&week=${from}`); }} className="btn-primary !h-11 text-[14px]" data-testid="week-grocery-make">This week’s list</button>
        <button onClick={() => nav(`/grocery?new=1&start=${from}`)} className="btn-ghost !h-11 text-[14px]" data-testid="week-grocery-new"><Plus size={16} /> New list</button>
      </div>
    </section>
  );
}
