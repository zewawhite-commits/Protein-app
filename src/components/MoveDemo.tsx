import { useEffect, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { cx } from './ui';

const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const EVERY = 1300;

/**
 * The movement, played between its real start and end photos. It waits for both pictures, stops when it's off the screen's
 * mind (another app, another tab), and starts still for people who asked their phone for less motion.
 */
export function MoveDemo({ name, photos }: { name: string; photos: string[] }) {
  const [start, end] = photos;
  const [pos, setPos] = useState(0), [play, setPlay] = useState(() => !calm()), [ready, setReady] = useState(0), [bad, setBad] = useState<number[]>([]);
  const moves = !!end && !bad.length, on = play && moves && ready >= 2;
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => { if (!document.hidden) setPos((p) => 1 - p); }, EVERY);
    return () => clearInterval(t);
  }, [on]);
  if (bad.length === photos.length || !start) return null;
  const shown = bad.includes(pos) ? 1 - pos : pos;
  return (
    <figure className="overflow-hidden rounded-3xl bg-raised" data-testid="move-demo" data-playing={on}>
      <div className="relative aspect-[3/2] w-full" role="img" aria-label={`${name}: start and end positions`}>
        {[start, end].filter(Boolean).map((src, i) => !bad.includes(i) && <img key={src} src={src} alt="" onLoad={() => setReady((n) => n + 1)} onError={() => setBad((b) => [...b, i])} className={cx('absolute inset-0 h-full w-full object-cover transition-opacity duration-500', i === shown ? 'opacity-100' : 'opacity-0')} />)}
      </div>
      {moves && (
        <figcaption className="flex items-center justify-between gap-2 px-2 py-1 text-[14px]">
          <button onClick={() => setPlay(!play)} className="flex h-11 items-center gap-2 rounded-full px-3 font-semibold">{play ? <Pause size={17} /> : <Play size={17} />}{play ? 'Pause' : 'Play'}</button>
          <span className="flex">{['Start', 'End'].map((l, i) => <button key={l} onClick={() => { setPlay(false); setPos(i); }} aria-pressed={shown === i} className={cx('h-11 px-3 font-semibold', shown === i ? 'text-accent' : 'text-silver')}>{l}</button>)}</span>
        </figcaption>
      )}
    </figure>
  );
}
