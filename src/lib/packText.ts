/** Names and brands as written by the people who add products: web codes undone, and a pack size isn't a brand. */
const CODES: Record<string, string> = { quot: '"', amp: '&', lt: '<', gt: '>', apos: "'", nbsp: ' ', '#39': "'", '#039': "'" };
export const plainText = (s?: string | null): string => {
  let t = s ?? '';
  for (let i = 0; i < 2 && t.includes('&'); i++) t = t.replace(/&(quot|amp|lt|gt|apos|nbsp|#0?39);/g, (_, c: string) => CODES[c]);
  t = t.replace(/\s+/g, ' ').trim();
  // A quote mark left on its own at an end is a slip.
  return (t.match(/"/g) ?? []).length % 2 ? t.replace(/^"|"$/, '').trim() : t;
};
const SIZE = /^\d+([.,]\d+)?\s*(g|gr|kg|mg|ml|cl|l|lt|oz|lb|fl oz)?\.?$/i;
export const packBrand = (brands?: string | null): string => plainText((brands ?? '').split(',').map((b) => b.replace(/^\s*[a-z]{2}:\s*/, '').trim()).find((b) => b && !SIZE.test(b)));
