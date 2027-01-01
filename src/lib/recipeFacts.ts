/**
 * Small facts about a recipe, worked out from what it already says: how much of the time is cooking, what can stand
 * in for an ingredient, and how hot meat, fish and eggs must get.
 */
import { allergensIn } from './allergens.js';
import { fitsDiet } from './goals.js';
import type { Diet } from './types.js';

interface StepLike { text: string; minutes?: number; heat?: string; oven_c?: number }

/** Minutes in a step that aren't cooking: the dish waits, or a machine runs. */
export const WAITING = String.raw`\b(marinat|chill|soak|rest|stand|cool|freez|refrigerat|rise|prove|blend)`;
/** Words that mean something gets hot. A recipe with none of them, no heat and no oven needs no cooking. */
export const COOKS = String.raw`\b(cook|boil|simmer|fry|fri(ed|es)|saut|bak(e|ed|ing)|roast|grill|griddle|toast|steam|poach|heat|warm|oven|microwave|melt|sear|brown)`;
const waiting = new RegExp(WAITING, 'i'), cooks = new RegExp(COOKS, 'i');

/** Prep and cooking minutes out of the recipe's own total. Null when its steps don't give their times. */
export function timeSplit(steps: StepLike[], total: number | null): { prep: number; cook: number } | null {
  if (!total || !steps.length) return null;
  if (!steps.some((s) => s.minutes || s.heat || s.oven_c || cooks.test(s.text))) return { prep: total, cook: 0 };
  const cook = Math.round(steps.reduce((t, s) => t + (s.minutes && !waiting.test(s.text) ? s.minutes : 0), 0));
  // Steps that overlap can add up to more than the whole recipe takes: then there is no honest split.
  return cook > 0 && cook < total ? { prep: total - cook, cook } : null;
}

/** Safe cooking temperatures: USDA and FDA "Safe Minimum Internal Temperature" chart. Rice: UK Food Standards Agency. */
const SAFETY: [RegExp, RegExp | null, string][] = [
  [/\b(chicken|turkey|duck|goose|poultry)\b/i, /\b(stock|broth|bouillon|stock cube|sausage style|plant)\b/i, 'Chicken, turkey and duck: cook until 74°C (165°F) in the thickest part.'],
  [/\b(minced?|ground|keema|burgers?|meatballs?|sausages?)\b.*\b(beef|pork|lamb|veal|meat)\b|\b(beef|pork|lamb|veal)\b.*\b(minced?|ground|burgers?|sausages?)\b|^\D*\d*\s*g?\s*(pork )?sausages?\b/i, null, 'Minced meat and sausages: cook until 71°C (160°F) in the middle.'],
  [/\b(beef|pork|lamb|veal|steaks?|chops?|goat|mutton)\b/i, /\b(stock|broth|bouillon|minced?|ground|burgers?|sausages?|cauliflower|tofu|tuna|salmon|cod|corned|tomato)\b/i, 'Whole cuts of beef, pork and lamb: at least 63°C (145°F), then rest 3 minutes.'],
  [/\b(fish|salmon|cod|tuna|haddock|tilapia|trout|mackerel|sea bass|halibut|snapper|hake|pollock|catfish|shrimps?|prawns?|crab|lobster|mussels?|clams?|squid|scallops?)\b/i, /\b(sauce|stock|paste|canned|tinned|smoked|can of|tin of)\b/i, 'Fish: 63°C (145°F), or until it flakes. Prawns are done when firm and no longer see-through.'],
  [/\beggs?\b/i, /\b(noodles?|eggplant|plant|replacer|free|pasta)\b/i, 'Eggs: cook until white and yolk are firm, or the dish reaches 71°C (160°F).'],
  [/\brice\b/i, /\b(noodles?|vinegar|cakes?|flour|paper|milk|wine|cauliflower|syrup|krispies)\b/i, 'Leftover rice: cool it within an hour, keep it in the fridge and eat it within 24 hours.'],
  [/\b(dried|dry)\b.*\bkidney beans?\b|\bkidney beans?\b.*\b(dried|dry)\b/i, null, 'Dried kidney beans: soak, then boil hard for at least 10 minutes. Slow cooking alone isn’t enough.'],
];
/** What to watch for when cooking this, from its ingredients. */
export function safetyNotes(ingredients: string[]): string[] {
  return SAFETY.filter(([is, not]) => ingredients.some((i) => is.test(i) && !not?.test(i))).map(([, , say]) => say);
}

/** Stand-ins most kitchens have, with how much to use when it isn't the same amount. */
const SWAPS: [RegExp, string[]][] = [
  [/\bbuttermilk\b/i, ['Milk with 1 tbsp lemon juice per 240 ml', 'Plain yogurt thinned with milk', 'Soy milk with 1 tbsp lemon juice per 240 ml']],
  [/\b(peanut butter)\b/i, ['Sunflower seed butter', 'Almond butter', 'Tahini']],
  [/\bbutter\b(?!nut| ?beans?| lettuce)/i, ['Olive oil, three quarters of the amount', 'Plant-based spread']],
  [/\b(soured?|sour) cream\b|\bcr[eè]me fra[iî]che\b/i, ['Greek yogurt', 'Thick coconut yogurt']],
  [/\bcoconut (milk|cream)\b/i, ['Single cream', 'Oat cream']],
  [/\b(cream cheese)\b/i, ['Ricotta', 'Blended silken tofu']],
  [/\b(double|heavy|single|whipping|light) cream\b|^\D*[\d.]*\s*(g|ml)?\s*cream\b/i, ['Coconut cream', 'Evaporated milk', 'Oat cream']],
  [/\b(almond|oat|soy|soya|rice) (milk|drink)\b/i, ['Milk', 'Any other plant milk']],
  [/\bmilk\b/i, ['Soy milk', 'Oat milk']],
  [/\byogh?urt\b/i, ['Soy yogurt', 'Soured cream']],
  [/\b(parmesan|pecorino)\b/i, ['Grana Padano', 'Mature cheddar', 'Nutritional yeast, half the amount']],
  [/\b(feta)\b/i, ['Goat cheese', 'Firm tofu with lemon and salt']],
  [/\b(mozzarella|cheddar)\b/i, ['Gouda', 'Plant-based cheese']],
  [/\beggs?\b(?! ?noodles?|plant)/i, ['In baking: 1 tbsp ground flaxseed with 3 tbsp water for each egg', 'For scrambling: firm tofu, crumbled']],
  [/\bsoy sauce\b/i, ['Tamari', 'Coconut aminos', 'A pinch of salt in stock']],
  [/\bfish sauce\b/i, ['Soy sauce', 'Salt and a squeeze of lime']],
  [/\bhoney\b/i, ['Maple syrup', 'Date syrup']],
  [/\bmaple syrup\b/i, ['Honey', 'Date syrup']],
  [/\bbreadcrumbs?\b/i, ['Rolled oats, blended', 'Crushed cornflakes']],
  [/\b(plain|all-purpose|wheat|self-raising|white) flour\b/i, ['Gluten-free flour blend', 'Oat flour (the bake will be denser)']],
  [/\bcouscous\b|\bbulgur\b/i, ['Quinoa', 'Rice']],
  [/\bquinoa\b/i, ['Rice', 'Bulgur wheat']],
  [/\brice\b(?! (noodles?|vinegar|cakes?|flour|paper|milk))/i, ['Quinoa', 'Bulgur wheat', 'Cauliflower rice']],
  [/\b(spaghetti|penne|linguine|fusilli|rigatoni|farfalle|tagliatelle|pasta|macaroni)\b/i, ['Any other pasta shape', 'Gluten-free pasta', 'Rice noodles']],
  [/\bnoodles?\b/i, ['Spaghetti', 'Rice noodles']],
  [/\b(chicken|turkey)\b(?! (stock|broth))/i, ['Firm tofu', 'Chickpeas', 'Pork fillet']],
  [/\b(minced?|ground) (beef|lamb|pork|turkey)\b|\b(beef|lamb|pork|turkey) (mince|keema)\b/i, ['Turkey mince', 'Cooked brown lentils', 'Plant-based mince']],
  [/\b(beef|steak|lamb)\b(?! (stock|broth))/i, ['Chicken thigh', 'Portobello mushrooms', 'Tempeh']],
  [/\b(bacon|ham|pork)\b/i, ['Smoked turkey', 'Smoked tofu']],
  [/\b(shrimps?|prawns?)\b/i, ['Firm white fish', 'Chicken breast', 'Firm tofu']],
  [/\b(salmon|cod|tuna|haddock|tilapia|trout|white fish)\b/i, ['Any other firm fish', 'Firm tofu', 'Chickpeas']],
  [/\btofu\b|\btempeh\b/i, ['Chickpeas', 'Chicken breast', 'Paneer']],
  [/\b(almonds?|walnuts?|cashews?|pecans?|hazelnuts?|pistachios?|peanuts?)\b/i, ['Pumpkin seeds', 'Sunflower seeds']],
  [/\bspinach\b|\bkale\b/i, ['Swiss chard', 'Spring greens']],
  [/\b(shallots?|onions?)\b(?! powder)/i, ['Leek', 'Onion powder: 1 tbsp for a medium onion']],
  [/\bgarlic\b(?! powder)/i, ['Garlic powder: a quarter teaspoon for each clove']],
  [/\bfresh (basil|thyme|oregano|dill|rosemary)\b|\b(basil|thyme|oregano|dill|rosemary)\b.*\bfresh\b/i, ['Dried, a third of the amount']],
  [/\bcoriander\b(?! seeds?)|\bcilantro\b|\bparsley\b/i, ['Flat parsley', 'Fresh basil']],
  [/\blimes?\b/i, ['Lemon']], [/\blemons?\b/i, ['Lime', 'White wine vinegar, half the amount']],
  [/\bcumin\b/i, ['Ground coriander']],
  [/\b(courgettes?|zucchini)\b/i, ['Aubergine', 'Green beans']], [/\b(aubergines?|eggplants?)\b/i, ['Courgette', 'Mushrooms']],
  [/\bbutternut squash\b/i, ['Sweet potato', 'Pumpkin']], [/\bsweet potato(es)?\b/i, ['Butternut squash', 'Carrots']],
  [/\bchickpeas?\b/i, ['White beans', 'Lentils']], [/\b(black|kidney|white|butter) beans?\b/i, ['Chickpeas', 'Lentils']], [/\blentils?\b/i, ['Chickpeas', 'Split peas']],
  [/\b(olive|sunflower|vegetable|rapeseed) oil\b/i, ['Any other cooking oil']],
];
/** What can stand in for an ingredient, keeping to the person's way of eating and leaving out what they avoid. */
export function swapsFor(ingredient: string, diet: Diet | undefined, avoid: string[]): string[] {
  const found = SWAPS.find(([re]) => re.test(ingredient))?.[1] ?? [];
  const same = ingredient.toLowerCase();
  return found.filter((s) => !same.includes(s.toLowerCase()) && !allergensIn(s, avoid).length && fitsDiet({ name: s, source: 'recipe' } as never, diet ?? 'all')).slice(0, 3);
}
