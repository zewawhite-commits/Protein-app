import { Heart } from 'lucide-react';
import { useStore } from '@/store/useStore';
import type { FavWorkout } from '@/lib/types';
import { haptic, toast } from './fx';
import { cx } from './ui';

/** Keep a ready-made workout in Saved → Favourites. */
export function HeartButton({ w, className }: { w: Omit<FavWorkout, 'createdAt'>; className?: string }) {
  const on = useStore((s) => (s.favWorkouts ?? []).some((x) => x.id === w.id));
  const toggle = useStore((s) => s.toggleFavWorkout);
  return (
    <button onClick={() => { haptic(); toast(toggle(w) ? 'Added to favourites. Find it in Saved.' : 'Removed from favourites'); }} aria-pressed={on} aria-label={`${on ? 'Remove' : 'Add'} ${w.name} ${on ? 'from' : 'to'} favourites`} className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-full transition active:scale-90', on ? 'text-accent' : 'text-dim', className)} data-testid="fav-workout">
      <Heart size={21} fill={on ? 'currentColor' : 'none'} />
    </button>
  );
}
