import type { ReactNode } from 'react';

/** Muscle names used by the exercise guides → the areas on the picture. */
const AREAS: [RegExp, string[]][] = [
  [/full body|whole body/i, ['chest', 'shoulders', 'abs', 'quads', 'glutes', 'hams', 'lats', 'calves']],
  [/^arms?$/i, ['biceps', 'triceps', 'forearms']], [/pec|chest/i, ['chest']], [/shoulder|delt|rotator/i, ['shoulders']], [/bicep|brachialis/i, ['biceps']], [/tricep/i, ['triceps']], [/forearm|grip|wrist/i, ['forearms']],
  [/abdominal|\babs\b|core|oblique|waist|deep stomach/i, ['abs']], [/quad|front of (the )?thigh|^thighs?$|^legs?$/i, ['quads']], [/hamstring|back of (the )?thigh/i, ['hams']], [/glute|buttock/i, ['glutes']],
  [/adductor|inner thigh/i, ['adductors']], [/abductor|outer hip/i, ['abductors']], [/hip flexor|^hips?$/i, ['hipflex']], [/cal(f|ves)|shin|ankle/i, ['calves']],
  [/\blats?\b|latissimus/i, ['lats']], [/trap/i, ['traps']], [/lower back|spinal|erector|^spine$/i, ['lower']], [/middle back|mid-?back|rhomboid|upper back/i, ['middle']], [/^back$/i, ['lats', 'middle']], [/neck/i, ['neck']],
];
export const areasOf = (names: string[]) => new Set(names.flatMap((n) => AREAS.find(([re]) => re.test(n))?.[1] ?? []));

/** Half a figure, drawn once and mirrored. Coordinates: 0 is the middle line. */
const FRONT: [string, string][] = [
  ['neck', 'M0 24h5v8q0 3 6 5H0z'],
  ['traps', 'M6 31q2 4 13 7l-8 1-6-3z'],
  ['shoulders', 'M20 38q11 1 12 14l-1 6q-7-2-10-8-1-7-5-11z'],
  ['chest', 'M1 40h13q5 3 6 11-1 9-10 10-6 0-9-3z'],
  ['biceps', 'M22 55q5 4 9 4 2 9 0 18-4 2-7-1-3-10-2-21z'],
  ['forearms', 'M24 79q4 2 8 0 3 12 2 26l-4 1q-6-13-6-27z'],
  ['abs', 'M1 62q6 2 10 1 5-1 7-5 1 12-1 24 0 9 2 14-9 2-12 10H1z'],
  ['hipflex', 'M19 98q2 4 2 9l-9 6q0-9 7-15z'],
  ['abductors', 'M20 97q4 8 4 20l-3-8z'],
  ['quads', 'M11 115q5-5 10-7 5 20 0 42-5 4-10 0-3-18 0-35z'],
  ['adductors', 'M2 110q6 1 8 5-2 12-1 23-5-8-7-28z'],
  ['calves', 'M11 158q5 2 9 0 3 14-1 34h-5q-5-20-3-34z'],
];
const BACK: [string, string][] = [
  ['neck', 'M0 24h5v8H0z'],
  ['traps', 'M0 33h5q5 4 13 6-9 5-12 14-3 8-6 13z'],
  ['shoulders', 'M20 38q11 1 12 14l-1 6q-8-1-12-8-1-7-4-11z'],
  ['middle', 'M14 45q3 5 5 7l-3 9q-8 2-14 9 3-14 12-25z'],
  ['triceps', 'M22 55q5 4 9 4 2 9 0 18-4 2-7-1-3-10-2-21z'],
  ['forearms', 'M24 79q4 2 8 0 3 12 2 26l-4 1q-6-13-6-27z'],
  ['lats', 'M20 56q2 14-4 30-7-2-13-12 5-9 13-11z'],
  ['lower', 'M1 75q6 9 14 13 0 5 2 10-8-1-16 1z'],
  ['glutes', 'M1 102q9-4 18-1 5 8 4 18-10 6-21 2z'],
  ['abductors', 'M20 99q4 5 5 15l-2 1q0-8-3-16z'],
  ['hams', 'M3 124q10 3 20-1 2 16-2 32-5 3-10 0-6-14-8-31z'],
  ['calves', 'M11 160q5 2 10 0 4 12-1 26l-2 8h-3q-7-20-4-34z'],
];
const BODY = 'M0 2q9 0 9 11 0 7-4 11v7q3 5 14 6 14 1 15 15l1 25q2 14 0 30 1 8-3 11-4 0-4-9-8-14-9-32l-1 14q2 9 6 17 4 22 0 46 2 18-2 38l-1 12q5 3 5 6H11l0-8q-7-20-4-44-5-16-7-33z';

function Figure({ parts, main, also, label }: { parts: [string, string][]; main: Set<string>; also: Set<string>; label: string }) {
  const half: ReactNode = (
    <>
      <path d={BODY} fill="rgb(var(--ink) / 0.07)" />
      {parts.map(([k, d]) => <path key={k} d={d} data-muscle={k} data-on={main.has(k) ? 'main' : also.has(k) ? 'also' : undefined} fill={main.has(k) ? 'rgb(var(--accent))' : also.has(k) ? 'rgb(var(--accent) / 0.38)' : 'rgb(var(--ink) / 0.1)'} />)}
    </>
  );
  return (
    <div className="text-center">
      <svg viewBox="-40 0 80 212" className="mx-auto h-44 w-auto" aria-hidden="true"><g>{half}</g><g transform="scale(-1 1)">{half}</g></svg>
      <p className="mt-1 text-[13px] text-silver">{label}</p>
    </div>
  );
}

/** Front and back of the body with the muscles an exercise works picked out. */
export function MuscleMap({ primary, secondary }: { primary: string[]; secondary: string[] }) {
  const main = areasOf(primary), also = areasOf(secondary);
  if (!main.size && !also.size) return null;
  return (
    <figure className="mt-4" data-testid="muscle-map" role="img" aria-label={`Muscles worked: ${primary.join(', ') || 'none listed'}${secondary.length ? `. Also: ${secondary.join(', ')}` : ''}`}>
      <div className="grid grid-cols-2"><Figure parts={FRONT} main={main} also={also} label="Front" /><Figure parts={BACK} main={main} also={also} label="Back" /></div>
      <figcaption className="mt-2 flex justify-center gap-4 text-[13px] text-silver"><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-accent" />Main</span><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-accent/40" />Also works</span></figcaption>
    </figure>
  );
}
