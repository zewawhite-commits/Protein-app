#!/usr/bin/env python3
"""
Nutivili worldwide food import (V1).

Loads, in one streaming run:
  * Open Food Facts   packaged groceries and drinks with barcodes (no alcohol, macros only)
  * USDA FoodData Central   raw ingredients, cooked items, restaurant and mixed foods (+ branded, optional)
  * FAO/INFOODS tables   regional staples and dishes (JSON from scripts/convert-wafct.py, or a CSV)
  * Recipes   up to 50,000 dishes from RecipeNLG (optionally enriched with Food.com tags and times),
              split by meal: 11,000 lunch, 11,000 dinner, 8,000 breakfast, 7,000 starter, 6,000 snack,
              4,500 dessert, 2,500 drink. Balanced across regions as far as the data allows.
              The first 40 % of every meal + region group is Free; the rest is Plus. Base foods are all Free.

Nothing is made up:
  * a food is only loaded when its source gives calories, protein, carbs and fat;
  * a recipe's numbers are worked out from its own ingredient amounts and USDA values for each
    ingredient. If any real ingredient can't be matched or weighed, the recipe is skipped, not guessed.

Usage (all inputs optional; give the ones you have):
  python etl_worldwide.py --db "$DATABASE_URL" \\
      --off https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz \\
      --usda FoodData_Central_csv_2025-04-24.zip \\
      --infoods wafct.json --infoods-region Africa \\
      --recipes RecipeNLG_dataset.csv --foodcom RAW_recipes.csv

  --dry-run      read and check everything, write nothing (prints the counts)
  --report FILE  save the counts as JSON

Rows are written with PostgreSQL COPY in 5,000-row batches. Re-running updates rows in place
(matched on source + source id), so it is safe to run again after a new data release.
"""
from __future__ import annotations

import argparse
import csv
import gzip
import hashlib
import io
import json
import math
import os
import random
import re
import sys
import time
import urllib.request
import zipfile
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from typing import Iterable, Iterator

from common import (ALCOHOL_OFF_CATEGORIES, REGIONS, cooking_method, detect_cuisine, is_alcoholic_text, is_drink,
                    is_restaurant, macros_ok, norm_barcode, normalize, num, region_from_countries, singular, step_details, visual_tag)

csv.field_size_limit(sys.maxsize)

BATCH = 5000
MEAL_QUOTAS = {'lunch': 11000, 'dinner': 11000, 'breakfast': 8000, 'starter': 7000, 'snack': 6000, 'dessert': 4500, 'drink': 2500}
FREE_SHARE = 0.40

FOOD_COLS = ('name', 'brand', 'barcode', 'category', 'food_form', 'meal_type', 'region', 'cuisine', 'visual_tag',
             'kcal_100g', 'protein_100g', 'carbs_100g', 'fat_100g', 'fiber_100g', 'serving_size_g',
             'source', 'source_id', 'is_plus', 'is_verified', 'search_name', 'image_url', 'image_license')
# A re-import never wipes a picture: a row that arrives without one keeps the picture it already had.
KEEP_IMAGE = ("image_url = COALESCE(EXCLUDED.image_url, foods.image_url), "
              "image_license = CASE WHEN EXCLUDED.image_url IS NOT NULL THEN EXCLUDED.image_license ELSE foods.image_license END")
RECIPE_COLS = ('prep_minutes', 'servings', 'ingredients', 'instructions', 'total_weight_g', 'source_url', 'nutrition_note', 'difficulty', 'image_credit', 'nutrients')

stats: Counter = Counter()


def log(*a):
    print(time.strftime('%H:%M:%S'), *a, flush=True)


def r1(x: float | None) -> float | None:
    return None if x is None else round(float(x), 2)


def tidy_name(name: str) -> str:
    n = re.sub(r'\s+', ' ', name or '').strip()
    if n.isupper() and len(n) > 3:  # USDA branded names are often in capitals
        n = n.title().replace("'S ", "'s ")
    return n[:300]


def food_row(**kw) -> dict:
    row = {c: kw.get(c) for c in FOOD_COLS}
    row['name'] = tidy_name(row['name'])
    row['search_name'] = normalize(' '.join(x for x in (row['name'], row.get('brand') or '') if x))[:400] or normalize(row['name'])
    row['is_plus'] = bool(row['is_plus'])
    row['is_verified'] = bool(row['is_verified'])
    row['meal_type'] = row['meal_type'] or 'any'
    row['region'] = row['region'] or 'Global'
    for k in ('kcal_100g', 'protein_100g', 'carbs_100g', 'fat_100g', 'fiber_100g', 'serving_size_g'):
        row[k] = r1(row[k])
    # Optional values the database would refuse are dropped (left empty) rather than stopping the import.
    if row['serving_size_g'] is not None and not 0 < row['serving_size_g'] <= 5000:
        row['serving_size_g'] = None
    if row['fiber_100g'] is not None and not 0 <= row['fiber_100g'] <= 100:
        row['fiber_100g'] = None
    if row.get('barcode') and not BARCODE_RE.fullmatch(str(row['barcode'])):
        row['barcode'] = None
    if row['name']:
        row['name'] = row['name'][:300]
    return row


BARCODE_RE = re.compile(r'[0-9]{6,14}')


def row_problem(row: dict, recipe: dict | None) -> str | None:
    """Why the database would refuse this row (mirrors the CHECKs in schema.sql), or None if it is fine."""
    if not row.get('name') or not row.get('source') or not row.get('source_id'):
        return 'missing_name'
    m = [row.get(k) for k in ('kcal_100g', 'protein_100g', 'carbs_100g', 'fat_100g')]
    if any(v is None or (isinstance(v, float) and math.isnan(v)) for v in m):
        return 'missing_macros'
    if not 0 <= m[0] <= 950 or not all(0 <= v <= 100 for v in m[1:]) or sum(m[1:]) > 105:
        return 'macros_out_of_range'
    if row.get('image_url') and not row.get('image_license'):
        return 'image_without_license'
    if recipe:
        if recipe.get('prep_minutes') is not None and not 0 <= recipe['prep_minutes'] <= 10080:
            recipe['prep_minutes'] = None
        if recipe.get('servings') is not None and not 1 <= recipe['servings'] <= 200:
            recipe['servings'] = None
    return None


# ======================================================================== database writer

class Writer:
    """Buffers rows and upserts them in batches: COPY into a temp table, then INSERT … ON CONFLICT."""

    def __init__(self, dsn: str | None, dry: bool = False):
        self.dry = dry or not dsn
        self.buf: dict[tuple[str, str], tuple[dict, dict | None]] = {}
        self.written = 0
        if self.dry:
            self.conn = None
            return
        import psycopg  # only needed when writing
        self.conn = psycopg.connect(dsn, autocommit=False)
        with self.conn.cursor() as cur:
            cur.execute(f"CREATE TEMP TABLE foods_stage ON COMMIT DELETE ROWS AS SELECT {', '.join(FOOD_COLS)} FROM foods WITH NO DATA")
            cur.execute("CREATE TEMP TABLE recipe_stage ON COMMIT DELETE ROWS AS "
                        f"SELECT ''::text AS source, ''::text AS source_id, {', '.join(RECIPE_COLS)} FROM recipe_details WITH NO DATA")
        self.conn.commit()

    def existing_barcodes(self) -> dict[str, str]:
        if self.dry:
            return {}
        with self.conn.cursor() as cur:
            cur.execute('SELECT barcode, source FROM foods WHERE barcode IS NOT NULL')
            return {b: s for b, s in cur}

    def add(self, row: dict, recipe: dict | None = None):
        why = row_problem(row, recipe)
        if why:
            stats[f'skip_{why}'] += 1
            return
        self.buf[(row['source'], row['source_id'])] = (row, recipe)  # same key twice in one batch: keep the last
        if len(self.buf) >= BATCH:
            self.flush()

    def flush(self):
        if not self.buf:
            return
        items = list(self.buf.values())
        self.buf.clear()
        self.written += len(items)
        if self.dry:
            return
        self._write(items)

    def _write(self, items: list):
        """Write a batch. If the database refuses it, split it in half until the one bad row is found, skip that row
        (counted in the report as skip_refused) and keep going, so one odd product can't stop a six-hour import."""
        import psycopg
        try:
            self._write_batch(items)
        except (psycopg.errors.IntegrityError, psycopg.errors.DataError) as e:
            self.conn.rollback()
            if len(items) == 1:
                self.written -= 1
                stats['skip_refused'] += 1
                if stats['skip_refused'] <= 20:
                    log(f"  skipped one row the database refused ({items[0][0]['source']} {items[0][0]['source_id']}): "
                        f"{str(e).splitlines()[0][:160]}")
                return
            half = len(items) // 2
            self._write(items[:half])
            self._write(items[half:])

    def _write_batch(self, items: list):
        upd = ', '.join([f'{c} = EXCLUDED.{c}' for c in FOOD_COLS if c not in ('source', 'source_id', 'image_url', 'image_license')] + [KEEP_IMAGE])
        with self.conn.cursor() as cur:
            with cur.copy(f"COPY foods_stage ({', '.join(FOOD_COLS)}) FROM STDIN") as cp:
                for row, _ in items:
                    cp.write_row(tuple(row[c] for c in FOOD_COLS))
            cur.execute(f"INSERT INTO foods ({', '.join(FOOD_COLS)}) SELECT {', '.join(FOOD_COLS)} FROM foods_stage "
                        f"ON CONFLICT (source, source_id) DO UPDATE SET {upd}, updated_at = now()")
            recipes = [(row, rec) for row, rec in items if rec]
            if recipes:
                with cur.copy(f"COPY recipe_stage (source, source_id, {', '.join(RECIPE_COLS)}) FROM STDIN") as cp:
                    for row, rec in recipes:
                        cp.write_row((row['source'], row['source_id'], rec['prep_minutes'], rec['servings'],
                                      json.dumps(rec['ingredients'], ensure_ascii=False), json.dumps(rec['instructions'], ensure_ascii=False),
                                      rec['total_weight_g'], rec['source_url'], rec['nutrition_note'], rec.get('difficulty'), rec.get('image_credit'),
                                      json.dumps(rec['nutrients']) if rec.get('nutrients') else None))
                rupd = ', '.join(f'{c} = EXCLUDED.{c}' for c in RECIPE_COLS)
                cur.execute(f"INSERT INTO recipe_details (food_id, {', '.join(RECIPE_COLS)}) "
                            f"SELECT f.id, {', '.join('s.' + c for c in RECIPE_COLS)} FROM recipe_stage s "
                            f"JOIN foods f ON f.source = s.source AND f.source_id = s.source_id "
                            f"ON CONFLICT (food_id) DO UPDATE SET {rupd}")
        self.conn.commit()

    SEARCH_INDEXES = {
        'foods_search_trgm': 'CREATE INDEX IF NOT EXISTS foods_search_trgm ON foods USING gin (search_name gin_trgm_ops)',
        'foods_search_prefix': 'CREATE INDEX IF NOT EXISTS foods_search_prefix ON foods (search_name text_pattern_ops)',
    }

    def drop_search_indexes(self):
        """For a big first load: inserting into the search indexes row by row is slow; building them once at the end is fast."""
        if self.conn:
            with self.conn.cursor() as cur:
                for name in self.SEARCH_INDEXES:
                    cur.execute(f'DROP INDEX IF EXISTS {name}')
            self.conn.commit()
            self.dropped = True

    def close(self):
        self.flush()
        if self.conn:
            with self.conn.cursor() as cur:
                if getattr(self, 'dropped', False):
                    log('Building the search indexes')
                    cur.execute("SET maintenance_work_mem = '256MB'")
                    for sql in self.SEARCH_INDEXES.values():
                        cur.execute(sql)
                cur.execute('ANALYZE foods')
            self.conn.commit()
            self.conn.close()


# ======================================================================== helpers: opening files

def open_text(path: str) -> io.TextIOBase:
    """A local file or an http(s) URL, gzip or plain, as streaming text."""
    raw = urllib.request.urlopen(path) if re.match(r'https?://', path) else open(path, 'rb')
    if path.endswith('.gz'):
        raw = gzip.GzipFile(fileobj=raw)
    return io.TextIOWrapper(raw, encoding='utf-8', errors='replace', newline='')


# ======================================================================== Open Food Facts

OFF_DRINK = ('en:beverages', 'en:plant-based-beverages', 'en:waters', 'en:juices', 'en:sodas', 'en:teas', 'en:coffees')
OFF_MEALS = (
    ('drink', OFF_DRINK),
    ('breakfast', ('en:breakfast-cereals', 'en:breakfasts', 'en:mueslis', 'en:porridges')),
    ('dessert', ('en:desserts', 'en:ice-creams', 'en:frozen-desserts', 'en:dairy-desserts', 'en:puddings')),
    ('snack', ('en:snacks', 'en:sweet-snacks', 'en:salty-snacks', 'en:biscuits-and-cakes', 'en:crisps', 'en:chocolates',
               'en:confectioneries', 'en:candies', 'en:cereal-bars', 'en:nuts')),
)


def humanize_tag(tag: str) -> str:
    return tag.split(':', 1)[-1].replace('-', ' ').strip().capitalize()


def load_off(path: str, w: Writer, seen: dict[str, str], limit: int | None):
    log('Open Food Facts:', path)
    f = open_text(path)
    rd = csv.reader(f, delimiter='\t', quoting=csv.QUOTE_NONE)
    head = next(rd)
    ix = {h: i for i, h in enumerate(head)}
    g = lambda r, k: r[ix[k]] if k in ix and ix[k] < len(r) else ''
    n = 0
    for r in rd:
        stats['off_read'] += 1
        name = g(r, 'product_name').strip() or g(r, 'generic_name').strip()
        code = norm_barcode(g(r, 'code'))
        if not name or not code:
            stats['off_skip_no_name_or_code'] += 1
            continue
        cats = g(r, 'categories_tags')
        alcohol = num(g(r, 'alcohol_100g'))
        if (alcohol or 0) > 0 or any(c in cats for c in ALCOHOL_OFF_CATEGORIES) or is_alcoholic_text(name):
            stats['off_skip_alcohol'] += 1
            continue
        kcal = num(g(r, 'energy-kcal_100g'))
        if kcal is None and num(g(r, 'energy_100g')) is not None:
            kcal = num(g(r, 'energy_100g')) / 4.184  # kJ on the label
        p, c, fat, fib = num(g(r, 'proteins_100g')), num(g(r, 'carbohydrates_100g')), num(g(r, 'fat_100g')), num(g(r, 'fiber_100g'))
        if not macros_ok(kcal, p, c, fat, fib):
            stats['off_skip_macros'] += 1
            continue
        if code in seen:
            stats['off_skip_duplicate_barcode'] += 1
            continue
        seen[code] = 'off'
        cat_tags = [t for t in cats.split(',') if t.startswith('en:')]
        category = humanize_tag(cat_tags[-1]) if cat_tags else None
        meal = next((m for m, tags in OFF_MEALS if any(t in cats for t in tags)), 'any')
        form = 'drink' if meal == 'drink' else 'packaged'
        cuisine, _ = detect_cuisine(name)
        serving = num(g(r, 'serving_quantity'))
        w.add(food_row(
            name=name, brand=(g(r, 'brands').split(',')[0].strip() or None), barcode=code, category=category,
            food_form=form, meal_type=meal, region=region_from_countries(g(r, 'countries_tags')), cuisine=cuisine,
            visual_tag=visual_tag(category, table_style=False) if category else visual_tag(name, table_style=False),
            kcal_100g=kcal, protein_100g=p, carbs_100g=c, fat_100g=fat, fiber_100g=fib,
            serving_size_g=serving if serving and 0 < serving <= 2000 else None,
            source='off', source_id=code, is_plus=False, is_verified=False))
        stats['off_loaded'] += 1
        n += 1
        if limit and n >= limit:
            break
    w.flush()
    log(f"  loaded {stats['off_loaded']:,} of {stats['off_read']:,}")


# ======================================================================== USDA FoodData Central

NUTR = {1008: 'kcal', 2048: 'kcal_specific', 2047: 'kcal_general', 1003: 'protein', 1004: 'fat', 1005: 'carbs', 1050: 'carbs_sum',
        1079: 'fiber', 1018: 'alcohol',
        # The FNDDS (survey foods) file lists nutrients by their old USDA numbers instead of the new ids.
        208: 'kcal', 203: 'protein', 204: 'fat', 205: 'carbs', 291: 'fiber', 221: 'alcohol'}
# Extra nutrients kept for the USDA generic foods recipes are worked out from (names and units as the app uses them:
# g, mg or µg per 100 g). Only these foods keep them, so the big branded file doesn't fill the memory.
EXTRA_NUTR = {2000: 'sugar', 1258: 'satFat', 1292: 'monoFat', 1293: 'polyFat', 1257: 'transFat', 1253: 'cholesterol',
              1093: 'sodium', 1092: 'potassium', 1087: 'calcium', 1089: 'iron', 1090: 'magnesium', 1095: 'zinc', 1091: 'phosphorus',
              1103: 'selenium', 1098: 'copper', 1101: 'manganese', 1106: 'vitA', 1162: 'vitC', 1114: 'vitD', 1109: 'vitE',
              1185: 'vitK', 1165: 'thiamin', 1166: 'riboflavin', 1167: 'niacin', 1170: 'pantothenic', 1175: 'vitB6',
              1178: 'vitB12', 1190: 'folate'}
GENERIC_TYPES = ('sr_legacy_food', 'foundation_food')
USDA_SOURCE = {'sr_legacy_food': 'usda_sr', 'foundation_food': 'usda_foundation', 'survey_fndds_food': 'usda_fndds', 'branded_food': 'usda_branded'}


@dataclass
class Generic:
    """A USDA generic food used to work out recipe ingredients."""
    fdc_id: str
    name: str
    tokens: frozenset
    first: tuple
    per100: tuple  # kcal, protein, carbs, fat, fiber
    portions: list = field(default_factory=list)  # (label, grams for one)
    liquid: bool = False
    extra: dict = field(default_factory=dict)  # EXTRA_NUTR values per 100 g


def _zip_member(z: zipfile.ZipFile, name: str) -> str | None:
    return next((m for m in z.namelist() if m.endswith('/' + name) or m == name), None)


def _zip_csv(z: zipfile.ZipFile, name: str) -> Iterator[dict]:
    m = _zip_member(z, name)
    if not m:
        return iter(())
    return csv.DictReader(io.TextIOWrapper(z.open(m), encoding='utf-8', errors='replace', newline=''))


def usda_form(desc: str, category: str, data_type: str) -> str:
    t = normalize(f'{desc} {category}')
    cat = category.lower()
    if data_type == 'branded_food':
        return 'drink' if is_drink(category) or 'beverage' in cat else 'packaged'
    if is_restaurant(t) or 'fast food' in cat or 'restaurant' in cat:
        return 'restaurant'
    if 'beverage' in cat or cat.startswith(('coffee', 'tea', 'soft drink', 'juice', 'water', 'smoothie', 'milk shake')):
        return 'drink'
    if any(k in cat for k in ('mixed dish', 'meals, entrees', 'soups, sauces', 'sandwich', 'pizza', 'burger', 'burrito', 'taco')):
        return 'mixed_dish'
    if cooking_method(desc):
        return 'single_cooked'
    if any(k in cat for k in ('baked products', 'sweets', 'snacks', 'breakfast cereals', 'baby food')):
        return 'mixed_dish'
    return 'raw_ingredient'


def usda_meal(desc: str, category: str, form: str) -> str:
    cat = category.lower()
    if form == 'drink':
        return 'drink'
    if 'breakfast cereal' in cat or 'cereals' == cat:
        return 'breakfast'
    if any(k in cat for k in ('dessert', 'ice cream', 'cakes', 'pies', 'cookies', 'candy', 'sweets')):
        return 'dessert'
    if any(k in cat for k in ('snack', 'chips', 'crackers', 'popcorn', 'nutrition bar')):
        return 'snack'
    return 'any'


def load_usda(path: str, w: Writer, seen: dict[str, str], branded: bool, generics: list[Generic]):
    log('USDA:', path)
    z = zipfile.ZipFile(path)
    cats = {r['id']: r['description'] for r in _zip_csv(z, 'food_category.csv')}
    wweia = {r.get('wweia_food_category', ''): r.get('wweia_food_category_description', '') for r in _zip_csv(z, 'wweia_food_category.csv')}
    fndds_cat = {r['fdc_id']: wweia.get(r.get('wweia_category_number') or r.get('wweia_category_code', ''), '') for r in _zip_csv(z, 'survey_fndds_food.csv')}
    keep = {'sr_legacy_food', 'foundation_food', 'survey_fndds_food'} | ({'branded_food'} if branded else set())
    foods: dict[str, tuple[str, str, str]] = {}
    for r in _zip_csv(z, 'food.csv'):
        if r['data_type'] in keep:
            cat = cats.get(r.get('food_category_id', ''), '') or fndds_cat.get(r['fdc_id'], '')
            foods[r['fdc_id']] = (r['data_type'], r['description'], cat)
    log(f'  {len(foods):,} foods of the kinds we keep')
    brand: dict[str, tuple] = {}
    if branded:
        for r in _zip_csv(z, 'branded_food.csv'):
            if r['fdc_id'] in foods:
                brand[r['fdc_id']] = (r.get('brand_name') or r.get('brand_owner') or '', r.get('gtin_upc', ''), r.get('branded_food_category', ''),
                                      num(r.get('serving_size')) if (r.get('serving_size_unit') or '').lower() in ('g', 'grm', 'ml', 'mlt') else None,
                                      r.get('market_country', ''))
    nut: dict[str, dict] = defaultdict(dict)
    for r in _zip_csv(z, 'food_nutrient.csv'):
        nid = int(r['nutrient_id'] or 0)
        k = NUTR.get(nid) or (EXTRA_NUTR.get(nid) if r['fdc_id'] in foods and foods[r['fdc_id']][0] in GENERIC_TYPES else None)
        if k and r['fdc_id'] in foods:
            v = num(r['amount'])
            if v is not None:
                nut[r['fdc_id']][k] = v
    units = {r['id']: r['name'] for r in _zip_csv(z, 'measure_unit.csv')}
    portions: dict[str, list] = defaultdict(list)
    for r in _zip_csv(z, 'food_portion.csv'):
        if r['fdc_id'] not in foods:
            continue
        g, amt = num(r.get('gram_weight')), num(r.get('amount')) or 1.0
        if not g or amt <= 0:
            continue
        unit = units.get(r.get('measure_unit_id', ''), '')
        label = ' '.join(x for x in ((unit if unit and unit != 'undetermined' else ''), r.get('modifier', ''), r.get('portion_description', '')) if x).strip()
        portions[r['fdc_id']].append((normalize(label), g / amt, int(num(r.get('seq_num')) or 99)))
    for fid, (dtype, desc, cat) in foods.items():
        n = nut.get(fid, {})
        kcal = n.get('kcal', n.get('kcal_specific', n.get('kcal_general')))
        p, fat, fib = n.get('protein'), n.get('fat'), n.get('fiber')
        carbs = n.get('carbs', n.get('carbs_sum'))
        stats['usda_read'] += 1
        b = brand.get(fid)
        category = (b[2] if b else '') or cat
        if (n.get('alcohol') or 0) > 0 or is_alcoholic_text(desc) or 'alcoholic' in category.lower():
            stats['usda_skip_alcohol'] += 1
            continue
        if not macros_ok(kcal, p, carbs, fat, fib):
            stats['usda_skip_macros'] += 1
            continue
        form = usda_form(desc, category, dtype)
        code = norm_barcode(b[1]) if b else None
        if code:
            if code in seen and seen[code] != USDA_SOURCE[dtype]:
                stats['usda_skip_duplicate_barcode'] += 1
                continue
            seen[code] = USDA_SOURCE[dtype]
        port = sorted(portions.get(fid, []), key=lambda x: x[2])
        serving = (b[3] if b and b[3] and b[3] <= 2000 else None) or (port[0][1] if port else None)
        dish = form in ('restaurant', 'mixed_dish')
        cuisine, region = detect_cuisine(desc) if dish else (None, None)
        if b and not region:
            region = 'North America' if (b[4] or 'United States') == 'United States' else 'Global'
        w.add(food_row(
            name=desc, brand=(b[0].strip().title() or None) if b else None, barcode=code, category=category or None,
            food_form=form, meal_type=usda_meal(desc, category, form), region=region or 'Global', cuisine=cuisine,
            visual_tag=visual_tag(desc), kcal_100g=kcal, protein_100g=p, carbs_100g=carbs, fat_100g=fat, fiber_100g=fib,
            serving_size_g=serving if serving and serving > 0 else None, source=USDA_SOURCE[dtype], source_id=fid,
            is_plus=False, is_verified=dtype != 'branded_food'))
        stats[f'usda_loaded_{dtype}'] += 1
        if dtype in ('sr_legacy_food', 'foundation_food'):
            segs = [normalize(s) for s in desc.split(',')]
            toks = frozenset(singular(t) for s in segs for t in s.split())
            liquid = bool(re.search(r'beverage|fats and oils|soups|dairy', cat.lower())) or bool(re.search(r'\b(milk|juice|water|broth|stock|vinegar|oil|sauce|syrup|cream)\b', normalize(desc)))
            generics.append(Generic(fid, desc, toks, tuple(singular(t) for t in segs[0].split()),
                                    (kcal, p, carbs, fat, fib), [(l, g) for l, g, _ in port], liquid,
                                    {k: n[k] for k in EXTRA_NUTR.values() if n.get(k) is not None}))
    w.flush()
    log('  loaded', {k: v for k, v in stats.items() if k.startswith('usda_')})


# ======================================================================== FAO / INFOODS

# ---------------------------------------------------------------- the app's own checked tables
APP_TABLES = {  # source letter in public/data/foods*.json -> (source name, region, official table?)
    'w': ('infoods:wafct_2019', 'Africa', True),        # FAO/INFOODS West African Food Composition Table 2019
    'u': ('cofid_uk', 'Europe', True),                   # McCance and Widdowson's CoFID (UK)
    'a': ('afcd_au', 'Oceania', True),                   # Australian Food Composition Database
    'r': ('world_dishes', None, False),                  # standard recipes worked out from official ingredient records
}


def load_app_foods(path: str, w: 'Writer', categories: dict | None = None) -> dict:
    """Foods the Nutivili app already ships (public/data/foods.json and foods-more.json, path or URL):
    the FAO/INFOODS West African table, UK and Australian tables, and about 12,000 world dishes.
    USDA rows in those files are skipped here because --usda loads them from USDA directly."""
    log('App food tables:', path)
    if path.startswith('http'):
        import urllib.request
        data = json.load(urllib.request.urlopen(path, timeout=120))
    else:
        data = json.load(open(path, encoding='utf-8'))
    cats = {**(categories or {}), **data.get('categories', {})}
    for r in data.get('foods', []):
        fid, name, cat_id, state, p, kcal, fat, carbs, fib, portions, src = r[:11]
        if src not in APP_TABLES:
            continue
        stats['app_read'] += 1
        source, region, official = APP_TABLES[src]
        category = cats.get(str(cat_id), '')
        if is_alcoholic_text(name) or is_alcoholic_text(category):
            stats['app_skip_alcohol'] += 1
            continue
        if not macros_ok(kcal, p, carbs, fat, fib):
            stats['app_skip_macros'] += 1
            continue
        cuisine, reg = detect_cuisine(name)
        low = category.lower()
        if src == 'r':
            form = 'drink' if is_drink(name) else 'regional_dish' if cuisine else 'mixed_dish'
        elif 'beverage' in low:
            form = 'drink'
        elif re.search(r'dish|soups?|sauces|mixed', low) or cuisine:
            form = 'regional_dish' if src == 'w' or cuisine else 'mixed_dish'
        elif state == 'raw':
            form = 'raw_ingredient'
        else:
            form = 'single_cooked' if state == 'cooked' or cooking_method(name) else 'raw_ingredient'
        meal = 'drink' if form == 'drink' else usda_meal(name, category, form)
        serving = next((g for _, g in portions or [] if g and 0 < g <= 5000), None)
        w.add(food_row(
            name=name, category=category or None, food_form=form, meal_type=meal, region=region or reg or 'Global',
            cuisine=cuisine, visual_tag=visual_tag(name, table_style=src != 'r'),
            kcal_100g=kcal, protein_100g=p, carbs_100g=carbs, fat_100g=fat, fiber_100g=fib, serving_size_g=serving,
            source=source, source_id=str(fid), is_plus=False, is_verified=official))
        stats[f'app_loaded_{source}'] += 1
    return cats


def load_infoods(path: str, w: Writer, region: str | None):
    log('FAO/INFOODS:', path)
    if path.endswith('.json'):
        data = json.load(open(path, encoding='utf-8'))
        table = data.get('source', 'FAO/INFOODS')
        rows = data.get('foods', [])
    else:
        rows = list(csv.DictReader(open(path, encoding='utf-8-sig', newline='')))
        table = rows[0].get('table') if rows and rows[0].get('table') else path.rsplit('/', 1)[-1].rsplit('.', 1)[0]
    slug = re.sub(r'[^a-z0-9]+', '_', table.lower()).strip('_')[:40]
    pick = lambda r, *keys: next((r[k] for k in keys if k in r and r[k] not in (None, '')), None)
    for i, r in enumerate(rows):
        stats['infoods_read'] += 1
        name = str(pick(r, 'name', 'food', 'food_name') or '').strip()
        kcal, p = num(pick(r, 'kcal', 'energy_kcal', 'energy')), num(pick(r, 'protein'))
        c, fat, fib = num(pick(r, 'carbs', 'carbohydrate', 'carbohydrates')), num(pick(r, 'fat')), num(pick(r, 'fiber', 'fibre'))
        if not name or is_alcoholic_text(name):
            stats['infoods_skip'] += 1
            continue
        if not macros_ok(kcal, p, c, fat, fib):
            stats['infoods_skip_macros'] += 1
            continue
        group = str(pick(r, 'group', 'category') or '')
        cuisine, reg = detect_cuisine(name)
        dish = bool(re.search(r'mixed|dish|composite|recipe|soup|stew|sauce', group.lower())) or cuisine is not None
        form = 'drink' if 'beverage' in group.lower() else 'regional_dish' if dish else 'single_cooked' if cooking_method(name) else 'raw_ingredient'
        w.add(food_row(
            name=name, category=group or None, food_form=form, meal_type='drink' if form == 'drink' else 'any',
            region=pick(r, 'region') or region or reg or 'Global', cuisine=pick(r, 'cuisine') or cuisine, visual_tag=visual_tag(name),
            kcal_100g=kcal, protein_100g=p, carbs_100g=c, fat_100g=fat, fiber_100g=fib,
            serving_size_g=num(pick(r, 'serving_size_g', 'serving')), source=f'infoods:{slug}',
            source_id=str(pick(r, 'code', 'id') or i), is_plus=False, is_verified=True))
        stats['infoods_loaded'] += 1
    w.flush()
    log(f"  loaded {stats['infoods_loaded']:,}")


# ======================================================================== recipe ingredients -> grams -> nutrition

MASS = {'g': 1, 'gram': 1, 'grams': 1, 'gm': 1, 'kg': 1000, 'kilogram': 1000, 'oz': 28.35, 'ounce': 28.35, 'ounces': 28.35,
        'lb': 453.6, 'lbs': 453.6, 'pound': 453.6, 'pounds': 453.6, 'mg': 0.001}
VOLUME = {'ml': 1, 'milliliter': 1, 'millilitre': 1, 'l': 1000, 'liter': 1000, 'litre': 1000, 'dl': 100, 'cl': 10,
          'cup': 236.6, 'cups': 236.6, 'c': 236.6, 'tbsp': 14.79, 'tablespoon': 14.79, 'tablespoons': 14.79, 'tbs': 14.79, 'tbl': 14.79,
          'tsp': 4.93, 'teaspoon': 4.93, 'teaspoons': 4.93, 'pt': 473.2, 'pint': 473.2, 'pints': 473.2, 'qt': 946.4, 'quart': 946.4,
          'quarts': 946.4, 'gal': 3785, 'gallon': 3785, 'fl oz': 29.57, 'fluid ounce': 29.57}
COUNT = {'large', 'medium', 'small', 'extra large', 'jumbo', 'whole', 'piece', 'pieces', 'each', 'clove', 'cloves', 'slice', 'slices',
         'stick', 'sticks', 'stalk', 'stalks', 'ear', 'ears', 'head', 'heads', 'fillet', 'fillets', 'breast', 'breasts', 'leaf', 'leaves'}
TINY = {'pinch', 'pinches', 'dash', 'dashes', 'sprinkle', 'drop', 'drops', 'smidgen'}
CONTAINERS = {'can', 'cans', 'pkg', 'pkgs', 'package', 'packages', 'jar', 'jars', 'box', 'boxes', 'bottle', 'bottles', 'envelope', 'envelopes',
              'bag', 'bags', 'carton', 'cartons', 'container', 'containers', 'tin', 'tins', 'packet', 'packets', 'bunch', 'bunches'}
FRAC = {'½': .5, '¼': .25, '¾': .75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': .125, '⅜': .375, '⅝': .625, '⅞': .875, '⅕': .2}
SEASONING = re.compile(r'^(salt|pepper|black pepper|salt and pepper|seasoning|seasonings|spices?|herbs?|water|ice|ice cubes|cooking spray|'
                       r'nonstick spray|parsley|cilantro|coriander leaves|basil|oregano|thyme|rosemary|dill|mint|chives|paprika|cayenne|'
                       r'chili flakes|red pepper flakes|garlic powder|onion powder|cumin|turmeric|nutmeg|cinnamon|cloves|bay leaf|bay leaves|'
                       r'sesame seeds|lemon zest|orange zest|food coloring|vanilla|vanilla extract|almond extract|garnish)$')
DESCRIPTORS = set((
    'fresh freshly chopped minced diced sliced large small medium firmly packed lightly softened melted beaten grated shredded '
    'boneless skinless boned peeled seeded cored halved quartered cubed crushed finely coarsely thinly thickly cut into pieces piece '
    'optional divided room temperature cold warm hot frozen thawed ripe drained rinsed trimmed cleaned washed sifted unsifted '
    'packed heaping level about approximately plus more extra virgin good quality organic or and to taste for garnish serving '
    'such as like broken torn uncooked dry dried canned can of a an the few some style bite size sized inch inches thick thin '
    'lean extra-lean whole skinned light dark mild sharp fine coarse'
).split())
# Words that change the food a lot; the match must not quietly drop them.
STRONG = {'brown', 'powdered', 'confectioner', 'whole', 'wheat', 'cream', 'sour', 'evaporated', 'condensed', 'ground', 'smoked',
          'sweet', 'coconut', 'almond', 'soy', 'peanut', 'chocolate', 'cocoa', 'self', 'rising', 'cake', 'corn', 'rice', 'oat', 'baking',
          'cheddar', 'mozzarella', 'parmesan', 'ricotta', 'feta', 'cottage', 'skim', 'buttermilk', 'yogurt', 'greek', 'tomato', 'paste',
          'sauce', 'juice', 'broth', 'stock', 'bouillon', 'soup', 'mix', 'chip', 'chips', 'syrup', 'honey', 'maple', 'olive', 'sesame'}
AVOID = {'dehydrated', 'powder', 'powdered', 'frozen', 'canned', 'babyfood', 'baby', 'infant', 'imitation', 'substitute', 'low', 'reduced',
         'free', 'industrial', 'commercial', 'mix', 'dry', 'concentrate', 'prepared', 'ns', 'fast', 'restaurant', 'diet', 'unenriched',
         'nonfat', 'lowfat', 'fortified', 'formulated', 'unsweetened', 'sweetened', 'stuffing', 'canned', 'school', 'lunch'}
PREFER = {
    # Plain, common versions for the most-used ingredient words (matched against USDA SR Legacy names).
    'flour': 'wheat flour white all purpose enriched bleached', 'all purpose flour': 'wheat flour white all purpose enriched bleached',
    'plain flour': 'wheat flour white all purpose enriched bleached', 'sugar': 'sugar granulated', 'white sugar': 'sugar granulated',
    'granulated sugar': 'sugar granulated', 'brown sugar': 'sugar brown', 'powdered sugar': 'sugar powdered',
    'confectioner sugar': 'sugar powdered', 'butter': 'butter salted', 'unsalted butter': 'butter without salt', 'margarine': 'margarine regular',
    'egg': 'egg whole raw fresh', 'eggs': 'egg whole raw fresh', 'egg white': 'egg white raw fresh', 'egg yolk': 'egg yolk raw fresh',
    'milk': 'milk whole 3.25% milkfat', 'water': 'water tap drinking', 'salt': 'salt table', 'oil': 'oil soybean salad or cooking',
    'vegetable oil': 'oil soybean salad or cooking', 'cooking oil': 'oil soybean salad or cooking', 'canola oil': 'oil canola',
    'olive oil': 'oil olive salad or cooking', 'onion': 'onion raw', 'onions': 'onion raw', 'garlic': 'garlic raw',
    'baking soda': 'leavening agent baking soda', 'baking powder': 'leavening agent baking powder double acting sodium aluminum sulfate',
    'vanilla': 'vanilla extract', 'vanilla extract': 'vanilla extract', 'black pepper': 'spice pepper black', 'pepper': 'spice pepper black',
    'cinnamon': 'spice cinnamon ground', 'rice': 'rice white long grain regular raw enriched', 'white rice': 'rice white long grain regular raw enriched',
    'potato': 'potato flesh and skin raw', 'potatoes': 'potato flesh and skin raw', 'tomato': 'tomato red ripe raw year round average',
    'tomatoes': 'tomato red ripe raw year round average', 'ground beef': 'beef ground 80% lean meat 20% fat raw',
    'chicken breast': 'chicken broiler or fryer breast meat only raw', 'chicken': 'chicken broiler or fryer meat and skin raw',
    'cream cheese': 'cheese cream', 'sour cream': 'cream sour cultured', 'heavy cream': 'cream fluid heavy whipping',
    'whipping cream': 'cream fluid heavy whipping', 'cheddar cheese': 'cheese cheddar', 'parmesan cheese': 'cheese parmesan grated',
    'mozzarella cheese': 'cheese mozzarella whole milk', 'honey': 'honey', 'lemon juice': 'lemon juice raw', 'lime juice': 'lime juice raw',
    'soy sauce': 'soy sauce made from soy and wheat shoyu', 'mayonnaise': 'salad dressing mayonnaise regular', 'ketchup': 'catsup',
    'mustard': 'mustard prepared yellow', 'bread': 'bread white commercially prepared', 'carrot': 'carrot raw', 'carrots': 'carrot raw',
    'celery': 'celery raw', 'green pepper': 'pepper sweet green raw', 'bell pepper': 'pepper sweet green raw', 'banana': 'banana raw',
    'bananas': 'banana raw', 'apple': 'apple raw with skin', 'apples': 'apple raw with skin', 'oats': 'cereal oat regular and quick not fortified dry',
    'rolled oats': 'cereal oat regular and quick not fortified dry', 'cocoa': 'cocoa dry powder unsweetened', 'chocolate chips': 'candies semisweet chocolate',
    'semisweet chocolate chips': 'candies semisweet chocolate', 'walnuts': 'nut walnut english', 'pecans': 'nut pecan', 'almonds': 'nut almond',
    'peanut butter': 'peanut butter smooth style without salt', 'buttermilk': 'milk buttermilk fluid cultured lowfat', 'yogurt': 'yogurt plain whole milk',
    'plain yogurt': 'yogurt plain whole milk', 'chicken broth': 'soup chicken broth ready to serve', 'beef broth': 'soup beef broth bouillon consomme prepared with equal volume water',
    'spinach': 'spinach raw', 'mushrooms': 'mushroom white raw', 'mushroom': 'mushroom white raw', 'shrimp': 'crustacean shrimp raw',
    'salmon': 'fish salmon atlantic farmed raw', 'bacon': 'pork cured bacon unprepared', 'cornstarch': 'cornstarch', 'corn starch': 'cornstarch',
    'cooked rice': 'rice white long grain regular enriched cooked', 'cooked white rice': 'rice white long grain regular enriched cooked',
    'cooked chicken': 'chicken broiler or fryer meat only cooked roasted', 'cooked chicken breast': 'chicken broiler or fryer breast meat only cooked roasted',
    'spaghetti': 'pasta dry enriched', 'pasta': 'pasta dry enriched', 'macaroni': 'pasta dry enriched', 'penne': 'pasta dry enriched',
    'egg noodle': 'noodles egg dry enriched', 'noodles': 'noodles egg dry enriched', 'oats': 'cereals oats regular and quick not fortified dry',
    'rolled oats': 'cereals oats regular and quick not fortified dry', 'oatmeal': 'cereals oats regular and quick not fortified dry',
    'quick oats': 'cereals oats regular and quick not fortified dry', 'nut': 'nut mixed dry roasted with peanut without salt',
    'nuts': 'nut mixed dry roasted with peanut without salt', 'chopped nuts': 'nut mixed dry roasted with peanut without salt',
    'pecan': 'nut pecan', 'walnut': 'nut walnut english', 'almond': 'nut almond', 'evaporated milk': 'milk canned evaporated with added vitamin d and without added vitamin a',
    'self rising flour': 'wheat flour white all purpose self rising enriched', 'bread flour': 'wheat flour white bread enriched',
    'whole wheat flour': 'wheat flour whole grain',
}


@dataclass
class Line:
    text: str
    name: str
    grams: float | None
    food: str | None
    status: str  # ok, tiny, unmatched, unweighed


def ingredient_json(l: 'Line', ing: 'Ingredients') -> dict:
    """One recipe ingredient for the app: the text, its weight, the USDA food it was matched to and that food's
    values per 100 g (kcal, protein, carbs, fat, fiber), so the app can recount the dish when an amount is changed."""
    out: dict = {'text': l.text, 'grams': round(l.grams, 1) if l.grams else None, 'food': l.food}
    g = ing.by_fname.get(l.food) if l.food else None
    if g:
        out['per100'] = dict(zip(('kcal', 'protein', 'carbs', 'fat', 'fiber'), (None if v is None else round(v, 2) for v in g.per100)))
        # The other nutrients as one short list in EXTRA_NUTR order (null = no USDA value), to keep the rows small.
        more = [g.extra.get(k) for k in EXTRA_NUTR.values()]
        if any(v is not None for v in more):
            out['more'] = [None if v is None else float(f'{v:.4g}') for v in more]
    return out


class Ingredients:
    """Matches recipe ingredient names to USDA generic foods and turns amounts into grams."""

    def __init__(self, generics: list[Generic]):
        self.foods = generics
        self.by_fname = {g.name: g for g in generics}
        self.by_token: dict[str, list[int]] = defaultdict(list)
        for i, g in enumerate(generics):
            for t in g.tokens:
                self.by_token[t].append(i)
        self.cache: dict[str, Generic | None] = {}

    @staticmethod
    def clean(name: str) -> list[str]:
        t = normalize(re.sub(r'\([^)]*\)', ' ', name))
        return [singular(w) for w in t.split() if w not in DESCRIPTORS and not w.replace('.', '').isdigit()]

    def match(self, name: str, cooked: bool = False) -> Generic | None:
        key = ' '.join(self.clean(name))
        ck = f'{key}|{cooked}'
        if ck in self.cache:
            return self.cache[ck]
        toks = key.split()
        best: Generic | None = None
        if toks:
            pref = PREFER.get(key) or PREFER.get(normalize(name))
            if pref and cooked and ' raw' in f' {pref}':
                cooked_pref = PREFER.get(f'cooked {key}')
                if cooked_pref:
                    pref = cooked_pref
            want = [singular(w) for w in pref.split()] if pref else toks
            head = want[0] if pref else toks[-1]
            cands = self.by_token.get(head, [])
            scored = []
            for i in cands:
                g = self.foods[i]
                missing = [t for t in want if t not in g.tokens]
                if pref and missing:
                    continue
                if not pref:
                    if any(t in STRONG for t in missing) or len(missing) > (1 if len(toks) >= 3 else 0):
                        continue
                s = 0.0
                if head in g.first:
                    s += 4
                if g.first and set(g.first) <= set(toks) | set(want):
                    s += 2
                if 'raw' in g.tokens and not cooked:
                    s += 1
                if cooked and 'cooked' in g.tokens:
                    s += 1.5
                if g.portions:  # a food with household measures can be weighed from cups, spoons and pieces
                    s += 2
                s -= 1.5 * len([t for t in g.tokens & AVOID if t not in toks and t not in want])
                s -= 0.12 * len(g.tokens - set(toks) - set(want))
                s -= 3 * len(missing)
                scored.append((s, -len(g.name), i))
            if scored:
                best = self.foods[max(scored)[2]]
        self.cache[ck] = best
        return best

    @staticmethod
    def _qty(s: str) -> tuple[float | None, str]:
        s = s.strip()
        for k, v in FRAC.items():
            s = re.sub(rf'(\d)\s*{k}', lambda m: f'{m.group(1)} {v}', s).replace(k, f' {v} ')
        m = re.match(r'^\s*(?:(\d+)\s+(\d+)/(\d+)|(\d+)/(\d+)|(\d+(?:\.\d+)?)(?:\s+(0?\.\d+))?)', s)
        if not m:
            return None, s
        if m.group(1):
            q = int(m.group(1)) + int(m.group(2)) / max(int(m.group(3)), 1)
        elif m.group(4):
            q = int(m.group(4)) / max(int(m.group(5)), 1)
        else:
            q = float(m.group(6)) + (float(m.group(7)) if m.group(7) else 0)
        rest = s[m.end():]
        r = re.match(r'^\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)(?:/(\d+))?', rest)  # a range: take the middle
        if r:
            hi = float(r.group(1)) / (int(r.group(2)) if r.group(2) else 1)
            if hi > q:
                q = (q + hi) / 2
            rest = rest[r.end():]
        return q, rest

    def grams(self, g: Generic, qty: float, unit: str | None) -> float | None:
        if unit in MASS:
            return qty * MASS[unit]
        if unit in VOLUME:
            ml = qty * VOLUME[unit]
            for lab, base in (('cup', 236.6), ('tbsp', 14.79), ('tablespoon', 14.79), ('tsp', 4.93), ('teaspoon', 4.93), ('fl oz', 29.57)):
                p = next((gr for l, gr in g.portions if l.startswith(lab)), None)
                if p:
                    return ml * p / base
            return ml * (0.92 if 'oil' in g.tokens else 1.0) if g.liquid else None
        size = unit if unit in ('large', 'medium', 'small', 'extra large', 'jumbo') else None
        if unit in ('stick', 'sticks') and ({'butter', 'margarine'} & g.tokens):
            return qty * 113.4
        if unit in ('clove', 'cloves', 'slice', 'slices', 'stalk', 'stalks', 'ear', 'ears', 'head', 'heads', 'leaf', 'leaves', 'fillet', 'fillets', 'breast', 'breasts'):
            word = singular(unit)
            p = next((gr for l, gr in g.portions if re.search(rf'\b{word}', l)), None)
            return qty * p if p else None
        if unit is None or unit in ('whole', 'piece', 'pieces', 'each') or size:
            order = [size] if size else ['medium', 'large', 'whole', 'each', 'fruit', 'piece', 'small', 'egg']
            for want in order:
                p = next((gr for l, gr in g.portions if re.search(rf'\b{want}\b', l) and not re.search(r'\b(cup|tbsp|tsp|oz|slice)', l)), None)
                if p:
                    return qty * p
            return None
        return None

    def line(self, text: str, ner: list[str]) -> Line:
        raw = text.strip()
        low = raw.lower()
        name = next((n for n in sorted(ner, key=len, reverse=True) if n and n.lower() in low), None)
        if re.search(r'\b(optional|for garnish|to serve|for serving|for dusting|for frying)\b', low):
            return Line(raw, name or raw, 0.0, None, 'tiny')
        qty, rest = self._qty(raw)
        size_g = None
        pm = re.match(r'^\s*\(\s*(\d+(?:\.\d+)?)\s*(?:-|to)?\s*(oz|ounce|ounces|g|grams?|ml|lb|fl\.? ?oz)\.?\s*\)', rest, re.I)
        if pm:  # "1 (10 oz.) can"
            u = pm.group(2).lower().replace('.', '').replace('fl oz', 'fl oz')
            size_g = float(pm.group(1)) * (MASS.get(u) or MASS.get(u.rstrip('s')) or VOLUME.get(u) or 1)
            rest = rest[pm.end():]
        um = re.match(r'^\s*(fl\.?\s?oz|extra large|[A-Za-z]+)\.?\b', rest)
        unit = None
        if um:
            word = um.group(1)
            w = word.lower().replace('.', '').replace('fl oz', 'fl oz')
            if word == 'T':
                w = 'tbsp'
            elif word == 't':
                w = 'tsp'
            if w in MASS or w in VOLUME or w in COUNT or w in TINY or w in CONTAINERS:
                unit = w
                rest = rest[um.end():]
                pm2 = re.match(r'^\s*\(\s*(\d+(?:\.\d+)?)\s*(oz|ounce|ounces|g|grams?|ml|lb|fl\.? ?oz)\.?\s*\)', rest, re.I)
                if pm2 and size_g is None and w in CONTAINERS:  # "1 can (400 g) beans"
                    u = pm2.group(2).lower().replace('.', '')
                    size_g = float(pm2.group(1)) * (MASS.get(u) or MASS.get(u.rstrip('s')) or VOLUME.get(u) or 1)
                    rest = rest[pm2.end():]
        line_name = re.split(r',|\bor\b|\band/or\b', re.sub(r'^\s*(?:\.|of\b)\s*', '', re.sub(r'\([^)]*\)', ' ', rest)))[0].strip()
        bracket = ' '.join(re.findall(r'\(([^)0-9]+)\)', rest))
        cooked = bool(re.search(r'\b(cooked|leftover|boiled|steamed|roasted|grilled|baked|canned|tinned)\b', low)) or unit in ('can', 'cans', 'tin', 'tins')
        g = None
        for cand in (bracket, line_name, name):  # a food named in brackets is the most specific: 'nuts (pecans)'
            if cand and ' '.join(self.clean(cand)):
                g = self.match(cand, cooked)
                if g:
                    name = cand
                    break
        name = name or line_name or rest
        cleaned = ' '.join(self.clean(name))
        if unit in TINY or ('to taste' in low and qty is None):
            return Line(raw, name, 0.0, None, 'tiny')
        if qty is None and SEASONING.match(cleaned or normalize(name)):
            return Line(raw, name, 0.0, None, 'tiny')
        if g is None:
            return Line(raw, name, None, None, 'tiny' if SEASONING.match(cleaned) else 'unmatched')
        if qty is None:
            qty = 1.0 if unit else None
        if qty is None:
            return Line(raw, name, None, g.name, 'unweighed')
        if unit in CONTAINERS:
            grams = qty * size_g if size_g else None
        elif size_g and unit is None:
            grams = qty * size_g
        else:
            grams = self.grams(g, qty, unit)
        if grams is None or grams <= 0 or grams > 20000:
            return Line(raw, name, None, g.name, 'tiny' if SEASONING.match(cleaned) else 'unweighed')
        return Line(raw, name, grams, g.name, 'ok')

    def exact(self, lines: list[str], foods: list) -> tuple[dict | None, list[Line]]:
        """Recipes that name the exact USDA food and grams for each ingredient (our own collection): no guessing."""
        if len(foods) != len(lines):
            return None, []
        out = []
        for text, f in zip(lines, foods):
            name, grams = (f + [None, None])[:2] if isinstance(f, list) else (None, None)
            if not name:
                out.append(Line(text, text, 0.0, None, 'tiny'))
            elif name in self.by_fname and isinstance(grams, (int, float)) and 0 < grams <= 20000:
                out.append(Line(text, text, float(grams), name, 'ok'))
            else:
                out.append(Line(text, text, None, None, 'unmatched'))
        return self._total(out)

    def nutrition(self, lines: list[str], ner: list[str]) -> tuple[dict | None, list[Line]]:
        return self._total([self.line(t, ner) for t in lines if t and t.strip()])

    def _total(self, out: list[Line]) -> tuple[dict | None, list[Line]]:
        if not out or any(l.status in ('unmatched', 'unweighed') for l in out):
            return None, out
        total_g = sum(l.grams or 0 for l in out)
        if total_g < 50 or sum(1 for l in out if l.status == 'ok') < 2:
            return None, out
        by_name = self.by_fname
        tot = [0.0] * 5
        fiber_known = True
        for l in out:
            if l.status != 'ok':
                continue
            g = by_name[l.food]
            for k in range(4):
                tot[k] += g.per100[k] * l.grams / 100
            if g.per100[4] is None:
                fiber_known = False
            else:
                tot[4] += g.per100[4] * l.grams / 100
        per100 = [x / total_g * 100 for x in tot]
        # Each extra nutrient only when every weighed ingredient has a USDA value for it; otherwise it stays unknown.
        gens = [(by_name[l.food], l.grams) for l in out if l.status == 'ok']
        extra = {k: round(sum(g.extra[k] * w for g, w in gens) / total_g, 3)
                 for k in EXTRA_NUTR.values() if all(k in g.extra for g, _ in gens)}
        if not macros_ok(per100[0], per100[1], per100[2], per100[3], per100[4] if fiber_known else None):
            return None, out
        return {'kcal': per100[0], 'protein': per100[1], 'carbs': per100[2], 'fat': per100[3], 'fiber': per100[4] if fiber_known else None,
                'total_g': total_g, 'total_kcal': tot[0], 'extra': extra}, out


# ======================================================================== recipes: meal type, filters, selection

NON_FOOD = re.compile(r'\b(play ?dough|playdough|dog|dogs|puppy|cat food|bird ?seed|bird food|suet|slime|soap|candle|ornament|ornaments|'
                      r'potpourri|bubble solution|finger paint|paint|clay|bath|scrub|lotion|lip balm|deodorant|cleaner|fertilizer|bait)\b')
COMPONENT = re.compile(r'\b(sauce|dressing|marinade|rub|seasoning|spice mix|spice blend|glaze|frosting|icing|gravy|stock|vinaigrette|'
                       r'syrup|jam|jelly|preserves|pickles?|relish|condiment|butter cream|buttercream|filling|crust|pastry dough|dough)\b')
WHOLE_DISH = re.compile(r'\b(with|and|in|on)\b.*\b(sauce|gravy|glaze|dressing)\b|\b(in|with) .* sauce\b')
AFRICAN_SOUP = re.compile(r'\b(egusi|ogbono|okra|okro|efo|edikang|afang|banga|oha|nsala|ewedu|gbegiri|groundnut soup|light soup|palm nut)\b')

TITLE_RULES = [
    ('drink', r'\b(smoothie|smoothies|shake|milkshake|juice|lemonade|limeade|punch|iced tea|sweet tea|tea|chai|coffee|latte|cappuccino|'
              r'frappe|frappuccino|cocoa|hot chocolate|lassi|horchata|agua fresca|cooler|spritzer|slushie|slushy|kombucha|zobo|kunu|'
              r'bissap|sobolo|eggnog|cider|nog|soda|tonic|drink|beverage|infused water)\b'),
    ('dessert', r'\b(cake|cakes|cupcake|cupcakes|cheesecake|pie|tart|tarts|cookie|cookies|brownie|brownies|blondie|pudding|ice cream|gelato|'
                r'sorbet|sherbet|mousse|custard|fudge|candy|candies|truffle|truffles|cobbler|crisp|crumble|tiramisu|baklava|flan|parfait|'
                r'trifle|souffle|meringue|pavlova|macaron|macaroon|eclair|cannoli|churro|churros|donut|donuts|doughnut|doughnuts|'
                r'bar cookies|lamington|halwa|halva|kheer|gulab jamun|mochi|panna cotta|bread pudding|sundae|popsicle|dessert|sweets?)\b'),
    ('breakfast', r'\b(pancake|pancakes|waffle|waffles|french toast|omelet|omelette|scrambled eggs|eggs benedict|granola|oatmeal|porridge|'
                  r'muesli|breakfast|brunch|hash brown|hash browns|bagel|bagels|akara|ogi|pap|akamu|shakshuka|shakshouka|overnight oats|'
                  r'biscuits and gravy|huevos rancheros|chilaquiles|idli|dosa|upma|poha|crepe|crepes|muffin|muffins|frittata|'
                  r'egg muffin|breakfast burrito|congee|cereal|smoothie bowl|avocado toast|menemen|full english|kedgeree)\b'),
    ('snack', r'\b(chips|crisps|crackers|popcorn|trail mix|granola bar|granola bars|energy balls?|energy bites?|protein balls?|protein bars?|'
              r'puff puff|chin chin|plantain chips|kelewele|samosa|samosas|pretzel|pretzels|jerky|roasted chickpeas|scone|scones|'
              r'meat pie|sausage roll|sausage rolls|spring roll|spring rolls|egg roll|egg rolls|empanada|empanadas|nuts|snack|snacks|'
              r'bites|nachos|popsicles|fruit leather|rice cakes?|mandazi|puff|puffs|suya|kebabs? on sticks|skewers?)\b'),
    ('starter', r'\b(soup|soups|chowder|bisque|gazpacho|broth|consomme|appetizer|appetizers|starter|dip|dips|hummus|salsa|guacamole|'
                r'bruschetta|crostini|deviled eggs|canape|canapes|stuffed mushrooms|tapas|mezze|meze|antipasto|ceviche|carpaccio|'
                r'pate|terrine|wings|salad|salads|slaw|coleslaw|pepper soup)\b'),
    ('lunch', r'\b(sandwich|sandwiches|wrap|wraps|panini|burger|burgers|quesadilla|quesadillas|pita|sub|hoagie|po boy|banh mi|sloppy joes?|'
              r'grilled cheese|club|blt|melt|bowl|bowls|tacos?|burrito|burritos|pizza|flatbread|noodle salad|pasta salad|chicken salad|'
              r'tuna salad|egg salad|taco salad|ramen|pho|bento|onigiri|kimbap|gyro|shawarma|falafel|hot dog|hot dogs|toastie)\b'),
    ('dinner', r'\b(casserole|roast|roasted|stew|curry|curries|steak|steaks|lasagna|lasagne|meatloaf|pot roast|chops?|fillet|fillets|filet|'
               r'tenderloin|ribs|brisket|bake|baked chicken|stir fry|stir-fry|risotto|paella|biryani|jollof|tagine|chili|goulash|stroganoff|'
               r'enchiladas?|fajitas?|pasta|spaghetti|fettuccine|penne|linguine|alfredo|bolognese|carbonara|gnocchi|dumplings|pot pie|'
               r'shepherds pie|cottage pie|moussaka|fried rice|pilaf|pilau|dal|dhal|korma|tikka|vindaloo|rendang|adobo|mole|jambalaya|gumbo|'
               r'egusi|ogbono|fufu|pounded yam|eba|amala|ugali|injera|tibs|wat|teriyaki|bulgogi|bibimbap|pad thai|chicken|beef|pork|lamb|'
               r'fish|salmon|shrimp|tofu|meatballs|kebab|kebabs|schnitzel|cutlets?|dinner|supper|main dish|entree)\b'),
]
TITLE_RX = [(m, re.compile(rx)) for m, rx in TITLE_RULES]
MAIN_SALAD = re.compile(r'\b(chicken|tuna|shrimp|steak|beef|salmon|egg|taco|pasta|quinoa|noodle|potato|cobb|chef|nicoise)\b')
FOODCOM_TAGS = [('drink', {'beverages', 'smoothies', 'shakes', 'punch', 'lemonade', }),
                ('dessert', {'desserts', 'cakes', 'cookies-and-brownies', 'pies-and-tarts', 'frozen-desserts', 'candy', 'puddings-and-mousses'}),
                ('breakfast', {'breakfast', 'brunch', 'pancakes-and-waffles', 'breakfast-eggs'}),
                ('snack', {'snacks', 'snacks-sweet', 'snacks-kid-friendly'}),
                ('starter', {'appetizers', 'soups-stews', 'salads', 'dips', 'finger-food'}),
                ('lunch', {'lunch', 'sandwiches'}),
                ('dinner', {'main-dish', 'one-dish-meal', 'dinner-party', 'casseroles', 'side-dishes'})]


def meal_of(title: str, tags: set[str] | None, key: int) -> str | None:
    """Which of the 7 quota meals a recipe belongs to, or None if it isn't clear (those aren't used)."""
    t = normalize(title)
    if tags:
        for meal, ts in FOODCOM_TAGS:
            if tags & ts:
                if meal == 'starter' and 'soups-stews' in tags & ts and re.search(r'\bstew\b', t):
                    return 'dinner'
                if meal == 'dinner' and 'side-dishes' in tags and not (tags & {'main-dish', 'one-dish-meal'}):
                    return 'dinner' if key % 2 else 'lunch'
                break
        else:
            meal = None
        if meal:
            return meal
    for meal, rx in TITLE_RX:
        if not rx.search(t):
            continue
        if meal == 'starter':
            if AFRICAN_SOUP.search(t) and 'pepper soup' not in t:
                return 'dinner'
            if re.search(r'\bsalads?\b', t) and MAIN_SALAD.search(t):
                return 'lunch'
            if re.search(r'\bwings\b', t):
                return 'starter' if key % 2 else 'snack'
        if meal == 'dessert' and re.search(r'\b(pot pie|meat pie|shepherds pie|cottage pie|chicken pie|pork pie|fish pie|pizza pie|crab cakes?|fish cakes?|potato cakes?|rice cakes?)\b', t):
            return 'snack' if re.search(r'meat pie|rice cake', t) else 'dinner'
        if meal == 'dinner' and re.search(r'\b(chicken|beef|pork|lamb|fish|salmon|shrimp|tofu|pasta|spaghetti|stir fry|fried rice|jollof)\b', t) \
                and not re.search(r'\b(roast|casserole|stew|steak|lasagna|pot pie|meatloaf|brisket|ribs|chops?)\b', t):
            return 'dinner' if key % 2 else 'lunch'  # everyday mains are eaten at either; split them evenly
        return meal
    return None


def recipe_key(title: str, ner: list[str]) -> int:
    h = hashlib.blake2b(f"{normalize(title)}|{'|'.join(sorted(normalize(n) for n in ner))}".encode(), digest_size=8)
    return int.from_bytes(h.digest(), 'big')


def read_recipenlg(path: str) -> Iterator[tuple[int, dict]]:
    with open_text(path) as f:
        for i, r in enumerate(csv.DictReader(f)):
            yield i, r


def foodcom_id(link: str) -> str | None:
    m = re.search(r'food\.com/recipe/[^\s/]*?-(\d+)\b', link or '')
    return m.group(1) if m else None


def load_foodcom(path: str) -> dict[str, tuple]:
    """Food.com RAW_recipes.csv: id -> (tags, minutes, calories per serving)."""
    out = {}
    with open_text(path) as f:
        for r in csv.DictReader(f):
            try:
                tags = set(json.loads(r['tags'].replace("'", '"')))
            except Exception:
                tags = set(re.findall(r"'([^']+)'", r.get('tags', '')))
            kcal_serving = None
            m = re.match(r'\[\s*([0-9.]+)', r.get('nutrition', ''))
            if m:
                kcal_serving = float(m.group(1))
            minutes = num(r.get('minutes'))
            out[r['id']] = (frozenset(tags), int(minutes) if minutes and 0 < minutes <= 10080 else None, kcal_serving)
    log(f'Food.com: {len(out):,} recipes for tags and times')
    return out


def parse_list(s: str) -> list[str]:
    try:
        v = json.loads(s)
        return [str(x) for x in v] if isinstance(v, list) else []
    except Exception:
        return []


@dataclass
class Candidate:
    row: int
    tag: str
    order: int


def recipe_nutrition(r: dict, ing: Ingredients, lines: list[str], ner: list[str]):
    """A `foods` column (exact USDA food + grams per line) wins over matching names in the text."""
    try:
        foods = json.loads(r['foods']) if r.get('foods') else None
    except ValueError:
        return None, []
    if isinstance(foods, list) and foods:
        return ing.exact(lines, foods)
    return ing.nutrition(lines, ner)


def check_recipe(r: dict, ing: Ingredients, fc: dict, seen_keys: set[int]) -> tuple[str | None, str, str, str | None, int, tuple]:
    """(meal or None, region, reason, tag, key, extras). reason is 'ok' or why it was skipped."""
    title = (r.get('title') or '').strip()
    ner = parse_list(r.get('NER', '[]'))
    lines = parse_list(r.get('ingredients', '[]'))
    steps = parse_list(r.get('directions', '[]'))
    if not title or len(lines) < 2 or not steps:
        return None, '', 'incomplete', None, 0, ()
    t = normalize(title)
    if NON_FOOD.search(t):
        return None, '', 'not_food', None, 0, ()
    if is_alcoholic_text(title) or any(is_alcoholic_text(x) for x in lines):
        return None, '', 'alcohol', None, 0, ()
    if COMPONENT.search(t) and not WHOLE_DISH.search(t) and not re.search(r'\b(chicken|beef|pork|fish|shrimp|pasta|rice|noodles|meatballs)\b', t):
        return None, '', 'component', None, 0, ()
    key = recipe_key(title, ner)
    if key in seen_keys:
        return None, '', 'duplicate', None, 0, ()
    fid = foodcom_id(r.get('link', ''))
    extra = fc.get(fid) if fid and fc else None
    meal = meal_of(title, set(extra[0]) if extra else (set(parse_list(r.get('tags', '[]'))) or None), key)
    if not meal:
        return None, '', 'meal_unclear', None, 0, ()
    nut, _ = recipe_nutrition(r, ing, lines, ner)
    if not nut:
        return None, '', 'nutrition_incomplete', None, 0, ()
    seen_keys.add(key)
    _, region = detect_cuisine(title)
    return meal, region or 'Global', 'ok', visual_tag(title, table_style=False), key, (extra,)


def allocate(pool: dict[str, list[Candidate]], quota: int, per_tag: int) -> dict[str, list[Candidate]]:
    """Share one meal's quota across regions as evenly as the data allows, limiting near-identical dishes."""
    picked: dict[str, list[Candidate]] = {r: [] for r in pool}
    tag_count: Counter = Counter()
    queues = {r: sorted(c, key=lambda x: x.order) for r, c in pool.items()}
    pos = {r: 0 for r in pool}
    for cap in (per_tag, 10 ** 9):  # second round lifts the variety limit if the quota isn't met
        active = [r for r in REGIONS if r in queues]
        total = sum(len(v) for v in picked.values())
        while total < quota and active:
            nxt = []
            for r in active:
                q = queues[r]
                while pos[r] < len(q) and tag_count[q[pos[r]].tag] >= cap:
                    pos[r] += 1
                if pos[r] < len(q):
                    c = q[pos[r]]
                    pos[r] += 1
                    picked[r].append(c)
                    tag_count[c.tag] += 1
                    total += 1
                    nxt.append(r)
                    if total >= quota:
                        break
            active = nxt
        if total >= quota:
            break
        pos = {r: 0 for r in pool}
        taken = {id(c) for v in picked.values() for c in v}
        queues = {r: [c for c in q if id(c) not in taken] for r, q in queues.items()}
    return picked


def free_counts(picked: dict[str, list[Candidate]], share: float) -> dict[str, int]:
    """40 % of each region group, adjusted (largest remainder) so the meal as a whole is exactly 40 %."""
    sizes = {r: len(v) for r, v in picked.items() if v}
    target = round(share * sum(sizes.values()))
    exact = {r: share * n for r, n in sizes.items()}
    base = {r: math.floor(x) for r, x in exact.items()}
    left = target - sum(base.values())
    for r in sorted(exact, key=lambda r: exact[r] - base[r], reverse=True)[:max(left, 0)]:
        base[r] += 1
    return base


def scaled_quotas(total: int | None) -> dict[str, int]:
    """Same meal split as MEAL_QUOTAS, scaled to `total` recipes (default 50,000)."""
    base = sum(MEAL_QUOTAS.values())
    if not total or total == base:
        return dict(MEAL_QUOTAS)
    return {m: max(1, round(q * total / base)) for m, q in MEAL_QUOTAS.items()}


def load_recipes(path: str, w: Writer, ing: Ingredients, fc: dict, limit_rows: int | None, per_tag: int, seed: int,
                 total: int | None = None, source: str = 'recipenlg'):
    log('Recipes, pass 1 (choose):', path)
    rng = random.Random(seed)
    quotas = scaled_quotas(total)
    cap = {m: int(q * 1.6) for m, q in quotas.items()}  # reservoir size per meal + region
    pools: dict[tuple[str, str], list[Candidate]] = defaultdict(list)
    counts: Counter = Counter()
    seen_keys: set[int] = set()
    chosen: dict[int, tuple[str, str, bool]] = {}
    for i, r in read_recipenlg(path):
        if limit_rows and i >= limit_rows:
            break
        stats['recipes_read'] += 1
        meal, region, why, tag, key, _ = check_recipe(r, ing, fc, seen_keys)
        stats[f'recipes_{why}'] += 1
        if why != 'ok':
            continue
        if source == 'nutivili':  # our own collection: the writer already chose the meal split; 40% Free
            chosen[i] = (meal, region, i % 5 >= 2)
            stats[f'chosen_{meal}'] += 1
            continue
        b = (meal, region)
        counts[b] += 1
        c = Candidate(i, tag or '', key)
        if len(pools[b]) < cap[meal]:
            pools[b].append(c)
        else:  # reservoir sampling keeps a fair random sample of every eligible recipe
            j = rng.randrange(counts[b])
            if j < cap[meal]:
                pools[b][j] = c
        if stats['recipes_read'] % 200000 == 0:
            log(f"  read {stats['recipes_read']:,}, usable {stats['recipes_ok']:,}")
    for meal, quota in (quotas.items() if source != 'nutivili' else ()):
        picked = allocate({rg: pools[(meal, rg)] for rg in REGIONS if pools.get((meal, rg))}, quota, per_tag)
        free = free_counts(picked, FREE_SHARE)
        for rg, lst in picked.items():
            for k, c in enumerate(sorted(lst, key=lambda x: x.order)):
                chosen[c.row] = (meal, rg, k >= free.get(rg, 0))
            stats[f'chosen_{meal}_{rg}'] = len(lst)
        n = sum(len(v) for v in picked.values())
        stats[f'chosen_{meal}'] = n
        if n < quota:
            log(f'  {meal}: only {n:,} usable recipes for a quota of {quota:,}')
    log(f'Recipes, pass 2 (write {len(chosen):,})')
    seen_keys.clear()
    for i, r in read_recipenlg(path):
        if i not in chosen:
            continue
        meal, region, plus = chosen[i]
        title = r['title'].strip()
        ner, lines, steps = parse_list(r.get('NER', '[]')), parse_list(r.get('ingredients', '[]')), parse_list(r.get('directions', '[]'))
        nut, parsed = recipe_nutrition(r, ing, lines, ner)
        if not nut:
            continue
        fid = foodcom_id(r.get('link', ''))
        extra = fc.get(fid) if fid and fc else None
        minutes = extra[1] if extra else (int(r['minutes']) if (r.get('minutes') or '').isdigit() else None)
        servings = int(r['servings']) if (r.get('servings') or '').isdigit() and 1 <= int(r['servings']) <= 200 else None
        note = 'Worked out from the raw weight of each ingredient using USDA values; cooking changes the weight, so per-serving numbers are the most reliable.'
        if source == 'wikibooks':
            note = 'Recipe from the Wikibooks Cookbook (CC BY-SA 4.0), adapted. ' + note
        elif source == 'nutivili':
            note = 'Worked out from the exact weight of each ingredient using USDA values; cooking changes the weight, so per-serving numbers are the most reliable.'
        if not servings and extra and extra[2]:
            s = round(nut['total_kcal'] / extra[2])
            if 1 <= s <= 50:
                servings = s
                note += ' Servings worked out from the calories per serving listed on Food.com.'
        cuisine, _ = detect_cuisine(title)
        form = 'drink' if meal == 'drink' else 'regional_dish' if cuisine else 'mixed_dish'
        link = r.get('link', '').strip()
        img, lic = (r.get('image_url') or '').strip() or None, (r.get('image_license') or '').strip() or None
        if not (img and lic in ('cc0', 'pdm', 'cc_by', 'cc_by_sa')):
            img = lic = None
        diff = int(r['difficulty']) if (r.get('difficulty') or '').isdigit() else None
        w.add(food_row(
            name=title, category=meal.capitalize(), food_form=form, meal_type=meal, region=region, cuisine=cuisine,
            visual_tag=visual_tag(title, table_style=False), kcal_100g=nut['kcal'], protein_100g=nut['protein'],
            carbs_100g=nut['carbs'], fat_100g=nut['fat'], fiber_100g=nut['fiber'],
            serving_size_g=(nut['total_g'] / servings) if servings else None,
            source=f'recipe:{source}', source_id=str(r.get('') or r.get('Unnamed: 0') or i), is_plus=plus, is_verified=False,
            image_url=img, image_license=lic),
            {'prep_minutes': minutes, 'servings': servings, 'difficulty': diff, 'image_credit': (r.get('image_credit') or None) if img else None,
             'ingredients': [ingredient_json(l, ing) for l in parsed],
             'instructions': [step_details(x) for x in steps], 'total_weight_g': round(nut['total_g'], 1),
             'source_url': ('https://' + link) if link and not link.startswith('http') else (link or None), 'nutrition_note': note,
             'nutrients': nut.get('extra') or None})
        stats['recipes_written'] += 1
        stats['recipes_plus' if plus else 'recipes_free'] += 1
    w.flush()
    log(f"  written {stats['recipes_written']:,} (Free {stats['recipes_free']:,}, Plus {stats['recipes_plus']:,})")


# ======================================================================== main

def main(argv: list[str] | None = None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--db', default=os.environ.get('DATABASE_URL'), help='PostgreSQL connection string (default: $DATABASE_URL; leave out with --dry-run)')
    ap.add_argument('--off', help='Open Food Facts CSV export (.csv or .csv.gz, path or URL)')
    ap.add_argument('--off-limit', type=int, help='stop after this many Open Food Facts products')
    ap.add_argument('--usda', action='append', default=[], help='USDA FoodData Central CSV zip (repeat for several)')
    ap.add_argument('--usda-branded', action='store_true', help='also load USDA branded foods (deduplicated against Open Food Facts by barcode)')
    ap.add_argument('--infoods', action='append', default=[], help='FAO/INFOODS table as JSON (scripts/convert-wafct.py) or CSV (repeat)')
    ap.add_argument('--app-foods', action='append', default=[],
                    help="the app's public/data/foods.json and foods-more.json (path or URL): regional tables and world dishes")
    ap.add_argument('--infoods-region', choices=REGIONS, help='region for the INFOODS tables given')
    ap.add_argument('--recipes', help='RecipeNLG full_dataset.csv')
    ap.add_argument('--foodcom', help='Food.com RAW_recipes.csv (tags, times, servings)')
    ap.add_argument('--recipes-source', default='recipenlg', help="name stored as source 'recipe:<name>' (e.g. wikibooks)")
    ap.add_argument('--recipes-total', type=int, help='how many recipes to keep in all (default 50,000; e.g. 1000000). Same meal split, 40%% Free')
    ap.add_argument('--recipes-limit', type=int, help='read only this many recipe rows (for a quick test)')
    ap.add_argument('--per-tag', type=int, default=30, help='at most this many recipes with the same picture tag per meal, when there is choice')
    ap.add_argument('--seed', type=int, default=20261205)
    ap.add_argument('--fast-load', action='store_true', help='drop the search indexes while loading and rebuild them at the end (for big loads)')
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--report', help='write the counts to this JSON file')
    a = ap.parse_args(argv)
    if not a.db and not a.dry_run:
        ap.error('give --db or --dry-run')
    if a.recipes and not a.usda:
        ap.error('recipes need --usda (SR Legacy or Foundation) to work out ingredient nutrition')
    w = Writer(a.db, a.dry_run)
    if a.fast_load:
        w.drop_search_indexes()
    seen = w.existing_barcodes()
    generics: list[Generic] = []
    t0 = time.time()
    if a.off:
        load_off(a.off, w, seen, a.off_limit)
    for z in a.usda:
        load_usda(z, w, seen, a.usda_branded, generics)
    for f in a.infoods:
        load_infoods(f, w, a.infoods_region)
    cats: dict = {}
    for f in a.app_foods:
        cats = load_app_foods(f, w, cats)
    if a.recipes:
        ing = Ingredients(generics)
        fc = load_foodcom(a.foodcom) if a.foodcom else {}
        load_recipes(a.recipes, w, ing, fc, a.recipes_limit, a.per_tag, a.seed, a.recipes_total, a.recipes_source)
    w.close()
    stats['rows_written'] = w.written
    stats['seconds'] = int(time.time() - t0)
    log('Done.', json.dumps(dict(sorted(stats.items())), indent=1))
    if a.report:
        json.dump(dict(sorted(stats.items())), open(a.report, 'w'), indent=1)
    return stats


if __name__ == '__main__':
    main()
