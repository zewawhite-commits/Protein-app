#!/usr/bin/env python3
"""
Adds purines, tocotrienols, the other tocopherols, hydroxyproline, sulphur and niacin equivalents to public/data/nutrient-details.json.
Run after add-special-tables.py.

  python3 scripts/add-purines-and-more.py <SR Legacy> <Foundation Foods> <CoFID.xlsx> <AFCD profiles.xlsx> <PURINEDATABASEANDDATASOURCES2026.xlsx>

- Purines: USDA and ODS-NIH Database for the Purine Content of Foods, Release 2.0 (adenine + guanine + hypoxanthine + xanthine).
  That table has no food numbers, so MATCH below pairs each of its foods with our records of the same food in the same state, by hand.
  Measurements made in North America come first; the others are used only for foods without one. Several for one food are averaged.
- Tocotrienols and the other tocopherols: USDA SR Legacy, Foundation Foods and AFCD, only where every form was measured.
- Sulphur: the Australian table (AFCD).
- Niacin equivalents: niacin + tryptophan / 60, the standard conversion, where both were measured.
Nothing is guessed: no match, or a part missing, means left blank.
"""
import csv, json, re, sys
import openpyxl

NEW = ['niacinEq', 'otherTocopherols', 'tocotrienols', 'hydroxyproline', 'sulphur', 'purines']
V = r'variety meats and by-products'
MATCH = [
    (rf'Beef, {V}, brain, raw', 'Beef brain, raw'), (rf'(Beef, {V}, heart|Heart, ox), raw', 'Beef heart, raw'), (rf'Beef, {V}, kidneys, cooked, simmered', 'Beef kidney, cooked'),
    (rf'Beef, {V}, kidneys, raw', 'Beef kidney, raw'), (rf'Beef, {V}, liver, raw|Liver, (ox|calf), raw', 'Beef, liver, raw', 'Beef liver, raw'), (rf'Beef, {V}, liver, cooked, .*', 'Beef, liver, cooked'),
    (rf'Beef, {V}, tongue, raw', 'Beef tongue, raw'), (r'Beef, flank, steak, separable lean .*choice, raw', 'Beef flank steak, boneless, choice, raw'),
    (r'Beef, ground, (70|75)% lean.*, raw', 'Beef, ground, 73% lean meat / 27% fat, raw'), (r'Beef, ground, (70|75)% lean.*patty, cooked.*', 'Beef, ground, 73% lean meat / 27% fat, cooked'),
    (r'Beef, ground, (80|85)% lean.*, raw', 'Beef, ground, 80% lean meat / 20% fat, raw'), (r'Beef, ground, (90|93|95)% lean.*, raw', 'Beef, ground, 93% lean meat / 7% fat, raw'),
    (r'Beef, ground, (90|93|95)% lean.*patty, cooked.*', 'Beef, ground, 93% lean meat / 7% fat, cooked'), (r'Beef, sirloin steak, (raw, lean|lean, raw|untrimmed, raw|raw, lean and fat)', 'Beef, sirloin, raw'),
    (r'Beef, brisket, (raw, lean|raw, lean and fat|whole, separable lean (only|and fat).*raw)', 'Beef brisket, raw'), (r'Beef, steak, boneless, fillet or tenderloin, .*raw', 'Beef, tenderloin, raw'),
    (r'Beef, steak, boneless, round, .*raw', 'Beef round (topside), raw'),
    (r'Bread, white', 'Bread, white'), (r'Oats( \(Includes.*)?|Oats, whole grain, .*', 'Oats, plain, whole grain, uncooked'),
    (r'Rice, white, (cooked.*|(long|medium|short)-grain.*, cooked.*|basmati, boiled.*|long grain, boiled.*)', 'Rice, white, cooked'),
    (r'Rice, white, (basmati, raw|long grain, raw|(medium|short)-grain, raw, .*|long-grain, regular, raw, .*)', 'Rice, white, raw'), (r'Wheat flour, whole-grain.*', 'Whole-grain wheat flour'),
    (r'Cheese, american', 'Cheese, American'), (r'Cheese, cottage(, NFS|, plain|, lowfat, [12]% milkfat)?', 'Cheese, cottage'), (r'Cheese, monterey( jack)?', 'Cheese, Monterey Jack'), (r'Cheese, provolone', 'Cheese, Provolone'),
    (r'Cheese, mexican, queso cotija', 'Cheese, queso cotija'), (r'Cheese, fresh, queso fresco', 'Cheese, queso fresco'), (r'Eggs?, chicken, white.*boiled', 'Egg, white, boiled'), (r'Eggs?, chicken, yolk.*boiled', 'Egg, yolk, boiled'),
    (r'Egg, whole, raw, fresh|Eggs?, chicken, whole, raw', 'Egg, chicken, raw'), (r'Milk, reduced fat \(2%\)|Milk, reduced fat, fluid, 2% milkfat, with added vitamin A and vitamin D', 'Milk, 2% fat'), (r'Milk, whole(, 3.25% milkfat, with added vitamin D)?', 'Milk'),
    (r'Yogurt, plain, (low fat|skim milk|whole milk)', 'Yogurt, plain'), (r'Butter, (salted|without salt)|Butter, stick', 'Butter'),
    (r'.*Anchov(y|ies).*canned in oil, drained.*', 'Anchovy, canned'), (r'Fish, anchovy, european, raw', 'Anchovy, raw'), (r'(Fish, catfish, channel, (farmed|wild)|Catfish), raw', 'Catfish, farmed, raw'),
    (r'Fish, catfish, channel, (farmed|wild), cooked, dry heat', 'Catfish, farmed, cooked'), (r'Clams, canned|Mollusks, clam, mixed species, canned, drained solids', 'Clams, canned'), (r'Clams, raw|Mollusks, clam, mixed species, raw', 'Clams, raw'),
    (r'Fish, cod, (Atlantic|Pacific).*, raw.*|Cod, flesh only, raw', 'Cod, mixed species, wild, raw'), (r'Fish, cod, (Atlantic|Pacific), cooked.*', 'Cod, mixed species, wild, cooked'),
    (r'Crustaceans, crab, blue, canned', 'Crab, blue, lump, pasteurized'), (r'Crustaceans, crab, alaska king, raw', 'Crab, red king, raw'), (r'Crustaceans, crab, queen, raw', 'Crab, snow, raw'),
    (r'Fish, herring, (Atlantic|Pacific), raw|Herring, flesh only, raw', 'Herring, raw'), (r'Crustaceans, lobster, northern, cooked, moist heat|Lobster, boiled', 'Lobster, cooked, steamed'), (r'Crustaceans, spiny lobster, mixed species, raw', 'Lobster, spiny, raw'),
    (r'Fish, mackerel, canned|Fish, mackerel, jack, canned, drained solids', 'Mackerel, canned'), (r'Mackerel, raw|Fish, mackerel, Atlantic, raw', 'Mackerel, raw (unspecified)'), (r'Fish, mackerel, spanish, raw', 'Mackerel, Spanish, raw'),
    (r'Oysters, canned|Mollusks, oyster, eastern, canned', 'Oysters, canned'), (r'Mollusks, oyster, (eastern|Pacific).*cooked, moist heat', 'Oysters, cooked, steamed'), (r'Oysters, raw|Mollusks, oyster, (eastern|Pacific).*raw', 'Oysters, raw'),
    (r'(Fish, )?salmon, Atlantic, (farmed|fillet), raw|Salmon, farmed, raw.*', 'Salmon, Atlantic, farmed, raw'), (r'Fish, salmon, Atlantic, farmed, cooked, dry heat', 'Salmon, Atlantic, farmed, cooked'),
    (r'Fish, salmon, canned|Fish, salmon, (pink|sockeye).*canned, drained solids.*', 'Salmon, canned'), (r'Fish, salmon, (raw|(chinook|chum|pink|coho, (wild|farmed)), raw)|Fish, salmon, Atlantic, wild, raw', 'Salmon, mixed species, raw'),
    (r'Fish, salmon, sockeye, raw', 'Salmon, sockeye, wild, raw'), (r'Fish, sardines?, canned|Sardines, canned in .*, drained|Fish, sardine, Atlantic, canned in oil, drained solids with bone', 'Sardine, canned'), (r'Sardines, flesh only, raw|Sardine, Australian, whole, raw', 'Sardine, raw'),
    (r'Mollusks, scallop, mixed species, raw|Scallop, raw', 'Scallops, sea, wild, frozen', 'Scallops, bay, Patagonian, wild, frozen'), (r'Crustaceans, shrimp, (raw|mixed species, raw.*)', 'Shrimp, mixed species, farmed, raw'),
    (r'Crustaceans, shrimp, (cooked|mixed species, cooked, moist heat.*)', 'Shrimp, mixed species, farmed, cooked'), (r'Squid, raw|Squid or calamari, raw|Mollusks, squid, mixed species, raw', 'Squid, raw (unspecified)'),
    (r'Tilapia(, fillet)?, raw|Fish, tilapia, raw', 'Tilapia, farmed, raw'), (r'Fish, tilapia, cooked, dry heat', 'Tilapia, farmed, frozen, cooked'), (r'(Fish, tuna, (light|white)|Tuna), canned in (oil|water|brine).*drained.*', 'Tuna, canned, drained solids'),
    (r'Tuna, yellowfin, fillet, raw|Fish, tuna, fresh, yellowfin, raw', 'Tuna, yellowfin, wild, raw'), (r'Fish, tuna, yellowfin, fresh, cooked, dry heat', 'Tuna, yellowfin, wild, cooked'), (r'Fish, tuna, raw|Tuna, flesh only, raw|Fish, tuna, (fresh, (bluefin|skipjack)|skipjack, fresh), raw', 'Tuna, raw (unspecified)'),
    (r'Fish, whitefish, mixed species, raw', 'Whitefish, raw'), (r'Flying fish, raw', 'Flying fish, raw'), (r'(Fish, monkfish|Monkfish, flesh only), raw', 'Monkfish, raw'), (r'Octopus, raw|Mollusks, octopus, common, raw', 'Octopus, raw'),
    (r'Fish, rockfish, Pacific, mixed species, raw', 'Rockfish (Mebaru), raw'), (r'Fish, roe, mixed species, raw', 'Roe, mixed species, raw'), (r'Fish, smelt, rainbow, raw', 'Smelt, raw'), (r'Mollusks, snail, raw', 'Snails, raw'),
    (r'(Fish, swordfish|Swordfish, flesh only), raw', 'Swordfish (Xiphias), fresh'), (r'Fish, tilefish, raw', 'Tilefish, raw'), (r'Fish, turbot, european, raw', 'Turbot, European, raw'), (r'Fish, yellowtail, mixed species, raw', 'Yellowtail (amberjack), raw'),
    (r'Fish, trout, rainbow, (farmed|wild), raw', 'Trout, rainbow, raw'), (r'Fish, carp, raw', 'Carp, raw'), (r'Fish, sea bass, mixed species, raw', 'Seabass, mixed species, raw'), (r'Fish, sablefish, raw', 'Sablefish meat, raw'), (r'Eel, conger, flesh only, raw', 'Conger eel, fresh'),
    (r'Fish, eel, mixed species, raw', 'Eel, Japanese, raw'),
    (r'Blackberr(ies|y), raw', 'Blackberries, raw'), (r'Blueberr(ies|y), raw', 'Blueberries, raw'), (r'Grapes, red or green.*raw', 'Grapes, red, seedless, raw'), (r'Pineapple(, peeled)?, raw(, all varieties)?', 'Pineapple, raw'),
    (r'Avocados?, raw.*|Avocado, hass, raw', 'Avocado, raw'), (r'Bananas?, raw', 'Bananas, raw'), (r'Strawberr(ies|y), raw', 'Strawberries, raw'),
    (rf'Heart, lamb, raw|Lamb, {V}, heart, raw', 'Lamb heart, raw'), (rf'Liver, lamb, raw|Lamb, {V}, liver, raw', 'Lamb liver, raw'), (r'(Bison, ground, grass-fed|Game meat ?, bison, ground), raw', 'Bison, ground, raw'),
    (r'Lamb, (loin|chump) chops?, (lean|untrimmed|raw, lean.*)(, raw)?', 'Lamb, chops, raw'), (r'Lamb, ground, raw', 'Lamb, ground, raw'),
    (r'Beans, black turtle, mature seeds, canned', 'Beans, black, canned'), (r'Beans, navy, mature seeds, canned', 'Beans, navy, canned'), (r'Beans, pinto, canned, drained solids', 'Beans, pinto, canned'), (r'Beans, pinto, (dried|mature seeds), raw', 'Beans, pinto, dried, raw'),
    (r'Beans, kidney, red, mature seeds, canned, drained solids.*', 'Beans, kidney, dark red, canned'), (r'Beans, adzuki, mature seeds, raw', 'Beans, adzuki, dried, raw'), (r'Beans, great northern, mature seeds, raw', 'Beans, great northern, dried, raw'),
    (r'Beans, cranberry \(roman\), mature seeds, raw', 'Beans, cranberry, dried, raw'), (r'Beans, small white, mature seeds, raw', 'Beans, small white, dried, raw'), (r'Cowpeas, common \(blackeyes.*mature seeds, raw', 'Blackeye peas, dried, raw'),
    (r'Cowpeas, common \(blackeyes.*mature seeds, canned, plain', 'Blackeye peas, canned'), (r'Chickpeas \(garbanzo beans, bengal gram\), mature seeds, raw', 'Chickpeas (garbanzo beans), dried, raw'),
    (r'Chickpeas \(garbanzo beans, bengal gram\), mature seeds, canned, drained.*|Chickpea, canned, drained', 'Chickpeas (garbanzo beans), canned'), (r'Chickpeas \(garbanzo beans, bengal gram\), mature seeds, cooked, boiled.*', 'Chickpeas (garbanzo beans), cooked'),
    (r'Lentils, (raw|red, split, dried, raw|green and brown, whole, dried, raw|pink or red, raw)', 'Lentils, dried, raw'), (r'Lima beans, large, mature seeds, raw', 'Lima beans, large, dried, raw'), (r'Lima beans, thin seeded \(baby\), mature seeds, raw', 'Lima beans, baby, dried, raw'),
    (r'Peas, green, canned.*drained solids.*', 'Peas, green, sweet, canned'), (r'Peas, (green, )?split,( mature seeds| dried)?,? ?raw', 'Peas, split, dried, raw'), (r'Peas, green, raw|Green peas, raw|Pea, green, fresh, raw', 'Peas, green'),
    (r'Broadbeans \(fava beans\), mature seeds, raw|Beans, broad, dried, raw', 'Broad beans, dried, raw'), (r'Soybeans, mature seeds, raw', 'Soybeans, dried, raw'), (r'Natto', 'Soybean, fermented (Natto)'), (r'Okara', 'Bean curd lees (Okara)'),
    (r'Nuts, almonds', 'Almonds, whole, raw'), (r'Nuts, cashew nuts, raw|Nut, cashew, raw, unsalted', 'Cashews, raw'), (r'Peanuts, (spanish|valencia|virginia|all types), raw', 'Peanuts, raw'), (r'Peanut butter, smooth style, with(out)? salt.*', 'Peanut butter, creamy'),
    (r'Nuts, pistachio nuts, raw|Nut, pistachio, raw, unsalted', 'Pistachio nuts, raw'), (r'Nuts, walnuts, english', 'Walnuts, English, halves, raw'), (r'(Chia seeds|Seeds, chia seeds, dried|Seed, chia, dried)', 'Chia seeds'),
    (rf'Pork, fresh, {V}, liver, raw', 'Pork, liver, raw'), (rf'Pork, fresh, {V}, heart, raw', 'Pork heart, raw'), (rf'Pork, fresh, {V}, kidneys, raw', 'Pork kidney, raw'), (rf'Pork, fresh, {V}, tongue, raw', 'Pork tongue, raw'),
    (r'Pork, cured, bacon, unprepared', 'Pork, cured, bacon, unprepared'), (r'Pork, cured, bacon, cooked, (baked|microwaved)|Pork, cured, bacon, pre-sliced, cooked, pan-fried', 'Pork, cured, bacon, cooked'), (r'Pork, fresh, ground, raw|Pork, ground, .*fat, raw', 'Pork, ground, raw'),
    (r'Pork, fresh, loin, tenderloin, separable lean (only|and fat), raw', 'Pork loin, tenderloin, boneless, raw'), (r'Pork, fresh, loin, center loin \(chops\), boneless, separable lean only, raw', 'Pork loin, boneless, skinless, raw'),
    (r'Chicken, gizzard, all classes, raw', 'Chicken, gizzards, raw', 'Chicken gizzard, raw'), (r'Chicken, gizzard, all classes, cooked, simmered', 'Chicken, gizzards, cooked'), (r'Chicken, heart, all classes, raw', 'Chicken heart, raw'),
    (r'Liver, chicken, raw|Chicken, liver(, all classes)?, raw', 'Chicken liver, raw'), (r'Chicken, broilers? or fryers, breast, skinless, boneless, meat only, raw|Chicken, breast, lean flesh, raw', 'Chicken breast, boneless, skinless, raw', 'Chicken breast, raw'),
    (r'Chicken, broilers? or fryers, breast, (skinless, boneless, )?meat only, cooked, (roasted|braised|grilled)', 'Chicken breast, boneless, skinless, cooked', 'Chicken breast, roasted'),
    (r'Chicken, drumstick, lean flesh, raw|Chicken, broilers or fryers, dark meat, drumstick, meat only, raw', 'Chicken drumstick, raw'), (r'Chicken, thigh, lean flesh, raw|Chicken, broilers or fryers, dark meat, thigh, meat only, raw', 'Chicken thigh, raw'),
    (r'Chicken, broilers or fryers, (dark meat, )?thigh, meat only, cooked, roasted', 'Chicken thigh, roasted'), (r'Chicken, skin(, composite)?, raw|Chicken, skin \(drumsticks and thighs\), raw', 'Chicken skin, raw'), (r'Chicken, ground, raw', 'Chicken, ground, raw'),
    (r'Chicken, wing, lean flesh, raw', 'Chicken wing, raw'), (r'Chicken, leg quarter, raw, meat and skin|Chicken, broilers or fryers, leg, meat (only|and skin), raw', 'Chicken leg, raw'), (r'Turkey, ground(, (85|93)% lean, .* fat|, fat free)?, raw', 'Turkey, ground, raw'),
    (r'Frankfurter, beef, heated', 'Frankfurter, beef, heated'), (r'Frankfurter, beef, unheated', 'Frankfurter, beef, unheated'), (r'Frankfurter, meat, heated', 'Frankfurter, mixed meat, heated'), (r'Frankfurter, meat', 'Frankfurter, mixed meat, unheated'),
    (r'Salami, dry or hard, pork, beef', 'Salami, dry or hard, pork, beef'), (r'Prosciutto|Ham, prosciutto', 'Prosciutto (Parma ham)'),
    (r'Asparagus(, green)?, raw', 'Asparagus, raw'), (r'Brussels sprouts?(, fresh)?, raw', 'Brussels sprouts, raw'), (r'Cabbage, chinese \(pak-choi\), raw', 'Cabbage, bok choy, raw'), (r'Cauliflower(, fresh)?, raw', 'Cauliflower, raw'), (r'Collards, raw', 'Collards, raw'),
    (r'Mushrooms(, white)?, raw|Mushrooms, white, raw', 'Mushrooms (not further specified), raw'), (r'Mushrooms, canned, drained solids', 'Mushrooms, canned'), (r'Mushrooms, shiitake, raw', 'Mushroom, shiitake, raw', 'Mushrooms, shiitake, raw', 'Shiitake, raw'),
    (r'Mushrooms, enoki, raw', 'Mushroom, enokitake, raw', 'Mushrooms, enokitake, raw'), (r'Mushrooms, maitake, raw', 'Mushroom, maitake, raw', 'Mushrooms, maitake, raw'), (r'Squash, winter, butternut, raw', 'Squash, winter, butternut, raw'),
    (r'Miso', 'Miso'), (r'Soy sauce made from soy and wheat \(shoyu\)', 'Soy sauce made from soy and wheat (shoyu)'), (r'Tofu, raw, (firm|regular), prepared with calcium sulfate|Tofu, soft, prepared with calcium sulfate and magnesium chloride \(nigari\)', 'Tofu, raw (nigari)'),
    (r'Tofu, dried-frozen \(koyadofu\)(, prepared with calcium sulfate)?', 'Tofu, dried-frozen (koyadofu)'), (r'Soy milk, (sweetened|unsweetened)', 'Soy milk'), (r'Barley, pearled, raw|Barley, pearl, raw', 'Barley, raw'), (r'Buckwheat flour, whole-groat', 'Buckwheat flour'),
    (r'Rice bran, crude', 'Rice bran'), (r'Wheat flour, white, bread, enriched|Wheat flours, bread, unenriched', 'Bread flour'), (r'Noodles, japanese, soba, cooked|Noodle, soba, boiled, drained', 'Soba (buckwheat noodles)'),
    (r'Beverages, tea, green, brewed, regular', 'Green tea beverage'), (r'Pate, liver', 'Pate, liver'),
]


def num(v):
    s = str('' if v is None else v).strip().strip('[]')
    if s.lower() in ('tr', 'trace'):
        return 0.0
    try:
        return float(s)
    except ValueError:
        return None


def short(v):
    return '' if v is None else f'{float(f"{v:.3g}"):.4f}'.rstrip('0').rstrip('.') or '0'


def usda(folder, keep=None):
    want = {'1167', '1210', '1125', '1126', '1127', '1128', '1129', '1130', '1131', '1228'}
    out = {}
    for r in csv.DictReader(open(f'{folder}/food_nutrient.csv', newline='')):
        if r['nutrient_id'] in want and (keep is None or r['fdc_id'] in keep) and num(r['amount']) is not None:
            out.setdefault(f"usda:{r['fdc_id']}", {})[r['nutrient_id']] = num(r['amount'])
    return out


def purine_table(path):
    tables = [{}, {}]
    wb = openpyxl.load_workbook(path, read_only=True)
    for at, name in enumerate(wb.sheetnames[:2]):
        for r in list(wb[name].iter_rows(values_only=True))[5:]:
            v = [r[i] for i in (2, 6, 10, 14)]
            if r[0] and all(isinstance(x, (int, float)) for x in v):
                n = re.sub(r'[⧗§ƗᚻᛒÞ]|,\s*$', '', str(r[0])).strip(' ,')
                tables[at].setdefault(re.sub(r'(?<=[a-z])\d$', '', n), []).append(sum(v))
    return tables


def main(sr, fd, cof, afc, pur):
    got = {}
    foundation = {r['fdc_id'] for r in csv.DictReader(open(f'{fd}/foundation_food.csv'))}
    for src in (usda(fd, foundation), usda(sr)):
        for i, v in src.items():
            row = got.setdefault(i, {})
            if '1167' in v and '1210' in v:
                row['niacinEq'] = v['1167'] + v['1210'] * 1000 / 60
            if all(k in v for k in ('1125', '1126', '1127')):
                row['otherTocopherols'] = v['1125'] + v['1126'] + v['1127']
            if all(k in v for k in ('1128', '1129', '1130', '1131')):
                row['tocotrienols'] = v['1128'] + v['1129'] + v['1130'] + v['1131']
            if '1228' in v:
                row['hydroxyproline'] = v['1228'] * 1000
    wb = openpyxl.load_workbook(cof, read_only=True)
    rows = list(wb[next(s for s in wb.sheetnames if s.strip() == '1.5 Vitamins')].iter_rows(values_only=True))
    at = {str(c).strip(): i for i, c in enumerate(rows[1]) if c}
    for r in rows[3:]:
        n, t = num(r[at['NIAC']]), num(r[at['TRYP60']])
        if r[0] and n is not None and t is not None:
            got[f'cofid:{str(r[0]).strip()}'] = {'niacinEq': n + t}
    rows = list(openpyxl.load_workbook(afc, read_only=True)['All solids & liquids per 100 g'].iter_rows(values_only=True))
    head = [re.sub(r'\s+', ' ', str(h or '')).strip().lower() for h in rows[2]]
    n, t = head.index('niacin (b3) (mg)'), head.index('tryptophan (mg)')
    toco, sul = [head.index(f'{x} tocopherol (mg)') for x in ('beta', 'gamma', 'delta')], head.index('sulphur (s) (mg)')
    for r in rows[3:]:
        if not r[0]:
            continue
        row = got.setdefault(f'afcd:{str(r[0]).strip()}', {})
        if num(r[n]) is not None and num(r[t]) is not None:
            row['niacinEq'] = num(r[n]) + num(r[t]) / 60
        if all(num(r[i]) is not None for i in toco):
            row['otherTocopherols'] = sum(num(r[i]) for i in toco)
        if num(r[sul]) is not None:
            row['sulphur'] = num(r[sul])

    home, abroad = purine_table(pur)
    prefix = {'s': 'usda', 'f': 'usda', 'u': 'cofid', 'a': 'afcd'}
    foods = [(f'{prefix[r[10]]}:{r[0]}', r[1]) for f in ('foods', 'foods-more') for r in json.load(open(f'public/data/{f}.json'))['foods'] if r[10] in prefix]
    used, matched = set(), 0
    for pattern, *names in MATCH:
        vals = [v for n in names if n for v in home.get(n, [])] or [v for n in names if n for v in abroad.get(n, [])]
        if not vals:
            if names[0]:
                print('no value for', names)
            continue
        hits = [(i, n) for i, n in foods if re.fullmatch(pattern, n, re.I)]
        if not hits:
            print('no food for', names[0])
        if '-v' in sys.argv:
            print(round(sum(vals) / len(vals)), names[0], '=>', ' | '.join(n[:80] for _, n in hits))
        for i, _ in hits:
            if i in used:
                print('twice:', i, _)
            used.add(i)
            matched += 1
            got.setdefault(i, {})['purines'] = sum(vals) / len(vals)

    path = 'public/data/nutrient-details.json'
    d = json.load(open(path))
    old = d['keys']
    keys = [k for k in old if k not in NEW]
    count = dict.fromkeys(NEW, 0)
    mine = {i for i, _ in foods}
    for i in list(d['rows']) + [i for i in got if i in mine and i not in d['rows']]:
        cells = dict(zip(old, d['rows'].get(i, '').split(',')))
        row = got.get(i, {})
        for k in NEW:
            count[k] += i in mine and k in row
        d['rows'][i] = ','.join([cells.get(k, '') for k in keys] + [short(row.get(k)) for k in NEW]).rstrip(',')
    d['keys'] = keys + NEW
    json.dump(d, open(path, 'w'), separators=(',', ':'), ensure_ascii=False)
    print(count, 'of', len(mine))


if __name__ == '__main__':
    main(*sys.argv[1:6])
