import type { Food, Portion } from './types.js';
import { typicalServing } from './typicalServing.js';
import { groupOf, type FoodGroup } from './units.js';

/**
 * One normal serving of a food: what search results show, and what a recipe, a plate or the Coach starts from.
 * Until December 2026 each screen picked its own from the source tables, and got a cup of olive oil (2,000 kcal),
 * a 30 g steak or one grape.
 *
 * A food's own measure always wins when it is close to the usual amount. Where the record has none, the amount is
 * the middle serving printed on labels of that kind of food (US branded products in our own database), and it is
 * marked "(typical)" so it reads as an estimate.
 */
interface Rule { is: RegExp; not?: RegExp; g: number; /** The record's measure to look for first. */ own?: RegExp; label?: string }
const RULES: Rule[] = [
  // Dry and uncooked staples: what one person cooks.
  { is: /\b(rice|quinoa|couscous|bulgur|barley|millet)\b.*\b(raw|dry|uncooked)\b/, not: /cooked,/, g: 50 },
  { is: /\b(pasta|spaghetti|macaroni|noodles?)\b.*\b(raw|dry|uncooked)\b/, g: 56 },
  { is: /^(beans|lentils|chickpeas|cowpeas|peas|soybeans)\b.*\b(raw|dry|uncooked)\b/, not: /green|snap|sprout|sugar/, g: 35 },
  // Fats, spreads, sauces and sweeteners: by the spoon.
  { is: /^(oil|vegetable oil)\b|^[\w ]+ oil\b|^(ghee|lard|shortening|dripping)\b/, not: /\b(in|with|dressing|packed)\b/, g: 14, label: '1 tablespoon' },
  { is: /^(butter|margarine|margarine-like)\b/, not: /bean|butter ?(nut|scotch|milk|cookie|chicken|cake)/, g: 14, label: '1 tablespoon' },
  { is: /^(mayonnaise|salad dressing, mayonnaise)/, g: 14, label: '1 tablespoon' },
  { is: /\b(peanut|almond|cashew|nut) butter\b/, not: /sandwich|cookie|cup|bar|cereal|candy|candies|cracker|jelly/, g: 32, label: '2 tablespoons' },
  { is: /dressing|vinaigrette/, not: /salad with|with .*dressing|chicken|turkey|meat|oyster|sandwich/, g: 30, label: '2 tablespoons' },
  { is: /^(honey|syrups?|jams?|jell(y|ies)|marmalade|molasses)\b/, g: 20, label: '1 tablespoon' },
  { is: /^(sugars?|sweeteners?)\b/, not: /snap|cookie|beverage|juice|\bapple/, g: 4, label: '1 teaspoon' },
  { is: /^(ketchup|catsup|mustard|soy sauce|sauce, (soy|hot|chili|fish|oyster|teriyaki|barbecue)|vinegar)\b/, g: 16, label: '1 tablespoon' },
  { is: /^(salsa|hummus|guacamole|dip|tzatziki)\b/, g: 30, label: '2 tablespoons' },
  // Nuts and seeds.
  { is: /\b(sesame|poppy) seeds?\b/, not: /bar|bread|bagel|butter|paste|tahini/, g: 9, label: '1 tablespoon' },
  { is: /\b(chia|flax|hemp|sunflower|pumpkin|squash) ?seeds?\b|^flaxseed/, not: /bar|bread|oil|pudding|butter|cracker/, g: 28 },
  { is: /^(nuts?|almonds?|cashews?|walnuts?|peanuts?|pistachios?|hazelnuts?|pecans?|macadamias?|mixed nuts|trail mix|brazil nuts?)\b/, not: /coconut (milk|water|cream)|butter|sauce|soup|milk|oil|flour|chestnut/, g: 30, label: '1 handful' },
  // Dairy.
  { is: /^cheese,? cottage|cottage cheese|\bricotta\b/, not: /cake|lasagn|with/, g: 113 },
  { is: /^cheese|\bcheese$/, not: /cake|sauce|macaroni|sandwich|burger|pizza|soup|ball|puff|cracker|danish|with|and|dip|stuffed/, g: 28, own: /^1 (regular |medium )?slice/ },
  { is: /^yog(h)?urt/, not: /covered|coated|parfait|frozen|dressing|drink/, g: 170, own: /container|pot|carton/ },
  { is: /^(ice cream|frozen yogurt|sorbet|gelato)\b/, not: /sandwich|cone|bar|cake/, g: 80 },
  // Eggs.
  { is: /^eggs?,? white/, not: /omelet|sandwich|dried|frozen/, g: 33, own: /egg white|large/ },
  { is: /^eggs?,? yolk/, not: /dried|frozen/, g: 17, own: /egg|large/ },
  { is: /^eggs?\b|^boiled eggs?/, not: /omelet|sandwich|salad|dried|powder|roll|noodle|nog|plant|curry|foo|with|benedict|substitute/, g: 50, own: /large|egg/ },
  // Bread and cereal.
  { is: /^bread\b/, not: /pudding|stuffing|crumb|stick|naan|pita|roll/, g: 30, own: /slice/, label: '1 slice' },
  { is: /\bnaan\b/, not: /with|pizza/, g: 90 },
  { is: /^bagels?\b/, not: /with|chip|sandwich|pizza/, g: 105, own: /regular|medium/, label: '1 bagel' },
  { is: /^(porridge|oatmeal)\b|^cereals?, oats.*cooked|^oats.*cooked/, not: /raw|dry|cookie|bread/, g: 240, own: /medium bowl|^1 cup/ },
  { is: /granola|muesli/, not: /bar|yog|with|cookie/, g: 45 },
  { is: /^(oats|cereals?, oats)\b/, not: /cooked|prepared|boiled|porridge/, g: 45 },
  { is: /^cereals?\b|ready-to-eat/, not: /cooked|prepared|bar|with milk|oats/, g: 30, own: /^1 cup|single serving/ },
  // Cooked staples.
  { is: /^(rice|pasta|spaghetti|macaroni|noodles?|couscous|quinoa|bulgur|barley|millet)\b/, not: /with|and|flour|bran|cake|pudding|milk|cracker|puff|salad|paper|noodle soup|ramen/, g: 155, own: /^1 cup$|^1 cup, cooked/ },
  { is: /^(beans|lentils|chickpeas|cowpeas|peas|soybeans|blackeyed|black-eyed|kidney|pinto|black beans)\b/, not: /green|snap|snow|sugar|sprout|soup|with|and|string|\bpod/, g: 150, own: /^1 cup$/ },
  { is: /^baked beans/, g: 130 }, { is: /^tofu\b/, not: /stir|salad|curry|burger|with|and|dried|yogurt/, g: 85 },
  { is: /^edamame|^green peas/, g: 80 },
  // Meat and fish, as eaten.
  { is: /\bbacon\b/, not: /sandwich|bits|burger|with|and|dressing|cheese|salad|canadian|fat only/, g: 16, label: '2 slices' },
  { is: /^(ham|turkey|chicken|beef|pork|salami|bologna|pastrami)\b.*\b(deli|sliced|luncheon|prepackaged)|^ham\b/, not: /sandwich|salad|hock|croquette|with|and/, g: 56 },
  { is: /^beef,? steak|\bsteak\b/, not: /sandwich|with|and|country|sauce|salisbury|fish|tuna|salmon|swordfish|halibut/, g: 160, own: /regular/ },
  { is: /^tuna|^fish, tuna|^sardines|^fish, sardine/, not: /salad|sandwich|casserole|with|roll/, g: 85 },
  // Fruit and vegetables that aren't one whole item.
  { is: /^avocados?\b/, not: /oil|dressing/, g: 75, label: '½ avocado' }, { is: /^dates?\b/, g: 40 }, { is: /^pomegranates?\b/, not: /juice/, g: 87 },
  { is: /^(raisins|sultanas|dried fruit|prunes|apricots?, dried|cranberries, dried)/, g: 40 },
  { is: /^(grapes|strawberries|blueberries|raspberries|blackberries|cherries|pineapple|watermelon|melons?|papaya|berries|lychees?)\b/, not: /juice|dried|canned|jam|syrup|salad/, g: 150, own: /^1 cup\b/ },
  { is: /^kiwi/, not: /shrimp|juice/, g: 70 }, { is: /^(mango|mangos|mangoes)\b/, not: /juice|dried|chutney/, g: 165 },
  { is: /^(tomato(es)?|onions?)\b/, not: /sauce|soup|paste|puree|juice|ring|dried|sun|powder|cherry|canned|with|flakes/, g: 115, own: /medium|regular|whole/ },
  { is: /^(corn|sweetcorn)\b/, not: /chip|flake|bread|starch|syrup|flour|meal|tortilla|oil|dog|beef|nut|bran/, g: 100, own: /ear/ },
  // Snacks and sweets.
  { is: /^(potato chips|tortilla chips|corn chips|crisps|potato crisps|popcorn|pretzels|snacks,)/, not: /bar|unpopped/, g: 28 },
  { is: /chocolate/, not: /milk drink|drink|hot|cake|cookie|syrup|pudding|cereal|ice cream|sauce|beverage|milk,|^milk|muffin|croissant|shake|biscuit|brownie|yog|pie|spread|donut|doughnut|bar cookie/, g: 33, own: /bar \(1\.|regular size/ },
  { is: /\bprotein powder|whey/, not: /bar|ready|cheese|liquid|fluid|shake/, g: 30, label: '1 scoop' },
  { is: /^pizza\b/, not: /roll|bagel|sauce|topping|crust,|dough|bites/, g: 115, own: /piece, medium|piece, large|^1 slice/ },
  // Drinks.
  { is: /^(coffee|tea)\b.*\b(latte|cappuccino|mocha|frappuccino|macchiato|chai)|^(latte|cappuccino)/, not: /mix|powder|bar/, g: 360, own: /small|cup/ },
  { is: /smoothie|^milk ?shakes?\b/, not: /mix|powder|bar/, g: 300, own: /10 fl oz|12 fl oz|^1 cup|container/ },
  { is: /^(potato, )?french fries|^potato, french fries/, not: /with|sandwich|frozen/, g: 111, own: /medium/ },
  { is: /^(milk|soy ?milk|oat milk|almond milk|rice milk|coconut milk, (unsw|sw|beverage)|kefir|buttermilk|water|coffee|tea|juice|[\w ]+ juice|lemonade|soft drink|cola|coconut water|hot chocolate|cocoa|fruit juice|energy drink|sports drink|beverages, (carbonated|water|tea|coffee))\b/, not: /powder|dry|mix|condensed|evaporated|chocolate candy|shake|instant, (?!.*prepared)|cheese|lemon juice|lime juice|leaves|biscuit|dessert/, g: 245, own: /^1 (cup|glass)\b/, label: '1 glass' },
  { is: /^(lemon|lime) juice/, g: 15, label: '1 tablespoon' },
];
/** Not a serving: a crumb, a reference weight, a puree of it, or a whole lot of it. */
const NOT_ONE = /inch|guideline|yield|any size|mashed|puree|nlea|^1 (oz|lb|fl oz)\b|fl oz \(|miniature|\bmini\b|bite|fun|baby|topping|\bpat\b|dash|pinch|cracker-size|cocktail|\bballs?\b|calorie|piece\/slice|slice\/chunk|section|\bgrape$|\bcurd$|\bchip$|\bfry|shoestring|wedge$|leaf|100 g|refuse|extra[- ]large|king size|movie/i;
const BY_GROUP: Partial<Record<FoodGroup, number>> = {
  meat: 85, poultry: 85, fish: 100, seafood: 85, vegetables: 80, fruit: 140, nuts: 30, oils: 14, sauces: 30, spreads: 20, soups: 245, beverages: 245, rice_grains: 155, pasta: 155, beans: 130, tubers: 150, salads: 150, cereals: 40, desserts: 60, snacks: 30, protein_powder: 30,
};
const near = (a: number, b: number) => Math.max(a / b, b / a);
/** "0.5 fillet = 178 g" means a fillet is 356 g. */
const each = (p: Portion): Portion => { const m = /^0\.5 ([a-z].*)$/i.exec(p.label); return m ? { label: `1 ${m[1]}`, grams: p.grams * 2 } : p; };

/**
 * Dried and pure-fat foods filed with the food they become: creamer powder is not a glass of 1,300 kcal, and cocoa
 * butter is not a drink. A drink, soup or fruit this rich in calories can only be the dry form.
 */
function CONCENTRATED(name: string, group: FoodGroup, per?: Partial<Food['per100']>): Rule | undefined {
  const kcal = per?.kcal ?? 0, any = /./;
  if (/coffee cake/.test(name)) return { is: any, g: 60 };
  if (/separable fat\b|subcutaneous fat/.test(name) && !/lean/.test(name)) return { is: any, g: 14 };
  if (kcal >= 300 && /\boats?\b/.test(name) && !/cookie|bar\b|bread|cake/.test(name)) return { is: any, g: 45 };
  if (kcal >= 380 && group === 'tubers' && !/french fr|chips?, home/.test(name)) return { is: any, g: 28 };
  if (kcal >= 400 && group === 'beans' && /roasted|fried/.test(name)) return { is: any, g: 30, label: '1 handful' };
  if (kcal >= 300 && /\bpowder\b/.test(name)) return { is: any, g: 30, own: /packet|envelope|serving|scoop/ };
  if ((per?.fat ?? 0) >= 75 && group !== 'nuts' && !/\bnuts?\b|seed|macadamia|pecan|walnut|butter, .*salad/.test(name)) return { is: any, g: 14, label: '1 tablespoon' };
  if (/cracker|biscuit|cookie|snaps|cereal bar/.test(name)) return kcal >= 300 ? { is: any, g: 30 } : undefined;
  if (kcal >= 250 && (group === 'beverages' || group === 'soups')) return /cake|pie|bar\b|sandwich/.test(name) ? undefined : { is: any, g: 30, own: /packet|envelope|serving|scoop/ };
  if (kcal >= 250 && group === 'fruit' && !/pie|cake|crisp|cobbler|pastry|tart|muffin|strudel/.test(name)) return { is: any, g: 40 };
  if (kcal >= 300 && group === 'dairy' && /powder|dry|dried/.test(name)) return { is: any, g: 30 };
  if (kcal >= 320 && group === 'pasta') return { is: any, g: 56 };
  return undefined;
}

export function usualServing(f: Pick<Food, 'name' | 'category' | 'source' | 'portions'> & { state?: Food['state']; per100?: Partial<Food['per100']> }): Portion {
  const all = (f.portions ?? []).filter((p) => p.grams > 0);
  const shop = f.source === 'off' || f.source === 'usda-branded';
  if (shop) return all.find((p) => p.grams >= 1 && p.grams <= 600 && !/^100 ?g$/i.test(p.label)) ?? typicalServing(f) ?? { label: '100 g', grams: 100 };
  // A dish's own plate or bowl; a food someone made themselves keeps their serving.
  if (f.source === 'recipe' || f.source === 'custom') return all.find((p) => !/\b(small|large)\b/i.test(p.label)) ?? all[0] ?? { label: '100 g', grams: 100 };
  // "cooked, without salt", "boiled in unsalted water" say how it was cooked, not what came with it.
  const name = f.name.toLowerCase().replace(/,? (without|no added) [^,]+|,? with (salt|added salt)\b/g, ''), ok = all.filter((p) => !NOT_ONE.test(p.label)).map(each);
  const group = groupOf(f as Food), dense = CONCENTRATED(name, group, f.per100);
  const rule = dense ?? RULES.find((r) => r.is.test(name) && !r.not?.test(name));
  const aim = rule?.g ?? BY_GROUP[group], kcal = f.per100?.kcal ?? 0;
  if (rule) {
    const own = rule.own && ok.filter((p) => rule.own!.test(p.label) && near(p.grams, rule.g) <= 1.6).sort((a, b) => near(a.grams, rule.g) - near(b.grams, rule.g))[0];
    if (own) return own;
    const close = ok.filter((p) => near(p.grams, rule.g) <= 1.35).sort((a, b) => near(a.grams, rule.g) - near(b.grams, rule.g))[0];
    return close ?? { label: `${rule.label ?? '1 usual serving'} (typical)`, grams: rule.g };
  }
  // One whole item in its usual size: a medium apple, a regular bagel, a fillet.
  const head = name.split(/[ ,(]/)[0].replace(/(es|s)$/, '').replace(/[^a-z]/g, '');
  const fits = (p: Portion) => p.grams >= 15 && p.grams <= 450 && (!aim || near(p.grams, aim) <= 3);
  const item = ok.find((p) => fits(p) && /^1 (medium|regular)\b/i.test(p.label) && !/slice|cup/i.test(p.label))
    ?? ok.find((p) => fits(p) && head.length > 2 && new RegExp(`^1 (whole |large )?${head}`, 'i').test(p.label))
    ?? ok.find((p) => fits(p) && /^1 (fillet|breast|thigh|drumstick|wing|chop|link|patty|sandwich|burger|fruit|whole|egg|serving|bowl|plate|item|muffin|cookie|roll|bar)\b/i.test(p.label));
  if (item) return item;
  if (aim) return ok.filter((p) => near(p.grams, aim) <= 1.6).sort((a, b) => near(a.grams, aim) - near(b.grams, aim))[0] ?? { label: '1 usual serving (typical)', grams: aim };
  return ok.filter((p) => p.grams >= 25 && p.grams <= 400 && kcal * p.grams <= 60_000).sort((a, b) => near(a.grams, 150) - near(b.grams, 150))[0] ?? { label: '100 g', grams: 100 };
}

/** "1 medium (118 g)", "2 tablespoons (about 32 g)": the grams once, marked when the amount is a typical one. */
export const servingText = (p: Portion): string => {
  const label = p.label.replace(' (typical)', '');
  return /\d ?g\b/.test(label) ? label : `${label} (${/typical/.test(p.label) ? 'about ' : ''}${p.grams < 10 ? Math.round(p.grams * 10) / 10 : Math.round(p.grams)} g)`;
};
