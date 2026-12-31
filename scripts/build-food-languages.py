"""Builds public/data/food-languages.json: everyday foods in other languages -> the English food they open.

Words come from Open Food Facts' public ingredient and category lists (ODbL), which people who speak each
language keep up to date. Run with the folder holding ingredients.json and categories.json, downloaded from
https://world.openfoodfacts.org/data/taxonomies/ :   python3 -I scripts/build-food-languages.py <folder>

A word is left out when it means something else in English, or two different foods in two languages.
"""
import json, os, re, sys, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LANGS = 'fr it de es pt nl pl sv da nb fi ro cs sk hu bg hr sr sl el ru uk tr ar fa he hi ur bn ta ja zh ko id ms vi th sw af ca'.split()
# Our name | the source's name, when it's another one.
FOODS = """apple|banana|orange|mango|strawberries|blueberries|grapes|pineapple|watermelon|avocado|kiwi=kiwifruit|pear|peach|papaya|pomegranate|dates|lemon|lime|coconut|cherries|plum|apricot|fig|raspberries|blackberries|cranberries|melon|guava|lychee|passion fruit|grapefruit|tangerine
broccoli|carrots|tomato|cucumber|spinach|onion|lettuce|potato|sweet potato|cabbage|mushrooms|eggplant=aubergine|zucchini|cauliflower|okra|corn|garlic|ginger|plantain|cassava|yam|beetroot|radish|celery|asparagus|leek|kale|bell pepper|chili pepper|pumpkin|artichoke|brussels sprouts|turnip|green beans|parsley|coriander|basil|mint|seaweed|olives
chicken|chicken breast|chicken thigh|turkey|beef|ground beef=minced beef|pork|lamb|veal|rabbit|bacon|ham|sausage|salami|chorizo|duck|goat|liver
fish|salmon|tuna|cod|sardines|mackerel|tilapia|trout|shrimp|crab|squid|mussels|sea bass=bass|lobster|octopus|oysters|clams|anchovies|herring|eel
egg|egg white|egg yolk|milk|whole milk|skimmed milk|soy milk|oat milk|almond milk|coconut milk|yogurt|greek yogurt|cheese|cheddar|mozzarella|feta|cottage cheese|cream cheese|goat cheese|parmesan=parmigiano reggiano|ricotta|gouda|brie|butter|cream|sour cream|kefir
bread|white bread|rye bread|sourdough|bagel=bagels|pita bread=pita|tortilla|naan|oats|porridge|granola=granolas|cornflakes=corn flakes|muesli|crackers=crackers (appetizers)|pancakes|waffles|croissant|flour|cornmeal|semolina|buckwheat
rice|white rice|brown rice|basmati rice|jasmine rice|pasta|spaghetti|noodles|couscous|quinoa|bulgur|barley|millet
beans|lentils|chickpeas|kidney beans|black beans|green peas|edamame|tofu|tempeh|pinto beans|soybeans=soya bean|broad beans|mung beans
almonds|cashews=cashew nuts|walnuts|peanuts|pistachios|hazelnuts|peanut butter|chia seeds|flaxseed=flax seed|sunflower seeds|pumpkin seeds|sesame seeds|pecans=pecan nuts|macadamia nuts|pine nuts|brazil nuts|raisins|prunes
olive oil|sunflower oil|vegetable oil|coconut oil|sesame oil|ghee|margarine|mayonnaise
water|coffee|tea|green tea|orange juice|apple juice|cola|lemonade|coconut water|hot chocolate=hot chocolates
honey|sugar|jam|ketchup|mustard|soy sauce|salsa|hummus|tomato sauce|vinegar|salt|black pepper|cinnamon|turmeric|cumin|maple syrup
chocolate|dark chocolate|milk chocolate|cocoa powder|popcorn|cookies=biscuits|cake=cakes|donuts=doughnuts|ice cream|pizza|soup|salad"""
# Words that are something else in an English (or international) food search.
NOT = set('pain latte raisin chai sale mais the chips gem pan mole coco burro tuna sal ail lima note mus son port bar pie toast kaki pepperoni peperoni marmalade marmelade kuchen batata crema creme salsa sauce granola man kumara lok san all and tang api tok mata chili chile chiles chilli maki tom orzo pasteles sopes roti pani manna glass gelato prosciutto torta tarta garam salata chevre rind lam kuku fideo gachas air sua peru sos kari pilaf plov kebab curry'.split())

def tidy(s):
    return re.sub(r'\s+', ' ', unicodedata.normalize('NFC', s).lower().strip())
def plain(s):
    return unicodedata.normalize('NFC', ''.join(c for c in unicodedata.normalize('NFKD', s) if not unicodedata.combining(c)))

def main(folder):
    books = [json.load(open(os.path.join(folder, f), encoding='utf-8')) for f in ('ingredients.json', 'categories.json')]
    index, english = {}, set()
    for n, b in enumerate(books):
        for e in b.values():
            for w in [e.get('name', {}).get('en', '')] + e.get('synonyms', {}).get('en', []):
                if w:
                    index.setdefault((n, tidy(w)), e); english.add(plain(tidy(w)))
    claims, missing, foods = {}, [], []
    ours_all = {i.split('=')[0] for i in FOODS.replace('\n', '|').split('|')}; english |= ours_all
    # A dish or food the app already has under exactly this name keeps its own results.
    for f in ('foods.json', 'foods-more.json'):
        for row in json.load(open(os.path.join(ROOT, 'public/data', f), encoding='utf-8'))['foods']:
            m = re.match(r'^(.*?)(?: \((.*)\))?$', row[1])
            english |= {plain(tidy(n)) for n in [m.group(1)] + (m.group(2) or '').split(', ') if n}
    for item in FOODS.replace('\n', '|').split('|'):
        ours, _, theirs = item.partition('='); t = theirs or ours; foods.append(ours)
        forms = dict.fromkeys([t, t + 's', t + 'es', re.sub(r's$', '', t), re.sub('ies$', 'y', t), re.sub('oes$', 'o', t)])
        entries = [index[(n, f)] for n in (0, 1) for f in forms if (n, f) in index]
        if not entries: missing.append(ours)
        seen = {id(e): e for e in entries}.values()
        for e in seen:
            for lang in LANGS:
                name = e.get('name', {}).get(lang)
                for rank, w in [(0, name)] * bool(name) + [(1, s) for s in e.get('synonyms', {}).get(lang, [])]:
                    w = tidy(w); latin = bool(re.match(r'^[\u0000-\u024f\u1e00-\u1eff]+$', w))
                    if len(w) > 28 or re.search(r'[0-9(),:/%*]', w) or (latin and len(w) < 3) or plain(w) in NOT or plain(w) in english: continue
                    claims.setdefault(w, {}); claims[w][ours] = min(rank, claims[w].get(ours, 9))
    out, clash = {f: [] for f in foods}, []
    for w, c in claims.items():
        best = min(c.values()); top = [f for f, r in c.items() if r == best]
        if len(top) > 1: clash.append((w, top)); continue
        out[top[0]].append(w)
    path = os.path.join(ROOT, 'public/data/food-languages.json')
    json.dump({'source': 'Open Food Facts ingredient and category lists (ODbL)', 'words': {f: ', '.join(sorted(v)) for f, v in out.items() if v}}, open(path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(len(foods), 'foods;', sum(map(len, out.values())), 'words;', os.path.getsize(path) // 1024, 'KB; missing', missing, '; none', [f for f, v in out.items() if not v])
    print('two meanings, left out:', len(clash), clash[:60])

main(sys.argv[1])
