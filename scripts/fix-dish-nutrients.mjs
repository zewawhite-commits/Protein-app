/**
 * Every dish we calculate must equal the sum of its own ingredients, for every nutrient.
 *
 *  - The vitamins, minerals, sugars and fat types of a dish are worked out again from its ingredient list. When the
 *    stored number is off (an ingredient was swapped later), the worked-out one replaces it.
 *  - A nutrient is only shown when at least 90% of the dish, by weight, has a known value. Otherwise it's unknown
 *    (null), never a number that is quietly too low. Water counts as known: it has none.
 *  - Fat types can't add up to more than the fat. Where a source record says so, the ones that can't be right are
 *    left unknown.
 *
 * Usage: node scripts/fix-dish-nutrients.mjs [--write]   (running it twice changes nothing the second time)
 */
import { readFileSync, writeFileSync } from 'node:fs';

const DIR = new URL('../public/data/', import.meta.url);
const files = ['foods.json', 'foods-more.json'].map((f) => ({ f, d: JSON.parse(readFileSync(new URL(f, DIR), 'utf8')) }));
const X = files[0].d.extraFields;
const all = files.flatMap((x) => x.d.foods);
const byId = new Map(all.filter((r) => r[10] !== 'r').map((r) => [String(r[0]), r]));
const DP = { satFat: 2, monoFat: 2, polyFat: 2, transFat: 2, omega3: 2, omega6: 2 };
const round = (v, n) => { const p = 10 ** (DP[n] ?? 2); return Math.round(v * p) / p; };
const names = [];
const FATS = ['satFat', 'monoFat', 'polyFat'].map((n) => X.indexOf(n));
const count = { fixed: {}, hidden: {}, filled: {}, unknown: 0 };
const tick = (o, n) => { o[n] = (o[n] ?? 0) + 1; };

/**
 * Fat types that add up to clearly more than the fat (USDA's 72% lean ground pork lists 29.6 g of monounsaturated
 * fat in 32.9 g of fat). The unsaturated ones can't be trusted, so they become unknown; so does the saturated one if
 * it is more than the fat itself. Trans fat isn't added: tables already count it inside the other types.
 */
function fitFats(r) {
  const e = r[11]; if (!e) return;
  const [sat, mono, poly] = FATS.map((i) => e[i] ?? 0), fat = r[6] ?? 0;
  if (sat + mono + poly <= fat * 1.1 + 0.5) return;
  for (const n of ['monoFat', 'polyFat', 'omega3', 'omega6']) e[X.indexOf(n)] = null;
  if (sat > fat + 0.3) e[FATS[0]] = null;
  count.unknown++;
  names.push(`${r[10]} ${r[1]}`);
}
for (const r of all) if (r[10] !== 'r') fitFats(r);

for (const r of all) {
  if (r[10] !== 'r') continue;
  const m = /per ([\d.]+) g[^:]*: ([\s\S]*)/.exec(r[12] ?? '');
  if (!m) continue;
  const list = [...m[2].matchAll(/(?:^|; )([\d.]+) g .+?\[(?:USDA|UK|AU|MADE|NG) ([^\]]+)\]/g)].map((x) => ({ g: +x[1], rec: byId.get(x[2]) }));
  if (!list.length || list.some((x) => !x.rec)) continue;
  const total = list.reduce((t, x) => t + x.g, 0), weight = +m[1];
  r[11] ??= X.map(() => null);
  while (r[11].length < X.length) r[11].push(null);
  X.forEach((n, i) => {
    if (n === 'addedSugar') return; // no source lists it for ingredients
    let known = 0, sum = 0;
    for (const x of list) {
      const v = x.rec[11]?.[i];
      const plainWater = !x.rec[5] && /water/i.test(x.rec[1]);
      if (v != null) { known += x.g; sum += x.g * v; } else if (plainWater) known += x.g;
    }
    const now = r[11][i], want = known / total >= 0.9 ? round(sum / weight, n) : null;
    if (want == null) { if (now != null) { r[11][i] = null; tick(count.hidden, n); } return; }
    if (now == null) { r[11][i] = want; tick(count.filled, n); return; }
    if (Math.abs(now - want) > 0.03 * Math.max(now, want) + 0.02) { r[11][i] = want; tick(count.fixed, n); }
  });
  fitFats(r);
}
console.log(JSON.stringify(count, null, 1));
if (process.argv.includes('--list')) console.log(names.join('\n'));
if (process.argv.includes('--write')) for (const { f, d } of files) writeFileSync(new URL(f, DIR), JSON.stringify(d));
