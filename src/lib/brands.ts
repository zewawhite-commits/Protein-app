/**
 * Brands that are only ever a brand, for product records that leave the brand empty ("OREO Original" with no brand).
 * Words that also mean something else (Mars, Total, Wonder, Dove) stay out: a wrong brand is worse than none.
 * Used only when the product's name starts with the brand.
 */
const NAMES = `Almarai|Alpro|Aptamil|Barilla|Ben & Jerry's|Bisquick|Cadbury|Campbell's|Capri Sun|Cheerios|Cheetos|Chobani|Coca-Cola|Cup Noodles|Danone|De Cecco|Dr Pepper|Doritos|Fage|Fanta|Ferrero Rocher|Fritos|Gatorade|Gerber|Ghirardelli|Goya|Haagen-Dazs|Häagen-Dazs|Haribo|Heinz|Hellmann's|Hershey's|Indomie|Kellogg's|Kikkoman|Kinder|KitKat|Kit Kat|Knorr|Lavazza|Lay's|Lindt|Lipton|Lucozade|Maggi|Maltesers|Milka|Mirinda|Monster Energy|Myprotein|Nescafé|Nescafe|Nespresso|Nesquik|Nestlé|Nestle|Nongshim|Nutella|Oatly|Oreo|Pepsi|Pepperidge Farm|Perrier|Philadelphia|Pillsbury|Pocky|Powerade|Pringles|Quorn|Red Bull|Reese's|Ribena|Ruffles|San Pellegrino|Skippy|Skittles|Snickers|Sprite|Tim Tam|Toblerone|Tropicana|Twix|Vegemite|Weetabix|Yakult|Yoplait`
  .split('|');
const flat = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/['’.]/g, '').replace(/[^a-z0-9&]+/g, ' ').trim();
const BY_KEY = NAMES.map((n) => [flat(n), n] as const).sort((a, b) => b[0].length - a[0].length);

/** The brand a product's name starts with, when it's one of these. */
export function brandInName(name: string): string {
  const key = `${flat(name)} `;
  return BY_KEY.find(([k]) => key.startsWith(`${k} `))?.[1] ?? '';
}
