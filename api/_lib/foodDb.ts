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
import { brandInName } from '../../src/lib/brands.js';
import { barcodeForms } from '../../src/lib/barcodes.js';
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

/** Letters of the world's other alphabets (Greek to Korean), without the punctuation between them. */
const OTHER_ALPHABETS = '\\u0370-\\u1dff\\u3005-\\u3007\\u3021-\\u3029\\u3031-\\u3035\\u3040-\\u30fa\\u30fc-\\u9fff\\ua000-\\ua71f\\ua800-\\ud7ff\\uf900-\\ufaff';
const NOT_SEARCHED = new RegExp(`[^a-z0-9%.${OTHER_ALPHABETS}]+`, 'g');

/**
 * Same clean-up the importer (pipeline/common.py, normalize) used for search_name: lower case, accents
 * removed, single spaces. Names in other alphabets ("寿司", "молоко") are kept, so they can be found.
 */
export const searchKey = (q: string) => q.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase()
  .replace(/&/g, ' and ').replace(/['’]/g, '').replace(NOT_SEARCHED, ' ')
  .replace(/(?<![0-9])\.|\.(?![0-9])/g, ' ').replace(/\s+/g, ' ').trim();

const num = (v: string | null | undefined): number | null => {
  if (v == null || v === '') return null;
  const x = Number(v);
  return Number.isFinite(x) && x >= 0 ? Math.round(x * 100) / 100 : null;
};
/** Some names were stored with web codes in them: "Baker&#39;s" → "Baker's". */
const CODES: Record<string, string> = { quot: '"', amp: '&', lt: '<', gt: '>', nbsp: ' ' };
const plain = (s: string) => s.replace(/&(quot|amp|lt|gt|apos|nbsp|#0*39|#x27);/gi, (_, c: string) => CODES[c.toLowerCase()] ?? "'").trim();
const titleCase = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : s);

export function rowToFood(r: Record<string, string | null>): ExtFood | null {
  const source = SOURCE[r.source ?? ''];
  if (!source || !r.name || !r.source_id) return null;
  const brand = r.brand ? titleCase(plain(r.brand).replace(/^\s*[a-z]{2}:\s*/, '')) : source === 'off' || source === 'usda-branded' ? brandInName(plain(r.name)) : '';
  // A record with only a number for a name is a barcode nobody named: the brand says more.
  const named = plain(r.name);
  const name = /\p{L}/u.test(named) ? titleCase(named) : brand ? `${brand} product` : 'Product without a name';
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
    ...(r.as_of && { asOf: r.as_of }),
  };
}

const COLS = 'name, brand, barcode, category, food_form::text AS food_form, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, serving_size_g, source, source_id, updated_at::date::text AS as_of';
// Recipes and the regional tables are already in the app itself; this adds everything else.
const ONLY = `(source IN ('off', 'usda_sr', 'usda_foundation', 'usda_fndds', 'usda_branded'))`;

/** Packaged products only: everything with a pack, a brand and usually a barcode. */
const PACKAGED = `(source IN ('off', 'usda_branded'))`;

const OFFICIAL = `(source IN ('usda_sr', 'usda_foundation', 'usda_fndds'))`;
/** A record's brand written the way a search is ("Nestlé" → "nestle"), to tell when the search is a brand's name. */
const BRAND = `btrim(regexp_replace(translate(lower(split_part(coalesce(brand, ''), ',', 1)), 'éèêëàâäáãåíìîïóòôöõøúùûüçñ''’', 'eeeeaaaaaaiiiioooooouuuucn'), '[^a-z0-9]+', ' ', 'g'))`;

/**
 * Names someone typed in a hurry, with a price, a pack count or a size in them ("Oreo 30/-", "Sprite 2.5", "Twix x6"):
 * after the plainly named ones, unless the search has a number too. A percentage ("Fage 2%") belongs to the name.
 */
const odd = (word: string) => `(search_name ~ '[0-9](?![0-9.]*%)' AND ${word} !~ '[0-9]')`;

/** Calories that don't fit the record's own protein, carbs and fat (the app's own rule, foodCheck.ts), so a good copy shows instead. */
const MISFIT = `(source IN ('off', 'usda_branded') AND kcal_100g <= 905 AND kcal_100g > 1.25 * (4 * protein_100g + 4 * carbs_100g + 9 * fat_100g + 2 * coalesce(fiber_100g, 0)) + 40)`;
/** An oil saved with one spoonful's calories: any other copy of it is better. */
const SPOONFUL = `(search_name ~ '\\m(oil|huile|aceite|olio)\\M' AND kcal_100g < 500)`;

/** Exactly the words searched, in any order: a shop's "Milk" before its "Milk chocolate" when both are typed with the shop's name. */
const wordSet = (x: string) => `(SELECT array_agg(DISTINCT w ORDER BY w) FROM unnest(string_to_array(${x}, ' ')) w)`;
const sameWords = (word: string) => `(${wordSet('search_name')} = ${wordSet(word)})`;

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
 * The whole word comes before longer words that start the same ("oreo", then "oreoso").
 * The "contains" part has no ORDER BY on purpose: with one, Postgres walks the table in id order (1.6 million
 * rows for "doritos") instead of using the name index.
 *
 * The same product is often stored many times (one record per pack size, shop or person who added it), and
 * nobody can tell twenty "Cheddar cheese" rows apart. Each name and brand shows once: the official record,
 * else the one with the most typical calories. The others stay stored, because each has its own barcode.
 * Records with only a number for a name can't be recognised in a list, so only a barcode scan finds them.
 */
async function matches(key: string, offset: number, limit: number, run: Query, packaged: boolean): Promise<Record<string, string | null>[]> {
  const words = key.split(' ').filter((w) => w.length > 1).slice(0, 5);
  if (!words.length) return [];
  // A two-letter word among others has to start a word: "al ain dates" is not "raisins and dates, cereal".
  const where = words.map((w, i) => `search_name LIKE $${i + 1}${words.length > 1 && w.length < 3 ? ` AND ' ' || search_name LIKE '% ' || substr($${i + 1}, 2)` : ''}`).join(' AND ');
  const params: unknown[] = words.map((w) => `%${w}%`);
  const n = params.length;
  const only = packaged ? PACKAGED : ONLY;
  const word = `left($${n + 1}::text, -1)`; // the search itself, without the % after it
  return run(
    `WITH hits AS (
       ${packaged ? '' : `(SELECT id FROM foods WHERE ${where} AND ${OFFICIAL})
       UNION `}(SELECT id FROM (SELECT DISTINCT ON (search_name, round(kcal_100g)) id FROM foods WHERE search_name LIKE $${n + 1} AND ${only}
              ORDER BY search_name USING ~<~, round(kcal_100g), id LIMIT ${PREFIX_POOL}) starts)
       UNION (SELECT id FROM foods WHERE ${where} AND ${only} LIMIT ${CONTAINS_POOL})
     ), pool AS (
       SELECT foods.* FROM foods JOIN hits USING (id) WHERE search_name ~ '[^0-9 .%]' AND NOT ${MISFIT}
     ), usual AS (
       SELECT search_name, percentile_disc(0.5) WITHIN GROUP (ORDER BY kcal_100g) AS kcal FROM pool GROUP BY search_name
     ), ranked AS (
       SELECT pool.*, row_number() OVER (PARTITION BY search_name ORDER BY is_verified DESC, ${SPOONFUL}, abs(kcal_100g - usual.kcal), id) AS copy
       FROM pool JOIN usual USING (search_name)
     )
     SELECT ${COLS} FROM ranked WHERE copy = 1
     ORDER BY ${packaged ? `(${BRAND} = ${word}) DESC, ` : ''}(search_name = ${word}) DESC, ${sameWords(word)} DESC, (search_name LIKE $${n + 1}) DESC, ${odd(word)}, is_verified DESC, (search_name || ' ' LIKE ${word} || ' %') DESC, (string_to_array(search_name, ' ') @> string_to_array(${word}, ' ')) DESC,${packaged ? '(brand IS NULL), (serving_size_g IS NULL), ' : ''}length(search_name), id
     LIMIT $${n + 2} OFFSET $${n + 3}`,
    [...params, `${key}%`, limit, offset],
  );
}

/** Brands people type as one word (or two) when the packs, and so the records, write them the other way. */
const BRAND_SPELLINGS: [RegExp, string][] = [
  [/\bcocacola\b/, 'coca cola'], [/\bcoke\b/, 'coca cola'], [/\bredbull\b/, 'red bull'], [/\bkit kat\b/, 'kitkat'], [/\bmy protein\b/, 'myprotein'], [/\b7 up\b/, '7up'], [/\bdr\.? ?peper\b|\bdrpepper\b/, 'dr pepper'],
  [/\bkellog(g|gs|s)?\b/, 'kelloggs'], [/\blay s\b/, 'lays'], [/\bm and m s\b/, 'm and ms'], [/\bbenandjerrys?\b|\bben and jerry\b/, 'ben and jerrys'], [/\bphiladephia\b/, 'philadelphia'], [/\bhaagendazs\b/, 'haagen dazs'], [/\bcapri ?sonne\b/, 'capri sun'],
];
export const brandSpelling = (key: string): string | null => { const k = BRAND_SPELLINGS.reduce((s, [re, to]) => s.replace(re, to), key); return k === key ? null : k; };

/**
 * One page of results. A search with an unknown word ("spagetti") also gets the matches for the corrected
 * words. Both are always shown, taking turns: some products really are spelled that way, and they must not
 * hide the food that was meant.
 */
export async function searchFoodDb(q: string, page: number, size: number, run: Query | null, packaged = false): Promise<{ foods: ExtFood[]; hasMore: boolean } | null> {
  if (!run) return null;
  const key = searchKey(q);
  const offset = (page - 1) * size;
  const fixed = brandSpelling(key) ?? correctSearch(key);
  // Side by side, so a typo costs no extra waiting.
  const lists = await Promise.all([key, ...(fixed ? [fixed] : [])].map((k) => matches(k, offset, size + 1, run, packaged)));
  const seen = new Set<string>();
  const foods = Array.from({ length: size }, (_, i) => lists.map((l) => l[i]).filter(Boolean)).flat().map(rowToFood)
    .filter((x): x is ExtFood => !!x && !seen.has(x.id) && !!seen.add(x.id));
  return { foods, hasMore: lists.some((l) => l.length > size) };
}

/** The same product under other barcodes (other countries' packs): up to 40 records with the same name that aren't this one. */
export async function otherPacksDb(code: string, run: Query | null): Promise<ExtFood[]> {
  if (!run) return [];
  const forms = `{${barcodeForms(code).join(',')}}`;
  const rows = await run(`SELECT DISTINCT ON (left(lpad(barcode, 13, '0'), 3)) ${COLS} FROM foods WHERE search_name = (SELECT search_name FROM foods WHERE barcode = ANY($1::text[]) AND ${ONLY} LIMIT 1) AND barcode IS NOT NULL AND barcode <> ALL($1::text[]) AND ${PACKAGED} AND NOT ${MISFIT} LIMIT 40`, [forms]);
  return rows.map(rowToFood).filter((x): x is ExtFood => !!x);
}

export async function barcodeFoodDb(code: string, run: Query | null): Promise<ExtFood | null> {
  if (!run) return null;
  // The same product can be stored as 13, 12 or 11 digits, so every form is tried and the closest one wins.
  const rows = await run(`SELECT ${COLS} FROM foods WHERE barcode = ANY($1::text[]) AND ${ONLY} ORDER BY array_position($1::text[], barcode::text), is_verified DESC LIMIT 1`, [`{${barcodeForms(code).join(',')}}`]);
  return rows[0] ? rowToFood(rows[0]) : null;
}

export const foodDb = (f: typeof fetch = fetch): Query | null => {
  const conn = typeof process !== 'undefined' ? process.env.DATABASE_URL : undefined;
  return conn ? neonQuery(conn, f) : null;
};
