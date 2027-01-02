import { energy } from '@/lib/show';
import { useEffect, useMemo, useState } from 'react';
import { splitName } from '@/lib/foods';
import { mealLabel } from '@/lib/meals';
import type { LogEntry } from '@/lib/types';
import { NumField } from './NumField';
import { Sheet, cx } from './ui';
import { haptic } from './fx';

/** The foods about to be copied, with the changes made here: some left out, some with another amount. */
export function useCopyEdit(list: LogEntry[] | undefined) {
  const [off, setOff] = useState<string[]>([]), [grams, setGrams] = useState<Record<string, number | undefined>>({});
  const key = list?.map((e) => e.id).join() ?? '';
  useEffect(() => { setOff([]); setGrams({}); }, [key]);
  const result = useMemo(() => edited(list ?? [], off, grams), [list, off, grams]);
  return { off, setOff, grams, setGrams, result };
}
/** A changed amount is kept in grams: "2 cups" would no longer be true. Left empty, the food keeps its amount. */
export const edited = (list: LogEntry[], off: string[], grams: Record<string, number | undefined>): LogEntry[] =>
  list.filter((e) => !off.includes(e.id)).map((e) => { const g = grams[e.id]; return g && g !== e.grams ? { ...e, grams: g, measure: undefined, plate: undefined } : e; });

export function CopyRows({ list, edit }: { list: LogEntry[]; edit: ReturnType<typeof useCopyEdit> }) {
  const meals = new Set(list.map((e) => e.meal)).size > 1;
  return (
    <ul className="divide-y divide-line" data-testid="copy-rows">
      {list.map((e) => {
        const on = !edit.off.includes(e.id), g = edit.grams[e.id] ?? e.grams, name = splitName(e.food.name).title;
        return (
          <li key={e.id} className="flex items-center gap-3 py-2">
            <button role="checkbox" aria-checked={on} aria-label={`Copy ${name}`} onClick={() => { haptic(); edit.setOff((o) => (on ? [...o, e.id] : o.filter((x) => x !== e.id))); }} className="grid h-11 w-8 shrink-0 place-items-center"><span className={cx('grid h-6 w-6 place-items-center rounded-md border-2 text-[14px] font-bold', on ? 'border-accent bg-accent text-white' : 'border-line')}>{on ? '✓' : ''}</span></button>
            <span className={cx('min-w-0 flex-1', !on && 'opacity-50')}><span className="block truncate text-[15px] font-semibold">{name}</span><span className="num block text-[13px] text-silver">{[meals && mealLabel(e.meal), e.food.per100.kcal != null && energy((e.food.per100.kcal * g) / 100)].filter(Boolean).join(' · ')}</span></span>
            <span className="relative shrink-0"><NumField value={g} onValue={(v) => edit.setGrams((s) => ({ ...s, [e.id]: v }))} disabled={!on} className="field !h-11 !w-24 !pr-7 text-right" aria-label={`Grams of ${name}`} /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-silver">g</span></span>
          </li>
        );
      })}
    </ul>
  );
}

/** Look over what's being copied and change it first. */
export function CopyEditSheet({ list, title, cta, onClose, onCopy }: { list: LogEntry[] | null; title: string; cta: string; onClose: () => void; onCopy: (list: LogEntry[]) => void }) {
  const edit = useCopyEdit(list ?? undefined), n = edit.result.length;
  return (
    <Sheet open={!!list} onClose={onClose} title={title}>
      {list && <div data-testid="copy-edit"><CopyRows list={list} edit={edit} />
        <button disabled={!n} onClick={() => { haptic([10, 30, 10]); onCopy(edit.result); onClose(); }} className="btn-primary mt-4 w-full" data-testid="copy-edit-confirm">{n ? `${cta} · ${n} food${n === 1 ? '' : 's'}` : 'Tick at least one food'}</button></div>}
    </Sheet>
  );
}
