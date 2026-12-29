#!/usr/bin/env node
/**
 * Adds boiled cow skin (wele) to public/data/foods.json. USDA, FAO, UK and Australian tables don't have it.
 * Source: Nigeria Food Composition Table, Version 1.0, University of Ibadan, 2017, code 08_01_02
 * "Cow skin, thick, boiled, no salt": 953.39 kJ, 224.65 kcal, water 43.90, protein 46.90, fat 1.09,
 * carbohydrate 6.80, fibre 0.02, ash 1.20 g per 100 g. The parts add up to 99.91 g and the energy matches
 * the table's own factors exactly. Vitamins and minerals stay unknown. Safe to run again.
 */
import { readFileSync, writeFileSync } from 'node:fs';
const path = new URL('../public/data/foods.json', import.meta.url);
const text = readFileSync(path, 'utf8');
const file = JSON.parse(text);
if (JSON.stringify(file) !== text.trimEnd()) throw new Error('foods.json has another layout: check before writing.');
file.sources.n = {
  name: 'Nigeria Food Composition Table', release: '2017',
  citation: 'Nigeria Food Composition Table, Version 1.0. University of Ibadan, Nigeria, 2017.',
};
const category = file.foods.find((f) => f[0] === '07_022')[2];
const row = ['08_01_02', 'Cow skin, boiled, no salt', category, 'cooked', 46.9, 224.65, 1.09, 6.8, 0.02, [], 'n', file.extraFields.map(() => null)];
file.foods = file.foods.filter((f) => !(f[10] === 'n' && f[0] === row[0]));
const at = file.foods.findIndex((f) => f[1].localeCompare(row[1]) > 0 && f[10] === 'w');
file.foods.splice(at < 0 ? file.foods.length : at, 0, row);
writeFileSync(path, JSON.stringify(file));
