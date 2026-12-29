import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cx } from './ui';

/** The one back button used on every screen. */
export function BackButton({ onClick, to, label = 'Back', className, testId }: { onClick?: () => void; to?: string; label?: string; className?: string; testId?: string }) {
  const cls = cx('grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface transition active:scale-95', className);
  const style = { boxShadow: 'var(--shadow)' };
  return to
    ? <Link to={to} className={cls} style={style} aria-label={label} data-testid={testId}><ArrowLeft size={20} /></Link>
    : <button type="button" onClick={onClick} className={cls} style={style} aria-label={label} data-testid={testId}><ArrowLeft size={20} /></button>;
}

/** The one top bar for screens you open from another screen: back, title, and at most one action. */
export function BackHeader({ title, onBack, to, right, testId }: { title: ReactNode; onBack?: () => void; to?: string; right?: ReactNode; testId?: string }) {
  return (
    <header className="pt-safe flex items-center gap-3 pb-4">
      <BackButton onClick={onBack} to={to} />
      <h1 className="page-title min-w-0 flex-1 truncate" data-testid={testId}>{title}</h1>
      {right}
    </header>
  );
}
