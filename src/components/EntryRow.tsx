import { energyNum, energyUnit } from '@/lib/show';
import type { LogEntry } from '@/lib/types';
import { nutrientsFor } from '@/lib/nutrition';
import { splitName } from '@/lib/foods';
import { measureText } from '@/lib/units';
import { useFoodLookup } from '@/lib/hooks';
import { FoodVisual } from './FoodIcon';
import { packCode } from '@/lib/packPhotos';
import { Check, Trash2 } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { StateBadge, cx, fmt } from './ui';
import { haptic, toast } from './fx';

export function EntryRow({ entry, onClick, deletable = true, compact, selected, onSelect }: { entry: LogEntry; onClick?: () => void; deletable?: boolean; compact?: boolean; selected?: boolean; onSelect?: () => void }) {
  const lookup = useFoodLookup();
  const n = nutrientsFor(entry.food.per100, entry.grams);
  const { title } = splitName(entry.food.name);
  // Delete straight from the list (with Undo), so nobody has to open the food to remove it.
  function remove() {
    haptic();
    useStore.getState().removeEntry(entry.id, { keepPhoto: true });
    toast(`Removed ${title}`, { action: { label: 'Undo', run: () => useStore.setState((s) => ({ entries: [...s.entries, entry], deleted: Object.fromEntries(Object.entries(s.deleted).filter(([k]) => k !== entry.id)) })) } });
  }
  return (
    <div className="flex items-center" data-testid="entry-row">
    {onSelect && <button onClick={() => { haptic(); onSelect(); }} role="checkbox" aria-checked={!!selected} aria-label={`Select ${title}`} className={cx('ml-2 grid h-7 w-7 shrink-0 place-items-center rounded-full border-2', selected ? 'border-accent bg-primary text-on-primary' : 'border-line')}>{selected && <Check size={15} strokeWidth={3} />}</button>}
    <button onClick={onSelect ?? onClick} className={cx('flex min-w-0 flex-1 items-center text-left transition active:scale-[.99] active:bg-raised/60', compact ? 'gap-3 rounded-2xl px-3 py-2' : 'gap-3 rounded-3xl py-3 pl-1 pr-1', entry.planned && 'opacity-60')}>
      <FoodVisual name={entry.food.name} category={lookup(entry.foodId)?.category} photoId={entry.photoId} barcode={packCode(entry.food)} fdcId={entry.food.fdcId} size={compact ? 36 : 48} />
      <div className="min-w-0 flex-1">
        <p className={cx('font-bold leading-snug', compact ? 'truncate text-[15px]' : 'line-clamp-2 text-[16px]')}>{title}</p>
        <p className="num mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-silver">
          <StateBadge state={entry.food.state} className="shrink-0" />
          <span className="whitespace-nowrap">{measureText(entry) ? `${measureText(entry)} · ` : ''}{fmt(entry.grams)} g</span>
          {entry.time && <span className="whitespace-nowrap">{entry.time}</span>}
          {entry.planned && <span className="whitespace-nowrap rounded-full bg-accent/10 px-1.5 text-[12px] font-semibold leading-4 text-accent" title="Not counted yet">{entry.skipped ? 'skipped' : entry.cooked ? 'cooked · tap when eaten' : 'planned · tap when eaten'}</span>}
          {!entry.planned && entry.planGrams != null && <span className="whitespace-nowrap rounded-full bg-raised px-1.5 text-[12px] font-semibold leading-4" title={`Planned ${Math.round(entry.planGrams)} g`}>{entry.grams < entry.planGrams - 1 ? 'partly eaten' : 'eaten from plan'}</span>}
          {entry.note?.startsWith('Portion estimated') && <span className="whitespace-nowrap rounded-full border border-dashed border-silver/60 px-1.5 text-[12px] font-semibold leading-4" title="The AI guessed this weight from the photo. Tap to set the real weight.">estimated</span>}
          <span className="min-[360px]:whitespace-nowrap"><span className="text-accent">{fmt(n.protein, n.protein < 10 ? 1 : 0)}g protein</span>{n.carbs != null && <> · {fmt(n.carbs)}g carbs</>}{n.fat != null && <> · {fmt(n.fat)}g fat</>}</span>
        </p>
      </div>
      <p className={cx('num shrink-0 self-start font-bold leading-snug', compact ? 'text-[15px]' : 'text-[17px]')}>{n.kcal == null ? '—' : fmt(energyNum(n.kcal))}<span className="ml-0.5 text-[13px] font-medium text-silver"> {energyUnit()}</span></p>
    </button>
    {deletable && !onSelect && <button onClick={remove} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-dim transition active:bg-raised active:text-danger" aria-label={`Delete ${title}`}><Trash2 size={17} /></button>}
    </div>
  );
}
