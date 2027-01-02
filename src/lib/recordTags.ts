/**
 * How a dish names the record behind each ingredient: "250 g Gari [UK 11-899]".
 * FAO is only found in diary entries saved before that table was replaced (scripts/replace-west-africa.py).
 */
export const TAG_PREFIX: Record<string, string> = { USDA: 'usda', UK: 'cofid', AU: 'afcd', MADE: 'recipe', NG: 'ngfct', FAO: 'wafct' };
const TAGS = Object.keys(TAG_PREFIX).join('|');
export interface NoteItem { grams: number; name: string; /** The record's own key, without its table. */ key: string; /** The food's id in the app. */ id: string }

/** Every "100 g Name [TABLE key]" in a dish's ingredient line. */
export function noteItems(list: string): NoteItem[] {
  return [...list.matchAll(new RegExp(`(?:^|[;:]\\s*)\\s*([\\d.]+) g (.+?) \\[(${TAGS}) ([^\\]]+)\\](?=;|$)`, 'g'))]
    .map((x) => ({ grams: Number(x[1]), name: x[2].trim(), key: x[4], id: `${TAG_PREFIX[x[3]]}:${x[4]}` }));
}
const STAND_IN = /, shown as [^;[\]]+?(?=\s*(?:[;[]|$))/g;
/** What's really in the dish: "Cassava leaves, shown as drumstick leaves" → "Cassava leaves" (the rest says whose figures are used). */
export const realNames = (note: string): string => note.replace(STAND_IN, '');
/** The name given to an ingredient that is shown with another food's figures, if it is one. */
export const standInFor = (name: string): string | undefined => (/, shown as /.test(name) ? realNames(name).replace(/\s*\(.*$/, '').trim() : undefined);
/** "Cassava leaves are worked out with drumstick leaves…": said under a recipe, so nobody takes a stand-in for the real figure. */
export function standInNote(note?: string): string | null {
  const pairs = [...new Map(noteItems(note ?? '').flatMap(({ name }) => { const m = /^(.+?), shown as (.+)$/.exec(name); return m ? [[m[1].replace(/\s*\(.*$/, '').toLowerCase(), m[2]] as const] : []; }))];
  if (!pairs.length) return null;
  const list = (x: string[]) => (x.length > 1 ? `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}` : x[0]);
  return `We have no official figures for ${list(pairs.map(([a]) => a))}, so the closest food is used: ${list(pairs.map(([, b]) => b))}.`;
}
