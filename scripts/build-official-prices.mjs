/**
 * Government average food prices for the USA, Canada and the UAE → src/data/officialPrices.ts.
 * Run once a month: node scripts/build-official-prices.mjs <folder with Canada's 18100245.csv>
 *
 * USA: Bureau of Labor Statistics average prices, U.S. city average (public domain), downloaded through FRED.
 * Canada: Statistics Canada table 18-10-0245, Canada average (Statistics Canada Open Licence).
 *   https://www150.statcan.gc.ca/n1/tbl/csv/18100245-eng.zip
 * UAE: Ministry of Economy and Tourism, Essential Goods Prices Platform monthly averages, typed in below from
 *   the ministry's own announcement. Only averages: its "lowest price" figures are never used.
 * Every figure is the published one, turned into a price per kilo, litre or item. Nothing is estimated.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const LB = 0.45359237, GAL = 3.785411784;
// category: [series, per, how much one published unit holds, what was priced]
const US = {
  'wheat-flours': ['APU0000701111', 'kg', LB, 'white flour'], rices: ['APU0000701312', 'kg', LB, 'long grain white rice'], spaghetti: ['APU0000701322', 'kg', LB, 'dry pasta'], 'dry-pastas': ['APU0000701322', 'kg', LB, 'dry pasta'],
  breads: ['APU0000702111', 'kg', LB, 'white bread'], 'ground-beef-meats': ['APU0000703112', 'kg', LB, 'ground beef'], 'chicken-thighs': ['APU0000706212', 'kg', LB, 'chicken legs, bone in'], 'chicken-breasts': ['APU0000FF1101', 'kg', LB, 'boneless chicken breast'],
  'chicken-eggs': ['APU0000708111', 'each', 12, 'a dozen large eggs'], 'whole-milks': ['APU0000709112', 'L', GAL, 'a gallon of whole milk'], 'semi-skimmed-milks': ['APU0000FJ1101', 'L', GAL, 'a gallon of low-fat or skim milk'], 'skimmed-milks': ['APU0000FJ1101', 'L', GAL, 'a gallon of low-fat or skim milk'],
  'cheddar-cheese': ['APU0000710212', 'kg', LB, 'cheddar'], yogurts: ['APU0000FJ4101', 'kg', LB / 2, 'an 8 oz yogurt'], butters: ['APU0000FS1101', 'kg', LB, 'stick butter'], bananas: ['APU0000711211', 'kg', LB, 'bananas'],
  oranges: ['APU0000711311', 'kg', LB, 'navel oranges'], lemons: ['APU0000711412', 'kg', LB, 'lemons'], strawberries: ['APU0000711415', 'kg', LB * 0.75, 'a 12 oz pack'], potatoes: ['APU0000712112', 'kg', LB, 'white potatoes'],
  lettuces: ['APU0000712211', 'kg', LB, 'iceberg lettuce'], tomatoes: ['APU0000712311', 'kg', LB, 'field-grown tomatoes'], sugars: ['APU0000715211', 'kg', LB, 'white sugar'],
};
const CA = {
  'ground-beef-meats': ['Ground beef, per kilogram', 'kg', 1, 'ground beef'], 'chicken-breasts': ['Chicken breasts, per kilogram', 'kg', 1, 'chicken breasts'], 'chicken-thighs': ['Chicken thigh, per kilogram', 'kg', 1, 'chicken thighs'], salmons: ['Salmon, per kilogram', 'kg', 1, 'salmon'],
  shrimps: ['Shrimp, 300 grams', 'kg', 0.3, 'a 300 g pack'], 'canned-tunas': ['Canned tuna, 170 grams', 'kg', 0.17, 'a 170 g can'], 'whole-milks': ['Milk, 2 litres', 'L', 2, 'a 2 litre carton of milk'], 'semi-skimmed-milks': ['Milk, 2 litres', 'L', 2, 'a 2 litre carton of milk'], 'skimmed-milks': ['Milk, 2 litres', 'L', 2, 'a 2 litre carton of milk'],
  butters: ['Butter, 454 grams', 'kg', 0.454, 'a 454 g block'], yogurts: ['Yogurt, 500 grams', 'kg', 0.5, 'a 500 g tub'], 'chicken-eggs': ['Eggs, 1 dozen', 'each', 12, 'a dozen eggs'], apples: ['Apples, per kilogram', 'kg', 1, 'loose apples'], oranges: ['Oranges, per kilogram', 'kg', 1, 'loose oranges'],
  bananas: ['Bananas, per kilogram', 'kg', 1, 'bananas'], lemons: ['Lemons, unit', 'each', 1, 'one lemon'], limes: ['Limes, unit', 'each', 1, 'one lime'], grapes: ['Grapes, per kilogram', 'kg', 1, 'grapes'], strawberries: ['Strawberries, 454 grams', 'kg', 0.454, 'a 454 g pack'], avocados: ['Avocado, unit', 'each', 1, 'one avocado'],
  potatoes: ['Potatoes, per kilogram', 'kg', 1, 'loose potatoes; big bags cost less'], 'sweet-potatoes-and-their-products': ['Sweet potatoes, per kilogram', 'kg', 1, 'sweet potatoes'], tomatoes: ['Tomatoes, per kilogram', 'kg', 1, 'tomatoes'], cabbages: ['Cabbage, per kilogram', 'kg', 1, 'cabbage'],
  carrots: ['Carrots, 1.36 kilograms', 'kg', 1.36, 'a 1.36 kg bag'], onions: ['Onions, per kilogram', 'kg', 1, 'loose onions; bags cost less'], cucumbers: ['Cucumber, unit', 'each', 1, 'one cucumber'], mushrooms: ['Mushrooms, 227 grams', 'kg', 0.227, 'a 227 g pack'], lettuces: ['Iceberg lettuce, unit', 'each', 1, 'one iceberg lettuce'],
  broccoli: ['Broccoli, unit', 'each', 1, 'one broccoli'], 'sweet-peppers': ['Peppers, per kilogram', 'kg', 1, 'peppers'], breads: ['White bread, 675 grams', 'kg', 0.675, 'a 675 g white loaf'], 'dry-pastas': ['Dry or fresh pasta, 500 grams', 'kg', 0.5, 'a 500 g pack of pasta'], spaghetti: ['Dry or fresh pasta, 500 grams', 'kg', 0.5, 'a 500 g pack of pasta'],
  rices: ['White rice, 2 kilograms', 'kg', 2, 'a 2 kg bag of white rice'], 'rices:brown': ['Brown rice, 900 grams', 'kg', 0.9, 'a 900 g bag of brown rice'], 'wheat-flours': ['Wheat flour, 2.5 kilograms', 'kg', 2.5, 'a 2.5 kg bag'], sugars: ['White sugar, 2 kilograms', 'kg', 2, 'a 2 kg bag of white sugar'],
  'vegetable-oils': ['Vegetable oil, 3 litres', 'L', 3, 'a 3 litre bottle'], 'olive-oils': ['Olive oil, 1 litre', 'L', 1, 'a 1 litre bottle'], 'peanut-butters': ['Peanut butter, 1 kilogram', 'kg', 1, 'a 1 kg jar'], lentils: ['Dried lentils, 900 grams', 'kg', 0.9, 'a 900 g bag, dried'], 'red-lentils': ['Dried lentils, 900 grams', 'kg', 0.9, 'a 900 g bag, dried'],
  almonds: ['Almonds, 200 grams', 'kg', 0.2, 'a 200 g pack'], peanuts: ['Peanuts, 450 grams', 'kg', 0.45, 'a 450 g pack'],
};
// August 2026: https://www.moet.gov.ae/en/-/ministry-of-economy-and-tourism-publishes-august-2026-monthly-price-monitoring-table-for-key-commodities-via-the-essential-goods-prices-platform-
const AE_MONTH = '2026-08';
const AE = {
  'basmati-rices': [16.62, 'kg', 1, 'a 1 kg pack'], 'wheat-flours': [7.76, 'kg', 1, 'a 1 kg pack'], 'whole-milks': [9.46, 'L', 1, 'a 1 litre pack, full fat'], yogurts: [1.97, 'kg', 0.17, 'a 170 g pack'],
  'sunflower-oils': [19.31, 'L', 1, 'a 1 litre bottle'], 'chicken-eggs': [22.97, 'each', 30, 'a tray of 30 white eggs'], sugars: [8.75, 'kg', 1, 'a 1 kg pack'],
};
const round = (n) => Math.round(n * 1e4) / 1e4;
/** A figure older than this isn't used: some foods are only priced in season. */
const OLDEST_MONTHS = 4;
const months = (m) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7));

async function usa() {
  const ids = [...new Set(Object.values(US).map((x) => x[0]))], last = {};
  for (let i = 0; i < ids.length; i += 8) {
    const res = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${ids.slice(i, i + 8).join(',')}`, { signal: AbortSignal.timeout(45000) });
    if (!res.ok) throw new Error(`FRED ${res.status}`);
    const [head, ...rows] = (await res.text()).trim().split(/\r?\n/).map((l) => l.split(','));
    for (const r of rows) head.forEach((id, k) => { const v = Number(r[k]); if (k && r[k] && v > 0) last[id] = [v, r[0].slice(0, 7)]; });
  }
  const newest = Math.max(...Object.values(last).map(([, m]) => months(m)));
  return Object.fromEntries(Object.entries(US).flatMap(([tag, [id, per, size, basis]]) => {
    if (!last[id]) throw new Error(`No US price for ${tag}`);
    const [v, m] = last[id];
    if (newest - months(m) > OLDEST_MONTHS) { console.log('US left out, too old:', tag, m); return []; }
    return [[tag, [round(v / size), per, m, basis]]];
  }));
}
function canada(dir) {
  const rows = readFileSync(join(dir, '18100245.csv'), 'utf8').trim().split(/\r?\n/).map((l) => [...l.matchAll(/("([^"]*)"|[^,]*)(,|$)/g)].map((m) => (m[2] ?? m[1]).trim()));
  const h = Object.fromEntries(rows[0].map((k, i) => [k.replace(/^\ufeff"?/, ''), i])), last = {};
  for (const r of rows.slice(1)) if (r[h.GEO] === 'Canada' && Number(r[h.VALUE]) > 0 && !(last[r[h.Products]]?.[1] > r[1 - 1])) last[r[h.Products]] = [Number(r[h.VALUE]), r[0].replace(/^\ufeff/, '')];
  return Object.fromEntries(Object.entries(CA).map(([tag, [name, per, size, basis]]) => {
    if (!last[name]) throw new Error(`No Canadian price for ${name}`);
    return [tag, [round(last[name][0] / size), per, last[name][1], basis]];
  }));
}
const out = { US: await usa(), CA: canada(process.argv[2]), AE: Object.fromEntries(Object.entries(AE).map(([t, [v, per, size, basis]]) => [t, [round(v / size), per, AE_MONTH, basis]])) };
const body = Object.entries(out).map(([c, t]) => `  ${c}: {\n${Object.entries(t).map(([k, v]) => `    '${k}': [${v.map((x) => (typeof x === 'number' ? x : `'${x}'`)).join(', ')}],`).join('\n')}\n  },`).join('\n');
writeFileSync('src/data/officialPrices.ts', `/** Made by scripts/build-official-prices.mjs from government figures. Don't edit by hand. [price per unit, unit, month, what was priced] */\nexport type Official = [amount: number, per: 'kg' | 'L' | 'each', month: string, basis: string];\nexport const OFFICIAL_PRICES: Record<string, Record<string, Official>> = {\n${body}\n};\n`);
console.log(Object.entries(out).map(([c, t]) => `${c} ${Object.keys(t).length}`).join(', '));
