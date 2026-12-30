#!/usr/bin/env node
/**
 * Corrects soups, stews, curries, porridges, noodles, boiled dumplings and plates whose recipe left out the
 * cooking water. A bowl held the right calories, but 100 g of it held too many, which matters when food is
 * weighed or scanned. Also replaces raw pork belly with cooked, and crispy noodles with boiled ones.
 *
 * Moisture floors come from measured records of the same kind (USDA, UK CoFID, Australia, FAO West Africa).
 * On a plate such as "egusi soup with rice" only the soup gains water; the rice keeps its own.
 * Safe to run again. `--write` saves, `--list` prints every change.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const SKIP = /cookie|biscuit|cracker|crisp|snack|spice|seasoning|powder|paste\b|peppered snail|sopa paraguaya|\bchai\b|masala peanuts|garam|puff|patt(y|ies)|empanada|samosa|kachori|bolani|curry roll|satay|suya|kebab|skewer|katsu|cutlet|\bballs?\b|\bcakes?\b|sandwich|burger|\bpies?\b|pizza|taco|quesadilla|bread bowl|fried yam|chips|churma|nachos|omelet|toast\b|pudding|waffle|sizzling|tandoori|tikka(?! masala)|chutney|pickle|salad|sabzi|dry\b|jerky|hot ?dog|currywurst|wrap\b|harissa paste|sambal|porridge oats|baked oat|caldo de cana|ajoblanco|zupa|\bfunge\b/i;
const DUMPLING = /jiaozi|\bmomos?\b|\bmant[yi]\b|\bbuuz\b|pelmeni|pierogi|perogies|varen[iy]k|khinkali|kalduny|siu mai|har gow|xiaolongbao|shengjian|soup dumplings|žlikrofi|zlikrofi|kniddelen|bouchons|dan wake|idli|coconut dumplings|dhokla/i;
const NOODLE = /biang|liangpi|banh cuon|cheung fun|soon kueh|idiyappam|string hopper|\bputtu\b|\bpittu\b|pan mee|khao soi noodles/i;
const STIFF = /\bfonio\b|amiwo|kabato|\bakple\b|p[âa]te rouge|corn fufu|fung(ee|i)\b|aprapransa|ga'at|\bgenfo\b|\bsoor\b|sidvudvu|a[s]+eeda|\basida\b/i;
const THICK = /peanut|groundnut|mancarra|mafe|maf[ée]\b|egusi|ogbono|banga|\bowo\b|achu|atama|afang|\beru\b|\boha\b|owerri|bitterleaf|palm (butter|nut)|cassava leaf|chabeu|okra|edikang|fisherman|abak|nsala|ndol|gombo|draw soup|white soup|yellow soup|efo riro|black soup/i;
const BREAD_PLATE = /kikomando|chana (with )?puri|dholl puri with|gourrassa|halwa puri|ovocn[eé] knedl/i;
const SOUP = /\b(soups?|broth|chowder|bisque|borscht|minestrone|caldo|sopa|tom yum|shorba|chorba|harira|potage|ciorb[ăa])\b/i;
const BOWL = /noodle|ramen|\bpho\b|laksa|udon|soba|khao|mee\b|dumpling|matzo|bean|lentil|dhal|\bdal\b|pea\b|goulash|gul[aá]š|fasole|fasule|adasi|rice|momo|dograma/i;
const STEW = /\bstews?\b|curry|goulash|gul[aá]š|tagine|tajine|gumbo|korma|rendang|vindaloo|madras|rogan josh|fesenjan|ayamase|satsivi|marqa|massaman|panang/i;
const PORRIDGE = /porridge|congee|oatmeal/i;
const PLATE = /\bwith\b|\band\b|served|fufu|\beba\b|pounded/i;
const STAPLE = /^(rice\b|cassava|yam\b|cocoyam|taro|plantain|bananas?\b|bread|semolina|cornmeal|wheat flour|couscous|bulgur|potato.*(mashed|french)|tortilla|sorghum|millet|rolls)/i;
/** Fraction of its weight that each dry staple takes up when cooked, from the measured cooked food. */
const DRY = [[/rice flour|flour, rice/i, 1.5], [/cornmeal|corn flour|masa|sorghum|millet|teff|^fonio(?!.*(cooked|boiled|steamed))/i, 1.67], [/wheat flour|semolina|barley flour/i, 0.45]];
const STIFF_WHEAT = 1.5;

const round = (v, d) => (v == null ? v : Number(v.toFixed(d)));
const read = (p) => { const path = new URL(`../public/data/${p}`, import.meta.url); const text = readFileSync(path, 'utf8'); const file = JSON.parse(text); if (JSON.stringify(file) !== text.trimEnd()) throw new Error(`${p} has another layout: check before writing.`); return { path, file }; };
const main = read('foods.json'), more = read('foods-more.json');
const all = [...main.file.foods, ...more.file.foods];
const byKey = new Map(all.filter((f) => f[10] !== 'r').map((f) => [String(f[0]), f]));
const solidsOf = (f) => (f[4] ?? 0) + (f[6] ?? 0) + (f[7] ?? 0) + 1.3;
const log = [];
const parse = (f) => {
  const m = /per ([\d.]+) g cooked: (.*)$/s.exec(f[12] ?? ''); if (!m) return null;
  return { weight: Number(m[1]), parts: [...m[2].matchAll(/(?:^|; )([\d.]+) g (.+?) \[(?:USDA|FAO|[A-Za-z ]+) ([^\]]+)\]/g)].map((x) => ({ g: Number(x[1]), name: x[2], key: x[3], rec: byKey.get(x[3]) })) };
};

/** Ingredients that were the wrong record: [recorded key, right key, only where the dish name matches]. */
const SWAPS = [
  ['167812', '2705901', (f) => !/salo\b|crisse/i.test(f[1])], // raw pork belly (518 kcal) -> cooked (404)
  ['MEAL', 'KENKEY', (f) => /kenkey/i.test(f[1]) && !/^ice/i.test(f[1])], // dry cornmeal -> kenkey as eaten
  ['CHOW', 'RICE', (f) => /chow mein/i.test(f[1]) && /vegan/i.test(f[1])], // the same without egg
  ['CHOW', 'EGG', (f) => /chow mein/i.test(f[1]) && !/vegan/i.test(f[1])], // crispy fried noodles (471 kcal) -> boiled egg noodles
];
const crispy = all.find((f) => f[10] === 's' && /^Noodles, chinese, chow mein$/i.test(f[1])), egg = all.find((f) => f[10] === 's' && /^Noodles, egg, cooked, enriched, with added salt$/i.test(f[1]));
const NAMED = { CHOW: crispy, EGG: egg, RICE: all.find((f) => f[10] === 's' && /^Rice noodles, cooked$/i.test(f[1])), MEAL: all.find((f) => f[10] === 's' && /^Cornmeal, degermed, enriched, white$/i.test(f[1])), KENKEY: all.find((f) => f[10] === 'w' && /^Maize dough, fermented \(kenkey\)/i.test(f[1])) };
const tag = (f) => `[${f[10] === 'w' ? 'FAO' : 'USDA'} ${f[0]}]`;
for (const f of all) {
  if (f[10] !== 'r') continue;
  for (const [a, b, ok] of SWAPS) {
    const was = NAMED[a] ?? byKey.get(a), to = NAMED[b] ?? byKey.get(b);
    if (!was || !to) throw new Error(`Missing record ${a} or ${b}`);
    if (!f[12]?.includes(` ${was[0]}]`) || !ok(f)) continue;
    const { weight, parts } = parse(f), g = parts.filter((p) => p.key === String(was[0])).reduce((t, p) => t + p.g, 0), k0 = f[5];
    const add = (v, i, x, y, d) => (v == null ? null : x == null || y == null ? v : round(Math.max(0, v + ((y - x) * g) / weight), d));
    for (const i of [4, 5, 6, 7, 8]) f[i] = add(f[i], i, was[i], to[i], i === 5 ? 0 : 2);
    f[11] = f[11]?.map((v, i) => add(v, i, was[11]?.[i], to[11]?.[i], 3)); // then run fix-dish-nutrients.mjs, which hides what is no longer known
    f[12] = f[12].replaceAll(`${was[1]} ${tag(was)}`, `${to[1]} ${tag(to)}`);
    log.push(['swap', f[0], f[1], k0, f[5], f[9][0]?.[1], f[9][0]?.[1], to[1]]);
  }
}

/** Plates stored as a dish beside a staple: [the dish, its grams on the plate]. They follow that dish. */
const PLATES = { r302: ['r301', 200], r3278: ['r3195', 200], r3279: ['r3196', 200], r3280: ['r3197', 200], r274: ['r031', 150], r3270: ['r3090', 150], r3271: ['r3091', 150], r3272: ['r3092', 150] };
const grew = new Map();
/** Adds water to a dish: heavier servings, the same calories in each. */
function dilute(f, weight, gain, why) {
  const next = weight + gain, q = weight / next, was = [f[5], f[9][0]?.[1]];
  for (const i of [4, 5, 6, 7, 8]) f[i] = round(f[i] == null ? null : f[i] * q, i === 5 ? 0 : 2);
  f[11] = f[11]?.map((v) => (v == null ? v : round(v * q, 3)));
  f[9] = f[9].map(([label, g]) => [label, Math.round(g / q)]);
  f[12] = f[12].replace(/per [\d.]+ g cooked:/, `per ${Math.round(next)} g cooked:`);
  grew.set(f[0], 1 / q);
  log.push([why, f[0], f[1], was[0], f[5], was[1], f[9][0]?.[1], '']);
}
for (const f of all) {
  if (f[10] !== 'r' || f[5] == null || SKIP.test(f[1]) || f[0] in PLATES) continue;
  const p = parse(f); if (!p || !p.parts.length || p.parts.some((x) => !x.rec)) continue;
  const { weight, parts } = p, name = f[1];
  const raw = parts.reduce((t, x) => t + x.g, 0);
  if (weight < raw * 0.99 && PLATE.test(name.replace(/ \(.*/, '')) && parts.filter((x) => STAPLE.test(x.name)).reduce((t, x) => t + x.g, 0) > raw / 4) continue; // an older plate: its staple was already weighed cooked
  const extra = weight - raw; // below zero when the pot boiled down
  const water = parts.filter((x) => /^(beverages, water|water)|^soup, stock|broth/i.test(x.name)).reduce((t, x) => t + x.g, 0) + Math.max(0, extra);
  const thirst = parts.reduce((t, x) => { const d = 100 - solidsOf(x.rec) < 30 && DRY.find(([re]) => re.test(x.name)); return t + (d ? x.g * d[1] : 0); }, 0);
  const flour = parts.filter((x) => /flour|semolina/i.test(x.name) && 100 - solidsOf(x.rec) < 30).reduce((t, x) => t + x.g, 0);
  let gain = 0, why = 'staple';
  const need = (n, w) => { if (n > gain) { gain = n; why = w; } };
  const wetFloor = (floor, w, list = parts, had = extra) => { const s = list.reduce((t, x) => t + (x.g * solidsOf(x.rec)) / 100, 0), g = list.reduce((t, x) => t + x.g, 0) + had; need((s * 100) / (100 - floor) - g, `${w} ${floor}`); };
  if (DUMPLING.test(name) && !SOUP.test(name.replace(/soup (dumplings|buns)|\(soup momo\)/i, ''))) wetFloor(57, 'dumpling');
  else if (NOODLE.test(name)) need(thirst - water, 'noodle');
  else if (BREAD_PLATE.test(name)) need(thirst - water, 'bread plate');
  else if (STIFF.test(name)) need(thirst + flour * (STIFF_WHEAT - 0.45) - water, 'stiff');
  else {
    const plate = PLATE.test(name) || /gumbo/i.test(name), wet = plate ? parts.filter((x) => !STAPLE.test(x.name)) : parts;
    const isSoup = SOUP.test(name), floor = PORRIDGE.test(name) ? 70 : /gumbo/i.test(name) ? 80 : THICK.test(name) && (isSoup || STEW.test(name)) ? 69 : isSoup ? (BOWL.test(name) || parts.some((x) => /noodle|pasta|beans|lentil|chickpea|rice/i.test(x.name)) ? 73 : 80) : STEW.test(name) ? 60 : 0;
    if (floor && wet.length) {
      // Water listed for a dry staple on the plate (eba, semolina) belongs to the staple, not to the soup.
      const dryStaple = plate && parts.some((x) => STAPLE.test(x.name) && 100 - solidsOf(x.rec) < 30);
      const list = dryStaple ? wet.filter((x) => !/^beverages, water/i.test(x.name)) : wet;
      wetFloor(floor, PORRIDGE.test(name) ? 'porridge' : isSoup ? 'soup' : 'stew', list, dryStaple ? 0 : extra);
      if (dryStaple) { const spare = Math.max(0, water - thirst); gain = Math.max(0, gain - spare); }
      if (flour && dryStaple) gain += Math.max(0, thirst - water);
    }
  }
  if (gain < 0.05 * weight) continue;
  dilute(f, weight, gain, why);
}
for (const [id, [base, grams]] of Object.entries(PLATES)) {
  const f = all.find((x) => x[0] === id), k = grew.get(base);
  if (f && k) { const { weight } = parse(f); dilute(f, weight, (weight / 450) * grams * (k - 1), 'plate'); }
}
if (process.argv.includes('--write')) for (const x of [main, more]) writeFileSync(x.path, JSON.stringify(x.file));
console.log(`${log.length} changes ${process.argv.includes('--write') ? 'saved' : 'previewed'}`);
if (process.argv.includes('--list')) for (const l of log) console.log(l.join(' | '));
