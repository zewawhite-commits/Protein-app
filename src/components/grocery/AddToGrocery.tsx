import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, ListChecks, Plus } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { addToActiveList, periodText, type GroceryItem } from '@/lib/grocery';
import { Sheet } from '@/components/ui';
import { haptic, toast } from '@/components/fx';

/**
 * "Add to grocery list" from anywhere (food, recipe, coach): with no list yet a new one is made; with
 * saved lists the person picks which one (or a new list). Returns [add, sheet]: render the sheet.
 */
export function useAddToGrocery(): [(items: GroceryItem[], label: string, message?: (name: string) => string) => void, ReactNode] {
  const nav = useNavigate();
  const lists = useStore((s) => s.groceryLists);
  const [pending, setPending] = useState<{ items: GroceryItem[]; label: string; message?: (name: string) => string } | null>(null);
  const finish = (p: NonNullable<typeof pending>, id: string) => {
    const l = addToActiveList(useStore.getState(), p.items, p.label, id);
    haptic(); setPending(null);
    toast(p.message ? p.message(l.name) : `Added to “${l.name}”`, { action: { label: 'View', run: () => nav(`/grocery?list=${l.id}`) } });
  };
  const add = (items: GroceryItem[], label: string, message?: (name: string) => string) => {
    const active = useStore.getState().groceryLists.filter((l) => l.status === 'active');
    if (!active.length) finish({ items, label, message }, 'new');
    else setPending({ items, label, message });
  };
  const active = lists.filter((l) => l.status === 'active').sort((a, b) => b.updatedAt - a.updatedAt);
  const sheet = (
    <Sheet open={!!pending} onClose={() => setPending(null)} title="Add to which list?">
      <div className="space-y-2 px-5" data-testid="add-to-grocery">
        {active.map((l) => (
          <button key={l.id} onClick={() => pending && finish(pending, l.id)} className="flex w-full items-center gap-3 rounded-2xl bg-raised px-4 py-3 text-left" data-testid="add-to-list">
            <ListChecks size={18} className="shrink-0 text-accent" />
            <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{l.name}</span><span className="block text-[12px] text-silver">{l.items.length} items{periodText(l) ? ` · ${periodText(l)}` : ''}</span></span>
            <ChevronRight size={16} className="text-dim" />
          </button>
        ))}
        <button onClick={() => pending && finish(pending, 'new')} className="btn-ghost w-full !h-12 text-[15px]" data-testid="add-to-new"><Plus size={16} /> New list</button>
      </div>
    </Sheet>
  );
  return [add, sheet];
}
