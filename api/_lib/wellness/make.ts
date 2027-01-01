import type { Basis, Cat, Guide, Kind } from './types.js';

export const S = 'strong', L = 'limited', I = 'insufficient', T = 'traditional', G = 'general';
type Rest = Partial<Pick<Guide, 'easy' | 'when' | 'safety' | 'help' | 'nutrients'>> & Pick<Guide, 'src' | 'next'> & { steps?: (string | [string, string])[] };
/** One guide, written short: id, category, topic, kind, title, summary, search words (comma-separated), sections, the rest. */
export const a = (id: string, cat: Cat, sub: string, kind: Kind, title: string, sum: string, tags: string, body: [string, Basis, string | string[]][], { steps, ...rest }: Rest): Guide =>
  ({ id, cat, sub, kind, title, sum, tags: tags.split(',').map((t) => t.trim()), body, safety: [], ...rest, ...(steps && { steps: steps.map((s): [string, string] => (typeof s === 'string' ? [s, ''] : s)) }) });
