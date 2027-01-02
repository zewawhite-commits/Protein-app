import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, X } from 'lucide-react';
import type { PrepState } from '@/lib/types';
import { STATE_LABEL } from '@/lib/foods';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

/** Circular progress ring. `value` 0..1 (overshoot is clamped). */
export function Ring({
  value,
  size = 120,
  stroke = 10,
  color = 'accent',
  track = 'line',
  dashed,
  children,
  className,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: 'accent' | 'ink' | 'silver' | 'carbs' | 'fat' | 'warn';
  track?: 'line' | 'raised';
  dashed?: boolean;
  children?: ReactNode;
  className?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className={cx('relative grid shrink-0 place-items-center', className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90 overflow-visible" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`rgb(var(--${track}))`}
          strokeWidth={dashed ? Math.max(1.5, stroke / 2.5) : stroke}
          strokeDasharray={dashed ? '2 4' : undefined}
        />
        {v > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={`rgb(var(--${color}))`}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - v)}
            style={{ transition: 'stroke-dashoffset .7s cubic-bezier(.2,.8,.2,1)' }}
          />
        )}
      </svg>
      {children && <div className="absolute inset-0 grid place-items-center">{children}</div>}
    </div>
  );
}

/** Open sheets, newest last: Escape closes only the top one when sheets are stacked. */
const sheetStack: object[] = [];

export function Sheet({ open, onClose, children, title, action }: { open: boolean; onClose: () => void; children: ReactNode; title?: string; action?: ReactNode }) {
  const close = useRef(onClose);
  const panel = useRef<HTMLDivElement>(null);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const me = {};
    sheetStack.push(me);
    // Screen readers and keyboards start inside the sheet, stay in it, and go back to the button that opened it.
    const from = document.activeElement as HTMLElement | null;
    if (panel.current && !panel.current.contains(from)) panel.current.focus({ preventScroll: true });
    const onTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || sheetStack[sheetStack.length - 1] !== me || !panel.current) return;
      const all = [...panel.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]')].filter((x) => x.offsetParent);
      if (!all.length) return;
      const at = document.activeElement, first = all[0], last = all[all.length - 1];
      if (!panel.current.contains(at) || (e.shiftKey && (at === first || at === panel.current))) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onTab);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && sheetStack[sheetStack.length - 1] === me && close.current();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('keydown', onTab);
      // (not to a text box: that would pop the phone's keyboard up again)
      if (from?.isConnected && from !== document.body && !/^(INPUT|TEXTAREA|SELECT)$/.test(from.tagName)) from.focus({ preventScroll: true });
      sheetStack.splice(sheetStack.indexOf(me), 1);
      document.body.style.overflow = sheetStack.length ? 'hidden' : prev;
    };
  }, [open]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="Close" tabIndex={-1} className="absolute inset-0 animate-fade bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div
        ref={panel} tabIndex={-1}
        className="relative max-h-[94dvh] outline-none w-full max-w-lg animate-sheet-up overflow-y-auto rounded-t-[24px] bg-bg no-scrollbar"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1.25rem)' }}
      >
        <div className="sticky top-0 z-10 bg-bg/90 px-5 pb-3 pt-2.5 backdrop-blur-xl">
          <div className="mx-auto h-1 w-9 rounded-full bg-line" />
          <div className="mt-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
            {action && <span className="ml-auto mr-3">{action}</span>}
            <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-raised text-ink" aria-label="Close">
              <X size={18} strokeWidth={2.4} />
            </button>
          </div>
        </div>
        <div className="px-5 pb-2">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function StateBadge({ state, className }: { state: PrepState; className?: string }) {
  if (state === 'na') return null;
  return (
    <span
      className={cx(
        'inline-flex h-5 items-center rounded-full bg-raised px-2 text-[12px] font-semibold text-silver',
        className,
      )}
    >
      {STATE_LABEL[state]}
    </span>
  );
}

export function PageHeader({ title, right, sub }: { title: string; right?: ReactNode; sub?: ReactNode }) {
  return (
    <header className="pt-safe pb-5">
      <div className="flex items-center justify-between gap-4">
        <h1 className="tab-title">{title}</h1>
        {right}
      </div>
      {sub && <div className="mt-2 text-sm font-medium text-silver">{sub}</div>}
    </header>
  );
}

export function Segmented<T extends string>({ value, options, onChange, full }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; full?: boolean }) {
  return (
    <div className={cx('inline-flex rounded-full bg-raised p-1', full && 'flex w-full', full && 'overflow-x-auto no-scrollbar')}>
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'rounded-full font-semibold leading-tight transition', !(full && options.length > 4) && 'text-sm',
            full && options.length > 4 ? 'min-h-9 min-w-fit flex-1 whitespace-nowrap px-1 py-1 text-[13px] min-[370px]:px-2 min-[370px]:text-sm' : full ? 'min-h-9 min-w-min flex-1 px-1.5 py-1' : 'h-9 whitespace-nowrap px-4',
            value === o.value ? 'bg-pick text-ink shadow-[0_1px_2px_rgb(0_0_0/0.10)]' : 'text-silver',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Sub-headings at the top of a long page: one part shows at a time. */
export function SubTabs<T extends string>({ value, options, onChange, label, testId }: { value: T; options: { value: T; label: string; count?: number }[]; onChange: (v: T) => void; label: string; testId?: string }) {
  return (
    <div role="tablist" aria-label={label} className="no-scrollbar -mx-5 flex gap-6 overflow-x-auto border-b border-line px-5" data-testid={testId}>
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)} className={cx('-mb-px flex h-12 shrink-0 items-center gap-1.5 border-b-2 text-[15px] font-semibold transition', value === o.value ? 'border-accent text-ink' : 'border-transparent text-silver')} data-testid={`tab-${o.value}`}>
          {o.label}{!!o.count && <span className="num grid h-5 min-w-5 place-items-center rounded-full bg-raised px-1.5 text-[12px] font-bold">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Empty({ icon, title, body, action }: { icon: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-10 text-center">
      <div className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-raised text-ink">{icon}</div>
      <p className="font-semibold">{title}</p>
      {body && <p className="mt-1 max-w-[16rem] text-sm text-silver">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** A section that stays out of the way until it's wanted: its title is always visible, its contents open on tap. */
/** "Couldn't load" with a button that really tries again. */
export function LoadError({ what, onRetry, className }: { what: string; onRetry: () => void; className?: string }) {
  return <p role="alert" className={cx('text-sm text-silver', className)}>Couldn’t load {what}. <button onClick={onRetry} className="hit font-semibold text-accent" data-testid="try-again">Try again</button></p>;
}

export function Fold({ title, children, open: start = false, testId }: { title: string; children: ReactNode; open?: boolean; testId?: string }) {
  const [open, setOpen] = useState(start);
  useEffect(() => { if (start) setOpen(true); }, [start]);
  return (
    <section data-testid={testId}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="card flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-left">
        <span className="section-title">{title}</span>
        <ChevronDown size={19} className={cx('shrink-0 text-silver transition', open && 'rotate-180')} />
      </button>
      {open && <div className="mt-3 space-y-4">{children}</div>}
    </section>
  );
}

export function Pill({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-[14px] font-semibold', className)} style={{ boxShadow: 'var(--shadow)' }}>
      {children}
    </span>
  );
}

export const fmt = (n: number | null | undefined, digits = 0) =>
  n == null ? '—' : n.toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: 0 });

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={cx('relative h-8 w-[52px] rounded-full transition', on ? 'bg-accent' : 'bg-line')}>
      <span className={cx('absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all', on ? 'left-[24px]' : 'left-1')} />
    </button>
  );
}
