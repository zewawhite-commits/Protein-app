import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Search, X } from 'lucide-react';
import { haptic } from '@/components/fx';
import { cx } from '@/components/ui';

export interface PickOption { value: string; /** Small words under the name; searching finds them too. */ sub?: string; /** Kinds of it, behind an arrow. */ parts?: PickOption[] }

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/**
 * Pick several from a long list: a search box that opens the list under it (square ticks = more than one),
 * and the picked ones as chips that come off with a tap.
 */
export function PickField({ label, placeholder, options, picked, onToggle, onAdd, testId }: {
  label: string; placeholder: string; options: PickOption[]; picked: string[]; onToggle: (v: string) => void; /** Lets people add their own words. */ onAdd?: (v: string) => void; testId?: string;
}) {
  const id = useId(), box = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [wide, setWide] = useState<string[]>([]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) { setOpen(false); setText(''); } };
    document.addEventListener('pointerdown', away);
    // Leaves room for the list above the phone's keyboard.
    box.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  const q = plain(text.trim());
  const hit = (o: PickOption) => !q || plain(o.value).includes(q) || plain(o.sub ?? '').includes(q);
  const rows = options.filter((o) => hit(o) || o.parts?.some(hit));
  const known = options.flatMap((o) => [o, ...(o.parts ?? [])]);
  const own = text.trim().replace(/\s+/g, ' ').slice(0, 30);
  const canAdd = !!onAdd && own.length > 1 && !known.some((o) => plain(o.value) === q) && !picked.some((p) => plain(p) === q) && !rows.length;
  const pick = (v: string) => { haptic(); onToggle(v); setText(''); };
  const add = () => { if (!canAdd) return; haptic(); onAdd!(own[0].toUpperCase() + own.slice(1)); setText(''); };

  const row = (o: PickOption, on: boolean, part?: boolean) => (
    <button type="button" role="option" aria-selected={on} onClick={() => pick(o.value)} data-testid={`${testId}-${o.value}`} className={cx('flex min-h-[52px] min-w-0 flex-1 items-center gap-3 py-2 text-left', part ? 'pl-11 pr-4' : 'pl-4 pr-2')}>
      <span className={cx('grid h-[22px] w-[22px] shrink-0 place-items-center rounded-[7px] border-2 transition-colors', on ? 'border-accent bg-accent text-white' : 'border-dim/50')}>{on && <Check size={14} strokeWidth={3.5} />}</span>
      <span className="min-w-0"><span className="block text-[16px] font-semibold">{o.value}</span>{o.sub && <span className="block text-[13px] leading-snug text-silver">{o.sub}</span>}</span>
    </button>
  );

  return (
    <div ref={box} className="scroll-mt-4" onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); setText(''); input.current?.blur(); } }}>
      <div className={cx('overflow-hidden rounded-[26px] border bg-surface transition-colors', open ? 'border-accent' : 'border-line')}>
        <div className="flex h-[54px] items-center">
          <Search size={20} className="ml-4 shrink-0 text-silver" aria-hidden />
          <input
            ref={input} role="combobox" aria-expanded={open} aria-controls={id} aria-label={label} placeholder={placeholder} value={text} autoComplete="off" autoCorrect="off" maxLength={30}
            onFocus={() => setOpen(true)} onChange={(e) => { setText(e.target.value); setOpen(true); }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (canAdd) add(); else if (q && rows.length) { const r = rows[0]; pick(hit(r) ? r.value : r.parts!.find(hit)!.value); } } }}
            className="h-full min-w-0 flex-1 bg-transparent px-3 text-[16px] font-medium outline-none placeholder:text-silver" data-testid={testId}
          />
          <button type="button" onClick={() => { setOpen((o) => !o); setText(''); }} aria-label={open ? 'Close the list' : 'Open the list'} className="grid h-full w-14 shrink-0 place-items-center"><ChevronDown size={20} className={cx('transition-transform', open && 'rotate-180')} /></button>
        </div>
        {open && (
          <div id={id} role="listbox" aria-multiselectable="true" aria-label={label} className="max-h-[272px] overflow-y-auto overscroll-contain border-t border-line">
            {rows.map((o) => {
              const all = picked.includes(o.value), some = !all && !!o.parts?.some((x) => picked.includes(x.value));
              const showParts = !!o.parts && (wide.includes(o.value) || some || (!!q && o.parts.some(hit)));
              return (
                <div key={o.value}>
                  <div className="flex items-stretch">
                    {row(o, all)}
                    {o.parts && <button type="button" aria-expanded={showParts} aria-label={`Kinds of ${o.value.toLowerCase()}`} onClick={() => { haptic(); setWide((w) => (w.includes(o.value) ? w.filter((x) => x !== o.value) : [...w, o.value])); }} className="grid w-14 shrink-0 place-items-center"><ChevronDown size={18} className={cx('text-silver transition-transform', showParts && 'rotate-180')} /></button>}
                  </div>
                  {showParts && o.parts!.map((x) => <div key={x.value} className="flex">{row(x, all || picked.includes(x.value), true)}</div>)}
                </div>
              );
            })}
            {canAdd && <button type="button" onClick={add} className="flex min-h-[52px] w-full items-center gap-3 px-4 text-left text-[16px] font-semibold text-accent"><Plus size={20} /> Add “{own}”</button>}
            {!rows.length && !canAdd && <p className="px-4 py-4 text-[15px] text-silver">No match</p>}
          </div>
        )}
      </div>
      {picked.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {picked.map((p) => <button type="button" key={p} onClick={() => pick(p)} aria-label={`Remove ${p}`} className="inline-flex h-11 items-center gap-2 rounded-full bg-accent/10 pl-4 pr-3 text-[15px] font-semibold text-accent transition active:scale-95">{p}<X size={16} strokeWidth={2.5} /></button>)}
        </div>
      )}
    </div>
  );
}
