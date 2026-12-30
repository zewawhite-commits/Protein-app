/** How closely a food record's name fits the words someone used for it. */
import type { Food } from './types';

export const words = (t: string) => t.toLowerCase().replace(/[^a-z\u00e0-\u024f ]+/g, ' ').split(/\s+/).filter((w) => w.length > 2).map((w) => w.replace(/(ies)$/, 'y').replace(/([^s])s$/, '$1'));
/** Words that describe a dish without adding a food to it. */
const PLAIN = new Set(words('nigerian ghanaian ghana kenyan ugandan tanzanian ethiopian senegalese ivorian cameroon cameroonian congolese liberian sierra leone gambian south african american jamaican caribbean indian chinese thai italian mexican english british style party traditional homemade classic plain simple cooked boiled hot fresh whole soup stew sauce dish and the with nfs'));
export const same = (a: string, b: string) => a === b || (a.length > 3 && b.length > 3 && (a.startsWith(b) || b.startsWith(a)) && Math.abs(a.length - b.length) <= 2);

/**
 * How far a record goes beyond what was said. "Ewedu soup with eba" adds eba nobody mentioned, so it must
 * never be picked for "ewedu"; "Roti john" isn't "roti".
 */
export function addsMore(said: string, f: Food): number {
  if (f.source === 'custom') return 0;
  const asked = words(said), name = f.name.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[*†]/g, '');
  const extra = (t: string) => words(t).filter((w) => !PLAIN.has(w) && !asked.some((a) => same(a, w))).length;
  const dish = f.source === 'recipe';
  const [main, ...rest] = name.split(/\bwith\b|\band\b|&|\+/);
  let n = 0;
  if (rest.length && !/\bcooked with|made with(out)?\b|with(out)? (added |unsalted )?(salt|water|oil|vitamin|skin)/.test(name)) n += rest.some((r) => extra(r) > 0) ? 10 : 0;
  const parts = main.split(',').map((x) => x.trim());
  n += extra(dish ? parts.join(' ') : parts[0]) * (dish ? 4 : 2);
  if (dish && parts[0].split(' ').length > asked.length + 2) n += 1;
  if (/\braw\b|\bdry\b|\bflour\b|\bpowder\b|\bdried\b|\buncooked\b/.test(name) && !/\braw\b|\bdry|\bdried|\bflour|\bpowder/.test(said) && /bean|lentil|pea\b|peas|rice|pasta|meat|beef|chicken|fish|goat|lamb|pork|yam|cassava|flour|powder|noodle/.test(name)) n += 5;
  if (/\bfrozen|canned|fast food|restaurant|school lunch|babyfood|low sodium|reduced\b/.test(name)) n += 1;
  return n;
}
