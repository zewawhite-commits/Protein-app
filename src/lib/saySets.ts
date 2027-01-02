/**
 * "Bench press, 3 sets of 10 at 60 kilos" → sets ready to save. Only what was said is used: a weight, a rep count
 * or a time that wasn't said stays empty, and without reps or a time nothing is saved.
 */
import { KG_PER_LB as LB } from './nutrition';
import type { ExerciseKind, LiveExercise, LiveSet } from './liveWorkout';

export interface SaidSets { /** What they called it; empty when they only said the numbers. */ name: string; sets: number; reps?: number; kg?: number; seconds?: number }

const ONES: Record<string, number> = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

/** "one hundred and twenty two point five" → "122.5". */
export function digits(text: string): string {
  const out: string[] = [], words = text.replace(/-/g, ' ').split(/\s+/);
  for (let i = 0; i < words.length;) {
    let n: number | null = null, last: 'one' | 'ten' | 'hundred' | null = null, j = i;
    for (; j < words.length; j++) {
      const w = words[j];
      if (w in ONES && last !== 'one' && !(last === 'ten' && (ONES[w] > 9 || ONES[w] === 0))) { n = (n ?? 0) + ONES[w]; last = 'one'; }
      else if (w in TENS && (last === null || last === 'hundred')) { n = (n ?? 0) + TENS[w]; last = 'ten'; }
      else if (w === 'hundred' && (n ?? 1) < 10) { n = (n ?? 1) * 100; last = 'hundred'; }
      else if (w === 'and' && last === 'hundred' && (words[j + 1] in ONES || words[j + 1] in TENS)) continue;
      else break;
    }
    if (n == null) { out.push(words[i]); i++; continue; }
    if (words[j] === 'point' && words[j + 1] in ONES) { out.push(`${n}.${ONES[words[j + 1]]}`); i = j + 2; } else { out.push(String(n)); i = j; }
  }
  return out.join(' ');
}

const N = '(\\d+(?:\\.\\d+)?)';
const FILL = /\b(?:i|ve|just|did|done|do|finished|completed|my|some|of|at|for|with|and|the|a|an|on|x|by|times|each|sets?|reps?|repetitions?|then|next|weight|holding|held|hold|using|was|were|body ?weight|no weight|now|please|add|log)\b/g;

export function parseSets(said: string, unit: 'kg' | 'lb' = 'kg'): SaidSets[] {
  const all = digits(said.toLowerCase().replace(/(\d),(\d)/g, '$1.$2').replace(/[’']/g, ' ').replace(/×/g, ' x ').replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2').replace(/\b(a|one) set\b/g, '1 set').replace(/\ba hundred\b/g, 'one hundred').replace(/[!?;]/g, ' , '));
  return all.split(/\s*(?:,\s*(?:and\s+)?then|\band then|\bthen|\.\s+|\bafter that)\s*/).map((p) => one(p, unit)).filter((x): x is SaidSets => !!x);
}

function one(part: string, unit: 'kg' | 'lb'): SaidSets | null {
  let t = ` ${part.replace(/,/g, ' ')} `.replace(/\s+/g, ' ');
  const take = (re: RegExp) => { const m = re.exec(t); if (m) t = t.replace(m[0], ' '); return m; };
  let kg: number | undefined, seconds: number | undefined, sets: number | undefined, reps: number | undefined;
  const w = take(new RegExp(`(?:at|with|of|using)? ?${N} ?(kgs?|kilos?|kilograms?|lbs?|pounds?)\\b`));
  if (w) kg = Number(w[1]) * (/^(lb|pound)/.test(w[2]) ? LB : 1);
  const min = take(new RegExp(`${N} ?(?:minutes?|mins?)\\b`)), sec = take(new RegExp(`${N} ?(?:seconds?|secs?|s)\\b`));
  if (min || sec) seconds = Math.round(Number(min?.[1] ?? 0) * 60 + Number(sec?.[1] ?? 0));
  const by = take(/\b(\d+) ?(?:x|by|times) ?(\d+)\b/);
  if (by) { sets = Number(by[1]); reps = Number(by[2]); }
  const of = !by && take(/\b(\d+) sets? (?:of |x )?(\d+)\b/);
  if (of) { sets = Number(of[1]); reps = Number(of[2]); }
  sets ??= Number(take(/\b(\d+) sets?\b/)?.[1]) || undefined;
  reps ??= Number(take(/\b(\d+) (?:reps?|repetitions?)\b/)?.[1]) || undefined;
  if (kg == null) { const bare = take(new RegExp(`\\b(?:at|with) ${N}\\b`)); if (bare) kg = Number(bare[1]) * (unit === 'lb' ? LB : 1); }
  reps ??= seconds ? undefined : Number(take(/\b(\d+)\b/)?.[1]) || undefined;
  if (!reps && !seconds) return null;
  sets ??= 1;
  // Nobody does these: it was misheard, so it's asked for again rather than saved.
  if (sets > 20 || (reps ?? 1) > 500 || (kg ?? 0) > 600 || (seconds ?? 1) > 7200) return null;
  const name = t.replace(FILL, ' ').replace(/[^a-z0-9\s-]/g, ' ').replace(/\b\d+(\.\d+)?\b/g, ' ').replace(/\s+/g, ' ').trim();
  return { name, sets, ...(reps ? { reps } : {}), ...(kg ? { kg: Math.round(kg * 1000) / 1000 } : {}), ...(seconds ? { seconds } : {}) };
}

/** The exercise they meant, from the ones we know: the same words, or every word they said in the shortest name. */
export function matchExercise<T extends { name: string }>(said: string, list: T[], find: (n: string) => { name: string } | undefined): T | undefined {
  const sing = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').map((x) => (x.length > 2 && !/ss$/.test(x) ? x.replace(/(ch|sh)es$/, '$1').replace(/s$/, '') : x));
  const key = sing(said).join(' ');
  if (!key) return undefined;
  const exact = list.find((x) => sing(x.name).join(' ') === key) ?? list.find((x) => x.name === find(said)?.name);
  if (exact) return exact;
  const words = key.split(' ');
  return list.filter((x) => { const have = sing(x.name); return words.every((q) => have.includes(q)); }).sort((a, b) => a.name.length - b.name.length)[0];
}

export interface Known { name: string; muscle: string; kind: ExerciseKind }
export interface SaidRow { said: SaidSets; /** The one in this workout these sets go to. */ key?: string; name: string; muscle: string; kind: ExerciseKind; /** Nothing we know by that name: kept in their words. */ unknown?: boolean }

/** Which exercise each thing they said belongs to. Numbers on their own go to the exercise they're doing now. */
export function placeSets(said: SaidSets[], now: LiveExercise[], known: Known[], find: (n: string) => { name: string } | undefined): SaidRow[] {
  const current = now.find((e) => !e.skipped && e.kind !== 'cardio' && e.sets.some((s) => s.done) && e.sets.some((s) => !s.done)) ?? now.find((e) => !e.skipped && e.sets.some((s) => !s.done)) ?? now.filter((e) => e.kind !== 'cardio').at(-1);
  let last: SaidRow | undefined;
  return said.flatMap((x): SaidRow[] => {
    if (!x.name) {
      if (last) return [(last = { ...last, said: x })];
      return current ? [(last = { said: x, key: current.key, name: current.name, muscle: current.muscle, kind: current.kind })] : [];
    }
    const here = matchExercise(x.name, now, find), hit = here ?? matchExercise(x.name, known, find);
    last = hit ? { said: x, ...(here ? { key: here.key } : {}), name: hit.name, muscle: hit.muscle, kind: hit.kind }
      : { said: x, name: (x.name.charAt(0).toUpperCase() + x.name.slice(1)).slice(0, 40), muscle: '', kind: x.reps ? 'strength' : 'time', unknown: true };
    return [last];
  });
}

/** Ticks off the sets still open, then adds more. Sets already done are never touched. */
export function addSaid(now: LiveExercise[], rows: SaidRow[], make: (r: SaidRow) => LiveExercise): LiveExercise[] {
  let out = now;
  for (const r of rows) {
    let at = out.findIndex((e) => (r.key ? e.key === r.key : e.name === r.name));
    if (at < 0) { out = [...out, { ...make(r), sets: [] }]; at = out.length - 1; }
    const e = out[at], { sets: n, reps, kg, seconds } = r.said;
    let next: LiveExercise;
    if (e.kind === 'cardio') next = seconds ? { ...e, minutes: Math.round(((e.minutes ?? 0) + (seconds * n) / 60) * 10) / 10 } : e;
    else {
      const vals: LiveSet = { done: true, ...(reps ? { reps } : {}), ...(kg ? { weightKg: kg } : {}), ...(seconds ? { seconds } : {}) };
      let left = n;
      const sets = e.sets.map((s) => (s.done || !left ? s : (left--, { ...s, ...vals })));
      next = { ...e, skipped: false, sets: [...sets, ...Array.from({ length: left }, () => ({ ...vals }))] };
    }
    out = out.map((x, i) => (i === at ? next : x));
  }
  return out;
}
