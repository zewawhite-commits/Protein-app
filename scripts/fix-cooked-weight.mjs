#!/usr/bin/env node
/**
 * Corrects the finished weight of dough dishes. Their recipes list dry flour without the dough's water, so
 * 100 g of bread, doughnut or tamale carried nearly the calories of 100 g of flour. The calories of a whole
 * piece were right; the calories per gram were not, which matters when food is weighed or scanned.
 *
 * Each kind of dough food gets the lowest moisture its measured relatives have (the driest quarter of the
 * USDA, UK and Australian records of that kind). A drier dish gains the missing water: its weight and its
 * servings grow, and its values per 100 g fall by the same share, so one piece keeps its calories.
 * Crisp foods (biscuits, brittle, crackers) are left alone. Safe to run again.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const KINDS = [
  // Not dough, or meant to be dry: never changed.
  [0, /cookie|biscuit(?!s with honey butter)|shortbread|cracker|crisp|crunch|snack|peanut (?!pancake)|\bpb\b|hal[wv]|xalwo|lad(d?oo?|u)\b|laddu|lokum|jalebi|zlabia|granola|\bbars?\b|slice\)|flapjack|\bballs?\b|chin chin|dabo kolo|murukku|kokoro|aadun|lipabi|sellou|tamina|rfiss|donkwa|kany|sushki|speculoos|lebkuchen|l[äa]ckerli|torte|stroopwafel|polvor|mazurek|kipferl|kaab el|kavum|kerupuk|senbei|rosquilla|krumkake|berenji|carasau|oblea|halabi|alkaki|kac kac|kourab|melomakarona|chebakia|paprenjak|turr[óo]n|rugelach|sh[ae]karbura|shekerbura|badambura|nazook|ma[gk]roud|magrood|imqaret|ma'?amoul|maamoul|kle[cij]+ha|kleija|yakgwa|hurma|sheqerpare|whoopie|chokladbollar|brownie|blondie|\btarts?\b|torta (tre|titano|de aceite|rogel)|king kong|alfajor|faworki|chak.chak|struffoli|farofa|cincin|kuih mor|baklava|koe[ks]+ister|pudding|bess?o\b|buticha|mbej|ayigbe|wafer|cannoli|knefe|beaver|semolina cake|fattah|noodle|spring roll|egg roll|grissini|breadstick|obatzda|protein|chips|corn dog|medovik|syrup waffle/i],
  [48, /tamales dulces|quimbolito|duckanoo/i],
  [24, /pineapple bun|\bpulla\b/i],
  [20, /p[ãa]o de mel/i],
  [55, /\btamal(es)?\b(?!.*(dulce|sweet))|hallaca|nacatamal|ayaca|pastelles\b|chuchito/i],
  [42, /songpyeon|dango|modak|klepon|yomari|\bpitha\b|\bputo\b|mochi|steamed rice cake/i],
  [35, /mantou|\bbao\b|baozi|steamed bun|nikuman|germkn|pork bun/i],
  [43, /\barepas?\b|pupusa|gordita|tortilla de ma[íi]z/i],
  [36, /hotteok|martabak|apam balik|lahoh|laxoo|crumpet|pancake(?!.*doughnut)/i],
  [31, /babakau|fry ?bread|fried bread|\bbakes?\b|johnny cake|yaniqueque|vetkoek|fat cake|magwinya|l[áa]ngos|crescentine|sopaipilla|touton|festival|hojaldr|petulla|baursak|boorsok|meki[tc]|fry jacks|torta frita|bannock|bokit|pampushky/i],
  [20, /dough ?nut|donut|bu[ñn]uelo|beignet|mikate|manda[zs]i|mahamri|puff.?puff|bofrot|zalabia|sfenj|sfinz|yovo doko|\bbur\b|\bkala\b|pinkaso|ponch[ik]+|berliner|kleinur?\b|luqaimat|kaimati|dumplings\)|priganice|tawa tawa|vitumbu|pishme|calzones rotos|presti[ñn]os|fritule|num kong|fried dough|sweet fritter|chad fritters/i],
  [31, /msemen|malawah|mushaltat|feteer|fiteer|prata|parath?a|parotta|\brotis?\b|mana(k|ee)|manoushe|khubz|chechebsa|kategna|shaobing|batbout|harcha|\bnaan\b|focaccia|pizza bianca|roman white pizza|lagana|fougasse|chapati|thepla|\bpuri\b|kulcha|piadina|tigelle|\bfatir\b|lavash|kattama|jachnun|\bfli\b|flatbread|coca de|titiyas|ox-tongue/i],
  [24, /brioche|cramique|babka|challah|kulich|kozunak|cozonac|tsoureki|pan dulce|concha|semita|sweet bread|kanel|cinnamon (bun|roll|snail)|korvapuusti|skillingsbolle|kardemumma|brunsviger|kringel|ensa[iïy]+mada|medialuna|cachito|gogal|streuselkuchen|buchty|rosca|muerto|\bgata\b|potica|bejgli|poppy seed roll|trdel|chimney|kouign|melon pan|pineapple bun|mallorca|golfeado|salara|hot cross|teacake|bun and cheese|spice bun|easter bun|powder bun|bulla\b|pain au beurre|pan dushi|celebration bread|ambasha|saffron bun|sweet roll|\bbuns\)|honey bread|sweet braid|coconut bread/i],
  [33, /pandesal|p[ãa]o|p[ãa]ozinho|ka'ak|koulouri\b|simit|obwarzanek|bublik|pretzel|covrigi|\bbread\b(?!.*pudding)|\bdabo\b|damper|pepperoni roll|vegemite scroll/i],
  [35, /empanada|pastechi|patt(y|ies)\b|pastel\b|pastelitos|sam(b|o)[ou]+sa|turnover|p[īi]r[āa]g|\bpat[íi]\b|pate kode|kachori|calzone|meat pie|sausage roll|fish roll|llaucha|fatayer|\bbuns\b/i],
  [20, /\bcakes?\b(?!.*(fish|cod|rice|welsh|kvæ))|cupcake|lamington|parkin|ontbijtkoek|mbesses|kalb el|\bbolo\b|magdalenas|gaufre|waffle|qatayef|gateau/i],
];
/** Dishes that dry out in the oven or the pan, with the moisture of the same food measured by USDA. */
const DRIES = {
  r6306: [5, 'tortilla chips'], r1773: [15, 'coconut macaroon'], r1903: [55, 'pumpkin pie'], r1780: [52, 'sweet potato pie'],
  r1397: [46, 'apple strudel'], r860: [53, 'potato pancakes'],
};
const kindOf = (name) => { for (const [floor, re] of KINDS) if (re.test(name)) return floor; return 0; };
const DRY = /flour|semolina|cornmeal|corn meal|masa|starch/i, BAKED = /tortilla|bread|cooked|boiled/i;
const round = (v, d) => (v == null ? v : Number(v.toFixed(d)));

const read = (p) => { const path = new URL(`../public/data/${p}`, import.meta.url); const text = readFileSync(path, 'utf8'); const file = JSON.parse(text); if (JSON.stringify(file) !== text.trimEnd()) throw new Error(`${p} has another layout: check before writing.`); return { path, file }; };
const main = read('foods.json'), more = read('foods-more.json');
const all = [...main.file.foods, ...more.file.foods];
const byKey = new Map(main.file.foods.filter((f) => f[10] !== 'r').map((f) => [String(f[0]), f]));
const log = [];

/** Gives a dish a new finished weight. The food in it stays the same, so each serving keeps its calories. */
function reweigh(f, weight, old) {
  const q = old / weight;
  for (const i of [4, 5, 6, 7, 8]) f[i] = round(f[i] == null ? null : f[i] * q, i === 5 ? 0 : 2);
  f[11] = f[11]?.map((v) => (v == null ? v : round(v * q, 3)));
  f[9] = f[9].map(([label, g]) => [label, Math.round(g / q)]);
  f[12] = f[12].replace(/per [\d.]+ g cooked:/, `per ${Math.round(weight)} g cooked:`);
}
for (const f of all) {
  if (f[10] !== 'r' || f[5] == null) continue;
  const m = /per ([\d.]+) g cooked: (.*)$/s.exec(f[12] ?? ''); if (!m) continue;
  const parts = [...m[2].matchAll(/(?:^|; )([\d.]+) g (.+?) \[/g)].map((x) => [Number(x[1]), x[2]]);
  const raw = parts.reduce((t, p) => t + p[0], 0), old = Number(m[1]);
  const solids = (f[4] ?? 0) + (f[6] ?? 0) + (f[7] ?? 0) + 1.3, water = 100 - solids;
  const flour = parts.filter(([, n]) => DRY.test(n) && !BAKED.test(n)).reduce((t, p) => t + p[0], 0);
  const dries = DRIES[f[0]];
  const target = dries ? (water > dries[0] + 1 ? dries[0] : null) : flour / raw >= 0.15 && water < kindOf(f[1]) - 1 ? kindOf(f[1]) : null;
  if (target == null) continue;
  const before = [f[5], f[9][0]?.[1]];
  reweigh(f, (old * solids) / (100 - target), old);
  log.push([f[1], before[0], f[5], before[1], f[9][0]?.[1], Math.round(water), target]);
}

/** Recipes that named the wrong ingredient: puff pastry (558 kcal) for croissant dough, and boiled-style plantain for fried. */
const croissant = byKey.get('11-988');
const SWAPS = { r1435: ['172738', croissant], r1425: ['172738', croissant] };
for (const [id, [from, to]] of Object.entries(SWAPS)) {
  const f = all.find((x) => x[0] === id), was = byKey.get(from);
  if (!f || !to || !was || !f[12].includes(`${from}]`)) continue;
  const g = Number(new RegExp(`(?:: |; )([\\d.]+) g [^;\\[]*\\[USDA ${from}\\]`).exec(f[12])[1]), y = Number(/per ([\d.]+) g/.exec(f[12])[1]), k0 = f[5];
  const add = (v, i, a, b, d) => (v == null || a == null || b == null ? null : round(v + ((b - a) * g) / y, d));
  for (const i of [4, 5, 6, 7, 8]) f[i] = add(f[i], i, was[i], to[i], i === 5 ? 0 : 2);
  f[11] = f[11].map((v, i) => { const n = add(v, i, was[11]?.[i], to[11]?.[i], 3); return n == null ? null : Math.max(0, n); });
  f[12] = f[12].replace(`${was[1]} [USDA ${from}]`, `${to[1]} [USDA ${to[0]}]`);
  log.push([f[1], k0, f[5], f[9][0][1], f[9][0][1], 'croissant dough', '']);
}
const plantain = main.file.foods.find((f) => f[10] === 's' && /^Plantains, green, fried$/i.test(f[1])), tost = all.find((x) => x[0] === 'r1567');
if (plantain && tost && !tost[12].includes(`${plantain[0]}]`)) {
  const k0 = tost[5];
  for (const i of [4, 5, 6, 7, 8]) tost[i] = round(plantain[i] == null ? null : plantain[i] / 1.01, i === 5 ? 0 : 2);
  const sodium = main.file.extraFields.indexOf('sodium');
  tost[11] = plantain[11].map((v, i) => (v == null ? null : round((v + (i === sodium ? 387.6 : 0)) / 1.01, 3)));
  tost[9] = [['1 serving', 101], ['1 small serving', 71]];
  tost[12] = `Cuban standard recipe, per 101 g cooked: 100 g ${plantain[1]} [USDA ${plantain[0]}]; 1 g Salt, table [USDA 173468]`;
  log.push([tost[1], k0, tost[5], 151, 101, 'fried plantain', '']);
}
if (process.argv.includes('--write')) for (const x of [main, more]) writeFileSync(x.path, JSON.stringify(x.file));
console.log(`${log.length} dishes ${process.argv.includes('--write') ? 'corrected' : 'would change'}`);
if (process.argv.includes('--list')) for (const l of log) console.log(l.join(' | '));
