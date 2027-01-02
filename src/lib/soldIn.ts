/** Country tags from the product database ("en:united-kingdom") as plain names, for "Sold in …". */
const SMALL = new Set(['and', 'of', 'the']);
export function countryNames(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  const names = tags.filter((t): t is string => typeof t === 'string' && /^en:[a-z][a-z-]+$/.test(t) && t !== 'en:world')
    .map((t) => t.slice(3).split('-').map((w, i) => (i && SMALL.has(w) ? w : w[0].toUpperCase() + w.slice(1))).join(' '));
  return [...new Set(names)].slice(0, 40);
}

/** "France, Germany, Hungary and 3 more", with the person's own country first when the product is sold there. */
export function soldInText(names: string[], mine?: string): string {
  const own = names.find((n) => n.toLowerCase() === mine?.trim().toLowerCase());
  const all = own ? [own, ...names.filter((n) => n !== own)] : names;
  return all.length > 4 ? `${all.slice(0, 3).join(', ')} and ${all.length - 3} more` : all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}` : all[0] ?? '';
}
