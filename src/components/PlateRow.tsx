import { energyNum, energyUnit } from '@/lib/show';
import { useState, type ReactNode } from 'react';
import { ChevronDown, Layers, Pencil, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { sumEntries } from '@/lib/nutrition';
import { splitName } from '@/lib/foods';
import type { LogEntry, PlateRef } from '@/lib/types';
import { useStore } from '@/store/useStore';
import { haptic, toast } from './fx';
import { cx, fmt } from './ui';

/** Take a whole plate away, with Undo. */
export function removePlate(plate: PlateRef, entries: LogEntry[]) {
  haptic();
  const ids = new Set(entries.map((e) => e.id));
  for (const e of entries) useStore.getState().removeEntry(e.id, { keepPhoto: true });
  toast(`Removed ${plate.name}`, { action: { label: 'Undo', run: () => useStore.setState((s) => ({ entries: [...s.entries, ...entries], deleted: Object.fromEntries(Object.entries(s.deleted).filter(([k]) => !ids.has(k))) })) } });
}

/** A plate in the diary: one meal with its total, opening to its parts. */
export function PlateRow({ plate, entries, compact, open: forced, children }: { plate: PlateRef; entries: LogEntry[]; compact?: boolean; open?: boolean; children: ReactNode }) {
  const [opened, setOpened] = useState(false);
  const open = forced || opened;
  const t = sumEntries(entries.map((e) => ({ ...e, planned: false })));
  const first = entries[0];
  return (
    <div data-testid="plate-row" className={cx('rounded-3xl', open && 'bg-raised/40')}>
      <div className="flex items-center">
        <button onClick={() => { haptic(); setOpened((x) => !x); }} aria-expanded={open} className={cx('flex min-w-0 flex-1 items-center gap-3 text-left', compact ? 'px-3 py-2' : 'p-3.5')}>
          <span className={cx('grid shrink-0 place-items-center rounded-full bg-accent/12 text-accent', compact ? 'h-9 w-9' : 'h-14 w-14')}><Layers size={compact ? 16 : 22} /></span>
          <span className="min-w-0 flex-1">
            <span className={cx('block font-bold leading-snug', compact ? 'truncate text-[15px]' : 'line-clamp-2 text-[17px]')}>{plate.name}</span>
            <span className="line-clamp-2 block text-[13px] text-silver">{entries.map((e) => splitName(e.food.name).title).join(', ')}</span>
            <span className="num mt-0.5 flex items-center gap-1 text-[13px] font-medium text-accent">{fmt(t.protein)}g protein <ChevronDown size={14} className={cx('text-dim transition', open && 'rotate-180')} /></span>
          </span>
          <span className="text-right"><span className={cx('num block font-bold leading-none', compact ? 'text-[15px]' : 'text-lg')}>{fmt(energyNum(t.kcal))}</span><span className="mt-1 block text-[13px] font-semibold text-dim">{energyUnit()}</span></span>
        </button>
        <button onClick={() => removePlate(plate, entries)} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-dim transition active:bg-raised active:text-danger" aria-label={`Delete ${plate.name}`}><Trash2 size={17} /></button>
      </div>
      {open && (
        <div className="pb-2 pl-3">
          {children}
          <Link to={`/meal?edit=${plate.id}&date=${first.date}&meal=${first.meal}${first.planned ? '&plan=1' : ''}`} className="chip ml-3 mt-1 !h-10 text-[14px]" data-testid="plate-edit"><Pencil size={14} /> Change this plate</Link>
        </div>
      )}
    </div>
  );
}
