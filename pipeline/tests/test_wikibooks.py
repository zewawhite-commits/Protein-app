"""The Wikibooks Cookbook reader (fetch_wikibooks.py), on wikitext shaped like real Cookbook pages."""
from fetch_wikibooks import duration, parse

PAGE = """{{Recipe summary
| category = Main course recipes
| servings = 4
| time = 1 hour 15 minutes
| difficulty = 2
| image = [[File:Chili con carne.jpg|300px]]
}}
{{recipe}} | [[Cookbook:Cuisine of the United States|US]]

'''Chili con carne''' is a spicy stew.

== Ingredients ==
* 1 [[Cookbook:Tablespoon|tablespoon]] [[Cookbook:Olive Oil|olive oil]]
* 1 large [[Cookbook:Onion|onion]], [[Cookbook:Dice|diced]]
* 500 [[Cookbook:Gram|g]] (1 [[Cookbook:Pound|lb]]) [[Cookbook:Ground Beef|ground beef]]
* 1 can (400 g) [[Cookbook:Kidney Bean|kidney beans]]<ref>Drained.</ref>

== Procedure ==
# Heat the oil in a large pot over medium-high heat.
# Add the onion and [[Cookbook:Sautéing|sauté]] for 5 minutes.
# Add the beef and brown it, 8–10 minutes.
# Add the beans, bring to a boil, then reduce the heat and simmer for 45 minutes.
# Preheat the oven to {{convert|180|C|F}} if you want to keep it warm.

== Notes, tips, and variations ==
* Serve with rice.
"""

TABLE = """== Ingredients ==
{| class="wikitable"
! Ingredient !! Count !! Volume !! Weight !! Baker's %
|-
| [[Cookbook:Flour|Bread flour]] || || 4 cups || 500 g || 100%
|-
| [[Cookbook:Water|Water]] || || 1⅓ cups || 325 g || 65%
|-
| Total || || || 825 g ||
|}

== Procedure ==
# Mix and knead for 10 minutes.
# Bake at 230 °C for 30 minutes.
"""


def test_parses_a_recipe_page():
    r = parse('Cookbook:Chili con Carne', PAGE)
    assert r['title'] == 'Chili con Carne'
    assert r['ingredients'] == ['1 tablespoon olive oil', '1 large onion, diced', '500 g (1 lb) ground beef', '1 can (400 g) kidney beans']
    assert 'olive oil' in r['NER'] and 'ground beef' in r['NER'] and 'kidney bean' in r['NER']
    assert r['directions'][0] == 'Heat the oil in a large pot over medium-high heat.'
    assert r['directions'][1] == 'Add the onion and sauté for 5 minutes.'
    assert r['directions'][4] == 'Preheat the oven to 180 °C if you want to keep it warm.'
    assert len(r['directions']) == 5  # the notes section isn't a step
    assert (r['servings'], r['minutes'], r['difficulty']) == (4, 75, 2)
    assert r['image'] == 'Chili con carne.jpg'
    assert r['link'] == 'https://en.wikibooks.org/wiki/Cookbook%3AChili_con_Carne'


def test_reads_bakers_tables_and_skips_totals():
    r = parse('Cookbook:Basic Bread', TABLE)
    assert r['ingredients'] == ['500 g Bread flour', '325 g Water']
    assert r['NER'] == ['flour', 'water']


def test_skips_pages_that_are_not_recipes():
    assert parse('Cookbook:Onion', '== Description ==\nA bulb.\n== Selection ==\n* firm') is None
    assert parse('Cookbook:Cuisine of Italy', PAGE) is None
    assert parse('Cookbook:Chili/Variations', PAGE) is None


def test_duration():
    assert duration('1 hour 15 minutes') == 75
    assert duration('45 min') == 45
    assert duration('2 days') == 2880
    assert duration('') is None
