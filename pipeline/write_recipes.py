"""
Writes Nutivili's own recipe collection as a CSV in the same layout as fetch_wikibooks.py, so etl_worldwide.py
--recipes can load it (--recipes-source nutivili).

Every recipe is put together from a hand-written cooking table (below): which proteins, vegetables, grains, fruit and
flavours go together, how long each one cooks and at what heat, and how much one person eats. Each recipe says how
many people it serves, every step gives its time and heat, and every ingredient is tied to one exact USDA food
(the `foods` column), so the calories and macros come from real USDA values, not from a guess.

Usage:  python write_recipes.py out.csv [--total 50000] [--seed 7]
"""
from __future__ import annotations

import argparse
import csv
import itertools
import json
import random
import re
from dataclasses import dataclass, field

# ======================================================================== ingredients
# key: (shown name, exact USDA FoodData Central name or None for tiny amounts, grams per tsp / ml / piece)
# unit kinds: g, ml (grams per ml in `ml`), tsp / tbsp (grams per tsp in `tsp`), pc (grams each in `pc`, with names)


@dataclass
class Food:
    name: str
    usda: str | None
    tsp: float = 0.0          # grams in one teaspoon
    ml: float = 1.0           # grams in one millilitre
    pc: float = 0.0           # grams in one piece
    one: str = ''             # "egg"
    many: str = ''            # "eggs"


F: dict[str, Food] = {}


def short(key: str) -> str:
    """Ingredient name for the steps: no prep notes or brackets ("fresh chives, chopped" -> "fresh chives")."""
    return re.sub(r'\s*\([^)]*\)', '', F[key].name.split(',')[0]).strip()


def food(key, name, usda, **kw):
    F[key] = Food(name, usda, **kw)


# Protein
food('chicken', 'chicken breast', 'Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw')
food('thigh', 'boneless, skinless chicken thighs', 'Chicken, broilers or fryers, dark meat, thigh, meat only, raw')
food('salmon', 'salmon fillet', 'Fish, salmon, Atlantic, farmed, raw')
food('cod', 'cod fillet', 'Fish, cod, Atlantic, raw')
food('haddock', 'haddock fillet', 'Fish, haddock, raw')
food('tuna_steak', 'tuna steak', 'Fish, tuna, fresh, yellowfin, raw')
food('shrimp', 'raw peeled shrimp', 'Crustaceans, shrimp, raw')
food('pork_chop', 'boneless pork loin chops', 'Pork, fresh, loin, center loin (chops), boneless, separable lean only, raw')
food('pork_tender', 'pork tenderloin', 'Pork, fresh, loin, tenderloin, separable lean only, raw')
food('steak', 'sirloin steak', 'Beef, top sirloin, steak, separable lean only, trimmed to 1/8" fat, choice, raw')
food('flank', 'flank steak', 'Beef, flank, steak, separable lean only, trimmed to 0" fat, choice, raw')
food('turkey', 'turkey breast steaks', 'Turkey, whole, breast, meat only, raw')
food('lamb', 'lamb loin chops', 'Lamb, New Zealand, imported, loin chop, separable lean only, raw')
food('tofu', 'firm tofu', 'Tofu, raw, firm, prepared with calcium sulfate')
food('tempeh', 'tempeh', 'Tempeh')
food('beef_mince', 'lean ground beef (90%)', 'Beef, ground, 90% lean meat / 10% fat, raw')
food('turkey_mince', 'ground turkey', 'Turkey, ground, 93% lean, 7% fat, raw')
food('sausage', 'Italian sausages', 'Sausage, Italian, pork, mild, raw')
food('bacon', 'bacon', 'Pork, cured, bacon, unprepared')
food('ham', 'sliced ham', 'Ham, sliced, regular (approximately 11% fat)')
food('deli_turkey', 'sliced turkey breast', 'Ham, turkey, sliced, extra lean, prepackaged or deli')
food('smoked_salmon', 'smoked salmon', 'Fish, salmon, chinook, smoked, (lox), regular')
food('tuna_can', 'canned tuna in water, drained', 'Fish, tuna, light, canned in water, drained solids')
food('egg', 'eggs', 'Egg, whole, raw, fresh', pc=50, one='egg', many='eggs')
food('egg_white', 'egg whites', 'Egg, white, raw, fresh')
food('chickpeas', 'cooked chickpeas (canned, drained)', 'Chickpeas (garbanzo beans, bengal gram), mature seeds, cooked, boiled, with salt')
food('black_beans', 'cooked black beans (canned, drained)', 'Beans, black, mature seeds, cooked, boiled, with salt')
food('kidney_beans', 'cooked kidney beans (canned, drained)', 'Beans, kidney, red, mature seeds, cooked, boiled, with salt')
food('lentils', 'cooked green lentils (canned, drained)', 'Lentils, mature seeds, cooked, boiled, with salt')
food('red_lentils', 'red lentils', 'Lentils, pink or red, raw')
food('baked_beans', 'baked beans', 'Beans, baked, canned, plain or vegetarian')
food('edamame', 'frozen edamame', 'Edamame, frozen, unprepared')
food('whey', 'whey protein powder', 'Beverages, Protein powder whey based')
# Dairy
food('cheddar', 'grated cheddar', 'Cheese, cheddar')
food('feta', 'feta, crumbled', 'Cheese, feta')
food('parmesan', 'grated parmesan', 'Cheese, parmesan, grated')
food('mozzarella', 'mozzarella', 'Cheese, mozzarella, whole milk')
food('goat_cheese', 'soft goat cheese', 'Cheese, goat, soft type')
food('cottage', 'cottage cheese', 'Cheese, cottage, creamed, large or small curd')
food('ricotta', 'ricotta', 'Cheese, ricotta, whole milk')
food('cream_cheese', 'cream cheese', 'Cheese, cream')
food('greek', 'plain Greek yogurt', 'Yogurt, Greek, plain, whole milk')
food('yogurt', 'plain yogurt', 'Yogurt, plain, whole milk')
food('milk', 'milk', 'Milk, whole, 3.25% milkfat, with added vitamin D', ml=1.03)
food('almond_milk', 'unsweetened almond milk', 'Almond milk, unsweetened, plain, refrigerated', ml=1.0)
food('soy_milk', 'soy milk', 'Soymilk, original and vanilla, with added calcium, vitamins A and D', ml=1.03)
food('coconut_milk', 'canned coconut milk', 'Nuts, coconut milk, canned (liquid expressed from grated meat and water)', ml=0.95)
food('cream', 'double (heavy) cream', 'Cream, fluid, heavy whipping', ml=1.0)
food('sour_cream', 'sour cream', 'Cream, sour, cultured')
food('butter', 'butter', 'Butter, salted', tsp=4.7)
# Grains and bread
food('rice', 'long-grain white rice', 'Rice, white, long-grain, regular, raw, enriched')
food('brown_rice', 'brown rice', "Rice, brown, long-grain, raw (Includes foods for USDA's Food Distribution Program)")
food('quinoa', 'quinoa', 'Quinoa, uncooked')
food('couscous', 'couscous', 'Couscous, dry')
food('bulgur', 'bulgur wheat', 'Bulgur, dry')
food('pasta', 'dried pasta', 'Pasta, dry, enriched')
food('ww_pasta', 'whole-wheat pasta', "Pasta, whole-wheat, dry (Includes foods for USDA's Food Distribution Program)")
food('egg_noodles', 'dried egg noodles', 'Noodles, egg, dry, enriched')
food('rice_noodles', 'dried rice noodles', 'Rice noodles, dry')
food('oats', 'rolled oats', 'Cereals, oats, regular and quick, not fortified, dry')
food('flour', 'plain (all-purpose) flour', 'Wheat flour, white, all-purpose, enriched, bleached', tsp=2.6)
food('ww_flour', 'whole-wheat flour', "Wheat flour, whole-grain (Includes foods for USDA's Food Distribution Program)")
food('almond_flour', 'almond flour', 'Flour, almond')
food('ww_bread', 'whole-wheat bread', 'Bread, whole-wheat, commercially prepared', pc=32, one='slice whole-wheat bread', many='slices whole-wheat bread')
food('sourdough', 'sourdough bread', 'Bread, french or vienna (includes sourdough)', pc=45, one='slice sourdough bread', many='slices sourdough bread')
food('rye', 'rye bread', 'Bread, rye', pc=32, one='slice rye bread', many='slices rye bread')
food('pita', 'whole-wheat pita', 'Bread, pita, whole-wheat', pc=64, one='whole-wheat pita', many='whole-wheat pitas')
food('tortilla', 'flour tortilla', 'Tortillas, ready-to-bake or -fry, flour, refrigerated', pc=48, one='large flour tortilla', many='large flour tortillas')
food('ww_tortilla', 'whole-wheat tortilla', 'Tortillas, ready-to-bake or -fry, whole wheat', pc=48, one='large whole-wheat tortilla', many='large whole-wheat tortillas')
food('granola', 'granola', 'Cereals ready-to-eat, granola, homemade')
food('breadcrumbs', 'dried breadcrumbs', 'Bread, crumbs, dry, grated, plain')
food('rice_cake', 'plain rice cakes', 'Snacks, rice cakes, brown rice, plain, unsalted', pc=9, one='plain rice cake', many='plain rice cakes')
# Vegetables
food('broccoli', 'broccoli', 'Broccoli, raw')
food('green_beans', 'green beans', 'Beans, snap, green, raw')
food('asparagus', 'asparagus', 'Asparagus, raw')
food('zucchini', 'zucchini (courgette)', 'Squash, summer, zucchini, includes skin, raw')
food('spinach', 'spinach', 'Spinach, raw')
food('baby_spinach', 'baby spinach', 'Spinach, baby')
food('carrot', 'carrots', 'Carrots, raw')
food('sprouts', 'Brussels sprouts', 'Brussels sprouts, raw')
food('peas', 'frozen peas', "Peas, green, frozen, unprepared (Includes foods for USDA's Food Distribution Program)")
food('cauliflower', 'cauliflower', 'Cauliflower, raw')
food('kale', 'kale', 'Kale, raw')
food('red_pepper', 'red bell pepper', 'Peppers, bell, red, raw')
food('yellow_pepper', 'yellow bell pepper', 'Peppers, sweet, yellow, raw')
food('mushrooms', 'mushrooms', 'Mushrooms, white, raw')
food('tomato', 'tomatoes', 'Tomatoes, red, ripe, raw, year round average')
food('cherry_tom', 'cherry tomatoes', 'Tomatoes, red, ripe, raw, year round average')
food('onion', 'onion', 'Onions, raw')
food('red_onion', 'red onion', 'Onions, red, raw')
food('spring_onion', 'spring onions', 'Onions, spring or scallions (includes tops and bulb), raw')
food('cucumber', 'cucumber', 'Cucumber, with peel, raw')
food('sweet_potato', 'sweet potato', 'Sweet potato, raw, unprepared (Includes foods for USDA\'s Food Distribution Program)')
food('potato', 'potatoes', 'Potatoes, flesh and skin, raw')
food('squash', 'butternut squash', 'Squash, winter, butternut, raw')
food('cabbage', 'cabbage', 'Cabbage, raw')
food('red_cabbage', 'red cabbage', 'Cabbage, red, raw')
food('leek', 'leeks', 'Leeks, (bulb and lower leaf-portion), raw')
food('celery', 'celery', 'Celery, raw')
food('beet', 'beetroot', 'Beets, raw')
food('eggplant', 'eggplant (aubergine)', 'Eggplant, raw')
food('corn', 'sweetcorn', "Corn, sweet, yellow, frozen, kernels cut off cob, unprepared (Includes foods for USDA's Food Distribution Program)")
food('avocado', 'avocado', 'Avocados, raw, California')
food('romaine', 'romaine lettuce', 'Lettuce, cos or romaine, raw')
food('lettuce', 'lettuce', 'Lettuce, green leaf, raw')
food('arugula', 'rocket (arugula)', 'Arugula, raw')
food('watercress', 'watercress', 'Watercress, raw')
food('canned_tom', 'canned chopped tomatoes', 'Tomatoes, canned, red, ripe, diced')
food('tom_paste', 'tomato paste', 'Tomato, paste, canned, without salt added', tsp=5.5)
food('roast_pepper', 'roasted red peppers from a jar', 'Peppers, sweet, red, canned, solids and liquids')
food('sundried', 'sun-dried tomatoes', 'Tomatoes, sun-dried')
food('olives', 'black olives', 'Olives, ripe, canned (small-extra large)')
food('capers', 'capers', 'Capers, canned', tsp=3)
food('pumpkin', 'canned pumpkin purée', 'Pumpkin, canned, without salt')
food('garlic', 'garlic', 'Garlic, raw', pc=3, one='clove garlic', many='cloves garlic')
food('ginger', 'fresh ginger, grated', 'Ginger root, raw', tsp=2)
food('chili', 'red chilli, finely chopped', 'Peppers, hot chili, red, raw', pc=15, one='red chilli', many='red chillies')
food('lemon', 'lemon', 'Lemons, raw, without peel', pc=58, one='lemon', many='lemons')
# Fruit
food('banana', 'banana', 'Bananas, raw', pc=118, one='banana', many='bananas')
food('blueberries', 'blueberries', 'Blueberries, raw')
food('strawberries', 'strawberries', 'Strawberries, raw')
food('raspberries', 'raspberries', 'Raspberries, raw')
food('blackberries', 'blackberries', 'Blackberries, raw')
food('apple', 'apple', 'Apples, raw, with skin (Includes foods for USDA\'s Food Distribution Program)')
food('pear', 'pear', 'Pears, raw')
food('mango', 'mango', 'Mangos, raw')
food('peach', 'peach', 'Peaches, yellow, raw')
food('nectarine', 'nectarine', 'Nectarines, raw')
food('plum', 'plums', 'Plums, raw')
food('pineapple', 'pineapple', 'Pineapple, raw, all varieties')
food('kiwi', 'kiwi fruit', 'Kiwifruit, green, raw')
food('orange', 'orange', "Oranges, raw, navels (Includes foods for USDA's Food Distribution Program)")
food('cherries', 'cherries, pitted', 'Cherries, sweet, raw')
food('rhubarb', 'rhubarb', 'Rhubarb, raw')
food('grapes', 'grapes', 'Grapes, red or green (European type, such as Thompson seedless), raw')
food('watermelon', 'watermelon', 'Watermelon, raw')
food('melon', 'cantaloupe melon', 'Melons, cantaloupe, raw')
food('apricot', 'apricots', 'Apricots, raw')
food('fig', 'figs', 'Figs, raw')
food('pomegranate', 'pomegranate seeds', 'Pomegranates, raw')
food('papaya', 'papaya', 'Papayas, raw')
food('frozen_berries', 'frozen mixed berries', "Blueberries, frozen, unsweetened (Includes foods for USDA's Food Distribution Program)")
food('lemon_juice', 'lemon juice', 'Lemon juice, raw', tsp=5)
food('lime_juice', 'lime juice', 'Lime juice, raw', tsp=5)
food('orange_juice', 'orange juice', "Orange juice, raw (Includes foods for USDA's Food Distribution Program)", ml=1.04)
food('apple_juice', 'apple juice', 'Apple juice, canned or bottled, unsweetened, with added ascorbic acid', ml=1.04)
food('coconut_water', 'coconut water', 'Nuts, coconut water (liquid from coconuts)', ml=1.0)
food('raisins', 'raisins', "Raisins, dark, seedless (Includes foods for USDA's Food Distribution Program)")
food('cranberries', 'dried cranberries', "Cranberries, dried, sweetened (Includes foods for USDA's Food Distribution Program)")
food('dates', 'Medjool dates, pitted', 'Dates, medjool', pc=24, one='Medjool date, pitted', many='Medjool dates, pitted')
food('dried_apricot', 'dried apricots', 'Apricots, dried, sulfured, uncooked')
# Nuts and seeds
food('walnuts', 'walnuts', 'Nuts, walnuts, english')
food('almonds', 'almonds', 'Nuts, almonds')
food('pecans', 'pecans', 'Nuts, pecans')
food('cashews', 'cashews', 'Nuts, cashew nuts, raw')
food('pistachios', 'pistachios', 'Nuts, pistachio nuts, raw')
food('hazelnuts', 'hazelnuts', 'Nuts, hazelnuts or filberts')
food('peanuts', 'unsalted peanuts', 'Peanuts, all types, dry-roasted, without salt')
food('pine_nuts', 'pine nuts', 'Nuts, pine nuts, dried')
food('pumpkin_seeds', 'pumpkin seeds', 'Seeds, pumpkin and squash seed kernels, dried')
food('sunflower', 'sunflower seeds', 'Seeds, sunflower seed kernels, dried')
food('chia', 'chia seeds', 'Seeds, chia seeds, dried', tsp=4)
food('flax', 'ground flaxseed', 'Seeds, flaxseed', tsp=2.3)
food('sesame', 'sesame seeds', 'Seeds, sesame seeds, whole, dried', tsp=3)
food('coconut', 'desiccated coconut', 'Nuts, coconut meat, dried (desiccated), not sweetened', tsp=1.7)
food('pb', 'peanut butter', 'Peanut butter, smooth style, without salt', tsp=5.3)
food('almond_butter', 'almond butter', 'Nuts, almond butter, plain, without salt added', tsp=5.3)
food('tahini', 'tahini', 'Seeds, sesame butter, tahini, from raw and stone ground kernels', tsp=5)
# Sweet
food('honey', 'honey', 'Honey', tsp=7)
food('maple', 'maple syrup', 'Syrups, maple', tsp=6.7)
food('sugar', 'sugar', 'Sugars, granulated', tsp=4.2)
food('brown_sugar', 'brown sugar', 'Sugars, brown', tsp=4.6)
food('dark_choc', 'dark chocolate (70%)', 'Chocolate, dark, 70-85% cacao solids')
food('choc_chips', 'dark chocolate chips', 'Candies, semisweet chocolate')
food('cocoa', 'unsweetened cocoa powder', 'Cocoa, dry powder, hi-fat or breakfast, processed with alkali', tsp=1.8)
food('baking_powder', 'baking powder', None, tsp=4)
food('baking_soda', 'baking soda', None, tsp=4.6)
food('vanilla', 'alcohol-free vanilla extract', None, tsp=4.2)
# Oils, sauces, spices
food('olive_oil', 'olive oil', 'Oil, olive, salad or cooking', tsp=4.5)
food('oil', 'vegetable oil', 'Oil, canola', tsp=4.5)
food('sesame_oil', 'toasted sesame oil', 'Oil, sesame, salad or cooking', tsp=4.5)
food('coconut_oil', 'coconut oil', 'Oil, coconut', tsp=4.5)
food('soy', 'soy sauce', 'Soy sauce made from soy and wheat (shoyu)', tsp=5.3)
food('hoisin', 'hoisin sauce', 'Sauce, hoisin, ready-to-serve', tsp=5.3)
food('fish_sauce', 'fish sauce', 'Sauce, fish, ready-to-serve', tsp=6)
food('sriracha', 'sriracha', 'Sauce, hot chile, sriracha', tsp=6.5)
food('hot_sauce', 'hot pepper sauce', 'Sauce, ready-to-serve, pepper or hot', tsp=4.7)
food('mustard', 'Dijon mustard', 'Mustard, prepared, yellow', tsp=5)
food('balsamic', 'balsamic vinegar', 'Vinegar, balsamic', tsp=5.3)
food('vinegar', 'white wine vinegar', 'Vinegar, distilled', tsp=5)
food('mayo', 'mayonnaise', 'Salad dressing, mayonnaise, regular', tsp=4.6)
food('ketchup', 'ketchup', 'Catsup', tsp=5.7)
food('pesto', 'basil pesto', 'Sauce, pesto, ready-to-serve, refrigerated', tsp=5.2)
food('salsa', 'tomato salsa', 'Sauce, salsa, ready-to-serve', tsp=6)
food('hummus', 'hummus', 'Hummus, commercial', tsp=5)
food('stock_chicken', 'chicken stock', 'Soup, chicken broth, ready-to-serve', ml=1.04)
food('stock_veg', 'vegetable stock', 'Soup, vegetable broth, ready to serve', ml=0.94)
food('cornstarch', 'cornflour (cornstarch)', 'Cornstarch', tsp=2.7)
food('paprika', 'paprika', 'Spices, paprika', tsp=2.3)
food('smoked_paprika', 'smoked paprika', 'Spices, paprika', tsp=2.3)
food('cumin', 'ground cumin', 'Spices, cumin seed', tsp=2.1)
food('coriander', 'ground coriander', 'Spices, coriander seed', tsp=1.8)
food('oregano', 'dried oregano', 'Spices, oregano, dried', tsp=1.0)
food('thyme', 'dried thyme', 'Spices, thyme, dried', tsp=1.0)
food('rosemary', 'dried rosemary', 'Spices, rosemary, dried', tsp=1.2)
food('basil_dry', 'dried basil', 'Spices, basil, dried', tsp=0.7)
food('chili_powder', 'chilli powder', 'Spices, chili powder', tsp=2.7)
food('chili_flakes', 'chilli flakes', 'Spices, pepper, red or cayenne', tsp=1.8)
food('cayenne', 'cayenne pepper', 'Spices, pepper, red or cayenne', tsp=1.8)
food('garlic_powder', 'garlic powder', 'Spices, garlic powder', tsp=3.1)
food('curry', 'curry powder', 'Spices, curry powder', tsp=2.0)
food('garam', 'garam masala', 'Spices, curry powder', tsp=2.0)
food('turmeric', 'ground turmeric', 'Spices, turmeric, ground', tsp=3.0)
food('ground_ginger', 'ground ginger', 'Spices, ginger, ground', tsp=1.8)
food('cinnamon', 'ground cinnamon', 'Spices, cinnamon, ground', tsp=2.6)
food('nutmeg', 'ground nutmeg', 'Spices, nutmeg, ground', tsp=2.2)
food('cardamom', 'ground cardamom', 'Spices, cardamom', tsp=2.0)
food('pepper', 'black pepper', 'Spices, pepper, black', tsp=2.3)
food('salt', 'salt', None, tsp=6)
food('parsley', 'fresh parsley, chopped', 'Parsley, fresh')
food('basil', 'fresh basil leaves', 'Basil, fresh')
food('cilantro', 'fresh coriander (cilantro), chopped', 'Coriander (cilantro) leaves, raw')
food('dill', 'fresh dill, chopped', 'Dill weed, fresh')
food('mint', 'fresh mint leaves', 'Spearmint, fresh')
food('chives', 'fresh chives, chopped', 'Chives, raw')
food('coffee', 'freshly brewed coffee, cooled', 'Beverages, coffee, brewed, prepared with tap water', ml=1.0)
food('espresso', 'hot brewed coffee', 'Beverages, coffee, brewed, prepared with tap water', ml=1.0)
food('black_tea', 'strong brewed black tea', 'Beverages, tea, black, brewed, prepared with tap water', ml=1.0)
food('green_tea', 'brewed green tea, cooled', 'Beverages, tea, green, brewed, regular', ml=1.0)
food('water', 'water', None, ml=1.0)
food('ice', 'ice cubes', None, pc=0, one='handful of ice', many='handfuls of ice')

# ======================================================================== amounts

FRACS = {0.25: '¼', 0.5: '½', 0.75: '¾', 1 / 3: '⅓', 2 / 3: '⅔'}


def frac(x: float) -> str:
    whole = int(x)
    rest = x - whole
    if rest < 0.07:
        return str(whole) if whole else '¼'
    best = min(FRACS, key=lambda f: abs(f - rest))
    if abs(best - rest) > 0.1:
        return f'{x:.1f}'.rstrip('0').rstrip('.')
    return f'{whole}{FRACS[best]}' if whole else FRACS[best]


def round_g(x: float) -> float:
    if x < 10:
        return max(1, round(x))
    if x < 100:
        return round(x / 5) * 5
    if x < 1000:
        return round(x / 10) * 10
    return round(x / 50) * 50


@dataclass
class Item:
    key: str
    qty: float          # per serving
    unit: str           # g, ml, tsp, tbsp, pc, pinch
    note: str = ''

    def line(self, serves: int) -> tuple[str, str | None, float]:
        f = F[self.key]
        q = self.qty * serves
        note = f', {self.note}' if self.note else ''
        if self.unit == 'g':
            g = round_g(q)
            return f'{g:g} g {f.name}{note}', f.usda, g
        if self.unit == 'ml':
            ml = round_g(q)
            return f'{ml:g} ml {f.name}{note}', f.usda, ml * f.ml
        if self.unit in ('tsp', 'tbsp'):
            tsp = q * (3 if self.unit == 'tbsp' else 1)
            if tsp >= 6 or (tsp >= 3 and abs(tsp / 3 - round(tsp / 3 * 4) / 4) < 0.02):  # "4 tsp" reads better than "1¼ tbsp"
                tb = round(tsp / 3 * 4) / 4
                return f'{frac(tb)} tbsp {f.name}{note}', f.usda, tb * 3 * f.tsp
            t = max(0.25, round(tsp * 4) / 4)
            return f'{frac(t)} tsp {f.name}{note}', f.usda, t * f.tsp
        if self.unit == 'pc':
            n = max(1, round(q)) if self.key in ('egg', 'banana', 'dates') else max(0.5, round(q * 2) / 2)
            if self.key in ('egg', 'banana'):
                n = max(1, round(q))
            word = f.one if n <= 1 else f.many
            return f'{frac(n)} {word}{note}', f.usda, n * f.pc
        if self.unit == 'pinch':
            return f'a pinch of {f.name}{note}' if serves < 4 else f'a few pinches of {f.name}{note}', None, 0.0
        raise ValueError(self.unit)


def I(key, qty, unit='g', note=''):
    if key not in F:
        raise KeyError(key)
    return Item(key, qty, unit, note)


SEASON = [Item('salt', 1, 'pinch'), Item('pepper', 1, 'pinch')]


@dataclass
class Recipe:
    title: str
    meal: str                  # breakfast, lunch, dinner, snack, starter, dessert, drink
    serves: int
    items: list[Item]
    steps: list[str]
    minutes: int
    difficulty: int = 2
    family: str = ''
    tags: list[str] = field(default_factory=list)


TAGS = {'breakfast': ['breakfast'], 'lunch': ['lunch'], 'dinner': ['main-dish'], 'snack': ['snacks'],
        'starter': ['appetizers'], 'dessert': ['desserts'], 'drink': ['beverages']}


def join(words: list[str]) -> str:
    words = [w for w in words if w]
    if len(words) <= 1:
        return ''.join(words)
    return ', '.join(words[:-1]) + ' and ' + words[-1]


def lower_first(s: str) -> str:
    return s[:1].lower() + s[1:]


def merge(items: list[Item]) -> list[Item]:
    """Same ingredient listed twice (e.g. olive oil for the veg and the meat) becomes one line."""
    out: dict[tuple[str, str, str], Item] = {}
    order = []
    for it in items:
        k = (it.key, it.unit if it.unit not in ('tsp', 'tbsp') else 'spoon', it.note)
        if k in out:
            a = out[k]
            if it.unit == 'pinch':
                continue
            qa = a.qty * (3 if a.unit == 'tbsp' else 1) if a.unit in ('tsp', 'tbsp') else a.qty
            qb = it.qty * (3 if it.unit == 'tbsp' else 1) if it.unit in ('tsp', 'tbsp') else it.qty
            out[k] = Item(a.key, qa + qb, 'tsp' if a.unit in ('tsp', 'tbsp') else a.unit, a.note)
        else:
            out[k] = it
            order.append(k)
    return [out[k] for k in order]


# ======================================================================== shared building blocks

@dataclass
class Protein:
    key: str
    title: str          # in the recipe name
    word: str           # in the steps
    grams: int
    kind: str           # poultry, fish, meat, plant
    pan: str            # pan-cook step (after the pan is hot)
    pan_min: int
    oven_min: int       # roast at 200°C, 0 = not roasted
    rest: str = ''


PROTEINS = [
    Protein('chicken', 'Chicken', 'chicken', 150, 'poultry',
            'Add the chicken and cook over medium-high heat for 6 minutes, then turn it and cook for 6 minutes more, until it is cooked through with no pink in the middle (74°C inside).', 12, 22),
    Protein('thigh', 'Chicken Thighs', 'chicken thighs', 150, 'poultry',
            'Add the chicken thighs and cook over medium heat for 7 minutes, then turn them and cook for 7 minutes more, until cooked through (74°C inside).', 14, 25),
    Protein('salmon', 'Salmon', 'salmon', 140, 'fish',
            'Add the salmon skin side down and cook over medium-high heat for 4 minutes, then turn it and cook for 3 minutes more, until it flakes easily.', 7, 13),
    Protein('cod', 'Cod', 'cod', 150, 'fish',
            'Add the cod and cook over medium heat for 4 minutes, then turn it gently and cook for 3 minutes more, until white all the way through.', 7, 12),
    Protein('haddock', 'Haddock', 'haddock', 150, 'fish',
            'Add the haddock and cook over medium heat for 3 minutes, then turn it gently and cook for 3 minutes more, until it flakes easily.', 6, 12),
    Protein('tuna_steak', 'Tuna Steak', 'tuna', 140, 'fish',
            'Add the tuna and sear over high heat for 2 minutes, then turn it and cook for 2 minutes more, so it stays pink in the middle.', 4, 0),
    Protein('shrimp', 'Shrimp', 'shrimp', 130, 'fish',
            'Add the shrimp in one layer and cook over medium-high heat for 2 minutes, then turn them and cook for 2 minutes more, until pink all over.', 4, 8),
    Protein('pork_chop', 'Pork Chops', 'pork chops', 150, 'meat',
            'Add the pork chops and cook over medium-high heat for 5 minutes, then turn them and cook for 5 minutes more (63°C inside). Rest them for 3 minutes.', 13, 18),
    Protein('pork_tender', 'Pork Tenderloin', 'pork', 150, 'meat',
            'Cut the pork into 2 cm medallions. Add them to the pan and cook over medium-high heat for 3 minutes, then turn them and cook for 3 minutes more (63°C inside).', 6, 20),
    Protein('steak', 'Steak', 'steak', 150, 'meat',
            'Add the steak and sear over high heat for 3 minutes, then turn it and cook for 3 minutes more for medium-rare (add 1 to 2 minutes for well done). Rest it on a board for 5 minutes, then slice.', 11, 0),
    Protein('turkey', 'Turkey', 'turkey steaks', 150, 'poultry',
            'Add the turkey steaks and cook over medium-high heat for 4 minutes, then turn them and cook for 4 minutes more, until cooked through (74°C inside).', 8, 0),
    Protein('lamb', 'Lamb Chops', 'lamb chops', 150, 'meat',
            'Add the lamb chops and cook over medium-high heat for 4 minutes, then turn them and cook for 3 minutes more for pink lamb (63°C inside). Rest them for 3 minutes.', 10, 0),
    Protein('tofu', 'Tofu', 'tofu', 150, 'plant',
            'Pat the tofu dry and cut it into 2 cm cubes. Add it to the pan and cook over medium-high heat for 8 minutes, turning often, until golden on all sides.', 8, 25),
    Protein('tempeh', 'Tempeh', 'tempeh', 120, 'plant',
            'Cut the tempeh into 1 cm slices. Add them to the pan and cook over medium heat for 4 minutes, then turn them and cook for 4 minutes more, until golden.', 8, 0),
]
PROT = {p.key: p for p in PROTEINS}


@dataclass
class Flavour:
    title: str
    rub: list[Item]          # mixed and rubbed on before cooking
    finish: list[Item]       # added at the end
    finish_step: str         # uses {p} for the protein word
    fits: set[str]           # protein kinds it suits
    style: str = 'western'


FLAVOURS = [
    Flavour('Lemon Garlic', [I('olive_oil', 1, 'tsp'), I('garlic', 1, 'pc', 'crushed'), I('oregano', 0.25, 'tsp')],
            [I('lemon_juice', 2, 'tsp'), I('parsley', 3)], 'Take the pan off the heat, add the lemon juice and parsley, and spoon the pan juices over the {p}.', {'poultry', 'fish', 'meat', 'plant'}),
    Flavour('Honey Mustard', [I('olive_oil', 1, 'tsp')], [I('honey', 1, 'tsp'), I('mustard', 1, 'tsp')],
            'Mix the honey and mustard. Turn the heat to low, brush the mixture over the {p} and cook for 1 minute until sticky.', {'poultry', 'fish', 'meat'}),
    Flavour('Garlic Butter Herb', [I('olive_oil', 0.5, 'tsp'), I('thyme', 0.25, 'tsp')], [I('butter', 8), I('garlic', 1, 'pc', 'crushed'), I('parsley', 3)],
            'Turn the heat to low, add the butter and garlic and let them melt for 1 minute, spooning the garlic butter over the {p}. Scatter with parsley.', {'poultry', 'fish', 'meat'}),
    Flavour('Soy Ginger', [I('oil', 1, 'tsp')], [I('soy', 1, 'tbsp'), I('honey', 1, 'tsp'), I('ginger', 1, 'tsp'), I('garlic', 1, 'pc', 'crushed'), I('spring_onion', 10, 'g', 'sliced')],
            'Mix the soy sauce, honey, ginger and garlic. Turn the heat to low, pour it over the {p} and let it bubble for 1 minute until glossy. Top with spring onions.', {'poultry', 'fish', 'meat', 'plant'}, 'asian'),
    Flavour('Smoky Paprika', [I('olive_oil', 1, 'tsp'), I('smoked_paprika', 1, 'tsp'), I('garlic_powder', 0.25, 'tsp')], [I('parsley', 3)],
            'Scatter the {p} with parsley.', {'poultry', 'fish', 'meat', 'plant'}, 'spanish'),
    Flavour('Cajun', [I('olive_oil', 1, 'tsp'), I('paprika', 0.75, 'tsp'), I('garlic_powder', 0.25, 'tsp'), I('oregano', 0.25, 'tsp'), I('thyme', 0.25, 'tsp'), I('cayenne', 0.125, 'tsp')],
            [I('lime_juice', 1, 'tsp')], 'Squeeze the lime juice over the {p}.', {'poultry', 'fish', 'meat', 'plant'}, 'american'),
    Flavour('Mediterranean Herb', [I('olive_oil', 1, 'tsp'), I('oregano', 0.5, 'tsp'), I('garlic', 1, 'pc', 'crushed')], [I('lemon_juice', 1, 'tsp'), I('olives', 10, 'g', 'halved'), I('feta', 15)],
            'Take the pan off the heat. Scatter the olives and feta over the {p} and add a squeeze of lemon.', {'poultry', 'fish', 'plant'}, 'greek'),
    Flavour('Chili Lime', [I('olive_oil', 1, 'tsp'), I('chili_powder', 0.5, 'tsp'), I('cumin', 0.25, 'tsp')], [I('lime_juice', 2, 'tsp'), I('cilantro', 3)],
            'Squeeze the lime juice over the {p} and scatter with coriander.', {'poultry', 'fish', 'meat', 'plant'}, 'mexican'),
    Flavour('Balsamic Glazed', [I('olive_oil', 1, 'tsp')], [I('balsamic', 1, 'tbsp'), I('honey', 0.5, 'tsp')],
            'Turn the heat to low, add the balsamic vinegar and honey, and let it bubble for 1 minute, turning the {p} until glazed.', {'poultry', 'meat', 'plant'}, 'italian'),
    Flavour('Rosemary Garlic', [I('olive_oil', 1, 'tsp'), I('rosemary', 0.5, 'tsp'), I('garlic', 1, 'pc', 'crushed')], [I('lemon_juice', 1, 'tsp')],
            'Add a squeeze of lemon over the {p}.', {'poultry', 'meat'}),
    Flavour('Lemon Pepper', [I('olive_oil', 1, 'tsp'), I('pepper', 0.5, 'tsp')], [I('lemon_juice', 2, 'tsp'), I('parsley', 3)],
            'Take the pan off the heat and squeeze the lemon juice over the {p}. Scatter with parsley.', {'poultry', 'fish', 'plant'}),
    Flavour('Cumin Coriander', [I('olive_oil', 1, 'tsp'), I('cumin', 0.5, 'tsp'), I('coriander', 0.5, 'tsp')], [I('greek', 30), I('lemon_juice', 1, 'tsp'), I('mint', 2, 'g', 'chopped')],
            'Stir the yogurt with the lemon juice and mint, and spoon it over the {p} to serve.', {'poultry', 'fish', 'meat', 'plant'}, 'middle-eastern'),
    Flavour('Pesto', [I('olive_oil', 0.5, 'tsp')], [I('pesto', 1, 'tbsp')],
            'Spoon the pesto over the hot {p}.', {'poultry', 'fish', 'plant'}, 'italian'),
    Flavour('Dill Yogurt', [I('olive_oil', 1, 'tsp')], [I('greek', 40), I('dill', 2), I('lemon_juice', 1, 'tsp'), I('garlic', 0.5, 'pc', 'crushed')],
            'Mix the yogurt, dill, lemon juice and garlic, and serve it over the {p}.', {'fish', 'poultry'}),
    Flavour('Maple Mustard', [I('olive_oil', 1, 'tsp')], [I('maple', 1, 'tsp'), I('mustard', 1, 'tsp')],
            'Mix the maple syrup and mustard. Turn the heat to low, brush it over the {p} and cook for 1 minute until sticky.', {'poultry', 'fish', 'meat'}, 'american'),
    Flavour('Teriyaki-Style', [I('oil', 1, 'tsp')], [I('soy', 1, 'tbsp'), I('honey', 1, 'tsp'), I('garlic', 1, 'pc', 'crushed'), I('sesame', 0.5, 'tsp')],
            'Mix the soy sauce, honey and garlic. Turn the heat to low, pour it over the {p} and let it bubble for 1 minute until sticky. Sprinkle with sesame seeds.', {'poultry', 'fish', 'meat', 'plant'}, 'asian'),
]


@dataclass
class Side:
    key: str
    title: str
    grams: int
    method: str         # roast, steam, saute, raw
    minutes: int
    step: str           # {v}
    extra: list[Item] = field(default_factory=list)


VEG = [
    Side('broccoli', 'Roasted Broccoli', 120, 'roast', 20, 'Cut the broccoli into florets, toss with the olive oil and a pinch of salt, and roast at 200°C for 20 minutes until the edges are crisp.', [I('olive_oil', 1, 'tsp')]),
    Side('green_beans', 'Garlic Green Beans', 120, 'saute', 7, 'Boil the green beans in salted water for 4 minutes, then drain. Fry them with the olive oil and a crushed garlic clove over medium heat for 3 minutes.', [I('olive_oil', 1, 'tsp'), I('garlic', 0.5, 'pc')]),
    Side('asparagus', 'Roasted Asparagus', 120, 'roast', 12, 'Snap the woody ends off the asparagus, toss with the olive oil and a pinch of salt, and roast at 200°C for 12 minutes.', [I('olive_oil', 1, 'tsp')]),
    Side('zucchini', 'Roasted Zucchini', 150, 'roast', 18, 'Cut the zucchini into thick half-moons, toss with the olive oil, salt and pepper, and roast at 200°C for 18 minutes until golden.', [I('olive_oil', 1, 'tsp')]),
    Side('spinach', 'Wilted Spinach', 100, 'saute', 2, 'Put the spinach in a pan with a splash of water and cook over medium heat for 2 minutes, stirring, until just wilted. Season.', []),
    Side('carrot', 'Honey Roasted Carrots', 130, 'roast', 25, 'Cut the carrots into batons, toss with the olive oil and honey, and roast at 200°C for 25 minutes, turning once.', [I('olive_oil', 1, 'tsp'), I('honey', 0.5, 'tsp')]),
    Side('sprouts', 'Roasted Brussels Sprouts', 120, 'roast', 25, 'Halve the Brussels sprouts, toss with the olive oil and a pinch of salt, and roast at 200°C for 25 minutes until browned.', [I('olive_oil', 1, 'tsp')]),
    Side('peas', 'Minted Peas', 100, 'steam', 3, 'Boil the peas in salted water for 3 minutes, drain, and toss with the butter and chopped mint.', [I('butter', 4), I('mint', 1)]),
    Side('cauliflower', 'Roasted Cauliflower', 130, 'roast', 25, 'Cut the cauliflower into florets, toss with the olive oil and a pinch of cumin, and roast at 200°C for 25 minutes until golden.', [I('olive_oil', 1, 'tsp'), I('cumin', 0.25, 'tsp')]),
    Side('kale', 'Garlic Kale', 80, 'saute', 4, 'Strip the kale leaves from the stalks and tear them up. Cook with the olive oil and a crushed garlic clove over medium heat for 4 minutes, stirring, until tender.', [I('olive_oil', 1, 'tsp'), I('garlic', 0.5, 'pc')]),
    Side('red_pepper', 'Roasted Peppers', 130, 'roast', 20, 'Slice the peppers into strips, toss with the olive oil, and roast at 200°C for 20 minutes until soft and charred at the edges.', [I('olive_oil', 1, 'tsp')]),
    Side('mushrooms', 'Garlic Mushrooms', 120, 'saute', 6, 'Slice the mushrooms and cook with the butter and a crushed garlic clove over medium-high heat for 6 minutes until golden.', [I('butter', 5), I('garlic', 0.5, 'pc')]),
    Side('cherry_tom', 'Blistered Cherry Tomatoes', 100, 'saute', 4, 'Cook the cherry tomatoes with the olive oil over medium-high heat for 4 minutes, shaking the pan, until they start to burst.', [I('olive_oil', 0.5, 'tsp')]),
    Side('broccoli', 'Steamed Broccoli', 120, 'steam', 5, 'Cut the broccoli into florets and steam (or boil in salted water) for 5 minutes until just tender.', []),
    Side('green_beans', 'Steamed Green Beans', 120, 'steam', 5, 'Trim the green beans and steam (or boil in salted water) for 5 minutes until just tender.', []),
    Side('squash', 'Roasted Butternut Squash', 150, 'roast', 30, 'Peel the squash and cut it into 2 cm cubes. Toss with the olive oil and a pinch of salt, and roast at 200°C for 30 minutes until soft and browned.', [I('olive_oil', 1, 'tsp')]),
    Side('cabbage', 'Buttered Cabbage', 120, 'saute', 6, 'Shred the cabbage and cook it with the butter and a splash of water over medium heat for 6 minutes, stirring, until tender. Season with pepper.', [I('butter', 5)]),
    Side('arugula', 'Rocket Salad', 40, 'raw', 0, 'Toss the rocket with the olive oil and lemon juice just before serving.', [I('olive_oil', 1, 'tsp'), I('lemon_juice', 1, 'tsp')]),
]


@dataclass
class Starch:
    key: str
    title: str
    grams: int
    minutes: int
    step: str
    oven: bool = False
    extra: list[Item] = field(default_factory=list)


STARCHES = [
    Starch('rice', 'Rice', 75, 20, 'Rinse the rice, put it in a saucepan with double its volume of water and a pinch of salt, and bring to a boil. Cover and cook over low heat for 15 minutes, then leave it covered off the heat for 5 minutes.'),
    Starch('brown_rice', 'Brown Rice', 75, 30, 'Cook the brown rice in a large pan of boiling salted water for 30 minutes until tender, then drain.'),
    Starch('quinoa', 'Quinoa', 70, 20, 'Rinse the quinoa, put it in a pan with double its volume of water and bring to a boil. Cover and simmer for 15 minutes, then leave it covered off the heat for 5 minutes and fluff with a fork.'),
    Starch('couscous', 'Couscous', 70, 5, 'Put the couscous in a bowl with a pinch of salt, pour over the same volume of just-boiled water from the kettle, cover and leave for 5 minutes. Fluff with a fork.'),
    Starch('bulgur', 'Bulgur Wheat', 70, 15, 'Put the bulgur in a pan with double its volume of water and a pinch of salt. Bring to a boil, then cover and simmer for 12 minutes. Leave covered off the heat for 3 minutes.'),
    Starch('potato', 'Roast Potatoes', 250, 40, 'Cut the potatoes into 3 cm chunks, toss with the olive oil and a pinch of salt, and roast at 200°C for 40 minutes, turning halfway, until crisp and golden.', True, [I('olive_oil', 1.5, 'tsp')]),
    Starch('potato', 'Boiled New Potatoes', 220, 18, 'Boil the potatoes (halve any large ones) in salted water for 18 minutes until a knife slides in easily. Drain and toss with the butter.', False, [I('butter', 5)]),
    Starch('potato', 'Mashed Potatoes', 230, 20, 'Peel the potatoes, cut them into chunks and boil in salted water for 15 minutes until soft. Drain, then mash with the warm milk and butter for 5 minutes until smooth.', False, [I('milk', 30, 'ml'), I('butter', 8)]),
    Starch('sweet_potato', 'Sweet Potato Wedges', 220, 30, 'Cut the sweet potatoes into wedges, toss with the olive oil, paprika and a pinch of salt, and roast at 200°C for 30 minutes, turning once.', True, [I('olive_oil', 1, 'tsp'), I('paprika', 0.25, 'tsp')]),
    Starch('ww_bread', 'Crusty Bread', 0, 0, ''),  # placeholder kept out of plates below
]
STARCHES = [s for s in STARCHES if s.grams]


def cook_starch(s: Starch) -> Item:
    return I(s.key, s.grams)


# ======================================================================== DINNER: plates

def plate(p: Protein, fl: Flavour, v: Side, s: Starch, serves: int) -> Recipe | None:
    if p.kind not in fl.fits:
        return None
    if fl.style == 'asian' and s.key not in ('rice', 'brown_rice', 'quinoa'):
        return None
    if fl.style == 'mexican' and s.title in ('Mashed Potatoes', 'Boiled New Potatoes'):
        return None
    items = [I(p.key, p.grams)] + fl.rub + [I(v.key, v.grams)] + v.extra + [cook_starch(s)] + s.extra + fl.finish + SEASON
    oven = v.method == 'roast' or s.oven
    steps = []
    if oven:
        steps.append('Heat the oven to 200°C (180°C fan).')
    if s.minutes >= 15:
        steps.append(s.step)
    if v.method == 'roast':
        steps.append(v.step)
    rub_names = join([short(i.key) for i in fl.rub if i.key not in ('olive_oil', 'oil')])
    oil = 'oil' if any(i.key == 'oil' for i in fl.rub) else 'olive oil'
    if rub_names:
        steps.append(f'Mix the {rub_names} with the {oil} and a pinch of salt, and rub it all over the {p.word}.')
    else:
        steps.append(f'Season the {p.word} with salt and pepper and rub with the {oil}.')
    steps.append('Heat a large frying pan until hot. ' + p.pan)
    steps.append(fl.finish_step.format(p=p.word))
    if s.minutes < 15:
        steps.append(s.step)
    if v.method != 'roast':
        steps.append(v.step)
    sv = lower_first(v.title)
    ss = lower_first(s.title)
    steps.append(f'Serve the {p.word} with the {sv} and {ss}, spooning over any pan juices.')
    mins = max(s.minutes, v.minutes if v.method == 'roast' else 0, p.pan_min + 8) + 10
    title = f'{fl.title} {p.title} with {v.title} and {s.title}'
    return Recipe(title, 'dinner', serves, merge(items), steps, mins, 2, 'plate')


# ======================================================================== DINNER: traybakes

ROASTABLE = [('red_pepper', 'Peppers', 'Slice the peppers into thick strips.'), ('zucchini', 'Zucchini', 'Cut the zucchini into thick half-moons.'),
             ('red_onion', 'Red Onion', 'Cut the red onion into wedges.'), ('cherry_tom', 'Cherry Tomatoes', ''),
             ('broccoli', 'Broccoli', 'Cut the broccoli into florets.'), ('cauliflower', 'Cauliflower', 'Cut the cauliflower into florets.'),
             ('carrot', 'Carrots', 'Cut the carrots into batons.'), ('sweet_potato', 'Sweet Potato', 'Cut the sweet potato into 2 cm cubes.'),
             ('potato', 'Baby Potatoes', 'Halve the potatoes.'), ('squash', 'Butternut Squash', 'Peel the squash and cut it into 2 cm cubes.'),
             ('eggplant', 'Eggplant', 'Cut the eggplant into 2 cm cubes.'), ('sprouts', 'Brussels Sprouts', 'Halve the Brussels sprouts.'),
             ('fennel', None, '')]
ROASTABLE = [r for r in ROASTABLE if r[1]]
SLOW = {'sweet_potato': 35, 'potato': 40, 'squash': 35, 'carrot': 30}
TRAY_PROTEINS = [('chicken', 'Chicken', 'chicken breasts', 150, 22), ('thigh', 'Chicken Thigh', 'chicken thighs', 160, 25),
                 ('salmon', 'Salmon', 'salmon fillets', 140, 13), ('cod', 'Cod', 'cod fillets', 150, 12),
                 ('sausage', 'Sausage', 'sausages', 110, 25), ('pork_chop', 'Pork Chop', 'pork chops', 150, 18),
                 ('tofu', 'Tofu', 'tofu cubes', 150, 25), ('chickpeas', 'Chickpea', 'chickpeas', 120, 25)]
TRAY_FLAV = [f for f in FLAVOURS if f.title in ('Lemon Garlic', 'Smoky Paprika', 'Cajun', 'Mediterranean Herb', 'Rosemary Garlic',
                                                'Honey Mustard', 'Balsamic Glazed', 'Chili Lime', 'Cumin Coriander', 'Pesto')]
KIND = {'chicken': 'poultry', 'thigh': 'poultry', 'salmon': 'fish', 'cod': 'fish', 'sausage': 'meat', 'pork_chop': 'meat', 'tofu': 'plant', 'chickpeas': 'plant'}


def traybake(pr, fl: Flavour, vegs, serves: int) -> Recipe | None:
    key, ptitle, pword, grams, pmin = pr
    if KIND[key] not in fl.fits:
        return None
    vmax = max(SLOW.get(v[0], 25) for v in vegs)
    items = [I(key, grams)] + [I(v[0], 100) for v in vegs] + [I('olive_oil', 1, 'tbsp')] + [i for i in fl.rub if i.key not in ('olive_oil', 'oil')] + fl.finish + SEASON
    steps = ['Heat the oven to 200°C (180°C fan).']
    prep = ' '.join(v[2] for v in vegs if v[2])
    if prep:
        steps.append(prep)
    rub = join([short(i.key) for i in fl.rub if i.key not in ('olive_oil', 'oil')])
    first = vmax - pmin
    if first >= 5:
        steps.append(f'Toss the vegetables with half the olive oil, salt and pepper on a large baking tray and roast at 200°C for {first} minutes.')
        steps.append(f'Toss the {pword} with the rest of the oil' + (f' and the {rub}' if rub else '') + ', salt and pepper. Add them to the tray, '
                     f'turn the vegetables, and roast at 200°C for {pmin} minutes more' + (' until cooked through (74°C inside).' if KIND[key] == 'poultry' else ' until cooked through.'))
    else:
        steps.append(f'Toss the vegetables and {pword} with the olive oil' + (f', {rub}' if rub else '') + ', salt and pepper on a large baking tray. '
                     f'Roast at 200°C for {max(vmax, pmin)} minutes, turning halfway, until everything is cooked through' + (' (74°C inside the chicken).' if KIND[key] == 'poultry' else '.'))
    steps.append(fl.finish_step.format(p=pword + ' and vegetables'))
    steps.append('Serve straight from the tray.')
    title = f'{fl.title} {ptitle} Traybake with {join([v[1] for v in vegs])}'
    return Recipe(title, 'dinner', serves, merge(items), steps, max(vmax, pmin) + 15, 1, 'traybake')


# ======================================================================== DINNER / LUNCH: pasta

SHAPES = [('pasta', 'Spaghetti'), ('pasta', 'Penne'), ('pasta', 'Fusilli'), ('pasta', 'Linguine'), ('pasta', 'Rigatoni'),
          ('pasta', 'Farfalle'), ('ww_pasta', 'Whole-Wheat Spaghetti'), ('ww_pasta', 'Whole-Wheat Penne')]


@dataclass
class Sauce:
    title: str
    items: list[Item]
    steps: list[str]      # after aromatics; uses {veg} for the added vegetable step
    proteins: set[str]
    cheese: Item | None = None


SAUCES = [
    Sauce('Tomato Basil', [I('olive_oil', 1, 'tsp'), I('garlic', 1, 'pc', 'sliced'), I('canned_tom', 130), I('basil', 3)],
          ['Heat the olive oil in a large frying pan over medium heat and cook the garlic for 1 minute.', '{veg}',
           'Add the chopped tomatoes and a pinch of salt and simmer for 12 minutes, stirring now and then, until thickened. Tear in the basil.'], {'chicken', 'shrimp', 'sausage', 'none', 'tuna_can'}, I('parmesan', 10)),
    Sauce('Arrabbiata', [I('olive_oil', 1, 'tsp'), I('garlic', 1, 'pc', 'sliced'), I('chili_flakes', 0.25, 'tsp'), I('canned_tom', 130), I('parsley', 2)],
          ['Heat the olive oil in a large frying pan over medium heat and cook the garlic and chilli flakes for 1 minute.', '{veg}',
           'Add the chopped tomatoes and a pinch of salt and simmer for 12 minutes until thick. Stir in the parsley.'], {'chicken', 'shrimp', 'sausage', 'none'}, I('parmesan', 10)),
    Sauce('Creamy Mushroom', [I('butter', 5), I('mushrooms', 80, 'g', 'sliced'), I('garlic', 1, 'pc', 'crushed'), I('cream', 40, 'ml'), I('thyme', 0.25, 'tsp')],
          ['Melt the butter in a large frying pan over medium-high heat and cook the mushrooms for 6 minutes until golden. Add the garlic and thyme for 1 minute.', '{veg}',
           'Pour in the cream and a splash of the pasta water and simmer for 2 minutes until it coats a spoon.'], {'chicken', 'bacon', 'none'}, I('parmesan', 10)),
    Sauce('Garlic and Olive Oil', [I('olive_oil', 1, 'tbsp'), I('garlic', 2, 'pc', 'thinly sliced'), I('chili_flakes', 0.125, 'tsp'), I('parsley', 4), I('lemon_juice', 1, 'tsp')],
          ['Warm the olive oil in a large frying pan over low heat and cook the garlic and chilli flakes for 3 minutes until the garlic is pale gold.', '{veg}',
           'Add the parsley, lemon juice and a ladle of pasta water and stir.'], {'chicken', 'shrimp', 'none'}, I('parmesan', 8)),
    Sauce('Pesto', [I('pesto', 1.5, 'tbsp'), I('cherry_tom', 60, 'g', 'halved'), I('olive_oil', 0.5, 'tsp')],
          ['Heat the olive oil in a large frying pan over medium heat.', '{veg}',
           'Add the cherry tomatoes for 2 minutes, then take the pan off the heat and stir in the pesto with a splash of pasta water.'], {'chicken', 'shrimp', 'none'}, I('parmesan', 8)),
    Sauce('Lemon Parmesan', [I('butter', 8), I('garlic', 1, 'pc', 'crushed'), I('lemon_juice', 2, 'tsp'), I('parsley', 3)],
          ['Melt the butter in a large frying pan over medium heat and cook the garlic for 1 minute.', '{veg}',
           'Add the lemon juice, parsley and a ladle of pasta water and stir until glossy.'], {'chicken', 'shrimp', 'none'}, I('parmesan', 15)),
    Sauce('Puttanesca', [I('olive_oil', 1, 'tsp'), I('garlic', 1, 'pc', 'sliced'), I('canned_tom', 130), I('olives', 15, 'g', 'halved'), I('capers', 1, 'tsp'), I('chili_flakes', 0.125, 'tsp')],
          ['Heat the olive oil in a large frying pan over medium heat and cook the garlic and chilli flakes for 1 minute.', '{veg}',
           'Add the tomatoes, olives and capers and simmer for 12 minutes until thick.'], {'tuna_can', 'none', 'shrimp'}, None),
    Sauce('Roasted Red Pepper', [I('olive_oil', 1, 'tsp'), I('garlic', 1, 'pc', 'crushed'), I('roast_pepper', 70), I('cream_cheese', 20), I('smoked_paprika', 0.25, 'tsp')],
          ['Blend the roasted peppers, cream cheese and smoked paprika until smooth.', 'Heat the olive oil in a large frying pan over medium heat and cook the garlic for 1 minute.', '{veg}',
           'Pour in the pepper sauce with a splash of pasta water and simmer for 3 minutes.'], {'chicken', 'sausage', 'none'}, I('parmesan', 8)),
    Sauce('Spinach Ricotta', [I('olive_oil', 1, 'tsp'), I('garlic', 1, 'pc', 'crushed'), I('ricotta', 60), I('spinach', 50), I('nutmeg', 0.125, 'tsp')],
          ['Heat the olive oil in a large frying pan over medium heat and cook the garlic for 1 minute.', '{veg}',
           'Add the spinach and stir for 2 minutes until wilted. Take off the heat and stir in the ricotta, nutmeg and a ladle of pasta water.'], {'chicken', 'none'}, I('parmesan', 8)),
    Sauce('Bolognese', [I('olive_oil', 1, 'tsp'), I('onion', 40, 'g', 'finely chopped'), I('carrot', 30, 'g', 'finely chopped'), I('celery', 20, 'g', 'finely chopped'),
                        I('garlic', 1, 'pc', 'crushed'), I('canned_tom', 120), I('tom_paste', 1, 'tsp'), I('oregano', 0.25, 'tsp')],
          ['Heat the olive oil in a large pan over medium heat and cook the onion, carrot and celery for 8 minutes until soft. Add the garlic for 1 minute.', '{veg}',
           'Stir in the tomato paste, chopped tomatoes, oregano and a splash of water. Simmer for 25 minutes, stirring now and then, until rich and thick.'], {'beef_mince', 'turkey_mince', 'lentils'}, I('parmesan', 10)),
]
PASTA_PROT = {'chicken': ('Chicken', 110, 'Slice the chicken into strips, season, and cook in a little olive oil over medium-high heat for 6 minutes until cooked through. Set aside.', 'chicken'),
              'shrimp': ('Shrimp', 100, 'Cook the shrimp in a little olive oil over medium-high heat for 3 minutes until pink. Set aside.', 'shrimp'),
              'sausage': ('Sausage', 80, 'Squeeze the sausage meat out of the skins and fry it in the pan over medium-high heat for 7 minutes, breaking it up, until browned. Set aside.', 'sausage'),
              'bacon': ('Bacon', 35, 'Chop the bacon and fry it over medium-high heat for 5 minutes until crisp. Set aside.', 'bacon'),
              'tuna_can': ('Tuna', 70, '', 'tuna'),
              'beef_mince': ('Beef', 110, 'Brown the beef in the pan over high heat for 6 minutes, breaking it up.', 'beef'),
              'turkey_mince': ('Turkey', 110, 'Brown the turkey in the pan over high heat for 6 minutes, breaking it up.', 'turkey'),
              'lentils': ('Lentil', 120, '', 'lentils'),
              'none': ('', 0, '', '')}
PASTA_VEG = [('spinach', 'Spinach', 40, 'Add the spinach and stir for 1 minute until wilted.'), ('zucchini', 'Zucchini', 70, 'Add the diced zucchini and cook for 4 minutes.'),
             ('broccoli', 'Broccoli', 70, ''), ('peas', 'Peas', 50, ''), ('mushrooms', 'Mushrooms', 60, 'Add the sliced mushrooms and cook for 5 minutes until golden.'),
             ('red_pepper', 'Red Pepper', 60, 'Add the sliced pepper and cook for 4 minutes.'), ('asparagus', 'Asparagus', 60, ''),
             ('kale', 'Kale', 40, 'Add the shredded kale and cook for 3 minutes, stirring.'), ('cherry_tom', 'Cherry Tomatoes', 60, 'Add the halved cherry tomatoes and cook for 2 minutes.'),
             ('eggplant', 'Eggplant', 70, 'Add the diced eggplant and cook for 6 minutes, stirring, until soft.')]


def pasta(shape, sauce: Sauce, prot: str, veg, serves: int) -> Recipe | None:
    if prot not in sauce.proteins:
        return None
    if sauce.title == 'Pesto' and veg[0] == 'cherry_tom' or sauce.title == 'Spinach Ricotta' and veg[0] in ('spinach', 'kale') \
            or sauce.title == 'Creamy Mushroom' and veg[0] == 'mushrooms':
        return None
    pkey, sname = shape
    ptitle, pgrams, pstep, pword = PASTA_PROT[prot]
    items = [I(pkey, 85)] + ([I(prot, pgrams)] if pgrams else []) + sauce.items + [I(veg[0], veg[2])] + ([sauce.cheese] if sauce.cheese else []) + SEASON
    if prot in ('chicken', 'shrimp'):
        items.append(I('olive_oil', 0.5, 'tsp'))
    boil_veg = not veg[3]
    pasta_min = 11 if pkey == 'ww_pasta' else 10
    steps = [f'Bring a large pan of salted water to a boil. Cook the {sname.lower()} for {pasta_min} minutes, or as the pack says, until al dente.'
             + (f' Add the {veg[1].lower()} for the last 3 minutes.' if boil_veg else '') + ' Scoop out a mugful of the cooking water, then drain.']
    if pstep:
        steps.append(pstep)
    vstep = veg[3] if veg[3] else ''
    if prot == 'lentils':
        vstep = (vstep + ' ' if vstep else '') + 'Add the lentils.'
    for st in sauce.steps:
        if st == '{veg}':
            if vstep:
                steps.append(vstep)
        else:
            steps.append(st)
    back = {'chicken': 'Return the chicken to the pan. ', 'shrimp': 'Return the shrimp to the pan. ', 'sausage': 'Return the sausage to the pan. ',
            'bacon': 'Return the bacon to the pan. ', 'tuna_can': 'Flake in the tuna. '}.get(prot, '')
    steps.append(back + f'Tip in the drained pasta{" and " + veg[1].lower() if boil_veg else ""} and toss over low heat for 1 minute, adding a splash of the cooking water to loosen.')
    steps.append('Serve' + (' with the parmesan grated over.' if sauce.cheese else '.'))
    who = f'{ptitle} ' if ptitle else ''
    title = f'{sauce.title} {who}{sname} with {veg[1]}'
    if sauce.title == 'Bolognese':
        title = f'{ptitle} Bolognese {sname} with {veg[1]}' if ptitle != 'Lentil' else f'Lentil Bolognese {sname} with {veg[1]}'
    mins = 45 if sauce.title == 'Bolognese' else 25
    return Recipe(title, 'dinner' if (prot not in ('none', 'tuna_can') or serves >= 4) else 'lunch', serves, merge(items), steps, mins, 2, 'pasta')


# ======================================================================== DINNER: stir-fries

STIR_PROT = [('chicken', 'Chicken', 'chicken', 130, 'Slice the chicken into thin strips.', 5), ('thigh', 'Chicken Thigh', 'chicken', 130, 'Slice the chicken thighs into thin strips.', 6),
             ('flank', 'Beef', 'beef', 120, 'Slice the steak thinly across the grain.', 3), ('pork_tender', 'Pork', 'pork', 120, 'Slice the pork into thin strips.', 4),
             ('shrimp', 'Shrimp', 'shrimp', 120, '', 3), ('tofu', 'Tofu', 'tofu', 150, 'Pat the tofu dry and cut it into 2 cm cubes.', 7),
             ('tempeh', 'Tempeh', 'tempeh', 120, 'Cut the tempeh into thin strips.', 5), ('turkey', 'Turkey', 'turkey', 130, 'Slice the turkey into thin strips.', 5)]
STIR_VEG = [('broccoli', 'Broccoli', 'broccoli florets'), ('red_pepper', 'Peppers', 'sliced peppers'), ('carrot', 'Carrots', 'carrot matchsticks'),
            ('green_beans', 'Green Beans', 'halved green beans'), ('mushrooms', 'Mushrooms', 'sliced mushrooms'), ('zucchini', 'Zucchini', 'zucchini half-moons'),
            ('cabbage', 'Cabbage', 'shredded cabbage'), ('kale', 'Kale', 'shredded kale'), ('edamame', 'Edamame', 'edamame'),
            ('spring_onion', 'Spring Onions', 'spring onions cut into lengths'), ('asparagus', 'Asparagus', 'asparagus pieces'), ('cauliflower', 'Cauliflower', 'small cauliflower florets')]
STIR_SAUCE = [('Ginger Soy', [I('soy', 1, 'tbsp'), I('ginger', 1, 'tsp'), I('garlic', 1, 'pc', 'crushed'), I('honey', 0.5, 'tsp'), I('cornstarch', 0.5, 'tsp')]),
              ('Garlic Honey', [I('soy', 2, 'tsp'), I('honey', 1, 'tsp'), I('garlic', 2, 'pc', 'crushed'), I('cornstarch', 0.5, 'tsp')]),
              ('Peanut', [I('pb', 1, 'tbsp'), I('soy', 2, 'tsp'), I('lime_juice', 1, 'tsp'), I('honey', 0.5, 'tsp'), I('garlic', 1, 'pc', 'crushed')]),
              ('Black Pepper', [I('soy', 1, 'tbsp'), I('pepper', 0.5, 'tsp'), I('garlic', 1, 'pc', 'crushed'), I('brown_sugar', 0.5, 'tsp'), I('cornstarch', 0.5, 'tsp')]),
              ('Hoisin', [I('hoisin', 1, 'tbsp'), I('soy', 1, 'tsp'), I('garlic', 1, 'pc', 'crushed'), I('ginger', 0.5, 'tsp')]),
              ('Sesame Chilli', [I('soy', 1, 'tbsp'), I('sesame_oil', 0.5, 'tsp'), I('sriracha', 1, 'tsp'), I('honey', 0.5, 'tsp'), I('sesame', 1, 'tsp')]),
              ('Sweet Chilli Lime', [I('soy', 2, 'tsp'), I('lime_juice', 2, 'tsp'), I('chili', 0.25, 'pc'), I('honey', 1, 'tsp'), I('garlic', 1, 'pc', 'crushed')])]
STIR_BASE = [('rice', 'Rice', 70, 'Cook the rice: rinse it, put it in a pan with double its volume of water and bring to a boil, then cover and cook over low heat for 15 minutes. Leave covered off the heat for 5 minutes.', 20),
             ('brown_rice', 'Brown Rice', 70, 'Cook the brown rice in a large pan of boiling salted water for 30 minutes until tender, then drain.', 30),
             ('egg_noodles', 'Egg Noodles', 70, 'Cook the noodles in boiling water for 4 minutes, or as the pack says. Drain and rinse under cold water.', 5),
             ('rice_noodles', 'Rice Noodles', 70, 'Soak or cook the rice noodles as the pack says (usually 5 minutes in just-boiled water). Drain and rinse under cold water.', 5)]


def stirfry(pr, vegs, sauce, base, serves: int) -> Recipe:
    key, ptitle, pword, grams, prep, pmin = pr
    sname, sitems = sauce
    items = [I(key, grams)] + [I(v[0], 70) for v in vegs] + [I('oil', 2, 'tsp')] + sitems + [I(base[0], base[2])]
    steps = [base[3]]
    if prep:
        steps.append(prep)
    steps.append('Mix the sauce: ' + join([short(i.key) for i in sitems]) + ', with 2 tbsp water.')
    steps.append(f'Heat half the oil in a wok or large frying pan over high heat. Stir-fry the {pword} for {pmin} minutes until cooked through, then tip onto a plate.')
    steps.append(f'Add the rest of the oil and stir-fry the {join([v[2] for v in vegs])} over high heat for 4 minutes until just tender but still crisp.')
    steps.append(f'Return the {pword}, pour in the sauce and toss over high heat for 1 minute until glossy and bubbling.'
                 + (' Toss in the noodles to warm through.' if 'Noodles' in base[1] else ''))
    steps.append(f'Serve' + (' over the rice.' if 'Rice' in base[1] else ' straight away.'))
    title = f'{sname} {ptitle} Stir-Fry with {join([v[1] for v in vegs])} and {base[1]}'
    return Recipe(title, 'dinner', serves, merge(items), steps, base[4] + 10 if base[4] > 10 else 25, 2, 'stirfry')


# ======================================================================== DINNER: curries

CURRY_PROT = [('chicken', 'Chicken', 'chicken', 130, 'Cut the chicken into bite-size pieces.', 'Add the chicken and cook for 5 minutes, stirring, until sealed all over.', 15),
              ('thigh', 'Chicken Thigh', 'chicken', 130, 'Cut the chicken thighs into bite-size pieces.', 'Add the chicken and cook for 5 minutes, stirring, until sealed all over.', 18),
              ('chickpeas', 'Chickpea', 'chickpeas', 130, '', 'Add the chickpeas.', 12), ('red_lentils', 'Red Lentil', 'lentils', 60, 'Rinse the lentils.', 'Add the lentils and 150 ml water per serving.', 20),
              ('shrimp', 'Shrimp', 'shrimp', 120, '', '', 4), ('cod', 'Fish', 'fish', 140, 'Cut the cod into large chunks.', '', 6),
              ('tofu', 'Tofu', 'tofu', 140, 'Cut the tofu into 2 cm cubes.', 'Add the tofu.', 10), ('turkey_mince', 'Turkey Keema', 'turkey', 120, '', 'Add the turkey and cook for 6 minutes, breaking it up, until browned.', 12)]
CURRY_VEG = [('spinach', 'Spinach', 50, 2), ('cauliflower', 'Cauliflower', 80, 15), ('sweet_potato', 'Sweet Potato', 90, 18), ('peas', 'Peas', 50, 4),
             ('zucchini', 'Zucchini', 80, 8), ('squash', 'Butternut Squash', 90, 18), ('green_beans', 'Green Beans', 70, 8), ('eggplant', 'Eggplant', 80, 15),
             ('mushrooms', 'Mushrooms', 70, 8), ('red_pepper', 'Pepper', 70, 8), ('potato', 'Potato', 100, 20), ('kale', 'Kale', 40, 5)]
CURRY_BASE = [('Coconut', [I('coconut_milk', 80, 'ml'), I('canned_tom', 50)], 'Pour in the coconut milk and chopped tomatoes'),
              ('Tomato', [I('canned_tom', 130), I('greek', 20)], 'Pour in the chopped tomatoes and 50 ml water per serving'),
              ('Creamy Korma-Style', [I('greek', 50), I('almond_flour', 10), I('coconut_milk', 40, 'ml')], 'Stir in the coconut milk, ground almonds and 50 ml water per serving')]


def curry(pr, veg, base, side, serves: int) -> Recipe | None:
    key, ptitle, pword, grams, prep, add, pmin = pr
    bname, bitems, bstep = base
    if key == 'red_lentils' and bname == 'Creamy Korma-Style':
        return None
    items = [I(key, grams), I('oil', 1, 'tsp'), I('onion', 50, 'g', 'finely chopped'), I('garlic', 1, 'pc', 'crushed'), I('ginger', 1, 'tsp'),
             I('curry', 1, 'tsp'), I('turmeric', 0.25, 'tsp'), I('cumin', 0.25, 'tsp')] + bitems + [I(veg[0], veg[2]), I('cilantro', 3), I(side[0], 70)] + SEASON
    steps = [side[1]]
    if prep:
        steps.append(prep)
    steps.append('Heat the oil in a large pan over medium heat and cook the onion for 8 minutes until soft and golden. Add the garlic, ginger, curry powder, turmeric and cumin and stir for 1 minute.')
    if add:
        steps.append(add)
    simmer = max(veg[3], pmin if key in ('chickpeas', 'red_lentils', 'tofu', 'chicken', 'thigh', 'turkey_mince') else 0, 10)
    if bname == 'Creamy Korma-Style':
        steps.append(f'{bstep}, add the {veg[1].lower()}, and simmer over low heat for {simmer} minutes, stirring now and then.')
        steps.append('Take the pan off the heat and stir in the yogurt (off the heat so it does not split).')
    else:
        steps.append(f'{bstep}, add the {veg[1].lower()}, and simmer for {simmer} minutes, stirring now and then.' + (' Stir in the yogurt at the end.' if bname == 'Tomato' else ''))
    if key in ('shrimp', 'cod'):
        steps.append(f'Add the {pword} and simmer gently for {pmin} minutes more until just cooked.')
    if key in ('chicken', 'thigh'):
        steps.append('Check the chicken is cooked through with no pink inside (74°C).')
    steps.append(f'Season with salt, scatter with coriander and serve with the {side[2]}.')
    title = f'{ptitle} and {veg[1]} {bname} Curry with {side[3]}'
    return Recipe(title, 'dinner', serves, merge(items), steps, simmer + 25, 2, 'curry')


CURRY_SIDES = [('rice', 'Cook the rice: rinse it, put it in a pan with double its volume of water, bring to a boil, then cover and cook over low heat for 15 minutes. Leave covered off the heat for 5 minutes.', 'rice', 'Rice'),
               ('brown_rice', 'Cook the brown rice in a large pan of boiling salted water for 30 minutes until tender, then drain.', 'brown rice', 'Brown Rice'),
               ('quinoa', 'Rinse the quinoa, put it in a pan with double its volume of water, bring to a boil, then cover and simmer for 15 minutes.', 'quinoa', 'Quinoa')]


# ======================================================================== DINNER: chilli, stews, bakes

def chilli_family() -> list[Recipe]:
    out = []
    prots = [('beef_mince', 'Beef', 110), ('turkey_mince', 'Turkey', 110), ('chicken', 'Chicken', 110), ('none', 'Three-Bean', 0), ('sweet_potato', 'Sweet Potato and Bean', 120)]
    beans = [('kidney_beans', 'Kidney Bean'), ('black_beans', 'Black Bean'), ('both', 'Mixed Bean')]
    tops = [('cheddar', 15, 'grated cheddar'), ('greek', 30, 'a spoon of Greek yogurt'), ('avocado', 40, 'sliced avocado'), ('sour_cream', 20, 'a spoon of sour cream')]
    sides = [('rice', 70, 'rice', 'Rice'), ('brown_rice', 70, 'brown rice', 'Brown Rice'), ('potato', 250, 'a baked potato', 'Baked Potato'), ('tortilla', 1, 'warm tortillas', 'Tortillas')]
    for (pk, pt, pg), (bk, bt), (tk, tg, tw), (sk, sg, sw, st) in itertools.product(prots, beans, tops, sides):
        if pk in ('none', 'sweet_potato') and bt == 'Mixed Bean' and pk == 'none':
            pass
        items = []
        if pg:
            items.append(I(pk, pg, 'g', 'peeled and cubed' if pk == 'sweet_potato' else ''))
        if bk == 'both':
            items += [I('kidney_beans', 60), I('black_beans', 60)]
        else:
            items.append(I(bk, 120 if pk not in ('none',) else 180))
        if pk == 'none':
            items.append(I('chickpeas', 60))
        items += [I('olive_oil', 1, 'tsp'), I('onion', 50, 'g', 'chopped'), I('red_pepper', 50, 'g', 'chopped'), I('garlic', 1, 'pc', 'crushed'),
                  I('chili_powder', 1, 'tsp'), I('cumin', 0.5, 'tsp'), I('smoked_paprika', 0.5, 'tsp'), I('canned_tom', 130), I('tom_paste', 1, 'tsp'),
                  I(tk, tg), I(sk, sg, 'pc' if sk == 'tortilla' else 'g')] + SEASON
        steps = []
        if sk == 'potato':
            steps.append('Heat the oven to 200°C (180°C fan). Prick the potatoes and bake at 200°C for 60 minutes until soft inside.')
        elif sk in ('rice', 'brown_rice'):
            steps.append(STIR_BASE[0][3] if sk == 'rice' else STIR_BASE[1][3])
        steps.append('Heat the olive oil in a large pan over medium heat and cook the onion and pepper for 7 minutes until soft. Add the garlic, chilli powder, cumin and smoked paprika and stir for 1 minute.')
        if pk in ('beef_mince', 'turkey_mince'):
            steps.append(f'Turn the heat up to high, add the {pt.lower()} and cook for 6 minutes, breaking it up, until browned.')
        elif pk == 'chicken':
            steps.append('Cut the chicken into small pieces, add it and cook over medium-high heat for 5 minutes until sealed.')
        elif pk == 'sweet_potato':
            steps.append('Add the sweet potato cubes and stir to coat in the spices.')
        bean_words = 'kidney beans and black beans' if bk == 'both' else short(bk).split('(')[0].replace('cooked ', '').strip()
        steps.append(f'Add the chopped tomatoes, tomato paste, {bean_words}' + (' and chickpeas' if pk == 'none' else '') +
                     ' and 50 ml water per serving. Bring to a boil, then cover and simmer over low heat for 25 minutes, stirring now and then, until thick.')
        steps.append(f'Season to taste and serve with {sw}, topped with {tw}.')
        if sk == 'tortilla':
            steps.insert(-1, 'Warm the tortillas in a dry pan over medium heat for 30 seconds each side.')
        top_t = tw.replace("a spoon of ", "").replace("grated ", "").replace("sliced ", "").title()
        name = f'{bt} and Chickpea Chilli' if pk == 'none' else f'Sweet Potato and {bt} Chilli' if pk == 'sweet_potato' else f'{pt} and {bt} Chilli'
        out.append(Recipe(f'{name} with {st} and {top_t}',
                          'dinner', 4, merge(items), steps, 75 if sk == 'potato' else 45, 2, 'chilli'))
    return out


def stew_family() -> list[Recipe]:
    out = []
    bases = [
        ('Beef and Vegetable Stew', [I('steak', 130, 'g', 'cut into 3 cm cubes'), I('flour', 1, 'tsp')], 'Toss the beef in the flour, salt and pepper. Heat the oil in a large casserole over high heat and brown the beef in batches for 5 minutes. Set aside.', 90),
        ('Chicken and Vegetable Casserole', [I('thigh', 140, 'g', 'cut into chunks')], 'Heat the oil in a large casserole over medium-high heat and brown the chicken for 5 minutes. Set aside.', 35),
        ('Lentil and Vegetable Stew', [I('lentils', 150)], '', 25),
        ('Chickpea and Vegetable Stew', [I('chickpeas', 150)], '', 25),
        ('Pork and Vegetable Casserole', [I('pork_tender', 130, 'g', 'cut into chunks')], 'Heat the oil in a large casserole over medium-high heat and brown the pork for 5 minutes. Set aside.', 35),
        ('Turkey and Vegetable Stew', [I('turkey', 130, 'g', 'cut into chunks')], 'Heat the oil in a large casserole over medium-high heat and brown the turkey for 5 minutes. Set aside.', 30),
    ]
    vegsets = [('carrot', 'celery', 'potato'), ('carrot', 'leek', 'potato'), ('squash', 'carrot', 'kale'), ('sweet_potato', 'red_pepper', 'spinach'),
               ('carrot', 'mushrooms', 'potato'), ('leek', 'mushrooms', 'kale'), ('carrot', 'celery', 'peas'), ('squash', 'leek', 'spinach'),
               ('potato', 'green_beans', 'carrot'), ('sweet_potato', 'carrot', 'kale')]
    herbs = [('Thyme', 'thyme'), ('Rosemary', 'rosemary'), ('Smoky Paprika', 'smoked_paprika'), ('Herb', 'oregano')]
    for (name, pitems, brown, mins), vs, (ht, hk) in itertools.product(bases, vegsets, herbs):
        vnames = [short(v) for v in vs]
        items = pitems + [I('oil', 1, 'tsp'), I('onion', 50, 'g', 'chopped'), I('garlic', 1, 'pc', 'crushed'), I('tom_paste', 1, 'tsp'), I(hk, 0.5, 'tsp')] + \
                [I(v, 80 if v in ('potato', 'sweet_potato', 'squash') else 50) for v in vs] + [I('stock_chicken' if 'Chicken' in name or 'Turkey' in name else 'stock_veg', 250, 'ml')] + SEASON
        steps = []
        if brown:
            steps.append(brown)
        steps.append('Add the onion (and a little more oil if needed) and cook over medium heat for 6 minutes until soft. Stir in the garlic, tomato paste and ' + short(hk) + ' for 1 minute.')
        quick = [v for v in vs if v in ('spinach', 'kale', 'peas')]
        slow = [v for v in vs if v not in quick]
        steps.append(f'Add the {join([short(v) for v in slow])}, cut into chunks, ' + ('return the meat, ' if brown else 'the ' + pitems[0].key.replace('_', ' ') + ', ') +
                     'and pour in the stock. Bring to a boil, then cover and simmer over low heat for ' + f'{mins} minutes, until everything is tender.')
        if quick:
            steps.append(f'Stir in the {join([short(v) for v in quick])} and cook for 3 minutes more.')
        steps.append('Season to taste and serve in warm bowls.')
        title = f'{ht} {name} with {join([short(v).title() for v in vs])}'
        out.append(Recipe(title, 'dinner', 4, merge(items), steps, mins + 20, 2, 'stew'))
    return out


# ======================================================================== LUNCH: bowls, salads, wraps, sandwiches, quesadillas, jacket potatoes

BOWL_PROT = [('chicken', 'Chicken', 120, 'Season the chicken and cook in a hot pan with a little oil over medium-high heat for 6 minutes each side until cooked through (74°C inside). Slice.', 12),
             ('salmon', 'Salmon', 120, 'Season the salmon and cook in a hot pan with a little oil over medium-high heat for 4 minutes skin side down, then 3 minutes on the other side. Flake into chunks.', 7),
             ('shrimp', 'Shrimp', 110, 'Cook the shrimp in a hot pan with a little oil over medium-high heat for 2 minutes each side until pink.', 4),
             ('tofu', 'Crispy Tofu', 130, 'Cut the tofu into cubes and fry with a little oil over medium-high heat for 8 minutes, turning, until golden.', 8),
             ('chickpeas', 'Spiced Chickpea', 120, 'Fry the chickpeas with a little oil, a pinch of cumin and paprika over medium-high heat for 5 minutes until crisp at the edges.', 5),
             ('black_beans', 'Black Bean', 120, 'Warm the black beans with a pinch of cumin in a small pan over low heat for 3 minutes.', 3),
             ('egg', 'Boiled Egg', 2, 'Boil the eggs for 8 minutes, cool them in cold water, then peel and halve.', 8),
             ('tuna_can', 'Tuna', 80, '', 0), ('steak', 'Steak', 110, 'Sear the steak in a very hot pan over high heat for 3 minutes each side, rest it for 5 minutes, then slice thinly.', 11),
             ('turkey_mince', 'Turkey', 100, 'Brown the turkey in a little oil over high heat for 6 minutes, breaking it up, with a pinch of cumin.', 6),
             ('tempeh', 'Tempeh', 100, 'Slice the tempeh and fry with a little oil over medium heat for 4 minutes each side until golden.', 8),
             ('smoked_salmon', 'Smoked Salmon', 60, '', 0)]
GRAINS = [('rice', 'Rice', 60, 'Cook the rice: rinse it, put it in a pan with double its volume of water, bring to a boil, then cover and cook over low heat for 15 minutes. Leave covered off the heat for 5 minutes.', 20),
          ('brown_rice', 'Brown Rice', 60, 'Cook the brown rice in a large pan of boiling salted water for 30 minutes until tender, then drain.', 30),
          ('quinoa', 'Quinoa', 60, 'Rinse the quinoa, put it in a pan with double its volume of water, bring to a boil, then cover and simmer for 15 minutes. Fluff with a fork.', 15),
          ('couscous', 'Couscous', 60, 'Put the couscous in a bowl, pour over the same volume of just-boiled water from the kettle, cover and leave for 5 minutes. Fluff with a fork.', 5),
          ('bulgur', 'Bulgur', 60, 'Simmer the bulgur in double its volume of water, covered, for 12 minutes until tender.', 12)]
TOPS = [('cucumber', 'Cucumber', 60, 'diced cucumber'), ('cherry_tom', 'Cherry Tomatoes', 60, 'halved cherry tomatoes'), ('avocado', 'Avocado', 50, 'sliced avocado'),
        ('red_pepper', 'Pepper', 50, 'sliced pepper'), ('carrot', 'Carrot', 50, 'grated carrot'), ('corn', 'Sweetcorn', 50, 'sweetcorn (thawed)'),
        ('red_onion', 'Red Onion', 20, 'thinly sliced red onion'), ('edamame', 'Edamame', 50, 'edamame (thawed)'), ('baby_spinach', 'Spinach', 30, 'baby spinach'),
        ('red_cabbage', 'Red Cabbage', 40, 'shredded red cabbage'), ('beet', 'Beetroot', 50, 'grated raw beetroot'), ('mango', 'Mango', 50, 'diced mango'),
        ('roast_pepper', 'Roasted Peppers', 40, 'sliced roasted peppers'), ('arugula', 'Rocket', 20, 'rocket')]
DRESSINGS = [('Lemon Tahini', [I('tahini', 1, 'tbsp'), I('lemon_juice', 2, 'tsp'), I('garlic', 0.25, 'pc')], 'Whisk the tahini, lemon juice, garlic and 1 tbsp water until smooth.'),
             ('Honey Mustard', [I('olive_oil', 2, 'tsp'), I('mustard', 1, 'tsp'), I('honey', 1, 'tsp'), I('vinegar', 1, 'tsp')], 'Whisk the olive oil, mustard, honey and vinegar.'),
             ('Greek Yogurt Herb', [I('greek', 40), I('dill', 2), I('lemon_juice', 1, 'tsp')], 'Mix the yogurt, dill and lemon juice with a pinch of salt.'),
             ('Sesame Soy', [I('soy', 2, 'tsp'), I('sesame_oil', 1, 'tsp'), I('lime_juice', 1, 'tsp'), I('honey', 0.5, 'tsp'), I('sesame', 0.5, 'tsp')], 'Whisk the soy sauce, sesame oil, lime juice and honey. Sprinkle with sesame seeds at the end.'),
             ('Chili Lime', [I('olive_oil', 2, 'tsp'), I('lime_juice', 2, 'tsp'), I('chili_powder', 0.25, 'tsp'), I('honey', 0.5, 'tsp')], 'Whisk the olive oil, lime juice, chilli powder and honey.'),
             ('Balsamic', [I('olive_oil', 2, 'tsp'), I('balsamic', 2, 'tsp')], 'Whisk the olive oil and balsamic vinegar with a pinch of salt.'),
             ('Peanut Lime', [I('pb', 1, 'tbsp'), I('lime_juice', 2, 'tsp'), I('soy', 1, 'tsp')], 'Whisk the peanut butter, lime juice, soy sauce and 1 tbsp warm water until smooth.'),
             ('Pesto', [I('pesto', 1, 'tbsp'), I('lemon_juice', 1, 'tsp')], 'Loosen the pesto with the lemon juice and 1 tsp water.')]


def bowl(pr, grain, tops, dres, serves) -> Recipe:
    pk, pt, pg, pstep, pmin = pr
    items = [I(pk, pg, 'pc' if pk == 'egg' else 'g'), I(grain[0], grain[2])] + [I(t[0], t[2]) for t in tops] + dres[1] + SEASON
    if pstep and 'oil' in pstep:
        items.append(I('oil', 1, 'tsp'))
    if pk in ('chickpeas', 'black_beans', 'turkey_mince'):
        items.append(I('cumin', 0.25, 'tsp'))
    steps = [grain[3]]
    if pstep:
        steps.append(pstep)
    steps.append(dres[2])
    steps.append(f'Divide the {grain[1].lower()} between bowls and arrange the {pt.lower().replace("crispy ", "").replace("spiced ", "")} and the {join([t[3] for t in tops])} on top.')
    steps.append(f'Drizzle with the {dres[0].lower()} dressing and serve.')
    title = f'{pt} {grain[1]} Bowl with {join([t[1] for t in tops])} and {dres[0]} Dressing'
    return Recipe(title, 'lunch', serves, merge(items), steps, max(grain[4], pmin) + 10, 1, 'bowl')


GREENS = [('romaine', 'Romaine', 60), ('baby_spinach', 'Spinach', 50), ('arugula', 'Rocket', 40), ('lettuce', 'Leafy Green', 60), ('kale', 'Kale', 50), ('watercress', 'Watercress', 40)]
CRUNCH = [('feta', 'Feta', 20), ('parmesan', 'Parmesan', 10), ('goat_cheese', 'Goat Cheese', 20), ('walnuts', 'Walnuts', 10), ('almonds', 'Almonds', 10),
          ('pumpkin_seeds', 'Pumpkin Seeds', 10), ('sunflower', 'Sunflower Seeds', 10), ('mozzarella', 'Mozzarella', 30), ('pecans', 'Pecans', 10)]


def salad(pr, green, tops, crunch, dres, serves) -> Recipe:
    pk, pt, pg, pstep, pmin = pr
    items = [I(pk, pg, 'pc' if pk == 'egg' else 'g'), I(green[0], green[2])] + [I(t[0], t[2]) for t in tops] + [I(crunch[0], crunch[2])] + dres[1] + SEASON
    if pstep and 'oil' in pstep:
        items.append(I('oil', 1, 'tsp'))
    if pk in ('chickpeas', 'black_beans', 'turkey_mince'):
        items.append(I('cumin', 0.25, 'tsp'))
    steps = []
    if pstep:
        steps.append(pstep)
    steps.append(dres[2])
    massage = ' Massage the kale with a little of the dressing for 1 minute to soften it.' if green[0] == 'kale' else ''
    steps.append(f'Put the {F[green[0]].name} in a large bowl.{massage} Add the {join([t[3] for t in tops])} and toss with most of the dressing.')
    steps.append(f'Top with the {pt.lower().replace("crispy ", "").replace("spiced ", "")} and {F[crunch[0]].name}, drizzle with the rest of the dressing and serve.')
    title = f'{pt} Salad with {green[1]}, {join([t[1] for t in tops])}, {crunch[1]} and {dres[0]} Dressing'
    return Recipe(title, 'lunch', serves, merge(items), steps, pmin + 10, 1, 'salad')


WRAP_FILL = [('chicken', 'Chicken', 100, 'Season the chicken and cook in a hot pan with a little oil over medium-high heat for 6 minutes each side until cooked through (74°C inside). Slice.'),
             ('shrimp', 'Shrimp', 90, 'Cook the shrimp in a hot pan with a little oil over medium-high heat for 2 minutes each side until pink.'),
             ('deli_turkey', 'Turkey', 60, ''), ('ham', 'Ham', 60, ''), ('tuna_can', 'Tuna', 80, ''), ('smoked_salmon', 'Smoked Salmon', 50, ''),
             ('egg', 'Egg', 2, 'Scramble the eggs in a non-stick pan over medium-low heat for 3 minutes, stirring gently, until just set.'),
             ('falafel', None, 0, ''), ('black_beans', 'Black Bean', 100, 'Warm the black beans with a pinch of cumin over low heat for 3 minutes, lightly crushing some.'),
             ('tofu', 'Tofu', 100, 'Fry the tofu strips with a little oil over medium-high heat for 6 minutes until golden.'),
             ('chickpeas', 'Chickpea', 100, 'Roughly mash the chickpeas with a fork.'), ('steak', 'Steak', 90, 'Sear the steak over high heat for 3 minutes each side, rest it for 5 minutes, then slice thinly.')]
WRAP_FILL = [w for w in WRAP_FILL if w[1]]
WRAP_SAUCE = [('hummus', 'Hummus', 1.5, 'tbsp'), ('greek', 'Garlic Yogurt', 30, 'g'), ('avocado', 'Smashed Avocado', 50, 'g'), ('salsa', 'Salsa', 2, 'tbsp'),
              ('pesto', 'Pesto', 1, 'tbsp'), ('cream_cheese', 'Cream Cheese', 20, 'g'), ('mayo', 'Light Mayo', 1, 'tbsp')]
WRAP_VEG = [('lettuce', 'Lettuce', 20, 'lettuce'), ('tomato', 'Tomato', 40, 'sliced tomato'), ('cucumber', 'Cucumber', 30, 'cucumber strips'), ('red_pepper', 'Pepper', 30, 'pepper strips'),
            ('baby_spinach', 'Spinach', 20, 'baby spinach'), ('carrot', 'Carrot', 30, 'grated carrot'), ('red_onion', 'Red Onion', 15, 'thinly sliced red onion'),
            ('arugula', 'Rocket', 15, 'rocket'), ('corn', 'Sweetcorn', 30, 'sweetcorn'), ('red_cabbage', 'Red Cabbage', 25, 'shredded red cabbage')]


def wrap(fill, sauce, vegs, tort, serves) -> Recipe:
    fk, ft, fg, fstep = fill
    sk, st, sq, su = sauce
    items = [I(tort, 1, 'pc'), I(fk, fg, 'pc' if fk == 'egg' else 'g'), I(sk, sq, su)] + [I(v[0], v[2]) for v in vegs] + SEASON
    if sk == 'greek':
        items.append(I('garlic', 0.25, 'pc', 'crushed'))
    if fstep and 'oil' in fstep:
        items.append(I('oil', 1, 'tsp'))
    if fk == 'black_beans':
        items.append(I('cumin', 0.25, 'tsp'))
    steps = []
    if fstep:
        steps.append(fstep)
    if sk == 'greek':
        steps.append('Mix the yogurt with the crushed garlic and a pinch of salt.')
    if sk == 'avocado':
        steps.append('Mash the avocado with a pinch of salt and a squeeze of lemon if you like.')
    steps.append('Warm the tortilla in a dry frying pan over medium heat for 30 seconds each side.')
    sw = {'greek': 'garlic yogurt', 'avocado': 'smashed avocado', 'mayo': 'mayonnaise'}.get(sk, short(sk))
    steps.append(f'Spread the {sw} down the middle of the tortilla. Add the {join([v[3] for v in vegs])} and the {ft.lower()}.')
    steps.append('Fold in the sides, roll up tightly and cut in half.')
    tw = 'Whole-Wheat ' if tort == 'ww_tortilla' else ''
    title = f'{ft} {tw}Wrap with {st}, {join([v[1] for v in vegs])}'
    return Recipe(title, 'lunch', serves, merge(items), steps, 15 if fstep else 8, 1, 'wrap')


SANDWICH = [('Turkey and Cheddar', [I('deli_turkey', 60), I('cheddar', 20)], 'turkey and cheddar'),
            ('Chicken Pesto', [I('chicken', 90), I('pesto', 2, 'tsp')], 'sliced cooked chicken (cook it in a hot pan over medium-high heat for 6 minutes each side until 74°C inside) with the pesto'),
            ('Tuna Sweetcorn', [I('tuna_can', 70), I('mayo', 2, 'tsp'), I('corn', 25)], 'tuna mixed with the mayonnaise and sweetcorn'),
            ('Egg Mayo', [I('egg', 2, 'pc'), I('mayo', 2, 'tsp'), I('chives', 2)], 'eggs (boiled for 9 minutes, cooled, peeled and chopped) mixed with the mayonnaise and chives'),
            ('Ham and Swiss-Style', [I('ham', 60), I('mozzarella', 25)], 'ham and cheese'),
            ('Smoked Salmon Cream Cheese', [I('smoked_salmon', 50), I('cream_cheese', 20), I('dill', 1)], 'cream cheese, smoked salmon and dill'),
            ('Mozzarella Tomato Basil', [I('mozzarella', 50), I('basil', 2)], 'mozzarella and basil'),
            ('Hummus Roasted Pepper', [I('hummus', 2, 'tbsp'), I('roast_pepper', 40)], 'hummus and roasted peppers'),
            ('Chicken Avocado', [I('chicken', 80), I('avocado', 40)], 'sliced cooked chicken (cook it in a hot pan over medium-high heat for 6 minutes each side until 74°C inside) and sliced avocado'),
            ('Peanut Butter Banana', [I('pb', 1, 'tbsp'), I('banana', 1, 'pc')], 'peanut butter and sliced banana'),
            ('Cottage Cheese Cucumber', [I('cottage', 70), I('chives', 2)], 'cottage cheese and chives'),
            ('Steak and Rocket', [I('steak', 80), I('mustard', 1, 'tsp')], 'thinly sliced steak (seared over high heat for 3 minutes each side and rested 5 minutes) and mustard')]
BREADS = [('ww_bread', 'Whole-Wheat'), ('sourdough', 'Sourdough'), ('rye', 'Rye'), ('pita', 'Pita')]
SAND_VEG = [('lettuce', 'Lettuce', 15, 'lettuce'), ('tomato', 'Tomato', 40, 'sliced tomato'), ('cucumber', 'Cucumber', 30, 'sliced cucumber'),
            ('arugula', 'Rocket', 10, 'rocket'), ('red_onion', 'Red Onion', 10, 'red onion'), ('baby_spinach', 'Spinach', 15, 'spinach')]


def sandwich(fill, bread, vegs, toasted, serves) -> Recipe | None:
    name, fitems, fword = fill
    if name == 'Peanut Butter Banana' and vegs:
        return None
    if name == 'Mozzarella Tomato Basil' and 'tomato' not in [v[0] for v in vegs]:
        return None
    items = [I(bread[0], 1 if bread[0] == 'pita' else 2, 'pc')] + fitems + [I(v[0], v[2]) for v in vegs] + ([I('butter', 4)] if toasted else []) + SEASON
    steps = []
    if bread[0] == 'pita':
        steps.append('Warm the pita in a dry pan over medium heat for 1 minute each side, then cut it open into a pocket.')
    if toasted:
        steps.append(f'Fill the bread with the {fword}' + (f', {join([v[3] for v in vegs])}' if vegs else '') + '.')
        steps.append('Butter the outside and cook in a frying pan over medium heat for 3 minutes each side, pressing down, until golden and the filling is hot.')
        title = f'Toasted {name} {bread[1]} Sandwich' + (f' with {join([v[1] for v in vegs])}' if vegs else '')
    else:
        steps.append(f'Fill the bread with the {fword}' + (f' and the {join([v[3] for v in vegs])}' if vegs else '') + '. Season, close and cut in half.')
        title = f'{name} {bread[1]} Sandwich' + (f' with {join([v[1] for v in vegs])}' if vegs else '')
    if bread[0] == 'pita':
        title = title.replace('Pita Sandwich', 'Pita Pocket')
    return Recipe(title, 'lunch', serves, merge(items), steps, 10 if not toasted else 15, 1, 'sandwich')


def quesadilla(fills, cheese, salsa, serves) -> Recipe:
    items = [I('tortilla', 1, 'pc'), I(cheese[0], 30)] + [I(f[0], f[2]) for f in fills] + ([I('salsa', 2, 'tbsp')] if salsa else []) + [I('oil', 0.5, 'tsp')]
    cooked = [f for f in fills if f[3]]
    steps = []
    for f in cooked:
        steps.append(f[3])
    steps.append(f'Scatter half the tortilla with the {cheese[1].lower()} and the {join([f[4] for f in fills])}. Fold it over.')
    steps.append('Brush a frying pan with the oil and cook the quesadilla over medium heat for 3 minutes each side, until golden and the cheese has melted.')
    steps.append('Cut into wedges and serve' + (' with the salsa.' if salsa else '.'))
    title = f'{join([f[1] for f in fills])} Quesadilla with {cheese[1]}' + (' and Salsa' if salsa else '')
    return Recipe(title, 'lunch', serves, merge(items), steps, 15 if cooked else 10, 1, 'quesadilla')


Q_FILL = [('chicken', 'Chicken', 70, 'Cook the chicken strips in a hot pan with a little oil over medium-high heat for 6 minutes until cooked through.', 'chicken'),
          ('black_beans', 'Black Bean', 60, '', 'black beans'), ('red_pepper', 'Pepper', 40, '', 'sliced pepper'), ('corn', 'Sweetcorn', 30, '', 'sweetcorn'),
          ('baby_spinach', 'Spinach', 25, '', 'spinach'), ('mushrooms', 'Mushroom', 40, 'Fry the sliced mushrooms over medium-high heat for 5 minutes until golden.', 'mushrooms'),
          ('spring_onion', 'Spring Onion', 10, '', 'sliced spring onions'), ('shrimp', 'Shrimp', 60, 'Cook the shrimp over medium-high heat for 2 minutes each side until pink.', 'shrimp'),
          ('sweet_potato', 'Sweet Potato', 60, 'Grate the sweet potato and cook it in a little oil over medium heat for 5 minutes until soft.', 'sweet potato'),
          ('ham', 'Ham', 30, '', 'chopped ham'), ('zucchini', 'Zucchini', 40, 'Grate the zucchini and squeeze out the water.', 'zucchini'), ('kidney_beans', 'Kidney Bean', 60, '', 'kidney beans')]
Q_CHEESE = [('cheddar', 'Cheddar'), ('mozzarella', 'Mozzarella'), ('feta', 'Feta')]

JACKET_TOP = [('Tuna Sweetcorn', [I('tuna_can', 70), I('corn', 30), I('mayo', 2, 'tsp')]), ('Baked Beans and Cheddar', [I('baked_beans', 130), I('cheddar', 20)]),
              ('Cottage Cheese and Chives', [I('cottage', 100), I('chives', 2)]), ('Chilli Bean', [I('kidney_beans', 100), I('salsa', 2, 'tbsp'), I('cheddar', 15)]),
              ('Broccoli and Cheddar', [I('broccoli', 70), I('cheddar', 25)]), ('Greek Yogurt Chicken', [I('chicken', 80), I('greek', 40), I('chives', 2)]),
              ('Smoked Salmon and Cream Cheese', [I('smoked_salmon', 50), I('cream_cheese', 25), I('dill', 1)]), ('Black Bean and Avocado', [I('black_beans', 90), I('avocado', 50), I('lime_juice', 1, 'tsp')]),
              ('Spinach and Feta', [I('spinach', 50), I('feta', 25)]), ('Mushroom and Garlic', [I('mushrooms', 80), I('garlic', 0.5, 'pc'), I('butter', 5), I('greek', 30)]),
              ('Egg and Spring Onion', [I('egg', 2, 'pc'), I('spring_onion', 10), I('mayo', 1, 'tsp')]), ('Hummus and Roasted Pepper', [I('hummus', 2, 'tbsp'), I('roast_pepper', 50)])]


def jacket(top, sweet, side, serves) -> Recipe:
    name, titems = top
    pk = 'sweet_potato' if sweet else 'potato'
    items = [I(pk, 250), I('olive_oil', 0.5, 'tsp')] + titems + ([I(side[0], side[2])] if side else []) + SEASON
    bake = 50 if sweet else 60
    steps = ['Heat the oven to 200°C (180°C fan).', f'Prick the {"sweet " if sweet else ""}potato all over with a fork, rub with the olive oil and salt, and bake at 200°C for {bake} minutes until soft inside.']
    keys = [i.key for i in titems]
    if 'chicken' in keys:
        steps.append('Cook the chicken in a hot pan over medium-high heat for 6 minutes each side until cooked through (74°C inside), then chop it and mix with the yogurt and chives.')
    if 'broccoli' in keys:
        steps.append('Boil the broccoli florets for 4 minutes, drain and chop small.')
    if 'baked_beans' in keys:
        steps.append('Warm the baked beans in a small pan over low heat for 4 minutes, stirring.')
    if 'spinach' in keys:
        steps.append('Wilt the spinach in a pan over medium heat for 2 minutes, then squeeze out the water.')
    if 'mushrooms' in keys:
        steps.append('Fry the sliced mushrooms and garlic in the butter over medium-high heat for 6 minutes until golden.')
    if 'egg' in keys:
        steps.append('Boil the eggs for 9 minutes, cool, peel and chop. Mix with the mayonnaise and spring onions.')
    if 'kidney_beans' in keys:
        steps.append('Warm the kidney beans with the salsa in a small pan over low heat for 4 minutes.')
    steps.append('Split the potato open, fluff the inside with a fork, season, and pile on the topping.' + (f' Serve with the {side[3]}.' if side else ''))
    title = f'{"Sweet Potato" if sweet else "Jacket Potato"} with {name}' + (f' and {side[1]}' if side else '')
    return Recipe(title, 'lunch', serves, merge(items), steps, bake + 10, 1, 'jacket')


JACKET_SIDE = [None, ('arugula', 'Rocket Salad', 30, 'rocket'), ('lettuce', 'Side Salad', 40, 'side salad'), ('cucumber', 'Cucumber Salad', 60, 'sliced cucumber')]


# ======================================================================== STARTERS: soups and side salads

SOUP = [('tomato', 'Tomato', [I('canned_tom', 200), I('tom_paste', 1, 'tsp')], 20), ('carrot', 'Carrot', [I('carrot', 180)], 25), ('squash', 'Butternut Squash', [I('squash', 200)], 25),
        ('peas', 'Pea', [I('peas', 150)], 8), ('broccoli', 'Broccoli', [I('broccoli', 160), I('potato', 50)], 12), ('cauliflower', 'Cauliflower', [I('cauliflower', 180)], 18),
        ('leek', 'Leek and Potato', [I('leek', 100), I('potato', 120)], 20), ('mushrooms', 'Mushroom', [I('mushrooms', 180)], 15),
        ('sweet_potato', 'Sweet Potato', [I('sweet_potato', 180)], 20), ('red_lentils', 'Red Lentil', [I('red_lentils', 50), I('carrot', 60)], 20),
        ('roast_pepper', 'Roasted Red Pepper', [I('roast_pepper', 150), I('canned_tom', 60)], 15), ('spinach', 'Spinach and Potato', [I('spinach', 80), I('potato', 100)], 15),
        ('zucchini', 'Zucchini', [I('zucchini', 200)], 12), ('beet', 'Beetroot', [I('beet', 160), I('potato', 50)], 30), ('celery', 'Celery and Apple', [I('celery', 120), I('apple', 60)], 20),
        ('pumpkin', 'Pumpkin', [I('pumpkin', 180)], 12), ('kale', 'Kale and White Bean', [I('kale', 60), I('chickpeas', 80)], 12), ('corn', 'Sweetcorn', [I('corn', 160), I('potato', 50)], 15)]
SOUP_STYLE = [('', [], ''), ('Spiced', [I('cumin', 0.5, 'tsp'), I('coriander', 0.5, 'tsp')], 'cumin and coriander'), ('Ginger', [I('ginger', 1, 'tsp')], 'ginger'),
              ('Herby', [I('thyme', 0.5, 'tsp')], 'thyme'), ('Smoky', [I('smoked_paprika', 0.5, 'tsp')], 'smoked paprika'), ('Curried', [I('curry', 1, 'tsp')], 'curry powder')]
SOUP_CREAM = [('', None, ''), ('Creamy', I('cream', 20, 'ml'), 'cream'), ('Coconut', I('coconut_milk', 50, 'ml'), 'coconut milk')]
SOUP_TOP = [('', None, ''), ('with Toasted Seeds', I('pumpkin_seeds', 8), 'a sprinkle of toasted pumpkin seeds'), ('with Yogurt Swirl', I('greek', 20), 'a swirl of Greek yogurt'),
            ('with Parmesan', I('parmesan', 8), 'grated parmesan'), ('with Crispy Bacon', I('bacon', 15), 'crumbled crispy bacon'), ('with Feta', I('feta', 15), 'crumbled feta')]


def soup(main, style, cream, top, serves) -> Recipe | None:
    key, name, mitems, mins = main
    if style[0] == 'Curried' and key in ('mushrooms', 'celery', 'tomato') or style[0] == 'Ginger' and key in ('mushrooms', 'leek', 'kale') \
            or cream[0] == 'Coconut' and key in ('mushrooms', 'leek', 'beet', 'celery', 'kale') or key == 'kale' and cream[0]:
        return None
    if top[1] is not None and top[1].key == 'bacon' and style[0] in ('Ginger', 'Curried'):
        return None
    items = [I('olive_oil', 1, 'tsp'), I('onion', 50, 'g', 'chopped'), I('garlic', 1, 'pc', 'crushed')] + mitems + style[1] + \
            [I('stock_veg', 300, 'ml')] + ([cream[1]] if cream[1] else []) + ([top[1]] if top[1] else []) + SEASON
    steps = ['Heat the olive oil in a large saucepan over medium heat and cook the onion for 6 minutes until soft. Add the garlic' + (f' and {style[2]}' if style[2] else '') + ' and stir for 1 minute.']
    vword = join([short(i.key) for i in mitems])
    steps.append(f'Add the {vword} (chopped) and the stock. Bring to a boil, then cover and simmer for {mins} minutes until everything is soft.')
    if key == 'kale':
        steps[-1] = f'Add the chickpeas and stock, bring to a boil and simmer for 8 minutes. Stir in the kale and simmer for 4 minutes more.'
    else:
        steps.append('Blend until smooth with a stick blender (or in batches in a blender, taking care with the hot liquid).'
                     + (f' Stir in the {cream[2]} and warm through over low heat for 2 minutes.' if cream[2] else ''))
    if top[1] is not None and top[1].key == 'bacon':
        steps.append('Fry the bacon over medium-high heat for 5 minutes until crisp, then crumble.')
    if top[1] is not None and top[1].key == 'pumpkin_seeds':
        steps.append('Toast the pumpkin seeds in a dry pan over medium heat for 2 minutes until they pop.')
    steps.append('Season to taste and serve' + (f' topped with {top[2]}.' if top[2] else '.'))
    words = [w for w in (style[0], cream[0]) if w]
    title = ' '.join(words + [name, 'Soup']) + (f' {top[0]}' if top[0] else '')
    return Recipe(title, 'starter', serves, merge(items), steps, mins + 15, 1, 'soup')


SIDE_SALAD_VEG = [('cucumber', 'Cucumber', 50), ('cherry_tom', 'Cherry Tomato', 50), ('red_onion', 'Red Onion', 15), ('red_pepper', 'Pepper', 40), ('carrot', 'Carrot', 40),
                  ('beet', 'Beetroot', 40), ('avocado', 'Avocado', 40), ('corn', 'Sweetcorn', 30), ('red_cabbage', 'Red Cabbage', 30), ('apple', 'Apple', 40),
                  ('pear', 'Pear', 40), ('orange', 'Orange', 50), ('pomegranate', 'Pomegranate', 20), ('celery', 'Celery', 30), ('fig', 'Fig', 40), ('strawberries', 'Strawberry', 40)]


def side_salad(green, vegs, crunch, dres, serves) -> Recipe:
    items = [I(green[0], 35)] + [I(v[0], v[2]) for v in vegs] + ([I(crunch[0], crunch[2])] if crunch else []) + dres[1] + SEASON
    steps = [dres[2], f'Slice or dice the {join([F[v[0]].name for v in vegs])}.',
             f'Toss the {F[green[0]].name} and the {join([F[v[0]].name for v in vegs])} with the dressing' + (f', scatter with the {F[crunch[0]].name}' if crunch else '') + ' and serve straight away.']
    title = f'{join([v[1] for v in vegs])} and {green[1]} Salad' + (f' with {crunch[1]}' if crunch else '') + f' ({dres[0]})'
    return Recipe(title, 'starter', serves, merge(items), steps, 10, 1, 'side_salad')


BRUSCHETTA = [('Tomato Basil', [I('tomato', 60), I('basil', 2), I('olive_oil', 1, 'tsp'), I('garlic', 0.25, 'pc')], 'Chop the tomatoes, mix with the torn basil, olive oil and a pinch of salt'),
              ('Mushroom Thyme', [I('mushrooms', 70), I('butter', 5), I('thyme', 0.25, 'tsp')], 'Fry the sliced mushrooms with the butter and thyme over medium-high heat for 6 minutes until golden'),
              ('Pea and Mint', [I('peas', 60), I('mint', 1), I('ricotta', 20), I('lemon_juice', 1, 'tsp')], 'Boil the peas for 3 minutes, drain and crush with the mint, lemon juice and a pinch of salt'),
              ('Whipped Feta and Honey', [I('feta', 25), I('greek', 20), I('honey', 0.5, 'tsp')], 'Blend the feta with the yogurt until smooth'),
              ('Avocado Chilli', [I('avocado', 50), I('lime_juice', 1, 'tsp'), I('chili_flakes', 0.125, 'tsp')], 'Mash the avocado with the lime juice and a pinch of salt'),
              ('Roasted Pepper and Goat Cheese', [I('roast_pepper', 40), I('goat_cheese', 20)], 'Slice the roasted peppers'),
              ('Smoked Salmon and Dill', [I('smoked_salmon', 30), I('cream_cheese', 15), I('dill', 1)], 'Mix the cream cheese with the dill'),
              ('Ricotta and Fig', [I('ricotta', 30), I('fig', 30), I('honey', 0.5, 'tsp')], 'Slice the figs'),
              ('White Bean and Rosemary', [I('chickpeas', 50), I('rosemary', 0.25, 'tsp'), I('olive_oil', 1, 'tsp'), I('lemon_juice', 1, 'tsp')], 'Mash the chickpeas with the rosemary, olive oil and lemon juice'),
              ('Caprese', [I('mozzarella', 30), I('cherry_tom', 40), I('basil', 2), I('balsamic', 0.5, 'tsp')], 'Slice the mozzarella and halve the tomatoes'),
              ('Spinach and Parmesan', [I('spinach', 50), I('parmesan', 8), I('garlic', 0.25, 'pc')], 'Wilt the spinach with the garlic over medium heat for 2 minutes and squeeze dry'),
              ('Beetroot and Feta', [I('beet', 40), I('feta', 20), I('walnuts', 5)], 'Grate the beetroot')]


def bruschetta(top, bread, serves) -> Recipe:
    name, titems, prep = top
    items = [I(bread[0], 1, 'pc'), I('olive_oil', 0.5, 'tsp')] + titems + SEASON
    steps = [prep + '.', f'Brush the {F[bread[0]].name} with olive oil and toast in a griddle pan or under a hot grill over high heat for 2 minutes each side until golden.',
             'Rub the toast with a cut garlic clove if you like, pile the topping on and serve.']
    return Recipe(f'{name} Bruschetta on {bread[1]}', 'starter', serves, merge(items), steps, 15, 1, 'bruschetta')


# ======================================================================== BREAKFAST

FRUIT = [('banana', 'Banana', 60), ('blueberries', 'Blueberry', 60), ('strawberries', 'Strawberry', 60), ('raspberries', 'Raspberry', 60), ('blackberries', 'Blackberry', 60),
         ('apple', 'Apple', 70), ('pear', 'Pear', 70), ('mango', 'Mango', 70), ('peach', 'Peach', 70), ('cherries', 'Cherry', 60), ('kiwi', 'Kiwi', 60),
         ('pineapple', 'Pineapple', 60), ('plum', 'Plum', 60), ('fig', 'Fig', 50), ('apricot', 'Apricot', 60), ('pomegranate', 'Pomegranate', 30)]
TOPPING = [('walnuts', 'Walnuts', 10, 'g'), ('almonds', 'Almonds', 10, 'g'), ('pecans', 'Pecans', 10, 'g'), ('pb', 'Peanut Butter', 1, 'tbsp'),
           ('almond_butter', 'Almond Butter', 1, 'tbsp'), ('chia', 'Chia', 1, 'tsp'), ('flax', 'Flaxseed', 1, 'tbsp'), ('honey', 'Honey', 1, 'tsp'),
           ('maple', 'Maple', 1, 'tsp'), ('pumpkin_seeds', 'Pumpkin Seeds', 10, 'g'), ('coconut', 'Coconut', 1, 'tbsp'), ('hazelnuts', 'Hazelnuts', 10, 'g'),
           ('cinnamon', 'Cinnamon', 0.5, 'tsp'), ('dark_choc', 'Dark Chocolate', 8, 'g')]
MILKS = [('milk', 'Milk'), ('almond_milk', 'Almond Milk'), ('soy_milk', 'Soy Milk')]


def porridge(style, milk, fr, tops, serves) -> Recipe:
    items = [I('oats', 45), I(milk[0], 180 if style == 'hot' else 120, 'ml')] + [I(f[0], f[2]) for f in fr] + [I(t[0], t[2], t[3]) for t in tops]
    fwords = join([F[f[0]].name for f in fr])
    tw = join([F[t[0]].name for t in tops])
    if style == 'hot':
        items.append(I('salt', 1, 'pinch'))
        steps = [f'Put the oats, {F[milk[0]].name} and a pinch of salt in a saucepan. Bring to a gentle simmer over medium heat, then cook over low heat for 5 minutes, stirring often, until thick and creamy.',
                 'Add a splash more milk if it gets too thick.', f'Spoon into bowls and top with the {fwords} (sliced if large) and the {tw}.']
        title = f'{join([f[1] for f in fr])} Porridge with {join([t[1] for t in tops])}' + ('' if milk[0] == 'milk' else f' ({milk[1]})')
        mins = 10
    elif style == 'overnight':
        items.append(I('greek', 40))
        steps = [f'Mix the oats, {F[milk[0]].name} and yogurt in a jar or bowl.', 'Cover and chill in the fridge overnight (at least 6 hours).',
                 f'In the morning, stir, add a splash of milk if it is too thick, and top with the {fwords} and the {tw}.']
        title = f'{join([f[1] for f in fr])} Overnight Oats with {join([t[1] for t in tops])}' + ('' if milk[0] == 'milk' else f' ({milk[1]})')
        mins = 5
    else:  # baked oats
        items += [I('egg', 0.5, 'pc'), I('baking_powder', 0.25, 'tsp')]
        steps = ['Heat the oven to 180°C (160°C fan).', f'Mix the oats, {F[milk[0]].name}, egg and baking powder. Stir in half the {fwords}.',
                 f'Pour into a small baking dish, scatter over the rest of the fruit and bake at 180°C for 25 minutes until set and golden.', f'Top with the {tw} and serve warm.']
        title = f'{join([f[1] for f in fr])} Baked Oats with {join([t[1] for t in tops])}' + ('' if milk[0] == 'milk' else f' ({milk[1]})')
        mins = 30
    return Recipe(title, 'breakfast', serves, merge(items), steps, mins, 1, 'oats')


def yogurt_bowl(base, fr, crunch, drizzle, serves, meal='breakfast') -> Recipe:
    items = [I(base[0], 170)] + [I(f[0], f[2]) for f in fr] + [I(crunch[0], crunch[2], crunch[3])] + ([I(drizzle[0], drizzle[2], drizzle[3])] if drizzle else [])
    word = 'Parfait' if meal == 'dessert' else 'Yogurt Bowl'
    steps = [f'Spoon the {F[base[0]].name} into a bowl' + (' or glass, layering it with the fruit' if meal == 'dessert' else '') + '.',
             f'Top with the {join([F[f[0]].name for f in fr])} (sliced if large) and the {F[crunch[0]].name}.']
    if drizzle:
        steps.append(f'Finish with the {F[drizzle[0]].name} and serve.')
    title = f'{join([f[1] for f in fr])} {base[1]} {word} with {crunch[1]}' + (f' and {drizzle[1]}' if drizzle else '')
    return Recipe(title, meal, serves, merge(items), steps, 5, 1, 'yogurt')


EGG_FILL = [('spinach', 'Spinach', 30, 'Wilt the spinach in the pan for 1 minute.'), ('mushrooms', 'Mushroom', 50, 'Fry the sliced mushrooms for 4 minutes until golden.'),
            ('tomato', 'Tomato', 50, ''), ('red_pepper', 'Pepper', 40, 'Fry the diced pepper for 3 minutes until soft.'), ('onion', 'Onion', 30, 'Fry the chopped onion for 4 minutes until soft.'),
            ('cheddar', 'Cheddar', 20, ''), ('feta', 'Feta', 20, ''), ('ham', 'Ham', 30, ''), ('smoked_salmon', 'Smoked Salmon', 30, ''), ('zucchini', 'Zucchini', 40, 'Fry the diced zucchini for 3 minutes.'),
            ('kale', 'Kale', 25, 'Cook the shredded kale for 2 minutes until wilted.'), ('chives', 'Chive', 3, ''), ('spring_onion', 'Spring Onion', 10, ''),
            ('goat_cheese', 'Goat Cheese', 20, ''), ('bacon', 'Bacon', 20, 'Fry the chopped bacon for 4 minutes until crisp.'), ('cherry_tom', 'Cherry Tomato', 40, ''),
            ('asparagus', 'Asparagus', 40, 'Cook the chopped asparagus for 3 minutes.'), ('parmesan', 'Parmesan', 8, ''), ('basil', 'Basil', 2, ''), ('avocado', 'Avocado', 40, '')]
EGG_SIDE = [None, ('ww_bread', 'Whole-Wheat Toast', 1), ('sourdough', 'Sourdough Toast', 1), ('rye', 'Rye Toast', 1)]


def eggs(style, fills, side, serves) -> Recipe | None:
    if style == 'frittata' and side:
        return None
    if any(f[0] == 'avocado' for f in fills) and style != 'scramble':
        return None
    n = {'omelette': 2, 'scramble': 2, 'frittata': 2, 'muffins': 2, 'wrap': 2}[style]
    items = [I('egg', n, 'pc'), I('butter' if style in ('omelette', 'scramble') else 'olive_oil', 4 if style in ('omelette', 'scramble') else 1, 'g' if style in ('omelette', 'scramble') else 'tsp')] + \
            [I(f[0], f[2]) for f in fills] + SEASON + ([I(side[0], side[2], 'pc')] if side else [])
    if style == 'wrap':
        items.append(I('ww_tortilla', 1, 'pc'))
    pre = [f[3] for f in fills if f[3]]
    raw = [F[f[0]].name for f in fills if not f[3] and f[0] != 'avocado']
    fword = join([f[1] for f in fills])
    if style == 'omelette':
        steps = [f'Beat the eggs with salt and pepper.']
        if pre:
            steps.append('Melt half the butter in a non-stick frying pan over medium heat. ' + ' '.join(pre) + ' Tip onto a plate.')
        steps.append('Melt the rest of the butter in the pan over medium heat. Pour in the eggs and cook for 2 minutes, drawing the edges into the middle, until almost set.')
        steps.append('Scatter the filling' + (f' and the {join(raw)}' if raw else '') + ' over one half, cook for 1 minute more, then fold the omelette over and slide it onto a plate.')
        title = f'{fword} Omelette'
        mins = 12
    elif style == 'scramble':
        steps = ['Beat the eggs with salt and pepper.']
        if pre:
            steps.append('Melt half the butter in a non-stick pan over medium heat. ' + ' '.join(pre))
        steps.append('Turn the heat to medium-low, add the rest of the butter and the eggs, and stir gently for 3 minutes until softly set.' + (f' Fold in the {join(raw)}.' if raw else ''))
        if any(f[0] == 'avocado' for f in fills):
            steps.append('Serve with the sliced avocado.')
        title = f'{fword} Scrambled Eggs'
        mins = 10
    elif style == 'frittata':
        steps = ['Heat the grill (broiler) to high.', 'Beat the eggs with salt and pepper.', 'Heat the olive oil in an ovenproof non-stick frying pan over medium heat. ' + (' '.join(pre) if pre else '')]
        steps.append('Pour in the eggs' + (f', scatter over the {join(raw)}' if raw else '') + ' and cook over medium-low heat for 6 minutes until the bottom is set.')
        steps.append('Put the pan under the grill for 3 minutes until the top is set and golden. Cut into wedges.')
        title = f'{fword} Frittata'
        mins = 20
    elif style == 'muffins':
        steps = ['Heat the oven to 180°C (160°C fan) and oil a muffin tin (about 2 holes per person).', 'Beat the eggs with salt and pepper.']
        if pre:
            steps.append('Heat a little of the oil in a frying pan over medium heat. ' + ' '.join(pre))
        steps.append('Divide the filling' + (f' and the {join(raw)}' if raw else '') + ' between the muffin holes and pour the eggs over.')
        steps.append('Bake at 180°C for 18 minutes until puffed and set. Cool for 2 minutes before lifting out.')
        title = f'{fword} Egg Muffins'
        mins = 30
    else:
        steps = ['Beat the eggs with salt and pepper.']
        if pre:
            steps.append('Heat the olive oil in a non-stick pan over medium heat. ' + ' '.join(pre))
        steps.append('Pour in the eggs and stir over medium-low heat for 3 minutes until softly set.' + (f' Fold in the {join(raw)}.' if raw else ''))
        steps.append('Warm the tortilla in a dry pan for 30 seconds each side, fill with the eggs, roll up and cut in half.')
        title = f'{fword} Breakfast Wrap'
        mins = 12
    if side:
        steps.append(f'Toast the bread and serve alongside.')
        title += f' with {side[1]}'
    return Recipe(title, 'breakfast', serves, merge(items), steps, mins, 1 if style != 'frittata' else 2, 'eggs')


PANCAKE = [('Classic', [I('flour', 40), I('egg', 0.5, 'pc'), I('milk', 60, 'ml'), I('baking_powder', 0.5, 'tsp'), I('sugar', 1, 'tsp'), I('butter', 4)],
            'Whisk the flour, baking powder and sugar. Beat in the egg and milk to make a thick, smooth batter.'),
           ('Oat', [I('oats', 40), I('egg', 0.5, 'pc'), I('milk', 60, 'ml'), I('baking_powder', 0.5, 'tsp'), I('banana', 0.5, 'pc'), I('oil', 1, 'tsp')],
            'Blend the oats, egg, milk, banana and baking powder until smooth. Leave for 5 minutes to thicken.'),
           ('Banana', [I('banana', 1, 'pc'), I('egg', 1, 'pc'), I('oats', 20), I('cinnamon', 0.25, 'tsp'), I('oil', 1, 'tsp')],
            'Mash the banana well, then beat in the eggs, oats and cinnamon.'),
           ('Protein', [I('oats', 30), I('cottage', 60), I('egg', 1, 'pc'), I('baking_powder', 0.5, 'tsp'), I('oil', 1, 'tsp')],
            'Blend the oats, cottage cheese, egg and baking powder until smooth.'),
           ('Whole-Wheat', [I('ww_flour', 40), I('egg', 0.5, 'pc'), I('milk', 70, 'ml'), I('baking_powder', 0.5, 'tsp'), I('honey', 1, 'tsp'), I('butter', 4)],
            'Whisk the flour and baking powder. Beat in the egg, milk and honey to make a smooth batter.')]


def pancakes(base, fruit, top, serves) -> Recipe:
    name, bitems, mix = base
    items = bitems + [I(fruit[0], fruit[2])] + ([I(top[0], top[2], top[3])] if top else [])
    steps = [mix, 'Heat a non-stick frying pan over medium heat and add a little of the butter or oil.',
             'Spoon in the batter (about 3 tbsp per pancake) and cook for 2 minutes until bubbles appear on top, then flip and cook for 1 minute more. Repeat with the rest.',
             f'Stack the pancakes and top with the {F[fruit[0]].name}' + (f' and the {F[top[0]].name}.' if top else '.')]
    title = f'{name} Pancakes with {fruit[1]}' + (f' and {top[1]}' if top else '')
    return Recipe(title, 'breakfast', serves, merge(items), steps, 20, 2, 'pancakes')


TOAST = [('Avocado', [I('avocado', 60), I('lemon_juice', 0.5, 'tsp'), I('chili_flakes', 0.125, 'tsp')], 'Mash the avocado with the lemon juice and a pinch of salt and spread it on the toast. Sprinkle with chilli flakes.'),
         ('Peanut Butter Banana', [I('pb', 1, 'tbsp'), I('banana', 0.5, 'pc'), I('cinnamon', 0.125, 'tsp')], 'Spread the toast with peanut butter, top with sliced banana and a pinch of cinnamon.'),
         ('Smoked Salmon Cream Cheese', [I('cream_cheese', 25), I('smoked_salmon', 40), I('dill', 1)], 'Spread the toast with cream cheese and top with smoked salmon and dill.'),
         ('Ricotta Berry', [I('ricotta', 50), I('raspberries', 40), I('honey', 0.5, 'tsp')], 'Spread the toast with ricotta, top with the berries and drizzle with honey.'),
         ('Cottage Cheese Tomato', [I('cottage', 70), I('cherry_tom', 40), I('chives', 2)], 'Spread the toast with cottage cheese and top with halved tomatoes and chives.'),
         ('Almond Butter Apple', [I('almond_butter', 1, 'tbsp'), I('apple', 50)], 'Spread the toast with almond butter and top with thin apple slices.'),
         ('Mushroom', [I('mushrooms', 80), I('butter', 4), I('thyme', 0.25, 'tsp')], 'Fry the sliced mushrooms with the butter and thyme over medium-high heat for 6 minutes until golden, then pile onto the toast.'),
         ('Hummus Cucumber', [I('hummus', 2, 'tbsp'), I('cucumber', 40)], 'Spread the toast with hummus and top with sliced cucumber.'),
         ('Greek Yogurt Strawberry', [I('greek', 50), I('strawberries', 50), I('honey', 0.5, 'tsp')], 'Spread the toast with yogurt and top with sliced strawberries and honey.'),
         ('Baked Beans', [I('baked_beans', 130)], 'Warm the baked beans in a small pan over low heat for 4 minutes and spoon them over the toast.'),
         ('Spinach Feta', [I('spinach', 50), I('feta', 20), I('olive_oil', 0.5, 'tsp')], 'Wilt the spinach with the olive oil over medium heat for 2 minutes, pile onto the toast and crumble over the feta.'),
         ('Tomato Basil', [I('tomato', 70), I('basil', 2), I('olive_oil', 0.5, 'tsp')], 'Top the toast with sliced tomato, basil and a drizzle of olive oil.')]
TOAST_EGG = [None, ('Poached Egg', 'Bring a pan of water to a gentle simmer, swirl it, slide in the egg and poach for 3 minutes. Lift out with a slotted spoon and put it on top.'),
             ('Fried Egg', 'Fry the egg in a little olive oil over medium heat for 3 minutes until the white is set, and put it on top.'),
             ('Boiled Egg', 'Boil the egg for 7 minutes, cool it briefly in cold water, peel, slice and add on top.')]


def toast(top, bread, egg, serves) -> Recipe | None:
    name, titems, step = top
    if egg and name in ('Peanut Butter Banana', 'Ricotta Berry', 'Almond Butter Apple', 'Greek Yogurt Strawberry'):
        return None
    items = [I(bread[0], 1, 'pc')] + titems + ([I('egg', 1, 'pc')] if egg else []) + ([I('olive_oil', 0.5, 'tsp')] if egg and egg[0] == 'Fried Egg' else [])
    steps = [f'Toast the {F[bread[0]].name.lower()}.', step]
    if egg:
        steps.append(egg[1])
    title = f'{name} on {bread[1]} Toast' + (f' with {egg[0]}' if egg else '')
    return Recipe(title, 'breakfast', serves, merge(items), steps, 10, 1, 'toast')


def french_toast(bread, fruit, top, serves) -> Recipe:
    items = [I(bread[0], 2, 'pc'), I('egg', 1, 'pc'), I('milk', 40, 'ml'), I('cinnamon', 0.25, 'tsp'), I('butter', 5), I(fruit[0], fruit[2])] + ([I(top[0], top[2], top[3])] if top else [])
    steps = ['Beat the eggs with the milk and cinnamon in a shallow dish.', 'Soak each slice of bread for 20 seconds each side.',
             'Melt the butter in a frying pan over medium heat and cook the bread for 3 minutes each side until golden.',
             f'Serve topped with the {F[fruit[0]].name}' + (f' and the {F[top[0]].name}.' if top else '.')]
    title = f'{fruit[1]} French Toast on {bread[1]}' + (f' with {top[1]}' if top else '')
    return Recipe(title, 'breakfast', serves, merge(items), steps, 15, 1, 'french_toast')


# ======================================================================== SNACKS

def energy_balls(butter, adds, flav, serves) -> Recipe:
    items = [I('oats', 25), I(butter[0], 1, 'tbsp'), I('honey', 1, 'tsp')] + [I(a[0], a[2]) for a in adds] + flav[1]
    steps = [f'Mix the oats, {F[butter[0]].name}, honey' + (f', {flav[2]}' if flav[2] else '') + f' and the {join([F[a[0]].name for a in adds])} in a bowl until it sticks together (add 1 tsp water if dry).',
             'Roll into balls the size of a walnut (about 3 per person).', 'Chill in the fridge for 30 minutes to firm up. Keep in a sealed box in the fridge for up to 5 days.']
    title = f'{flav[0]}{join([a[1] for a in adds])} {butter[1]} Energy Balls'
    return Recipe(title, 'snack', serves, merge(items), steps, 40, 1, 'energy_balls')


ADDS = [('choc_chips', 'Chocolate Chip', 6), ('raisins', 'Raisin', 8), ('cranberries', 'Cranberry', 8), ('coconut', 'Coconut', 5), ('chia', 'Chia', 4), ('flax', 'Flax', 4),
        ('dates', 'Date', 12), ('dried_apricot', 'Apricot', 10), ('pumpkin_seeds', 'Pumpkin Seed', 6), ('cocoa', 'Cocoa', 3), ('almonds', 'Almond', 6), ('walnuts', 'Walnut', 6)]
BALL_FLAV = [('', [], ''), ('Protein ', [I('whey', 8)], 'the protein powder'), ('Cinnamon ', [I('cinnamon', 0.25, 'tsp')], 'the cinnamon'), ('Vanilla ', [I('vanilla', 0.25, 'tsp')], 'the vanilla')]

TRAIL = [('almonds', 'Almond'), ('cashews', 'Cashew'), ('walnuts', 'Walnut'), ('pecans', 'Pecan'), ('hazelnuts', 'Hazelnut'), ('peanuts', 'Peanut'),
         ('pumpkin_seeds', 'Pumpkin Seed'), ('sunflower', 'Sunflower Seed'), ('raisins', 'Raisin'), ('cranberries', 'Cranberry'), ('dried_apricot', 'Apricot'),
         ('choc_chips', 'Dark Chocolate'), ('coconut', 'Coconut'), ('pistachios', 'Pistachio')]


def trail_mix(parts, spiced, serves) -> Recipe:
    items = [I(p[0], 10) for p in parts] + ([I('cinnamon', 0.25, 'tsp'), I('maple', 0.5, 'tsp')] if spiced else [])
    if spiced:
        steps = ['Heat the oven to 160°C (140°C fan).', 'Toss the nuts and seeds with the maple syrup and cinnamon and spread on a lined tray.',
                 'Bake at 160°C for 12 minutes, stirring once, until toasted. Cool completely.', 'Mix in any dried fruit or chocolate and keep in a sealed jar for up to 2 weeks.']
        title = f'Maple Cinnamon {join([p[1] for p in parts])} Trail Mix'
        mins = 20
    else:
        steps = ['Mix everything in a bowl.', 'Divide into small portions (a small handful each) and keep in a sealed jar for up to 2 weeks.']
        title = f'{join([p[1] for p in parts])} Trail Mix'
        mins = 5
    return Recipe(title, 'snack', serves, merge(items), steps, mins, 1, 'trail')


DIPS = [('hummus', 'Hummus', [I('hummus', 3, 'tbsp')], ''), ('greek', 'Tzatziki', [I('greek', 60), I('cucumber', 30), I('garlic', 0.25, 'pc'), I('dill', 1)], 'Grate the cucumber, squeeze out the water and mix with the yogurt, garlic, dill and a pinch of salt.'),
        ('avocado', 'Guacamole', [I('avocado', 60), I('lime_juice', 1, 'tsp'), I('red_onion', 8), I('cilantro', 2)], 'Mash the avocado with the lime juice, finely chopped red onion, coriander and a pinch of salt.'),
        ('cottage', 'Herby Cottage Cheese Dip', [I('cottage', 80), I('chives', 2), I('lemon_juice', 0.5, 'tsp')], 'Blend the cottage cheese until smooth and stir in the chives and lemon juice.'),
        ('roast_pepper', 'Roasted Pepper Hummus', [I('hummus', 2, 'tbsp'), I('roast_pepper', 30)], 'Blend the hummus with the roasted peppers until smooth.'),
        ('beet', 'Beetroot Yogurt Dip', [I('greek', 50), I('beet', 30), I('cumin', 0.125, 'tsp')], 'Grate the raw beetroot finely and mix with the yogurt, cumin and a pinch of salt.'),
        ('salsa', 'Salsa', [I('salsa', 3, 'tbsp')], ''), ('pb', 'Peanut Yogurt Dip', [I('greek', 50), I('pb', 1, 'tbsp'), I('honey', 0.5, 'tsp')], 'Stir the peanut butter and honey into the yogurt.')]
DIPPERS = [('carrot', 'Carrot', 60), ('cucumber', 'Cucumber', 60), ('celery', 'Celery', 50), ('red_pepper', 'Pepper', 60), ('cherry_tom', 'Cherry Tomato', 50),
           ('pita', 'Pita', 0.5), ('apple', 'Apple', 80), ('rice_cake', 'Rice Cake', 2), ('broccoli', 'Broccoli', 50), ('green_beans', 'Green Bean', 50)]


def dip_plate(dip, dippers, serves) -> Recipe | None:
    sweet = dip[0] == 'pb'
    if sweet != any(d[0] == 'apple' for d in dippers):
        return None
    if sweet and len(dippers) > 1 and any(d[0] not in ('apple', 'rice_cake', 'celery', 'carrot') for d in dippers):
        return None
    items = dip[2] + [I(d[0], d[2], 'pc' if d[0] in ('pita', 'rice_cake') else 'g') for d in dippers]
    steps = []
    if dip[3]:
        steps.append(dip[3])
    steps.append(f'Cut the {join([F[d[0]].name for d in dippers if d[0] not in ("rice_cake",)])} into sticks or slices' + (' (warm and cut the pita into strips)' if any(d[0] == 'pita' for d in dippers) else '') + '.')
    steps.append(f'Serve the {dip[1].lower()} in a small bowl with the dippers around it.')
    title = f'{dip[1]} with {join([d[1] for d in dippers])} Dippers'
    return Recipe(title, 'snack', serves, merge(items), steps, 10, 1, 'dip')


PAIR_A = [('apple', 'Apple', 120), ('pear', 'Pear', 120), ('banana', 'Banana', 1), ('grapes', 'Grapes', 100), ('orange', 'Orange', 130), ('strawberries', 'Strawberries', 100),
          ('blueberries', 'Blueberries', 80), ('peach', 'Peach', 120), ('kiwi', 'Kiwi', 100), ('cherries', 'Cherries', 100), ('plum', 'Plums', 100), ('melon', 'Melon', 120),
          ('mango', 'Mango', 100), ('pineapple', 'Pineapple', 100), ('raspberries', 'Raspberries', 80), ('nectarine', 'Nectarine', 120)]
PAIR_B = [('cheddar', 'Cheddar', 25, 'g'), ('almonds', 'Almonds', 15, 'g'), ('walnuts', 'Walnuts', 15, 'g'), ('pb', 'Peanut Butter', 1, 'tbsp'), ('almond_butter', 'Almond Butter', 1, 'tbsp'),
          ('greek', 'Greek Yogurt', 100, 'g'), ('cottage', 'Cottage Cheese', 100, 'g'), ('pistachios', 'Pistachios', 15, 'g'), ('cashews', 'Cashews', 15, 'g'), ('mozzarella', 'Mozzarella', 30, 'g')]


def fruit_pair(a, b, serves) -> Recipe:
    items = [I(a[0], a[2], 'pc' if a[0] == 'banana' else 'g'), I(b[0], b[2], b[3])]
    steps = [f'Wash and slice the {F[a[0]].name}.', f'Serve with the {F[b[0]].name}' + (' for dipping.' if b[3] == 'tbsp' or b[0] in ('greek', 'cottage') else ' on the side.')]
    return Recipe(f'{a[1]} with {b[1]}', 'snack', serves, merge(items), steps, 5, 1, 'pair')


def rice_cake(top, serves) -> Recipe:
    name, titems, step = top
    items = [I('rice_cake', 2, 'pc')] + titems
    return Recipe(f'Rice Cakes with {name}', 'snack', serves, merge(items), [step], 5, 1, 'rice_cake')


def roast_chickpeas(fl, serves) -> Recipe:
    name, fitems = fl
    items = [I('chickpeas', 80), I('olive_oil', 1, 'tsp')] + fitems + SEASON[:1]
    steps = ['Heat the oven to 200°C (180°C fan).', 'Pat the chickpeas very dry with a clean towel.',
             f'Toss with the olive oil, {join([short(i.key) for i in fitems])} and a pinch of salt, and spread out on a baking tray.',
             'Roast at 200°C for 25 minutes, shaking the tray halfway, until crunchy. Cool on the tray (they crisp up more as they cool).']
    return Recipe(f'{name} Roasted Chickpeas', 'snack', serves, merge(items), steps, 30, 1, 'chickpeas')


CHICKPEA_FLAV = [('Smoky Paprika', [I('smoked_paprika', 0.5, 'tsp')]), ('Cumin and Lime', [I('cumin', 0.5, 'tsp'), I('lime_juice', 1, 'tsp')]),
                 ('Cinnamon Honey', [I('cinnamon', 0.25, 'tsp'), I('honey', 1, 'tsp')]), ('Garlic Herb', [I('garlic_powder', 0.25, 'tsp'), I('oregano', 0.25, 'tsp')]),
                 ('Curry', [I('curry', 0.5, 'tsp')]), ('Chilli', [I('chili_powder', 0.5, 'tsp')]), ('Parmesan Black Pepper', [I('parmesan', 6), I('pepper', 0.25, 'tsp')]),
                 ('Rosemary', [I('rosemary', 0.25, 'tsp')]), ('Maple Cinnamon', [I('maple', 1, 'tsp'), I('cinnamon', 0.25, 'tsp')]), ('Cajun', [I('paprika', 0.25, 'tsp'), I('cayenne', 0.125, 'tsp'), I('thyme', 0.25, 'tsp')]),
                 ('Sesame Soy', [I('soy', 1, 'tsp'), I('sesame', 1, 'tsp')]), ('Turmeric Ginger', [I('turmeric', 0.25, 'tsp'), I('ground_ginger', 0.25, 'tsp')])]


def muffins(base, fruit, add, serves) -> Recipe:
    name, bitems = base
    items = bitems + [I(fruit[0], 30)] + ([I(add[0], 5)] if add else []) + [I('baking_powder', 0.5, 'tsp')]
    steps = ['Heat the oven to 180°C (160°C fan) and line a 12-hole muffin tin with paper cases.',
             'In one bowl mix the dry ingredients. In another beat the wet ingredients (egg, milk or yogurt, oil and honey).',
             f'Fold the wet into the dry until just combined (a few lumps are fine), then fold in the {F[fruit[0]].name}' + (f' and {F[add[0]].name}.' if add else '.'),
             'Divide between the cases and bake at 180°C for 22 minutes until risen and a skewer comes out clean.', 'Cool on a rack. Keep for 3 days in a sealed box or freeze.']
    title = f'{fruit[1]} {name} Muffins' + (f' with {add[1]}' if add else '')
    return Recipe(title, 'snack', serves, merge(items), steps, 35, 2, 'muffins')


MUFFIN_BASE = [('Oat', [I('oats', 20), I('flour', 15), I('egg', 0.25, 'pc'), I('greek', 20), I('honey', 1, 'tsp'), I('oil', 1, 'tsp')]),
               ('Whole-Wheat', [I('ww_flour', 30), I('egg', 0.25, 'pc'), I('milk', 20, 'ml'), I('honey', 1, 'tsp'), I('oil', 1, 'tsp')]),
               ('Banana Oat', [I('oats', 20), I('banana', 0.25, 'pc'), I('egg', 0.25, 'pc'), I('flour', 10), I('honey', 0.5, 'tsp'), I('oil', 1, 'tsp')]),
               ('Greek Yogurt', [I('flour', 30), I('greek', 30), I('egg', 0.25, 'pc'), I('sugar', 1, 'tsp'), I('oil', 1, 'tsp')])]
MUFFIN_FRUIT = [('blueberries', 'Blueberry'), ('raspberries', 'Raspberry'), ('apple', 'Apple'), ('banana', 'Banana'), ('cherries', 'Cherry'), ('strawberries', 'Strawberry'),
                ('pear', 'Pear'), ('carrot', 'Carrot'), ('zucchini', 'Zucchini'), ('cranberries', 'Cranberry'), ('peach', 'Peach'), ('blackberries', 'Blackberry')]
MUFFIN_ADD = [None, ('walnuts', 'Walnuts'), ('pecans', 'Pecans'), ('choc_chips', 'Dark Chocolate'), ('chia', 'Chia'), ('pumpkin_seeds', 'Pumpkin Seeds')]


def oat_bars(adds, sweet, serves) -> Recipe:
    items = [I('oats', 30), I(sweet[0], 1, 'tsp'), I('pb', 2, 'tsp'), I('banana', 0.25, 'pc')] + [I(a[0], 6) for a in adds]
    steps = ['Heat the oven to 180°C (160°C fan) and line a 20 cm square tin with baking paper.',
             f'Mash the banana, then mix in the peanut butter, {F[sweet[0]].name}, oats and the {join([F[a[0]].name for a in adds])}.',
             'Press firmly into the tin and bake at 180°C for 20 minutes until golden at the edges.', 'Cool completely in the tin, then cut into bars. Keep in a sealed box for 5 days.']
    title = f'{join([a[1] for a in adds])} Oat Bars with {sweet[1]}'
    return Recipe(title, 'snack', serves, merge(items), steps, 30, 1, 'oat_bars')


def cottage_bowl(sweet, a, b, serves) -> Recipe:
    items = [I('cottage', 150), I(a[0], a[2], a[3] if len(a) > 3 else 'g'), I(b[0], b[2], b[3] if len(b) > 3 else 'g')]
    if sweet:
        title = f'Cottage Cheese with {a[1]} and {b[1]}'
    else:
        items += SEASON
        title = f'Savoury Cottage Cheese with {a[1]} and {b[1]}'
    steps = ['Spoon the cottage cheese into a bowl.', f'Top with the {F[a[0]].name} and {F[b[0]].name}' + ('.' if sweet else ', and season with black pepper.')]
    return Recipe(title, 'snack', serves, merge(items), steps, 5, 1, 'cottage')


COT_SWEET = [(f[0], f[1], f[2]) for f in FRUIT[:12]]
COT_SWEET_B = [('honey', 'Honey', 1, 'tsp'), ('cinnamon', 'Cinnamon', 0.25, 'tsp'), ('walnuts', 'Walnuts', 10), ('almonds', 'Almonds', 10), ('chia', 'Chia', 1, 'tsp'), ('granola', 'Granola', 15)]
COT_SAV = [('cherry_tom', 'Cherry Tomatoes', 60), ('cucumber', 'Cucumber', 60), ('avocado', 'Avocado', 40), ('red_pepper', 'Pepper', 50), ('spring_onion', 'Spring Onion', 10)]
COT_SAV_B = [('chives', 'Chives', 2), ('pumpkin_seeds', 'Pumpkin Seeds', 8), ('olive_oil', 'Olive Oil', 0.5, 'tsp'), ('chili_flakes', 'Chilli Flakes', 0.125, 'tsp'), ('everything', None, 0)]
COT_SAV_B = [x for x in COT_SAV_B if x[1]]

BOX_PROT = [('egg', 'Boiled Egg', 1, 'pc', 'Boil the egg for 9 minutes, cool it in cold water and peel.'), ('cheddar', 'Cheddar', 25, 'g', ''),
            ('almonds', 'Almonds', 15, 'g', ''), ('hummus', 'Hummus', 2, 'tbsp', ''), ('deli_turkey', 'Turkey Slices', 40, 'g', ''),
            ('edamame', 'Edamame', 60, 'g', 'Boil the edamame for 4 minutes and drain.'), ('mozzarella', 'Mozzarella', 30, 'g', ''), ('cottage', 'Cottage Cheese', 80, 'g', '')]


def snack_box(pr, veg, fruit, serves) -> Recipe:
    pk, pt, pq, pu, pstep = pr
    items = [I(pk, pq, pu), I(veg[0], veg[2], 'pc' if veg[0] in ('pita', 'rice_cake') else 'g'), I(fruit[0], fruit[2] // 2 if fruit[0] != 'banana' else 1, 'pc' if fruit[0] == 'banana' else 'g')]
    steps = ([pstep] if pstep else []) + [f'Cut the {short(veg[0])} into sticks or slices and the {short(fruit[0])} into pieces.',
             f'Pack the {pt.lower()}, {short(veg[0])} and {short(fruit[0])} into a box. Keeps in the fridge for a day.']
    return Recipe(f'{pt} Snack Box with {veg[1]} and {fruit[1]}', 'snack', serves, merge(items), steps, 10 if pstep else 5, 1, 'snack_box')


# ======================================================================== DESSERTS

CRUMBLE_FRUIT = [('apple', 'Apple'), ('pear', 'Pear'), ('plum', 'Plum'), ('peach', 'Peach'), ('rhubarb', 'Rhubarb'), ('blackberries', 'Blackberry'), ('raspberries', 'Raspberry'),
                 ('blueberries', 'Blueberry'), ('cherries', 'Cherry'), ('apricot', 'Apricot'), ('strawberries', 'Strawberry'), ('mango', 'Mango'), ('nectarine', 'Nectarine')]
CRUMBLE_TOP = [('Oat', [I('oats', 20), I('flour', 10), I('butter', 10), I('brown_sugar', 2, 'tsp')], 'Rub the butter into the flour, then stir in the oats and sugar'),
               ('Classic', [I('flour', 25), I('butter', 12), I('sugar', 2, 'tsp')], 'Rub the butter into the flour with your fingertips until it looks like breadcrumbs, then stir in the sugar'),
               ('Almond Oat', [I('oats', 15), I('almond_flour', 10), I('almonds', 5), I('butter', 8), I('maple', 1, 'tsp')], 'Mix the oats, almond flour and chopped almonds, then rub in the butter and stir in the maple syrup'),
               ('Pecan Oat', [I('oats', 15), I('flour', 10), I('pecans', 6), I('butter', 10), I('brown_sugar', 1.5, 'tsp')], 'Rub the butter into the flour, then stir in the oats, chopped pecans and sugar')]
SPICE = [('Cinnamon', 'cinnamon', 0.25), ('Ginger', 'ground_ginger', 0.25), ('Vanilla', 'vanilla', 0.25), ('Cardamom', 'cardamom', 0.125), ('Nutmeg', 'nutmeg', 0.125)]


def crumble(fruits, top, spice, serves) -> Recipe | None:
    if spice[0] == 'Nutmeg' and any(f[0] in ('mango', 'raspberries', 'strawberries') for f in fruits):
        return None
    tart = any(f[0] in ('rhubarb', 'blackberries', 'plum') for f in fruits)
    items = [I(f[0], 130 // len(fruits)) for f in fruits] + [I('sugar', 2 if tart else 1, 'tsp'), I(spice[1], spice[2], 'tsp')] + top[1] + [I('greek', 40)]
    steps = ['Heat the oven to 190°C (170°C fan).', f'Cut the {join([F[f[0]].name for f in fruits])} into bite-size pieces (no need with small berries) and toss with the sugar and {F[spice[1]].name} in a baking dish.',
             top[2] + '.', 'Scatter the crumble over the fruit and bake at 190°C for 30 minutes until golden on top and bubbling at the edges.',
             'Leave for 5 minutes, then serve warm with a spoon of Greek yogurt.']
    title = f'{spice[0]} {join([f[1] for f in fruits])} {top[0]} Crumble'
    return Recipe(title, 'dessert', serves, merge(items), steps, 45, 1, 'crumble')


def chia_pudding(milk, flav, fruit, top, serves) -> Recipe:
    items = [I('chia', 2, 'tbsp'), I(milk[0], 120, 'ml')] + flav[1] + [I(fruit[0], fruit[2])] + ([I(top[0], top[2], top[3])] if top else [])
    steps = [f'Whisk the chia seeds into the {F[milk[0]].name}' + (f' with the {join([short(i.key) for i in flav[1]])}' if flav[1] else '') + '.',
             'Leave for 5 minutes, whisk again to break up any clumps, then cover and chill for at least 3 hours or overnight until thick.',
             f'Top with the {F[fruit[0]].name}' + (f' and the {F[top[0]].name}' if top else '') + ' and serve.']
    title = f'{flav[0]}Chia Pudding with {fruit[1]}' + (f' and {top[1]}' if top else '') + ('' if milk[0] == 'milk' else f' ({milk[1]})')
    return Recipe(title, 'dessert', serves, merge(items), steps, 10, 1, 'chia')


CHIA_FLAV = [('Vanilla ', [I('vanilla', 0.25, 'tsp'), I('honey', 1, 'tsp')]), ('Chocolate ', [I('cocoa', 2, 'tsp'), I('maple', 1, 'tsp')]),
             ('Coconut ', [I('coconut', 1, 'tbsp'), I('honey', 1, 'tsp')]), ('Cinnamon ', [I('cinnamon', 0.25, 'tsp'), I('maple', 1, 'tsp')]),
             ('Peanut Butter ', [I('pb', 2, 'tsp'), I('honey', 0.5, 'tsp')]), ('Mango ', [I('mango', 40), I('lime_juice', 0.5, 'tsp')])]


def rice_pudding(milk, flav, fruit, serves) -> Recipe:
    items = [I('rice', 25), I(milk[0], 200, 'ml'), I('sugar', 1.5, 'tsp')] + flav[1] + [I(fruit[0], fruit[2])]
    steps = [f'Put the rice, {F[milk[0]].name}, sugar' + (f' and {join([short(i.key) for i in flav[1]])}' if flav[1] else '') + ' in a saucepan.',
             'Bring to a gentle simmer over medium heat, then cook over low heat for 30 minutes, stirring often so it does not stick, until thick and creamy. Add a splash more milk if needed.',
             f'Serve warm or chilled, topped with the {F[fruit[0]].name}.']
    title = f'{flav[0]}Rice Pudding with {fruit[1]}' + ('' if milk[0] == 'milk' else f' ({milk[1]})')
    return Recipe(title, 'dessert', serves, merge(items), steps, 40, 1, 'rice_pudding')


RICE_FLAV = [('Vanilla ', [I('vanilla', 0.25, 'tsp')]), ('Cinnamon ', [I('cinnamon', 0.25, 'tsp')]), ('Cardamom ', [I('cardamom', 0.125, 'tsp')]),
             ('Coconut ', [I('coconut', 1, 'tbsp')]), ('Nutmeg ', [I('nutmeg', 0.125, 'tsp')]), ('Orange ', [I('orange_juice', 15, 'ml')])]


def baked_fruit(fruit, filling, serves) -> Recipe:
    name, fitems = filling
    items = [I(fruit[0], 150)] + fitems + [I('greek', 40)]
    steps = ['Heat the oven to 190°C (170°C fan).', f'Halve the {F[fruit[0]].name} and remove the core or stone (core apples whole).',
             f'Fill with the {join([short(i.key) for i in fitems])} and put in a small baking dish with 2 tbsp water.',
             f'Bake at 190°C for {35 if fruit[0] in ("apple", "pear") else 20} minutes until soft.', 'Serve warm with a spoon of Greek yogurt.']
    return Recipe(f'Baked {fruit[1]} with {name}', 'dessert', serves, merge(items), steps, 45 if fruit[0] in ('apple', 'pear') else 30, 1, 'baked_fruit')


BAKE_FRUIT = [('apple', 'Apples'), ('pear', 'Pears'), ('peach', 'Peaches'), ('plum', 'Plums'), ('nectarine', 'Nectarines'), ('apricot', 'Apricots'), ('fig', 'Figs')]
BAKE_FILL = [('Oats and Honey', [I('oats', 10), I('honey', 1, 'tsp'), I('butter', 4)]), ('Walnuts and Maple', [I('walnuts', 10), I('maple', 1, 'tsp')]),
             ('Cinnamon and Raisins', [I('raisins', 10), I('cinnamon', 0.25, 'tsp'), I('brown_sugar', 1, 'tsp')]), ('Almonds and Honey', [I('almonds', 10), I('honey', 1, 'tsp')]),
             ('Pecans and Brown Sugar', [I('pecans', 10), I('brown_sugar', 1, 'tsp'), I('butter', 4)]), ('Ricotta and Honey', [I('ricotta', 30), I('honey', 1, 'tsp')]),
             ('Granola', [I('granola', 15), I('honey', 0.5, 'tsp')]), ('Pistachios and Honey', [I('pistachios', 10), I('honey', 1, 'tsp')])]


def nice_cream(flav, top, serves) -> Recipe:
    items = [I('banana', 1, 'pc')] + flav[1] + ([I(top[0], top[2], top[3])] if top else [])
    steps = ['Slice the bananas and freeze them on a tray for at least 4 hours (or overnight).',
             f'Blend the frozen banana' + (f' with the {join([short(i.key) for i in flav[1]])}' if flav[1] else '') + ' for 3 minutes, scraping down the sides, until thick and creamy like soft-serve.',
             'Eat straight away, or freeze for 30 minutes for a firmer scoop.' + (f' Top with the {F[top[0]].name}.' if top else '')]
    title = f'{flav[0]} Banana Nice Cream' + (f' with {top[1]}' if top else '')
    return Recipe(title, 'dessert', serves, merge(items), steps, 10, 1, 'nice_cream')


NICE_FLAV = [('Vanilla', [I('vanilla', 0.25, 'tsp')]), ('Chocolate', [I('cocoa', 2, 'tsp')]), ('Peanut Butter', [I('pb', 1, 'tbsp')]), ('Strawberry', [I('strawberries', 60)]),
             ('Mango', [I('mango', 60)]), ('Blueberry', [I('blueberries', 50)]), ('Raspberry', [I('raspberries', 50)]), ('Cinnamon', [I('cinnamon', 0.25, 'tsp')]),
             ('Almond Butter', [I('almond_butter', 1, 'tbsp')]), ('Cherry', [I('cherries', 60)]), ('Pineapple Coconut', [I('pineapple', 50), I('coconut', 1, 'tbsp')])]
NICE_TOP = [None, ('choc_chips', 'Chocolate Chips', 8, 'g'), ('walnuts', 'Walnuts', 8, 'g'), ('granola', 'Granola', 15, 'g'), ('coconut', 'Coconut', 1, 'tsp'), ('raspberries', 'Raspberries', 30, 'g'), ('pecans', 'Pecans', 8, 'g')]


def fruit_salad(fruits, dres, serves) -> Recipe:
    name, ditems, dstep = dres
    items = [I(f[0], 50) for f in fruits] + ditems
    steps = [f'Chop the {join([F[f[0]].name for f in fruits])} into bite-size pieces and put them in a bowl.', dstep, 'Toss gently and serve straight away, or chill for up to 2 hours.']
    title = f'{join([f[1] for f in fruits])} Fruit Salad' + (f' with {name}' if name else '')
    return Recipe(title, 'dessert', serves, merge(items), steps, 10, 1, 'fruit_salad')


FS_DRES = [('', [], 'No dressing needed.'), ('Lime and Mint', [I('lime_juice', 1, 'tsp'), I('mint', 1), I('honey', 0.5, 'tsp')], 'Mix the lime juice and honey, tear in the mint and pour it over.'),
           ('Honey Orange', [I('orange_juice', 15, 'ml'), I('honey', 0.5, 'tsp')], 'Mix the orange juice and honey and pour it over.'),
           ('Vanilla Yogurt', [I('greek', 50), I('vanilla', 0.25, 'tsp'), I('honey', 0.5, 'tsp')], 'Mix the yogurt with the vanilla and honey and spoon it over to serve.')]


def yogurt_bark(fruits, top, serves) -> Recipe:
    items = [I('greek', 80), I('honey', 1, 'tsp')] + [I(f[0], 25) for f in fruits] + ([I(top[0], top[2], top[3])] if top else [])
    steps = ['Line a small tray with baking paper.', 'Mix the yogurt with the honey and spread it on the paper about 1 cm thick.',
             f'Scatter over the {join([F[f[0]].name for f in fruits])}' + (f' and the {F[top[0]].name}' if top else '') + ', pressing them in lightly.',
             'Freeze for 3 hours until solid, then break into pieces. Keep in the freezer and eat straight from frozen.']
    title = f'{join([f[1] for f in fruits])} Frozen Yogurt Bark' + (f' with {top[1]}' if top else '')
    return Recipe(title, 'dessert', serves, merge(items), steps, 10, 1, 'bark')


def oat_cookies(adds, spice, serves) -> Recipe:
    items = [I('oats', 15), I('flour', 10), I('butter', 8), I('brown_sugar', 2, 'tsp'), I('egg', 0.125, 'pc'), I('baking_soda', 0.06, 'tsp')] + [I(a[0], 6) for a in adds] + \
            ([I(spice[1], spice[2], 'tsp')] if spice else [])
    steps = ['Heat the oven to 180°C (160°C fan) and line two baking trays.', 'Beat the soft butter and brown sugar until creamy, then beat in the egg.',
             f'Stir in the flour, baking soda, oats' + (f', {F[spice[1]].name}' if spice else '') + f' and the {join([F[a[0]].name for a in adds])}.',
             'Roll into walnut-size balls (about 2 per person), space them well apart and flatten slightly.', 'Bake at 180°C for 12 minutes until golden at the edges but still soft in the middle. Cool on the tray for 5 minutes.']
    title = f'{spice[0] + " " if spice else ""}{join([a[1] for a in adds])} Oat Cookies'
    return Recipe(title, 'dessert', serves, merge(items), steps, 30, 2, 'cookies')


def mug_cake(flav, add, serves) -> Recipe:
    name, fitems = flav
    items = [I('flour', 25), I('milk', 30, 'ml'), I('oil', 2, 'tsp'), I('sugar', 2, 'tsp'), I('baking_powder', 0.25, 'tsp')] + fitems + ([I(add[0], 8)] if add else [])
    steps = ['In a large mug, mix the flour, sugar and baking powder' + (f' with the {join([short(i.key) for i in fitems])}' if fitems else '') + '.',
             'Stir in the milk and oil until smooth' + (f', then stir in the {F[add[0]].name}.' if add else '.'),
             'Microwave on high for 70 to 90 seconds (800 W) until risen and just set on top.', 'Leave for 1 minute before eating; the mug is very hot.']
    title = f'{name} Mug Cake' + (f' with {add[1]}' if add else '')
    return Recipe(title, 'dessert', 1, merge(items), steps, 5, 1, 'mug_cake')


MUG_FLAV = [('Chocolate', [I('cocoa', 2, 'tsp')]), ('Vanilla', [I('vanilla', 0.25, 'tsp')]), ('Banana', [I('banana', 0.33, 'pc')]), ('Peanut Butter', [I('pb', 1, 'tbsp')]),
            ('Cinnamon', [I('cinnamon', 0.25, 'tsp')]), ('Lemon', [I('lemon_juice', 1, 'tsp')]), ('Coconut', [I('coconut', 1, 'tbsp')])]
MUG_ADD = [None, ('choc_chips', 'Chocolate Chips'), ('blueberries', 'Blueberries'), ('raspberries', 'Raspberries'), ('walnuts', 'Walnuts'), ('pecans', 'Pecans')]

POACH = [('pear', 'Pears'), ('peach', 'Peaches'), ('apple', 'Apples'), ('plum', 'Plums'), ('apricot', 'Apricots'), ('nectarine', 'Nectarines')]
POACH_LIQ = [('Orange', 'orange_juice'), ('Apple', 'apple_juice'), ('Honey', 'water')]
POACH_SP = [('Cinnamon', 'cinnamon', 0.25), ('Vanilla', 'vanilla', 0.25), ('Ginger', 'ground_ginger', 0.25), ('Cardamom', 'cardamom', 0.125)]


def poached(fruit, liq, sp, serves) -> Recipe:
    items = [I(fruit[0], 150), I(liq[1], 100, 'ml'), I('honey', 1, 'tsp'), I(sp[1], sp[2], 'tsp'), I('greek', 40)]
    steps = [f'Peel (or halve) the {F[fruit[0]].name}, removing cores or stones.', f'Put the {F[liq[1]].name}, honey and {F[sp[1]].name} in a saucepan and bring to a boil.',
             f'Add the fruit, then cover and simmer over low heat for {20 if fruit[0] in ("pear", "apple") else 10} minutes, turning once, until tender.',
             'Lift out the fruit, then boil the liquid for 5 minutes until syrupy. Spoon it over the fruit and serve warm with Greek yogurt.']
    return Recipe(f'{sp[0]} {liq[0]} Poached {fruit[1]}', 'dessert', serves, merge(items), steps, 35, 1, 'poached')


def banana_bread(add, flav, serves) -> Recipe:
    items = [I('banana', 0.4, 'pc'), I('flour', 25), I('butter', 6), I('brown_sugar', 1.5, 'tsp'), I('egg', 0.2, 'pc'), I('baking_soda', 0.125, 'tsp')] + \
            ([I(add[0], 6)] if add else []) + flav[1]
    steps = ['Heat the oven to 180°C (160°C fan) and line a loaf tin.', 'Mash the bananas, then beat in the melted butter, sugar and eggs.',
             'Fold in the flour and baking soda' + (f' with the {join([short(i.key) for i in flav[1]])}' if flav[1] else '') + (f', then the {F[add[0]].name}.' if add else '.'),
             'Pour into the tin and bake at 180°C for 50 minutes until a skewer comes out clean. Cool for 10 minutes in the tin, then on a rack. Makes 10 slices.']
    title = f'{flav[0]}Banana Bread' + (f' with {add[1]}' if add else '')
    return Recipe(title, 'dessert', 10, merge([Item(i.key, i.qty * 1, i.unit, i.note) for i in items]), steps, 65, 2, 'banana_bread')


# ======================================================================== DRINKS

SMOOTHIE_FRUIT = [('banana', 'Banana', 0.5), ('strawberries', 'Strawberry', 80), ('blueberries', 'Blueberry', 70), ('raspberries', 'Raspberry', 70), ('mango', 'Mango', 80),
                  ('pineapple', 'Pineapple', 80), ('peach', 'Peach', 80), ('kiwi', 'Kiwi', 70), ('cherries', 'Cherry', 70), ('blackberries', 'Blackberry', 70),
                  ('orange', 'Orange', 80), ('apple', 'Apple', 70), ('pear', 'Pear', 70), ('papaya', 'Papaya', 80), ('frozen_berries', 'Berry', 80), ('melon', 'Melon', 80), ('watermelon', 'Watermelon', 100)]
SMOOTHIE_LIQ = [('milk', 'Milk', 200), ('almond_milk', 'Almond Milk', 200), ('soy_milk', 'Soy Milk', 200), ('orange_juice', 'Orange Juice', 150),
                ('coconut_water', 'Coconut Water', 200), ('apple_juice', 'Apple Juice', 150), ('greek', 'Yogurt', 120)]
SMOOTHIE_ADD = [None, ('baby_spinach', 'Spinach', 30, 'g'), ('oats', 'Oats', 20, 'g'), ('greek', 'Greek Yogurt', 80, 'g'), ('pb', 'Peanut Butter', 1, 'tbsp'),
                ('chia', 'Chia', 1, 'tbsp'), ('whey', 'Protein', 25, 'g'), ('ginger', 'Ginger', 1, 'tsp'), ('kale', 'Kale', 25, 'g'), ('flax', 'Flaxseed', 1, 'tbsp'),
                ('almond_butter', 'Almond Butter', 1, 'tbsp'), ('mint', 'Mint', 2, 'g'), ('avocado', 'Avocado', 40, 'g'), ('cinnamon', 'Cinnamon', 0.25, 'tsp')]


def smoothie(fruits, liq, add, serves, bowl=False) -> Recipe | None:
    if add and add[0] == 'greek' and liq[0] == 'greek':
        return None
    if add and add[0] in ('pb', 'almond_butter', 'oats', 'whey', 'cinnamon') and liq[0] in ('orange_juice', 'coconut_water', 'apple_juice'):
        return None
    if liq[0] in ('orange_juice',) and any(f[0] == 'orange' for f in fruits):
        return None
    if liq[0] == 'apple_juice' and any(f[0] == 'apple' for f in fruits):
        return None
    items = [I(f[0], f[2], 'pc' if f[0] == 'banana' else 'g') for f in fruits] + [I(liq[0], liq[2], 'g' if liq[0] == 'greek' else 'ml')] + \
            ([I(add[0], add[2], add[3])] if add else [])
    if liq[0] == 'greek':
        items.append(I('milk', 80, 'ml'))
    if bowl:
        items = [Item(i.key, i.qty * (0.5 if i.unit == 'ml' else 1), i.unit, i.note) for i in items] + [I('granola', 20), I('chia', 1, 'tsp')]
        steps = ['Use frozen fruit if you can (or add a few ice cubes) so the bowl is thick.',
                 f'Blend the {join([F[f[0]].name for f in fruits])} with the {F[liq[0]].name}' + (f' and {F[add[0]].name}' if add else '') + ' until thick and smooth, stopping to scrape down the sides.',
                 'Pour into a bowl and top with the granola, chia seeds and a few extra slices of fruit.']
        title = f'{join([f[1] for f in fruits])} Smoothie Bowl' + (f' with {add[1]}' if add else '') + (f' ({liq[1]})' if liq[0] != 'milk' else '')
        return Recipe(title, 'breakfast', serves, merge(items), steps, 5, 1, 'smoothie_bowl')
    steps = [f'Put the {join([F[f[0]].name for f in fruits])} (peeled and chopped as needed) in a blender.',
             f'Add the {F[liq[0]].name}' + (' and milk' if liq[0] == 'greek' else '') + (f' and {F[add[0]].name}' if add else '') + ' and a few ice cubes.',
             'Blend for 1 minute until smooth. Add a splash more liquid if it is too thick, and serve straight away.']
    title = f'{join([f[1] for f in fruits])} {liq[1] + " " if liq[0] not in ("milk", "greek") else ""}Smoothie' + (f' with {add[1]}' if add else '') + (' (Yogurt Base)' if liq[0] == 'greek' else '')
    return Recipe(title, 'drink', serves, merge(items), steps, 5, 1, 'smoothie')


SHAKE = [('Chocolate', [I('cocoa', 2, 'tsp'), I('banana', 0.5, 'pc')]), ('Vanilla', [I('vanilla', 0.25, 'tsp'), I('banana', 0.5, 'pc')]), ('Strawberry', [I('strawberries', 80)]),
         ('Peanut Butter Banana', [I('pb', 1, 'tbsp'), I('banana', 0.5, 'pc')]), ('Coffee', [I('coffee', 60, 'ml'), I('banana', 0.5, 'pc')]), ('Blueberry', [I('blueberries', 70)]),
         ('Mocha', [I('coffee', 60, 'ml'), I('cocoa', 2, 'tsp')]), ('Cinnamon Oat', [I('oats', 20), I('cinnamon', 0.25, 'tsp'), I('banana', 0.5, 'pc')]),
         ('Chocolate Peanut Butter', [I('cocoa', 2, 'tsp'), I('pb', 1, 'tbsp')]), ('Mango', [I('mango', 80)]), ('Raspberry', [I('raspberries', 70)]),
         ('Almond Butter Date', [I('almond_butter', 1, 'tbsp'), I('dates', 1, 'pc')]), ('Cherry Chocolate', [I('cherries', 70), I('cocoa', 2, 'tsp')]), ('Pumpkin Spice', [I('pumpkin', 60), I('cinnamon', 0.25, 'tsp'), I('nutmeg', 0.125, 'tsp')])]


def shake(flav, milk, protein, sweet, serves) -> Recipe:
    name, fitems = flav
    items = [I(milk[0], 250, 'ml')] + fitems + ([I('whey', 30)] if protein == 'whey' else [I('greek', 100)] if protein == 'greek' else []) + ([I(sweet[0], 1, 'tsp')] if sweet else [])
    steps = [f'Put the {F[milk[0]].name}' + (f', {join([short(i.key) for i in fitems])}' if fitems else '') + (', protein powder' if protein == 'whey' else ', Greek yogurt' if protein == 'greek' else '') +
             (f' and {F[sweet[0]].name}' if sweet else '') + ' in a blender with a handful of ice.', 'Blend for 1 minute until smooth and frothy. Serve cold.']
    word = 'Protein Shake' if protein == 'whey' else 'Yogurt Shake' if protein == 'greek' else 'Shake'
    title = f'{name} {word}' + ('' if milk[0] == 'milk' else f' ({milk[1]})') + (f' with {sweet[1]}' if sweet else '')
    return Recipe(title, 'drink', serves, merge(items), steps, 5, 1, 'shake')


HOT = [('Hot Chocolate', [I('cocoa', 2, 'tsp'), I('sugar', 1.5, 'tsp')], 'Whisk the cocoa and sugar with a splash of the milk to a paste.'),
       ('Golden Milk', [I('turmeric', 0.5, 'tsp'), I('cinnamon', 0.25, 'tsp'), I('ground_ginger', 0.25, 'tsp'), I('honey', 1, 'tsp'), I('pepper', 0.0625, 'tsp')], 'Whisk the turmeric, cinnamon, ginger and a pinch of black pepper into the milk.'),
       ('Chai Latte', [I('black_tea', 100, 'ml'), I('cinnamon', 0.25, 'tsp'), I('cardamom', 0.125, 'tsp'), I('ground_ginger', 0.125, 'tsp'), I('honey', 1, 'tsp')], 'Stir the spices into the strong tea.'),
       ('Cinnamon Latte', [I('espresso', 60, 'ml'), I('cinnamon', 0.25, 'tsp'), I('maple', 1, 'tsp')], 'Stir the cinnamon and maple syrup into the hot coffee.'),
       ('Mocha', [I('espresso', 60, 'ml'), I('cocoa', 1, 'tsp'), I('sugar', 1, 'tsp')], 'Stir the cocoa and sugar into the hot coffee until dissolved.'),
       ('Vanilla Steamer', [I('vanilla', 0.25, 'tsp'), I('honey', 1, 'tsp')], 'Stir the vanilla and honey into the milk.'),
       ('Peanut Butter Hot Chocolate', [I('cocoa', 2, 'tsp'), I('pb', 2, 'tsp'), I('sugar', 1, 'tsp')], 'Whisk the cocoa, peanut butter and sugar with a splash of the milk to a paste.'),
       ('Spiced Apple Warmer', [I('apple_juice', 100, 'ml'), I('cinnamon', 0.25, 'tsp')], 'Use half milk and half apple juice? No: warm the apple juice separately with the cinnamon.'),
       ('Pumpkin Spice Latte', [I('espresso', 60, 'ml'), I('pumpkin', 30), I('cinnamon', 0.25, 'tsp'), I('nutmeg', 0.0625, 'tsp'), I('maple', 1, 'tsp')], 'Whisk the pumpkin purée, spices and maple syrup into the hot coffee.')]
HOT = [h for h in HOT if h[0] != 'Spiced Apple Warmer']


def hot_drink(h, milk, serves) -> Recipe:
    name, hitems, step = h
    items = [I(milk[0], 200, 'ml')] + hitems
    steps = [step, f'Heat the {F[milk[0]].name} in a small pan over medium-low heat for 4 minutes, whisking, until steaming but not boiling.',
             'Pour into a mug, whisking well (or froth it), and serve hot.']
    title = f'{name}' + ('' if milk[0] == 'milk' else f' with {milk[1]}')
    return Recipe(title, 'drink', serves, merge(items), steps, 8, 1, 'hot')


ICED = [('Peach Iced Tea', [I('black_tea', 200, 'ml'), I('peach', 60), I('honey', 1, 'tsp'), I('lemon_juice', 1, 'tsp')]),
        ('Raspberry Iced Tea', [I('black_tea', 200, 'ml'), I('raspberries', 50), I('honey', 1, 'tsp'), I('lemon_juice', 1, 'tsp')]),
        ('Mango Green Iced Tea', [I('green_tea', 200, 'ml'), I('mango', 60), I('honey', 1, 'tsp')]), ('Lemon Ginger Iced Tea', [I('green_tea', 200, 'ml'), I('lemon_juice', 2, 'tsp'), I('ginger', 1, 'tsp'), I('honey', 1, 'tsp')]),
        ('Strawberry Mint Iced Tea', [I('black_tea', 200, 'ml'), I('strawberries', 60), I('mint', 1), I('honey', 1, 'tsp')]), ('Iced Latte', [I('coffee', 80, 'ml'), I('milk', 150, 'ml')]),
        ('Iced Mocha', [I('coffee', 80, 'ml'), I('milk', 150, 'ml'), I('cocoa', 1, 'tsp'), I('sugar', 1, 'tsp')]), ('Mango Lassi', [I('yogurt', 120), I('milk', 60, 'ml'), I('mango', 80), I('cardamom', 0.0625, 'tsp')]),
        ('Strawberry Lassi', [I('yogurt', 120), I('milk', 60, 'ml'), I('strawberries', 80), I('honey', 1, 'tsp')]), ('Orange Lime Cooler', [I('orange_juice', 150, 'ml'), I('lime_juice', 1, 'tsp'), I('mint', 1)]),
        ('Watermelon Mint Cooler', [I('watermelon', 200), I('lime_juice', 1, 'tsp'), I('mint', 1)]), ('Pineapple Ginger Cooler', [I('pineapple', 120), I('coconut_water', 150, 'ml'), I('ginger', 0.5, 'tsp')])]


def iced(d, serves) -> Recipe:
    name, items = d
    blend = any(i.key in ('peach', 'raspberries', 'mango', 'strawberries', 'watermelon', 'pineapple') for i in items)
    steps = ['Make the tea or coffee ahead and let it cool completely.' if any(i.key in ('black_tea', 'green_tea', 'coffee') for i in items) else 'Chill everything well first.',
             ('Blend everything until smooth, then strain if you like it clearer.' if blend else 'Stir everything together.'),
             'Pour over plenty of ice and serve.']
    return Recipe(name, 'drink', serves, merge(items), steps, 10, 1, 'iced')


# ======================================================================== putting it together

def generate(seed: int) -> list[Recipe]:
    rng = random.Random(seed)
    R: list[Recipe] = []
    sv = lambda opts: rng.choice(opts)

    for p, fl, v, s in itertools.product(PROTEINS, FLAVOURS, VEG, STARCHES):
        r = plate(p, fl, v, s, sv([2, 2, 4]))
        if r:
            R.append(r)
    for pr, fl in itertools.product(TRAY_PROTEINS, TRAY_FLAV):
        for vegs in itertools.combinations(ROASTABLE, 3):
            if sum(1 for v in vegs if v[0] in ('potato', 'sweet_potato', 'squash')) > 1:
                continue
            r = traybake(pr, fl, vegs, 4)
            if r:
                R.append(r)
    for shape, sauce, prot, veg in itertools.product(SHAPES, SAUCES, PASTA_PROT, PASTA_VEG):
        r = pasta(shape, sauce, prot, veg, sv([2, 4]))
        if r:
            R.append(r)
    for pr, vegs, sauce, base in itertools.product(STIR_PROT, itertools.combinations(STIR_VEG, 2), STIR_SAUCE, STIR_BASE):
        R.append(stirfry(pr, vegs, sauce, base, sv([2, 4])))
    for pr, veg, base, side in itertools.product(CURRY_PROT, CURRY_VEG, CURRY_BASE, CURRY_SIDES):
        r = curry(pr, veg, base, side, 4)
        if r:
            R.append(r)
    R += chilli_family()
    R += stew_family()

    for pr, grain, tops, dres in itertools.product(BOWL_PROT, GRAINS, itertools.combinations(TOPS, 3), DRESSINGS):
        R.append(bowl(pr, grain, tops, dres, sv([1, 2])))
    for pr, green, tops, crunch, dres in itertools.product(BOWL_PROT, GREENS, itertools.combinations(TOPS, 2), CRUNCH, DRESSINGS):
        R.append(salad(pr, green, tops, crunch, dres, sv([1, 2])))
    for fill, sauce, vegs, tort in itertools.product(WRAP_FILL, WRAP_SAUCE, itertools.combinations(WRAP_VEG, 2), ('tortilla', 'ww_tortilla')):
        R.append(wrap(fill, sauce, vegs, tort, sv([1, 2])))
    for fill, bread, n, toasted in itertools.product(SANDWICH, BREADS, (0, 1, 2), (False, True)):
        for vegs in itertools.combinations(SAND_VEG, n):
            r = sandwich(fill, bread, list(vegs), toasted, 1)
            if r:
                R.append(r)
    for fills in itertools.combinations(Q_FILL, 2):
        for cheese, salsa in itertools.product(Q_CHEESE, (False, True)):
            R.append(quesadilla(fills, cheese, salsa, sv([1, 2])))
    for fills in itertools.combinations(Q_FILL, 3):
        R.append(quesadilla(fills, sv(Q_CHEESE), True, 2))
    for top, sweet, side in itertools.product(JACKET_TOP, (False, True), JACKET_SIDE):
        R.append(jacket(top, sweet, side, sv([1, 2])))

    for main, style, cream, top in itertools.product(SOUP, SOUP_STYLE, SOUP_CREAM, SOUP_TOP):
        r = soup(main, style, cream, top, 4)
        if r:
            R.append(r)
    for green, vegs, crunch, dres in itertools.product(GREENS[:4], itertools.combinations(SIDE_SALAD_VEG, 2), [None] + CRUNCH, DRESSINGS[:6]):
        R.append(side_salad(green, vegs, crunch, dres, 4))
    for top, bread in itertools.product(BRUSCHETTA, [('sourdough', 'Sourdough'), ('ww_bread', 'Whole-Wheat'), ('rye', 'Rye')]):
        R.append(bruschetta(top, bread, 4))

    for style, milk, fr, tops in itertools.product(('hot', 'overnight', 'baked'), MILKS, itertools.combinations(FRUIT, 1), itertools.combinations(TOPPING, 2)):
        R.append(porridge(style, milk, list(fr), list(tops), sv([1, 2])))
    for style, milk, fr, tops in itertools.product(('hot', 'overnight', 'baked'), MILKS, itertools.combinations(FRUIT[:10], 2), itertools.combinations(TOPPING[:9], 1)):
        R.append(porridge(style, milk, list(fr), list(tops), sv([1, 2])))
    for base, fr, crunch, drizzle in itertools.product([('greek', 'Greek'), ('yogurt', 'Natural')], itertools.combinations(FRUIT, 2),
                                                       [('granola', 'Granola', 25, 'g'), ('walnuts', 'Walnuts', 12, 'g'), ('almonds', 'Almonds', 12, 'g'), ('pumpkin_seeds', 'Pumpkin Seeds', 10, 'g'), ('chia', 'Chia', 1, 'tsp')],
                                                       [None, ('honey', 'Honey', 1, 'tsp'), ('maple', 'Maple', 1, 'tsp')]):
        R.append(yogurt_bowl(base, fr, crunch, drizzle, 1))
    for style in ('omelette', 'scramble', 'frittata', 'muffins', 'wrap'):
        for n in (1, 2):
            for fills in itertools.combinations(EGG_FILL, n):
                for side in EGG_SIDE:
                    r = eggs(style, fills, side, 2 if style in ('frittata', 'muffins') else sv([1, 2]))
                    if r:
                        R.append(r)
        for fills in itertools.combinations(EGG_FILL[:12], 3):
            r = eggs(style, fills, None, 4 if style in ('frittata', 'muffins') else 2)
            if r:
                R.append(r)
    for base, fruit, top in itertools.product(PANCAKE, FRUIT, [None, ('maple', 'Maple', 1, 'tsp'), ('honey', 'Honey', 1, 'tsp'), ('greek', 'Greek Yogurt', 40, 'g'), ('pb', 'Peanut Butter', 1, 'tbsp')]):
        R.append(pancakes(base, fruit, top, 2))
    for top, bread, egg in itertools.product(TOAST, [('ww_bread', 'Whole-Wheat'), ('sourdough', 'Sourdough'), ('rye', 'Rye')], TOAST_EGG):
        r = toast(top, bread, egg, 1)
        if r:
            R.append(r)
    for bread, fruit, top in itertools.product([('ww_bread', 'Whole-Wheat'), ('sourdough', 'Sourdough')], FRUIT, [None, ('maple', 'Maple', 1, 'tsp'), ('greek', 'Greek Yogurt', 40, 'g'), ('honey', 'Honey', 1, 'tsp')]):
        R.append(french_toast(bread, fruit, top, 2))
    for fruits, liq, add in itertools.product(itertools.combinations(SMOOTHIE_FRUIT, 2), SMOOTHIE_LIQ[:4], [None, ('granola', 'Granola', 0, 'g')][:1] + SMOOTHIE_ADD[1:5]):
        r = smoothie(list(fruits), liq, add, 1, bowl=True)
        if r:
            R.append(r)

    for butter, adds, flav in itertools.product([('pb', 'Peanut Butter'), ('almond_butter', 'Almond Butter'), ('tahini', 'Tahini')], itertools.combinations(ADDS, 2), BALL_FLAV):
        R.append(energy_balls(butter, adds, flav, 4))
    for parts in itertools.combinations(TRAIL, 3):
        R.append(trail_mix(parts, False, 8))
        if not any(p[0] in ('choc_chips',) for p in parts):
            R.append(trail_mix(parts, True, 8))
    for dip in DIPS:
        for n in (1, 2, 3):
            for dippers in itertools.combinations(DIPPERS, n):
                r = dip_plate(dip, list(dippers), 2)
                if r:
                    R.append(r)
    for a, b in itertools.product(PAIR_A, PAIR_B):
        R.append(fruit_pair(a, b, 1))
    for top in [('Peanut Butter and Banana', [I('pb', 1, 'tbsp'), I('banana', 0.5, 'pc')], 'Spread the rice cakes with peanut butter and top with sliced banana.'),
                ('Avocado and Tomato', [I('avocado', 40), I('cherry_tom', 30)], 'Mash the avocado onto the rice cakes and top with sliced tomatoes and a pinch of salt.'),
                ('Cottage Cheese and Cucumber', [I('cottage', 60), I('cucumber', 30)], 'Spread the cottage cheese on the rice cakes and top with cucumber slices.'),
                ('Hummus and Pepper', [I('hummus', 1.5, 'tbsp'), I('red_pepper', 30)], 'Spread the hummus on the rice cakes and top with sliced pepper.'),
                ('Almond Butter and Strawberry', [I('almond_butter', 1, 'tbsp'), I('strawberries', 40)], 'Spread with almond butter and top with sliced strawberries.'),
                ('Cream Cheese and Smoked Salmon', [I('cream_cheese', 20), I('smoked_salmon', 30)], 'Spread with cream cheese and top with smoked salmon.'),
                ('Ricotta and Honey', [I('ricotta', 40), I('honey', 1, 'tsp')], 'Spread with ricotta and drizzle with honey.'),
                ('Greek Yogurt and Blueberry', [I('greek', 50), I('blueberries', 40)], 'Spread with yogurt and top with blueberries.'),
                ('Peanut Butter and Apple', [I('pb', 1, 'tbsp'), I('apple', 50)], 'Spread with peanut butter and top with thin apple slices.'),
                ('Tuna and Cucumber', [I('tuna_can', 50), I('mayo', 1, 'tsp'), I('cucumber', 20)], 'Mix the tuna and mayonnaise and pile onto the rice cakes with cucumber.')]:
        R.append(rice_cake(top, 1))
    for pr, veg, fruit in itertools.product(BOX_PROT, [d for d in DIPPERS if d[0] not in ('apple',)], PAIR_A):
        R.append(snack_box(pr, veg, fruit, 1))
    for fl in CHICKPEA_FLAV:
        R.append(roast_chickpeas(fl, 4))
    for base, fruit, add in itertools.product(MUFFIN_BASE, MUFFIN_FRUIT, MUFFIN_ADD):
        R.append(muffins(base, fruit, add, 12))
    for adds, sweet in itertools.product(itertools.combinations(ADDS, 2), [('honey', 'Honey'), ('maple', 'Maple')]):
        R.append(oat_bars(adds, sweet, 8))
    for a, b in itertools.product(COT_SWEET, COT_SWEET_B):
        R.append(cottage_bowl(True, a, b, 1))
    for a, b in itertools.product(COT_SAV, COT_SAV_B):
        R.append(cottage_bowl(False, a, b, 1))
    for d in [('Edamame with Sea Salt', [I('edamame', 100), I('salt', 1, 'pinch')]), ('Chilli Garlic Edamame', [I('edamame', 100), I('chili_flakes', 0.125, 'tsp'), I('garlic', 0.5, 'pc'), I('sesame_oil', 0.5, 'tsp')]),
              ('Sesame Soy Edamame', [I('edamame', 100), I('soy', 1, 'tsp'), I('sesame', 1, 'tsp')]), ('Lemon Pepper Edamame', [I('edamame', 100), I('lemon_juice', 1, 'tsp'), I('pepper', 0.25, 'tsp')])]:
        R.append(Recipe(d[0], 'snack', 2, merge(d[1]), ['Boil the edamame in salted water for 4 minutes, then drain.', 'Toss with the seasonings while hot and serve warm or cold.'], 8, 1, 'edamame'))

    for n in (1, 2):
        for fruits in itertools.combinations(CRUMBLE_FRUIT, n):
            for top, sp in itertools.product(CRUMBLE_TOP, SPICE):
                r = crumble(list(fruits), top, sp, 4)
                if r:
                    R.append(r)
    for milk, flav, fruit, top in itertools.product(MILKS + [('coconut_milk', 'Coconut Milk')], CHIA_FLAV, FRUIT, [None, ('almonds', 'Almonds', 8, 'g'), ('granola', 'Granola', 15, 'g'), ('coconut', 'Coconut', 1, 'tsp')]):
        R.append(chia_pudding(milk, flav, fruit, top, 2))
    for base, fr, crunch, drizzle in itertools.product([('greek', 'Greek Yogurt')], itertools.combinations(FRUIT, 2),
                                                       [('granola', 'Granola', 25, 'g'), ('dark_choc', 'Dark Chocolate', 8, 'g'), ('pistachios', 'Pistachios', 10, 'g'), ('hazelnuts', 'Hazelnuts', 10, 'g')],
                                                       [('honey', 'Honey', 1, 'tsp'), ('maple', 'Maple', 1, 'tsp')]):
        R.append(yogurt_bowl(base, fr, crunch, drizzle, 1, meal='dessert'))
    for milk, flav, fruit in itertools.product(MILKS + [('coconut_milk', 'Coconut Milk')], RICE_FLAV, FRUIT):
        if milk[0] == 'coconut_milk' and flav[0] == 'Coconut ':
            continue
        R.append(rice_pudding(milk, flav, fruit, 4))
    for fruit, fill in itertools.product(BAKE_FRUIT, BAKE_FILL):
        R.append(baked_fruit(fruit, fill, 2))
    for flav, top in itertools.product(NICE_FLAV, NICE_TOP):
        R.append(nice_cream(flav, top, 2))
    for n in (3, 4):
        for fruits in itertools.combinations(FRUIT[:14], n):
            for d in FS_DRES:
                R.append(fruit_salad(list(fruits), d, 4))
    for fruits in itertools.combinations(FRUIT[:12], 2):
        for top in [None, ('pistachios', 'Pistachios', 5, 'g'), ('dark_choc', 'Dark Chocolate', 5, 'g'), ('coconut', 'Coconut', 1, 'tsp'), ('granola', 'Granola', 10, 'g')]:
            R.append(yogurt_bark(list(fruits), top, 6))
    for adds in itertools.combinations(ADDS, 2):
        for spice in [None, ('Cinnamon', 'cinnamon', 0.125), ('Ginger', 'ground_ginger', 0.125)]:
            R.append(oat_cookies(adds, spice, 12))
    for flav, add in itertools.product(MUG_FLAV, MUG_ADD):
        R.append(mug_cake(flav, add, 1))
    for fruit, liq, sp in itertools.product(POACH, POACH_LIQ, POACH_SP):
        R.append(poached(fruit, liq, sp, 4))
    for add, flav in itertools.product([None, ('walnuts', 'Walnuts'), ('pecans', 'Pecans'), ('choc_chips', 'Chocolate Chips'), ('raisins', 'Raisins'), ('blueberries', 'Blueberries'), ('cranberries', 'Cranberries')],
                                       [('', []), ('Cinnamon ', [I('cinnamon', 0.1, 'tsp')]), ('Whole-Wheat ', []), ('Chocolate ', [I('cocoa', 1, 'tsp')])]):
        b = banana_bread(add, flav, 10)
        if flav[0] == 'Whole-Wheat ':
            b.items = [Item('ww_flour', i.qty, i.unit) if i.key == 'flour' else i for i in b.items]
        R.append(b)

    for n in (1, 2, 3):
        for fruits in itertools.combinations(SMOOTHIE_FRUIT, n):
            if n == 3 and rng.random() > 0.35:
                continue
            for liq, add in itertools.product(SMOOTHIE_LIQ, SMOOTHIE_ADD):
                if n == 1 and fruits[0][0] != 'banana' and add is None:
                    continue
                r = smoothie(list(fruits), liq, add, sv([1, 2]))
                if r:
                    R.append(r)
    for flav, milk, protein, sweet in itertools.product(SHAKE, MILKS + [('oat', None)][:0], (None, 'whey', 'greek'), [None, ('honey', 'Honey'), ('maple', 'Maple')]):
        R.append(shake(flav, milk, protein, sweet, 1))
    for h, milk in itertools.product(HOT, MILKS):
        R.append(hot_drink(h, milk, 1))
    for d in ICED:
        R.append(iced(d, 2))
    return R


EACH_SIDE = re.compile(r'for (\d+) minutes each side')

TARGET = {'breakfast': 8000, 'lunch': 10000, 'dinner': 10000, 'snack': 7000, 'starter': 5000, 'dessert': 6000, 'drink': 4000}


def pick(recipes: list[Recipe], total: int, seed: int) -> list[Recipe]:
    """One recipe per name; each meal gets its share of `total`, spread evenly over its recipe families
    (so a meal is not all salads), and any share a meal can't fill goes to the meals that have more."""
    rng = random.Random(seed)
    seen: set[str] = set()
    by_meal: dict[str, dict[str, list[Recipe]]] = {}
    for r in recipes:
        k = r.title.lower()
        if k in seen:
            continue
        seen.add(k)
        by_meal.setdefault(r.meal, {}).setdefault(r.family, []).append(r)
    base = sum(TARGET.values())
    want = {m: round(q * total / base) for m, q in TARGET.items()}
    have = {m: sum(len(v) for v in by_meal.get(m, {}).values()) for m in TARGET}
    spare = sum(max(0, want[m] - have[m]) for m in TARGET)
    while spare > 0:
        room = {m: have[m] - want[m] for m in TARGET if have[m] > want[m]}
        if not room:
            break
        share = max(1, spare // len(room))
        for m, r in room.items():
            add = min(r, share, spare)
            want[m] += add
            spare -= add
        for m in TARGET:
            if want[m] > have[m]:
                want[m] = have[m]
    out: list[Recipe] = []
    for m, fams in by_meal.items():
        n = want.get(m, 0)
        pools = {f: rng.sample(v, len(v)) for f, v in fams.items()}
        taken = {f: 0 for f in pools}
        got = 0
        while got < n:
            moved = False
            for f in sorted(pools):
                if taken[f] < len(pools[f]) and got < n:
                    out.append(pools[f][taken[f]])
                    taken[f] += 1
                    got += 1
                    moved = True
            if not moved:
                break
    rng.shuffle(out)
    return out


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('out')
    ap.add_argument('--total', type=int, default=50000)
    ap.add_argument('--seed', type=int, default=7)
    a = ap.parse_args(argv)
    allr = generate(a.seed)
    chosen = pick(allr, a.total, a.seed)
    counts: dict[str, int] = {}
    with open(a.out, 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['', 'title', 'ingredients', 'directions', 'link', 'source', 'NER', 'tags', 'minutes', 'servings', 'difficulty',
                    'image_url', 'image_license', 'image_credit', 'foods'])
        for i, r in enumerate(chosen):
            lines, foods = [], []
            for it in r.items:
                text, usda, grams = it.line(r.serves)
                lines.append(text)
                foods.append([usda, round(grams, 2)])
            counts[r.meal] = counts.get(r.meal, 0) + 1
            steps = [EACH_SIDE.sub(lambda m: f'for {m.group(1)} minutes, then turn and cook for {m.group(1)} minutes more', st) for st in r.steps]
            w.writerow([i, r.title, json.dumps(lines, ensure_ascii=False), json.dumps(steps, ensure_ascii=False), '', 'Nutivili',
                        json.dumps(sorted({F[it.key].name for it in r.items})), json.dumps(TAGS[r.meal]), r.minutes, r.serves, r.difficulty, '', '', '',
                        json.dumps(foods)])
    print(f'Possible recipes: {len(allr):,}. Wrote {len(chosen):,} to {a.out}: ' + ', '.join(f'{m} {n:,}' for m, n in sorted(counts.items())))


if __name__ == '__main__':
    main()
