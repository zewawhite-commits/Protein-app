import { useEffect, useState } from 'react';
import { BARS, PLATES, platesFor } from '@/lib/barPlates';
import { useStore } from '@/store/useStore';
import { useUnits } from '@/lib/useUnits';
import { haptic } from './fx';
import { NumField } from './NumField';
import { Sheet, cx, fmt } from './ui';

/** Barbell plate calculator: the weight on the bar → the plates for each side. */
export function PlateSheet({ open, onClose, kg, ez }: { open: boolean; onClose: () => void; /** The set's weight, stored in kg. */ kg?: number; ez?: boolean }) {
  const { lb, w: unit, load } = useUnits(), u = lb ? 'lb' : 'kg';
  const gym = useStore((s) => s.settings.gym), update = useStore((s) => s.updateSettings);
  const own = gym?.[u]?.plates ?? [...PLATES[u]], bar = ez ? (lb ? 25 : 10) : gym?.[u]?.bar ?? BARS[u][0];
  const [barNow, setBarNow] = useState(bar);
  const [target, setTarget] = useState<number | undefined>();
  useEffect(() => { if (open) { setBarNow(bar); setTarget(load(kg) ?? (lb ? 135 : 60)); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = platesFor(target ?? 0, barNow, u, own);
  const keep = (patch: { bar?: number; plates?: number[] }) => update({ gym: { ...gym, [u]: { bar: gym?.[u]?.bar ?? BARS[u][0], plates: own, ...patch } } });
  const count = new Map<number, number>();
  for (const p of r.side) count.set(p, (count.get(p) ?? 0) + 1);
  const big = PLATES[u][0];
  return (
    <Sheet open={open} onClose={onClose} title="Plates">
      <div data-testid="plates">
        <label className="block"><span className="text-[14px] text-silver">Total weight ({unit})</span><NumField autoFocus value={target} onValue={(v) => setTarget(v || undefined)} aria-label={`Total weight in ${unit}`} className="field num mt-1 text-[22px] font-bold" /></label>
        <div className="mt-5 flex h-28 items-center justify-center" aria-hidden="true">
          <span className="h-2 w-10 rounded-l bg-silver/50" /><span className="h-7 w-1.5 rounded bg-silver" />
          {r.side.map((p, i) => <span key={i} className={cx('ml-1 grid place-items-center rounded-md bg-accent text-[11px] font-bold text-white', p < (lb ? 10 : 5) ? 'w-3' : 'w-6')} style={{ height: `${34 + Math.sqrt(p / big) * 74}px` }}>{p >= (lb ? 10 : 5) ? p : ''}</span>)}
          <span className="h-2 w-12 rounded-r bg-silver/50" />
        </div>
        {target != null && target < barNow
          ? <p className="text-center text-[15px]" role="status">That’s less than the {barNow} {unit} bar.</p>
          : <p className="text-center text-[17px] font-bold" role="status" data-testid="plates-side">{r.side.length ? `Each side: ${[...count].map(([p, n]) => `${n > 1 ? `${n} × ` : ''}${p}`).join(' + ')} ${unit}` : 'Just the bar'}</p>}
        {r.short > 0 && target != null && target >= barNow && <p className="mt-1 text-center text-[14px] text-warn">This makes {fmt(r.total, 2)} {unit}, {fmt(r.short, 2)} {unit} under.</p>}
        <p className="mt-5 text-[14px] text-silver">Bar ({unit})</p>
        <div className="mt-2 grid grid-cols-4 gap-2">{BARS[u].map((b) => <button key={b} onClick={() => { haptic(); setBarNow(b); if (!ez) keep({ bar: b }); }} aria-pressed={barNow === b} className={cx('chip !h-11 justify-center', barNow === b && 'chip-on')}>{b}</button>)}</div>
        <p className="mt-4 text-[14px] text-silver">Plates your gym has</p>
        <div className="mt-2 flex flex-wrap gap-2">{PLATES[u].map((p) => { const on = own.includes(p); return <button key={p} onClick={() => { haptic(); const next = on ? own.filter((x) => x !== p) : [...own, p]; if (next.length) keep({ plates: next }); }} aria-pressed={on} className={cx('chip !h-11 !px-4', on && 'chip-on')}>{p}</button>; })}</div>
      </div>
    </Sheet>
  );
}
