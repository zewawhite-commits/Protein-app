import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import { BackButton } from '@/components/BackHeader';
import { goBack } from '@/lib/back';
import { cx } from '@/components/ui';
import { haptic } from '@/components/fx';

/** Outlined pill button, as on the grocery screens ("Choose a Week Plan", "View my list"). */
export const outline = 'btn border-2 border-line bg-transparent text-ink';

export type GroceryTab = 'lists' | 'new' | 'manual' | 'ai' | 'plan';
/** The three ways to make a list, in one switch. */
const MODES: [string, string, GroceryTab][] = [
  ['Manual', '/grocery?add=1', 'manual'],
  ['AI assisted', '/grocery?ai=1', 'ai'],
  ['Week Plan', '/grocery?plan=1', 'plan'],
];

/**
 * Every grocery screen: the same back button and title as the rest of the app, a switch between the three ways to make a
 * list (Manual, AI assisted, Week Plan) while making one. All of them use the same saved lists. `action` is the screen's main button: it stays
 * at the bottom, and the space it takes is measured, so nothing can end up hidden behind it.
 */
export function GroceryShell({ title, tab, children, testId, hero = true, action, right }: { right?: ReactNode; title: string; tab: GroceryTab; children: ReactNode; testId: string; hero?: boolean; action?: ReactNode }) {
  const nav = useNavigate();
  const dock = useRef<HTMLDivElement>(null);
  const [dockH, setDockH] = useState(0);
  const docked = !!action;
  useLayoutEffect(() => {
    const el = dock.current;
    if (!el) { setDockH(0); return; }
    const measure = () => setDockH(Math.ceil(el.getBoundingClientRect().height));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [docked]);
  // A field scrolled into view (keyboard, Tab) stops above the bar too.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.style.scrollPaddingBottom = `${dockH + 16}px`;
    return () => { root.style.scrollPaddingBottom = ''; };
  }, [dockH]);
  const go = (to: string) => { haptic(); nav(to); };
  return (
    <div className="mx-auto max-w-lg animate-fade-up" style={{ paddingBottom: dockH + 32 }} data-testid={testId}>
      <div className="px-5">
        <header className="pt-safe flex items-center gap-3 pb-4">
          <BackButton onClick={() => (tab === 'lists' ? goBack(nav, '/') : nav('/grocery'))} />
          <h1 className="page-title min-w-0 flex-1 truncate" data-testid="grocery-title">{title}</h1>
          {right}
        </header>
        {hero && MODES.some((m) => m[2] === tab) && (
          <div className="mb-5" data-testid="grocery-modes">
            <div className="grid grid-cols-3 gap-1 rounded-full bg-surface p-1" style={{ boxShadow: 'var(--shadow)' }} role="group" aria-label="How to make the list">
              {MODES.map(([t, to, k]) => <button key={k} onClick={() => tab !== k && go(to)} aria-pressed={tab === k} className={cx('h-11 rounded-full text-[14px] font-semibold', tab === k ? 'bg-primary text-on-primary' : 'text-silver')} data-testid={`hero-${k}`}>{t}</button>)}
            </div>
          </div>
        )}
        {children}
      </div>
      {action && (
        <div ref={dock} className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-lg border-t border-line bg-bg px-5 pb-[max(env(safe-area-inset-bottom),12px)] pt-2.5" data-testid="grocery-action">{action}</div>
      )}
    </div>
  );
}

/** Round radio, as in "What's your goal?". */
export function Radio({ on, label, onClick, testId }: { on: boolean; label: string; onClick: () => void; testId?: string }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onClick} className="flex w-full items-center gap-3 py-2 text-left" data-testid={testId}>
      <span className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-full border-2', on ? 'border-ink bg-ink' : 'border-line')}>{on && <span className="h-2.5 w-2.5 rounded-full bg-bg" />}</span>
      <span className="text-[17px]">{label}</span>
    </button>
  );
}

/** Round tick box, as in "Combine duplicate ingredients". */
export function Tick({ on, label, onClick, testId }: { on: boolean; label: string; onClick: () => void; testId?: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} onClick={onClick} className="flex w-full items-center gap-3 py-2 text-left" data-testid={testId}>
      <span className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-full border-2', on ? 'border-ink bg-ink text-bg' : 'border-line')}>{on && <Check size={16} strokeWidth={3} />}</span>
      <span className="text-[17px]">{label}</span>
    </button>
  );
}
