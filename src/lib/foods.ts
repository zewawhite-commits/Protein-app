import { mapInSteps, pageShown } from './pageFirst';
import { addFoodWords } from './foodWords';
import { addsMore } from './nameFit';
import { EXTRA_KEYS, knownAddedSugar } from './nutrients';
import { WORLD_NAMES, plainName } from '../data/worldNames';
import { isAlcoholic } from './alcohol';
/**
 * Food database: loads public/data/foods.json (USDA SR Legacy + USDA FNDDS +
 * UK CoFID and Australian AFCD, built by scripts/build-foods.mjs) and merges custom
 * records. Search is local and offline.
 */
import type { CustomFood, Food, FoodSource, PrepState } from './types';

type SourceCode = 's' | 'f' | 'd' | 'w' | 'n' | 'u' | 'a' | 'r';
interface SourceInfo { name: string; release: string; citation: string }

interface FoodsFile {
  version: number;
  /** Reviewed notes on foods whose published values need a caveat (scripts/corrections.json). */
  checkNotes?: Record<string, string>;
  sources: Record<SourceCode, SourceInfo>;
  basis: string;
  generatedAt: string;
  categories: Record<string, string>;
  quickPicks: number[];
  /** Merged twins: "s:123" → "f:456" (source letter : key). */
  redirects?: Record<string, string>;
  foods: [number | string, string, number, PrepState, number, number | null, number | null, number | null, number | null, [string, number][], SourceCode, (number | null)[]?, string?][];
}

export interface FoodDb {
  foods: Food[];
  byId: Map<string, Food>;
  quickPicks: Food[];
  sources: SourceInfo[];
  categories: string[];
}

const SOURCE_OF: Record<SourceCode, FoodSource> = { s: 'usda-sr', f: 'usda-fndds', d: 'usda-foundation', w: 'fao-wafct', n: 'ng-fct', u: 'uk-cofid', a: 'au-afcd', r: 'recipe' };
const ID_PREFIX: Record<SourceCode, string> = { s: 'usda', f: 'usda', d: 'usda', /* old ids only: this table was replaced */ w: 'wafct', n: 'ngfct', u: 'cofid', a: 'afcd', r: 'recipe' };

/** Human-readable source line and link for a record. */
/** How trustworthy a food's numbers are, in plain words, plus how many nutrients the source doesn't list. */
/** The nutrients a complete record has. */
export const MAIN_NUTRIENTS = ['kcal', 'carbs', 'fat', 'fiber', 'sugar', 'satFat', 'sodium', 'potassium', 'calcium', 'iron', 'magnesium', 'zinc', 'vitA', 'vitC', 'vitD', 'vitB12', 'folate'] as const;
export function dataQuality(food: Pick<Food, 'source' | 'per100'>): { level: 'measured' | 'calculated' | 'label' | 'yours'; text: string; missing: number } {
  const missing = MAIN_NUTRIENTS.filter((k) => (food.per100 as unknown as Record<string, number | null | undefined>)[k] == null).length;
  switch (food.source) {
    case 'recipe': return { level: 'calculated', text: 'Calculated from a standard recipe — home versions vary, especially oil', missing };
    case 'off': return { level: 'label', text: 'From the pack label. Check it matches yours', missing };
    case 'usda-branded': return { level: 'label', text: 'From the pack label. Check it matches yours', missing };
    case 'usda-foundation': return { level: 'measured', text: 'Lab-analysed values', missing };
    case 'custom': return { level: 'yours', text: 'Your own numbers', missing };
    default: return { level: 'measured', text: 'From an official food composition table', missing };
  }
}

/** A standard recipe's ingredients in plain words, without the record numbers behind them. */
export const recipeText = (note?: string): string => (note ?? '').replace(/\s*\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();

export function sourceInfo(food: Pick<Food, 'source' | 'fdcId' | 'ref' | 'sourceNote'>): { label: string; url?: string } {
  switch (food.source) {
    case 'usda-sr': return { label: `USDA SR Legacy · FDC ${food.fdcId}`, url: fdcUrl(food.fdcId!) };
    case 'usda-fndds': return { label: `USDA FNDDS · FDC ${food.fdcId}`, url: fdcUrl(food.fdcId!) };
    case 'usda-branded': return { label: `USDA Branded Foods (label data) · FDC ${food.fdcId}`, url: fdcUrl(food.fdcId!) };
    case 'usda-foundation': return { label: `USDA Foundation Foods · FDC ${food.fdcId}`, url: fdcUrl(food.fdcId!) };
    case 'ng-fct': return { label: `Nigeria Food Composition Table 2017 · ${food.ref}`, url: 'http://nigeriafooddata.ui.edu.ng/' };
    case 'fao-wafct': return { label: `FAO/INFOODS West Africa 2019 · ${food.ref}`, url: 'https://www.fao.org/infoods/infoods/tables-and-databases/faoinfoods-databases/en/' };
    case 'uk-cofid': return { label: `UK CoFID 2021 (McCance & Widdowson) · ${food.ref}`, url: 'https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid' };
    case 'au-afcd': return { label: `Australian Food Composition Database · ${food.ref}`, url: 'https://www.foodstandards.gov.au/science-data/food-nutrient-databases/afcd' };
    case 'recipe': return { label: `Standard recipe from official ingredient records · ${food.sourceNote ?? ''}` };
    case 'off': return { label: `Open Food Facts · ${food.ref} (product label) · ODbL`, url: `https://world.openfoodfacts.org/product/${food.ref}` };
    default: return { label: `Custom · ${food.sourceNote ?? ''}` };
  }
}

/** A packaged product's name as people read it on the pack: "Jasmine Rice – Sadaf" (the brand after a dash, not a database tag). */
export function productName(food: Pick<Food, 'name' | 'brand'>): string {
  const b = food.brand?.trim();
  if (!b) return food.name;
  // Some records already carry the brand after a dash or dot, or twice: "Greek Yogurt, Zoi · Zoi".
  let base = food.name.trim();
  const end = new RegExp(`\\s*[,·–|-]\\s*${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  while (end.test(base)) base = base.replace(end, '').trim();
  if (!base) return b;
  return base.toLowerCase().includes(b.toLowerCase()) ? base : `${base} – ${b}`;
}

export const SOURCE_SHORT: Record<FoodSource, string> = {
  'usda-sr': 'US', 'usda-fndds': 'US', 'usda-branded': 'Product', 'usda-foundation': 'US', 'fao-wafct': 'West Africa', 'ng-fct': 'West Africa', 'uk-cofid': 'UK', 'au-afcd': 'Australia', recipe: 'Standard recipe', off: 'Product', custom: 'Mine',
};

interface Indexed {
  food: Food;
  lower: string;
  /** The name with everyday words in table vocabulary ("prawn" → "shrimp"), for exact-name matching. */
  norm: string;
  words: string[];
  /** How many of `words` come from the name itself (the rest are other names / spellings). */
  nameWords: number;
}

let dbPromise: Promise<FoodDb> | null = null;
let index: Indexed[] = [];
let quickPickIds = new Set<string>();

/** Processed / prepared categories rank below whole foods for the same words. */
const PROCESSED_CATEGORIES = new Set([
  'Sausages and Luncheon Meats', 'Fast Foods', 'Restaurant Foods', 'Meals, Entrees, and Side Dishes', 'Snacks', 'Sweets', 'Baked Products',
]);
const GROUP_WORDS = new Set(['fish', 'crustaceans', 'mollusks', 'cereals', 'beverages', 'nuts', 'seeds', 'game', 'spices', 'snacks']);
const PROCESSED_WORDS = /\b(breaded|battered|tenders|nuggets|patties|roll|deli|luncheon|canned|frozen|sliced|nugget|salad|includes foods for usda)\b/;

let loadedById: Map<string, Food> | undefined;
/** A database food by id, once the database has loaded. */
/** Records merged into an identical twin keep working through this (old id → kept id). */
let redirectIds: Map<string, string> | null = null;
/** Every database food (after load). */
/** The searchable foods. A new array each time more are loaded, so it can be used to notice that. */
export const searchPool = (): readonly { food: Food }[] => index;
export const allFoods = (): Food[] => (loadedById ? [...loadedById.values()] : []);
export const foodById = (id: string): Food | undefined => loadedById?.get(id) ?? (redirectIds?.get(id) ? loadedById?.get(redirectIds.get(id)!) : undefined);

let morePromise: Promise<void> | null = null;
let wordsPromise: Promise<void> | null = null;
/** What's loaded right now (the second food file arrives a moment after the first). */
export const loadedFoods = (): Food[] => (loadedById ? (loadedList.length === loadedById.size ? loadedList : (loadedList = [...loadedById.values()])) : []);
let loadedList: Food[] = [];
/** Every curated food, including the extra dish versions in foods-more.json (waits for both files). */
export async function loadAllFoods(): Promise<Food[]> {
  await loadFoodDb();
  await Promise.all([morePromise, wordsPromise]);
  return [...(loadedById?.values() ?? [])];
}

export function loadFoodDb(): Promise<FoodDb> {
  if (!dbPromise) {
    // Food names in other languages: search works without them, so nothing waits.
    wordsPromise = fetch(`${import.meta.env.BASE_URL}data/food-languages.json`).then((r) => (r.ok ? r.json() : null)).then((d: { words?: Record<string, string> } | null) => { if (d?.words) addFoodWords(d.words); }).catch(() => {});
    dbPromise = fetch(`${import.meta.env.BASE_URL}data/foods.json`)
      .then(async (r) => {
        if (!r.ok) throw new Error(`Could not load food database (${r.status})`);
        await pageShown(); // draw the opened screen first
        return r.json() as Promise<FoodsFile>;
      })
      .then(async (file) => {
        const toFood = ([key, name, cat, state, protein, kcal, fat, carbs, fiber, portions, src, extra, note]: FoodsFile['foods'][number]): Food => {
          const usda = src === 's' || src === 'f' || src === 'd';
          // Recipe rows carry their other names in brackets: "Egusi soup (egushi, melon seed soup)".
          const m = src === 'r' ? /^(.*?) \((.*)\)$/.exec(name) : null;
          const category = file.categories[cat] ?? 'Other';
          const extras: Record<string, number | null> = extra ? Object.fromEntries(EXTRA_KEYS.map((k, i) => [k, extra[i] ?? null])) : {};
          const added = knownAddedSugar(name, category, extras.sugar, extras.addedSugar);
          return {
            id: `${ID_PREFIX[src]}:${key}`,
            fdcId: usda ? Number(key) : undefined,
            ref: usda ? undefined : String(key),
            name: m ? m[1] : name,
            ...(m && { aliases: m[2].split(', ') }),
            ...(note && { sourceNote: note }),
            category,
            state,
            per100: { protein, kcal, fat, carbs, fiber, ...extras, addedSugar: added },
            portions: portions.filter(([label]) => !NOT_A_MEASURE.test(label)).map(([label, grams]) => ({ label, grams })),
            source: SOURCE_OF[src],
            ...(file.checkNotes?.[`${src}:${key}`] && { checkNote: file.checkNotes[`${src}:${key}`] }),
          };
        };
        const foods: Food[] = (await mapInSteps(file.foods, (r) => (isAlcoholic(r[1], file.categories[r[2]]) ? null : toFood(r)))).filter((f): f is Food => !!f);
        // Other versions of the dishes (other proteins, vegetarian, vegan) load right after, without holding up the app.
        // From the phone's own copy it can arrive before the main list is indexed: it waits for it, and is never dropped.
        let mainReady!: () => void;
        const main = new Promise<void>((done) => { mainReady = done; });
        morePromise = fetch(`${import.meta.env.BASE_URL}data/foods-more.json`)
          .then((r) => (r.ok ? (r.json() as Promise<Pick<FoodsFile, 'foods'>>) : null))
          .then(async (more) => {
            await main;
            if (!more?.foods || !loadedById) return;
            const extra = (await mapInSteps(more.foods, (r) => (isAlcoholic(r[1], file.categories[r[2]]) ? null : toFood(r)))).filter((f): f is Food => !!f && !loadedById!.has(f.id));
            const words = await mapInSteps(extra, toIndexed);
            for (const f of extra) loadedById.set(f.id, f);
            index = [...(index ?? []), ...words];
          })
          .catch(() => {});
        const indexed = await mapInSteps(foods, toIndexed);
        const byId = new Map(foods.map((f) => [f.id, f]));
        loadedById = byId;
        redirectIds = new Map(Object.entries(file.redirects ?? {}).map(([from, to]) => { const [fs, fk] = from.split(':'); const [ts, tk] = to.split(':'); return [`${ID_PREFIX[fs as SourceCode]}:${fk}`, `${ID_PREFIX[ts as SourceCode]}:${tk}`]; }));
        index = indexed;
        mainReady();
        quickPickIds = new Set(file.quickPicks.map((id) => `usda:${id}`));
        return {
          foods,
          byId,
          quickPicks: file.quickPicks.map((id) => byId.get(`usda:${id}`)!).filter(Boolean),
          sources: Object.values(file.sources),
          categories: [...new Set(Object.values(file.categories))],
        };
      })
      .catch((e) => {
        dbPromise = null;
        throw e;
      });
  }
  return dbPromise;
}

const tokenize = (s: string) => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}%]+/gu, ' ').trim().split(/\s+/).filter(Boolean);

function toIndexed(food: Food): Indexed {
  const text = food.aliases?.length ? `${food.name} ${food.aliases.join(' ')}` : food.name;
  // Also index the everyday→table word ("prawn" → "shrimp"), so a name that uses the everyday word is still found.
  const words = tokenize(text);
  const extra = words.map((w) => SYNONYMS[w]).filter((w): w is string => !!w && !words.includes(w));
  const lower = food.name.toLowerCase();
  return { food, lower, norm: lower.replace(/[a-z]+/g, (w) => SYNONYMS[w] ?? w), words: extra.length ? [...words, ...extra] : words, nameWords: tokenize(food.name).length };
}

/** Everyday words → the vocabulary USDA uses. */
const SYNONYMS: Record<string, string> = {
  chickpea: 'chickpeas', mince: 'ground', egushi: 'egusi', agushi: 'egusi', jolof: 'jollof', moin: 'moi', garri: 'gari', minced: 'ground', prawn: 'shrimp', prawns: 'shrimp',
  yoghurt: 'yogurt', courgette: 'zucchini', courgettes: 'zucchini', brinjal: 'eggplant', aubergine: 'eggplant', eggs: 'egg', oat: 'oats',
  donut: 'doughnut', donuts: 'doughnuts', peri: 'piri', papdi: 'papri', frappe: 'frappuccino', kadhai: 'kadai', parantha: 'paratha', nan: 'naan', choco: 'chocolate',
};

export interface SearchOptions {
  state?: PrepState | 'all';
  limit?: number;
  custom?: CustomFood[];
}

/** Word-prefix search; every query word must match the start of some word in the name. */
/** Local dish names → the name the food tables use (when the dish is already there under another name). */
const PHRASES: [RegExp, string][] = [
  [/\b(wele|ponmo|kpomo)\b/, 'cow skin'], [/\bbiltong\b/, 'beef jerky'], [/\bboerewors\b/, 'sausage pork and beef'], [/\bnyama choma\b/, 'goat roasted'],
  [/\blechon\b/, 'pork roasted'], [/\blumpia\b/, 'spring roll'], [/\bdim sum\b/, 'dumpling'], [/\bfried noodles\b/, 'chow mein'],
  [/\b(dodo|alloco|maduros|platanos)\b/, 'plantain cooked with oil'], [/\bofada rice\b/, 'rice brown'],
  [/\bchips\b(?! and)/, 'french fries'], [/\bcrisps\b/, 'potato chips'], [/\baubergine\b/, 'eggplant'], [/\bcoriander\b/, 'cilantro'],
  [/\bgarden eggs?\b/, 'eggplant raw'], [/\bkilishi\b/, 'beef jerky'],
  [/\bsmall chops\b/, 'puff puff'], [/\bpawpaw\b/, 'papaya'], [/\bgroundnuts?\b(?! (soup|flour|oil))/, 'peanuts'],
  [/\b(red |green |yellow |orange )?bell peppers?\b/, 'pepper sweet $1'], [/\bcapsicums?\b/, 'pepper sweet'], [/\bswede\b/, 'rutabaga'], [/\bgarbanzo\b/, 'chickpeas'], [/\brocket\b/, 'arugula'], [/\bspring onions?\b/, 'scallions'],
];

/** One-word everyday names that mean a specific food. */
const EXACT: Record<string, string> = { wele: 'cow skin boiled', ponmo: 'cow skin boiled', kpomo: 'cow skin boiled', pomo: 'cow skin boiled', 'cow hide': 'cow skin boiled', jollof: 'jollof rice', dodo: 'plantain cooked with oil', 'garden egg': 'eggplant raw', 'garden eggs': 'eggplant raw', toast: 'bread white toasted', steak: 'beef steak lean', mash: 'potato mashed', chips: 'french fries', eggs: 'egg whole cooked', rice: 'rice white cooked', pasta: 'pasta cooked', chicken: 'chicken breast', 'pepper soup': 'goat pepper soup', 'boiled rice': 'rice white cooked', 'white rice': 'rice white cooked', 'plain rice': 'rice white cooked', 'ofada rice': 'rice brown cooked', 'ofada': 'rice brown cooked', 'plantain': 'plantain cooked', 'boiled plantain': 'plantain boiled', 'fried plantain': 'plantain cooked with oil' };

/**
 * How it was cooked changes the numbers, so these phrases go straight to the matching record
 * (found in the audit: "fried egg" used to find fried eggplant, "porridge" dry oats, "uncooked pasta" fresh pasta).
 */
const COOKED: [RegExp, string][] = [
  // Drinks, doughnuts and brands by their everyday name; the measured record has another one.
  [/^(caf[eé] )?(latte|caff[eè] latte|coffee latte)$/, '=Coffee, Latte'], [/^iced (caf[eé] )?latte$/, '=Coffee, Iced Latte'],
  [/^(chicken) pad ?thai$/, '=Pad Thai with chicken'], [/^(shrimp|prawn) pad ?thai$/, '=Pad thai with prawn'], [/^pesto (alla )?genovese$/, 'pesto'], [/^arepas? (con|de) queso$/, '=Arepa with cheese (arepa de queso)'],
  [/^iced (caf[eé] )?mocha$/, '=Coffee, Iced Cafe Mocha'],
  [/^((vanilla|caramel|coffee|java chip) )?frapp(uccino|e)s?$/, '=Frozen coffee drink, with whipped cream'], [/^(mocha|chocolate) frapp(uccino|e)s?$/, '=Frozen mocha coffee drink, with whipped cream'],
  [/^cold brew( coffee)?$/, '=Coffee, brewed'], [/^(earl grey|english breakfast|assam|darjeeling|ceylon)( tea)?$/, '=Tea, hot, leaf, black'], [/^(jasmine|sencha|gunpowder)( green)? tea$/, '=Tea, hot, leaf, green'],
  [/^(bubble tea|boba|boba tea|pearl milk tea|tapioca tea)$/, '=Tea, bubble'],
  [/^(fanta|mirinda|orange soda|orange pop|orange fizzy drink|fizzy orange|sunkist|crush|tango)( orange| soda)?$/, '=Beverages, carbonated, orange'], [/^((fanta|mirinda|welch'?s) grape|grape (soda|fanta|pop))$/, '=Beverages, carbonated, grape soda'],
  [/^((fanta|mirinda) (strawberry|pineapple|apple|exotic|fruit twist|mango|peach|lemon)|(strawberry|pineapple|fruit|cherry|peach) (soda|fanta|pop)|irn[ -]?bru|cream soda fanta)$/, '=Soft drink, fruit flavored, caffeine free'],
  [/^((fanta|sprite|7 ?up|mirinda|lemonade|orange soda|lemon lime soda) (zero|diet|free|light|zero sugar|sugar free)|diet (sprite|fanta|7 ?up|lemonade|lemon lime soda|orange soda))$/, '=Soft drink, fruit flavored, diet, caffeine free'],
  [/^(sprite|7 ?up|seven up|limca|sierra mist|starry|lemon[- ]lime soda)$/, '=Beverages, carbonated, lemon-lime soda, no caffeine'],
  [/^(coke|coca[- ]cola|pepsi|cola|thums up|rc cola|inca kola|soft drinks?|sodas?|fizzy drinks?|pop)$/, '=Soft drink, cola'],
  [/^((vanilla|cherry|lemon) (coke|cola|pepsi|coca[- ]cola)|(coke|coca[- ]cola|pepsi) (vanilla|cherry|lemon))$/, '=Soft drink, cola, fruit or vanilla flavored'],
  [/^(ginger beer|bundaberg)$/, '=Soft drink, dry ginger ale or ginger beer, regular'], [/^ginger ale$/, '=Soft drink, ginger ale'], [/^root beer$/, '=Soft drink, root beer'], [/^cream soda$/, '=Soft drink, cream soda'],
  [/^(beet|beetroot) juice$/, '=Beet juice'], [/^coconut milk drink$/, '=Beverages, coconut milk, sweetened, fortified with calcium, vitamins A, B12, D2'],
  [/^((jelly|jam)([- ]filled)? (donuts?|doughnuts?)|berliner)$/, '=Doughnut, jelly'], [/^(boston cream|custard|bavarian cream|cream)([- ]filled)? (donuts?|doughnuts?)$/, '=Doughnut, custard-filled, with icing'],
  [/^cinnamon( sugar)? (donuts?|doughnuts?)$/, '=Doughnut, dusted with cinnamon & sugar'], [/^chocolate (donuts?|doughnuts?)$/, '=Doughnut, chocolate, with chocolate icing'],
  [/^(donut holes?|doughnut holes?|timbits|munchkins)$/, '=Doughnut holes'], [/^(donuts?|doughnuts?|ring (donuts?|doughnuts?))$/, '=Doughnut, NFS'],
  [/^(gumm(y|ies)( bears?| worms?| sweets?)?|haribo|jelly babies)$/, '=Candy, gummy'], [/^(froot|fruit) loops$/, '=Cereal, fruit rings'],
  [/^((salt (and|&) vinegar|sour cream|cheese (and|&) onion|prawn cocktail) (chips|crisps))$/, '=Potato chips, other flavored'],
  [/^((plain |cooked )?sushi rice|short[- ]grain rice)$/, '=Rice, white, short-grain, enriched, cooked'], [/^(daikon( radish)?|mooli|white radish)$/, '=Radishes, oriental, raw'],
  [/^(ice cream )?sundae$/, '=Ice cream sundae, NFS'], [/^(beef )?stroganoff$/, '=Beef stroganoff'],
  [/^((whole )?milk powder|powdered milk)$/, "=Milk, cow, powder, regular fat, unfortified"],
  [/^((skimmed|skim) milk powder)$/, "=Milk, cow, powder, skim"],
  [/^((apple )?cider vinegar)$/, "=Vinegar, cider"],
  [/^(tomato sauce|pasta sauce|marinara( sauce)?)$/, "=Sauce, tomato based, homemade"],
  [/^(almond (flour|meal)|ground almonds)$/, "=Nut, almond meal"],
  [/^(chicken (stock|broth))$/, "=Soup, chicken broth, ready-to-serve"],
  [/^(beef (stock|broth))$/, "=Soup, beef broth or bouillon canned, ready-to-serve"],
  [/^((vegetable|veg) (stock|broth))$/, "=Soup, vegetable broth, ready to serve"],
  [/^((dried )?egg powder|dried egg)$/, "=Egg, whole, dried"],
  // Found by the food audit: the plain food people mean, not a dish made with it ("nutella" gave Nutella toast).
  [/^((grilled )?hall?oumi( cheese)?)$/, "=Cheese, Halloumi"],
  [/^(parmesan( cheese)?)$/, "=Cheese, Parmesan, hard"],
  [/^(ice ?creams?)$/, "=Ice cream, NFS"],
  [/^(maple syrup)$/, "=Syrup, maple, pure"],
  [/^((bbq|barbecue|barbeque) sauce)$/, "=Barbecue sauce"],
  [/^((plain |white |wheat |all[- ]purpose )?flour)$/, "=Flour, wheat, white, plain"],
  [/^(self[- ]rais?ing flour)$/, "=Flour, wheat, white, self-raising"],
  [/^(((canned|tinned) )?corned beef)$/, "=Corned beef, canned"],
  [/^(rotisserie chicken)$/, "=Chicken breast, rotisserie, skin eaten"],
  [/^(roast(ed)? beef)$/, "=Beef, roast"],
  [/^(smoked salmon)$/, "=Salmon, smoked (cold-smoked)"],
  [/^((satsumas?|mandarins?|mandarin oranges?|tangerines?|easy peelers?))$/, "=Tangerine, raw"],
  [/^(melons?)$/, "=Cantaloupe, raw"],
  [/^(((baked|roast|roasted) )?butternut( squash)?)$/, "=Squash, winter, butternut, cooked, baked, without salt"],
  [/^(jalape[nñ]os?( peppers?)?)$/, "=Peppers, jalapeno, raw"],
  [/^(((boiled|cooked) )?butter ?beans?)$/, "=Beans, butter, dried, boiled in unsalted water"],
  [/^((pickled )?gherkins?)$/, "=Gherkins, pickled, drained"],
  [/^pickled cucumbers?$/, "=Pickles, NFS"], [/^pickled (red |white |pink )?onions?$/, "=Onions, pickled, drained"],
  [/^(((boiled|cooked) )?wild rice)$/, "=Wild rice, cooked"],
  [/^(((boiled|cooked) )?rice noodles?)$/, "=Rice noodles, cooked"],
  [/^(garlic bread)$/, "=Garlic bread, NFS"],
  [/^(tortilla (chips|crisps))$/, "=Tortilla chips, plain"],
  [/^(rice cakes?)$/, "=Rice cake"],
  [/^((marmite|yeast extract))$/, "=Spread, yeast, marmite"],
  [/^((nutella|(chocolate )?hazelnut spread|chocolate spread))$/, "=Chocolate hazelnut spread"],
  [/^(rice (krispies|crispies))$/, "=Cereal, rice crispy, plain"],
  [/^((vegetable|veg|veggie) soup)$/, "=Soup, vegetable"],
  [/^(butter chicken)$/, "=Chicken makhani"],
  [/^((buttered toast|toast (and|with|&) butter))$/, "=Toast with butter (buttered toast)"],
  [/^((sparkling|soda|fizzy|carbonated) water)$/, "=Water, carbonated, plain"],
  [/^((diet|zero|sugar[- ]free) (coke|cola|pepsi)|(coke|coca[- ]cola|pepsi|cola) (zero|diet|max)( sugar)?|diet coca[- ]cola)$/, "=Soft drink, cola, diet"],
  [/^(brown bread)$/, "=Bread, brown, average"],
  [/^(whole ?wheat bread)$/, "=Bread, whole wheat"],
  [/^(mange ?-?tout)$/, "=Peas, mange-tout, boiled in unsalted water"],
  [/^(((grilled|cooked) )?haddock)$/, "=Haddock, flesh only, grilled"],
  [/^((raw )?red cabbage)$/, "=Cabbage, red, raw"],
  [/^((raw )?red onions?)$/, "=Onion, mature, red skinned, raw"],
  [/^((raw )?(celery|celery sticks?))$/, "=Celery, raw"],
  [/^(curd)$/, "=Yogurt, plain, whole milk"],
  [/^((candy ?floss|cotton candy))$/, "=Candy, cotton"],
  [/^((scallions?|spring onions?))$/, "=Onions, spring or scallions (includes tops and bulb), raw"],
  [/^((raw )?(courgettes?|zucchinis?))$/, "=Squash, summer, zucchini, includes skin, raw"],
  [/^(oj)$/, "=Orange juice, 100%, NFS"],
  [/^(pb ?(&|and|n)? ?j)( sandwich)?$/, "=Peanut butter and jelly sandwich, NFS"],
  [/^((beef )?mince)$/, "=Beef, ground, 90% lean meat / 10% fat, crumbles, cooked, pan-browned"],
  [/^(double cream)$/, "=Cream, fresh, double, including Jersey cream"],
  [/^(single cream)$/, "=Cream, fresh, single"],
  [/^((whey )?protein powder|whey( protein)?)$/, "=Beverages, Protein powder whey based"],
  [/^(((ready )?salted )?crisps|(plain )?potato (crisps|chips))$/, "=Potato chips, plain"],
  [/^((cheese|cheddar) toasties?|toasted cheese sandwich)$/, "=Grilled cheese sandwich (toasted cheese sandwich)"],
  // "=" is the record with exactly this name. Found with 5,000 weighed plates: the plain food, not one made with it.
  [/^(bell peppers?|sweet peppers?)$/, '=Peppers, sweet, red, raw'],
  [/^red (bell )?peppers?$/, '=Peppers, sweet, red, raw'],
  [/^green (bell )?peppers?$/, '=Peppers, sweet, green, raw'],
  [/^((boiled|baked|roast|roasted) )?sweet ?potato(es)?$/, '=Sweet potato, baked, no added fat'],
  [/^(boiled (irish )?potato(es)?|(irish )?potato(es)? boiled)$/, '=Potato, boiled, from fresh, peel not eaten, no added fat'],
  [/^(baked|jacket) potato(es)?$/, '=Potato, baked, peel eaten'],
  [/^((cooked|boiled|plain) )?couscous$/, '=Couscous, cooked'],
  [/^(fresh |raw )?kiwi(s|fruits?| fruits?)?$/, '=Kiwi fruit, raw'],
  [/^(crumbled )?feta( cheese)?$/, '=Cheese, feta'],
  [/^sour ?dough( bread)?$/, '=Bread, french or vienna (includes sourdough)'],
  [/^((red|boiled|cooked|canned|tinned) )*kidney beans$/, '=Beans, kidney, red, mature seeds, cooked, boiled, without salt'],
  [/^(roast(ed)? )?duck$/, '=Duck, roasted, meat only'],
  [/^((grilled|baked|cooked) )?trout$/, '=Trout, rainbow, flesh only, baked'],
  [/^(grilled |cooked )?mackerel$/, '=Mackerel, grilled, no added fat'],
  [/^((canned|tinned) )?tuna( fish)?$/, '=Tuna, unflavoured, canned in water, drained'],
  [/^((canned|tinned) )?sardines?$/, '=Sardines, canned in brine, drained'],
  [/^((grilled|baked|cooked) )?tilapia$/, '=Fish, tilapia, cooked, dry heat'],
  [/^greek yog(h)?urt$/, '=Yogurt, Greek, plain, whole milk'],
  [/^(hot (chocolate|cocoa)|drinking chocolate)$/, '=Hot chocolate / cocoa, NFS'],
  [/^((crispy|fried|grilled|streaky) )?bacon( (rashers?|strips?|slices?))?$/, '=Pork, cured, bacon, cooked, baked'],
  [/^dark choc(olate)?$/, '=Dark chocolate candy'],
  [/^potato(es)?$/, '=Potato, boiled, from fresh, peel not eaten, no added fat'],
  [/^(cheese |plain |margherita |margarita )?pizzas?$/, '=Pizza, cheese, from restaurant or fast food, NS as to type of crust'],
  [/^chicken nuggets?$/, '=Chicken nuggets, NFS'], [/^(french )?fries$/, '=Potato, french fries, NFS'],
  [/^((plain|philadelphia|soft) )?cream cheese$/, '=Cheese, cream'], [/^((grilled|cooked) )?lamb chops?$/, '=Lamb, loin chops, grilled, lean'], [/^sesame( seeds?)?$/, '=Sesame seeds'],
  [/^egg whites?$/, '=Egg, white, cooked, no added fat'], [/^egg yolks?$/, '=Egg, yolk only, cooked, no added fat'],
  [/^((boiled|steamed|cooked) )?green beans?$/, '=Beans, snap, green, cooked, boiled, drained, without salt'],
  [/^(boiled )?(corn on the cob|corn cobs?|sweetcorn cob)$/, '=Corn, fresh, cooked, no added fat'],
  [/^(raw )?onions?$/, '=Onions, raw'],
  [/^granola$/, '=Cereal, granola'],
  [/^mozz?arella( cheese)?$/, '=Cheese, Mozzarella, NFS'],
  [/^mayo(nnaise)?$/, '=Mayonnaise, regular'],
  [/^(fresh )?orange juice$/, '=Orange juice, 100%, NFS'],
  [/^falafels?$/, '=Falafel, home-prepared'],
  [/^(plain )?tofu$/, '=Tofu, firm, prepared with calcium sulfate and magnesium chloride (nigari)'],
  [/^tom ?yum( soup)?$/, 'tom yum'],
  [/^((grilled|baked|roasted|cooked) )?salmon( fillets?)?$/, '=Fish, salmon, Atlantic, farmed, cooked, dry heat'],
  [/^((grilled|boiled|cooked|steamed|jumbo|king|tiger) )?(shrimps?|prawns?)( meat)?$/, '=Crustaceans, shrimp, cooked'],
  // Shellfish by the names on a menu: the cooked record, never frog legs, turkey tail or a stew.
  [/^((cooked|boiled|steamed|lump|white) )?crab ?(meat|legs?|claws?|clusters?)$/, '=Crab'],
  [/^((cooked|boiled|steamed) )?snow crabs?( (meat|legs?|claws?|clusters?))?$/, '=Crustaceans, crab, queen, cooked, moist heat'],
  [/^((cooked|boiled|steamed|alaskan?|red) )*king crabs?( (meat|legs?|claws?|clusters?))?$/, '=Crustaceans, crab, alaska king, cooked, moist heat'],
  [/^((cooked|boiled|steamed|whole) )?dungeness( crabs?)?( (meat|legs?|claws?|clusters?))?$/, '=Crustaceans, crab, dungeness, cooked, moist heat'],
  [/^((cooked|boiled|steamed|whole) )?blue crabs?( (meat|claws?))?$/, '=Crustaceans, crab, blue, cooked, moist heat'],
  [/^((cooked|boiled|steamed|grilled|whole) )?lobsters?( (meat|tails?|claws?))?$/, '=Lobster'],
  [/^((cooked|boiled|whole|cajun) )?(crawfish|crayfish|crawdads?|mudbugs?)( (tails?|meat|tail meat))?$/, '=Crayfish, cooked'],
  [/^((cooked|boiled|steamed|little ?neck|cherrystone) )?clams?( meat)?$/, '=Clams, steamed or boiled'],
  [/^(cooked|boiled|steamed|grilled) squid$/, '=Squid or calamari, fried, no added fat'],
  [/^(boiled|steamed|cooked) octopus$/, '=Octopus, boiled, no added fat'],
  // The sauce on its own, not a dish cooked in it.
  [/^(melted )?(lemon )?garlic (and )?(lemon )?butter( sauce| dip)?$/, '=Garlic butter sauce'],
  [/^(cajun (garlic )?butter( sauce)?|(seafood )?boil sauce|cajun sauce)$/, '=Cajun butter sauce'],
  [/^((spicy|hot) garlic( butter)?( sauce)?)$/, '=Spicy garlic butter sauce'],
  [/^(lemon butter( sauce)?)$/, '=Lemon-butter sauce'],
  [/^(balsamic |red wine |olive oil )?vinaigrette( dressing)?$/, '=Salad dressing, home recipe, vinegar and oil'],
  [/^(fresh |plain )?coconut water$/, '=Coconut water, unsweetened'], [/^(indomie|indomie noodles?|dry instant noodles?)$/, '=Noodle, wheat, instant, flavoured, dry, uncooked'], [/^(cooked |boiled |plain )?instant noodles?$/, '=Noodle, wheat, instant, unflavoured, boiled, drained'],
  [/^beef stew$/, '=Stew, beef'],
  [/^(fried (ripe )?plantains?|plantains? fried|dodo)$/, '=Plantains, yellow, fried, Latino restaurant'],
  [/^(cooked |white )?fish( fillets?)?$/, '=Fish, white, mixed species, NFS'],
  [/^(fried eggs?|eggs? fried)$/, 'egg whole cooked fried'],
  [/^(scrambled eggs?|eggs? scrambled)$/, 'egg whole cooked scrambled'],
  [/^(poached eggs?|eggs? poached)$/, 'egg whole cooked poached'],
  [/^(boiled|stewed) chicken$|^chicken (boiled|stewed)$/, 'chicken breast meat only cooked stewed'],
  // Plain cooked pieces first; coated, fast-food and frozen-meal versions come after.
  [/^(chicken )?drumsticks?( chicken)?$/, 'chicken drumstick baked broiled or roasted skin eaten from raw'],
  [/^(chicken )?thighs?( chicken)?$/, 'chicken thigh baked broiled or roasted skin eaten from raw'],
  [/^(fried chicken|chicken fried|deep fried chicken|fried drumsticks?|fried chicken drumsticks?)$/, 'chicken drumstick fried coated skin coating eaten from raw'],
  [/^(fried chicken thighs?|fried thighs?)$/, 'chicken thigh fried coated skin coating eaten from raw'],
  [/^(fried chicken wings?|fried wings?)$/, 'chicken wing fried coated from raw'],
  [/^(grilled|roast(ed)?|baked) (chicken )?drumsticks?$/, 'chicken drumstick baked broiled or roasted skin eaten from raw'],
  [/^(chicken )?legs?( chicken)?$|^chicken leg quarters?$/, 'chicken leg drumstick and thigh baked or broiled skin eaten'],
  [/^(chicken )?wings?( chicken)?$/, 'chicken wing baked broiled or roasted from raw'],
  [/^(grilled|roast|roasted|baked) chicken( breast)?$|^chicken (breast )?(grilled|roasted|baked)$/, 'chicken broilers or fryers breast meat only cooked roasted'],
  [/^porridge$/, '=Porridge, made with water'],
  [/^(oat porridge|porridge oats|oatmeal|cooked oats|oats cooked|cooked oatmeal|oatmeal cooked|quaker oats)$/, 'oats cooked with water'],
  [/^(fried potato(es)?|potato(es)? fried|fried irish potato(es)?|chips)$/, 'french fries'],
  [/^(uncooked|raw|dry|dried) (pasta|spaghetti|macaroni|noodles)$|^(pasta|spaghetti|macaroni) (uncooked|raw|dry)$/, 'pasta dry enriched'],
  [/^(uncooked|raw|dry) (white )?rice$|^rice (uncooked|raw|dry)$/, 'rice white long grain raw'],
  [/^(uncooked|raw|dry) brown rice$/, 'rice brown long grain raw'],
  [/^(uncooked|raw|dry) (rolled )?oats$|^oats (uncooked|raw|dry)$/, 'oats raw'],
  [/^(uncooked|raw|dry|dried) (beans|cowpeas|black[- ]eyed (beans|peas))$/, 'cowpeas common mature seeds raw'],
  // Plain "beans" means beans in general (international); the Nigerian brown/black-eyed beans when named.
  [/^black[- ]?eyed? (beans?|peas?)$/, '=Blackeyed peas, NFS'],
  [/^(brown beans|ewa)$/, 'cowpeas common mature seeds cooked boiled'],
  [/^(pap|akamu|ogi|koko)$/, '=Pap (akamu, ogi, koko, soft corn porridge)'],
  [/^stockfish$|^panla$/, 'fish cod dried salted'],
  [/^titus( fish)?$/, 'mackerel'],
  // Everyday Nigerian names that otherwise land on a different food.
  [/^(stew|tomato stew|red stew|obe ata|nigerian stew)$/, 'nigerian stew'],
  [/^(yam|boiled yam)$/, 'yam boiled'],
  [/^(bread|agege bread|agege|sliced bread)$/, 'bread white'],
  [/^(spaghetti|boiled spaghetti|cooked spaghetti|plain spaghetti)$/, 'pasta white spaghetti dried boiled'],
  [/^(macaroni|boiled macaroni|cooked macaroni)$/, 'macaroni boiled'],
  [/^(penne|linguine|fettuccine|tagliatelle|rigatoni|farfalle|bow ?ties?|shells|pasta shells|tagliatelle)$/, 'pasta white dried boiled'],
  [/^(jasmine rice|thai jasmine rice|jasmine|fragrant rice)$/, 'rice white long grain regular cooked'],
  [/^(broken rice|plain broken rice)$/, 'rice white cooked'],
  [/^(sticky rice|glutinous rice|sweet rice|plain sticky rice)$/, 'rice white cooked glutinous'],
  [/^(plain fried rice|fried rice plain|fried rice without meat|meatless fried rice)$/, 'rice fried meatless'],
  [/^(nigerian beans|beans and stew|stewed beans nigerian)$/, 'beans porridge'],
  [/^(plain bread|white bread|sliced bread|loaf bread|agege bread)$/, 'bread white'],
  [/^(coke|coca[- ]cola|pepsi|cola)$/, 'soft drink cola'],
  [/^(sprite|7 ?up|seven up|lemon lime soda)$/, 'lemon lime soda'],
  [/^(fanta|orange soda|orange fizzy drink)$/, 'beverages carbonated orange'],
  [/^(pizza )?margherita( pizza)?$/, 'pizza cheese tomato'],
  [/^(whole ?grain|whole ?wheat|whole ?meal|brown) toast$|^toasted (whole ?grain|whole ?wheat|whole ?meal|brown) bread$/, 'bread whole wheat toasted'],
  [/^black beans$/, 'beans black mature seeds cooked boiled without salt'],
  [/^(tea|black tea|cup of tea|hot tea)$/, 'tea hot leaf black'],
  [/^(naan|nan|naan bread)$/, 'bread naan'], [/^(rotis?|chapp?att?is?)$/, 'bread chapati roti plain'], [/^paneer$/, 'cheese paneer'],
  [/^basmati( rice)?$/, 'rice white basmati boiled unsalted water'], [/^mushy peas$/, 'peas mushy canned'],
  [/^(coffee|black coffee|cup of coffee)$/, 'coffee brewed'], [/^quinoa$/, 'quinoa cooked'], [/^(mac|macaroni) (and|n|'n') cheese$/, 'macaroni noodles with cheese'],
  [/^(gari|garri|dry gari|soaked gari)$/, '=Flour, gari (cassava flour)'], [/^kenkey$/, '=Kenkey'],
  [/^(beef|cooked beef|boiled beef|stewed beef)$/, 'beef nfs'],
  [/^gala( sausage roll)?$/, 'sausage roll'],
  [/^(shaki|tripe|assorted|assorted meat|roundabout)$/, 'beef tripe cooked'],
  [/^chicken suya$/, 'chicken thigh grilled without sauce skin eaten'],
  [/^peppered chicken$/, 'chicken thigh stewed skin eaten'],
  [/^(fish|catfish) pepper ?soup$/, 'ofe nsala'],
  [/^goat( meat)? pepper ?soup$/, 'goat pepper soup'],
  // Everyday words the voice sweep found landing on an odd record (docs/voice-sweep.md).
  [/^(burgers?|hamburgers?|beef burgers?)$/, 'hamburger nfs'],
  [/^(crisps|potato crisps|potato chips|packet of crisps)$/, 'potato chips nfs'],
  [/^cheese$/, 'cheese nfs'],
  [/^(chicken wings?|wings)$/, 'chicken wing baked broiled roasted from raw'],
  [/^(chocolate|chocolate bar|milk chocolate|bar of chocolate)$/, 'candies milk chocolate'],
  [/^(tuna|canned tuna|tinned tuna|tuna in water)$/, 'tuna light canned water drained solids'],
  [/^(salad|green salad|side salad|garden salad)$/, 'lettuce salad assorted vegetables including tomatoes carrots no dressing'],
  [/^(omelett?e|omelet|plain omelett?e)$/, 'egg omelet scrambled egg made with butter'],
  [/^(pancakes?)$/, 'pancakes plain'],
  [/^(bacon|bacon rashers?|streaky bacon)$/, 'pork cured bacon cooked baked'],
  [/^(chicken noodle soup)$/, 'soup chicken noodle'],
  [/^(french fries|fries)$/, 'potato french fries nfs'],
  [/^(cereal|breakfast cereal|cornflakes|corn flakes)$/, 'cereal corn flakes plain'],
  [/^(dumplings?)$/, 'wonton dumpling pot sticker fried'],
];

/** Poultry with or without its skin: the records say "skin eaten", "skin not eaten", "meat only". */
const NO_SKIN = /\b(without|no|minus) (the |any )?skin\b|\bskin ?-?(less|off|removed)\b/, SKIN_ON = /\bwith (the |its )?skin\b|\bskin ?-?on\b/;

/** The one plain record a name stands for ("nutella", "jacket potato"), when it's a hand-checked one. */
export function plainRecord(query: string): Food | undefined {
  const to = COOKED.find(([re]) => re.test(query.trim().toLowerCase().replace(/\s+/g, ' ')))?.[1];
  return to?.[0] === '=' ? curated(to, {})[0] : undefined;
}

export function searchFoods(query: string, opts: SearchOptions = {}): Food[] {
  const q0 = query.trim().toLowerCase().replace(/\s+/g, ' ');
  if (/\b(chicken|turkey|duck)\b/.test(q0) && (NO_SKIN.test(q0) || SKIN_ON.test(q0))) {
    const off = NO_SKIN.test(q0), want = off ? /skin not eaten|meat only|skinless/i : /skin eaten|meat and skin|with skin|lean and skin/i;
    const plain = q0.replace(NO_SKIN, ' ').replace(SKIN_ON, ' ').replace(/\s+/g, ' ').trim();
    const hit = searchFoods(plain, { ...opts, limit: 200 }).filter((f) => want.test(f.name) && !(off && /coated|coating|fried/i.test(f.name) && !/fried|coat|bread/.test(q0)));
    if (hit.length) return hit.slice(0, opts.limit ?? 60);
  }
  const cooked = COOKED.find(([re]) => re.test(q0))?.[1];
  // Alternatives from the words as said, but only real ones ("fanta" must not offer fufu via a typo fix).
  if (cooked) { const hit = curated(cooked, opts); if (hit.length) return [...hit, ...searchWith(query, opts).filter((f) => !hit.some((h) => h.id === f.id) && matchIsConfident(query, f, true))].slice(0, opts.limit ?? 60); }
  const exact = EXACT[query.trim().toLowerCase()] ?? WORLD_NAMES[plainName(query)];
  if (exact) { const hit = searchWith(exact, opts); if (hit.length) return [...hit, ...searchWith(query, opts).filter((f) => !hit.some((h) => h.id === f.id))].slice(0, opts.limit ?? 60); }
  const direct = searchWith(query, opts);
  if (direct.length) return direct;
  let alt = query.toLowerCase();
  for (const [re, to] of PHRASES) alt = alt.replace(re, to);
  if (alt !== query.toLowerCase()) { const hit = searchWith(alt, opts); if (hit.length) return hit; }
  // "jollof rice with chicken": find the main food, then the rest can be added separately.
  const main = query.toLowerCase().split(/\s+(?:with|and|plus|\+|&)\s+/)[0];
  // Nothing found stays nothing: dropping words guessed wrong foods ("butter tart" → butter).
  return main !== query.toLowerCase() ? searchFoods(main, opts) : [];
}

/** Notes from the source tables that aren't amounts anyone eats: "Guideline amount per cup of hot cereal", "1 oz yields" (from raw), a cubic inch. */
const NOT_A_MEASURE = /guideline amount|\byields\b|^1 oz.*yield|yield from \d[\d.]* lb|(cubic|surface|linear) inch/i;

/** The records a hand-mapped name stands for: one exact record ("=Name") or a search. */
function curated(to: string, opts: SearchOptions): Food[] {
  if (to[0] !== '=') return searchWith(to, opts);
  const food = index.find((it) => it.food.name === to.slice(1))?.food;
  return food && (!opts.state || opts.state === 'all' || food.state === opts.state) ? [food] : [];
}

function searchWith(query: string, opts: SearchOptions): Food[] {
  // "gooseberry" should find "Gooseberries": search the shared stem.
  const terms = tokenize(query).map((t) => SYNONYMS[t] ?? (/berry$/.test(t) ? t.slice(0, -1) : t));
  if (!terms.length) return [];
  const found = searchTerms(terms, opts);
  if (found.length) return found;
  // Nothing matched: allow for spelling slips ("egushi", "chiken", "brocoli").
  const fixed = terms.map(closestWord);
  return fixed.some((t, i) => t !== terms[i]) ? searchTerms(fixed, opts) : [];
}

let vocab: string[] | null = null;
function closestWord(t: string): string {
  if (t.length < 4) return t;
  vocab ??= [...new Set(index.flatMap((it) => it.words))].filter((w) => w.length >= 3);
  const max = t.length >= 7 ? 2 : 1;
  let best = t;
  let bestD = max + 1;
  for (const w of vocab) {
    if (Math.abs(w.length - t.length) > max) continue;
    const d = editDistance(t, w, bestD);
    if (d < bestD || (d === bestD && best !== t && w.length < best.length)) { best = w; bestD = d; }
  }
  return bestD <= max ? best : t;
}

/** Levenshtein distance, giving up early once it can't beat `cap`. */
export function editDistance(a: string, b: string, cap = Infinity): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > cap) return rowMin;
    prev = cur;
  }
  return prev[b.length];
}

const EATEN_COOKED = /\b(chicken|beef|goat|lamb|mutton|pork|turkey|veal|fish|tilapia|catfish|mackerel|salmon|cod|tuna|shrimp|prawns?|meat|liver|gizzard|kidney beans|cowpeas|lentils|chickpeas|rice|pasta|spaghetti|macaroni|noodles|yam|cassava|cocoyam)\b/;

/** Variants most people don't mean when they type a plain food ("white rice" → not glutinous or Puerto Rican style). */
const UNCOMMON = /\b(glutinous|as ingredient|puerto rican style|ns as to (fat|form|type)[a-z ]*|fat added, ns as to fat type|made with (margarine|butter|animal fat|lard|oil)|unenriched|cooked with fat|for use on a sandwich|scalloped|year round average|babyfood|imitation|and wild|fat added|camel|sheeps?|buffalo|malted)\b|, skin(?=,|$)/;

function searchTerms(terms: string[], opts: SearchOptions): Food[] {
  const { state = 'all', limit = 60, custom = [] } = opts;
  const pool: Indexed[] = [...custom.filter((c) => !c.archived).map(toIndexed), ...index];
  const phrase = terms.join(' ');
  const wantsRaw = terms.some((t) => /^(raw|uncooked|dry|dried|fresh|uncook)/.test(t));
  const scored: { f: Food; s: number }[] = [];
  // One plain ingredient word ("apple", "rice"): the ingredient itself beats dishes made with it.
  const t0 = terms.length === 1 ? terms[0].replace(/(es|s)$/, '') : '';
  const isIngredient = !!t0 && pool.some((it) => it.food.source !== 'recipe' && new RegExp(`^${t0}(e?s)?,`).test(it.lower));
  for (const it of pool) {
    if (state !== 'all' && it.food.state !== state) continue;
    let score = 0;
    let ok = true;
    let firstPos = -1;
    for (let i = 0; i < terms.length; i++) {
      const t = terms[i];
      const pos = it.words.findIndex((w) => w.startsWith(t) || (t.length > 3 && w.startsWith(t.replace(/s$/, ''))));
      if (pos === -1) { ok = false; break; }
      if (i === 0) firstPos = pos;
      // Earlier matches are more relevant; the first word is the food's main name in USDA naming.
      // USDA prefixes many foods with a group word ("Fish, salmon…"); treat the word after it as the main name.
      const lead = pos === 0 || (pos === 1 && GROUP_WORDS.has(it.words[0]));
      score += lead ? 30 : Math.max(0, 12 - pos);
      if (it.words[pos] === t) score += 6;
    }
    if (!ok) continue;
    score -= it.words.length * 0.4; // prefer plainer descriptions
    if (it.food.source === 'custom') score += 8;
    if (quickPickIds.has(it.food.id)) score += 14;
    // A dish people ask for by name ("jollof rice", "moin moin") — not when the word is incidental ("toast" in beans on toast).
    // Also when the whole phrase is in the dish's own name ("fried rice" → "Egg fried rice", "Chicken fried rice"), wherever it sits.
    // …only when the dish is a kind of it: the name ends with the phrase ("Egg fried rice"), not "Peanut butter sandwich".
    const named = terms.length > 1 && it.food.source === 'recipe' && !/^(vegan|vegetarian|high-protein|fresh|homemade|plain|classic|simple|mini|easy) /.test(it.lower) && (it.lower.split(' (')[0].endsWith(phrase) || it.norm.split(' (')[0].endsWith(phrase));
    if (it.food.source === 'recipe' && (firstPos === 0 || firstPos >= it.nameWords || named) && !(isIngredient && it.nameWords > 1)) score += 12;
    if (named && it.food.source === 'recipe') score += 20;
    // The exact phrase appears in the name ("sesame seeds" → "Seeds, sesame seeds, whole", not sesame paste).
    if (terms.length > 1 && (it.lower.includes(phrase) || it.norm.includes(phrase))) score += 10;
    // Food tables name things the other way round: "brown rice" is "Rice, brown", "whole milk" is "Milk, whole".
    // The food's name is exactly what was typed: best of all.
    if (it.lower === phrase || it.norm === phrase || (it.food.source === 'recipe' && (it.lower.startsWith(`${phrase} (`) || it.norm.startsWith(`${phrase} (`)))) score += 20;
    // Equally good matches: prefer the one people can measure in servings (spoons, cups, slices).
    if (it.food.portions.length) score += 2;
    if (terms.length === 2 && new RegExp(`^${terms[1]}s?, ${terms[0]}\\b`).test(it.lower)) score += 16;
    // One plain word ("carrot", "tomato", "onion"): the ingredient itself before juices, dips and sauces made from it.
    if (terms.length === 1) {
      const t = terms[0].replace(/(es|s)$/, '');
      if (new RegExp(`^${t}(es|s)?(,|$)`).test(it.lower)) {
        score += 8;
        // The everyday form: fresh/raw produce, or the generic record; not dried, pickled or powdered.
        if (/\b(dried|dehydrated|pickled|powder|sundried|sun-dried|canned|frozen|freeze-dried|flakes|concentrate|green)\b/.test(it.lower)) score -= 5;
        else if (!EATEN_COOKED.test(it.lower) && (/, (raw|fresh|nfs)\b/.test(it.lower) || /\b(raw|nfs)$/.test(it.lower))) score += 3;
      }
      if (new RegExp(`^${t}(es|s)? (juice|dip|sauce|soup|chips|flour|powder|paste|rings|cake|pie|bread|oil|salad|casserole|pudding|patty|ketchup|puree|drink|flavou?red)\\b`).test(it.lower)) score -= 6;
    }
    // Meat-free versions only when asked for ("bacon" is bacon).
    if (/\b(meatless|imitation|substitute|meat-free|soy-based)\b/.test(it.lower) && !terms.some((t) => /^(meatless|imitation|substitute|vegetarian|vegan|soy|plant)/.test(t))) score -= 12;
    if (PROCESSED_CATEGORIES.has(it.food.category)) score -= 10;
    if (PROCESSED_WORDS.test(it.lower)) score -= 5;
    // Ready meals ("…with potatoes, vegetable, frozen meal") only when asked for.
    if (/\b(frozen meal|tv dinner|frozen dinner|frozen entree|meals, entrees)\b/.test(it.lower) && !terms.some((t) => /^(frozen|meal|dinner|entree|tv)/.test(t))) score -= 15;
    if (/\b(meat only|skinless|boneless|lean)\b/.test(it.lower)) score += 3;
    // Everyday staples first: niche variants and survey-coding qualifiers sit below the plain food unless typed.
    const niche = it.lower.match(UNCOMMON);
    if (niche && !terms.some((t) => t.length > 2 && !/^(cooked|with|made|added|fat)$/.test(t) && niche[0].includes(t))) score -= 10;
    if (/\bno added fat\b/.test(it.lower) && !niche) score += 2;
    // Meat, fish, grains and beans are eaten cooked: a raw record would understate a cooked portion.
    if (!wantsRaw && (it.food.state === 'raw' || it.food.state === 'dry') && EATEN_COOKED.test(it.lower)) score -= 8;
    // Egg yolk or white only when asked: "boiled egg" means the whole egg.
    if (/\b(yolk|white|albumen)\b/.test(it.lower) && /\begg/.test(it.lower) && !terms.some((t) => /^(yolk|white|albumen)/.test(t))) score -= 12;
    scored.push({ f: it.food, s: score });
  }
  scored.sort((a, b) => b.s - a.s || a.f.name.length - b.f.name.length);
  return scored.slice(0, limit).map((x) => x.f);
}

/**
 * For a raw/dry record, find the matching cooked records (and vice versa) so the user
 * can log the state they actually weighed. Matches on the description up to the state word.
 */
export function counterparts(food: Food, all: Food[]): Food[] {
  if (food.state === 'na') return [];
  const m = food.name.match(/^(.*?),\s*(raw|cooked|dry|uncooked|unprepared)\b/i);
  const base = (m ? m[1] : food.name.split(',').slice(0, 2).join(',')).toLowerCase();
  const want: PrepState[] = food.state === 'cooked' ? ['raw', 'dry'] : ['cooked'];
  return all
    .filter((f) => f.id !== food.id && want.includes(f.state) && f.name.toLowerCase().startsWith(base))
    .sort((a, b) => a.name.length - b.name.length)
    .slice(0, 6);
}

/**
 * Swaps for a food you don't have: everyday foods (the quick picks and world dishes) with
 * a similar amount of protein and calories per 100 g, in the same state (cooked/raw).
 * The caller filters by diet and avoid list.
 */
export function similarFoods(food: Food, pool: Food[], max = 4): Food[] {
  const p = food.per100.protein, k = food.per100.kcal;
  if (k == null || k <= 0) return [];
  const base = food.name.split(',')[0].split(' (')[0].toLowerCase();
  const score = (f: Food) => {
    const fk = f.per100.kcal ?? 0;
    return Math.abs(f.per100.protein - p) / Math.max(p, 5) + Math.abs(fk - k) / k;
  };
  const seen = new Set<string>();
  return pool
    .filter((f) => f.id !== food.id && f.per100.kcal != null && (food.state === 'na' || f.state === food.state || f.state === 'na'))
    .filter((f) => !f.name.toLowerCase().startsWith(base))
    .filter((f) => Math.abs(f.per100.protein - p) <= Math.max(4, p * 0.35) && Math.abs((f.per100.kcal ?? 0) - k) <= Math.max(40, k * 0.35))
    .sort((a, b) => score(a) - score(b))
    .filter((f) => { const b = f.name.split(',')[0].split(' (')[0].toLowerCase(); if (seen.has(b)) return false; seen.add(b); return true; })
    .slice(0, max);
}

/** The same food listed by several national tables ("Onions, raw" in USDA, UK and Australia). */
export interface FoodGroup { food: Food; others: Food[]; conflict: boolean }

const dupKey = (f: Food) => `${f.state}|${f.name.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[*]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()}`;

/**
 * Group search results that are the same food from different sources, keeping the
 * best-ranked one in front. `conflict` = their calories per 100 g differ by more than 15%,
 * which usually means different varieties or methods — worth a look before choosing.
 */
export function groupDuplicates(list: Food[]): FoodGroup[] {
  const groups = new Map<string, FoodGroup>();
  const out: FoodGroup[] = [];
  for (const f of list) {
    const k = f.source === 'custom' || f.source === 'off' ? f.id : dupKey(f);
    const g = groups.get(k);
    if (g) g.others.push(f);
    else { const n = { food: f, others: [], conflict: false }; groups.set(k, n); out.push(n); }
  }
  for (const g of out) {
    const kc = [g.food, ...g.others].map((x) => x.per100.kcal).filter((v): v is number => v != null && v > 0);
    g.conflict = kc.length > 1 && Math.max(...kc) / Math.min(...kc) > 1.15;
  }
  return out;
}

/** Has the core numbers (calories, protein, carbs, fat, fibre). */
export const hasCoreNutrition = (f: Food) => f.per100.kcal != null && f.per100.carbs != null && f.per100.fat != null && f.per100.fiber != null;

export const STATE_LABEL: Record<PrepState, string> = {
  raw: 'Raw',
  cooked: 'Cooked',
  dry: 'Dry / uncooked',
  na: 'As sold',
};

/** Segments of USDA descriptions that add no meaning for a person logging food. */
const FILLER = /^(broilers? or fryers|broiler|all classes|mature seeds|regular|enriched|unenriched|without salt|with salt|without added salt|not fortified|year round average|all grades|separable lean and fat|separable lean only|trimmed to 0" fat|trimmed to 1\/8" fat|choice|select|prime|fresh|NFS|Includes foods for USDA's Food Distribution Program)$/i;
/** Group words USDA puts first ("Fish, salmon…"); dropped when the next segment names the food. */
const GROUP_PREFIX = /^(fish|crustaceans|mollusks|cereals|beverages|nuts|seeds|spices|snacks|game meat)$/i;
/** Preparation segments — shown next to the raw/cooked badge instead of in the title. */
const PREP = /\b(raw|cooked|uncooked|dry|roasted|boiled|baked|grilled|broiled|fried|pan-fried|pan-browned|braised|stewed|steamed|simmered|microwaved|poached|scrambled|toasted|heated|rotisserie|blanched|dry heat|moist heat|drained|unprepared|prepared)\b/i;

/**
 * Turn a USDA description into a short title and a detail line, e.g.
 * "Chicken, broilers or fryers, breast, meat only, cooked, roasted"
 *   → { title: "Chicken breast, meat only", detail: "roasted", prep: "cooked, roasted" }
 */
export function splitName(name: string): { title: string; detail: string } {
  const clean = name
    .replace(/\s*\(Includes foods for USDA's Food Distribution Program\)/i, '')
    .replace(/^Flour, gari \(cassava flour\)$/, 'Gari (toasted cassava)')
    .replace(/\*/g, '') // old West African records marked recipe-calculated foods with *
    .replace(/,\s*n=\d+$/i, ''); // and gave sample counts
  let parts = clean.split(/,\s*/).filter((p) => p && !FILLER.test(p));
  if (parts.length > 1 && GROUP_PREFIX.test(parts[0])) parts = parts.slice(1);
  // A leading dish name that starts with a cooking word ("Grilled sardines, Portuguese") is the food, not a preparation note.
  const isPrep = (p: string, i: number) => PREP.test(p) && !(i === 0 && parts.length > 1 && p.replace(new RegExp(PREP.source, 'gi'), '').replace(/\(.*?\)/g, '').replace(/[^a-z]/gi, '').length >= 3);
  const core = parts.filter((p, i) => !isPrep(p, i));
  const prep = parts.filter((p, i) => isPrep(p, i) && !/^(raw|cooked|dry|uncooked)$/i.test(p));
  if (!core.length) return { title: cap(clean), detail: '' };
  // "Chicken" + "breast" reads better as "Chicken breast".
  let title = core[0];
  let rest = core.slice(1);
  // Only for one-word heads ("Chicken, breast"); multi-word heads are already natural ("Chicken thigh, skin eaten").
  if (rest.length && rest[0].split(' ').length <= 2 && !title.includes(' ') && !/\d|%|\(/.test(rest[0]) && !/^(with|and|in|on|or|without|from)\b/i.test(rest[0]) && !/\bonly$/i.test(rest[0])) {
    const word = rest[0];
    const isPart = PART.test(word) || (/^egg$/i.test(title) && /^(white|yolk)$/i.test(word));
    // Cuts/parts follow the food ("Chicken breast"); descriptors lead it ("Greek yogurt", "White rice").
    title = isPart ? `${title} ${word.toLowerCase()}` : `${word} ${title.toLowerCase()}`;
    rest = rest.slice(1);
  }
  const extra = rest.slice(0, 2);
  return {
    title: cap([title, ...extra].join(', ')),
    detail: [...rest.slice(2), ...prep].join(', '),
  };
}

const PART = /^(breast|thigh|leg|wing|drumstick|back|neck|giblets|liver|heart|kidney|tongue|loin|tenderloin|sirloin|ribeye|rib|ribs|chuck|brisket|round|shank|shoulder|fillet|fillets|steak|chop|chops|ham|belly|flank|skirt)$/i;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const fdcUrl = (fdcId: number) => `https://fdc.nal.usda.gov/food-details/${fdcId}/nutrients`;

/**
 * The first search result that really contains every word of one of the queries
 * (whole words, allowing plurals; "cooked" also matches any cooked record). Used for
 * AI-suggested names, where a loose match (e.g. "moi" → "moisture") would be misleading.
 */
const OTHER_FORM = new Set(['bran', 'germ', 'leafy', 'leaves', 'leaf', 'tips', 'shoots', 'sprouted', 'sprouts', 'flour', 'meal', 'roll', 'loaf', 'powder', 'dehydrated', 'dried', 'canned', 'frozen', 'breaded', 'babyfood', 'luncheon', 'sticks']);

export function confidentMatch(queries: string[], opts: SearchOptions = {}): Food | undefined {
  const same = (w: string, t: string) => w === t || w === `${t}s` || w === `${t}es` || t === `${w}s` || SYNONYMS[t] === w || (t.endsWith('y') && w === `${t.slice(0, -1)}ies`);
  for (const q of queries) {
    const terms = tokenize(q).filter((t) => t.length > 1);
    if (!terms.length) continue;
    if (isCurated(q)) { const f = searchFoods(q, { ...opts, limit: 1 })[0]; if (f) return f; }
    const hits = searchFoods(q, { ...opts, limit: 25 }).filter((f) => {
      const words = tokenize(f.name);
      return terms.every((t) => words.some((w) => same(w, t)) || (t === 'cooked' && f.state === 'cooked'));
    });
    // Skip records about a different part or product (leaves, flour, rolls…) unless the query asks for it.
    const fit = hits.filter((f) => !tokenize(f.name).some((w) => OTHER_FORM.has(w) && !terms.includes(w)));
    // The plain food before one with things nobody mentioned ("Granola with milk" isn't granola).
    if (fit.length) return fit.map((f, i) => ({ f, s: addsMore(q, f) + i * 0.12 })).sort((a, b) => a.s - b.s)[0].f;
  }
  return undefined;
}

/** The measured "weighed with bone(s)" record for this food, if the tables have one (UK CoFID, AU). */
export function boneInFood(_food: Food, queries: string[] | null): Food | null {
  for (const q of queries ?? []) {
    const hit = searchFoods(q, { limit: 20 }).find((f) => /with bones?\b/i.test(f.name));
    if (hit) return hit;
  }
  return null;
}

/** A name we've mapped by hand to the right record. */
export const isCurated = (said: string): boolean => { const q = said.trim().toLowerCase().replace(/\s+/g, ' '); const to = COOKED.find(([re]) => re.test(q))?.[1] ?? EXACT[q]; return !!to && curated(to, { limit: 1 }).length > 0; };

const STOP = new Set(['a', 'an', 'the', 'of', 'some', 'my', 'with', 'and', 'plain', 'fresh', 'homemade', 'nigerian', 'style', 'piece', 'pieces', 'plate', 'bowl', 'cup', 'glass']);
/**
 * Is this food really what was said? True when a known everyday name maps to it, or when every
 * word said (allowing plurals and one-letter slips) is in the food's name or other names.
 * False means: show alternatives and ask — never silently log something unrelated ("fanta" → fufu).
 */
export function matchIsConfident(said: string, food: Food, wordsOnly = false): boolean {
  const q = said.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!wordsOnly && (COOKED.some(([re]) => re.test(q)) || EXACT[q] || PHRASES.some(([re]) => re.test(q)))) return true;
  if (food.source === 'custom') return true;
  const words = tokenize(`${food.name} ${food.aliases?.join(' ') ?? ''}`);
  const asked = tokenize(q).map((t) => SYNONYMS[t] ?? t).filter((t) => !STOP.has(t) && !/^\d/.test(t));
  if (!asked.length) return true;
  const hit = (t: string) => words.some((w) => w.startsWith(t) || t.startsWith(w.replace(/s$/, '')) && w.length >= 4 || (t.length >= 5 && editDistance(t, w, 2) <= 1));
  const n = asked.filter(hit).length;
  return n === asked.length || (asked.length >= 3 && n >= asked.length - 1);
}