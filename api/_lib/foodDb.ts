/**
 * Search the Nutivili food database (Neon Postgres, ~3.6 million foods loaded by pipeline/etl_worldwide.py).
 *
 * The connection string lives only in the server's DATABASE_URL environment variable (Vercel → Settings →
 * Environment Variables). It is never sent to the app. Queries go over Neon's HTTPS SQL endpoint with plain
 * fetch, so no database driver is needed in the serverless function.
 *
 * Without DATABASE_URL (or if the database is slow or down) this returns null and search falls back to the
 * live USDA and Open Food Facts lookups.
 */
import type { ExtFood, ExtSource, Kind } from './foodSources.js';
import { correctSearch } from './spelling.js';

const SOURCE: Record<string, ExtSource> = {
  off: 'off', usda_sr: 'usda-sr', usda_foundation: 'usda-foundation', usda_fndds: 'usda-fndds', usda_branded: 'usda-branded',
};
// The database sleeps when idle; waking it and reading cold data can take a few seconds.
const TIMEOUT_MS = 5000;

/** Neon's HTTPS SQL endpoint for a connection string: the first label of the host becomes "api". */
export function sqlEndpoint(conn: string): string | null {
  try {
    const host = new URL(conn.replace(/^postgres(ql)?:/, 'https:')).hostname;
    if (!/\.neon\.tech$/.test(host)) return null;
    return `https://${host.replace(/^[^.]+\./, 'api.')}/sql`;
  } catch { return null; }
}

export type Query = (text: string, params: unknown[]) => Promise<Record<string, string | null>[]>;

/** Runs one parameterised query; rows come back as text, keyed by column name. */
export function neonQuery(conn: string, f: typeof fetch = fetch): Query | null {
  const url = sqlEndpoint(conn);
  if (!url) return null;
  return async (query, params) => {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    try {
      const res = await f(url, {
        method: 'POST', signal: ctl.signal,
        headers: { 'content-type': 'application/json', 'Neon-Connection-String': conn, 'Neon-Raw-Text-Output': 'true', 'Neon-Array-Mode': 'true' },
        body: JSON.stringify({ query, params }),
      });
      if (!res.ok) throw new Error(`food database ${res.status}`);
      const body = await res.json() as { fields: { name: string }[]; rows: (string | null)[][] };
      return body.rows.map((r) => Object.fromEntries(body.fields.map((fl, i) => [fl.name, r[i]])));
    } finally { clearTimeout(t); }
  };
}

/** Same clean-up the importer used for search_name: lower case, accents removed, single spaces. */
export const searchKey = (q: string) => q.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/&/g, ' and ').replace(/'/g, '').replace(/[^a-z0-9%.]+/g, ' ')
  .replace(/(?<![0-9])\.|\.(?![0-9])/g, ' ').replace(/\s+/g, ' ').trim();

const num = (v: string | null | undefined): number | null => {
  if (v == null || v === '') return null;
  const x = Number(v);
  return Number.isFinite(x) && x >= 0 ? Math.round(x * 100) / 100 : null;
};
const titleCase = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : s);

export function rowToFood(r: Record<string, string | null>): ExtFood | null {
  const source = SOURCE[r.source ?? ''];
  if (!source || !r.name || !r.source_id) return null;
  const name = titleCase(r.name.trim());
  const brand = r.brand ? titleCase(r.brand.trim()) : '';
  const form = r.food_form ?? '';
  const kind: Kind = form === 'restaurant' ? 'restaurant' : form === 'packaged' || source === 'off' || source === 'usda-branded' ? 'branded' : form === 'mixed_dish' || form === 'regional_dish' || source === 'usda-fndds' ? 'meal' : 'generic';
  const serving = num(r.serving_size_g);
  const isUsda = source !== 'off';
  return {
    id: isUsda ? `usda:${r.source_id}` : `off:${r.source_id}`,
    ...(isUsda ? { fdcId: Number(r.source_id) } : { ref: r.source_id }),
    name: brand && !name.toLowerCase().includes(brand.toLowerCase()) ? `${name}, ${brand}` : name,
    ...(brand && { brand }), ...(r.barcode && { barcode: r.barcode }),
    category: r.category || (kind === 'branded' ? 'Packaged product' : 'Food'),
    state: 'na', kind, source,
    per100: { kcal: num(r.kcal_100g), protein: num(r.protein_100g), carbs: num(r.carbs_100g), fat: num(r.fat_100g), fiber: num(r.fiber_100g) },
    portions: serving ? [{ label: '1 serving', grams: serving }] : [],
  };
}

const COLS = 'name, brand, barcode, category, food_form::text AS food_form, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, serving_size_g, source, source_id';
// Recipes and the regional tables are already in the app itself; this adds everything else.
const ONLY = `(source IN ('off', 'usda_sr', 'usda_foundation', 'usda_fndds', 'usda_branded'))`;

const OFFICIAL = `(source IN ('usda_sr', 'usda_foundation', 'usda_fndds'))`;
/** How many "starts with" and "contains" matches are ranked. Fixed, so every page ranks the same set. */
const PREFIX_POOL = 300;
const CONTAINS_POOL = 600;

/**
 * Every word must appear in the name. Names that start with the search, official tables and shorter
 * (more generic) names come first. A misspelled search is corrected and run again (see searchFoodDb).
 *
 * A common word ("milk") matches tens of thousands of products, and reading them all to sort them takes
 * seconds. So only a pool is ranked: every official match, the first names starting with the search, and
 * a capped number of other matches. Searches with fewer matches than the caps still rank all of them.
 */
async function matches(key: string, offset: number, limit: number, run: Query): Promise<Record<string, string | null>[]> {
  const words = key.split(' ').filter((w) => w.length > 1).slice(0, 5);
  if (!words.length) return [];
  const where = words.map((_, i) => `search_name LIKE $${i + 1}`).join(' AND ');
  const params: unknown[] = words.map((w) => `%${w}%`);
  const n = params.length;
  return run(
    `WITH hits AS (
       (SELECT id FROM foods WHERE ${where} AND ${OFFICIAL})
       UNION (SELECT id FROM foods WHERE search_name LIKE $${n + 1} AND ${ONLY} ORDER BY search_name USING ~<~, id LIMIT ${PREFIX_POOL})
       UNION (SELECT id FROM foods WHERE ${where} AND ${ONLY} ORDER BY id LIMIT ${CONTAINS_POOL})
     )
     SELECT ${COLS} FROM foods JOIN hits USING (id)
     ORDER BY (search_name LIKE $${n + 1}) DESC, is_verified DESC, length(search_name), id
     LIMIT $${n + 2} OFFSET $${n + 3}`,
    [...params, `${key}%`, limit, offset],
  );
}

/** Fewer matches than this for a misspelled search means they are mostly products with the same typo. */
const FEW = 10;

/**
 * One page of results. A search with an unknown word and few or no matches ("chiken brest") also gets the
 * matches for the corrected words; its own matches, if any, stay first on page 1.
 */
export async function searchFoodDb(q: string, page: number, size: number, run: Query | null): Promise<{ foods: ExtFood[]; hasMore: boolean } | null> {
  if (!run) return null;
  const key = searchKey(q);
  const offset = (page - 1) * size;
  const fixed = correctSearch(key);
  let rows: Record<string, string | null>[];
  if (!fixed) rows = await matches(key, offset, size + 1, run);
  else {
    // Both run side by side, so a typo costs no extra waiting.
    const [asTyped, corrected] = await Promise.all([
      matches(key, page === 1 ? 0 : offset, Math.max(size + 1, FEW), run),
      matches(fixed, offset, size + 1, run),
    ]);
    // On later pages, a full page as typed proves the search is a real one.
    const few = page === 1 ? asTyped.length < FEW : !asTyped.length && (await matches(key, 0, FEW, run)).length < FEW;
    if (!few) rows = asTyped;
    else {
      const more = corrected.length > size;
      const seen = new Set<string>();
      const foods = [...(page === 1 ? asTyped : []), ...corrected.slice(0, size)].map(rowToFood)
        .filter((x): x is ExtFood => !!x && !seen.has(x.id) && !!seen.add(x.id));
      return { foods, hasMore: more };
    }
  }
  const foods = rows.slice(0, size).map(rowToFood).filter((x): x is ExtFood => !!x);
  return { foods, hasMore: rows.length > size };
}

export async function barcodeFoodDb(code: string, run: Query | null): Promise<ExtFood | null> {
  if (!run) return null;
  const rows = await run(`SELECT ${COLS} FROM foods WHERE barcode = $1 AND ${ONLY} ORDER BY is_verified DESC LIMIT 1`, [code]);
  return rows[0] ? rowToFood(rows[0]) : null;
}

export const foodDb = (f: typeof fetch = fetch): Query | null => {
  const conn = typeof process !== 'undefined' ? process.env.DATABASE_URL : undefined;
  return conn ? neonQuery(conn, f) : null;
};
