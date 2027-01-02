import { realNames } from './recordTags.js';
import { allergensIn } from './allergens.js';
/**
 * Protein target suggestion from onboarding answers. A starting point the user can
 * change — not medical advice. Reference points:
 *  - 0.8 g/kg: adult RDA (US National Academies, Dietary Reference Intakes 2005)
 *  - 1.4–2.0 g/kg: International Society of Sports Nutrition position stand for
 *    exercising individuals (Jäger et al., 2017)
 *  - ~1.6 g/kg: intake above which added protein stopped improving resistance-training
 *    gains in a meta-analysis (Morton et al., Br J Sports Med 2018)
 *  - 1.0–1.2 g/kg: recommended for healthy adults aged 65+ (PROT-AGE study group,
 *    Bauer et al., J Am Med Dir Assoc 2013)
 *  - 1.1 g/kg: RDA during pregnancy and breastfeeding (US National Academies, DRI 2005)
 */
import type { ActivityLevel, Diet, FitnessGoal, Food } from './types.js';

const BY_ACTIVITY: Record<ActivityLevel, number> = { sedentary: 0.8, light: 1.2, active: 1.6, athlete: 1.8 };
const GOAL_FLOOR: Record<FitnessGoal, number> = { muscle: 1.6, fatloss: 1.8, performance: 1.6, maintain: 0, health: 0 };

export interface PersonFactors { age?: number; pregnant?: boolean }

export function suggestGramsPerKg(goal: FitnessGoal, activity: ActivityLevel, person: PersonFactors = {}): number {
  // Higher targets assume training; without it, stay at the general-population levels.
  let floor = activity === 'sedentary' ? Math.min(GOAL_FLOOR[goal], 1.2) : GOAL_FLOOR[goal];
  if ((person.age ?? 0) >= 65) floor = Math.max(floor, 1.0);
  if (person.pregnant) floor = Math.max(floor, 1.1);
  return Math.min(2.0, Math.max(BY_ACTIVITY[activity], floor));
}

/** With several goals, use the one that asks for the most protein. */
export function primaryGoal(goals: FitnessGoal[], activity: ActivityLevel): FitnessGoal {
  return goals.reduce((best, g) => (suggestGramsPerKg(g, activity) > suggestGramsPerKg(best, activity) ? g : best), goals[0] ?? 'health');
}

export function suggestionReason(goal: FitnessGoal, activity: ActivityLevel, gPerKg: number, person: PersonFactors = {}): string {
  if (person.pregnant && gPerKg <= 1.1) return 'During pregnancy and breastfeeding the recommended intake rises to about 1.1 g/kg.';
  if ((person.age ?? 0) >= 65 && gPerKg <= 1.2) return 'From age 65, experts recommend about 1.0–1.2 g/kg to help keep muscle and strength.';
  if (gPerKg <= 0.8) return 'The adult Recommended Dietary Allowance (0.8 g/kg) covers the needs of most people who don’t train.';
  if (goal === 'muscle') return 'Around 1.6 g/kg is where extra protein stopped adding muscle gains in a large study of people who lift.';
  if (goal === 'fatloss' && activity !== 'sedentary') return 'Eating toward the top of the 1.4–2.0 g/kg sports range helps keep muscle while losing fat.';
  return 'Within the 1.4–2.0 g/kg range recommended for people who exercise regularly.';
}

const MEAT = /\b((?<!\b(cauliflower|tofu|mushroom|seitan|tempeh|cabbage|celeriac|aubergine|eggplant|sauce,|tuna|salmon|swordfish|halibut|cod|marlin|fish|shark|trout|mackerel|hake|monkfish) )steaks?\b(?! (fries|fry|cut|sauce|seasoning|spice))|sirloin|rib-?eye|brisket|spare ribs?|short ribs?|filet mignon|meatballs?|meatloaf|chicken|beef|pork|lamb|turkey|veal|ham|bacon|sausages?|duck|goat|mutton|venison|rabbit|liver|tripe|(?<!beans, )kidneys?(?! beans?)|gizzards?|oxtails?|suya|meats?|lard|gelatin|gelatine|pepperoni|salami|chorizo|frankfurters?|hot dogs?|bologna|pastrami|jerky|game|quail|goose|pigeon|snail|stock, (beef|chicken)|broth, (beef|chicken)|bone broth|kielbasas?|\w*wursts?|braunschweigers?|wieners?|mortadella|prosciutto|pancetta|andouille|boerewors|biltong|(?<!(falafel|tofu|halloumi|seitan) )gyros?|doner)\b/i;
const FISH = /\b(fish|salmon|tuna|shrimps?|prawns?|crustaceans|mollusks|cod|sardines?|catfish|tilapia|mackerel|anchov(y|ies)|crabs?|lobsters?|oysters?|mussels?|clams?|scallops?|squid|octopus|crayfish|periwinkles?|herring|trout|haddock|hake|croaker|stockfish|seafood|calamari|worcestershire|caesar dressing|dashi|bonito)\b/i;
const ANIMAL = /\b(eggs?|milk|cheeses?|yogh?urts?|whey|casein|cream|butter|honey|ghee|mayonnaise|paneer|custard|kefir|buttermilk|lactose|pesto|mayo|mayonnaise|meringues?|lassi|tzatziki|labneh|ricotta|mozzarella|feta|parmesan|cheddar|gouda|brie|camembert|halloumi|gruyere|gruyère|mascarpone|pecorino|emmental|provolone|gorgonzola|stilton|manchego|edam)\b/i;
/** Plant foods whose names contain an animal word ("peanut butter", "soy milk", "eggplant" is fine already). */
const PLANT_ALIKE = /\b(vegetarian|vegan|veggie|plant-based|meat-free) (sausages?( rolls?)?|burgers?|mince|nuggets|bacon|hot dogs?|meatloaf|meatballs?|steaks?)\b|\b(peanut|almond|cashew|nut|seed|shea|cocoa|apple|soy|soya|sunflower|groundnut|sesame)\s+butter\b|\b(coconut|soy|soya|almond|oat|rice|cashew|hemp|pea)\s+(milk|cream|yogh?urt|cheese)\b|\byogh?urt, (coconut|soy|almond)( milk)?\b|\bcheese substitute\b|\bvegan mayonnaise\b|\bmeatless\b|\bveggie\b|\bvegan\b|\bcream of tartar\b|\b(coconut|grated) meat\b|\bplant-based\b|\b(non-?dairy|dairy-free)\b/gi;

/**
 * Food-table names don't always say "meat" ("Bison, ground", "Whopper", "Bass, sea, raw"), but their food group does.
 * Used for foods without an ingredient list, unless the name says it's a plant version.
 */
const MEAT_GROUP = /^(beef|pork|bacon|ham|chicken|turkey|poultry|lamb|liver|meat|sausages|frankfurter|cold cuts|deli and cured meat|burgers|reptiles)\b/i;
const FISH_GROUP = /^(fish|finfish|shellfish|seafood)\b/i;
const DAIRY_GROUP = /^(milk|flavored milk|cheese|cottage|cream|dairy|eggs and|egg\/|yogurt|ice cream|macaroni and cheese|butter and animal)\b/i;
const PLANT_VERSION = /\b(meatless|meat-free|vegetarian|vegan|veggie|vegetable (burger|sausage|kebab|patty)|veget(able|arian) bake|nut roast|soya?|tofu|quorn|plant-based|non-?dairy|seaweed|nori)\b/i;
const PLANT_FAT = /\b(margarine|cocoa powder|sorbet|lollies|soya?|almond|coconut|oat|rice|hemp|plant-based|non-?dairy|fat spread|low fat spread|reduced fat spread|baking fat)\b/i;
/** Baked goods and desserts are normally made with egg, milk or butter, so without an ingredient list they aren't called vegan. */
const EGG_MILK_NAME = /\b(tiramisu|brownies?|cookies?|(?<!potato )pancakes?|waffles?|croissants?|(?<!english )muffins?(?!, english)|puddings?|doughnuts?|eclairs?|trifle|mousse|fudge|milk chocolate|caramels?|danish pastry|brioche|crepes?|scones?|souffle|french toast|cupcakes?|macaroons?|toffee|nougat|sundae|shakes?|sponge|biscuits?, (sweet|cookies|melting)|(?<!(rice|corn|bean|oat|potato|popcorn|fish) )cakes?)\b/i;
const EGG_MILK_GROUP = /^(cakes and pies|doughnuts|pancakes|pudding|cookies)\b/i;
const EGG_MILK_EXCEPT = /\b(syrup|cabbage|flour|shortening|margarine|cereals|popcorn|cowpea|bean|glutinous|snacks, (rice|corn)|rice cakes?|soy-based|cracker|savoury)\b/i;
/** Names that mean meat or fish on their own. */
const MEAT_NAME = /\b(?<!(cauliflower|tofu|mushroom|seitan|sauce,) )steaks?\b(?! (fries|fry|cut|sauce))|\b(?<!\b(rolls,|relish,|in) )hamburgers?\b(?! (bun|rol|or hot ?dog))|\b(cheeseburgers?|whopper|big mac|quarter pounder|meatballs?|meatloaf|poultry(?! seasoning)|chitterlings?|sweetbreads?|bison|ostrich|emu|kangaroo|wallaby|crocodile|camel(?!,? milk|’s)|buffalo, (riverine|swamp)|frankfurt|spam|gelatins|chick-n-strips|cow skin|animal fat|drippings?|(?<!vegetable )suet(?!, vegetable)|brawn|black pudding)\b/i;
const FISH_NAME = /\b(eels?|caviar|abalone|codfish|ceviche|bouillabaisse|sharks?|sprats?|snapper|whiting|mullet|barramundi|halibut|silver perch|fillet|sushi roll, california|sushi, NFS)\b/i;

const AVOID_RULES: Record<string, RegExp> = {
  Peanuts: /\bpeanut/i,
  'Tree nuts': /\b(almond|cashew|walnut|pecan|hazelnut|pistachio|macadamia|brazil nut|nuts?)\b/i,
  Dairy: /\b(milk|cheese|yogh?urt|cream|butter|whey|ghee|paneer)\b/i,
  Eggs: /\beggs?\b/i,
  Fish: FISH,
  Shellfish: /\b(shrimp|prawns?|crab|lobster|crustaceans?|mollusks?|mussels?|oysters?|clams?|squid|scallops?|crayfish)\b/i,
  Gluten: /\b(wheat|bread|pasta|spaghetti|macaroni|barley|rye|flour|couscous|noodles?|biscuits?|cake|pizza|chapati|naan|roti|pita)\b/i,
  Soy: /\b(soy|soya|tofu|edamame|miso|tempeh)\b/i,
  Sesame: /\b(sesame|tahini)\b/i,
  Pork: /\b(pork|ham|bacon|sausages?|lard|gammon|prosciutto|pancetta|pepperoni|salami|mortadella|chitterlings?|scrapple|spam|hog maws)\b/i,
  Beef: /\b(beef|cow skin|oxtails?|veal|hamburgers?|cheeseburgers?)\b/i,
  Alcohol: /\b(beer|wine|alcohol|spirits|vodka|whisky|rum|cider|lager)\b/i,
};
const PREF_AVOIDS: Record<string, string[]> = { Halal: ['Pork', 'Alcohol'], Kosher: ['Pork', 'Shellfish'], 'Gluten-free': ['Gluten'], 'Dairy-free': ['Dairy'] };

/** Whether a food fits everything the person picked: diet, extra preferences and allergies. */
export function fitsPrefs(food: Pick<Food, 'name' | 'per100'>, p: { diet?: Diet; dietPrefs?: string[]; avoid?: string[] } | null | undefined): boolean {
  if (!p) return true;
  if (!fitsDiet(food, p.diet)) return false;
  const avoid = new Set([...(p.avoid ?? []), ...(p.dietPrefs ?? []).flatMap((d) => PREF_AVOIDS[d] ?? [])]);
  // Both checks: the fuller allergen names (hidden sources, regional names) and the older simple rules.
  for (const a of avoid) if (allergensIn(food.name, [a]).length || AVOID_RULES[a]?.test(food.name)) return false;
  const prefs = p.dietPrefs ?? [];
  if ((prefs.includes('Keto') || prefs.includes('Low-carb')) && (food.per100.carbs ?? 0) > (prefs.includes('Keto') ? 5 : 15)) return false;
  if (prefs.includes('Low-sugar') && (food.per100.sugar ?? 0) > 10) return false;
  return true;
}

/**
 * Whether a food fits a diet, judged from its name and, for dishes, its ingredient list
 * (so egusi soup made with beef isn't called vegetarian). Used to tailor suggestions and the
 * Vegetarian / Vegan filter; it never hides anything from a plain search.
 */
export function fitsDiet(food: Pick<Food, 'name'> & { category?: string; source?: string; sourceNote?: string; recipe?: { ingredients: { name: string }[] } }, diet: Diet | undefined): boolean {
  if (!diet || diet === 'all' || diet === 'flexitarian') return true;
  if (diet === 'plant-based') return fitsDiet(food, 'vegan');
  if (diet === 'jain') {
    if (!fitsDiet(food, 'vegetarian')) return false;
    const text = dietText(food);
    if (EGG.test(text) || JAIN.test(text)) return false;
    // A mixed dish with no ingredient list nearly always has onion or garlic in it: don't promise it's fine.
    return text !== `${food.name}; `.replace(PLANT_ALIKE, ' ') || !JAIN_UNSURE.test(food.name) || /\bjain\b/i.test(food.name);
  }
  if (diet === 'lacto-vegetarian' || diet === 'ovo-vegetarian') {
    if (!fitsDiet(food, 'vegetarian')) return false;
    if (fitsDiet(food, 'vegan')) return true;
    const text = dietText(food);
    return diet === 'lacto-vegetarian' ? !EGG.test(text) : !DAIRY.test(text);
  }
  // Packaged products come without an ingredient list: only call them vegan / vegetarian when the maker says so.
  if ((food.source === 'off' || food.source === 'usda-branded') && diet !== 'pescatarian') {
    return diet === 'vegan' ? /\b(vegan|plant-based)\b/i.test(food.name) : /\b(vegan|vegetarian|veggie|plant-based|meatless)\b/i.test(food.name);
  }
  const ingredients = food.recipe ? food.recipe.ingredients.map((i) => i.name).join('; ') : /standard recipe|^Your recipe/i.test(food.sourceNote ?? '') ? realNames(food.sourceNote ?? '').replace(/\([^)]*(version of|served with) [^)]*\)/, '') : ''; // "(vegan version of Goat pepper soup)" names the original dish, not an ingredient
  // Named as vegan / plant-based by its maker or recipe: trust that.
  if (/\b(vegan|plant-based|meatless)\b/i.test(food.name) && !ingredients) return true;
  // A vegan or vegetarian recipe is judged by what's in it: "Vegan tigelle with prosciutto" is named after the dish it copies.
  const text = `${ingredients && /^(vegan|vegetarian)\b/i.test(food.name) ? '' : food.name}; ${ingredients}`.replace(PLANT_ALIKE, ' ');
  const named = ingredients || PLANT_VERSION.test(food.name) ? '' : food.name.replace(PLANT_ALIKE, ' ');
  const group = named ? food.category ?? '' : '';
  const fishy = FISH.test(text) || FISH_NAME.test(named) || FISH_GROUP.test(group);
  // "Salmon steaks" are fish.
  if (MEAT.test(text) || MEAT_GROUP.test(group) || MEAT_NAME.test(fishy ? named.replace(/\bsteaks?\b/gi, ' ') : named)) return false;
  if (diet === 'pescatarian') return true;
  if (fishy) return false;
  if (diet === 'vegetarian') return true;
  return !ANIMAL.test(text) && !/\bcheeseburger/i.test(named) && !(DAIRY_GROUP.test(group) && !PLANT_FAT.test(named))
    && !((EGG_MILK_NAME.test(named) || EGG_MILK_GROUP.test(group)) && !EGG_MILK_EXCEPT.test(named));
}

/** What Jain food leaves out besides meat, fish and eggs: roots and bulbs, mushrooms, honey and alcohol. Dried ginger and turmeric powder are normally fine. */
const JAIN = /\b(onions?|shallots?|garlic|leeks?|scallions?|chives?|ramps|potato(es)?|yams?|cassava|manioc|yuca|tapioca|garri|gari|fufu|taro|cocoyams?|eddoes?|carrots?|beets?|beetroots?|radish(es)?|daikon|mooli|turnips?|parsnips?|rutabagas?|swedes?|celeriac|jicama|lotus root|horseradish|wasabi|mushrooms?|truffles?|honey|mead|wine|beer|rum|brandy|whisk(e)?y|vodka|(fresh|raw) (ginger|turmeric)|(ginger|turmeric) root|ginger(?!,? (ground|powder|powdered|dried|dry|ale|beer|tea))(?<!(ground|dried|dry|powdered),? ginger))\b/i;
const JAIN_UNSURE = /\b(curr(y|ies)|soups?|stews?|sauces?|gravy|masala|biryani|pilaf|pilau|pulao|pizzas?|samosas?|pakoras?|bhaji|kebabs?|burgers?|hummus|falafel|chutney|pickles?|salsa|ketchup|stock|broth|bouillon|stuffing|casserole|ratatouille|chili|dal|daal|dhal|dahl|sambar|rasam|noodles|fried rice|crisps|chips|seasoning|dressing|dip|patty|patties|sausages?|tagine|ramen|kimchi|spring rolls?|dumplings?)\b/i;
const EGG = /\b(eggs?|meringues?|mayo|mayonnaise|custard|omelett?es?|frittata|quiche)\b/i;
const DAIRY = /\b(milk|cheeses?|yogh?urts?|whey|casein|cream|butter|ghee|paneer|kefir|buttermilk|lactose|lassi|tzatziki|labneh|ricotta|mozzarella|feta|parmesan|custard|ice cream|cheddar|gouda|brie|camembert|halloumi|gruyere|gruyère|mascarpone|pecorino|emmental|provolone|gorgonzola|stilton|manchego|edam)\b/i;
/** A food's name and (for dishes) its ingredients, with plant foods named like animal ones taken out. */
/** The word lists behind fitsDiet for something with an ingredient list, for the recipe search on the server. */
export const DIET_WORDS = { MEAT, FISH, ANIMAL, PLANT_ALIKE, EGG, DAIRY, JAIN };

function dietText(food: Parameters<typeof fitsDiet>[0]): string {
  const ingredients = food.recipe ? food.recipe.ingredients.map((i) => i.name).join('; ') : /standard recipe|^Your recipe/i.test(food.sourceNote ?? '') ? realNames(food.sourceNote ?? '').replace(/\([^)]*(version of|served with) [^)]*\)/, '') : '';
  return `${food.name}; ${ingredients}`.replace(PLANT_ALIKE, ' ');
}

/** Every eating style people can pick, with what it means (shown in the app and given to the AI). */
export const DIET_INFO: Record<Diet, { label: string; sub: string; rule: string }> = {
  all: { label: 'No dietary restrictions', sub: 'Meat, fish, dairy, eggs and plants', rule: 'eats everything' },
  flexitarian: { label: 'Flexitarian', sub: 'Mostly plants, sometimes meat or fish', rule: 'flexitarian: mostly plant-based, with occasional meat or fish; lean towards plant meals' },
  pescatarian: { label: 'Pescatarian', sub: 'Fish and seafood, no meat', rule: 'pescatarian: no meat or poultry; fish, seafood, dairy and eggs are fine' },
  vegetarian: { label: 'Vegetarian', sub: 'No meat or fish; dairy and eggs fine', rule: 'vegetarian: no meat, poultry, fish or seafood, and no meat stock, fish sauce or gelatin; dairy and eggs are fine' },
  'lacto-vegetarian': { label: 'Lacto-vegetarian', sub: 'Vegetarian with dairy, no eggs', rule: 'lacto-vegetarian: no meat, poultry, fish, seafood or eggs, and no meat stock, fish sauce or gelatin; dairy is fine' },
  'ovo-vegetarian': { label: 'Ovo-vegetarian', sub: 'Vegetarian with eggs, no dairy', rule: 'ovo-vegetarian: no meat, poultry, fish, seafood or dairy, and no meat stock, fish sauce or gelatin; eggs are fine' },
  jain: { label: 'Jain', sub: 'Vegetarian, no eggs, roots, onion or garlic', rule: 'Jain vegetarian: no meat, poultry, fish, seafood, eggs, honey, gelatin, alcohol or mushrooms, and nothing that grows as a root or bulb (no onion, garlic, potato, carrot, beetroot, radish, yam, cassava or fresh ginger); dairy is fine' },
  vegan: { label: 'Vegan', sub: 'No animal foods at all', rule: 'vegan: no meat, fish, seafood, dairy, eggs, honey, gelatin, meat or fish stock, fish sauce, shrimp paste or other animal-derived ingredients' },
  'plant-based': { label: 'Plant-based', sub: 'Whole plant foods, no animal foods', rule: 'plant-based: no animal foods (as vegan), favouring whole plant foods such as beans, lentils, grains, vegetables, fruit, nuts and seeds' },
};
export const DIETS_ORDER: Diet[] = ['all', 'flexitarian', 'pescatarian', 'vegetarian', 'lacto-vegetarian', 'ovo-vegetarian', 'jain', 'vegan', 'plant-based'];
/** Plain-language diet rule to give the AI, plus any extra preferences. */
export const dietForAi = (diet?: Diet, prefs?: string[]) => [diet && diet !== 'all' ? DIET_INFO[diet]?.rule ?? diet : '', ...(prefs ?? [])].filter(Boolean).join('; ') || undefined;
/** The vegan / vegetarian family a diet belongs to, for simple filters. */
export const plantLevel = (diet?: Diet): 'vegan' | 'vegetarian' | null => (diet === 'vegan' || diet === 'plant-based' ? 'vegan' : diet === 'vegetarian' || diet === 'lacto-vegetarian' || diet === 'ovo-vegetarian' || diet === 'jain' ? 'vegetarian' : null);

/** "Vegan" / "Vegetarian" label for a food, or null. */
export const dietLabel = (food: Parameters<typeof fitsDiet>[0]): 'Vegan' | 'Vegetarian' | null =>
  // A person's own food with no ingredients listed: its name alone can't promise it's vegan.
  food.source === 'custom' && !food.recipe?.ingredients.length && !/\b(vegan|vegetarian|plant-based)\b/i.test(food.name) ? null : (fitsDiet(food, 'vegan') ? 'Vegan' : fitsDiet(food, 'vegetarian') ? 'Vegetarian' : null);
