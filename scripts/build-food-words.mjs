// Builds api/_lib/foodWords.ts: the words the server uses to correct misspelled food searches.
// Words come from the app's own food names, most common first, plus well-known brands.
// Run again after the food files change:  node scripts/build-food-words.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const BRANDS = `nutella snickers oreo indomie doritos cheetos pringles fanta pepsi sprite haribo lindt kellogg kelloggs
knorr danone hershey hersheys maggi heinz lipton cadbury yoplait milka pillsbury kraft quaker nestle barilla campbell campbells
starbucks reese reeses mccormick kinder mccain ferrero tropicana activia gatorade hormel panzani schweppes chobani fage nissin
nescafe hellmann hellmanns alpro ghirardelli philadelphia tillamook kikkoman quorn ruffles bertolli hostess calbee lotte progresso
twinings kitkat gerber mcvities walkers weetabix planters mentos belvita haldiram haldirams buitoni barebells myprotein monster
bibigo nongshim samyang milo ovaltine bournvita horlicks marmite vegemite toblerone twix bounty skittles galaxy maltesers
cheerios frosties coca cola dangote supermalt tesco sainsburys walmart costco mcdonalds subway kfc nandos dominos greggs`.split(/\s+/);

const count = new Map();
for (const file of ['public/data/foods.json', 'public/data/foods-more.json']) {
  for (const name of names(JSON.parse(readFileSync(file, 'utf8')))) {
    const clean = name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/'/g, '');
    for (const w of new Set(clean.split(/[^a-z]+/))) if (w.length >= 3) count.set(w, (count.get(w) ?? 0) + 1);
  }
}

/** Food names, whatever the shape of the file (a list, or an object holding one). */
function names(data) {
  const list = Array.isArray(data) ? data : Object.values(data).find((v) => Array.isArray(v) && v.length > 1000);
  if (!list) throw new Error('No food list found');
  const out = list.map((f) => (Array.isArray(f) ? f.find((x) => typeof x === 'string' && /[a-z]{3}/i.test(x)) : f.name ?? f.n)).filter(Boolean);
  if (out.length < list.length * 0.9) throw new Error('Food names not recognised');
  return out;
}

for (const b of BRANDS) count.set(b, Math.max(count.get(b) ?? 0, 20));
// A word seen once may be a one-off ("Paris-Brest") that would hide a common typo.
const words = [...count].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([w]) => w);
writeFileSync('api/_lib/foodWords.ts', `// Made by scripts/build-food-words.mjs. Don't edit by hand.\n/** Words in food names and brands, most common first. */\nexport const FOOD_WORDS = '${words.join(' ')}';\n`);
console.log(`${words.length} words`);
