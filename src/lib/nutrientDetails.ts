/**
 * Detailed nutrients (amino acids, single sugars, EPA/DHA, choline…) for foods that are already in the diary, in
 * search or in a dish. They're read by food id instead of being copied into every diary entry, so the phone's
 * storage doesn't fill up. A food that carries its own value (a pack label, an adjusted recipe) always wins.
 * Nothing is guessed: no value in the table means unknown (null), never 0.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { DETAIL_KEYS, isDetail, type DetailKey } from './nutrients';
import { keeps, kindOf } from './cookingLoss';
import { loadedFoods } from './foods';
import type { Per100, RecipeDef } from './types';

type Values = Partial<Record<DetailKey, number | null>>;
/** What a value can be looked up from: a diary entry's food, a search result or a recipe ingredient. */
export interface DetailOf { id: string; per100: Per100; sourceNote?: string }

let rows: Record<string, string> | null = null;
let keys: string[] = [];
let version = 0;
let loading: Promise<void> | null = null;
let seen = new Map<string, Values | null>();
let recipeOf: (id: string) => RecipeDef | undefined = () => undefined;
const listeners = new Set<() => void>();

export function setDetails(file: { keys: string[]; rows: Record<string, string> } | null) {
  rows = file?.rows ?? null; keys = file?.keys ?? []; seen = new Map(); version++;
  listeners.forEach((f) => f());
}
/** Lets a person's own saved recipe be worked out from its ingredients. */
export const setRecipeLookup = (f: typeof recipeOf) => { recipeOf = f; };
export const detailsReady = () => rows != null;

export function loadDetails(): Promise<void> {
  if (rows) return Promise.resolve();
  loading ??= fetch(`${import.meta.env.BASE_URL}data/nutrient-details.json`)
    .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<{ keys: string[]; rows: Record<string, string> }>; })
    .then(setDetails)
    .catch(() => { loading = null; }); // offline before the first visit: the next screen tries again
  return loading;
}

/** Changes when the details arrive, so totals are worked out again. Loads them when `want` is true. */
export function useDetails(want = true): number {
  useEffect(() => { if (want) void loadDetails(); }, [want]);
  return useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => version, () => 0);
}

function parse(line: string): Values {
  const out: Values = {};
  line.split(',').forEach((v, i) => { if (v !== '') out[keys[i] as DetailKey] = Number(v); });
  return out;
}

/** Σ(ingredient × grams) ÷ cooked weight, unknown when ingredients without a value are over 10% of the weight. */
function combine(parts: { grams: number; values: Values | null; water?: boolean }[], cooked: number): Values {
  const total = parts.reduce((a, p) => a + p.grams, 0), out: Values = {};
  if (!total || !cooked) return out;
  for (const k of DETAIL_KEYS) {
    let sum = 0, missing = 0;
    for (const p of parts) {
      const v = p.values?.[k];
      if (v != null) sum += (v * p.grams) / 100;
      else if (!p.water || k === 'fluoride' || k === 'foodWater') missing += p.grams; // plain water has none of the rest
    }
    out[k] = missing / total > 0.1 ? null : (sum * 100) / cooked;
  }
  return out;
}

const PREFIX = { USDA: 'usda', FAO: 'wafct' } as const;
function fromNote(note: string): Values | null {
  const m = /per ([\d.]+) g[^:]*: ([\s\S]*)/.exec(note);
  if (!m) return null;
  const parts = [...m[2].matchAll(/(?:^|; )([\d.]+) g (.+?) \[(USDA|FAO) ([^\]]+)\]/g)].map((x) => ({
    grams: Number(x[1]), values: read(`${PREFIX[x[3] as 'USDA' | 'FAO']}:${x[4]}`), water: /^(beverages, )?water\b/i.test(x[2]),
  }));
  return parts.length ? combine(parts, Number(m[1])) : null;
}

function read(id: string, note?: string): Values | null {
  if (!rows) return null;
  const hit = seen.get(id);
  if (hit !== undefined) return hit;
  const line = rows[id];
  const out = line != null ? parse(line) : id?.startsWith('recipe:') && note && !id.includes('#') ? fromNote(note) : null;
  if (line != null || note) seen.set(id, out);
  return out;
}

/** What's left of a detailed nutrient once the recipe is cooked. */
const left = (v: number | null, id: string, r: RecipeDef, k: string) => (v == null || !r.cook ? v : v * keeps(kindOf(id), r.cook, k));
const own = new WeakMap<RecipeDef, { v: number; values: Values }>();
function ofRecipe(r: RecipeDef): Values {
  const hit = own.get(r);
  if (hit?.v === version) return hit.values;
  const values = combine(r.ingredients.map((i) => ({ grams: i.grams, values: Object.fromEntries(DETAIL_KEYS.map((k) => [k, left(valueOf({ id: i.foodId, per100: i.per100 }, k), i.foodId, r, k)])) as Values })),
    r.cookedGrams || r.ingredients.reduce((a, i) => a + i.grams, 0));
  if (!r.cook || loadedFoods().length) own.set(r, { v: version, values });
  return values;
}

/** One nutrient per 100 g of a food, or null when its source has no value. */
export function valueOf(food: DetailOf, k: keyof Per100): number | null {
  const mine = food.per100[k];
  if (mine !== undefined || !isDetail(k)) return mine ?? null;
  const v = read(food.id, food.sourceNote)?.[k];
  if (v !== undefined) return v;
  const r = food.id?.startsWith('custom') ? recipeOf(food.id) : undefined;
  return r && rows ? ofRecipe(r)[k] ?? null : null;
}
