# Food database audit

> **Since 2 January 2027:** the FAO West African table counted below has been removed (non-commercial licence). Its dishes now use USDA, UK and Australian records; see `scripts/free-ingredients.json`.

Counted from `public/data/foods.json` and `public/data/foods-more.json` by script. Nothing is estimated by hand.

## Counts

| | Records |
|---|---|
| **Total records** | **29,864** (21,711 main file + 8,153 dish versions file) |
| Dishes (world recipes, 213 countries) | 12,071 |
| – standalone dishes (e.g. "Jollof rice") | 9,525 |
| – vegan / vegetarian / high-protein versions | 2,311 |
| – combos ("…, served with …") | 235 |
| Single foods from national food tables | 17,793 (UK CoFID 7,184 · USDA FNDDS 5,219 · USDA SR 2,818 · Australia AFCD 1,554 · FAO West Africa 1,018) |
| Raw | 2,752 |
| Cooked | 16,974 |
| Dry | 76 |
| No state (ready-to-eat, drinks, packaged) | 10,062 |
| Branded / packaged products | Not stored: looked up live from Open Food Facts and USDA Branded when online |
| **Complete core nutrition** (kcal, protein, carbs, fat) | **29,863** |
| Missing core nutrition | 1 |
| Zero calories where that is unexpected | 15 (to review) |
| Same name in more than one source | 163 (the same food measured by different national tables. Search groups them: "Also in 2 other tables · values agree", and warns when calories differ.) |
| No serving sizes (grams only) | 3,731 |

## Search

- **500 automated search checks** in `src/lib/search-500.test.ts`, all passing:
  - 350 world dishes must come back first when their name is typed.
  - 150 everyday foods must have the right food in the top 3.
- **Every distinct dish name** (3,918 of them) was also searched once: 3,917 are found in the top 5. The one that isn't is "Meatballs snack".
- **Fixed in this audit:**
  - Dishes named with "prawn" could not be found at all. Search changed "prawn" to "shrimp" in the query, but not in dish names. Names are now indexed under both words.
  - The exact-name bonus now uses the same wording, so "Thai red curry with prawn" comes first.
- **Diet filter:** standalone foods hidden by a diet filter are now counted on screen, with a "Show them" button (e.g. Jollof rice for vegetarians, because it uses chicken stock).

## Still to do

- Review the 15 unexpected zero-calorie records and the 1 record missing core nutrition.
- Add serving sizes to the 3,731 records that only have grams, starting with the most-logged ones.
