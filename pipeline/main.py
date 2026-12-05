"""
Nutivili food search and recipe API (FastAPI).

  GET /api/search-food?q=jollof&region=Africa&meal_type=lunch&food_form=regional_dish&limit=25
      Fast local search (prefix + trigram, single foods ranked alongside dishes). When the local
      database has too few results it also asks Open Food Facts and USDA live (macros only, with
      our own pictures). If nothing is found anywhere, a signed-in user can get an AI estimate for
      a rare dish; it is always marked as an estimate and kept apart from the database.

  GET /api/recipe/{food_id}
      Full ingredients and steps for Free recipes, and for Plus recipes when the caller has Plus.
      Free users opening a Plus recipe get a preview: the numbers and 2 ingredients (locked: true).

  GET /api/health

  Workouts (workout_routes.py): /api/search-exercises, /api/exercise/{id}, /api/workouts, /api/workout/{id},
  POST /api/workout/{id}/start, /api/workout-session/{id}/log-set, /api/workout-session/{id}/complete.

Run:  uvicorn main:app --host 0.0.0.0 --port 8000

Environment (never put keys in code):
  DATABASE_URL                      Postgres with schema.sql applied (required)
  SUPABASE_URL                      same project as the app, to check who is signed in
  SUPABASE_SERVICE_ROLE_KEY         (or SUPABASE_SECRET_KEY)
  PREMIUM_TOKEN_SECRET              same value as the app's server, to check Plus passes
  ADMIN_EMAILS                      optional, comma separated (treated as Plus)
  USDA_API_KEY                      optional, enables the live USDA fallback
  ANTHROPIC_API_KEY, AI_MODEL       optional, both needed for AI estimates of rare dishes
  CORS_ORIGINS                      default https://www.nutivili.com,https://nutivili.com
  OFF_USER_AGENT                    default "NutiviliFoodSearch/1.0 (+https://www.nutivili.com)"

The app sends the same headers as to its own server: `x-user-token` (Supabase access token)
and, for Plus, `Authorization: Bearer <premium pass>`.
"""
from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import json
import os
import re
import time
from contextlib import asynccontextmanager
from typing import Any, Literal

import httpx
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool
from pydantic import BaseModel, Field

from common import ALCOHOL_OFF_CATEGORIES, is_alcoholic_text, is_drink, macros_ok, normalize, num, visual_tag
import workout_routes

Region = Literal['Africa', 'Asia', 'Europe', 'North America', 'Latin America', 'Middle East', 'Oceania', 'Global']
Meal = Literal['breakfast', 'lunch', 'dinner', 'starter', 'snack', 'dessert', 'drink', 'any']
Form = Literal['raw_ingredient', 'single_cooked', 'regional_dish', 'mixed_dish', 'restaurant', 'packaged', 'drink']

FOOD_FIELDS = ('id, name, brand, barcode, category, food_form, meal_type, region, cuisine, visual_tag, kcal_100g, protein_100g, '
               'carbs_100g, fat_100g, fiber_100g, serving_size_g, image_url, image_license, image_is_fallback, source, is_plus, is_verified')
pool: AsyncConnectionPool | None = None
http: httpx.AsyncClient | None = None


@asynccontextmanager
async def lifespan(_: FastAPI):
    global pool, http
    pool = AsyncConnectionPool(os.environ['DATABASE_URL'], min_size=1, max_size=int(os.getenv('DB_POOL', '10')),
                               kwargs={'row_factory': dict_row, 'autocommit': True}, open=False)
    await pool.open()
    http = httpx.AsyncClient(timeout=httpx.Timeout(4.0, connect=2.0), follow_redirects=True)
    yield
    await http.aclose()
    await pool.close()


app = FastAPI(title='Nutivili food API', version='1.0', lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=[o.strip() for o in os.getenv('CORS_ORIGINS', 'https://www.nutivili.com,https://nutivili.com').split(',') if o.strip()],
                   allow_methods=['GET', 'POST'], allow_headers=['authorization', 'x-user-token', 'x-device-id', 'content-type'])


# ======================================================================== who is calling (mirrors api/_lib/quota.ts)

_user_cache: dict[str, tuple[float, dict | None]] = {}


async def user_from_token(token: str | None) -> dict | None:
    url = os.getenv('SUPABASE_URL')
    key = os.getenv('SUPABASE_SERVICE_ROLE_KEY') or os.getenv('SUPABASE_SECRET_KEY')
    if not token or not url or not key:
        return None
    ck = hashlib.sha256(token.encode()).hexdigest()
    hit = _user_cache.get(ck)
    if hit and hit[0] > time.time():
        return hit[1]
    try:
        r = await http.get(f"{url.rstrip('/')}/auth/v1/user", headers={'apikey': key, 'Authorization': f'Bearer {token}'})
        user = r.json() if r.status_code == 200 else None
    except httpx.HTTPError:
        return None  # don't cache a network failure
    if len(_user_cache) > 5000:
        _user_cache.clear()
    _user_cache[ck] = (time.time() + 60, user)
    return user


def read_pass(token: str | None) -> dict | None:
    """The app's signed Plus pass: base64url(JSON).base64url(HMAC-SHA256)."""
    secret = os.getenv('PREMIUM_TOKEN_SECRET')
    if not token or not secret or '.' not in token:
        return None
    body, sig = token.split('.', 1)
    expected = hmac.new(secret.encode(), body.encode(), hashlib.sha256).digest()
    try:
        given = base64.urlsafe_b64decode(sig + '=' * (-len(sig) % 4))
        if not hmac.compare_digest(given, expected):
            return None
        return json.loads(base64.urlsafe_b64decode(body + '=' * (-len(body) % 4)))
    except (ValueError, json.JSONDecodeError):
        return None


async def caller(request: Request) -> tuple[dict | None, bool]:
    """(Supabase user or None, has Plus). Plus = a paid pass for this account, the free trial, an invite reward, or an admin."""
    user = await user_from_token(request.headers.get('x-user-token'))
    if not user:
        return None, False
    now = time.time() * 1000
    email = (user.get('email') or (user.get('app_metadata') or {}).get('billing_email') or '').lower()
    admins = {e.strip().lower() for e in os.getenv('ADMIN_EMAILS', '').split(',') if e.strip()}
    if email and email in admins:
        return user, True
    auth = request.headers.get('authorization', '')
    p = read_pass(re.sub(r'^Bearer\s+', '', auth, flags=re.I) if auth else None)
    owns = bool(p) and ((p.get('uid') == user.get('id')) if p.get('uid') else (str(p.get('email', '')).lower() == email and bool(email)))
    if p and owns and (p.get('exp') or 0) > now:
        return user, True
    meta = user.get('app_metadata') or {}
    if (num(meta.get('pro_until')) or 0) > now or (num(meta.get('reward_until')) or 0) > now:
        return user, True
    return user, False


# ======================================================================== search

def _filters(region, meal_type, food_form) -> tuple[str, dict]:
    sql, args = [], {}
    if region:
        sql.append('region = %(region)s::food_region')
        args['region'] = region
    if meal_type:
        sql.append('meal_type = %(meal)s::meal_type')
        args['meal'] = meal_type
    if food_form:
        sql.append('food_form = %(form)s::food_form')
        args['form'] = food_form
    return (' AND ' + ' AND '.join(sql)) if sql else '', args


async def local_search(q: str, region, meal_type, food_form, limit: int) -> list[dict]:
    where, args = _filters(region, meal_type, food_form)
    like = q.replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_') + '%'
    args.update(q=q, like=like, lim=limit, cand=int(os.getenv('SEARCH_CANDIDATES', '400')))
    # Candidates: names that start with the query (b-tree), and names containing its words or close spellings (trigram GIN).
    # Then one ranking: exact > starts with > whole words > similar; plain single foods and official tables first.
    sql = f"""
    WITH cand AS (
      (SELECT id FROM foods WHERE search_name LIKE %(like)s {where} ORDER BY search_name LIMIT %(cand)s)
      UNION
      (SELECT id FROM foods WHERE %(q)s <%% search_name {where} LIMIT %(cand)s)
    )
    SELECT {FOOD_FIELDS},
      (CASE WHEN f.search_name = %(q)s THEN 100 ELSE 0 END
       + CASE WHEN f.search_name LIKE %(like)s THEN 40 ELSE 0 END
       + 25 * word_similarity(%(q)s, f.search_name)
       + 20 * similarity(%(q)s, f.search_name)
       + CASE WHEN f.food_form IN ('raw_ingredient', 'single_cooked') THEN 8 ELSE 0 END
       + CASE WHEN f.is_verified THEN 5 ELSE 0 END
       - CASE WHEN f.food_form = 'packaged' THEN 3 ELSE 0 END
       - length(f.search_name) / 40.0) AS score
    FROM foods f JOIN cand USING (id)
    ORDER BY score DESC, f.id
    LIMIT %(lim)s"""
    async with pool.connection() as conn:
        async with conn.transaction():
            await conn.execute("SET LOCAL pg_trgm.word_similarity_threshold = 0.5")
            cur = await conn.execute(sql, args)
            return await cur.fetchall()


async def tag_images(tags: list[str]) -> dict[str, dict]:
    if not tags:
        return {}
    async with pool.connection() as conn:
        cur = await conn.execute('SELECT visual_tag, image_url, image_license FROM food_images WHERE visual_tag = ANY(%s)', (tags,))
        return {r['visual_tag']: r for r in await cur.fetchall()}


def _live_item(source: str, sid: str, name: str, brand: str | None, kcal, p, c, f, fib, serving, category: str | None) -> dict | None:
    if not name or is_alcoholic_text(name) or is_alcoholic_text(category) or not macros_ok(kcal, p, c, f, fib):
        return None
    drink = is_drink(f'{name} {category or ""}')
    return {'id': f'{source}:{sid}', 'name': name.strip()[:300], 'brand': brand or None, 'barcode': sid if source == 'off' else None,
            'category': category, 'food_form': 'drink' if drink else 'packaged' if brand else 'mixed_dish',
            'meal_type': 'drink' if drink else 'any', 'region': 'Global', 'cuisine': None,
            'visual_tag': visual_tag(name, table_style=',' in name), 'kcal_100g': round(kcal, 1), 'protein_100g': round(p, 2),
            'carbs_100g': round(c, 2), 'fat_100g': round(f, 2), 'fiber_100g': None if fib is None else round(fib, 2),
            'serving_size_g': serving, 'image_url': None, 'image_license': None, 'image_is_fallback': False, 'source': source,
            'is_plus': False, 'is_verified': source == 'usda' and not brand, 'live': True}


async def off_live(q: str) -> list[dict]:
    try:
        r = await http.get('https://world.openfoodfacts.org/cgi/search.pl', params={
            'search_terms': q, 'search_simple': 1, 'action': 'process', 'json': 1, 'page_size': 12,
            'fields': 'code,product_name,brands,nutriments,categories_tags,serving_quantity'},
            headers={'User-Agent': os.getenv('OFF_USER_AGENT', 'NutiviliFoodSearch/1.0 (+https://www.nutivili.com)')})
        products = r.json().get('products', []) if r.status_code == 200 else []
    except (httpx.HTTPError, ValueError):
        return []
    out = []
    for pr in products:
        n = pr.get('nutriments') or {}
        cats = ','.join(pr.get('categories_tags') or [])
        if any(t in cats for t in ALCOHOL_OFF_CATEGORIES) or (num(n.get('alcohol_100g')) or 0) > 0:
            continue
        kcal = num(n.get('energy-kcal_100g'))
        if kcal is None and num(n.get('energy_100g')) is not None:
            kcal = num(n.get('energy_100g')) / 4.184
        serving = num(pr.get('serving_quantity'))
        item = _live_item('off', str(pr.get('code', '')), pr.get('product_name', ''), (pr.get('brands') or '').split(',')[0].strip(),
                          kcal, num(n.get('proteins_100g')), num(n.get('carbohydrates_100g')), num(n.get('fat_100g')),
                          num(n.get('fiber_100g')), serving if serving and serving <= 2000 else None, None)
        if item and re.fullmatch(r'\d{6,14}', item['barcode'] or ''):
            out.append(item)
    return out


USDA_IDS = {'kcal': (1008, 2048, 2047), 'protein': (1003,), 'carbs': (1005, 1050), 'fat': (1004,), 'fiber': (1079,), 'alcohol': (1018,)}


async def usda_live(q: str) -> list[dict]:
    key = os.getenv('USDA_API_KEY')
    if not key:
        return []
    try:
        r = await http.get('https://api.nal.usda.gov/fdc/v1/foods/search', params={
            'api_key': key, 'query': q, 'pageSize': 12, 'dataType': 'Foundation,SR Legacy,Survey (FNDDS),Branded'})
        foods = r.json().get('foods', []) if r.status_code == 200 else []
    except (httpx.HTTPError, ValueError):
        return []
    out = []
    for fd in foods:
        vals: dict[int, float] = {}
        for n in fd.get('foodNutrients') or []:
            v = num(n.get('value'))
            if v is not None and n.get('nutrientId') and (n.get('unitName') or '').upper() != 'KJ':
                vals.setdefault(int(n['nutrientId']), v)
        get = lambda k: next((vals[i] for i in USDA_IDS[k] if i in vals), None)
        if (get('alcohol') or 0) > 0:
            continue
        brand = fd.get('brandName') or fd.get('brandOwner')
        serving = num(fd.get('servingSize')) if (fd.get('servingSizeUnit') or '').lower() in ('g', 'grm', 'ml', 'mlt') else None
        item = _live_item('usda', str(fd.get('fdcId')), fd.get('description', ''), brand, get('kcal'), get('protein'), get('carbs'),
                          get('fat'), get('fiber'), serving if serving and serving <= 2000 else None, fd.get('foodCategory'))
        if item:
            out.append(item)
    return out


class Estimate(BaseModel):
    is_food: bool = Field(description='False if this is not a real food or drink, or if it is alcoholic')
    name: str = Field(description='The usual name of the dish')
    kcal_100g: float = Field(ge=0, le=950)
    protein_100g: float = Field(ge=0, le=100)
    carbs_100g: float = Field(ge=0, le=100)
    fat_100g: float = Field(ge=0, le=100)
    fiber_100g: float | None = Field(default=None, ge=0, le=100)
    serving_size_g: float | None = Field(default=None, gt=0, le=2000)
    confidence: Literal['low', 'medium', 'high']
    basis: str = Field(description='One sentence: the typical recipe the numbers assume')


async def ai_estimate(q: str) -> dict | None:
    """Typical values per 100 g for a dish no database has. Cached in ai_estimates; never written to foods."""
    if not (os.getenv('ANTHROPIC_API_KEY') and os.getenv('AI_MODEL')):
        return None
    key = normalize(q)[:120]
    async with pool.connection() as conn:
        cur = await conn.execute('SELECT * FROM ai_estimates WHERE query_key = %s', (key,))
        row = await cur.fetchone()
    if not row:
        import anthropic
        client = anthropic.AsyncAnthropic()
        try:
            msg = await client.messages.parse(
                model=os.environ['AI_MODEL'], max_tokens=1500,
                messages=[{'role': 'user', 'content': (
                    'A user of a nutrition app searched for a dish that is not in any food database: '
                    f'"{q[:100]}".\nGive typical nutrition per 100 g for how this dish is most commonly made, based on its usual '
                    'ingredients. Use realistic values, not round guesses. If it is not a real food or drink, or it is alcoholic, '
                    'set is_food to false.')}],
                output_format=Estimate)
        except anthropic.APIError:
            return None
        e = msg.parsed_output
        if not e or not e.is_food or not macros_ok(e.kcal_100g, e.protein_100g, e.carbs_100g, e.fat_100g, e.fiber_100g) or is_alcoholic_text(e.name):
            return None
        async with pool.connection() as conn:
            await conn.execute(
                'INSERT INTO ai_estimates (query_key, name, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, serving_size_g, confidence, basis) '
                'VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (query_key) DO NOTHING',
                (key, e.name[:200], e.kcal_100g, e.protein_100g, e.carbs_100g, e.fat_100g, e.fiber_100g, e.serving_size_g, e.confidence, e.basis[:300]))
        row = {'query_key': key, **e.model_dump()}
    return {'id': f"estimate:{row['query_key']}", 'name': row['name'], 'brand': None, 'barcode': None, 'category': None,
            'food_form': 'regional_dish', 'meal_type': 'any', 'region': 'Global', 'cuisine': None, 'visual_tag': visual_tag(row['name']),
            'kcal_100g': row['kcal_100g'], 'protein_100g': row['protein_100g'], 'carbs_100g': row['carbs_100g'], 'fat_100g': row['fat_100g'],
            'fiber_100g': row.get('fiber_100g'), 'serving_size_g': row.get('serving_size_g'), 'image_url': None, 'image_license': None,
            'image_is_fallback': False, 'source': 'ai_estimate', 'is_plus': False, 'is_verified': False, 'estimate': True,
            'confidence': row['confidence'], 'basis': row.get('basis')}


async def add_pictures(items: list[dict]):
    """Live and estimated items get our own pictures by tag (never pictures from Open Food Facts or other sites)."""
    need = [i for i in items if not i.get('image_url')]
    found = await tag_images(sorted({i['visual_tag'] for i in need if i.get('visual_tag')}))
    for i in need:
        img = found.get(i.get('visual_tag'))
        if img:
            i['image_url'], i['image_license'] = img['image_url'], img['image_license']


@app.get('/api/search-food')
async def search_food(request: Request, q: str = Query(min_length=1, max_length=100), region: Region | None = None,
                      meal_type: Meal | None = None, food_form: Form | None = None, limit: int = Query(25, ge=1, le=50),
                      live: bool = True) -> dict[str, Any]:
    t0 = time.perf_counter()
    qn = normalize(q)
    if not qn:
        raise HTTPException(422, 'Type a food or dish to search for.')
    rows = await local_search(qn, region, meal_type, food_form, limit)
    for r in rows:
        r.pop('score', None)
    ms = round((time.perf_counter() - t0) * 1000, 1)
    extra: list[dict] = []
    if live and len(rows) < min(limit, 5) and not (region or meal_type or food_form):
        off, usda = await asyncio.gather(off_live(q), usda_live(q))
        seen = {normalize(r['name']) for r in rows} | {r['barcode'] for r in rows if r.get('barcode')}
        for it in usda + off:  # official tables first
            k = it.get('barcode') or normalize(it['name'])
            if k not in seen and normalize(it['name']) not in seen:
                seen.add(k)
                extra.append(it)
        extra = extra[: limit - len(rows)]
    if not rows and not extra and live:
        user, _ = await caller(request)
        if user:
            est = await ai_estimate(q)
            if est:
                extra.append(est)
    await add_pictures(extra)
    return {'query': q, 'results': rows + extra, 'local_count': len(rows), 'local_ms': ms}


# ======================================================================== recipes

@app.get('/api/recipe/{food_id}')
async def recipe(food_id: int, request: Request) -> dict[str, Any]:
    async with pool.connection() as conn:
        cur = await conn.execute(f'SELECT {FOOD_FIELDS}, d.prep_minutes, d.servings, d.ingredients, d.instructions, d.total_weight_g, '
                                 'd.source_url, d.nutrition_note FROM foods f JOIN recipe_details d ON d.food_id = f.id WHERE f.id = %s',
                                 (food_id,))
        row = await cur.fetchone()
    if not row:
        raise HTTPException(404, 'Recipe not found.')
    if row['is_plus']:
        _, plus = await caller(request)
        if not plus:
            ingredients = row['ingredients'] or []
            return {k: row[k] for k in ('id', 'name', 'food_form', 'meal_type', 'region', 'cuisine', 'visual_tag', 'kcal_100g', 'protein_100g',
                                        'carbs_100g', 'fat_100g', 'fiber_100g', 'serving_size_g', 'image_url', 'image_license',
                                        'image_is_fallback', 'prep_minutes', 'servings', 'is_plus')} | {
                'locked': True,
                'ingredients': [{'text': i.get('text')} for i in ingredients[:2]],
                'ingredient_count': len(ingredients),
                'step_count': len(row['instructions'] or []),
                'message': 'This recipe comes with Plus. Upgrade to see every ingredient and step.',
            }
    return {**row, 'locked': False}


@app.get('/api/health')
async def health() -> dict[str, Any]:
    async with pool.connection() as conn:
        cur = await conn.execute('SELECT count(*) AS foods FROM foods')
        return {'ok': True, **(await cur.fetchone())}


# ======================================================================== workouts (workout_routes.py)

workout_routes.setup(lambda: pool, caller)
app.include_router(workout_routes.router)
