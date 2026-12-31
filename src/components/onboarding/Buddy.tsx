import { useEffect, useState } from 'react';
import { haptic } from '@/components/fx';
import { cx } from '@/components/ui';

export type Mood = 'hello' | 'happy' | 'curious' | 'strong' | 'cheer' | 'hungry' | 'yum' | 'think' | 'care';

/**
 * Nuvi, Nutivili's own guide through setup: a round sprout with the leaf from the app's logo. Drawn here, so it
 * takes the person's colour and changes face with their answers. A tap makes it hop.
 */
export function Buddy({ mood = 'happy', size = 96, colour, className }: { mood?: Mood; size?: number; colour?: 'green' | 'pink'; className?: string }) {
  const [hop, setHop] = useState(0);
  useEffect(() => { setHop((n) => n + 1); }, [mood]);
  const c = colour === 'pink' ? { body: '#d9367f', deep: '#ad1f61', belly: '#ffe3ef', leaf: '#2f9e6b' } : colour === 'green' ? { body: '#17a06b', deep: '#0b7d56', belly: '#dff6ea', leaf: '#0b7d56' }
    : { body: 'rgb(var(--buddy))', deep: 'rgb(var(--buddy-deep))', belly: 'rgb(var(--buddy-belly))', leaf: 'rgb(var(--buddy-leaf))' };
  const ink = '#14231c', arms = ARMS[mood];
  return (
    <button type="button" tabIndex={-1} aria-hidden onClick={() => { haptic(); setHop((n) => n + 1); }} className={cx('buddy shrink-0 select-none', className)} style={{ width: size, height: size }}>
      <svg key={hop} viewBox="0 0 200 200" width="100%" height="100%" className="buddy-hop overflow-visible">
        <ellipse cx="100" cy="190" rx="50" ry="6" fill="#000" opacity=".09" />
        <g className="buddy-breathe">
          {/* Feet */}
          <path d="M70 176c-12 0-18 5-18 11h32c2-6-4-11-14-11zM130 176c12 0 18 5 18 11h-32c-2-6 4-11 14-11z" fill={c.deep} />
          {/* Far arm, then the body over it */}
          <path d={arms[0]} fill="none" stroke={c.deep} strokeWidth="15" strokeLinecap="round" />
          <path d={arms[1]} fill="none" stroke={c.deep} strokeWidth="15" strokeLinecap="round" className={mood === 'hello' ? 'buddy-wave' : undefined} />
          <path d="M100 48c42 0 66 32 66 72 0 38-27 62-66 62s-66-24-66-62c0-40 24-72 66-72z" fill={c.body} />
          <path d="M100 104c27 0 42 17 42 38 0 22-17 34-42 34s-42-12-42-34c0-21 15-38 42-38z" fill={c.belly} />
          <path d="M62 82c6-12 14-19 25-23" fill="none" stroke="#fff" strokeOpacity=".4" strokeWidth="8" strokeLinecap="round" />
          {/* The logo's leaf */}
          <g className="buddy-leaf">
            <path d="M100 52c-1-10 1-18 6-25" fill="none" stroke={c.deep} strokeWidth="7" strokeLinecap="round" />
            <path d="M103 34C101 13 117-2 146-8c1 24-13 41-35 45z" fill={c.leaf} />
            <path d="M106 34c10-13 21-24 36-38" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="3" strokeLinecap="round" />
          </g>
          <Face mood={mood} ink={ink} />
          {mood === 'strong' && <g transform="translate(-22 -2)" fill="rgb(var(--ink))"><path d="M28 70h36" stroke="rgb(var(--ink))" strokeWidth="7" strokeLinecap="round" /><rect x="16" y="54" width="13" height="32" rx="5" /><rect x="59" y="54" width="13" height="32" rx="5" /></g>}
        </g>
      </svg>
    </button>
  );
}

const DOWN: [string, string] = ['M42 128c-12 6-17 14-17 24', 'M158 128c12 6 17 14 17 24'];
const ARMS: Record<Mood, [string, string]> = {
  hello: ['M42 128c-12 6-17 14-17 24', 'M158 124c14-6 22-18 23-34'], happy: DOWN, care: ['M46 138c4 12 16 17 30 14', 'M154 138c-4 12-16 17-30 14'],
  curious: ['M42 128c-12 6-17 14-17 24', 'M158 134c2 14-10 16-26 6'], think: ['M42 128c-12 6-17 14-17 24', 'M158 136c-2 12-18 10-32-6'],
  strong: ['M42 128c-14-4-24-22-22-50', 'M158 128c12 6 17 14 17 24'], cheer: ['M44 122c-16-8-24-22-24-40', 'M156 122c16-8 24-22 24-40'],
  hungry: ['M48 140c6 12 18 14 28 10', 'M152 140c-6 12-18 14-28 10'], yum: ['M44 122c-16-8-24-22-24-40', 'M156 122c16-8 24-22 24-40'],
};

function Face({ mood, ink }: { mood: Mood; ink: string }) {
  const shut = mood === 'cheer' || mood === 'yum', dx = mood === 'curious' ? 3 : mood === 'think' ? 4 : 0, dy = mood === 'think' ? -4 : 0;
  return (
    <g>
      {shut
        ? <path d="M66 94q9-11 18 0M116 94q9-11 18 0" fill="none" stroke={ink} strokeWidth="6" strokeLinecap="round" />
        : (
          <g className="buddy-blink">
            <circle cx="75" cy="91" r="13" fill="#fff" /><circle cx="125" cy="91" r="13" fill="#fff" />
            <circle cx={76 + dx} cy={92 + dy} r="8" fill={ink} /><circle cx={124 + dx} cy={92 + dy} r="8" fill={ink} />
            <circle cx={79 + dx} cy={89 + dy} r="2.8" fill="#fff" /><circle cx={127 + dx} cy={89 + dy} r="2.8" fill="#fff" />
          </g>
        )}
      {mood === 'strong' && <path d="M62 73l20 6M138 73l-20 6" stroke={ink} strokeWidth="5" strokeLinecap="round" />}
      {mood === 'curious' && <path d="M115 71q10-7 20 0" fill="none" stroke={ink} strokeWidth="5" strokeLinecap="round" />}
      <ellipse cx="57" cy="108" rx="8" ry="5" fill="#ff9d9d" opacity=".55" /><ellipse cx="143" cy="108" rx="8" ry="5" fill="#ff9d9d" opacity=".55" />
      {MOUTH[mood](ink)}
    </g>
  );
}
const smile = (ink: string) => <path d="M88 109q12 12 24 0" fill="none" stroke={ink} strokeWidth="5.5" strokeLinecap="round" />;
const open = (ink: string) => <><path d="M84 106h32c0 15-7 22-16 22s-16-7-16-22z" fill={ink} /><path d="M91 122c5-6 13-6 18 0-5 8-13 8-18 0z" fill="#ff7b7b" /></>;
const MOUTH: Record<Mood, (ink: string) => JSX.Element> = {
  hello: open, cheer: open, happy: smile, care: smile, strong: smile,
  curious: (ink) => <ellipse cx="100" cy="112" rx="6" ry="7" fill={ink} />,
  think: (ink) => <path d="M93 111q9 6 17-1" fill="none" stroke={ink} strokeWidth="5.5" strokeLinecap="round" />,
  hungry: (ink) => <><path d="M86 107h28c0 13-6 19-14 19s-14-6-14-19z" fill={ink} /><path d="M100 113h12c0 12-3 16-6 16s-6-4-6-16z" fill="#ff7b7b" /></>,
  yum: (ink) => <><path d="M86 107q14 14 28 0" fill="none" stroke={ink} strokeWidth="5.5" strokeLinecap="round" /><path d="M104 113h11c1 11-2 14-5 14s-6-4-6-14z" fill="#ff7b7b" /></>,
};
