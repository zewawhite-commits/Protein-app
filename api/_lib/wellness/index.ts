import { CARE } from './care.js';
import { LIVING } from './living.js';
import { NATURAL } from './natural.js';
import { SOURCES, type Guide } from './types.js';

export const GUIDES: Guide[] = [...CARE, ...NATURAL, ...LIVING];
export type { Guide };

const words = (g: Guide) => [g.sum, ...g.body.flatMap(([h, , t]) => [h, ...(Array.isArray(t) ? t : [t])]), ...(g.steps ?? []).flat(), ...g.safety, g.help ?? ''].join(' ').split(/\s+/).length;
/** What everyone's app carries: names and what they're about, not the guides themselves. */
export const indexOf = (g: Guide) => ({ id: g.id, cat: g.cat, sub: g.sub, kind: g.kind, title: g.title, sum: g.sum, tags: g.tags, min: Math.max(1, Math.round(words(g) / 200)), ...(g.nutrients && { nutrients: g.nutrients }) });
/** One guide as a member reads it. */
export function guide(id: string) {
  const g = GUIDES.find((x) => x.id === id);
  return g ? { id: g.id, body: g.body, ...(g.steps && { steps: g.steps }), safety: g.safety, ...(g.help && { help: g.help }), sources: g.src.map((s) => SOURCES[s]), next: g.next } : null;
}
