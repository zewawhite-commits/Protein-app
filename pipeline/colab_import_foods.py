# Nutivili food import: loads the whole world food database into your PostgreSQL, for free, from Google Colab.
#
# How to run (no coding needed):
#   1. Open https://colab.research.google.com and make a new notebook.
#   2. Click the key icon on the left ("Secrets"), add a secret named DATABASE_URL with your database
#      connection string, and switch "Notebook access" on. Never paste it into a chat or into this code.
#   3. Copy this whole file into one cell and press Run. It prints what it is doing; it takes about 30-60 minutes.
#   4. Safe to run again: foods are updated, never duplicated.
#
# What it loads (every source is free and open, no alcohol at all):
#   * Open Food Facts                  packaged groceries with barcodes, worldwide (macros only)
#   * USDA FoodData Central            raw ingredients, cooked foods, mixed dishes, restaurant meals (+ US branded products)
#   * FAO/INFOODS, UK and Australian   regional tables and about 12,000 world dishes already checked for the app
#   * RecipeNLG (+ Food.com, optional) 50,000 recipes, only if you put the files in Google Drive (see RECIPES below)

# ------------------------------------------------------------------ settings you can change
BRANCH = 'claude/protein-app-audit-jwq2vx'   # where the import code lives on GitHub
import os as _os
# Open Food Facts products to load. 600,000 fits Neon's free 1 GB. 0 = all of them (needs a paid plan, ~5 GB).
OFF_LIMIT = int(_os.environ.get('NUTIVILI_OFF_LIMIT', '600000'))
USDA_BRANDED = True          # also load USDA branded products (only ones Open Food Facts doesn't already have)
# RECIPES: download RecipeNLG from https://recipenlg.cs.put.poznan.pl (accept its terms), unzip it,
# and put full_dataset.csv in Google Drive in a folder called nutivili, then set LOAD_RECIPES = True.
# Food.com's RAW_recipes.csv (from Kaggle) is optional and adds cooking times and servings.
LOAD_RECIPES = False
RECIPES_CSV = '/content/drive/MyDrive/nutivili/full_dataset.csv'
FOODCOM_CSV = '/content/drive/MyDrive/nutivili/RAW_recipes.csv'

# ------------------------------------------------------------------ nothing to change below
import os, subprocess, sys, urllib.request

def run(cmd, env=None):
    """Run a step and show its messages here in Colab (Colab hides a sub-program's own output otherwise).
    The database address is never put on the command line, so it can't appear in an error."""
    print('$', ' '.join(cmd), flush=True)
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1, env=env)
    for line in p.stdout:
        print(line, end='', flush=True)
    if p.wait():
        raise SystemExit(f'\nThat step stopped (code {p.returncode}). The lines just above say why: send a photo of them.')

try:
    from google.colab import userdata
    DB = userdata.get('DATABASE_URL')
except Exception:
    DB = os.environ.get('DATABASE_URL')
if not DB:
    # No secret set (on a phone the key icon is hidden): ask for it in a hidden box. It is not saved anywhere.
    from getpass import getpass
    DB = getpass('Paste your Neon connection string here, then press Enter: ').strip()
if not DB.startswith(('postgres://', 'postgresql://')):
    raise SystemExit('That does not look like a connection string. In Neon tap Connect, then Copy, and run this again.')

run([sys.executable, '-m', 'pip', 'install', '-q', 'psycopg[binary]>=3.1'])
RAW = f'https://raw.githubusercontent.com/zewawhite-commits/protein-app/{BRANCH}'
os.makedirs('/content/nutivili', exist_ok=True)
os.chdir('/content/nutivili')
for f in ('schema.sql', 'common.py', 'etl_worldwide.py'):
    urllib.request.urlretrieve(f'{RAW}/pipeline/{f}', f)

def fetch(url, name):
    if not os.path.exists(name):
        run(['wget', '-c', '--progress=dot:giga', '-O', name + '.part', url])
        os.rename(name + '.part', name)
    return name

USDA = 'https://fdc.nal.usda.gov/fdc-datasets'
usda = [fetch(f'{USDA}/FoodData_Central_sr_legacy_food_csv_2018-04.zip', 'usda_sr.zip'),
        fetch(f'{USDA}/FoodData_Central_foundation_food_csv_2025-12-18.zip', 'usda_foundation.zip'),
        fetch(f'{USDA}/FoodData_Central_survey_food_csv_2024-10-31.zip', 'usda_fndds.zip')]
if USDA_BRANDED:
    usda.append(fetch(f'{USDA}/FoodData_Central_branded_food_csv_2025-12-18.zip', 'usda_branded.zip'))
off = fetch('https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz', 'off.csv.gz')

import psycopg
with psycopg.connect(DB, autocommit=True) as conn:
    conn.execute(open('schema.sql').read())
print('Tables ready.', flush=True)

cmd = [sys.executable, '-u', 'etl_worldwide.py', '--fast-load', '--report', 'report.json',
       '--off', off, *(['--off-limit', str(OFF_LIMIT)] if OFF_LIMIT > 0 else []),
       '--app-foods', f'{RAW}/public/data/foods.json', '--app-foods', f'{RAW}/public/data/foods-more.json']
for z in usda:
    cmd += ['--usda', z]
if USDA_BRANDED:
    cmd.append('--usda-branded')

if LOAD_RECIPES:
    from google.colab import drive
    drive.mount('/content/drive')
if LOAD_RECIPES and os.path.exists(RECIPES_CSV):
    cmd += ['--recipes', RECIPES_CSV]
    if os.path.exists(FOODCOM_CSV):
        cmd += ['--foodcom', FOODCOM_CSV]
elif LOAD_RECIPES:
    raise SystemExit(f'LOAD_RECIPES is on but {RECIPES_CSV} is not in Google Drive.')
else:
    print('Recipes are off this time (LOAD_RECIPES = False); all foods still load.', flush=True)

run(cmd, env={**os.environ, 'DATABASE_URL': DB})

with psycopg.connect(DB) as conn:
    total, plus = conn.execute('SELECT count(*), count(*) FILTER (WHERE is_plus) FROM foods').fetchone()
    size = conn.execute("SELECT pg_size_pretty(pg_database_size(current_database()))").fetchone()[0]
    print(f'\nDone: {total:,} foods in the database ({plus:,} Plus recipes). Database size: {size}.')
    for form, n in conn.execute('SELECT food_form, count(*) FROM foods GROUP BY 1 ORDER BY 2 DESC'):
        print(f'  {form:15} {n:,}')
