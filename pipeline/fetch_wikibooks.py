"""
Downloads the recipes of the Wikibooks Cookbook (https://en.wikibooks.org/wiki/Cookbook:Recipes) and writes them
as a CSV in the same layout as RecipeNLG, so etl_worldwide.py --recipes can load them:

    title, ingredients (JSON list), directions (JSON list), NER (JSON list), link, minutes, servings, difficulty,
    image_url, image_license, image_credit

Licence: the recipe texts are CC BY-SA 4.0 (Wikibooks). Commercial use is allowed with credit and a link, and the
recipe texts stay under CC BY-SA. Photos come from Wikimedia Commons and are kept only when their licence is one we
can show with a credit line (public domain, CC0, CC BY, CC BY-SA); the creator and licence are saved with each photo.

Usage:  python fetch_wikibooks.py out.csv [--limit 200]
Runs on GitHub Actions (.github/workflows/recipe-import.yml). Polite: one request at a time, maxlag, a short pause.
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

API = 'https://en.wikibooks.org/w/api.php'
UA = 'RecipeImport/1.0 (open-source recipe import script; python-urllib)'
NS_COOKBOOK = 102

ING_HEAD = re.compile(r'^(ingredients?)\b', re.I)
STEP_HEAD = re.compile(r'^(procedure|directions?|method|preparation|instructions?|steps)\b', re.I)
SKIP_TITLE = re.compile(r'(^|/)(recipes|cuisine of|ingredients|equipment|techniques|table of contents|category)\b', re.I)


# ---------------------------------------------------------------- network

def wait_for(e: Exception, k: int) -> float:
    """Seconds to wait before try k+1. Honours the server's Retry-After on 429/503 ("too many requests")."""
    if isinstance(e, urllib.error.HTTPError) and e.code in (429, 503):
        ra = (e.headers or {}).get('Retry-After', '')
        base = float(ra) if ra.strip().isdigit() else 30.0
        return min(600.0, max(base, 30.0 * 2 ** k))
    return min(120.0, 5.0 * (k + 1))


def api(params: dict, tries: int = 8) -> dict:
    q = {'format': 'json', 'formatversion': '2', 'maxlag': '5', **params}
    url = API + '?' + urllib.parse.urlencode(q)
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept-Encoding': 'identity'})
            with urllib.request.urlopen(req, timeout=60) as r:
                d = json.loads(r.read().decode('utf-8'))
            if d.get('error', {}).get('code') == 'maxlag':
                time.sleep(5 * (k + 1))
                continue
            return d
        except Exception as e:  # network hiccup or rate limit: wait and try again
            w = wait_for(e, k)
            print(f'  retry {k + 1} in {w:.0f}s: {e}', file=sys.stderr)
            time.sleep(w)
    raise RuntimeError('Wikibooks did not answer')


def all_pages(limit: int | None):
    """Every non-redirect page in the Cookbook namespace, with its wikitext and main image."""
    cont: dict = {}
    n = 0
    while True:
        d = api({'action': 'query', 'generator': 'allpages', 'gapnamespace': NS_COOKBOOK, 'gapfilterredir': 'nonredirects',
                 'gaplimit': '25', 'prop': 'revisions|pageimages', 'rvprop': 'content', 'rvslots': 'main',
                 'piprop': 'name', **cont})
        for p in d.get('query', {}).get('pages', []):
            revs = p.get('revisions') or []
            text = revs[0].get('slots', {}).get('main', {}).get('content') if revs else None
            if text:
                yield p['title'], text, p.get('pageimage')
                n += 1
                if limit and n >= limit:
                    return
        if 'continue' not in d:
            return
        cont = {k: v for k, v in d['continue'].items()}
        time.sleep(2)


OK_LICENCE = [(re.compile(r'^(cc0|cc-zero|cc zero)', re.I), 'cc0'), (re.compile(r'public domain|^pd\b|^pd-', re.I), 'pdm'),
              (re.compile(r'^cc[ -]by[ -]sa', re.I), 'cc_by_sa'), (re.compile(r'^cc[ -]by\b(?![ -]sa)(?![ -]nc)', re.I), 'cc_by')]


def image_info(files: list[str]) -> dict[str, tuple[str, str, str]]:
    """File name -> (url, licence code, credit). Only licences that allow commercial use with credit."""
    out: dict[str, tuple[str, str, str]] = {}
    for i in range(0, len(files), 50):
        chunk = files[i:i + 50]
        d = api({'action': 'query', 'titles': '|'.join('File:' + f for f in chunk), 'prop': 'imageinfo',
                 'iiprop': 'url|extmetadata', 'iiurlwidth': '1024', 'iiextmetadatafilter': 'LicenseShortName|Artist'})
        for p in d.get('query', {}).get('pages', []):
            ii = (p.get('imageinfo') or [None])[0]
            if not ii:
                continue
            meta = ii.get('extmetadata', {})
            lic = (meta.get('LicenseShortName', {}).get('value') or '').strip()
            if re.search(r'\bnc\b|\bnd\b|non-?commercial|fair use', lic, re.I):
                continue
            code = next((c for rx, c in OK_LICENCE if rx.search(lic)), None)
            if not code:
                continue
            artist = re.sub(r'<[^>]+>', '', meta.get('Artist', {}).get('value') or '').strip() or 'Unknown'
            name = p['title'].split(':', 1)[1].replace(' ', '_')
            out[name] = (ii.get('thumburl') or ii['url'], code, f'{artist}, {lic}, via Wikimedia Commons')
        time.sleep(0.5)
    return out


# ---------------------------------------------------------------- wikitext

def _convert(m: re.Match) -> str:
    parts = [x.strip() for x in m.group(1).split('|')]
    nums = [x for x in parts[:2] if re.fullmatch(r'[0-9.,/–-]+', x)]
    unit = next((x for x in parts if not re.fullmatch(r'[0-9.,/–-]+', x) and x not in ('to', 'and', '-')), '')
    unit = {'F': '°F', 'C': '°C', 'degF': '°F', 'degC': '°C'}.get(unit, unit)
    return ' to '.join(nums) + (f' {unit}' if unit else '')


def clean(s: str) -> str:
    s = re.sub(r'<!--.*?-->', '', s, flags=re.S)
    s = re.sub(r'<ref[^>]*/>|<ref[^>]*>.*?</ref>', '', s, flags=re.S)
    s = re.sub(r'\{\{\s*(?:convert|cvt)\s*\|([^{}]*)\}\}', _convert, s, flags=re.I)
    s = re.sub(r'\{\{\s*(?:nowrap|nobr)\s*\|([^{}]*)\}\}', r'\1', s, flags=re.I)
    for _ in range(4):  # other templates, innermost first
        s = re.sub(r'\{\{[^{}]*\}\}', '', s)
    s = re.sub(r'\[\[(?:file|image|media|category):[^\[\]]*(?:\[\[[^\[\]]*\]\][^\[\]]*)*\]\]', '', s, flags=re.I)
    s = re.sub(r'\[\[[^|\]]*\|([^\]]*)\]\]', r'\1', s)
    s = re.sub(r'\[\[(?:[^:\]]*:)?([^\]]*)\]\]', r'\1', s)
    s = re.sub(r'\[https?://\S+\s([^\]]*)\]', r'\1', s)
    s = re.sub(r'\[https?://\S+\]', '', s)
    s = re.sub(r"'{2,}", '', s)
    s = re.sub(r'<[^>]+>', '', s)
    s = s.replace('&nbsp;', ' ').replace('&ndash;', '–').replace('&frac12;', '½').replace('&deg;', '°')
    return re.sub(r'\s+', ' ', s).strip(' :;-–')


NOT_INGREDIENT = re.compile(
    r'^(tablespoons?|teaspoons?|cups?|grams?|kilograms?|pounds?|ounces?|fluid ounces?|lit(?:er|re)s?|millilit(?:er|re)s?|pints?|quarts?|'
    r'gallons?|pinch|dash|cans?|units of measurement|dice|dicing|chop|chopping|mince|mincing|slice|slicing|julienne|grate|grating|'
    r'saut[eé]ing|saut[eé]|fry|frying|deep fry(?:ing)?|boil(?:ing)?|simmer(?:ing)?|bake|baking|roast(?:ing)?|grill(?:ing)?|whisk|'
    r'knead(?:ing)?|oven|frying pan|saucepan|pot|bowl|blender|food processor|cuisine of .*)$')


def links(s: str) -> list[str]:
    """Ingredient names from links like [[Cookbook:Onion|onions]] -> 'onion'."""
    out = []
    for target in re.findall(r'\[\[\s*(?:Cookbook:)?([^|\]#]+)', s):
        t = target.strip()
        if re.match(r'(file|image|category|w|wikipedia):', t, re.I):
            continue
        t = t.replace('_', ' ').lower()
        if not NOT_INGREDIENT.match(t):
            out.append(t)
    return out


def sections(text: str) -> dict[str, str]:
    """Level-2 sections by heading (sub-headings stay inside their section)."""
    out: dict[str, str] = {}
    cur, buf = '_intro', []
    for line in text.splitlines():
        m = re.match(r'^==\s*([^=].*?)\s*==\s*$', line)
        if m:
            out[cur] = '\n'.join(buf)
            cur, buf = m.group(1).strip(), []
        else:
            buf.append(line)
    out[cur] = '\n'.join(buf)
    return out


def table_rows(block: str) -> list[list[str]]:
    rows, cur = [], []
    for line in block.splitlines():
        line = line.strip()
        if line.startswith('|-') or line.startswith('|}'):
            if cur:
                rows.append(cur)
            cur = []
        elif line.startswith('!') or (line.startswith('|') and not line.startswith('{|')):
            cells = re.split(r'\s*(?:\|\||!!)\s*', line[1:])
            cur += [re.sub(r'^[^|\[]*\|(?!\|)', '', c) if '=' in c.split('|')[0] else c for c in cells]
    if cur:
        rows.append(cur)
    return rows


def ingredients(block: str) -> tuple[list[str], list[str]]:
    lines, ner = [], []
    for raw in block.splitlines():
        if re.match(r'^\s*\*+', raw):
            t = clean(re.sub(r'^\s*\*+', '', raw))
            if t and len(t) < 200:
                lines.append(t)
                ner += links(raw) or []
    if lines:
        return lines, ner
    # Baker's tables: | Ingredient || Count || Volume || Weight || Baker's %
    for tb in re.findall(r'\{\|.*?\|\}', block, flags=re.S):
        rows = table_rows(tb)
        if not rows:
            continue
        head = [clean(c).lower() for c in rows[0]]
        if not any('ingredient' in h for h in head):
            continue
        i_name = next(i for i, h in enumerate(head) if 'ingredient' in h)
        i_w = next((i for i, h in enumerate(head) if 'weight' in h or 'mass' in h), None)
        i_v = next((i for i, h in enumerate(head) if 'volume' in h), None)
        i_c = next((i for i, h in enumerate(head) if 'count' in h), None)
        for r in rows[1:]:
            if len(r) <= i_name:
                continue
            name = clean(r[i_name])
            amt = next((clean(r[i]) for i in (i_w, i_v, i_c) if i is not None and i < len(r) and clean(r[i])), '')
            if name and not re.search(r'^total\b', name, re.I):
                lines.append(f'{amt} {name}'.strip())
                ner += links(r[i_name])
    return lines, ner


def steps(block: str) -> list[str]:
    out = [clean(re.sub(r'^\s*[#*]+[:*]?', '', l)) for l in block.splitlines() if re.match(r'^\s*[#*]', l)]
    out = [s for s in out if len(s) > 3]
    if out:
        return out
    paras = [clean(p) for p in re.split(r'\n\s*\n', block)]
    return [p for p in paras if len(p) > 20]


def duration(s: str) -> int | None:
    s = s.lower()
    h = re.search(r'(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b', s)
    m = re.search(r'(\d+)\s*(?:m|min|mins|minute|minutes)\b', s)
    d = re.search(r'(\d+)\s*(?:day|days)\b', s)
    total = (float(h.group(1)) * 60 if h else 0) + (int(m.group(1)) if m else 0) + (int(d.group(1)) * 1440 if d else 0)
    return int(total) if total else None


def summary(text: str) -> dict:
    m = re.search(r'\{\{\s*recipe ?summary(.*?)\}\}', text, flags=re.I | re.S)
    if not m:
        return {}
    out = {}
    for part in m.group(1).split('|'):
        if '=' in part:
            k, v = part.split('=', 1)
            out[k.strip().lower()] = clean(v)
    return out


# The page's recipe category, in the tag words the importer already understands (Food.com style).
CATEGORY_TAGS = [('dessert', 'desserts'), ('cake', 'cakes'), ('cookie', 'cookies-and-brownies'), ('pie', 'pies-and-tarts'),
                 ('breakfast', 'breakfast'), ('snack', 'snacks'), ('appetizer', 'appetizers'), ('soup', 'soups-stews'),
                 ('stew', 'soups-stews'), ('salad', 'salads'), ('sandwich', 'sandwiches'), ('main', 'main-dish'),
                 ('side', 'side-dishes'), ('beverage', 'beverages'), ('drink', 'beverages'), ('smoothie', 'smoothies')]


def image_name(text: str) -> str | None:
    m = re.search(r'\|\s*image\s*=\s*(?:\[\[\s*(?:file|image):)?\s*([^|\]\n]+?\.(?:jpe?g|png|webp|gif|tiff?))', text, re.I)
    return m.group(1).strip() if m else None


def parse(title: str, text: str) -> dict | None:
    name = title.split(':', 1)[-1].strip()
    if SKIP_TITLE.search(name) or '/' in name:
        return None
    secs = sections(text)
    ing_key = next((k for k in secs if ING_HEAD.match(k)), None)
    step_key = next((k for k in secs if STEP_HEAD.match(k)), None)
    if not ing_key or not step_key:
        return None
    lines, ner = ingredients(secs[ing_key])
    how = steps(secs[step_key])
    if len(lines) < 2 or not how:
        return None
    info = summary(text)
    servings = None
    sv = re.search(r'\d+', info.get('servings', '') or info.get('yield', ''))
    if sv and 1 <= int(sv.group()) <= 200:
        servings = int(sv.group())
    diff = re.search(r'[1-5]', info.get('difficulty', ''))
    cat = (info.get('category') or '').lower()
    tags = sorted({tag for word, tag in CATEGORY_TAGS if word in cat})
    return {'title': name, 'ingredients': lines, 'directions': how, 'NER': ner,
            'link': 'https://en.wikibooks.org/wiki/' + urllib.parse.quote(title.replace(' ', '_')),
            'tags': tags, 'minutes': duration(info.get('time', '')), 'servings': servings, 'difficulty': int(diff.group()) if diff else None,
            'image': image_name(text)}


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('out')
    ap.add_argument('--limit', type=int, help='stop after this many Cookbook pages (for a test run)')
    a = ap.parse_args(argv)
    recipes, seen = [], 0
    for title, text, pageimage in all_pages(a.limit):
        seen += 1
        r = parse(title, text)
        if r:
            r['image'] = (r['image'] or pageimage or '').replace(' ', '_').removeprefix('File:').removeprefix('Image:') or None
            recipes.append(r)
        if seen % 500 == 0:
            print(f'  pages {seen:,}, recipes {len(recipes):,}', flush=True)
    files = sorted({r['image'] for r in recipes if r['image']})
    print(f'Pages {seen:,}, recipes {len(recipes):,}, photos to check {len(files):,}', flush=True)
    imgs = image_info(files)
    with open(a.out, 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['', 'title', 'ingredients', 'directions', 'link', 'source', 'NER', 'tags', 'minutes', 'servings', 'difficulty',
                    'image_url', 'image_license', 'image_credit'])
        for i, r in enumerate(recipes):
            im = imgs.get(r['image'] or '')
            w.writerow([i, r['title'], json.dumps(r['ingredients']), json.dumps(r['directions']), r['link'], 'Wikibooks',
                        json.dumps(sorted(set(r['NER']))), json.dumps(r['tags']), r['minutes'] or '', r['servings'] or '', r['difficulty'] or '',
                        im[0] if im else '', im[1] if im else '', im[2] if im else ''])
    print(f'Wrote {len(recipes):,} recipes ({sum(1 for r in recipes if imgs.get(r["image"] or "")):,} with a photo) to {a.out}')


if __name__ == '__main__':
    main()
