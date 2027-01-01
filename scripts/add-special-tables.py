#!/usr/bin/env python3
"""
Adds three official USDA tables to the app's data. Run after build-nutrient-details.py.

  python3 scripts/add-special-tables.py <SR Legacy folder> <FNDDS folder> <folder of CSVs> <Iodine Release 4 per 100 g.xlsx>

- Flavonoids, isoflavones and anthocyanins: USDA's Expanded Flavonoid Database 1.1 (by NDB number: sr_val.csv, sr_food.csv) and the
  Flavonoid Database for FNDDS 2017-2018 (by food code: fn_val.csv, fn_food.csv), exported with mdb-export.
- Iodine: USDA, FDA and ODS-NIH Database for the Iodine Content of Common Foods, Release 4. Only fills gaps, never replaces a value.
A food is matched by its official number, and its name must agree too. Nothing is estimated here; no match means left blank.
"""
import collections, csv, json, re, sys
import openpyxl

NEW = ['flavonoids', 'isoflavones', 'anthocyanins']
ISO, ANTHO = {'710', '711', '712'}, {'731', '740', '741', '742', '743', '745'}
words = lambda s: {w.rstrip('s') for w in re.findall(r'[a-z]{3,}', s.lower())} - {'and', 'with', 'the', 'for', 'from', 'food', 'include', 'usda', 'distribution', 'program', 'nf', 'all'}


def same(a, b):
    """The smaller name's words nearly all appear in the other one."""
    x, y = sorted((words(a), words(b)), key=len)
    return bool(x) and len(x & y) / len(x) >= 0.6


def linked(a, b):
    """The iodine table names its own record, so the main word agreeing is enough ("Tomato, raw" and "Tomatoes, red, ripe")."""
    main = re.findall(r'[a-z]{3,}', a.lower())
    main = main[1] if main[0] in ('fish', 'crustaceans') and len(main) > 1 else main[0]
    return main not in ('baby', 'alcohol') and any(w.startswith(main[:4]) for w in re.findall(r'[a-z]{3,}', b.lower()))


def num(v):
    return f'{float(f"{v:.3g}"):.4f}'.rstrip('0').rstrip('.') or '0'


def totals(path, code, nutrient, value, skip=()):
    parts = collections.defaultdict(dict)
    for r in csv.DictReader(open(path)):
        if r[nutrient] not in skip:
            parts[r[code]][r[nutrient]] = float(r[value])
    # A total is given only where all 29 were reported.
    return {c: (sum(p.values()), sum(p[k] for k in ISO), sum(p[k] for k in ANTHO)) for c, p in parts.items() if len(p) == 29}


def main(sr, fn, tables, iodine):
    title = {r['fdc_id']: r['description'] for d in (sr, fn) for r in csv.DictReader(open(f'{d}/food.csv'))}
    by_ndb = {r['NDB_number'].zfill(5): r['fdc_id'] for r in csv.DictReader(open(f'{sr}/sr_legacy_food.csv'))}
    by_code = {r['food_code']: r['fdc_id'] for r in csv.DictReader(open(f'{fn}/survey_fndds_food.csv'))}
    found, odd = {}, []
    classes = {r for r in {x['Nutrient Code'] for x in csv.DictReader(open(f'{tables}/fn_val.csv'))} if int(r) >= 7000 or int(r) < 700}
    for got, ids, names in (
        (totals(f'{tables}/sr_val.csv', 'NDB_No', 'Nutr_No', 'Flav_Val'), by_ndb, {r['NDB_No']: r['Long_Desc'] for r in csv.DictReader(open(f'{tables}/sr_food.csv'))}),
        (totals(f'{tables}/fn_val.csv', 'Food code', 'Nutrient Code', 'Nutrient value', classes), by_code, {r['Food code']: r['Main food description'] for r in csv.DictReader(open(f'{tables}/fn_food.csv'))})):
        for code, v in got.items():
            fid = ids.get(code)
            if fid and same(names.get(code, ''), title.get(fid, '')):
                found[f'usda:{fid}'] = v
            elif fid:
                odd.append((names.get(code), title.get(fid)))
    print(len(found), 'with flavonoids;', len(odd), 'left out because the names differ, such as', odd[:6])
    path = 'public/data/nutrient-details.json'
    d = json.load(open(path))
    keys = [k for k in d['keys'] if k not in NEW]
    for i, line in d['rows'].items():
        cells = (line.split(',') + [''] * len(keys))[:len(keys)]
        d['rows'][i] = ','.join(cells + [num(x) for x in found.get(i, ())]).rstrip(',')
    d['keys'] = keys + NEW
    json.dump(d, open(path, 'w'), separators=(',', ':'), ensure_ascii=False)
    print(sum(i in d['rows'] for i in found), 'foods in the app have them')

    amount = {}
    for r in openpyxl.load_workbook(iodine, read_only=True).worksheets[0].iter_rows(values_only=True):
        m = re.match(r'\d{5}', str(r[1] or '')) if isinstance(r[0], int) else None
        # Bread made with iodate and iodised salt have hundreds of times more iodine than the usual kind: they must not stand for all bread or salt.
        if m and isinstance(r[5], (int, float)) and m[0] in by_ndb and not re.search(r'iodate|iodi[sz]ed', r[3].lower()):
            if linked(r[3], title[by_ndb[m[0]]]) or same(r[3], title[by_ndb[m[0]]]):
                amount.setdefault(by_ndb[m[0]], []).append(r[5])
            else:
                print('iodine left out:', r[3], '|', title[by_ndb[m[0]]])
    for f in ('foods', 'foods-more'):
        path, filled = f'public/data/{f}.json', 0
        d = json.load(open(path))
        at = json.load(open('public/data/foods.json'))['extraFields'].index('iodine')
        for r in d['foods']:
            v = amount.get(str(r[0])) if r[10] in 'sf' else None
            if v and r[11] and (len(r[11]) <= at or r[11][at] is None):
                r[11] += [None] * (at + 1 - len(r[11]))
                r[11][at] = round(sum(v) / len(v), 1)
                filled += 1
        print(f, 'iodine filled for', filled)
        json.dump(d, open(path, 'w'), separators=(',', ':'), ensure_ascii=False)


if __name__ == '__main__':
    main(*sys.argv[1:5])
