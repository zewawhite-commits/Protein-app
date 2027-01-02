/**
 * Shop prices for a grocery list, in the USA, Canada and the UAE only: the government's average price first,
 * then what shoppers in that country recorded (Open Prices). A price the person typed always wins. No record means no price: nothing is guessed or converted.
 */
import { useEffect, useMemo, useState } from 'react';
import { eachWeight, lineCost, toBuy, type GroceryItem } from './grocery';
import { priceTag, type ShopPrice } from './priceTags';
import { PRICED, SHOP_COUNTRIES } from './shopCountry';
import { OFFICIAL_PRICES } from '@/data/officialPrices';

const KEY = 'nutivili-shop-prices-3', WEEK = 7 * 864e5;
type Kept = Record<string, { at: number; price: ShopPrice | null }>;
const read = (): Kept => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } };

const PUBLISHER: Record<string, string> = { US: 'U.S. Bureau of Labor Statistics', CA: 'Statistics Canada', AE: 'UAE Ministry of Economy and Tourism' };
const YEAR = 366 * 864e5;
/** A kind the published average doesn't cover: brown sugar isn't white sugar, and frozen isn't fresh. */
const OTHER_KIND: [RegExp, RegExp][] = [
  [/./, /\b(organic|frozen|smoked|cooked|roasted)\b/], [/^(?!canned)/, /\b(tin(ned)?|can(ned)?)\b/], [/^rices/, /\b(red|black|wild|sticky|sushi|risotto|arborio|paper|noodles?|vermicelli|flour|flakes|cakes?|crackers?|vinegar|wine|bran|cauliflower)\b/],
  [/^breads$/, /\b(chapatt?i|roti|naan|nan|pitt?a|tortillas?|flatbread|lavash|injera|paratha|crumbs|french|baguette|brioche|garlic|banana|corn)\b/],
  [/^wheat-flours$/, /\b(cassava|sorghum|millet|rice|corn|maize|almond|coconut|oats?|spelt|buckwheat|semolina|plantain|yam|teff|chickpea|gram|tapioca|potato|soya?|fonio|barley|quinoa|banana|bean|lentil)\b/],
  [/^tomatoes$/, /\b(cherry|sun.?dried|dried|pur[eé]e|paste|sauce|ketchup|juice)\b/], [/^(chicken-eggs)$/, /\b(quail|duck|goose|powder(ed)?|whites?|yolks?)\b/],
  [/^(breads|wheat-flours|dry-pastas|spaghetti)$/, /\b(whole|wholemeal|wholewheat|brown|multigrain|granary|rye|sourdough|gluten)\b/], [/^sugars$/, /\b(brown|icing|powdered|coconut|cane|demerara|palm)\b/],
];
/** The government's average for this food in this country. Null when it isn't published, isn't quite this food, or is over a year old. */
export function officialPrice(name: string, code: string, now = Date.now()): ShopPrice | null {
  const tag = priceTag(name), n = name.toLowerCase(), table = OFFICIAL_PRICES[code], cur = SHOP_COUNTRIES.find((c) => c.code === code)?.cur;
  if (!tag || !table || !cur || OTHER_KIND.some(([t, re]) => t.test(tag) && re.test(n))) return null;
  // The USA publishes legs with the bone in, Canada thighs: neither stands in for the other.
  if (tag === 'chicken-thighs' && !(code === 'US' ? /\blegs?\b/ : /\bthighs?\b/).test(n)) return null;
  const hit = table[tag === 'rices' && /\bbrown\b/.test(n) ? 'rices:brown' : tag];
  if (!hit) return null;
  const [amount, per, month, basis] = hit, day = `${month}-01`;
  if (now - Date.parse(day) > YEAR) return null;
  return { amount, per, cur, count: 0, low: amount, high: amount, from: day, to: day, official: PUBLISHER[code], basis };
}

/** What the amount still to buy costs at a recent shop price. Null when the units can't be compared honestly. */
export function estimate(x: Pick<GroceryItem, 'name' | 'qty' | 'pantryQty' | 'unit'>, p: ShopPrice): number | null {
  const q = toBuy(x);
  if (!(q > 0)) return null;
  const each = eachWeight(x.name);
  const count = x.unit === 'pcs' ? q : x.unit === 'dozen' ? q * 12 : null;
  const oil = /\b(oil|ghee)\b/i.test(x.name), milk = /\bmilk\b/i.test(x.name), perMl = oil ? 0.92 : milk ? 1.03 : null;
  const grams = x.unit === 'g' ? q : x.unit === 'kg' ? q * 1000 : count != null && each ? count * each : null;
  const ml = x.unit === 'ml' ? q : x.unit === 'L' ? q * 1000 : null;
  if (p.per === 'each') return count != null ? count * p.amount : grams != null && each ? Math.max(1, Math.round(grams / each)) * p.amount : null;
  if (p.per === 'kg') { const g = grams ?? (ml != null && perMl ? ml * perMl : null); return g == null ? null : (g / 1000) * p.amount; }
  const m = ml ?? (grams != null && perMl ? grams / perMl : null);
  return m == null ? null : (m / 1000) * p.amount;
}

/** The list's cost: the person's own prices first, then recent shop prices for the rest. */
export function costWith(items: GroceryItem[], cur: string, shop: Map<string, ShopPrice>): { total: number; mine: number; shop: number; of: number } {
  const out = { total: 0, mine: 0, shop: 0, of: 0 };
  for (const x of items) {
    if (x.atHome) continue;
    out.of++;
    const own = lineCost(x, cur);
    if (own != null) { out.total += own; out.mine++; continue; }
    const p = shop.get(x.id), e = p && p.cur === cur ? estimate(x, p) : null;
    if (e != null) { out.total += e; out.shop++; }
  }
  return out;
}

/** Shop prices by item. Government averages come with the app; the rest are asked for quietly (three at a time) and kept on the phone for a week. */
export function useShopPrices(items: GroceryItem[], country?: { code: string; cur: string }): Map<string, ShopPrice> {
  const [kept, setKept] = useState<Kept>(read);
  const code = country && PRICED.has(country.code) ? country.code : undefined;
  const need = useMemo(() => (code ? [...new Set(items.filter((x) => !officialPrice(x.name, code)).map((x) => priceTag(x.name)).filter((t): t is string => !!t))].sort().join('|') : ''), [items, code]);
  useEffect(() => {
    if (!need || !code || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
    const ctl = new AbortController();
    const have = read();
    const todo = need.split('|').filter((t) => !(Date.now() - (have[`${code}|${t}`]?.at ?? 0) < WEEK)).slice(0, 40);
    let stop = false;
    const work = async () => {
      for (let t = todo.shift(); t && !stop; t = todo.shift()) {
        try {
          const res = await fetch(`/api/foods?price=${t}&country=${code}`, { signal: ctl.signal });
          if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) { stop = true; return; }
          const d = (await res.json()) as { price?: ShopPrice | null; unavailable?: boolean };
          if (d.price === undefined || d.unavailable) continue;
          const all = Object.fromEntries(Object.entries(read()).filter(([, v]) => Date.now() - v.at < WEEK));
          all[`${code}|${t}`] = { at: Date.now(), price: d.price };
          try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* storage full: this visit still has it */ }
          setKept((k) => ({ ...k, [`${code}|${t}`]: all[`${code}|${t}`] }));
        } catch { stop = true; }
      }
    };
    void Promise.all([work(), work(), work()]);
    return () => { stop = true; ctl.abort(); };
  }, [need, code]);
  return useMemo(() => {
    const m = new Map<string, ShopPrice>();
    if (code) for (const x of items) { const t = priceTag(x.name), p = officialPrice(x.name, code) ?? (t ? kept[`${code}|${t}`]?.price : null); if (p) m.set(x.id, p); }
    return m;
  }, [items, code, kept]);
}
