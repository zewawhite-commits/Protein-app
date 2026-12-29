import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Home as HomeIcon, Pencil, Plus, ShoppingBasket } from 'lucide-react';
import { cx } from '@/components/ui';
import { haptic } from '@/components/fx';

/** Outlined pill button, as on the grocery screens ("Choose a Week Plan", "View my list"). */
export const outline = 'btn border-2 border-line bg-transparent text-ink';

export type GroceryTab = 'lists' | 'new' | 'manual' | 'ai' | 'plan';
/** The three ways to make a list, each with one line on what it does. */
const MODES: [string, string, string, GroceryTab][] = [
  ['Manual', 'Add items yourself. Always available, no AI.', '/grocery?add=1', 'manual'],
  ['AI assisted', 'Optional. AI suggests, you decide what goes in.', '/grocery?ai=1', 'ai'],
  ['Week Plan', 'Uses the ingredients of the meals you planned.', '/grocery?plan=1', 'plan'],
];

/**
 * Every grocery screen: the screen title with a Home link, a switch between the three ways to make a
 * list (Manual, AI assisted, Week Plan) while making one, and Lists / New list / Manual at the bottom. All of them use the same saved lists. `action` is the screen's main button: it stays
 * just above that bar. The space both take is measured, so nothing can end up hidden behind them.
 */
export function GroceryShell({ title, tab, children, testId, hero = true, action }: { title: string; tab: GroceryTab; children: ReactNode; testId: string; hero?: boolean; action?: ReactNode }) {
  const nav = useNavigate();
  const dock = useRef<HTMLDivElement>(null);
  const [dockH, setDockH] = useState(100);
  useLayoutEffect(() => {
    const el = dock.current;
    if (!el) return;
    const measure = () => setDockH(Math.ceil(el.getBoundingClientRect().height));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // A field scrolled into view (keyboard, Tab) stops above the bar too.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.style.scrollPaddingBottom = `${dockH + 16}px`;
    return () => { root.style.scrollPaddingBottom = ''; };
  }, [dockH]);
  const go = (to: string) => { haptic(); nav(to); };
  return (
    <div className="mx-auto max-w-lg animate-fade-up" style={{ paddingBottom: dockH + 32 }} data-testid={testId}>
      {hero && tab === 'lists' && (
        <section className="pt-safe rounded-b-[30px] bg-gradient-to-br from-accent/20 via-surface to-surface px-5 pb-5" style={{ boxShadow: 'var(--shadow)' }} data-testid="grocery-hero">
          <p className="flex items-center gap-2 pt-3 text-[17px] font-extrabold lowercase tracking-tight"><ShoppingBasket size={22} className="text-accent" /> nutivili</p>
          <p className="mt-3 text-[30px] font-extrabold leading-[1.08] tracking-tight">Your groceries, your way.</p>
          <p className="mt-2 text-[15px] text-silver">Create a list around what you actually want to eat and buy.</p>
        </section>
      )}
      <div className={cx('px-5', !(hero && tab === 'lists') && 'pt-safe')}>
        <header className="flex items-center gap-3 pb-3 pt-5">
          <h1 className="min-w-0 flex-1 truncate text-[22px] font-extrabold tracking-tight" data-testid="grocery-title">{title}</h1>
          <Link to="/" className="flex shrink-0 items-center gap-1.5 text-[15px] font-semibold text-silver" data-testid="grocery-home-link"><HomeIcon size={18} /> Home</Link>
        </header>
        {hero && MODES.some((m) => m[3] === tab) && (
          <div className="mb-5" data-testid="grocery-modes">
            <div className="grid grid-cols-3 gap-1 rounded-full bg-surface p-1" style={{ boxShadow: 'var(--shadow)' }} role="group" aria-label="How to make the list">
              {MODES.map(([t, , to, k]) => <button key={k} onClick={() => tab !== k && go(to)} aria-pressed={tab === k} className={cx('h-11 rounded-full text-[14px] font-semibold', tab === k ? 'bg-accent text-black' : 'text-silver')} data-testid={`hero-${k}`}>{t}</button>)}
            </div>
            <p className="mt-2 px-1 text-[14px] text-silver">{MODES.find((m) => m[3] === tab)![1]}</p>
          </div>
        )}
        {children}
      </div>
      <div ref={dock} className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-lg border-t border-line bg-bg" data-testid="grocery-dock">
      {action && <div className="px-5 pt-2.5 [@media(max-height:430px)]:pb-2.5" data-testid="grocery-action">{action}</div>}
      <nav className={cx('px-3 pb-[calc(env(safe-area-inset-bottom)+8px)] pt-2', !!action && '[@media(max-height:430px)]:hidden')} aria-label="Grocery" data-testid="grocery-bar">
        <div className="grid grid-cols-3">
          {([['lists', 'Lists', HomeIcon, '/grocery'], ['new', 'New list', Plus, '/grocery?new=1'], ['manual', 'Manual', Pencil, '/grocery?add=1']] as const).map(([k, label, Icon, to]) => (
            <button key={k} onClick={() => go(to)} aria-current={tab === k ? 'page' : undefined} className={cx('flex h-12 items-center justify-center gap-2 rounded-full text-[15px] font-semibold', tab === k ? 'text-accent' : 'text-silver')} data-testid={`bar-${k}`}>
              <Icon size={19} /> {label}
            </button>
          ))}
        </div>
      </nav>
      </div>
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
