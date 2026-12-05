"""Import rules: meal quotas, Free/Plus split, recipe nutrition and the file readers (tiny test files only)."""
import csv
import json
import os

import pytest

import etl_worldwide as E

SR_ZIP = os.getenv('USDA_SR_ZIP', '/var/tmp/usda/FoodData_Central_sr_legacy_food_csv_2018-04.zip')


def test_meal_quotas_add_up():
    assert sum(E.MEAL_QUOTAS.values()) == 50_000
    assert round(E.FREE_SHARE * 50_000) == 20_000


def test_meal_of_titles():
    assert E.meal_of('Banana Pancakes', None, 1) == 'breakfast'
    assert E.meal_of('Mango Lassi', None, 1) == 'drink'
    assert E.meal_of('Chocolate Chip Cookies', None, 1) == 'dessert'
    assert E.meal_of('Chicken Pot Pie', None, 1) == 'dinner'
    assert E.meal_of('Tomato Soup', None, 1) == 'starter'
    assert E.meal_of('Egusi Soup', None, 1) == 'dinner'       # eaten as a main with a swallow
    assert E.meal_of('Grilled Chicken Salad', None, 1) == 'lunch'
    assert E.meal_of('Puff Puff', None, 1) == 'snack'
    assert E.meal_of('Beef Stew', None, 1) == 'dinner'
    assert E.meal_of('Turkey Club Sandwich', None, 1) == 'lunch'
    assert E.meal_of('Something Unclear', None, 1) is None
    assert E.meal_of('Whatever', {'desserts'}, 1) == 'dessert'  # Food.com tags win when present


def cands(n, tag_every=1, start=0):
    return [E.Candidate(start + i, f'tag{i // tag_every}', i) for i in range(n)]


def test_allocate_balances_regions_and_fills_quota():
    pool = {'Africa': cands(30), 'Asia': cands(500, start=1000), 'Global': cands(5000, start=10000)}
    picked = E.allocate(pool, 900, per_tag=30)
    sizes = {r: len(v) for r, v in picked.items()}
    assert sum(sizes.values()) == 900
    assert sizes['Africa'] == 30                     # every African recipe available is used
    assert abs(sizes['Asia'] - sizes['Global']) <= 1  # the rest is shared evenly


def test_allocate_limits_near_identical_dishes_when_there_is_choice():
    pool = {'Global': cands(200, tag_every=100) + cands(200, start=1000)}
    picked = E.allocate(pool, 100, per_tag=10)['Global']
    from collections import Counter
    assert max(Counter(c.tag for c in picked).values()) <= 10


def test_free_is_exactly_40_percent_per_meal():
    picked = {'Africa': cands(7), 'Asia': cands(13), 'Global': cands(80)}
    free = E.free_counts(picked, 0.4)
    assert sum(free.values()) == 40
    assert all(abs(free[r] - 0.4 * len(v)) < 1 for r, v in picked.items())


def write_tsv(path, rows):
    with open(path, 'w', newline='') as f:
        w = csv.writer(f, delimiter='\t', quoting=csv.QUOTE_NONE, escapechar='\\')
        for r in rows:
            w.writerow(r)


def test_open_food_facts_reader(tmp_path):
    head = ['code', 'product_name', 'brands', 'categories_tags', 'countries_tags', 'energy-kcal_100g', 'energy_100g', 'proteins_100g',
            'carbohydrates_100g', 'fat_100g', 'fiber_100g', 'serving_quantity', 'alcohol_100g']
    rows = [head,
            ['5000000000001', 'Test oat biscuits', 'TestBrand', 'en:snacks,en:biscuits-and-cakes', 'en:nigeria', '450', '', '7', '65', '17', '4', '30', ''],
            ['5000000000002', 'Test lager', 'B', 'en:beverages,en:alcoholic-beverages,en:beers', 'en:france', '43', '', '0.5', '3.6', '0', '', '', '5'],
            ['5000000000003', 'Test bad numbers', 'C', '', '', '900', '', '1', '1', '1', '', '', ''],
            ['5000000000001', 'Test duplicate', 'D', '', '', '450', '', '7', '65', '17', '', '', ''],
            ['5000000000004', 'Test orange juice', 'E', 'en:beverages,en:juices', 'en:united-kingdom', '', '188', '0.7', '10', '0.1', '', '250', '']]
    p = tmp_path / 'off.tsv'
    write_tsv(p, rows)
    w = E.Writer(None, dry=True)
    added = []
    w.add = lambda row, rec=None: added.append(row)
    E.load_off(str(p), w, {}, None)
    names = [r['name'] for r in added]
    assert names == ['Test oat biscuits', 'Test orange juice']
    biscuit, juice = added
    assert biscuit['meal_type'] == 'snack' and biscuit['food_form'] == 'packaged' and biscuit['region'] == 'Africa'
    assert juice['food_form'] == 'drink' and juice['kcal_100g'] == pytest.approx(44.93, abs=0.01)  # from kJ
    assert not biscuit['is_plus'] and not biscuit['is_verified']


def test_infoods_reader(tmp_path):
    p = tmp_path / 'table.json'
    p.write_text(json.dumps({'source': 'Test Food Composition Table', 'foods': [
        {'code': 'T1', 'name': 'Test egusi soup', 'group': 'Mixed dishes', 'kcal': 210, 'protein': 9, 'carbs': 6, 'fat': 17, 'fiber': 2},
        {'code': 'T2', 'name': 'Test yam, boiled', 'group': 'Starchy roots', 'kcal': 116, 'protein': 1.5, 'carbs': 27, 'fat': 0.1},
        {'code': 'T3', 'name': 'Test palm wine', 'group': 'Beverages', 'kcal': 40, 'protein': 0.3, 'carbs': 5, 'fat': 0}]}))
    added = []
    w = E.Writer(None, dry=True)
    w.add = lambda row, rec=None: added.append(row)
    E.load_infoods(str(p), w, 'Africa')
    assert [r['name'] for r in added] == ['Test egusi soup', 'Test yam, boiled']
    assert added[0]['food_form'] == 'regional_dish' and added[1]['food_form'] == 'single_cooked'
    assert all(r['is_verified'] and r['region'] == 'Africa' and r['source'] == 'infoods:test_food_composition_table' for r in added)


@pytest.fixture(scope='module')
def ingredients():
    if not os.path.exists(SR_ZIP):
        pytest.skip('USDA SR Legacy zip not available')
    gen = []
    E.load_usda(SR_ZIP, E.Writer(None, dry=True), {}, False, gen)
    return E.Ingredients(gen)


def test_recipe_nutrition_from_real_usda_values(ingredients):
    lines = ['2 c. all-purpose flour', '1 c. sugar', '1/2 c. butter, softened', '2 eggs', '1 tsp. baking soda', '1/2 tsp. salt', '1 c. milk']
    nut, parsed = ingredients.nutrition(lines, ['flour', 'sugar', 'butter', 'eggs', 'baking soda', 'salt', 'milk'])
    assert nut is not None and all(l.status in ('ok', 'tiny') for l in parsed)
    assert 300 < nut['kcal'] < 400 and 5 < nut['protein'] < 8   # a plain cake batter
    assert nut['total_g'] == pytest.approx(sum(l.grams or 0 for l in parsed))


def test_recipe_with_an_unknown_amount_is_skipped_not_guessed(ingredients):
    nut, parsed = ingredients.nutrition(['1 can black beans, drained', '1 c. cooked rice'], ['black beans', 'rice'])
    assert nut is None
    assert parsed[0].status == 'unweighed'


def test_recipes_end_to_end(tmp_path, ingredients):
    p = tmp_path / 'recipes.csv'
    recipes = [
        ('Test Banana Pancakes', ['2 bananas', '2 eggs', '1 c. all-purpose flour', '1 c. milk'], 'breakfast'),
        ('Test Jollof Rice', ['2 c. cooked rice', '2 tomatoes', '1 large onion', '2 Tbsp. vegetable oil'], None),
        ('Test Tomato Soup', ['4 tomatoes', '1 large onion', '2 c. water', '1 Tbsp. olive oil'], 'starter'),
        ('Test Rum Cake', ['2 c. all-purpose flour', '1/2 c. rum', '1 c. sugar'], None),
        ('Test Mango Smoothie', ['1 c. plain yogurt', '1 c. milk', '2 bananas'], 'drink'),
    ]
    with open(p, 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['', 'title', 'ingredients', 'directions', 'link', 'source', 'NER'])
        for i, (t, ing, _) in enumerate(recipes):
            w.writerow([i, t, json.dumps(ing), json.dumps(['Mix.', 'Cook.']), f'example.org/r/{i}', 'Gathered', json.dumps([])])
    added = []
    wr = E.Writer(None, dry=True)
    wr.add = lambda row, rec=None: added.append((row, rec))
    E.stats.clear()
    E.load_recipes(str(p), wr, ingredients, {}, None, 30, 1)
    names = {r['name']: (r, rec) for r, rec in added}
    assert 'Test Rum Cake' not in names                      # alcohol
    assert names['Test Banana Pancakes'][0]['meal_type'] == 'breakfast'
    assert names['Test Jollof Rice'][0]['region'] == 'Africa'
    assert names['Test Jollof Rice'][0]['food_form'] == 'regional_dish'
    assert names['Test Mango Smoothie'][0]['food_form'] == 'drink'
    row, rec = names['Test Tomato Soup']
    assert row['meal_type'] == 'starter' and rec['instructions'] == [{'text': 'Mix.'}, {'text': 'Cook.'}] and rec['ingredients'][0]['grams'] > 0
    assert all(r['is_plus'] for r, _ in added)  # one recipe per meal: 40 % of 1 rounds to 0 Free


def test_app_foods_tables(tmp_path):
    import json
    import etl_worldwide as E
    p = tmp_path / 'foods.json'
    p.write_text(json.dumps({'categories': {'9013': 'Soups and sauces (West Africa)', '9900': 'World dishes (standard recipes)'}, 'foods': [
        ['13_001', 'Egusi soup', 9013, 'cooked', 8.1, 190, 15.0, 5.0, 2.0, [['1 bowl', 250]], 'w'],
        ['r1', 'Jollof rice with chicken', 9900, 'cooked', 7.0, 160, 4.5, 22.0, 1.0, [['1 plate', 350]], 'r'],
        ['r2', 'Coq au vin, alcohol-free', 9900, 'cooked', 15.0, 150, 6.0, 4.0, 1.0, [], 'r'],
        ['171287', 'Egg, whole, raw, fresh', 1, 'raw', 12.6, 143, 9.5, 0.7, 0, [], 's']]}))
    w = E.Writer(None, dry=True)
    E.stats.clear()
    E.load_app_foods(str(p), w)
    assert E.stats['app_read'] == 3 and E.stats['app_skip_alcohol'] == 1   # USDA rows come from --usda instead
    assert E.stats['app_loaded_infoods:wafct_2019'] == 1 and E.stats['app_loaded_world_dishes'] == 1
