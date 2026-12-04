import { useMemo, useState } from 'react';
import { ArchiveRestore, RotateCcw } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { emptyTrash, trashList } from '@/lib/trash';
import { relativeDay } from '@/lib/dates';
import { splitName } from '@/lib/foods';
import { Sheet, fmt } from './ui';
import { haptic, toast } from './fx';

const mealName = (m: string) => m.charAt(0).toUpperCase() + m.slice(1);

/** Diary button + sheet: food deleted in the last 30 days, each one restorable to its day and meal. */
export function RecentlyDeleted() {
  const [open, setOpen] = useState(false);
  const [tick, setTick] = useState(0);
  const entries = useStore((s) => s.entries);
  const list = useMemo(() => {
    const live = new Set(entries.map((e) => e.id));
    return trashList().filter((t) => !live.has(t.entry.id)).sort((a, b) => b.at - a.at);
    // tick re-reads storage after a restore
  }, [entries, tick, open]); // eslint-disable-line react-hooks/exhaustive-deps

  function restore(i: number) {
    const t = list[i];
    haptic();
    useStore.getState().restoreEntry(t.entry);
    setTick((x) => x + 1);
    toast(`Restored ${splitName(t.entry.food.name).title} to ${mealName(t.entry.meal)}, ${relativeDay(t.entry.date)}`);
  }

  return (
    <>
      <button onClick={() => { haptic(); setOpen(true); }} aria-label="Recently deleted" title="Recently deleted" className="grid h-8 w-8 place-items-center rounded-full bg-raised" data-testid="recently-deleted"><ArchiveRestore size={15} /></button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Recently deleted">
        <p className="text-sm text-silver">Food you deleted in the last 30 days. Restore puts it back on the same day and meal.</p>
        {list.length === 0 ? (
          <div className="mt-4 rounded-[22px] bg-surface px-5 py-8 text-center" style={{ boxShadow: 'var(--shadow)' }}>
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-accent/10 text-accent"><ArchiveRestore size={22} /></span>
            <p className="mt-3 text-[15px] font-semibold">Nothing deleted recently</p>
            <p className="mt-1 text-sm text-silver">If you remove food by mistake, you’ll find it here.</p>
          </div>
        ) : (
          <>
            <ul className="mt-4 divide-y divide-line overflow-hidden rounded-[22px] bg-surface" style={{ boxShadow: 'var(--shadow)' }} data-testid="trash-list">
              {list.map((t, i) => (
                <li key={t.entry.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{splitName(t.entry.food.name).title}</p>
                    <p className="text-sm text-silver">{fmt(t.entry.grams)} g · {mealName(t.entry.meal)}, {relativeDay(t.entry.date)}{t.entry.planned ? ' · planned' : ''}</p>
                  </div>
                  <button onClick={() => restore(i)} className="chip !h-9 shrink-0 !px-3 text-[13px]" data-testid="trash-restore"><RotateCcw size={14} /> Restore</button>
                </li>
              ))}
            </ul>
            <button onClick={() => { if (!confirm('Empty Recently deleted? These foods can’t be restored after this.')) return; emptyTrash(); setTick((x) => x + 1); }} className="mt-4 w-full pb-1 text-center text-sm font-semibold text-warn">Empty Recently deleted</button>
          </>
        )}
      </Sheet>
    </>
  );
}
