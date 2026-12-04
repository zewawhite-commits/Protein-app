import { Link } from 'react-router-dom';
import { ChevronRight, ShoppingBasket } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { outstanding } from '@/lib/grocery';

/** Home: the Grocery List shortcut. Opens the active shopping list (items still to buy), or Grocery lists. */
export function GroceryShortcut() {
  const list = useStore((s) => s.groceryLists.find((l) => l.status === 'active' && outstanding(l) > 0));
  if (!list) {
    return (
      <Link to="/grocery" className="card mb-3 flex items-center gap-3 px-4 py-3" data-testid="home-grocery">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-accent/12 text-accent"><ShoppingBasket size={18} /></span>
        <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">Grocery lists</span><span className="block text-[13px] text-silver">Make a list by hand, from your Week Plan or with AI</span></span>
        <ChevronRight size={18} className="text-dim" />
      </Link>
    );
  }
  const left = outstanding(list);
  return (
    <Link to={`/grocery?list=${list.id}`} className="card mb-3 flex items-center gap-3 px-4 py-3" data-testid="home-grocery">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-accent/12 text-accent"><ShoppingBasket size={18} /></span>
      <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{list.name}</span><span className="block text-[13px] text-silver">{left} item{left === 1 ? '' : 's'} to buy</span></span>
      <ChevronRight size={18} className="text-dim" />
    </Link>
  );
}
