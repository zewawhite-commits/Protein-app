/**
 * Where the person shops, and the currency that goes with it. Prices are the ones a person types in, or
 * shop prices from that country (shopPrices.ts). They are
 * never guessed, and never converted from another country's money: a price in pounds is simply not part
 * of a total in cedis.
 */
export interface ShopCountry { code: string; name: string; cur: string }
export const SHOP_COUNTRIES: ShopCountry[] = ([
  ['US', 'United States', 'USD'], ['GB', 'United Kingdom', 'GBP'], ['GH', 'Ghana', 'GHS'], ['NG', 'Nigeria', 'NGN'], ['AU', 'Australia', 'AUD'], ['BR', 'Brazil', 'BRL'], ['CM', 'Cameroon', 'XAF'], ['CA', 'Canada', 'CAD'],
  ['CN', 'China', 'CNY'], ['CI', 'Côte d’Ivoire', 'XOF'], ['EG', 'Egypt', 'EGP'], ['ET', 'Ethiopia', 'ETB'], ['FR', 'France', 'EUR'], ['GM', 'Gambia', 'GMD'], ['DE', 'Germany', 'EUR'], ['IN', 'India', 'INR'], ['ID', 'Indonesia', 'IDR'],
  ['IE', 'Ireland', 'EUR'], ['IT', 'Italy', 'EUR'], ['JM', 'Jamaica', 'JMD'], ['JP', 'Japan', 'JPY'], ['KE', 'Kenya', 'KES'], ['LR', 'Liberia', 'LRD'], ['MY', 'Malaysia', 'MYR'], ['MX', 'Mexico', 'MXN'], ['MA', 'Morocco', 'MAD'],
  ['NL', 'Netherlands', 'EUR'], ['NZ', 'New Zealand', 'NZD'], ['PK', 'Pakistan', 'PKR'], ['PH', 'Philippines', 'PHP'], ['PT', 'Portugal', 'EUR'], ['RW', 'Rwanda', 'RWF'], ['SA', 'Saudi Arabia', 'SAR'], ['SN', 'Senegal', 'XOF'],
  ['SL', 'Sierra Leone', 'SLE'], ['SG', 'Singapore', 'SGD'], ['ZA', 'South Africa', 'ZAR'], ['ES', 'Spain', 'EUR'], ['TZ', 'Tanzania', 'TZS'], ['TG', 'Togo', 'XOF'], ['TT', 'Trinidad and Tobago', 'TTD'], ['TR', 'Turkey', 'TRY'], ['UG', 'Uganda', 'UGX'], ['AE', 'Dubai (UAE)', 'AED'],
] as const).map(([code, name, cur]) => ({ code, name, cur }));

/** Prices are only shown to customers in these countries. Everyone else sees the list without prices. */
export const PRICED = new Set(['US', 'CA', 'AE']);
const PRICED_COUNTRIES = SHOP_COUNTRIES.filter((c) => PRICED.has(c.code));

/** The country chosen in Grocery, else the one in the person's profile. Never guessed from the phone: people travel. */
export function shopCountry(chosen: string | undefined, profileCountry: string | undefined): ShopCountry | undefined {
  const p = profileCountry?.trim().toLowerCase();
  return SHOP_COUNTRIES.find((c) => c.code === chosen) ?? (p ? SHOP_COUNTRIES.find((c) => c.name.toLowerCase() === p || c.code.toLowerCase() === p || (p === 'uk' && c.code === 'GB') || (p === 'usa' && c.code === 'US') || (/^(uae|dubai|abu dhabi|united arab emirates)$/.test(p) && c.code === 'AE')) : undefined);
}

/** The country whose prices this customer sees: where they live, if it's one of the three (or another of the three they shop in). */
export function pricesFor(chosen: string | undefined, home: string | undefined): ShopCountry | undefined {
  const lives = shopCountry(undefined, home);
  if (!lives || !PRICED.has(lives.code)) return undefined;
  return PRICED_COUNTRIES.find((c) => c.code === chosen) ?? lives;
}
export { PRICED_COUNTRIES };

/** The money the person counts in: their country's, unless they chose another. Typed prices are in this currency and never converted. */
export const inCurrency = (c: ShopCountry | undefined, chosen: string | undefined): ShopCountry | undefined => (c && chosen && CURRENCIES.includes(chosen) ? { ...c, cur: chosen } : c);
export const CURRENCIES = [...new Set(SHOP_COUNTRIES.map((c) => c.cur))].sort();

/** A price as people there say it: per pound in the USA, per kilo elsewhere. */
export const perText = (p: { amount: number; per: 'kg' | 'L' | 'each'; cur: string }): string =>
  p.per === 'each' ? `${money(p.amount, p.cur)} each` : p.per === 'kg' && p.cur === 'USD' ? `${money(p.amount * 0.45359237, p.cur)} per lb` : `${money(p.amount, p.cur)} per ${p.per}`;

/** "the United States", "Canada": the name as it reads in a sentence. */
export const inCountry = (c: ShopCountry): string => (c.code === 'AE' ? 'the UAE' : ['GB', 'US', 'NL', 'PH', 'GM'].includes(c.code) ? `the ${c.name}` : c.name);

export const money = (n: number, cur: string): string => {
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol' }).format(n); } catch { return `${n.toFixed(2)} ${cur}`; }
};
export const moneySign = (cur: string): string => {
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? cur; } catch { return cur; }
};
