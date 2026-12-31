/**
 * Food-specific measurements. A cup of rice and a cup of chicken don't weigh the same, so every
 * household measure comes from the food itself:
 *  - measures in the food's own record (USDA, FAO/INFOODS, UK, Australia…) are "verified":
 *    the agency weighed that measure of that food;
 *  - "(typical)" sizes and standard-recipe portions are "estimated" (a sensible reference size);
 *  - volume units (ml, L, tsp, tbsp, cup, glass, can, bottle) are only offered for liquids,
 *    oils and sauces, converted with that food type's density.
 * Where nothing reliable exists we don't invent a size: people weigh it in grams instead.
 */
import type { Food } from './types.js';
import { typicalServing } from './typicalServing.js';
import { usualServing } from './usualServing.js';

export interface Measure { label: string; grams: number; verified: boolean; volume?: boolean }

/** Density in g per ml for foods measured by volume. Only these food types get volume units. */
const DENSITY: [RegExp, number, string][] = [
  [/\b(oil|ghee)\b/i, 0.92, 'oil'],
  [/\b(honey|syrup|molasses|treacle)\b/i, 1.4, 'syrup'],
  [/\b(milk|kefir|buttermilk|cream|custard|yogh?urt drink|ayran)\b/i, 1.03, 'milk'],
  [/\b(juice|smoothie|shake|nectar|(orange|lemon|lime|blackcurrant|fruits?|apple|peach|mango|tropical|citrus|barley) squash)\b/i, 1.04, 'juice'],
  [/\b(soda|cola|soft drink|lemonade|beer|cider|wine|zobo|kunu|chapman|horchata|licuado|fanta|sprite|pepsi|coca-cola|red bull|7 ?up|lucozade|gatorade|powerade|dr\.? pepper|mountain dew|irn-bru|tea|coffee|latte|water|drink|beverage)\b/i, 1.0, 'drink'],
  [/\b(soup|broth|stock|consomm[eé])\b/i, 1.0, 'soup'],
  [/\b(sauce|ketchup|mayonnaise|mayo|dressing|vinegar|soy sauce|gravy)\b/i, 1.05, 'sauce'],
];
/** Things that sound liquid but aren't (powders, mixes, solids made from milk). */
const NOT_LIQUID = /\b(powder|powdered|dry|dried|mix|bar|chocolate|cheese|butter|bread|cake|biscuit|cookie|candy|ice cream|solids|granules|leaves|bag)\b/i;

/** Drunk rather than spooned: what "100 ml" is an everyday measure of. */
export const isLiquidKind = (kind: string) => kind === 'milk' || kind === 'juice' || kind === 'drink';

/**
 * What the food is, without what it was cooked, packed or served in: "Beans, boiled in water" are beans and
 * "Tuna, canned in oil" is tuna, so neither is measured like water or oil.
 */
const itself = (name: string) => name.replace(/\([^)]*\)/g, ' ').replace(/[,\s]+(with|without|in|from|for|made|prepared|boiled|stewed|poached|steamed|simmered|cooked|packed|water added|-- water|juice pack|canned, juice|and water product)\b.*$/i, '').trim() || name;
/** Thick enough to spoon: measured by the spoon or cup, never as "100 ml" of a drink. */
const SPOONED = /\b(yogh?urts?|sour cream|cream, sour|whipp?(ed|ing)|topping|custard|cr[eè]me fra[iî]che|clotted|condensed)\b/i;
const NOT_DRUNK = /\b(bitter cola|(cola|kola) nuts?|water (yam|chest?nuts?|cress|melon)|cream (puffs?|crackers?|of (wheat|rice|tartar))|not reconstituted|undiluted|concentrates?|cordial base|beer salami|frozen novelt|popsicle|bars?|pie|squash,|seeds?)\b/i;

export function densityOf(food: Pick<Food, 'name' | 'category'> & { source?: Food['source'] }): { gPerMl: number; kind: string } | null {
  if (NOT_LIQUID.test(food.name) || NOT_DRUNK.test(food.name)) return null;
  if (/\b(coffee|tea|cocoa)\b.*\binstant\b/i.test(food.name) && !/reconstituted|prepared|made|iced|brewed|liquid/i.test(food.name)) return null; // The dry granules.
  const own = itself(food.name), text = `${own} ${food.category ?? ''}`;
  // A drink's label gives its numbers per 100 ml, so on a product 100 ml is exactly what the record says.
  const label = food.source === 'off' || food.source === 'usda-branded';
  for (const [re, d, kind] of DENSITY) {
    if (!re.test(isLiquidKind(kind) ? text : own)) continue;
    if (!isLiquidKind(kind)) return { gPerMl: d, kind };
    if (SPOONED.test(own)) return { gPerMl: d, kind: 'sauce' };
    // A drink word isn't enough: the food itself has to be a drink, or milk or cream.
    const group = groupOf({ name: own, category: food.category, source: food.source ?? 'custom' }), first = own.split(',')[0].trim();
    const named = /\b(squash|fanta|sprite|pepsi|coca-cola|red bull|7 ?up|lucozade|gatorade|powerade|dr\.? pepper|mountain dew|irn-bru|horchata|licuado)\b/i.test(own);
    if (group !== 'beverages' && !named && !(group === 'dairy' && /(^|\b)(milks?|kefir|buttermilk|cream|lassi|ayran|half and half|creamer)$/i.test(first))) return null;
    return { gPerMl: label ? 1 : d, kind };
  }
  return null;
}

const VOLUMES: [string, number][] = [['1 tsp', 5], ['1 tbsp', 15], ['1 cup (240 ml)', 240], ['1 glass (250 ml)', 250], ['1 can (330 ml)', 330], ['1 bottle (500 ml)', 500], ['1 litre', 1000]];
/** Volume measures that suit each kind (no "bottle of oil" or "glass of ketchup"). */
const FOR_KIND: Record<string, string[]> = {
  oil: ['1 tsp', '1 tbsp', '1 cup (240 ml)'],
  syrup: ['1 tsp', '1 tbsp'],
  sauce: ['1 tsp', '1 tbsp', '1 cup (240 ml)'],
  milk: ['1 tbsp', '1 cup (240 ml)', '1 glass (250 ml)', '1 bottle (500 ml)', '1 litre'],
  juice: ['1 cup (240 ml)', '1 glass (250 ml)', '1 can (330 ml)', '1 bottle (500 ml)', '1 litre'],
  drink: ['1 cup (240 ml)', '1 glass (250 ml)', '1 can (330 ml)', '1 bottle (500 ml)', '1 litre'],
  soup: ['1 cup (240 ml)'],
};

/** Labels from source tables that confuse people; the weight is still available in grams. */
const UNHELPFUL = /guideline amount|linear inch|cubic inch|surface inch|yield from|excluding refuse|\bNLEA\b|not eaten|snack-size|\bNFS\b|^1 oz\b|^1 lb\b|^1 fl oz/i;

/** Shorter, clearer names for source-table measure labels. */
export function tidyLabel(label: string): string {
  return label
    .replace(/\s*\(typical\)/i, '')
    .replace(/^1 oz cooked portion$/i, '1 cooked portion')
    .replace(/,\s*cooked,?\s*/i, ' cooked ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const isEstimated = (food: Pick<Food, 'source'>, label: string) =>
  /\(typical\)/i.test(label) || food.source === 'recipe';

export type FoodGroup =
  | 'rice_grains' | 'meat' | 'poultry' | 'fish' | 'seafood' | 'eggs' | 'beans' | 'pasta' | 'bread' | 'fruit' | 'vegetables'
  | 'tubers' | 'nuts' | 'dairy' | 'oils' | 'sauces' | 'soups' | 'salads' | 'cereals' | 'snacks' | 'desserts' | 'beverages'
  | 'protein_powder' | 'spreads' | 'mixed' | 'other';

export const GROUP_NAMES: Record<FoodGroup, string> = {
  rice_grains: 'Rice and grains', meat: 'Meat', poultry: 'Poultry', fish: 'Fish', seafood: 'Seafood', eggs: 'Eggs', beans: 'Beans and legumes',
  pasta: 'Pasta and noodles', bread: 'Bread and bakery', fruit: 'Fruit', vegetables: 'Vegetables', tubers: 'Tubers and roots', nuts: 'Nuts and seeds',
  dairy: 'Dairy', oils: 'Oils and fats', sauces: 'Sauces and condiments', soups: 'Soups and stews', salads: 'Salads', cereals: 'Cereals and breakfast',
  snacks: 'Snacks', desserts: 'Desserts and sweets', beverages: 'Drinks', protein_powder: 'Protein powders', spreads: 'Spreads', mixed: 'Meals and dishes', other: 'Food',
};

/** Which group a food belongs to, from its name and table category. Order matters: most specific first. */
const GROUP_RULES: [FoodGroup, RegExp][] = [
  ['mixed', /\b(dumplings?|gyoza|momos?|pierogi|wontons?|enchiladas?|fajitas?|tamales?|chilaquiles|poutine|chakalaka|bobotie|bunny chow|irio|mukimo|kitfo|koshari|baba gh?anoush|mansaf|kabsa|haleem|nihari|larb|nasi lemak|sinigang|pancit|okonomiyaki|kimbap|gimbap|doubles|bammy|festival|full english|chili(?! powder|, dried)|big mac|quarter pounder|mcmuffin|big breakfast|hotcakes|lean pockets)\b/i],
  ['protein_powder', /\b(protein powder|whey|casein|mass gainer|protein isolate|nutritional powder|powder mix)\b/i],
  ['oils', /^(oils?|butteroil|ghee|lard|shortening|margarine|animal fat|suet|drippings|fat,)\b|^[\w-]+( [\w-]+)? oil\b|\b(bacon grease|cooking spray)\b/i],
  ['spreads', /^(honey|jams?|marmalade|peanut butter|nut butter|almond butter|nutella|chocolate spread|syrup|glucose|agave|treacle|molasses|sugar)\b|\bspreads?\b/i],
  ['beverages', /\b(beverages?|drinks?|juices?|smoothies?|shakes?|tea|coffee|latte|soda|cola|beer|wine|spirits|cider|zobo|kunu|chapman|lemonade|nectar|formula|liquor|cocktails?|vodka|gin|rum|whiske?y|scotch|brandy|tequila|liqueur|martini|margarita|mojito|daiquiri|eggnog|ovaltine|mai tai|pina colada|sangria|cocoa drink|hot chocolate)\b|^water\b|\b(mineral|tap|coconut|sparkling|bottled) water\b/i],
  ['soups', /\b(soups?|stews?|broth|curry|curries|chowder|bisque|egusi|ogbono|efo riro|afang|banga|edikang|gbegiri|ewedu|wat|tagine|harira|gumbo|chili con carne)\b/i],
  ['salads', /\b(salads?|coleslaw|slaw|fattoush|tabbouleh)\b/i],
  ['eggs', /^(eggs?|egg white|egg yolk)\b|\b(omelet|omelette|scrambled eggs?|boiled eggs?|fried eggs?|poached eggs?)\b/i],
  ['poultry', /\b(chicken|turkey|duck|goose|quail|poultry|guinea fowl|hen)\b/i],
  ['seafood', /\b(shrimps?|prawns?|crabs?|lobsters?|mussels?|oysters?|clams?|scallops?|squid|octopus|crayfish|periwinkles?|snails?|whelks?|seafood|calamari|abalone|crustaceans?|mollusks?|escargot|jellyfish|shellfish)\b/i],
  ['fish', /\b(fish|salmon|tuna|cod|tilapia|catfish|mackerel|sardines?|herring|trout|haddock|hake|croaker|snapper|bass|anchov(y|ies)|pollock|carp|eel|stockfish|saltfish|fillets?|bream|shark|perch|mullet|basa|bassa|gemfish|milkfish|barramundi|whiting|flathead|sole|halibut|swordfish|kingfish|sprats?)\b/i],
  ['meat', /\b(beef|goat|lamb|mutton|pork|veal|ham|bacon|sausages?|suya|steaks?|mince|meat|liver|kidneys?|tripe|offal|venison|rabbit|kebabs?|kofta|burgers?|hot dogs?|frankfurt(er)?s?|salami|pepperoni|game meat|camel|kangaroo|emu|bison|buffalo|chorizo|brisket|meats|cold cuts|ribs|bologna|liverwurst|mortadella|pastrami|spam|prosciutto|pigeon|squab|crocodile|frog legs|turtle|jerky)\b/i],
  ['pasta', /\b(pasta|spaghetti|macaroni|penne|noodles?|ramen|udon|lasagn\w*|fusilli|vermicelli|couscous)\b/i],
  ['cereals', /\b(cereals?|granola|muesli|cornflakes|oats|oatmeal|porridge|pap|ogi|akamu|bran flakes)\b/i],
  ['rice_grains', /\b(rice|jollof|biryani|pilau|pilaf|risotto|quinoa|millet|sorghum|barley|bulgur|grains?|semolina|fufu|eba|garri|gari|amala|tuwo|banku|ugali|swallow|semo|kenkey|polenta|grits|teff|oat bran|sago|rye|amaranth|buckwheat|farro|spelt|wheat|corn meal|cornmeal|flour)\b/i],
  ['beans', /\b(beans?|lentils?|chickpeas?|peas|dal|dhal|cowpeas?|moi moi|akara|hummus|edamame|tofu|legumes?|soybeans?|pea|lupins?)\b/i],
  ['bread', /bread(?!fruit)|\b(toast|rolls?|buns?|bagels?|croissants?|baguettes?|naan|pitas?|chapatis?|roti|tortillas?|wraps?|muffins?|scones?|pikelets?|popovers?|phyllo|loa(f|ves)|pastr(y|ies)|pies?|pizzas?|puff puff|doughnuts?|donuts?|crepes?|pancakes?|waffles?)\b/i],
  ['fruit', /\b(fruits?|apples?|bananas?|oranges?|mangos?|mangoes|pineapples?|pawpaws?|papayas?|watermelons?|melons?|grapes?|\w*berr(y|ies)|avocados?|guavas?|pears?|peach(es)?|plums?|cherr(y|ies)|dates?|figs?|kiwis?|lemons?|limes?|coconuts?|tangerines?|raisins?|apricots?|pomegranates?|lychees?|tamarillos?|currants?|c?kumquats?|cumquats?|feijoas?|grapefruits?|kiwifruit|loquats?|mandarins?|quinces?|rhubarb|sultanas?|tangelos?|jambu|clementines?|satsumas?|tamarind|passionfruit|persimmons?|durian|rambutan|jackfruit|soursop|breadfruit|nectarines?|cranberr(y|ies))\b/i],
  ['snacks', /\b(chips|crisps|popcorn|pretzels?|crackers?|snacks?|plantain chips|trail mix|bars?|mozzarella sticks|nachos|hush puppies|croutons|fries|hash browns?)\b/i],
  ['desserts', /\b(cakes?|ice cream|puddings?|chocolates?|cand(y|ies)|desserts?|cookies?|biscuits?|brownies?|custard|tarts?|jelly|chin chin|sweets|lolly|lollies|yokan|fudge|toffee|sorbets?|popsicles?|ices|italian ice|snow cone|freezer pop|ice confection|sundaes?|caramels?|liquorice|licorice|meringues?|whipped topping|gelatin|marshmallows?)\b/i],
  ['nuts', /\b(nuts?|almonds?|cashews?|peanuts?|groundnuts?|walnuts?|pistachios?|pecans?|hazelnuts?|seeds?|tiger nuts?|kuli kuli)\b/i],
  ['dairy', /\b(milk|cheeses?|yogh?urts?|cream|kefir|butter|curd|wara|paneer|skyr|ayran|labneh)\b/i],
  ['tubers', /\b(potato(es)?|yams?|cassava|cocoyams?|taro|plantains?|tubers?|roots?)\b/i],
  ['vegetables', /\b(vegetables?|spinach|broccoli|carrots?|cabbage|tomato(es)?|lettuce|cucumbers?|peppers?|onions?|kale|okra|okro|garden eggs?|eggplants?|aubergines?|zucchini|courgettes?|pumpkins?|leaves|greens|mushrooms?|cauliflower|celery|asparagus|beets?|beetroot|radish(es)?|squash|bok choy|capsicum|choko|rocket|broccolini|celeriac|chicory|chill?ies|chill?i(?! con)|endive|fennel|garlic|gherkins?|kohlrabi|parsnips?|seaweed|nori|shallots?|silverbeet|chard|swede|turnips?|watercress|bamboo shoots?|mirepoix|olives?|cilantro|chives|snow peas?|sugar snap|sprouts?|artichokes?|leeks?|corn|sweetcorn)\b/i],
  ['sauces', /\b(sauces?|ketchup|mayonnaise|mayo|dressings?|vinegar|mustard|relish|chutney|salsa|gravy|pesto|shito|condiments?|herbs?|spices?|dill|mint|thyme|cloves|oregano|basil|parsley|coriander|cumin|turmeric|ginger|paprika|cinnamon|nutmeg|curry powder|seasoning|baking powder|baking soda|salt|yeast|rosemary|sage|marjoram|allspice|vanilla|gelatine|lecithin|psyllium|potash|cocoa powder|mirin|capers|stock cubes?|stock|bouillon)\b/i],
];
/** Dish words that decide the group wherever they appear ("Chicken curry" is a stew, "Apple juice" a drink). */
const DISH_FIRST: [FoodGroup, RegExp][] = [
  // Bread words, but a bag of snacks.
  ['snacks', /\b(tortilla|pita|bagel|naan) (chips|crisps)\b/i],
  // Spice blends and pastes are measured by the spoon, whatever word comes first ("Suya spice").
  ['sauces', /^(?:(?!\bwith\b)[^,])*?(?:\b(spice blend|spice mix|seasoning|curry powder|curry paste|dry rub|(garam|chaat|tandoori|biryani|sambar) masala|panch phoron|herbes de provence|five-spice|dukkah|harissa paste|ginger garlic paste|chimichurri|niter kibbeh|pepper mix)\b|\bspice\b(?! (cake|bun|bread|cookies?|biscuits?|latte)))/i], // only in the name's head: not "Chicken, rotisserie, original seasoning"
  ['protein_powder', /\b(protein powder|whey|casein|mass gainer|protein isolate)\b/i],
  ['beverages', /\b(juices?|smoothies?|shakes?|nectar|latte|(almond|soy|oat|rice|coconut|cashew) milk|milkshake|drink mix)\b/i],
  ['sauces', /\b(salad dressing|dressing|salad oil)\b/i],
  ['soups', /\b(soups?|stews?|curry|curries|chowder|bisque|broth|gumbo|chili con carne)\b/i],
  ['salads', /\b(salads?|coleslaw|slaw)\b/i],
  ['bread', /\b(sandwich(es)?|burgers?|hamburgers?|cheeseburgers?|pizzas?|wraps?|burritos?|tacos?|quesadillas?)\b/i],
];

/**
 * Which of the 24 groups a food belongs to. Dish words first; otherwise the word that comes
 * first in the name wins ("Fish, tuna, in oil" is fish, "Nuts, almonds, oil roasted" is nuts),
 * then the database category.
 */
export function groupOf(food: Pick<Food, 'name' | 'category' | 'source'>): FoodGroup {
  // "Seafood pasta" is a pasta dish, not a piece of seafood.
  const name = food.name.replace(/\bseafood (?=(pasta|platter|spaghetti|linguine|paella|risotto|pizza|rice|noodle|lasagn))/i, '');
  for (const [g, re] of DISH_FIRST) if (re.test(name)) return g;
  // A cooked recipe is a mixed dish, even when its name starts with an ingredient ("Turkey chilli").
  if (food.source === 'recipe' && food.category === 'Recipe') return 'mixed';
  return firstMatch(name) ?? firstMatch(food.category ?? '') ?? ( food.source === 'recipe' ? 'mixed' : 'other');
}

function firstMatch(text: string): FoodGroup | null {
  let best: FoodGroup | null = null; let at = Infinity;
  for (const [g, re] of GROUP_RULES) { const m = re.exec(text); if (m && m.index < at) { at = m.index; best = g; } }
  return best;
}

/** Kinds of household unit, recognised from a measure's label. */
const KIND: [string, RegExp][] = [
  ['cup', /\bcups?\b/i], ['tbsp', /\b(tbsp|tablespoons?)\b/i], ['tsp', /\b(tsp|teaspoons?)\b/i], ['spoon', /\bspoon\b/i],
  ['bowl', /\bbowls?\b/i], ['plate', /\bplates?\b/i], ['ladle', /\bladles?\b/i], ['handful', /\bhandfuls?\b/i], ['scoop', /\bscoops?\b/i],
  ['glass', /\bglass(es)?\b/i], ['bottle', /\bbottles?\b/i], ['can', /\bcans?\b/i], ['litre', /\blitres?\b/i], ['packet', /\b(packet|pack|bag|sachet|bar|pouch)\b/i],
  ['tub', /\b(tub|pot|container|carton)\b/i], ['slice', /\bslices?\b/i], ['loaf', /\bloa(f|ves)\b/i], ['roll', /\b(roll|bun|bagel|muffin)\b/i],
  ['egg', /\b(egg|white|yolk)\b/i], ['fillet', /\bfillets?\b/i], ['whole', /\b(whole|fish)\b/i],
  ['poultry_part', /\b(breast|thigh|wing|drumstick|leg)\b/i], ['cut', /\b(steak|chop|cut|roast|rib|shank|link|patty)\b/i],
  ['half', /\b(half|halves|quarter|0\.5)\b/i], ['chunk', /\bchunks?\b/i],
  ['piece', /\b(piece|pieces|wrap|ball|stick|small|medium|large|extra large|jumbo|fruit|item|serving|portion)\b/i],
];
const kindOf = (label: string) => KIND.find(([, re]) => re.test(label))?.[0] ?? 'piece';

/** The units each group offers (your table). Grams (and oz/ml where it fits) are always there separately. */
const ALLOWED: Record<FoodGroup, string[] | null> = {
  rice_grains: ['cup', 'tbsp', 'spoon', 'bowl', 'plate', 'piece'],
  meat: ['piece', 'slice', 'cut', 'portion'],
  poultry: ['piece', 'poultry_part', 'slice'],
  fish: ['whole', 'fillet', 'slice', 'piece', 'cut'],
  seafood: ['piece', 'handful', 'cup'],
  eggs: ['egg', 'piece', 'cup'],
  beans: ['cup', 'tbsp', 'spoon', 'bowl', 'piece'],
  pasta: ['cup', 'handful', 'bowl', 'plate', 'packet'],
  bread: ['slice', 'piece', 'roll', 'loaf', 'half'],
  fruit: ['piece', 'whole', 'half', 'slice', 'cup', 'chunk'],
  vegetables: ['cup', 'handful', 'piece', 'whole', 'slice', 'half'],
  tubers: ['piece', 'whole', 'half', 'slice', 'chunk', 'cup'],
  nuts: ['handful', 'tbsp', 'tsp', 'cup', 'piece', 'packet'],
  dairy: ['cup', 'tbsp', 'tsp', 'slice', 'tub', 'piece', 'glass'],
  oils: ['tsp', 'tbsp', 'cup'],
  sauces: ['tsp', 'tbsp', 'cup', 'packet'],
  soups: ['cup', 'ladle', 'bowl', 'piece', 'spoon'],
  salads: ['cup', 'handful', 'bowl', 'plate'],
  cereals: ['cup', 'tbsp', 'bowl', 'piece', 'packet'],
  snacks: ['piece', 'handful', 'packet', 'cup'],
  desserts: ['piece', 'slice', 'scoop', 'cup', 'tbsp', 'packet'],
  beverages: ['cup', 'glass', 'bottle', 'can', 'litre', 'tbsp'],
  protein_powder: ['scoop', 'tbsp'],
  spreads: ['tsp', 'tbsp', 'piece', 'packet'],
  mixed: null, // dishes keep every serving their record has (plate, bowl, wrap, ladle…)
  other: null,
};

/**
 * Standard reference sizes, used only when the food's own record has nothing of that kind.
 * Always marked estimated. Sources: Accra photographic food atlas (IFPRI 2022) for serving spoons;
 * Kumasi soup study for the 150 ml ladle; NHS 5-a-day (80 g vegetable/fruit portion); USDA FNDDS
 * typical servings (85 g cooked meat/fish portion, 28 g nut handful = 1 oz, 30 g cereal); protein
 * powder scoops as printed on common labels (~30 g).
 */
const REFERENCE: Partial<Record<FoodGroup, [string, number][]>> = {
  rice_grains: [['1 serving spoon', 100], ['1 medium bowl', 250], ['1 medium plate', 300]],
  beans: [['1 serving spoon', 75], ['1 medium bowl', 250]],
  pasta: [['1 medium bowl', 250], ['1 medium plate', 300]],
  meat: [['1 portion', 85]],
  fish: [['1 portion', 85]],
  seafood: [['1 portion', 85]],
  vegetables: [['1 portion (80 g)', 80]],
  fruit: [['1 portion (80 g)', 80]],
  nuts: [['1 handful', 28]],
  snacks: [['1 handful', 28]],
  soups: [['1 ladle', 150], ['1 medium bowl', 350]],
  salads: [['1 medium bowl', 150], ['1 side plate', 100]],
  cereals: [['1 bowl (dry cereal)', 40]],
  protein_powder: [['1 scoop', 30]],
  poultry: [['1 portion', 85]],
  spreads: [['1 tbsp', 20], ['1 tsp', 7]],
  sauces: [['1 tbsp', 15], ['1 tsp', 5]],
  beverages: [['1 glass (250 ml)', 250]],
};

/** Reference sizes that depend on what the food is within its group (all marked estimated). */
/** Typical sizes of things people count rather than weigh (estimates, shown as such). */
const NAMED: [RegExp, [string, number][]][] = [
  [/\bbacon\b|\brashers?\b/, [['1 rasher', 25]]],
  [/\bsausages?\b|\bbanger/, [['1 sausage', 50]]],
  [/\bham\b/, [['1 slice', 23]]],
  [/\b(burger|patty|patties)\b/, [['1 burger patty', 110]]],
  [/\bmeatballs?\b/, [['1 meatball', 30]]],
  [/\bfish fingers?\b|\bfish sticks?\b/, [['1 fish finger', 28]]],
  [/\bnuggets?\b/, [['1 nugget', 18]]],
  [/\b(margarine|suet|lard|dripping|ghee|butter)\b/, [['1 tbsp', 14], ['1 tsp', 5]]],
  [/\b(dumplings?|enchiladas?|fajitas?|burritos?|tacos?)\b/, [['1 piece', 120], ['1 portion', 250]]],
];

function referenceFor(group: FoodGroup, name: string): [string, number][] {
  const n = name.toLowerCase();
  // Dried ground spices and herbs are light: about 2.5 g a teaspoon, 7 g a tablespoon.
  if (/\b(dried|ground)\b/.test(n) && /\b(cinnamon|cumin|paprika|turmeric|ginger|nutmeg|pepper|chil+i|curry powder|cardamom|coriander|cloves?|oregano|thyme|basil|herbs?|garam masala|allspice|mace|fenugreek|caraway|fennel|sage|rosemary|parsley|dill|bay|mint|mustard seed|anise|saffron|cayenne)\b/.test(n)) return [['1 tsp', 2.5], ['1 tbsp', 7]];
  // Dry gari is eaten by the spoon, not by the bowl like cooked rice: about 10 g a level tablespoon.
  if (/\bgari\b/.test(n) && /\b(cassava|flour|dry)\b/.test(n)) return [['1 tbsp', 10]];
  const named = NAMED.find(([re]) => re.test(n));
  if (named && !/\b(sauce|flavou?r|powder|bean|peanut|nut butter|cocoa)\b/.test(n)) return [...named[1], ...(group === 'mixed' ? [] : REFERENCE[group] ?? [])];
  switch (group) {
    case 'bread': return /^bread\b(?!.*(naan|pita|roll|stick|crumb|pudding|stuffing))|^toast\b|sourdough|loa(f|ves)/.test(n) ? [['1 slice', 30], ['1 large loaf (800 g)', 800]] : /bread|toast/.test(n) ? [['1 slice', 30]] : [['1 piece', 60]];
    case 'tubers': return [['1 medium piece', 150], ['1 chunk', 50]];
    case 'dairy': return /cheese/.test(n) ? [['1 slice', 20]] : /yogh?urt|skyr|curd/.test(n) ? [['1 tub', 150]] : /milk|kefir/.test(n) ? [['1 glass (250 ml)', 258]] : [['1 tbsp', 15]];
    case 'desserts': return /ice cream|sorbet|gelato/.test(n) ? [['1 scoop', 65]] : [['1 piece', 50]];
    case 'eggs': return /^eggs?\b/.test(n) && !/omelet|scrambl|sandwich|salad|dish/.test(n) ? [['1 egg', 50]] : [['1 portion', 120]];
    default: return REFERENCE[group] ?? [];
  }
}

/**
 * All the useful measures for one food, by its group: its own record's measures (verified),
 * tablespoons/teaspoons/half cups worked out from its own cup, the group's reference sizes
 * (estimated) where the record has none of that kind, then volume units for liquids.
 * Units a group doesn't use (a cup of chicken) are left out; grams always remain.
 */
/** A shop product: its label's serving is the only measure we know for it. */
const packaged = (f: Food) => f.source === 'off' || f.source === 'usda-branded';

export function measuresFor(food: Food): Measure[] {
  const group = groupOf(food);
  const allowed = ALLOWED[group];
  const out: Measure[] = [];
  const seen = new Set<string>();
  const push = (m: Measure) => { const k = m.label.toLowerCase(); if (seen.has(k) || !(m.grams > 0)) return; seen.add(k); out.push(m); };
  const own: Measure[] = [];
  for (const p of food.portions ?? []) {
    if (!(p.grams > 0) || UNHELPFUL.test(p.label)) continue;
    const label = tidyLabel(p.label);
    own.push({ label, grams: p.grams, verified: !isEstimated(food, p.label) });
    // "0.5 breast" or "2 scoop" in the record → also offer one of it (same weighing, so still verified).
    const many = /^(\d+(?:\.\d+)?) ([a-z][\w-]*)(.*)$/i.exec(label);
    const q = many ? Number(many[1]) : 1;
    if (many && q !== 1 && q > 0 && q <= 12 && !/^(oz|g|fl|ml|lb)$/i.test(many[2])) own.push({ label: `1 ${many[2].replace(/s$/, '')}${many[3]}`, grams: Math.round((p.grams / q) * 10) / 10, verified: !isEstimated(food, p.label) });
  }
  const fits = (label: string) => !allowed || allowed.includes(kindOf(label)) || (allowed.includes('portion') && /\b(portion|serving)\b/i.test(label));
  // A packet's own serving always counts, whatever kind of food it is.
  for (const m of own) if (packaged(food) || fits(m.label)) push(m);
  // Nothing in the record fits this group's units? Keep the record's own measures rather than none.
  if (!out.length) for (const m of own) push(m);
  // Spoon sizes from the food's own cup (1 cup = 16 tbsp = 48 tsp), for groups measured that way.
  const cup = own.find((m) => /^1 cup\b/i.test(m.label) && !/chopped|diced|sliced|shredded|pieces/i.test(m.label));
  if (cup && allowed) {
    if (allowed.includes('tbsp') && !out.some((m) => kindOf(m.label) === 'tbsp')) push({ label: '1 tbsp', grams: Math.round((cup.grams / 16) * 10) / 10, verified: cup.verified });
    if (allowed.includes('tsp') && !out.some((m) => kindOf(m.label) === 'tsp')) push({ label: '1 tsp', grams: Math.round((cup.grams / 48) * 10) / 10, verified: cup.verified });
    if (allowed.includes('cup') && !out.some((m) => /half cup|0\.5 cup|1\/2 cup/i.test(m.label))) push({ label: '½ cup', grams: Math.round((cup.grams / 2) * 10) / 10, verified: cup.verified });
  }
  // A shop product with no serving on its record: the usual serving printed on products of its kind.
  const usual = packaged(food) && !own.length ? typicalServing(food) : null;
  if (usual) push({ label: tidyLabel(usual.label), grams: usual.grams, verified: false });
  // The group's reference sizes, only for kinds the record doesn't already have.
  const wholeItem = out.some((m) => ['piece', 'roll', 'slice'].includes(kindOf(m.label)) && !/\b(serving|portion)\b/i.test(m.label));
  for (const [label, grams] of usual ? [] : referenceFor(group, food.name)) {
    const k = kindOf(label);
    if (label === '1 piece' && wholeItem) continue; // a taco or a cupcake is already one piece
    if (label === '1 portion' && food.source === 'recipe' && own.length) continue; // a plate of biryani isn't an 85 g piece of chicken
    const same = (x: string) => x === k || (k === 'egg' && x === 'piece');
    if (k !== 'piece' && out.some((m) => same(kindOf(m.label)))) continue;
    if (k === 'piece' && out.some((m) => /\b(portion|serving)\b/i.test(m.label))) continue;
    const d = densityOf(food);
    push({ label, grams: group === 'soups' && /ladle/.test(label) ? Math.round(grams * (d?.gPerMl ?? 1)) : grams, verified: false });
  }
  const d = densityOf(food);
  const liquidGroup = ['beverages', 'oils', 'sauces', 'soups', 'dairy', 'spreads', 'other'].includes(group);
  if (d && liquidGroup) {
    for (const [label, ml] of VOLUMES) {
      if (!FOR_KIND[d.kind].includes(label)) continue;
      const core = label.replace(/\s*\(.*\)/, '').replace(/^1 /, '');
      if ([...seen].some((s) => s.replace(/^1 /, '').startsWith(core))) continue; // the record's own cup/tbsp wins
      push({ label, grams: Math.round(ml * d.gPerMl * 10) / 10, verified: false, volume: true });
    }
  }
  return out;
}

/** Short name for a unit button: "1 medium drumstick" → "medium drumstick", "1 cup (240 ml)" → "cup". */
export const unitName = (label: string) => label.replace(/^1\s+/, '').replace(/\s*\([^)]*\)?/g, '').replace(/,.*$/, '').trim();

/** Units a person can pick when creating a food, inferred from what kind of food it is. */
/** The units to offer for each group: the measurement table, in order (grams always last). */
export const GROUP_UNITS: Record<FoodGroup, string[]> = {
  rice_grains: ['cup', 'tbsp', 'serving spoon', 'bowl', 'plate'],
  meat: ['piece', 'slice', 'portion', 'cut', 'oz'],
  poultry: ['piece', 'breast', 'thigh', 'wing', 'drumstick', 'oz'],
  fish: ['fillet', 'whole fish', 'slice', 'piece', 'oz'],
  seafood: ['piece', 'handful', 'portion', 'oz'],
  eggs: ['egg', 'egg white', 'egg yolk'],
  beans: ['cup', 'tbsp', 'serving spoon', 'bowl'],
  pasta: ['cup', 'handful', 'bowl', 'plate'],
  bread: ['slice', 'piece', 'roll', 'loaf'],
  fruit: ['whole', 'half', 'quarter', 'slice', 'piece', 'cup'],
  vegetables: ['cup', 'handful', 'piece', 'whole'],
  tubers: ['whole', 'half', 'slice', 'chunk', 'piece'],
  nuts: ['handful', 'tbsp', 'tsp', 'cup', 'oz'],
  dairy: ['cup', 'tbsp', 'slice', 'tub', 'ml'],
  oils: ['tsp', 'tbsp', 'ml'],
  sauces: ['tsp', 'tbsp', 'cup', 'ml'],
  soups: ['ladle', 'bowl', 'cup', 'ml'],
  salads: ['cup', 'handful', 'bowl', 'plate'],
  cereals: ['bowl', 'cup', 'tbsp', 'serving'],
  snacks: ['piece', 'handful', 'packet', 'portion'],
  desserts: ['piece', 'slice', 'scoop', 'cup'],
  beverages: ['glass', 'cup', 'bottle', 'can', 'ml'],
  protein_powder: ['scoop', 'tbsp'],
  spreads: ['tsp', 'tbsp', 'portion'],
  mixed: ['plate', 'bowl', 'serving', 'piece'],
  other: ['serving', 'piece'],
};

/** Units to suggest for a food you create yourself, from the group its name puts it in. */
export function suggestedUnits(name: string, category = ''): string[] {
  return [...GROUP_UNITS[groupOf({ name, category, source: 'custom' } as Pick<Food, 'name' | 'category' | 'source'>)], 'g'];
}

/** Weight and volume units per food group (the measurement table); household units come from the food itself. */
export type WeightUnit = 'g' | 'kg' | 'ml' | 'L' | 'oz' | 'lb';
export const WEIGHT_BY_GROUP: Record<FoodGroup, WeightUnit[]> = {
  rice_grains: ['g', 'kg'], meat: ['g', 'kg', 'oz'], poultry: ['g', 'kg', 'oz'], fish: ['g', 'kg', 'oz'], seafood: ['g', 'kg', 'oz'], eggs: ['g', 'kg'], beans: ['g', 'kg'],
  pasta: ['g', 'kg', 'oz'], bread: ['g', 'kg'], fruit: ['g', 'kg'], vegetables: ['g', 'kg'], tubers: ['g', 'kg'], nuts: ['g', 'oz'], dairy: ['g', 'ml'], oils: ['g', 'ml'],
  sauces: ['g', 'ml'], soups: ['g', 'ml'], salads: ['g'], cereals: ['g'], snacks: ['g'], desserts: ['g'], beverages: ['ml', 'L'],
  protein_powder: ['g'], spreads: ['g'], mixed: ['g', 'kg', 'oz'], other: ['g', 'kg', 'oz'],
};
const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
/** "1½", "1 1/2", "3/4", "½", "1,5" → a number (NaN if it isn't one). */
export function parseQty(text: string): number {
  const t = text.trim().replace(',', '.');
  if (!t) return NaN;
  const m = /^(\d+(?:\.\d+)?)?\s*(?:([½¼¾⅓⅔])|(\d+)\/(\d+))?$/.exec(t);
  if (!m || (!m[1] && !m[2] && !m[3])) return NaN;
  const whole = m[1] ? Number(m[1]) : 0;
  const frac = m[2] ? FRACTIONS[m[2]] : m[3] ? Number(m[3]) / Number(m[4]) : 0;
  if (m[1] && m[3] && !/\s/.test(t)) return NaN; // "12/3" is ambiguous
  return whole + frac;
}
export const fmtQty = (n: number) => { const w = Math.floor(n + 1e-9); const f = n - w; const sym = Object.entries(FRACTIONS).find(([, v]) => Math.abs(v - f) < 0.01)?.[0]; return sym ? `${w || ''}${sym}` : String(Math.round(n * 100) / 100); };


/** Grams in one of a weight/volume unit for this food (ml and L use the food's own density). */
export function weightUnitGrams(unit: WeightUnit, food: Pick<Food, 'name' | 'category'>): number {
  const base = { g: 1, kg: 1000, ml: 1, L: 1000, oz: 28.3495, lb: 453.592 }[unit];
  return unit === 'ml' || unit === 'L' ? base * (densityOf(food)?.gPerMl ?? 1) : base;
}

/** What the person's own bowl, plate or serving of a food weighs: food id → unit → grams (kept in their settings). */
let MINE: Record<string, Record<string, number>> = {};
export const setOwnMeasures = (m: Record<string, Record<string, number>> | undefined) => { MINE = m ?? {}; };

export interface UnitChoice {
  key: string; label: string; grams: number; estimated?: boolean;
  /** weight and volume are measured (g, oz, ml); household is counted (bowl, slice, cup). */
  kind: 'weight' | 'household' | 'volume';
  /** The person set this size themselves. */
  mine?: boolean;
  /** Half or quarter of another measure on the list. */
  part?: boolean;
  /** Another way to write a unit already here ("0.5 cup, chopped"): still understood in saved meals, not offered. */
  alias?: boolean;
}
const WEIGHTS: [string, number][] = [['g', 1], ['kg', 1000], ['mg', 0.001], ['oz', 28.3495], ['lb', 453.592]];
/** US fluid ounce, as on nutrition labels. */
const FL_OZ = 29.5735;
/** Groups where half of one item is an ordinary amount (half a banana, half a bagel). */
const HALVES = new Set<FoodGroup>(['fruit', 'vegetables', 'tubers', 'bread', 'eggs', 'mixed', 'desserts', 'other']);

/**
 * Every unit one food can be measured in, everywhere in the app: grams first, the weights its group is sold in, the
 * food's own bowls, cups, slices and pieces, half and quarter of those, one usual serving, then the other weights
 * and, for liquids, volumes. A household unit is always this food's own size, never one conversion for all foods.
 */
export function unitOptions(f: Food): UnitChoice[] {
  const group = groupOf(f), mine = MINE[f.id] ?? {}, d = densityOf(f);
  const isMl = (u: string) => u === 'ml' || u === 'L';
  const weights: UnitChoice[] = WEIGHT_BY_GROUP[group].map((u: WeightUnit) => ({ key: u, label: u, grams: weightUnitGrams(u, f), kind: isMl(u) ? 'volume' as const : 'weight' as const }));
  const seen = new Set<string>(weights.map((w) => w.key));
  // "1 cup" before "1 cup, diced": the short name belongs to the plain measure.
  const own = measuresFor(f).filter((m) => m.grams > 0).sort((a, b) => Number(/,/.test(a.label)) - Number(/,/.test(b.label))).flatMap((m): UnitChoice[] => {
    const label = plainUnit(unitName(m.label), f.name);
    // "½ cup" and "0.33 cup" are just amounts of a cup: the quantity box covers those.
    const base = label.replace(/^[\d.\/½¼¾⅓⅔]+\s*/, '');
    if (!label || seen.has(label) || (base !== label && seen.has(base))) return [];
    seen.add(label);
    return [{ key: m.label, label, grams: m.grams, estimated: !m.verified, kind: 'household', ...(/^lit(re|er)$/.test(label) && { alias: true }) }];
  });
  // "½ cup", "3 tacos" and "10 melon balls" are amounts of something already on the list.
  for (let i = 0; i < own.length; i++) { const m = /^[\d.\/½¼¾⅓⅔]+\s*(.+)$/.exec(own[i].label); if (m && own.some((o, k) => k !== i && !o.alias && [m[1], m[1].replace(/s$/, '')].some((w) => o.label === w || o.label.startsWith(`${w} `)))) own[i].alias = true; }
  // A tablespoon is a sixteenth of a cup, for any food with a cup of its own.
  const cup = own.find((o) => o.label === 'cup') ?? own.find((o) => /^cup\b/.test(o.label));
  if (cup && !own.some((o) => /^tbsp\b/.test(o.label))) own.push({ key: '1 tbsp', label: 'tbsp', grams: Math.round((cup.grams / 16) * 10) / 10, estimated: true, kind: 'household' });
  if (!own.some((o) => /\b(serving|portion)\b/.test(o.label))) {
    const one = usualServing(f);
    if (!/^100 g$/.test(one.label)) own.push({ key: 'usual serving', label: 'serving', grams: one.grams, estimated: true, kind: 'household' });
  }
  for (const o of own) if (mine[o.key] > 0) { o.grams = mine[o.key]; o.mine = true; o.estimated = false; }
  // Half a plate is half of this food's plate, so it follows the person's own plate too.
  const half = (o: UnitChoice | undefined, word: string, quarter = false) => { if (!o) return; for (const [w, by] of [['half', 2], ...(quarter ? [['quarter', 4]] : [])] as [string, number][]) if (!seen.has(`${w} ${word}`)) { seen.add(`${w} ${word}`); own.push({ key: `${w}:${o.key}`, label: `${w} ${word}`, grams: Math.round((o.grams / by) * 10) / 10, estimated: o.estimated, mine: o.mine, kind: 'household', part: true }); } };
  const like = (re: RegExp) => own.find((o) => !o.part && !o.alias && re.test(o.label) && /\bmedium\b/.test(o.label)) ?? own.find((o) => !o.part && !o.alias && re.test(o.label));
  half(like(/\bplate$/), 'plate', true); half(like(/\bbowl$/), 'bowl'); half(cup, 'cup');
  if (HALVES.has(group)) { const items = own.filter((o) => !o.part && !o.alias && !/\b(cup|tbsp|tsp|bowl|plate|serving|portion|spoon|chunk|chip|fry|ladle|glass|bottle|can|oz)\b/.test(o.label) && ['piece', 'whole', 'egg', 'roll'].includes(kindOf(o.label)) && o.grams >= 20 && o.grams <= 600), one = items.find((o) => /\b(medium|regular)\b/.test(o.label)) ?? items[0]; if (one) half(one, one.label.replace(/^(medium|regular|whole|large)\s+(?=\S)/, '')); }
  const rest: UnitChoice[] = [
    ...(d || seen.has('ml') ? ([['ml', 1], ['L', 1000]] as const).filter(([k]) => !seen.has(k)).map(([k, ml]): UnitChoice => ({ key: k, label: k, grams: ml * (d?.gPerMl ?? 1), kind: 'volume' })) : []),
    ...(d || seen.has('ml') ? [{ key: 'fl oz', label: 'fl oz', grams: FL_OZ * (d?.gPerMl ?? 1), kind: 'volume' as const }] : []),
    ...WEIGHTS.filter(([k]) => !seen.has(k)).map(([k, g]): UnitChoice => ({ key: k, label: k, grams: g, kind: 'weight' })),
  ];
  return [...weights, ...own, ...rest];
}

const SIZE_ONLY = /^(?:extra |very )?(?:small|medium|large|jumbo|regular)$|^(?:whole|fruit|item)$/;
const singular = (w: string) => w.replace(/ies$/, 'y').replace(/(o|ch|sh|x)es$/, '$1').replace(/([^s])s$/, '$1');
/** A table's measure in everyday words: "large" → "large egg", "medium or regular slice" → "medium slice". */
function plainUnit(label: string, name: string): string {
  const l = label.toLowerCase().replace(/\btablespoons?\b/g, 'tbsp').replace(/\bteaspoons?\b/g, 'tsp').replace(/\bmedium or regular\b/, 'medium').replace(/\blarge or thick\b/, 'large').replace(/\bsmall or thin(\/very thin)?\b/, 'small')
    .replace(/^(cup|bowl|plate) cooked$/, '$1').trim();
  if (!SIZE_ONLY.test(l)) return l;
  const noun = singular(name.toLowerCase().split(/[ ,(]/)[0].replace(/[^a-z-]/g, ''));
  return noun.length < 3 ? l : /^(whole|fruit|item)$/.test(l) ? `whole ${noun}` : `${l} ${noun}`;
}
/** One chip per kind of measure (not three sizes of plate), in the order people reach for them with this kind of food. */
const FIRST: Partial<Record<FoodGroup, string[]>> = { rice_grains: ['bowl', 'cup', 'plate', 'serving', 'spoon'], pasta: ['bowl', 'cup', 'plate', 'serving'], bread: ['slice', 'loaf'], soups: ['bowl', 'ladle', 'cup'], salads: ['bowl', 'plate', 'cup'], mixed: ['plate', 'bowl', 'serving', 'portion', 'cup'], beans: ['cup', 'bowl', 'spoon', 'tbsp'], dairy: ['slice', 'tub', 'container', 'glass', 'cup', 'tbsp'], beverages: ['glass', 'cup', 'bottle', 'can'], cereals: ['bowl', 'cup', 'serving'], nuts: ['handful', 'tbsp', 'cup'], desserts: ['slice', 'scoop', 'piece'], oils: ['tsp', 'tbsp'], sauces: ['tbsp', 'tsp', 'packet'], spreads: ['tbsp', 'tsp'], poultry: ['breast', 'thigh', 'drumstick', 'wing', 'piece', 'serving', 'portion'] };
export function quickUnits(f: Food, units: UnitChoice[]): UnitChoice[] {
  const group = groupOf(f), first = (f.per100.fat ?? 0) > 60 && group !== 'nuts' ? ['tbsp', 'tsp', 'pat'] : FIRST[group] ?? [], nouns = new Set(f.name.toLowerCase().split(/[ ,(]+/).slice(0, 3).map(singular));
  const kind = (o: UnitChoice) => { const w = o.label.replace(/\b(extra|very|small|medium|large|jumbo|regular|whole|mini|miniature|baby|new|thin|thick)\b/g, '').trim(); return /^cup\b/.test(w) ? 'cup' : w.replace(/ (packed|not packed|chopped|sliced|diced|mashed|shredded).*$/, '') || w; };
  const at = (o: UnitChoice) => { const k = kind(o); if (nouns.has(k) || (k === 'hamburger' && nouns.has('burger'))) return -1; const i = first.findIndex((w) => new RegExp(`\\b${w}\\b`).test(k)); return i >= 0 ? i : /^(serving|portion)$/.test(k) ? 20 : 30; };
  const size = (o: UnitChoice) => (/\b(medium|regular)\b/.test(o.label) ? 0 : /\b(small|large|mini|miniature|baby|new|jumbo|extra|cracker-size)\b/.test(o.label) ? 2 : 1);
  const own = units.filter((o) => o.kind === 'household' && !o.part && !o.alias).map((o, i) => ({ o, i })).sort((a, b) => at(a.o) - at(b.o) || size(a.o) - size(b.o) || a.i - b.i);
  const all = [...new Map(own.map(({ o }) => [kind(o), o] as const).reverse()).values()].reverse();
  // Clumsy record wording ("individual school container") stays in the full list, not on the buttons.
  const plain = all.filter((o) => o.mine || (o.label.length <= 18 && !/[a-z]\/[a-z]|refuse|container|package|calorie/i.test(o.label)));
  return (plain.length >= 2 ? plain : all).slice(0, 5);
}

/** How the person said the amount ("1½ medium bowls"), kept with a diary entry beside its grams. */
export interface EntryMeasure { qty: number; unit: string; key: string; each: number }
const SHORT = /^(g|kg|mg|oz|lb|ml|L|fl oz|tbsp|tsp)$/;
/** "1½ bowls", "half plate", "2 tbsp": or nothing once the grams were changed some other way. */
export function measureText(e: { grams: number; measure?: EntryMeasure }): string | null {
  const m = e.measure;
  if (!m || m.unit === 'g' || !(m.qty > 0) || Math.abs(m.qty * m.each - e.grams) > Math.max(0.6, e.grams * 0.005)) return null;
  if (/^(half|quarter) /.test(m.unit)) return m.qty === 1 ? m.unit : `${fmtQty(m.qty)} × ${m.unit}`;
  const many = m.qty > 1 && !SHORT.test(m.unit) && /^[a-z ]+[a-rt-z]$/i.test(m.unit) && !/\b(chopped|sliced|diced|mashed|cooked)$/.test(m.unit);
  return `${fmtQty(m.qty)} ${m.unit}${many ? (/(ch|sh|x)$/.test(m.unit) ? 'es' : 's') : ''}`;
}

/** A sensible first amount: one usual serving, in the food's own unit where it has one. */
export function startMeasure(f: Food): { unit: string; qty: string; grams: number } {
  const ms = measuresFor(f).filter((m) => m.grams > 0 && m.grams <= 500);
  if (packaged(f)) {
    // The serving on the label, or a plain 100 g: never a bowl or plate size guessed for a packet.
    const own = ms.find((m) => m.verified && /serving|portion|pack|bar|bottle|can|piece/i.test(m.label));
    return own ? { unit: own.label, qty: '1', grams: Math.round(own.grams) } : { unit: 'g', qty: '100', grams: 100 };
  }
  // Foods measured by the teaspoon first (spice blends) start at 1 teaspoon.
  const spice = /^1 (teaspoon|tsp)$/.test(f.portions?.[0]?.label ?? '') ? ms.find((m) => /^1 (teaspoon|tsp)$/.test(m.label)) : undefined;
  if (spice) return { unit: spice.label, qty: '1', grams: Math.round(spice.grams) };
  const one = usualServing(f), label = tidyLabel(one.label);
  const unit = ms.find((m) => m.label === label && Math.abs(m.grams - one.grams) < 1) ?? ms.find((m) => Math.abs(m.grams - one.grams) <= one.grams * 0.08);
  return unit ? { unit: unit.label, qty: '1', grams: Math.round(unit.grams) } : { unit: 'g', qty: String(Math.round(one.grams)), grams: Math.round(one.grams) };
}

