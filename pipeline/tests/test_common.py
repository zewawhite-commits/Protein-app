"""Rules shared by the import, the pictures and the search."""
from common import detect_cuisine, is_alcoholic_text, macros_ok, norm_barcode, normalize, region_from_countries, singular, visual_tag


def test_normalize():
    assert normalize('Crème Brûlée & Co.') == 'creme brulee and co'
    assert normalize("Grandma's 3.5% Milk") == 'grandmas 3.5% milk'


def test_singular():
    assert [singular(w) for w in ('tomatoes', 'berries', 'cookies', 'bananas', 'hummus', 'oats', 'sandwiches', 'eggs')] == \
        ['tomato', 'berry', 'cookie', 'banana', 'hummus', 'oats', 'sandwich', 'egg']


def test_visual_tags_for_food_table_names():
    assert visual_tag('Egg, whole, cooked, hard-boiled') == 'boiled egg'
    assert visual_tag('Apples, raw, with skin') == 'apple raw'
    assert visual_tag('Chicken, broilers or fryers, breast, meat only, cooked, roasted') == 'chicken breast'
    assert visual_tag('Rice, white, long-grain, regular, cooked') == 'white rice'
    assert visual_tag('Beef, ground, 80% lean meat / 20% fat, raw') == 'ground beef'
    assert visual_tag('Soup, chicken noodle, canned, condensed') == 'chicken soup'
    assert visual_tag('Plantains, yellow, fried') == 'fried plantain'
    assert visual_tag('Yam, cooked, boiled, drained, or baked, without salt') == 'boiled yam'


def test_visual_tags_for_dish_names():
    assert visual_tag('Easy Chicken Biryani') == 'chicken biryani'
    assert visual_tag('Jollof Rice') == 'jollof rice'
    assert visual_tag('Classic Beef Burger with Cheese') == 'beef burger'
    assert visual_tag('Mango Smoothie') == 'mango smoothie'
    assert visual_tag('Egusi soup with pounded yam') == 'egusi soup'
    assert visual_tag('Shrimp Pad See Ew') == 'pad see ew'


def test_cuisine_and_region():
    assert detect_cuisine('Jollof Rice') == ('Nigerian', 'Africa')
    assert detect_cuisine('Thai Green Curry') == ('Thai', 'Asia')
    assert detect_cuisine('Jamaican curry goat')[1] == 'Latin America'
    assert detect_cuisine('Chicken curry') == (None, None)  # 'curry' alone doesn't decide a region
    assert region_from_countries('en:nigeria') == 'Africa'
    assert region_from_countries('en:france,en:united-states') == 'Global'


def test_no_alcohol():
    for t in ('Red wine', 'Beer battered fish', 'Rum cake', 'Palm wine', 'Mojito', 'Chicken marsala', 'Virgin mojito',
              'Non-alcoholic beer', 'Wine, non-alcoholic', 'Malt beverage, includes non-alcoholic beer', 'Strawberry mocktail',
              '1 tsp vanilla extract', 'Kombucha', 'Alcohol-free sparkling wine', '2 tbsp mirin'):
        assert is_alcoholic_text(t), t
    for t in ('Root beer float', 'Red wine vinegar dressing', 'Ginger ale punch', 'Zobo drink', 'Gingerbread', 'Apple cider vinegar',
              'Sugar-free gum (sugar alcohols)', 'Ginger beer', 'Pale yellow squash'):
        assert not is_alcoholic_text(t), t


def test_barcodes_and_macros():
    assert norm_barcode('012345678905') == '0012345678905'
    assert norm_barcode('abc') is None
    assert macros_ok(52, 0.3, 14, 0.2, 2.4)
    assert not macros_ok(520, 0.3, 14, 0.2)       # calories don't fit the macros
    assert not macros_ok(100, None, 10, 1)         # missing protein
    assert not macros_ok(400, 60, 60, 10)          # more than 100 g of macros in 100 g


def test_step_details_reads_time_and_heat():
    from common import step_details
    assert step_details('Fry the onions over medium-high heat for 5-7 minutes.') == {
        'text': 'Fry the onions over medium-high heat for 5-7 minutes.', 'minutes': 7, 'heat': 'medium-high'}
    s = step_details('Bring to a boil, then reduce to a simmer for 1 hour 20 minutes.')
    assert s['heat'] == 'low' and s['minutes'] == 80
    assert step_details('Bake at 350°F for 25 minutes.') == {'text': 'Bake at 350°F for 25 minutes.', 'minutes': 25, 'oven_c': 175}
    assert step_details('Preheat the oven to 200 C.')['oven_c'] == 200
    assert step_details('Chop the parsley.') == {'text': 'Chop the parsley.'}
