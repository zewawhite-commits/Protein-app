/** What a recipe's ingredients cost at the country's published average prices (USA, Canada, UAE). Ingredients without one are counted, never guessed. */
import { asBought } from './planChoices';
import { estimate, officialPrice } from './shopPrices';

export interface RecipeCost { total: number; priced: number; of: number }
const COOKED = /\b(cooked( weight)?|boiled|grilled|baked|roast(ed)?|steamed|fried|scrambled|poached|mashed)\b/gi;
/** Free or next to nothing, so a missing price for these says nothing about the meal. */
const TRIFLE = /^(ice|tap |cold |hot |warm |boiling |iced )*water\b|^(sea |table |kosher )*salt\b|^salt and pepper\b|^(black |white |ground )*pepper$/i;

/** What usually costs the most in a dish. */
const DEAR = /\b(beef|lamb|mutton|goat|pork|bacon|ham|sausages?|chorizo|veal|duck|turkey|chicken|meat|steak|mince|oxtail|tripe|liver|fish|salmon|tuna|cod|tilapia|mackerel|prawns?|shrimps?|crab|lobster|squid|octopus|mussels|clams|cheese|nuts?|almonds|cashews|pistachios)\b/i;

/** Null unless most of the food by weight and every meat and fish has a price: otherwise the figure would look far too low. */
export function recipeCost(ingredients: { name: string; grams: number }[], code: string, now = Date.now()): RecipeCost | null {
  const list = ingredients.filter((i) => i.grams > 0 && !TRIFLE.test(i.name.trim()));
  let total = 0, priced = 0, weight = 0, dear = false;
  for (const i of list) {
    const cooked = i.name.match(COOKED) != null, name = i.name.replace(/\(.*?\)/g, ' ').replace(COOKED, ' ').replace(/\s+/g, ' ').trim();
    const p = name ? officialPrice(name, code, now) : null;
    const c = p && estimate({ name, qty: cooked ? asBought(name, i.grams) : i.grams, unit: 'g' }, p);
    if (c && c > 0) { total += c; priced++; weight += i.grams; } else if (DEAR.test(i.name)) dear = true;
  }
  const all = list.reduce((a, i) => a + i.grams, 0);
  return list.length > 1 && !dear && priced >= list.length / 2 && weight >= all * 0.8 ? { total, priced, of: list.length } : null;
}
