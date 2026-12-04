#!/usr/bin/env python3
"""
Adds a second set of nutrients to every record in public/data/foods.json, copied from the same
official tables the records came from. Nothing is estimated: a value the table doesn't give stays null.

  pantothenic acid (B5), biotin (B7), selenium, copper, manganese, iodine,
  trans fat, omega-3, omega-6, starch

Omega-3 and omega-6 are the sums of the fatty acids each table lists:
  USDA      omega-3 = 18:3 (ALA) + 18:4 + EPA + DPA + DHA, omega-6 = 18:2 + 20:4
  CoFID     the table's own total n-3 and total n-6 per 100 g food
  AFCD      omega-3 = 18:3w3 + 18:4w3 + long-chain omega-3 total, omega-6 = every listed w6 acid
They stay null when the main fatty acid (18:3 or 18:2) isn't analysed, and for fish when the
long-chain values (EPA, DPA, DHA) aren't, so an oily fish is never shown with plant-level omega-3.
WAFCT (West Africa) lists copper only from this set; its omega values are left out (ALA only).

  python3 scripts/add-more-nutrients.py <SR Legacy folder> <FNDDS folder> <CoFID.xlsx> <AFCD Nutrient profiles.xlsx> <WAFCT_2019.xlsx>
  node scripts/build-recipes.mjs   # recompute standard recipes with the new values

Run scripts/add-nutrients.py first. Safe to re-run: the new values are rebuilt from the sources each time.
"""
import csv, json, re, sys
import openpyxl

FIRST = ['sugar', 'satFat', 'cholesterol', 'sodium', 'potassium', 'calcium', 'iron', 'magnesium', 'zinc', 'vitA', 'vitC', 'vitD', 'vitB12', 'folate',
         'addedSugar', 'vitE', 'vitK', 'thiamin', 'riboflavin', 'niacin', 'vitB6', 'phosphorus', 'monoFat', 'polyFat']
NEW = ['pantothenic', 'biotin', 'selenium', 'copper', 'manganese', 'iodine', 'transFat', 'omega3', 'omega6', 'starch']
FISH = re.compile(r'fish|shellfish|seafood|crustacean|mollusc', re.I)


def num(v):
    if v is None:
        return None
    s = str(v).strip().strip('[]').replace(',', '.')
    if s.lower() in ('tr', 'trace'):
        return 0.0
    try:
        return float(s)
    except ValueError:
        return None


def r3(v):
    return None if v is None else round(v, 3)


def total(main, others, fish=False, long_chain=()):
    """main + whatever of the others is listed; null without the main acid, or for fish without any long-chain value."""
    if main is None:
        return None
    if fish and long_chain and all(v is None for v in long_chain):
        return None
    return main + sum(v for v in others if v is not None)


def read_usda(folder, ids):
    want = set(ids)
    out = {}
    with open(f'{folder}/food_nutrient.csv', newline='') as f:
        for row in csv.DictReader(f):
            if row['nutrient_id'] in want:
                out.setdefault(row['fdc_id'], {})[row['nutrient_id']] = num(row['amount'])
    return out


def usda_sr(folder):
    ids = ['1170', '1176', '1103', '1098', '1101', '1100', '1257', '1009', '1404', '1270', '1276', '1278', '1280', '1272', '1316', '1269', '1271']
    data = read_usda(folder, ids)
    def vals(v, fish):
        ala = v.get('1404') if v.get('1404') is not None else v.get('1270')
        la = v.get('1316') if v.get('1316') is not None else v.get('1269')
        lc = (v.get('1278'), v.get('1280'), v.get('1272'))
        return [v.get('1170'), v.get('1176'), v.get('1103'), v.get('1098'), v.get('1101'), v.get('1100'), v.get('1257'),
                total(ala, (v.get('1276'),) + lc, fish, lc), total(la, (v.get('1271'),)), v.get('1009')]
    return data, vals


def usda_fndds(folder):
    # FNDDS uses the older USDA nutrient numbers: 317 selenium, 312 copper, 618/619/620/621/627/629/631 fatty acids.
    ids = ['317', '312', '619', '627', '629', '631', '621', '618', '620']
    data = read_usda(folder, ids)
    def vals(v, fish):
        lc = (v.get('629'), v.get('631'), v.get('621'))
        return [None, None, v.get('317'), v.get('312'), None, None, None,
                total(v.get('619'), (v.get('627'),) + lc, fish, lc), total(v.get('618'), (v.get('620'),)), None]
    return data, vals


def cofid(path):
    wb = openpyxl.load_workbook(path, read_only=True)
    sheets = {}
    for name in ('1.3 Proximates', '1.4 Inorganics', '1.5 Vitamins'):
        rows = list(wb[name].iter_rows(values_only=True))
        idx = {c: i for i, c in enumerate(rows[1]) if c}
        sheets[name] = (idx, {str(r[0]).strip(): r for r in rows[3:] if r[0]})
    def get(sheet, code, key):
        idx, data = sheets[sheet]
        r = data.get(code)
        return num(r[idx[key]]) if r is not None and key in idx else None
    p, i, v = '1.3 Proximates', '1.4 Inorganics', '1.5 Vitamins'
    return {c: [get(v, c, 'PANTO'), get(v, c, 'BIOT'), get(i, c, 'SE'), get(i, c, 'CU'), get(i, c, 'MN'), get(i, c, 'I'),
                get(p, c, 'FODTRANS'), get(p, c, 'TOTn3PFOD'), get(p, c, 'TOTn6PFOD'), get(p, c, 'STAR')] for c in sheets[p][1]}


def afcd(path):
    wb = openpyxl.load_workbook(path, read_only=True)
    rows = list(wb['All solids & liquids per 100 g'].iter_rows(values_only=True))
    head = [re.sub(r'\s+', ' ', str(h or '').replace('\n', ' ')).strip().lower() for h in rows[2]]
    def col(name):
        name = name.lower()
        return head.index(name) if name in head else None
    def mg_to_g(v):
        return None if v is None else v / 1000
    names = {
        'b5': 'Pantothenic acid (B5) (mg)', 'b7': 'Biotin (B7) (ug)', 'se': 'Selenium (Se) (ug)', 'cu': 'Copper (Cu) (mg)',
        'mn': 'Manganese (Mn) (mg)', 'i': 'Iodine (I) (ug)', 'trans': 'Total trans fatty acids, imputed (mg)', 'starch': 'Starch (g)',
        'ala': 'C18:3w3 (g)', 'sda': 'C18:4w3 (mg)', 'lc3': 'Total long chain omega 3 fatty acids, equated (mg)',
        'la': 'C18:2w6 (g)', 'gla': 'C18:3w6 (mg)', 'w6a': 'C20:2w6 (mg)', 'w6b': 'C20:3w6 (mg)', 'aa': 'C20:4w6 (mg)',
        'w6c': 'C22:4w6 (mg)', 'w6d': 'C22:2w6 (mg)', 'w6e': 'C22:5w6 (g)',
    }
    C = {k: col(n) for k, n in names.items()}
    missing = [names[k] for k, c in C.items() if c is None]
    assert not missing, missing
    out = {}
    for r in rows[3:]:
        if not r[0]:
            continue
        g = {k: num(r[c]) for k, c in C.items()}
        omega3 = total(g['ala'], (mg_to_g(g['sda']), mg_to_g(g['lc3'])))
        omega6 = total(g['la'], (mg_to_g(g['gla']), mg_to_g(g['w6a']), mg_to_g(g['w6b']), mg_to_g(g['aa']), mg_to_g(g['w6c']), mg_to_g(g['w6d']), g['w6e']))
        out[str(r[0]).strip()] = [g['b5'], g['b7'], g['se'], g['cu'], g['mn'], g['i'], mg_to_g(g['trans']), omega3, omega6, g['starch']]
    return out


def wafct(path):
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    rows = list(wb['03 NV_sum_39 (per 100g EP)'].iter_rows(values_only=True))
    tags = [str(c or '').strip() for c in rows[2]]
    cu = tags.index('CU')
    return {str(r[0]).strip(): [None, None, None, num(r[cu]), None, None, None, None, None, None] for r in rows[3:] if r[0] and r[1]}


def main(sr, fndds, cofid_path, afcd_path, wafct_path):
    dest = 'public/data/foods.json'
    file = json.load(open(dest))
    assert file['extraFields'][:len(FIRST)] == FIRST, file['extraFields']
    cats = file['categories']
    sr_data, sr_vals = usda_sr(sr)
    fn_data, fn_vals = usda_fndds(fndds)
    tables = {'u': cofid(cofid_path), 'a': afcd(afcd_path), 'w': wafct(wafct_path)}
    found = {k: 0 for k in 'sfuaw'}
    for row in file['foods']:
        kind, key = row[10], str(row[0])
        fish = bool(FISH.search(str(cats.get(str(row[2]), '')))) or bool(FISH.search(row[1].split(',')[0]))
        vals = None
        if kind == 's' and key in sr_data:
            vals = sr_vals(sr_data[key], fish)
        elif kind == 'f' and key in fn_data:
            vals = fn_vals(fn_data[key], fish)
        elif kind in tables:
            vals = tables[kind].get(key)
        if vals:
            found[kind] += 1
        extra = (row[11] or [None] * len(FIRST))[:len(FIRST)]
        extra += [None] * (len(FIRST) - len(extra))
        row[11] = extra + [r3(v) for v in (vals or [None] * len(NEW))]
    file['extraFields'] = FIRST + NEW
    json.dump(file, open(dest, 'w'), separators=(',', ':'))
    print('matched records:', found)
    filled = {k: sum(1 for row in file['foods'] if row[10] != 'r' and row[11][len(FIRST) + i] is not None) for i, k in enumerate(NEW)}
    print('records with a value:', filled)


if __name__ == '__main__':
    main(*sys.argv[1:6])
