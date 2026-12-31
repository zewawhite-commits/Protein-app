#!/usr/bin/env python3
"""
Builds public/data/nutrient-details.json: the detailed nutrients (amino acids, single sugars, fatty acids,
carotenoids, choline, trace minerals and more) for the foods in the app, copied from the same official tables
the foods came from. Nothing is estimated: a value a table doesn't give is left out, never written as 0.

  python3 scripts/build-nutrient-details.py <SR Legacy> <FNDDS> <Foundation Foods> <CoFID.xlsx> <AFCD profiles.xlsx> <WAFCT.xlsx>

Dishes aren't listed: the app works theirs out from their ingredients (src/lib/nutrientDetails.ts).
18:3 and 18:2 that a USDA record doesn't split are counted as ALA and linoleic acid, as USDA's own food pages do.
Lutein is USDA's lutein + zeaxanthin; tables that list lutein alone are left out so the two never mix.
Vitamin K2 is menaquinone-4, the only form USDA measures. Phytate comes from the FAO West African table.
"""
import csv, json, re, sys
import openpyxl

AMINO = ['histidine', 'isoleucine', 'leucine', 'lysine', 'methionine', 'phenylalanine', 'threonine', 'tryptophan', 'valine',
         'alanine', 'arginine', 'asparticAcid', 'cystine', 'glutamicAcid', 'glycine', 'proline', 'serine', 'tyrosine']
KEYS = ['solubleFiber', 'insolubleFiber', 'glucose', 'fructose', 'sucrose', 'lactose', 'maltose', 'galactose', 'resistantStarch',
        'ala', 'epa', 'dha', 'dpa', 'linoleic', 'arachidonic',
        'retinol', 'betaCarotene', 'vitD2', 'vitD3', 'vitK2', 'folicAcid',
        'chloride', 'chromium', 'molybdenum', 'fluoride',
        *AMINO,
        'choline', 'betaine', 'alphaCarotene', 'cryptoxanthin', 'lycopene', 'lutein', 'phytosterols', 'caffeine', 'theobromine', 'oxalate', 'phytate', 'foodWater']

# key: (USDA nutrient ids in order of preference, multiplier to the app's unit)
USDA = {
    'solubleFiber': (['1082'], 1), 'insolubleFiber': (['1084'], 1), 'glucose': (['1011'], 1), 'fructose': (['1012'], 1), 'sucrose': (['1010'], 1),
    'lactose': (['1013'], 1), 'maltose': (['1014'], 1), 'galactose': (['1075'], 1), 'resistantStarch': (['1071'], 1),
    'ala': (['1404', '1270'], 1), 'epa': (['1278'], 1), 'dha': (['1272'], 1), 'dpa': (['1280'], 1), 'linoleic': (['1316', '1269'], 1), 'arachidonic': (['1408', '1271'], 1),
    'retinol': (['1105'], 1), 'betaCarotene': (['1107'], 1), 'vitD2': (['1111'], 1), 'vitD3': (['1112'], 1), 'vitK2': (['1183'], 1), 'folicAcid': (['1186'], 1),
    'chloride': (['1088'], 1), 'chromium': (['1096'], 1), 'molybdenum': (['1102'], 1), 'fluoride': (['1099'], 1),
    'histidine': (['1221'], 1000), 'isoleucine': (['1212'], 1000), 'leucine': (['1213'], 1000), 'lysine': (['1214'], 1000), 'methionine': (['1215'], 1000),
    'phenylalanine': (['1217'], 1000), 'threonine': (['1211'], 1000), 'tryptophan': (['1210'], 1000), 'valine': (['1219'], 1000), 'alanine': (['1222'], 1000),
    'arginine': (['1220'], 1000), 'asparticAcid': (['1223'], 1000), 'cystine': (['1216'], 1000), 'glutamicAcid': (['1224'], 1000), 'glycine': (['1225'], 1000),
    'proline': (['1226'], 1000), 'serine': (['1227'], 1000), 'tyrosine': (['1218'], 1000),
    'choline': (['1180'], 1), 'betaine': (['1198'], 1), 'alphaCarotene': (['1108'], 1), 'cryptoxanthin': (['1120'], 1), 'lycopene': (['1122'], 1), 'lutein': (['1123'], 1),
    'phytosterols': (['1283'], 1), 'caffeine': (['1057'], 1), 'theobromine': (['1058'], 1), 'oxalate': (['1041'], 1), 'foodWater': (['1051'], 1),
}
# FNDDS uses the older USDA nutrient numbers.
FNDDS = {'ala': '619', 'epa': '629', 'dha': '621', 'dpa': '631', 'linoleic': '618', 'arachidonic': '620', 'retinol': '319', 'betaCarotene': '321', 'folicAcid': '431',
         'choline': '421', 'alphaCarotene': '322', 'cryptoxanthin': '334', 'lycopene': '337', 'lutein': '338', 'caffeine': '262', 'theobromine': '263', 'foodWater': '255'}


def num(v):
    s = str('' if v is None else v).strip().strip('[]').replace(',', '.')
    if s.lower() in ('tr', 'trace'):
        return 0.0
    try:
        return float(s)
    except ValueError:
        return None


def usda(folder, table, keep=None):
    want = {i for ids, _ in table.values() for i in ids}
    raw = {}
    with open(f'{folder}/food_nutrient.csv', newline='') as f:
        for r in csv.DictReader(f):
            if r['nutrient_id'] in want and (keep is None or r['fdc_id'] in keep):
                v = num(r['amount'])
                if v is not None:
                    raw.setdefault(r['fdc_id'], {})[r['nutrient_id']] = v
    out = {}
    for fid, v in raw.items():
        row = {}
        for k, (ids, mult) in table.items():
            hit = next((v[i] for i in ids if i in v), None)
            if hit is not None:
                row[k] = hit * mult
        out[f'usda:{fid}'] = row
    return out


def cofid(path):
    wb = openpyxl.load_workbook(path, read_only=True)
    want = {'1.3 Proximates': {'glucose': 'GLUC', 'fructose': 'FRUCT', 'sucrose': 'SUCR', 'lactose': 'LACT', 'maltose': 'MALT', 'galactose': 'GALACT', 'foodWater': 'WATER'},
            '1.4 Inorganics': {'chloride': 'CL'}, '1.5 Vitamins': {'retinol': 'RET', 'tryptophan': 'TRYP60'},
            '1.6 Vitamin Fractions': {'alphaCarotene': 'ACAR', 'betaCarotene': 'BCAR', 'cryptoxanthin': 'CRYPT', 'lycopene': 'LYCO', 'vitD3': 'VITD3'},
            '1.12 (PUFA per 100gFood)': {'ala': 'FOD18:3cn3', 'epa': 'FOD20:5cn3', 'dha': 'FOD22:6cn3', 'dpa': 'FOD22:5cn3', 'linoleic': 'FOD18:2cn6', 'arachidonic': 'FOD20:4cn6'},
            '1.13 Phytosterols': {'phytosterols': 'Total PHYTO'}}
    out = {}
    for sheet, cols in want.items():
        name = next(s for s in wb.sheetnames if s.strip() == sheet)
        rows = list(wb[name].iter_rows(values_only=True))
        idx = {str(c).strip(): i for i, c in enumerate(rows[1]) if c}
        for r in rows[3:]:
            if not r[0]:
                continue
            row = out.setdefault(f'cofid:{str(r[0]).strip()}', {})
            for k, c in cols.items():
                v = num(r[idx[c]])
                if v is not None:
                    # Tryptophan is listed ÷ 60. UK sugars are "as monosaccharide": the double sugars weigh 1.05 times less themselves.
                    row[k] = v * 60 if c == 'TRYP60' else v / 1.05 if k in ('sucrose', 'lactose', 'maltose') else v
    return out


def afcd(path):
    wb = openpyxl.load_workbook(path, read_only=True)
    rows = list(wb['All solids & liquids per 100 g'].iter_rows(values_only=True))
    head = [re.sub(r'\s+', ' ', str(h or '')).strip().lower() for h in rows[2]]
    cols = {'glucose': ('glucose (g)', 1), 'fructose': ('fructose (g)', 1), 'sucrose': ('sucrose (g)', 1), 'lactose': ('lactose (g)', 1), 'maltose': ('maltose (g)', 1),
            'galactose': ('galactose (g)', 1), 'resistantStarch': ('resistant starch (g)', 1), 'ala': ('c18:3w3 (g)', 1), 'epa': ('c20:5w3 (mg)', .001), 'dha': ('c22:6w3 (mg)', .001),
            'dpa': ('c22:5w3 (mg)', .001), 'linoleic': ('c18:2w6 (g)', 1), 'arachidonic': ('c20:4w6 (mg)', .001), 'retinol': ('retinol (preformed vitamin a) (ug)', 1),
            'betaCarotene': ('beta-carotene (ug)', 1), 'vitD2': ('ergocalciferol (d2) (ug)', 1), 'vitD3': ('cholecalciferol (d3) (ug)', 1), 'folicAcid': ('folic acid (ug)', 1),
            'chloride': ('chloride (cl) (mg)', 1), 'chromium': ('chromium (cr) (ug)', 1), 'molybdenum': ('molybdenum (mo) (ug)', 1), 'fluoride': ('fluoride (f) (ug)', 1),
            'alphaCarotene': ('alpha-carotene (ug)', 1), 'cryptoxanthin': ('cryptoxanthin (ug)', 1), 'lycopene': ('lycopene (ug)', 1), 'caffeine': ('caffeine (mg)', 1),
            'oxalate': ('oxalic acid (g)', 1000), 'foodWater': ('moisture (water) (g)', 1)}
    names = {'asparticAcid': 'aspartic acid', 'cystine': 'cystine plus cysteine', 'glutamicAcid': 'glutamic acid'}
    for a in AMINO:
        cols[a] = (f'{names.get(a, a)} (mg)', 1)
    idx = {k: (head.index(c), m) for k, (c, m) in cols.items()}
    out = {}
    for r in rows[3:]:
        if r[0]:
            out[f'afcd:{str(r[0]).strip()}'] = {k: v * m for k, (i, m) in idx.items() if (v := num(r[i])) is not None}
    return out


def wafct(path):
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    rows = list(wb['03 NV_sum_39 (per 100g EP)'].iter_rows(values_only=True))
    tags = [str(c or '').strip() for c in rows[2]]
    cols = {'retinol': ('RETOL', 1), 'tryptophan': ('TRP', 1), 'ala': ('F18D3CN3', 1), 'linoleic': ('F18D2CN6', 1), 'phytate': ('PHYTCPP', 1), 'foodWater': ('WATER', 1)}
    print('WAFCT units:', {k: rows[0][tags.index(t)] for k, (t, _) in cols.items()})
    return {f'wafct:{str(r[0]).strip()}': {k: v * m for k, (t, m) in cols.items() if (v := num(r[tags.index(t)])) is not None} for r in rows[3:] if r[0] and r[1]}


def short(v):
    if v is None:
        return ''
    s = f'{float(f"{v:.3g}"):.4f}'.rstrip('0').rstrip('.')
    return s or '0'


def main(sr, fn, fd, cof, afc, waf):
    foundation = {r['fdc_id'] for r in csv.DictReader(open(f'{fd}/foundation_food.csv'))}
    data = usda(sr, USDA)
    data.update(usda(fn, {k: ([i], 1) for k, i in FNDDS.items()}))
    extra = usda(fd, USDA, foundation)
    # The other tables use the short "PHYTO" total only where every sterol was measured.
    for t in (cofid(cof), afcd(afc), wafct(waf)):
        data.update(t)
    prefix = {'s': 'usda', 'f': 'usda', 'w': 'wafct', 'n': 'ngfct', 'u': 'cofid', 'a': 'afcd'}
    ids = [f'{prefix[r[10]]}:{r[0]}' for f in ('foods', 'foods-more') for r in json.load(open(f'public/data/{f}.json'))['foods'] if r[10] in prefix]
    # A record whose parts clearly add up to more than the whole has a mistake in the source: those parts are left out.
    listed = {f'{prefix[r[10]]}:{r[0]}': r for f in ('foods', 'foods-more') for r in json.load(open(f'public/data/{f}.json'))['foods'] if r[10] in prefix}
    sugars, fats = ['glucose', 'fructose', 'sucrose', 'lactose', 'maltose', 'galactose'], ['ala', 'epa', 'dha', 'dpa', 'linoleic', 'arachidonic']
    for i, r in listed.items():
        row = data.get(i)
        if not row:
            continue
        for part, whole, scale in ((AMINO, r[4], 1000), (sugars, r[11][0] if r[11] else None, 1), (fats, r[6], 1)):
            if whole is not None and sum(row.get(k, 0) for k in part) / scale > whole * 1.25 + 1:
                print('left out:', r[1], part[0])
                for k in part:
                    row.pop(k, None)
    rows, count = {}, dict.fromkeys(KEYS, 0)
    # Also every USDA record the live food search can return that isn't in the app's own list.
    for i in ids + sorted(set(extra) | {k for k in data if k.startswith('usda:')} - set(ids)):
        row = data.get(i) or extra.get(i)
        if not row:
            continue
        for k in row:
            if i in listed:
                count[k] += 1
        rows[i] = ','.join(short(row.get(k)) for k in KEYS).rstrip(',')
    json.dump({'about': 'Detailed nutrients per 100 g from USDA FoodData Central, UK CoFID, Australian AFCD and the FAO West African table. Blank = not measured.',
               'keys': KEYS, 'rows': rows}, open('public/data/nutrient-details.json', 'w'), separators=(',', ':'), ensure_ascii=False)
    print(f'{len(rows)} of {len(ids)} foods + {len(extra)} foundation foods')
    print(count)


if __name__ == '__main__':
    main(*sys.argv[1:7])
