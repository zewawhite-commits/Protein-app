"""Against a real PostgreSQL (set TEST_DATABASE_URL to an empty database): schema, import, search and recipe locking."""
import base64
import csv
import hashlib
import hmac
import json
import os
import time

import pytest

DSN = os.getenv('TEST_DATABASE_URL')
pytestmark = pytest.mark.skipif(not DSN, reason='set TEST_DATABASE_URL to run the database tests')
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SR_ZIP = os.getenv('USDA_SR_ZIP', '/var/tmp/usda/FoodData_Central_sr_legacy_food_csv_2018-04.zip')


@pytest.fixture(scope='module')
def loaded(tmp_path_factory):
    import psycopg
    import etl_worldwide as E
    with psycopg.connect(DSN, autocommit=True) as c:
        c.execute('DROP TABLE IF EXISTS recipe_details, food_images, fallback_images, ai_estimates, foods CASCADE')
        c.execute(open(os.path.join(HERE, 'schema.sql')).read())
    p = tmp_path_factory.mktemp('r') / 'recipes.csv'
    with open(p, 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['', 'title', 'ingredients', 'directions', 'link', 'source', 'NER'])
        for i in range(12):  # 12 pancake variations: 40 % of them Free
            w.writerow([i, f'Test Pancakes {i}', json.dumps(['2 bananas', '2 eggs', f'{i + 1} c. all-purpose flour', '1 c. milk']),
                        json.dumps(['Mix everything.', 'Fry spoonfuls in a hot pan.']), f'example.org/{i}', 'Gathered', '[]'])
    E.stats.clear()
    E.main(['--db', DSN, '--usda', SR_ZIP, '--recipes', str(p)])
    return E.stats


def test_import_counts(loaded):
    import psycopg
    with psycopg.connect(DSN) as c:
        n, recipes, free = c.execute("SELECT count(*), count(*) FILTER (WHERE source LIKE 'recipe:%%'), "
                                     "count(*) FILTER (WHERE source LIKE 'recipe:%%' AND NOT is_plus) FROM foods").fetchone()
        details = c.execute('SELECT count(*) FROM recipe_details').fetchone()[0]
        bad = c.execute("SELECT count(*) FROM foods WHERE name ~* '\\m(beer|wine|vodka|whiskey|rum|alcohol|alcoholic|mocktail|malt beverage)\\M' AND name !~* '(vinegar|root beer|ginger beer)'").fetchone()[0]
    assert n > 7000 and recipes == 12 and details == 12 and free == 5 and bad == 0


def test_reimport_updates_instead_of_duplicating(loaded):
    import psycopg
    import etl_worldwide as E
    with psycopg.connect(DSN) as c:
        before = c.execute('SELECT count(*) FROM foods').fetchone()[0]
    E.main(['--db', DSN, '--usda', SR_ZIP])
    with psycopg.connect(DSN) as c:
        assert c.execute('SELECT count(*) FROM foods').fetchone()[0] == before


def make_pass(secret, uid, days=30):
    body = base64.urlsafe_b64encode(json.dumps({'tier': 'plus', 'uid': uid, 'exp': (time.time() + days * 86400) * 1000}).encode()).rstrip(b'=').decode()
    sig = base64.urlsafe_b64encode(hmac.new(secret.encode(), body.encode(), hashlib.sha256).digest()).rstrip(b'=').decode()
    return f'{body}.{sig}'


@pytest.fixture(scope='module')
def client(loaded):
    os.environ['DATABASE_URL'] = DSN
    os.environ['PREMIUM_TOKEN_SECRET'] = 'test-secret'
    import main
    from fastapi.testclient import TestClient

    async def fake_user(token):
        return {'id': 'user-1', 'email': 'someone@example.org', 'app_metadata': {}} if token == 'signed-in' else None
    main.user_from_token = fake_user
    with TestClient(main.app) as c:
        yield c


def test_search_ranks_plain_single_foods_first(client):
    r = client.get('/api/search-food', params={'q': 'boiled egg', 'live': 'false'}).json()
    assert r['results'] and 'egg' in r['results'][0]['name'].lower()
    assert r['local_ms'] < 200
    names = [x['name'] for x in client.get('/api/search-food', params={'q': 'banana', 'live': 'false'}).json()['results'][:3]]
    assert names[0].startswith('Bananas, raw')


def test_search_typos_and_filters(client):
    r = client.get('/api/search-food', params={'q': 'brocoli', 'live': 'false'}).json()
    assert any('Broccoli' in x['name'] for x in r['results'][:5])
    r = client.get('/api/search-food', params={'q': 'pancakes', 'meal_type': 'breakfast', 'live': 'false'}).json()
    assert r['results'] and all(x['meal_type'] == 'breakfast' for x in r['results'])
    assert client.get('/api/search-food', params={'q': 'egg', 'region': 'Mars'}).status_code == 422


def test_recipe_free_plus_and_locked(client):
    import psycopg
    with psycopg.connect(DSN) as c:
        free_id = c.execute("SELECT id FROM foods WHERE source LIKE 'recipe:%%' AND NOT is_plus LIMIT 1").fetchone()[0]
        plus_id = c.execute("SELECT id FROM foods WHERE source LIKE 'recipe:%%' AND is_plus LIMIT 1").fetchone()[0]
    full = client.get(f'/api/recipe/{free_id}').json()
    assert full['locked'] is False and len(full['instructions']) == 2 and len(full['ingredients']) == 4
    locked = client.get(f'/api/recipe/{plus_id}').json()
    assert locked['locked'] is True and len(locked['ingredients']) == 2 and 'instructions' not in locked and locked['kcal_100g'] > 0
    signed_in_free = client.get(f'/api/recipe/{plus_id}', headers={'x-user-token': 'signed-in'}).json()
    assert signed_in_free['locked'] is True
    with_plus = client.get(f'/api/recipe/{plus_id}', headers={'x-user-token': 'signed-in', 'authorization': f"Bearer {make_pass('test-secret', 'user-1')}"}).json()
    assert with_plus['locked'] is False and len(with_plus['instructions']) == 2
    someone_elses_pass = client.get(f'/api/recipe/{plus_id}', headers={'x-user-token': 'signed-in', 'authorization': f"Bearer {make_pass('test-secret', 'user-2')}"}).json()
    assert someone_elses_pass['locked'] is True
    assert client.get('/api/recipe/999999999').status_code == 404
