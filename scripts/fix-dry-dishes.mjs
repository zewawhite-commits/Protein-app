#!/usr/bin/env node
/**
 * Corrects crisps, vegetable chips, jerky and boiled-down milk sweets whose recipe was added up from wet ingredients
 * without the water that frying, drying or boiling drives off. A bag held the right calories but weighed too much,
 * so 100 g held far too few (ketchup crisps 208 kcal; potato crisps measure 532).
 *
 * Each one is brought to the moisture of a measured record of the same kind. The servings get lighter and keep their calories.
 * Safe to run again. `--write` saves.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const round = (v, d) => (v == null ? v : Number(v.toFixed(d)));
const read = (p) => { const path = new URL(`../public/data/${p}`, import.meta.url), text = readFileSync(path, 'utf8'), file = JSON.parse(text); if (JSON.stringify(file) !== text.trimEnd()) throw new Error(`${p} has another layout`); return { path, file }; };
const main = read('foods.json'), more = read('foods-more.json'), all = [...main.file.foods, ...more.file.foods];
const solids = (f) => (f[4] ?? 0) + (f[6] ?? 0) + (f[7] ?? 0) + 1.3;
const like = (name) => { const f = all.find((x) => x[10] !== 'r' && x[1] === name); if (!f) throw new Error(`Missing record ${name}`); return solids(f); };
const POTATO = like('Snacks, potato chips, plain, salted'), TARO = like('Snacks, taro chips'), VEG = like('Snacks, vegetable chips, HAIN CELESTIAL GROUP, TERRA CHIPS'), PLANTAIN = like('Plantain chips');
const SWEETPOTATO = like('Snacks, sweet potato chips, unsalted'), JERKY = like('Snacks, beef jerky, chopped and formed'), CONDENSED = like('Milk, canned, condensed, sweetened');
const KINDS = [
  [/^(ketchup chips-style|tayto-style)[^(]*crisps/i, POTATO], [/^baked sweet potato chips/i, SWEETPOTATO], [/^kale chips/i, VEG],
  [/^(ulu chips|tuvalu breadfruit chips|breadfruit chips|niue taro chips|tuvalu pulaka chips)/i, TARO], [/^cassava chips/i, PLANTAIN],
  [/^(beef|goat|lamb|chicken|turkey|pork) jerky snack/i, JERKY], [/^(vegan )?(brigadeiro|barfi)( \(|$)/i, CONDENSED],
];
/** Carrot halwa: the milk is boiled until it thickens to about a fifth of its weight. */
const MILK_BOILED_DOWN = /^gajar (ka )?halwa/i;
const log = [];
for (const f of all) {
  if (f[10] !== 'r' || f[5] == null) continue;
  const m = /per ([\d.]+) g cooked:/.exec(f[12] ?? ''); if (!m) continue;
  const weight = Number(m[1]), to = KINDS.find(([re]) => re.test(f[1]))?.[1];
  let next = to ? (weight * (solids(f) - 1.3)) / (to - 1.3) : weight;
  if (MILK_BOILED_DOWN.test(f[1])) { const raw = [...f[12].matchAll(/(?:cooked: |; )([\d.]+) g ([^[]+)/g)].map((x) => [Number(x[1]), x[2]]), sum = raw.reduce((t, x) => t + x[0], 0), milk = raw.filter((x) => /^milk/i.test(x[1])).reduce((t, x) => t + x[0], 0); next = Math.min(weight, sum - milk * 0.8); }
  if (next > weight * 0.95) continue;
  const q = weight / next, was = [f[5], f[9][0][1]];
  for (const i of [4, 5, 6, 7, 8]) f[i] = round(f[i] == null ? null : f[i] * q, i === 5 ? 0 : 2);
  f[11] = f[11]?.map((v) => (v == null ? v : round(v * q, 3)));
  f[9] = f[9].map(([label, g]) => [label.replace(/ \(\d+ g\)$/, ''), Math.round(g / q)]);
  f[12] = f[12].replace(/per [\d.]+ g cooked:/, `per ${round(next, 1)} g cooked:`);
  log.push(`${f[0]} | ${f[1].split(' (')[0]} | ${was[0]} -> ${f[5]} kcal | ${f[9][0][0]} ${was[1]} -> ${f[9][0][1]} g`);
}
if (process.argv.includes('--write')) for (const x of [main, more]) writeFileSync(x.path, JSON.stringify(x.file));
console.log(`${log.length} changes ${process.argv.includes('--write') ? 'saved' : 'previewed'}\n${log.join('\n')}`);
