import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Home as HomeIcon, Pencil, Plus, ShoppingBasket } from 'lucide-react';
import { cx } from '@/components/ui';
import { haptic } from '@/components/fx';

/** Outlined pill button, as on the grocery screens ("Choose a Week Plan", "View my list"). */
export const outline = 'btn border-2 border-line bg-transparent text-ink';

export type GroceryTab = 'lists' | 'new' | 'manual' | 'ai' | 'plan';

/**
 * Every grocery screen: the "Your groceries, your way." card with the three ways to make a list
 * (Manual, AI assisted, Week Plan), the screen title with a Home link, and Lists / New list / Manual
 * at the bottom. All of them use the same saved lists.
 */
export function GroceryShell({ title, tab, children, testId, hero = true }: { title: string; tab: GroceryTab; children: ReactNode; testId: string; hero?: boolean }) {
  const nav = useNavigate();
  const go = (to: string) => { haptic(); nav(to); };
  return (
    <div className="mx-auto max-w-lg animate-fade-up pb-36" data-testid={testId}>
      {hero && (
        <section className="pt-safe rounded-b-[30px] bg-gradient-to-br from-accent/20 via-surface to-surface px-5 pb-5" style={{ boxShadow: 'var(--shadow)' }} data-testid="grocery-hero">
          <p className="flex items-center gap-2 pt-3 text-[17px] font-extrabold lowercase tracking-tight"><ShoppingBasket size={22} className="text-accent" /> nutivili</p>
          <p className="mt-3 text-[30px] font-extrabold leading-[1.08] tracking-tight">Your groceries, your way.</p>
          <p className="mt-2 text-[15px] text-silver">Create a list around what you actually want to eat and buy.</p>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {([['Manual', 'Always available', '/grocery?add=1', 'manual'], ['AI assisted', 'Optional', '/grocery?ai=1', 'ai'], ['Week Plan', 'Auto ingredients', '/grocery?plan=1', 'week']] as const).map(([t, s, to, id]) => (
              <button key={t} onClick={() => go(to)} className="rounded-2xl bg-raised/80 p-3 text-left active:scale-[.98]" data-testid={`hero-${id}`}>
                <span className="block text-[15px] font-bold leading-tight">{t}</span>
                <span className="mt-0.5 block text-[13px] leading-tight text-silver">{s}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      <div className={cx('px-5', !hero && 'pt-safe')}>
        <header className="flex items-center gap-3 pb-3 pt-5">
          <h1 className="min-w-0 flex-1 truncate text-[22px] font-extrabold tracking-tight" data-testid="grocery-title">{title}</h1>
          <Link to="/" className="flex shrink-0 items-center gap-1.5 text-[15px] font-semibold text-silver" data-testid="grocery-home-link"><HomeIcon size={18} /> Home</Link>
        </header>
        {children}
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-lg border-t border-line bg-bg/95 px-3 pb-[calc(env(safe-area-inset-bottom)+8px)] pt-2 backdrop-blur" data-testid="grocery-bar">
        <div className="grid grid-cols-3">
          {([['lists', 'Lists', HomeIcon, '/grocery'], ['new', 'New list', Plus, '/grocery?new=1'], ['manual', 'Manual', Pencil, '/grocery?add=1']] as const).map(([k, label, Icon, to]) => (
            <button key={k} onClick={() => go(to)} aria-current={tab === k ? 'page' : undefined} className={cx('flex h-12 items-center justify-center gap-2 rounded-full text-[15px] font-semibold', tab === k ? 'text-accent' : 'text-silver')} data-testid={`bar-${k}`}>
              <Icon size={19} /> {label}
            </button>
          ))}
        </div>
      </nav>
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
