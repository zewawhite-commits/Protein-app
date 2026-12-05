# Nutivili world food database

Four parts, all free to run:

| File | What it does |
|---|---|
| `schema.sql` | The tables: `foods` (every food, dish, product and drink), `recipe_details`, pictures, AI estimates. Fast search indexes. |
| `etl_worldwide.py` | Loads foods from Open Food Facts, USDA FoodData Central, FAO/INFOODS and other official tables, the app's ~12,000 world dishes, and 50,000 recipes. Safe to re-run (updates, never duplicates). |
| `colab_import_foods.py` | Runs the whole import from Google Colab in one cell. **Start here.** |
| `colab_global_images.py` | Pictures: free CC0 / public-domain photos first (Openverse, Wikimedia Commons), AI pictures only if you allow them (always labelled as AI). |
| `main.py` | The search API: `GET /api/search-food`, `GET /api/recipe/{id}`. |

## No alcohol, anywhere

Alcoholic drinks, drinks made to imitate them (non-alcoholic beer and wine, mocktails, malt drinks),
kombucha, vanilla extract, and anything that lists alcohol are skipped in every source, in the live
search fallback and in AI estimates. Recipes that use any of them are skipped too.
Root beer, ginger ale and vinegars stay; they contain no alcohol.

## Free database

Any PostgreSQL works. A free option: **Neon** (neon.com), free plan with 1 GB per project.
1. Sign up, create a project, copy the connection string.
2. In Colab, save it as a secret called `DATABASE_URL` (key icon, left side). Never paste it into a chat or code.
3. Run `colab_import_foods.py` (see the top of that file).

If the free plan is too small for everything, lower `OFF_LIMIT` in `colab_import_foods.py`
(fewer packaged products; the live Open Food Facts search still finds the rest).

## Search API settings (environment variables on the server)

`DATABASE_URL` (required), `CORS_ORIGINS` (your website and app origins), `SUPABASE_URL` +
`SUPABASE_SERVICE_ROLE_KEY` (to know who is signed in), `PREMIUM_TOKEN_SECRET` (same value as the app's
Plus pass), `ADMIN_EMAILS`. Optional: `USDA_API_KEY` (live USDA search), `ANTHROPIC_API_KEY` +
`AI_MODEL` (estimates for rare dishes, signed-in users only, always labelled as estimates).

Run locally: `pip install -r requirements.txt && uvicorn main:app`.

## Licences to respect

* Open Food Facts: Open Database License. Show "Food data from Open Food Facts" somewhere in the app.
* USDA, FAO/INFOODS, UK CoFID, Australian AFCD: public / open government data; keep the source names.
* RecipeNLG: check its terms before using recipes in a paid plan (Plus). Food.com recipe text is
  copyrighted by its authors; the importer keeps ingredients and steps as given, so get advice before selling them.
* Pictures: only CC0 / public domain or AI-made (marked `open_ai_free`). Use `--no-ai` for real photos only.

## Tests

`pytest -q tests` (add `TEST_DATABASE_URL=postgresql://...` of an empty database to also test the import and the API).
