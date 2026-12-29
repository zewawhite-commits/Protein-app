import { useStore } from '@/store/useStore';
import { cx } from '@/components/ui';

/** Green or pink: two round dots, on Home and at the top of the website. The choice is kept for the whole app. */
export function ColourDots({ className }: { className?: string }) {
  const accent = useStore((s) => s.settings.accent ?? 'pink');
  const update = useStore((s) => s.updateSettings);
  return (
    <div className={cx('flex shrink-0 items-center gap-1.5 rounded-full bg-surface p-1', className)} style={{ boxShadow: 'var(--shadow)' }} role="radiogroup" aria-label="App colour">
      {([['green', '#16a34a'], ['pink', '#db2777']] as const).map(([c, hex]) => (
        <button key={c} type="button" role="radio" aria-checked={accent === c} aria-label={c === 'green' ? 'Green' : 'Pink'} onClick={() => update({ accent: c })} className={cx('relative h-7 w-7 rounded-full transition before:absolute before:-inset-x-1 before:-inset-y-2', accent === c ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : 'opacity-70')} style={{ background: hex }} />
      ))}
    </div>
  );
}
