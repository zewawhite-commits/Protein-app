import type { Basis, Cat, Guide, Kind, When } from './types.js';

export const CAT_IDS: Cat[] = ['hair', 'skin', 'natural', 'nails', 'body', 'women', 'food', 'sleep', 'habits', 'oral', 'eyes', 'mind', 'fitness', 'supplements', 'lifestyle'];
const KINDS: Kind[] = ['guide', 'concern', 'routine', 'ingredient'], BASES: Basis[] = ['strong', 'limited', 'insufficient', 'traditional', 'general'], WHENS: When[] = ['morning', 'evening', 'weekly', 'any'];
export const ID = /^[a-z0-9][a-z0-9-]{1,59}$/;

const line = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const lines = (v: unknown, n: number, max: number) => (Array.isArray(v) ? v.map((x) => line(x, max)).filter(Boolean).slice(0, n) : []);
const https = (v: unknown) => { const s = line(v, 500); try { return new URL(s).protocol === 'https:' ? s : ''; } catch { return ''; } };

/** Whatever the editor sends, made into a guide with only the fields a guide has. Null when it has no usable id. */
export function tidy(raw: unknown): Guide | null {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, id = line(r.id, 60);
  if (!ID.test(id) || id === 'manage' || id === 'new') return null;
  const pairs = (v: unknown) => (Array.isArray(v) ? v : []).filter(Array.isArray) as unknown[][];
  const steps = pairs(r.steps).slice(0, 20).map(([t, d]): [string, string] => [line(t, 160), line(d, 600)]).filter(([t]) => t);
  const kind = KINDS.find((k) => k === r.kind) ?? 'guide', when = WHENS.find((w) => w === r.when), image = https(r.image), help = line(r.help, 800), checked = line(r.checked, 10), nutrients = lines(r.nutrients, 12, 30);
  return {
    id, kind, cat: CAT_IDS.find((c) => c === r.cat) ?? 'lifestyle', sub: line(r.sub, 40), title: line(r.title, 80), sum: line(r.sum, 200), tags: lines(r.tags, 30, 60),
    body: pairs(r.body).slice(0, 20).map(([h, b, t]): Guide['body'][number] => [line(h, 100), BASES.find((x) => x === b) ?? 'general', Array.isArray(t) ? lines(t, 20, 500) : line(t, 3000)]).filter(([h, , t]) => h && t.length),
    ...(r.easy === true && { easy: true as const }), ...(kind === 'routine' && { when: when ?? 'any', steps }), safety: lines(r.safety, 12, 500), ...(help && { help }), ...(nutrients.length && { nutrients }),
    src: pairs(r.src).slice(0, 20).map(([n, u]): [string, string] => [line(n, 140), https(u)]).filter(([n, u]) => n && u), next: lines(r.next, 8, 60).filter((x) => ID.test(x) && x !== id),
    ...(image && { image }), ...(/^\d{4}-\d\d-\d\d$/.test(checked) && !Number.isNaN(Date.parse(checked)) && { checked }),
  };
}

const CLAIM = /\b(miracle|guaranteed?|100% (?:safe|effective|natural)|no side effects?|(?:cures?|heals?|reverses?|gets? rid of) (?:acne|eczema|psoriasis|cancer|diabetes|pcos|endometriosis|infertility|hair loss|baldness|depression|anxiety|thyroid|fibroids))\b/i;
/** What still has to be done before members can see it. Empty: ready to publish. */
export function missing(g: Guide, ids: Set<string>, today: string): string[] {
  const out: string[] = [], all = [g.title, g.sum, ...g.body.flat(2), ...(g.steps ?? []).flat(), g.help ?? ''].join(' ');
  if (g.title.length < 3) out.push('Add a title.');
  if (g.sum.length < 10) out.push('Add a short description.');
  if (!g.sub) out.push('Choose a topic.');
  if (!g.tags.length) out.push('Add words people would search for.');
  if (!g.body.length || all.split(/\s+/).length < 60) out.push('Write more: at least 60 words with headings.');
  if (g.kind === 'routine' && (g.steps?.length ?? 0) < 3) out.push('A routine needs at least 3 steps.');
  if (g.kind === 'ingredient' && !g.safety.length) out.push('An ingredient needs a safety note.');
  if (!g.src.length) out.push('Add at least one source with a link.');
  if (!g.checked) out.push('Set the day its sources were checked.'); else if (g.checked > today) out.push('The checked date is in the future.');
  const gone = g.next.filter((n) => !ids.has(n)); if (gone.length) out.push(`These related guides aren’t published: ${gone.join(', ')}.`);
  const claim = all.match(CLAIM); if (claim) out.push(`“${claim[0]}” promises too much. Say what studies found instead.`);
  return out;
}
