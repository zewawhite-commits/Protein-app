import { useRef, useState, type ReactNode } from 'react';
import { EyeOff, Trash2, X } from 'lucide-react';
import { haptic } from './fx';
import { cx } from './ui';

/**
 * Swipe a row or card sideways (either direction) past the threshold to remove it.
 * While dragging, a backdrop shows what will happen ("Delete" or "Hide").
 *
 * - `id`: hide it for good under this key (e.g. `plan-due-2026-12-04` hides it for that day).
 * - `onSwipe`: called after the row slides away (delete an entry, dismiss a notification…).
 * - `close`: also show a small × button for people who don't swipe.
 */
export function SwipeAway({ id, onSwipe, children, action = 'hide', close = false, className, testId = 'swipe-away' }: {
  id?: string;
  onSwipe?: () => void;
  children: ReactNode;
  action?: 'hide' | 'delete';
  close?: boolean;
  className?: string;
  testId?: string;
}) {
  const key = id ? `nutivili-hide-${id}` : null;
  const [hidden, setHidden] = useState(() => { if (!key) return false; try { return localStorage.getItem(key) === '1'; } catch { return false; } });
  const [dx, setDx] = useState(0);
  const [leaving, setLeaving] = useState(0);
  const start = useRef<{ x: number; y: number; on: boolean } | null>(null);
  const finish = (dir: number) => {
    haptic(12);
    setLeaving(dir || 1);
    window.setTimeout(() => {
      if (key) { try { localStorage.setItem(key, '1'); } catch { /* storage blocked */ } setHidden(true); }
      onSwipe?.();
      setLeaving(0); setDx(0);
    }, 220);
  };
  if (hidden) return null;
  const x = leaving ? leaving * 520 : dx;
  const armed = Math.abs(dx) > 90;
  const Icon = action === 'delete' ? Trash2 : EyeOff;
  const label = action === 'delete' ? 'Delete' : 'Hide';
  return (
    <div className={cx('relative overflow-hidden', !/\brounded/.test(className ?? '') && 'rounded-[22px]', className)} data-testid={testId}>
      {/* What the swipe will do, revealed behind the row. */}
      {(dx !== 0 || leaving !== 0) && (
        <div aria-hidden className={cx('absolute inset-0 flex items-center px-5 text-[14px] font-bold transition-colors', dx >= 0 ? 'justify-start' : 'justify-end', action === 'delete' ? (armed || leaving ? 'bg-warn text-white' : 'bg-warn/20 text-warn') : (armed || leaving ? 'bg-accent text-on-primary' : 'bg-accent/15 text-accent'))}>
          <span className="flex items-center gap-2"><Icon size={18} /> {label}</span>
        </div>
      )}
      <div
        className="relative touch-pan-y"
        style={{ transform: `translateX(${x}px)`, transition: start.current?.on ? 'none' : 'transform .22s ease' }}
        onPointerDown={(e) => { start.current = { x: e.clientX, y: e.clientY, on: false }; }}
        onDragStart={(e) => e.preventDefault()}
        onPointerMove={(e) => {
          const s0 = start.current; if (!s0) return;
          const mx = e.clientX - s0.x, my = e.clientY - s0.y;
          if (!s0.on && Math.abs(mx) > 10 && Math.abs(mx) > Math.abs(my)) { s0.on = true; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not supported */ } }
          if (s0.on) {
            if ((Math.abs(mx) > 90) !== armed) haptic(6);
            setDx(mx);
          }
        }}
        onPointerUp={() => { const s0 = start.current; start.current = null; if (s0?.on && armed) { finish(Math.sign(dx)); return; } setDx(0); }}
        onPointerCancel={() => { start.current = null; setDx(0); }}
        onClickCapture={(e) => { if (Math.abs(dx) > 5) { e.preventDefault(); e.stopPropagation(); setDx(0); } }}
      >
        {children}
        {close && (
          <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); finish(1); }} className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full text-dim" aria-label={action === 'delete' ? 'Delete' : 'Hide this card'} data-testid="swipe-hide"><X size={16} /></button>
        )}
      </div>
    </div>
  );
}
