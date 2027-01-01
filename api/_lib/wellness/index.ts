import { CALM } from './calm.js';
import { CARE } from './care.js';
import { EAT } from './eat.js';
import { HAIR } from './hair.js';
import { HERBS } from './herbs.js';
import { LIVING } from './living.js';
import { MOVING } from './move.js';
import { NAILBODY } from './nailsbody.js';
import { NATURAL } from './natural.js';
import { SENSES } from './senses.js';
import { BODYSKIN, SKIN } from './skin.js';
import { SUPPS } from './supps.js';
import { CHECKED, SOURCES, type Guide } from './types.js';
import { WOMEN } from './women.js';

/** The guides that come with the app. The owner's own articles and edits are in the database (serve.ts). */
export const GUIDES: Guide[] = [...CARE, ...HAIR, ...SKIN, ...BODYSKIN, ...NAILBODY, ...NATURAL, ...HERBS, ...WOMEN, ...EAT, ...SENSES, ...CALM, ...MOVING, ...SUPPS, ...LIVING];
export type { Guide };

const words = (g: Guide) => [g.sum, ...g.body.flatMap(([h, , t]) => [h, ...(Array.isArray(t) ? t : [t])]), ...(g.steps ?? []).flat(), ...g.safety, g.help ?? ''].join(' ').split(/\s+/).length;
/** Minutes to read with care, not skim. */
const minutes = (g: Guide) => Math.ceil(words(g) / 130);
/** What everyone's app carries: names and what they're about, not the guides themselves. */
export const indexOf = (g: Guide) => ({ id: g.id, cat: g.cat, sub: g.sub, kind: g.kind, title: g.title, sum: g.sum, tags: g.tags, min: minutes(g), ...(g.easy && { easy: true as const }), ...(g.when && { when: g.when }), ...(g.nutrients?.length && { nutrients: g.nutrients }) });
/** One guide as a member reads it. */
export const readable = (g: Guide) => ({ id: g.id, body: g.body, ...(g.steps && { steps: g.steps }), safety: g.safety, ...(g.help && { help: g.help }), ...(g.image && { image: g.image }), checked: g.checked ?? CHECKED, sources: g.src.map((s) => (typeof s === 'string' ? SOURCES[s] : s)), next: g.next });
/** A guide with its sources written out, the way the editor shows and saves it. */
export const editable = (g: Guide): Guide => ({ ...g, checked: g.checked ?? CHECKED, src: g.src.map((s) => (typeof s === 'string' ? SOURCES[s] : s)) });
