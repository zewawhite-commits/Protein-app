/**
 * "Also usual with it" for any dish: what people often have beside a curry, a grill, a soup, tacos…, in the
 * part of the world the dish is from. Only ideas: nothing here is ever added without a tap, and the amounts
 * are one everyday serving of that food's own record.
 *
 * A dish's own sides (data/plates.ts, or the staples its recipe is stored with) always come first.
 */
import type { PlatePart } from '@/data/plates';
import { dishPlace, mealTypeOf, type Region } from './recipeIndex';
import type { Food } from './types';

const s = (id: string, name: string, grams: number, unit = 'g'): PlatePart => ({ foodId: `usda:${id}`, name, grams, unit });

export const SIDE_FOODS = {
  rice: s('2708408', 'Rice', 158, '1 cup cooked'), fries: s('2709456', 'Fries', 111, '1 medium portion'), salad: s('2709822', 'Salad', 73, '1 cup'),
  veg: s('169967', 'Broccoli', 78, '0.5 cup, chopped'), carrots: s('170394', 'Carrots', 78, '0.5 cup slices'), slaw: s('2709815', 'Coleslaw', 100, '1 side plate'),
  bread: s('2707610', 'French bread', 32, '1 small or thin/very thin slice'), toast: s('2707710', 'Wholewheat toast', 33, '1 medium or regular slice'), rye: s('2707755', 'Rye bread', 32, '1 medium or regular slice'),
  mash: { foodId: 'recipe:r2532', name: 'Mashed potatoes', grams: 200, unit: '1 portion' } as PlatePart, gravy: s('2707149', 'Gravy', 60, '1 tbsp'), pickles: s('2710097', 'Pickles', 40, '1 spear'),
  naan: s('2707613', 'Naan (wheat)', 88, '1 piece (1/4 of 10" dia)'), roti: s('2707713', 'Roti (wheat)', 40, '1 medium chappatti or roti (7")'), raita: { foodId: 'cofid:17-832', name: 'Raita (yogurt)', grams: 60, unit: 'g' } as PlatePart,
  chutney: s('2709309', 'Chutney', 16, '1 tablespoon'), lentils: s('172421', 'Lentils', 99, '1 cup'), noodles: s('2708352', 'Noodles', 160), kimchi: s('2710077', 'Kimchi', 50, '1 cup'),
  edamame: s('2707436', 'Edamame (soya)', 80, '1 cup'), pickled: s('2710101', 'Pickled vegetables', 40, '1 cup'), pita: s('2707616', 'Pita bread (wheat)', 57, '1 medium pita'),
  hummus: s('2707402', 'Hummus', 60, '1 tablespoon'), tabbouleh: s('2709131', 'Tabbouleh (bulgur wheat)', 100, '1 side plate'), garlic: s('2710169', 'Garlic sauce', 15), tortillas: s('2707823', 'Corn tortillas', 56, '1 medium'),
  beans: s('2707396', 'Refried beans', 130, '1 cup'), black: s('173735', 'Black beans', 86, '1 cup'), guac: s('2709307', 'Guacamole', 45, '1 tablespoon'), salsa: s('2709736', 'Salsa', 32, '1 tablespoon'),
  sour: s('2705614', 'Sour cream', 30, '1 tablespoon'), avocado: s('2709223', 'Avocado', 75, '1 fruit'), plantain: s('2709559', 'Fried plantain', 75), couscous: s('169700', 'Couscous', 150),
  corn: s('2709910', 'Sweetcorn', 82.5, '1 cup'), injera: s('2707796', 'Injera', 127, '1 injera (12" dia)'), parmesan: s('171247', 'Parmesan cheese', 10), egg: s('173424', 'Boiled egg', 50, '1 large'),
  banana: s('2709224', 'Banana', 126, '1 banana'), berries: s('2709283', 'Strawberries', 75, '1 cup'), yogurt: { foodId: 'cofid:12-555', name: 'Greek yogurt', grams: 100, unit: 'g' } as PlatePart,
  ice: s('2705630', 'Vanilla ice cream', 60), cream: s('2705598', 'Whipped cream', 20, '1 cup'),
} satisfies Record<string, PlatePart>;
type Side = keyof typeof SIDE_FOODS;

/** Dishes whose usual sides are about the dish itself, wherever it's from. First match wins. */
const BY_DISH: [RegExp, Side[]][] = [
  [/\b(ice cream|gelato|sorbet|smoothie|milkshake|juice|tea|coffee|latte|lemonade|soda|cola|drink|wine|water)\b/i, []],
  [/\b(ramen|pho|laksa|udon|soba|noodle soup)\b/i, ['egg', 'edamame', 'pickled', 'kimchi']],
  [/\b(sushi|sashimi|poke|teriyaki|katsu|donburi|tempura|bento)\b/i, ['rice', 'edamame', 'pickled', 'salad']],
  [/\b(pasta|spaghetti|lasagn[ae]|carbonara|bolognese|risotto|gnocchi|ravioli|penne|macaroni|pizza)\b/i, ['salad', 'bread', 'parmesan', 'veg']],
  [/\b(tacos?|burritos?|fajitas?|quesadillas?|enchiladas?|nachos?|tamales?)\b/i, ['guac', 'salsa', 'sour', 'beans', 'rice']],
  [/\b(burgers?|hamburgers?|cheeseburgers?|hot ?dogs?|fish and chips|nuggets|wings|fried chicken)\b/i, ['fries', 'slaw', 'corn', 'pickles', 'salad']],
  [/\b(barbecue|bbq|brisket|pulled pork|ribs)\b/i, ['slaw', 'corn', 'mash', 'fries', 'pickles']],
  [/\b(shawarma|kebabs?|kebap|falafel|gyros?|kofta|shish|mixed grill|souvlaki)\b/i, ['pita', 'hummus', 'salad', 'garlic', 'rice', 'tabbouleh']],
  [/\b(biryani|pilau|pulao)\b/i, ['raita', 'salad', 'chutney', 'egg']],
  [/\b(tikka|masala|korma|vindaloo|paneer|dal|dhal|balti|madras|curry)\b/i, ['rice', 'naan', 'roti', 'raita', 'chutney']],
  [/\b(sandwich|wrap|toastie|panini|sub|bagel|baguette)\b/i, ['salad', 'fries', 'slaw', 'pickles']],
];

const BREAKFAST: Side[] = ['toast', 'egg', 'yogurt', 'banana', 'berries', 'avocado'];
const DESSERT: Side[] = ['berries', 'ice', 'cream', 'yogurt'];
const SOUTH_ASIA = /^(India|Pakistan|Bangladesh|Sri Lanka|Nepal|Bhutan|Maldives|Afghanistan)$/;
const EAST_AFRICA = /^(Ethiopia|Eritrea)$/;
const NORTH_AFRICA = /^(Morocco|Algeria|Tunisia|Libya)$/;
const BY_REGION: Record<Region, Side[]> = {
  Africa: ['rice', 'plantain', 'salad', 'avocado', 'veg'],
  Asia: ['rice', 'noodles', 'veg', 'pickled', 'egg'],
  'Middle East': ['rice', 'pita', 'salad', 'hummus', 'tabbouleh'],
  Europe: ['bread', 'mash', 'salad', 'veg', 'carrots'],
  'North America & Caribbean': ['rice', 'slaw', 'corn', 'mash', 'salad'],
  'South America': ['rice', 'black', 'salad', 'avocado', 'plantain'],
  Oceania: ['mash', 'salad', 'veg', 'bread', 'fries'],
};
const ANYWHERE: Side[] = ['salad', 'rice', 'veg', 'bread', 'fries'];

/** Already filling: a second starch is offered after the vegetables and sauces, not before. */
const STARCH = new Set<Side>(['rice', 'fries', 'bread', 'mash', 'naan', 'roti', 'noodles', 'pita', 'tortillas', 'couscous', 'injera', 'plantain', 'toast', 'rye', 'corn']);
const HAS_STARCH = /\b(rice|pasta|spaghetti|noodles?|potato(es)?|bread|couscous|plantains?|fufu|ugali|tortillas?|naan|roti|pizza|lasagn[ae]|risotto|biryani|pilau|paella|jollof|waakye|dumplings?|sandwich|burger|injera)\b/i;

/** A cooked dish in the food tables or online, by its group or name. */
const DISH = /mixed|dish|meal|soup|stew|roast|grilled|fried|steak|casserole/i;

function pick(food: Pick<Food, 'name' | 'source' | 'category'>): Side[] {
  const name = food.name;
  const known = BY_DISH.find(([re]) => re.test(name))?.[1];
  if (known) return known;
  // A banana or a packet of crisps isn't served with sides.
  if (food.source !== 'recipe' && !DISH.test(`${food.category} ${name}`)) return [];
  const type = mealTypeOf(name), place = dishPlace(name);
  if (type === 'Drinks') return [];
  if (type === 'Desserts') return DESSERT;
  if (type === 'Breakfast') return BREAKFAST;
  const local: Side[] = !place ? ANYWHERE
    : SOUTH_ASIA.test(place.country) ? ['rice', 'naan', 'roti', 'raita', 'lentils']
    : EAST_AFRICA.test(place.country) ? ['injera', 'lentils', 'salad', 'veg']
    : NORTH_AFRICA.test(place.country) ? ['couscous', 'bread', 'salad', 'carrots']
    : /Korea/.test(place.country) ? ['rice', 'kimchi', 'pickled', 'egg']
    : place.country === 'Mexico' ? ['tortillas', 'beans', 'rice', 'guac', 'salsa']
    : /^(Germany|Poland|Russia|Ukraine|Lithuania|Latvia|Estonia|Finland|Sweden|Denmark|Norway)$/.test(place.country) ? ['rye', 'mash', 'pickled', 'salad', 'carrots']
    : BY_REGION[place.region];
  return HAS_STARCH.test(name) ? [...local.filter((x) => !STARCH.has(x)), ...(local.some((x) => !STARCH.has(x)) ? [] : ['salad' as const])] : local;
}

/** Ideas for what to have beside this food, most usual first. Empty for drinks and for plain snacks. */
export function usualSides(food: Pick<Food, 'name' | 'source' | 'category'> | undefined, max = 6): PlatePart[] {
  return food ? pick(food).slice(0, max).map((k) => SIDE_FOODS[k]) : [];
}
