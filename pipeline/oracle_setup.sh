#!/usr/bin/env bash
# Nutivili food database on your own Ubuntu server (Hetzner Cloud, Oracle Cloud, Google Cloud...).
#
# Hetzner, no Terminal: when adding the server, paste this into "Cloud config" (it then sets itself up):
#   #!/bin/bash
#   curl -fsSL https://raw.githubusercontent.com/zewawhite-commits/protein-app/claude/protein-app-audit-jwq2vx/pipeline/oracle_setup.sh | HOME=/root bash > /var/log/nutivili-setup.log 2>&1
#
# Run it on the server with ONE line (after `ssh` into it):
#   curl -fsSL https://raw.githubusercontent.com/zewawhite-commits/protein-app/claude/protein-app-audit-jwq2vx/pipeline/oracle_setup.sh | bash
#
# What it does (safe to run again):
# Or, with no Terminal at all: when creating the server, open "Show advanced options" > "Management" >
# "Paste cloud-init script" and paste these two lines (it then sets itself up on first start):
#   #!/bin/bash
#   sudo -u ubuntu -i bash -c "curl -fsSL https://raw.githubusercontent.com/zewawhite-commits/protein-app/claude/protein-app-audit-jwq2vx/pipeline/oracle_setup.sh | bash" > /var/log/nutivili-setup.log 2>&1
#
#   1. installs PostgreSQL + Python on this server
#   2. makes a database "nutivili" with a random password, saved only on this server (~/nutivili/db.env)
#   3. downloads Open Food Facts + USDA (all of it: there is room) and loads every food
#   4. runs the search API (main.py) as a service on this server
# The import runs in the background: you can close the Terminal and your laptop can sleep.
# Watch it any time with:  tail -f ~/nutivili/import.log
set -euo pipefail
# cloud-init (first boot) may start us without USER/HOME set.
USER="${USER:-$(id -un)}"; HOME="${HOME:-$(getent passwd "$(id -un)" | cut -d: -f6)}"; export USER HOME

BRANCH="${BRANCH:-claude/protein-app-audit-jwq2vx}"
REPO="https://github.com/zewawhite-commits/protein-app.git"
HOME_DIR="$HOME/nutivili"
mkdir -p "$HOME_DIR/data"
cd "$HOME_DIR"

echo "== 1/4 Installing PostgreSQL and Python (a few minutes)"
sudo DEBIAN_FRONTEND=noninteractive apt-get update -qq
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq postgresql postgresql-contrib python3-venv python3-pip git wget >/dev/null

echo "== 2/4 Database"
if [ ! -f db.env ]; then
  PW="$(openssl rand -hex 24)"
  sudo -u postgres psql -v ON_ERROR_STOP=1 -q <<SQL
DO \$\$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'nutivili') THEN CREATE ROLE nutivili LOGIN PASSWORD '$PW';
  ELSE ALTER ROLE nutivili PASSWORD '$PW'; END IF;
END \$\$;
SQL
  sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='nutivili'" | grep -q 1 || sudo -u postgres createdb -O nutivili nutivili
  sudo -u postgres psql -q -d nutivili -c "CREATE EXTENSION IF NOT EXISTS pg_trgm;"
  umask 077
  echo "DATABASE_URL=postgresql://nutivili:$PW@127.0.0.1:5432/nutivili" > db.env
  umask 022
fi
# Sensible memory settings for a small server (Postgres stays private: it only listens on this machine).
MEM_MB=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
sudo -u postgres psql -q -c "ALTER SYSTEM SET shared_buffers = '$((MEM_MB / 4))MB';" \
  -c "ALTER SYSTEM SET effective_cache_size = '$((MEM_MB / 2))MB';" \
  -c "ALTER SYSTEM SET maintenance_work_mem = '$((MEM_MB / 8 > 2048 ? 2048 : MEM_MB / 8))MB';" \
  -c "ALTER SYSTEM SET max_wal_size = '8GB';"
sudo systemctl restart postgresql
set -a; . ./db.env; set +a

echo "== 3/4 Code"
if [ -d app/.git ]; then git -C app fetch -q origin "$BRANCH" && git -C app checkout -q -B "$BRANCH" FETCH_HEAD
else git clone -q --depth 1 -b "$BRANCH" "$REPO" app; fi
python3 -m venv venv
venv/bin/pip install -q --upgrade pip
venv/bin/pip install -q -r app/pipeline/requirements.txt
venv/bin/python - <<'PY'
import os, psycopg
with psycopg.connect(os.environ['DATABASE_URL'], autocommit=True) as c:
    c.execute(open('app/pipeline/schema.sql').read())
print('Tables ready.')
PY

# The search API as a service (port 8000, this machine only until you add a web address).
[ -f api.env ] || { umask 077; { cat db.env; echo "CORS_ORIGINS=https://www.nutivili.com,https://nutivili.com"; } > api.env; umask 022; }
sudo tee /etc/systemd/system/nutivili-api.service >/dev/null <<UNIT
[Unit]
Description=Nutivili food search API
After=network.target postgresql.service
[Service]
User=$USER
WorkingDirectory=$HOME_DIR/app/pipeline
EnvironmentFile=$HOME_DIR/api.env
ExecStart=$HOME_DIR/venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000 --workers 2
Restart=always
[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload
sudo systemctl enable -q --now nutivili-api

echo "== 4/4 Food import (runs in the background)"
cat > run_import.sh <<'RUN'
#!/usr/bin/env bash
set -euo pipefail
cd "$HOME/nutivili/data"
set -a; . ../db.env; set +a
get() { [ -f "$2" ] || { wget -q -c -O "$2.part" "$1" && mv "$2.part" "$2"; }; echo "$2"; }
U=https://fdc.nal.usda.gov/fdc-datasets
echo "Downloading (about 15 minutes)…"
get $U/FoodData_Central_sr_legacy_food_csv_2018-04.zip usda_sr.zip
get $U/FoodData_Central_foundation_food_csv_2025-12-18.zip usda_foundation.zip
get $U/FoodData_Central_survey_food_csv_2024-10-31.zip usda_fndds.zip
get $U/FoodData_Central_branded_food_csv_2025-12-18.zip usda_branded.zip
get https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz off.csv.gz
APP=../app/public/data
EXTRA=()
[ -f recipes/full_dataset.csv ] && EXTRA+=(--recipes recipes/full_dataset.csv)
[ -f recipes/RAW_recipes.csv ] && EXTRA+=(--foodcom recipes/RAW_recipes.csv)
../venv/bin/python ../app/pipeline/etl_worldwide.py --db "$DATABASE_URL" --fast-load --report ../report.json \
  --off off.csv.gz --usda usda_sr.zip --usda usda_foundation.zip --usda usda_fndds.zip --usda usda_branded.zip --usda-branded \
  --app-foods $APP/foods.json --app-foods $APP/foods-more.json "${EXTRA[@]}"
../venv/bin/python - <<'PY'
import os, psycopg
with psycopg.connect(os.environ['DATABASE_URL']) as c:
    n = c.execute('SELECT count(*) FROM foods').fetchone()[0]
    size = c.execute('SELECT pg_size_pretty(pg_database_size(current_database()))').fetchone()[0]
    print(f'\nDone: {n:,} foods. Database size: {size}.')
    for form, k in c.execute('SELECT food_form, count(*) FROM foods GROUP BY 1 ORDER BY 2 DESC'):
        print(f'  {form:15} {k:,}')
PY
RUN
chmod +x run_import.sh
# Run as its own service, so it survives logging out (and works when started by cloud-init at first boot).
if systemctl is-active --quiet nutivili-import; then
  echo "An import is already running."
else
  sudo systemctl reset-failed nutivili-import 2>/dev/null || true
  sudo systemd-run --quiet --unit=nutivili-import --uid="$(id -u)" --gid="$(id -g)" --setenv=HOME="$HOME" \
    --working-directory="$HOME_DIR" -p StandardOutput=append:"$HOME_DIR/import.log" -p StandardError=append:"$HOME_DIR/import.log" \
    "$HOME_DIR/run_import.sh"
fi
echo
echo "Started. The import keeps going even if you close this window."
echo "To watch it:   tail -f ~/nutivili/import.log      (press Ctrl+C to stop watching; the import keeps running)"
echo "It is finished when the log says 'Done:'."
