import { useStore } from '@/store/useStore';
import { HOME_SECTIONS, homeShows, setHomeShows } from '@/lib/homeSections';
import { haptic } from './fx';
import { cx } from './ui';

/** Switches for what Home shows. Used from the foot of Home and in Settings. */
export function HomeSections() {
  const settings = useStore((s) => s.settings);
  const update = useStore((s) => s.updateSettings);
  return (
    <ul className="divide-y divide-line" data-testid="home-sections">
      {HOME_SECTIONS.map((x) => {
        const on = homeShows(settings, x.id);
        return (
          <li key={x.id}>
            <button role="switch" aria-checked={on} aria-label={x.label} onClick={() => { haptic(); update(setHomeShows(settings, x.id, !on)); }} className="flex min-h-[56px] w-full items-center gap-3 py-2 text-left" data-testid={`home-show-${x.id}`}>
              <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{x.label}</span>{x.sub && <span className="block text-[13px] text-silver">{x.sub}</span>}</span>
              <span className={cx('relative h-7 w-12 shrink-0 rounded-full transition', on ? 'bg-primary' : 'bg-line')}><span className={cx('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all', on ? 'left-[22px]' : 'left-0.5')} /></span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
