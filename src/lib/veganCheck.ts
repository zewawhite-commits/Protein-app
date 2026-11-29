/**
 * "Is this vegan?" for packaged products: reads the ingredient list (and Open Food Facts' own analysis
 * and the maker's labels) and explains the answer. Ambiguous ingredients are never counted as vegan
 * or vegetarian: they are flagged as uncertain.
 */
export type Verdict = 'yes' | 'no' | 'unsure' | 'unknown';
export interface VeganCheck { vegan: Verdict; vegetarian: Verdict; animal: string[]; notVegetarian: string[]; unsure: string[]; why: string; source: string }

/** Not vegetarian: meat, fish and things made from them. */
const MEAT: [RegExp, string][] = [
  [/\b(beef|pork|chicken|turkey|lamb|mutton|veal|duck|goose|venison|bacon|ham|salami|pepperoni|chorizo|meat)\b/, 'meat'],
  [/\b(fish|anchov\w*|tuna|salmon|sardines?|mackerel|cod|shrimps?|prawns?|crab|lobster|oyster|mussels?|clams?|squid|krill)\b/, 'fish or seafood'],
  [/\bfish (sauce|oil|gelatin)\b|\bshrimp paste\b|\bbonito\b|\bdashi\b/, 'fish product'],
  [/\bgelatin[e]?\b|\be ?441\b/, 'gelatin'],
  [/\blard\b|\btallow\b|\bsuet\b|\bdripping\b/, 'animal fat'],
  [/\b(chicken|beef|meat|pork|fish) (stock|broth|extract|fat)\b/, 'meat stock or fat'],
  [/\brennet\b(?! \((microbial|vegetable)\))/, 'animal rennet (unless stated microbial)'],
  [/\bcochineal\b|\bcarmine\b|\be ?120\b/, 'carmine (from insects)'],
  [/\bisinglass\b/, 'isinglass (from fish)'],
];
/** Vegetarian but not vegan. */
const ANIMAL: [RegExp, string][] = [
  [/\b(milk|cream|butter|ghee|cheese|yogh?urt|whey|casein\w*|lactose|milk ?(powder|solids|fat|protein)|buttermilk|curd|kefir|skimmed)\b/, 'dairy'],
  [/\b(eggs?|egg (white|yolk|powder)|albumen|ovalbumin|lysozyme|e ?1105)\b/, 'egg'],
  [/\bhoney\b|\broyal jelly\b|\bpropolis\b/, 'honey or bee product'],
  [/\bbeeswax\b|\be ?901\b|\bshellac\b|\be ?904\b/, 'beeswax or shellac'],
  [/\blanolin\b/, 'lanolin (from wool)'],
];
/** Can come from animals or plants: not called vegan unless the maker says so. */
const UNSURE: [RegExp, string][] = [
  [/\bnatural flavou?r(ing)?s?\b|\bflavou?rings?\b/, 'flavourings (source not stated)'],
  [/\bmono-? and di-?glycerides\b|\be ?471\b|\be ?472[a-f]?\b/, 'mono- and diglycerides E471/E472 (plant or animal)'],
  [/\bglycerol\b|\bglycerin[e]?\b|\be ?422\b/, 'glycerol (plant or animal)'],
  [/\bvitamin d3?\b|\bcholecalciferol\b/, 'vitamin D3 (often from wool)'],
  [/\bomega[- ]?3\b|\bdha\b|\bepa\b/, 'omega-3 (fish or algae)'],
  [/\bl-?cysteine\b|\be ?920\b/, 'L-cysteine (sometimes from feathers)'],
  [/\bstearic acid\b|\be ?570\b|\bmagnesium stearate\b|\be ?470b?\b/, 'stearates (plant or animal)'],
  [/\blactic acid\b|\be ?270\b/, 'lactic acid (usually plant, sometimes dairy)'],
  [/\bcalcium phosphate\b|\be ?341\b|\bbone\b/, 'calcium phosphate (sometimes from bone)'],
  [/\benzymes?\b/, 'enzymes (source not stated)'],
  [/\bcolou?rs?\b(?! \()/, 'colours (some come from insects)'],
];

const find = (text: string, rules: [RegExp, string][]) => [...new Set(rules.filter(([re]) => re.test(text)).map(([, l]) => l))];
/** Plant words that contain animal words ("coconut milk", "peanut butter", "egg-free"). */
const PLANT_ALIKE = /\b(coconut|soy|soya|almond|oat|rice|cashew|hemp|pea|plant|nut|peanut|shea|cocoa|apple|seed|sunflower)[ -](milk|cream|butter|yogh?urt|cheese|drink)\b|\b(milk|egg|dairy|meat|gelatin)[ -]free\b|\bmilk thistle\b|\bbutter beans?\b|\bbutternut\b|\beggplant\b|\bcream of tartar\b|\bcocoa butter\b|\bvegan \w+\b|\bvegetable rennet\b|\bmicrobial rennet\b/g;

export function veganCheck(ingredients: string | undefined, tags: string[] = []): VeganCheck {
  const t = (ingredients ?? '').toLowerCase().replace(PLANT_ALIKE, ' ');
  const has = (x: string) => tags.some((g) => g === x);
  const notVegetarian = find(t, MEAT);
  const animal = [...notVegetarian, ...find(t, ANIMAL)];
  const unsure = animal.length ? [] : find(t, UNSURE);
  const labelVegan = has('en:vegan'), labelVeg = has('en:vegetarian') || labelVegan;
  const noIngredients = !t.trim();
  let vegan: Verdict, vegetarian: Verdict, why: string, source = 'the ingredient list';
  // The product database's own analysis: "non-vegan" settles it; "maybe-vegan" or a vegetarian-only label means the list
  // on file may be incomplete (e.g. Nutella listed as just "sugar, palm oil"), so never answer a plain "yes".
  const dbNonVegan = has('en:non-vegan'), dbNonVeg = has('en:non-vegetarian');
  const doubt = !labelVegan && !has('en:vegan') && (has('en:maybe-vegan') || has('en:vegan-status-unknown') || (labelVeg && !labelVegan));
  if (!animal.length && (dbNonVegan || dbNonVeg)) {
    return { vegan: 'no', vegetarian: dbNonVeg ? 'no' : 'yes', animal, notVegetarian, unsure, why: dbNonVeg ? 'The product database marks it as containing meat or fish.' : 'The product database marks it as containing animal ingredients (often dairy or egg), even though they aren’t in the short ingredient list on file.', source: 'the product database' };
  }
  if (!animal.length && !noIngredients && doubt) {
    return { vegan: 'unsure', vegetarian: labelVeg ? 'yes' : 'unsure', animal, notVegetarian, unsure, why: 'The maker doesn’t label it vegan and the ingredient list on file may be incomplete. Check the pack for milk, egg or honey.', source: 'the ingredient list' };
  }
  if (animal.length) {
    vegan = 'no'; vegetarian = notVegetarian.length ? 'no' : 'yes';
    why = `Contains ${animal.join(', ')}.`;
  } else if (noIngredients) {
    if (labelVegan || has('en:vegan-status:vegan')) { vegan = 'yes'; vegetarian = 'yes'; why = 'The maker labels it vegan. No ingredient list to check.'; source = 'the label'; }
    else if (labelVeg) { vegan = 'unsure'; vegetarian = 'yes'; why = 'The maker labels it vegetarian. No ingredient list to check for dairy, egg or honey.'; source = 'the label'; }
    else { vegan = 'unknown'; vegetarian = 'unknown'; why = 'No ingredient list for this product yet. Check the pack.'; }
  } else if (unsure.length && !labelVegan) {
    vegan = 'unsure'; vegetarian = unsure.some((u) => /D3|L-cysteine|bone|insects|stearates|E471/.test(u)) && !labelVeg ? 'unsure' : 'yes';
    why = `No animal ingredients listed, but ${unsure.join(', ')} can come from animals. Check with the maker or look for a vegan label.`;
  } else {
    vegan = 'yes'; vegetarian = 'yes';
    why = labelVegan ? 'Labelled vegan, and no animal ingredients in the list.' : 'No animal ingredients in the list.';
  }
  return { vegan, vegetarian, animal, notVegetarian, unsure, why, source };
}
