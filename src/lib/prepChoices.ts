/**
 * The same food in its other real records: raw, boiled, steamed, fried… and, for tins, drained or with the liquid.
 * Each choice is its own measured record from the same food table. Nothing is estimated from another method.
 */
import type { Food } from './types';

const METHODS: [string, RegExp][] = [
  ['Raw', /\braw\b/g], ['Boiled', /\bboiled\b/g], ['Steamed', /\bsteamed\b/g], ['Microwaved', /\bmicrowaved\b/g], ['Scrambled', /\bscrambled\b/g], ['Poached', /\bpoached\b/g],
  ['Stir-fried', /\bstir[- ]fried\b/g], ['Fried', /\b(pan[- ]|deep[- ])?fried\b/g], ['Grilled', /\b(grilled|broiled)\b/g], ['Roasted', /\broast(ed)?\b/g], ['Baked', /\bbaked\b/g], ['Braised', /\bbraised\b/g], ['Stewed', /\bstewed\b/g],
];
const NOISE = /\b(cooked|drained|without salt|with salt|no salt added|unsalted|dry heat|moist heat|in (un)?salted water|flesh only)\b/g;
const words = (t: string) => [...new Set(t.match(/[a-z0-9%]+/g) ?? [])].sort().join(' ');

/** How this record was cooked and the rest of its name. Null when the name gives no single method. */
export function cookedHow(name: string): { method: string; key: string } | null {
  let t = name.toLowerCase().replace(/\(.*?\)|\*/g, ' '); const found: string[] = [];
  for (const [label, re] of METHODS) { const next = t.replace(re, ' '); if (next !== t) { found.push(label); t = next; } }
  return found.length === 1 ? { method: found[0], key: words(t.replace(NOISE, ' ')) } : null;
}
const LIQUID = /\bsolids and liquids?\b/, DRAINED = /\bdrained solids?\b|\bdrained\b/;
function tin(name: string): { method: string; key: string } | null {
  const t = name.toLowerCase().replace(/\(.*?\)/g, ' ');
  if (!/\bcanned\b/.test(t)) return null;
  const wet = LIQUID.test(t);
  if (!wet && !DRAINED.test(t)) return null;
  return { method: wet ? 'With the liquid' : 'Drained', key: words(t.replace(LIQUID, ' ').replace(/\bdrained solids?\b|\bdrained\b|\bregular pack\b/g, ' ')) };
}

export interface PrepChoice { label: string; food: Food }
const salted = (n: string) => /\bwith salt\b|(?<!un)\bsalted water\b/i.test(n);
function choices(food: Food, all: Food[], read: typeof tin): PrepChoice[] {
  const me = read(food.name);
  if (!me) return [];
  const first = /^[a-z]+/i.exec(food.name)?.[0].toLowerCase() ?? '', out = new Map<string, Food>([[me.method, food]]);
  for (const f of all) {
    if (f.id === food.id || f.source !== food.source || !f.name.toLowerCase().startsWith(first)) continue;
    const r = read(f.name);
    if (!r || r.key !== me.key || r.method === me.method) continue;
    // Salted or not like the one they picked, when there's a choice.
    const had = out.get(r.method);
    if (!had || (salted(had.name) !== salted(food.name) && salted(f.name) === salted(food.name))) out.set(r.method, f);
  }
  return out.size > 1 ? [...out].map(([label, f]) => ({ label, food: f })) : [];
}
const ORDER = METHODS.map(([l]) => l);
export const cookingChoices = (food: Food, all: Food[]): PrepChoice[] => choices(food, all, cookedHow).sort((a, b) => ORDER.indexOf(a.label) - ORDER.indexOf(b.label));
export const tinChoices = (food: Food, all: Food[]): PrepChoice[] => choices(food, all, tin).sort((a, b) => a.label.localeCompare(b.label));
