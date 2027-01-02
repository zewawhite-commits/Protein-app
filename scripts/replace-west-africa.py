#!/usr/bin/env python3
"""
One-off: takes the FAO West African table (non-commercial licence) out of the app's food files.

  python3 -I scripts/replace-west-africa.py <SR Legacy csv folder> <fonio json from FoodData Central> <redirects.json> <where to write the before/after list>

- Every dish that used one of its records is worked out again from the stand-ins in scripts/free-ingredients.json.
- Adds two USDA records (fonio, dried smelt) and a few foods worked out from USDA records (yam flour, kenkey…).
- Old ids point to the same food in a free table where there is a true match; the rest are gone.
"""
import csv, json, re, sys
ROOT = __file__.rsplit('/scripts/', 1)[0]
D = ROOT + '/public/data/'
A = json.load(open(D + 'foods.json')); M = json.load(open(D + 'foods-more.json'))
T = json.load(open(ROOT + '/scripts/free-ingredients.json'))
X = A['extraFields']; NX = len(X)
ID = {'protein': 1003, 'fat': 1004, 'carbs': 1005, 'fiber': 1079, 'sugar': 2000, 'satFat': 1258, 'cholesterol': 1253, 'sodium': 1093, 'potassium': 1092,
      'calcium': 1087, 'iron': 1089, 'magnesium': 1090, 'zinc': 1095, 'vitA': 1106, 'vitC': 1162, 'vitD': 1114, 'vitB12': 1178, 'folate': 1177, 'vitE': 1109, 'vitK': 1185,
      'thiamin': 1165, 'riboflavin': 1166, 'niacin': 1167, 'vitB6': 1175, 'phosphorus': 1091, 'monoFat': 1292, 'polyFat': 1293, 'pantothenic': 1170, 'biotin': 1176,
      'selenium': 1103, 'copper': 1098, 'manganese': 1101, 'iodine': 1100, 'transFat': 1257, 'starch': 1009}
cat = {v: int(k) for k, v in A['categories'].items()}
r = lambda v, d=2: None if v is None else round(v, d)

def official(key, name, category, state, src, kcal, n):
    return [key, name, cat[category], state, r(n.get(1003)), r(kcal, 0), r(n.get(1004)), r(n.get(1005)), r(n.get(1079)), [], src, [r(n.get(ID[x])) if x in ID else None for x in X]]
fon = json.load(open(sys.argv[2])); fn = {x['nutrient']['id']: x['amount'] for x in fon['foodNutrients'] if x.get('amount') is not None}
sm = {}
with open(sys.argv[1] + '/food_nutrient.csv', newline='') as f:
    for row in csv.DictReader(f):
        if row['fdc_id'] == '167654': sm[int(row['nutrient_id'])] = float(row['amount'])
FISH = next(c for c in cat if c.startswith('Finfish'))
for f in A['foods']:
    if f[10] == 'n': f[2] = cat['Beef Products']
new = [official(2710829, 'Fonio, grain, dry, raw', 'Cereal Grains and Pasta', 'raw', 'd', fn.get(2048), fn),
       official(167654, 'Smelt, dried', FISH, 'dry', 's', sm.get(1008), sm)]

old = {f[0]: f for f in A['foods'] if f[10] == 'w'}
by = {str(f[0]): f for f in A['foods'] if f[10] not in 'rw'}
by.update({str(f[0]): f for f in new})
TAG = {'s': 'USDA', 'f': 'USDA', 'd': 'USDA', 'u': 'UK', 'a': 'AU', 'r': 'MADE', 'n': 'NG'}

def work_out(parts, yld, unknown=()):
    """parts: [(grams, record)] → the values per 100 g; unknown when a tenth of the weight has no figure."""
    tot = sum(g for g, _ in parts)
    def val(get):
        s = miss = 0
        for g, f in parts:
            v = get(f)
            if v is None: miss += g
            else: s += v * g / 100
        return None if miss / tot > .1 else s * 100 / yld
    base = [val(lambda f, i=i: f[i]) for i in range(4, 9)]
    extra = [None if X[k] in unknown else r(val(lambda f, k=k: f[11][k] if f[11] else None)) for k in range(NX)]
    return [r(base[0]), r(base[1], 0), r(base[2]), r(base[3]), r(base[4])], extra

for m in T['made']:
    parts = [(g, by[k]) for k, g in m['from']]
    base, extra = work_out(parts, 1000, m.get('unknown', ()))
    note = f"Worked out from {m['why']}, per 1000 g: " + '; '.join(f'{g} g {f[1]} [{TAG[f[10]]} {f[0]}]' for g, f in parts)
    row = [m['id'], m['name'], cat[m['cat']], m['state'], *base, m.get('portions', []), 'r', extra, note]
    by[m['id']] = row; new.append(row)

changed = []
PART = re.compile(r'([\d.]+) g (.+?) \[(USDA|FAO) ([^\]]+)\](?=;|$)')
for f in A['foods'] + M['foods']:
    if f[10] != 'r' or len(f) < 13: continue
    head, body = re.match(r'(.*?per [\d.]+ g[^:]*: )(.*)$', f[12], re.S).groups()
    found = PART.findall(body); assert found and '; '.join(f'{g} g {n} [{t} {k}]' for g, n, t, k in found) == body, f[12]
    if not any(t == 'FAO' for _, _, t, _ in found):
        f[12] = head + '; '.join(f'{g} g {n} [{TAG[by[k][10]]} {k}]' for g, n, t, k in found); continue
    parts, text, unknown, heavy = [], [], set(), 0
    tot = sum(float(g) for g, *_ in found)
    for g, n, t, k in found:
        if t == 'USDA': parts.append((float(g), by[k])); text.append(f'{g} g {n} [{TAG[by[k][10]]} {k}]'); continue
        for key, per, *label in T['use'][k]:
            rec = by[key]; w = round(float(g) * per, 1); w = int(w) if w == int(w) else w
            parts.append((w, rec)); text.append(f"{w} g {label[0] if label else rec[1]} [{TAG[rec[10]]} {key}]")
        if float(g) / tot > .02: unknown |= set(T['unknown'].get(k, ()))
    was = f[4:9] + [f[11][X.index('iron')], f[11][X.index('vitA')]]
    base, extra = work_out(parts, float(re.search(r'per ([\d.]+) g', head)[1]), unknown)
    f[4:9] = base; f[11] = extra; f[12] = head + '; '.join(text)
    changed.append((f[0], f[1].split(' (')[0], was, base))

A['foods'] = [f for f in A['foods'] if f[10] != 'w'] + new
ids = {f'{f[10]}:{f[0]}' for f in A['foods']}
red = json.load(open(sys.argv[3]))
A['redirects'] = {**{k: v for k, v in A['redirects'].items() if not v.startswith('w:')}, **{f'w:{k}': v for k, v in red.items() if k in old}}
for k, v in list(A['redirects'].items()):
    while v in A['redirects']: v = A['redirects'][v]
    A['redirects'][k] = v
    assert v in ids, (k, v)
del A['sources']['w']
A['sources']['d'] = {'name': 'USDA FoodData Central — Foundation Foods', 'release': '2024-10-31', 'citation': 'U.S. Department of Agriculture, Agricultural Research Service. FoodData Central: Foundation Foods, 2024.'}
A['sources']['r'].update(name='Standard recipes from official ingredient records', citation='Dish values worked out from the listed USDA, UK and Australian ingredient records, weighted by grams and divided by cooked weight.')
# Pack sizes printed on the packet, as scripts/build-typical-portions.mjs gives them (dry noodles: that is what the packet weighs).
for f in A['foods']:
    if re.match(r'Noodle, wheat, instant, (un)?flavoured, dry', f[1]): f[9] = [['1 pack (as sold)', 70], ['1 super pack (as sold)', 120]]
used = {str(f[2]) for f in A['foods'] + M['foods']}
A['categories'] = {k: v for k, v in A['categories'].items() if k in used}
dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':'))
open(D + 'foods.json', 'w').write(dump(A)); open(D + 'foods-more.json', 'w').write(dump(M))

reg = json.load(open(ROOT + '/scripts/recipe-ids.json'))
for m in T['made']: reg['ids'][m['name'].split(' (')[0]] = m['id']
open(ROOT + '/scripts/recipe-ids.json', 'w').write(json.dumps(reg, ensure_ascii=False, indent=1) + '\n')
N = json.load(open(D + 'nutrient-details.json'))
N['rows'] = {k: v for k, v in N['rows'].items() if not k.startswith('wafct:')}
N['about'] = N['about'].replace(', UK CoFID, Australian AFCD and the FAO West African table', ', UK CoFID and Australian AFCD')
open(D + 'nutrient-details.json', 'w').write(dump(N))
json.dump(changed, open(sys.argv[4], 'w'))
print(len(changed), 'dishes worked out again;', len(old), 'records removed;', sum(k.startswith('w:') for k in A['redirects']), 'old ids redirected')
