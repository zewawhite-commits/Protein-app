/**
 * What a recipe looks like on the plate, for its photo.
 *
 * Our recipes have long names ("Cajun Turkey with Steamed Green Beans and Rice") that no photo is ever
 * captioned with. This turns the name into the kind of dish it is ("turkey-plate"), and each kind has one
 * real photo that was checked by eye (api/_lib/recipePhotos.json). The recipe page says it shows a similar dish.
 * A name it doesn't recognise returns null: that recipe is looked up by its own name instead.
 */
const FRUIT: [RegExp, string][] = [
  [/strawberr/, 'strawberry'], [/blueberr|blackberr|berry|berries/, 'berry'], [/raspberr|cherr(?!y tomato)|cranberr|pomegranate/, 'red-berry'], [/banana/, 'banana'],
  [/mango|papaya|peach|apricot|nectarine|orange/, 'mango'], [/pineapple|melon/, 'pineapple'], [/kiwi/, 'kiwi'], [/fig|plum/, 'fig'], [/apple|pear/, 'apple'],
];
/** The fruit named first decides the colour, so a "Mango and Blueberry" bowl is a mango one. */
const fruitOf = (s: string) => {
  let best: [number, string] | null = null;
  for (const [re, k] of FRUIT) { const at = s.search(re); if (at >= 0 && (!best || at < best[0])) best = [at, k]; }
  return best?.[1] ?? null;
};
const MAIN: [RegExp, string][] = [
  [/smoked salmon/, 'smoked-salmon'], [/salmon/, 'salmon'], [/tuna/, 'tuna'], [/shrimp|prawn/, 'shrimp'], [/\b(cod|haddock|fish|tilapia|sea bass|halibut)\b/, 'white-fish'],
  [/turkey/, 'turkey'], [/chicken/, 'chicken'], [/steak|beef|keema/, 'beef'], [/lamb/, 'lamb'], [/pork/, 'pork'], [/bacon|\bham\b/, 'ham'], [/sausage/, 'sausage'],
  [/tofu|tempeh|edamame/, 'tofu'], [/falafel/, 'falafel'], [/chickpea/, 'chickpea'], [/lentil/, 'lentil'], [/\bbeans?\b/, 'bean'], [/\begg/, 'egg'], [/halloumi|mozzarella|cheddar|feta|cheese|parmesan/, 'cheese'], [/hummus/, 'hummus'], [/avocado/, 'avocado'],
];
/** The protein that names the dish: looked for before "with", so a side never decides. */
const mainOf = (s: string) => MAIN.find(([re]) => re.test(s))?.[1] ?? null;
const VEG: [RegExp, string][] = [[/beetroot/, 'beetroot'], [/avocado/, 'avocado'], [/tomato/, 'tomato'], [/cucumber/, 'cucumber'], [/carrot/, 'carrot']];

/** Kinds of dish, most telling word first. */
export function recipeLook(name: string): string | null {
  const n = name.toLowerCase().replace(/\(.*?\)/g, ' ').replace(/\s+/g, ' ').trim();
  const head = n.split(' with ')[0], main = mainOf(head);
  const f = fruitOf(head) ?? fruitOf(n);
  const has = (re: RegExp) => re.test(head);

  // Drinks and bowls
  if (has(/smoothie bowl/)) return `smoothie-bowl-${['strawberry', 'red-berry', 'fig'].includes(f ?? '') ? 'red' : f === 'berry' ? 'purple' : /spinach|kale/.test(n) || f === 'kiwi' ? 'green' : 'yellow'}`;
  if (has(/smoothie/)) return /spinach|kale|avocado/.test(n) || f === 'kiwi' ? 'smoothie-green' : `smoothie-${f === 'strawberry' || f === 'red-berry' ? 'strawberry' : f === 'berry' || f === 'fig' ? 'berry' : f === 'banana' || f === 'apple' ? 'banana' : 'mango'}`;
  if (has(/\bshake\b/)) return /chocolate|cocoa/.test(head) ? 'shake-chocolate' : f === 'strawberry' || f === 'red-berry' ? 'smoothie-strawberry' : f === 'berry' ? 'smoothie-berry' : 'shake-vanilla';
  if (has(/hot chocolate|mocha/)) return 'hot-chocolate';
  if (has(/golden milk/)) return 'golden-milk';
  if (has(/latte|steamer/)) return 'latte';
  if (has(/iced tea|cooler|infused|lemonade/)) return 'iced-tea';

  // Breakfast
  if (has(/overnight oats/)) return 'overnight-oats';
  if (has(/baked oats/)) return 'baked-oats';
  if (has(/porridge/)) return `porridge-${['berry', 'strawberry', 'red-berry'].includes(f ?? '') ? 'berry' : f === 'banana' ? 'banana' : 'fruit'}`;
  if (has(/chia pudding/)) return `chia-pudding-${['mango', 'pineapple', 'kiwi', 'apple', 'banana'].includes(f ?? '') ? 'mango' : 'berry'}`;
  if (has(/yogurt bowl/)) return `yogurt-bowl-${['mango', 'pineapple', 'kiwi', 'apple', 'banana'].includes(f ?? '') ? 'fruit' : f === 'fig' ? 'fig' : 'berry'}`;
  if (has(/parfait/)) return 'yogurt-parfait';
  if (has(/yogurt bark/)) return 'yogurt-bark';
  if (has(/french toast/)) return 'french-toast';
  if (has(/egg muffins/)) return 'egg-muffins';
  if (has(/pancakes/)) return f === 'banana' ? 'pancakes-banana' : f === 'berry' ? 'pancakes-berry' : 'pancakes';
  if (has(/muffins/)) return 'muffins';
  if (has(/omelette/)) return 'omelette';
  if (has(/frittata/)) return 'frittata';
  if (has(/scrambled eggs/)) return 'scrambled-eggs';
  if (has(/breakfast wrap/)) return 'wrap-egg';

  // Sweet things and snacks
  if (has(/crumble/)) return `crumble-${['berry', 'red-berry', 'strawberry', 'fig'].includes(f ?? '') ? 'berry' : 'apple'}`;
  if (has(/energy balls/)) return 'energy-balls';
  if (has(/oat bars/)) return 'oat-bars';
  if (has(/oat cookies/)) return 'oat-cookies';
  if (has(/rice pudding/)) return 'rice-pudding';
  if (has(/banana bread/)) return 'banana-bread';
  if (has(/mug cake/)) return 'mug-cake';
  if (has(/nice cream/)) return 'nice-cream';
  if (has(/poached/)) return 'poached-fruit';
  if (has(/^baked (apple|pear|plum|apricot|peach)/)) return 'baked-fruit';
  if (has(/trail mix/)) return 'trail-mix';
  if (has(/rice cakes/)) return 'rice-cakes';
  if (has(/snack box/)) return 'snack-box';
  if (has(/roasted chickpeas/)) return 'roasted-chickpeas';
  if (has(/edamame$/)) return 'edamame';
  if (/ dippers?$/.test(n)) return has(/guacamole/) ? 'guacamole' : has(/tzatziki|yogurt|ranch|cottage cheese/) ? 'dip-yogurt' : has(/salsa/) ? 'salsa' : 'dip-hummus';

  // Bread
  if (has(/quesadilla/)) return has(/chicken|turkey|beef|steak|lamb|pork|ham\b|bacon|sausage|chorizo/) ? 'quesadilla-meat' : 'quesadilla';
  if (has(/bruschetta/)) return 'bruschetta';
  if (has(/ wrap$/)) return main === 'egg' ? 'wrap-egg' : main === 'falafel' ? 'wrap-falafel' : ['salmon', 'smoked-salmon', 'tuna', 'shrimp', 'white-fish'].includes(main ?? '') ? 'wrap-fish' : ['chicken', 'turkey', 'beef', 'lamb', 'pork', 'ham', 'sausage'].includes(main ?? '') ? 'wrap-chicken' : 'wrap-veg';
  if (has(/pita pocket|pocket$/)) return main === 'falafel' ? 'wrap-falafel' : ['chicken', 'turkey', 'beef', 'lamb'].includes(main ?? '') ? 'pita-chicken' : main === 'smoked-salmon' || main === 'salmon' ? 'sandwich-salmon' : main === 'ham' || main === 'tuna' || main === 'egg' ? `sandwich-${main}` : 'pita-veg';
  if (has(/ sandwich$/)) return has(/peanut butter|almond butter/) ? 'sandwich-peanut-butter' : has(/^toasted/) && (main === 'cheese' || has(/mozzarella|cheddar/)) && !has(/ham|turkey|chicken|tuna/) ? 'sandwich-toasted' : `sandwich-${main === 'smoked-salmon' || main === 'salmon' ? 'salmon' : main && ['tuna', 'egg', 'ham', 'beef', 'turkey', 'chicken'].includes(main) ? main : 'veg'}`;
  if (has(/ toast$/) || has(/ on .* toast$/)) return has(/avocado/) ? 'toast-avocado' : has(/salmon/) ? 'toast-salmon' : has(/mushroom/) ? 'toast-mushroom' : has(/peanut|almond butter|banana|ricotta|honey/) ? 'toast-sweet' : has(/egg/) ? 'toast-egg' : has(/tomato/) ? 'toast-tomato' : 'toast-veg';

  // Main meals
  if (has(/stir-fry/)) return `stir-fry-${main === 'turkey' ? 'chicken' : main === 'white-fish' || main === 'salmon' ? 'shrimp' : main && ['chicken', 'beef', 'pork', 'shrimp', 'tofu'].includes(main) ? main : 'veg'}`;
  if (has(/traybake/)) return `traybake-${main === 'turkey' ? 'chicken' : main && ['chicken', 'salmon', 'white-fish', 'sausage', 'pork', 'shrimp', 'tofu', 'chickpea'].includes(main) ? main : 'veg'}`;
  if (has(/bolognese/)) return 'pasta-bolognese';
  if (has(/\b(penne|spaghetti|linguine|rigatoni|fusilli|farfalle|pasta)\b/)) {
    const long = has(/spaghetti|linguine/);
    if (main === 'shrimp') return 'pasta-shrimp';
    if (has(/pesto/)) return 'pasta-pesto';
    if (has(/creamy|alfredo/)) return 'pasta-creamy';
    if (has(/garlic and olive oil|lemon parmesan/)) return long ? 'pasta-aglio-olio' : 'pasta-veg';
    if (main === 'chicken' || main === 'turkey') return 'pasta-chicken';
    if (main === 'tuna') return 'pasta-tuna';
    if (main === 'sausage' || main === 'ham') return 'pasta-sausage';
    return long ? 'pasta-spaghetti-tomato' : 'pasta-penne-tomato';
  }
  if (has(/ curry$/)) return `curry-${main === 'turkey' ? 'chicken' : main === 'lamb' ? 'beef' : main && ['chicken', 'beef', 'shrimp', 'white-fish', 'chickpea', 'lentil', 'tofu'].includes(main) ? main : 'veg'}`;
  if (has(/chilli$/)) return ['beef', 'turkey', 'chicken'].includes(main ?? '') ? 'chilli-meat' : 'chilli-bean';
  if (has(/keema/)) return 'keema';
  if (has(/ (stew|casserole|hotpot)$/)) return `stew-${main && ['beef', 'lamb', 'pork'].includes(main) ? 'beef' : main === 'chicken' || main === 'turkey' ? 'chicken' : 'veg'}`;
  if (has(/soup/)) {
    for (const [re, k] of [[/lentil/, 'lentil'], [/butternut|pumpkin|sweet potato|carrot/, 'squash'], [/tomato|red pepper/, 'tomato'], [/broccoli|pea\b|peas|spinach|kale|zucchini|asparagus/, 'green'], [/mushroom/, 'mushroom'], [/cauliflower|leek|potato|parsnip|celeriac/, 'pale'], [/sweetcorn|corn/, 'corn'], [/chickpea|bean|minestrone|vegetable/, 'vegetable']] as [RegExp, string][]) if (re.test(head)) return `soup-${k}`;
    return null;
  }
  if (/^(jacket|baked) potato/.test(n)) return 'jacket-potato';
  if (/^sweet potato with/.test(n)) return 'stuffed-sweet-potato';
  if (has(/ (rice|quinoa|couscous|bulgur|bulgur wheat|noodle|grain) bowl$/)) return `bowl-${main === 'turkey' ? 'chicken' : main && ['chicken', 'beef', 'salmon', 'smoked-salmon', 'tuna', 'shrimp', 'tofu', 'egg', 'chickpea'].includes(main) ? (main === 'smoked-salmon' ? 'salmon' : main) : 'veg'}`;
  if (has(/fruit salad$/)) return 'salad-fruit';
  if (has(/ salad$/)) {
    if (main && ['chicken', 'turkey', 'beef', 'salmon', 'smoked-salmon', 'tuna', 'shrimp', 'egg', 'chickpea', 'tofu', 'cheese', 'lentil', 'bean'].includes(main)) return `salad-${main === 'turkey' ? 'chicken' : main === 'smoked-salmon' ? 'salmon' : ['lentil', 'bean'].includes(main) ? 'chickpea' : main}`;
    const v = VEG.map(([re, k]) => [head.search(re), k] as const).filter(([at]) => at >= 0).sort((a, b) => a[0] - b[0])[0];
    const fruit = fruitOf(head), at = Math.min(...FRUIT.map(([re]) => head.search(re)).filter((x) => x >= 0));
    if (fruit && (!v || at < v[0])) return ['strawberry', 'berry', 'red-berry'].includes(fruit) ? 'salad-strawberry' : fruit === 'apple' || fruit === 'fig' ? 'salad-apple' : 'salad-mango';
    return v ? `salad-${v[1]}` : 'salad-green';
  }
  // "Lemon Garlic Salmon with Roasted Asparagus and Rice": a plate of protein, a vegetable and a side.
  if (/^.+ with .+ and .+$/.test(n) && main && ['chicken', 'turkey', 'beef', 'lamb', 'pork', 'salmon', 'tuna', 'shrimp', 'white-fish', 'tofu'].includes(main)) return `plate-${main === 'tuna' ? 'white-fish' : main}`;
  if (/^(cottage cheese|greek yogurt) with/.test(n)) return f ? 'yogurt-bowl-berry' : null;
  if (/^(apple|banana|pear|peach|plums?|nectarine|strawberries|raspberries|blueberries|mango|orange|kiwi|grapes|melon|pineapple)s? with /.test(n)) return /butter/.test(n) ? 'fruit-nut-butter' : /cheddar|mozzarella|cheese/.test(n) ? 'fruit-cheese' : /yogurt/.test(n) ? 'yogurt-bowl-berry' : 'fruit-nuts';
  return null;
}
