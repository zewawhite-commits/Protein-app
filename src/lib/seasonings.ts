import type { Food } from './types';
import { dishPlace, mealTypeOf } from './recipeIndex';
import { splitName } from './foods';
import { listed } from './groceryCatalog';

/**
 * The seasonings a dish is usually cooked with, as ideas for a shopping list. Many recipes only record what changes
 * the nutrition, so herbs, spices and stock cubes were missing from lists made from a plan. These are names to tap:
 * nothing is added by itself, and no amount is claimed.
 */
const BY_DISH: [RegExp, string[]][] = [
  [/\bjollof\b/i, ['Curry powder', 'Dried thyme', 'Bay leaves', 'Stock cubes', 'Tomato paste', 'White pepper']],
  [/\b(egusi|efo|ogbono|okra soup|pepper soup|banga|edikang|afang)\b/i, ['Ground crayfish', 'Stock cubes', 'Fermented locust beans', 'Red palm oil', 'Scotch bonnet peppers']],
  [/\bsuya|kilishi\b/i, ['Suya spice', 'Ground ginger', 'Cayenne pepper', 'Stock cubes']],
  [/\bwaakye\b/i, ['Chilli flakes', 'Stock cubes', 'Fresh ginger', 'Garlic']],
  [/\b(biryani|pilau|pulao)\b/i, ['Biryani masala', 'Green cardamom', 'Cinnamon sticks', 'Cloves', 'Bay leaves', 'Saffron', 'Ghee']],
  [/\b(tandoori|tikka)\b/i, ['Tandoori masala', 'Garam masala', 'Ground cumin', 'Paprika', 'Ginger garlic paste']],
  [/\b(dal|dhal|daal|sambar|rasam)\b/i, ['Turmeric', 'Cumin seeds', 'Mustard seeds', 'Asafoetida', 'Curry leaves', 'Ghee']],
  [/\b(thai|green|red|massaman|panang) curry\b|\btom (yum|kha)\b/i, ['Fish sauce', 'Lemongrass', 'Kaffir lime leaves', 'Galangal', 'Thai basil', 'Palm sugar']],
  [/\b(masala|korma|vindaloo|madras|balti|curry)\b/i, ['Curry powder', 'Turmeric', 'Ground cumin', 'Ground coriander', 'Garam masala', 'Chilli powder']],
  [/\b(ramen|udon|soba|teriyaki|donburi|katsu|sushi|miso)\b/i, ['Soy sauce', 'Miso paste', 'Dashi powder', 'Toasted sesame oil', 'Rice vinegar', 'Shichimi togarashi']],
  [/\b(bibimbap|bulgogi|kimchi|tteokbokki|japchae)\b/i, ['Gochujang', 'Korean chilli flakes', 'Toasted sesame oil', 'Soy sauce', 'Garlic', 'Sesame seeds']],
  [/\bpho|banh mi|bún|bun cha\b/i, ['Fish sauce', 'Star anise', 'Cinnamon sticks', 'Cloves', 'Coriander seeds', 'Hoisin sauce']],
  [/\b(fried rice|chow mein|stir.?fry|kung pao|mapo|sweet and sour)\b/i, ['Soy sauce', 'Oyster sauce', 'Toasted sesame oil', 'Fresh ginger', 'Garlic', 'White pepper']],
  [/\b(tacos?|burritos?|fajitas?|enchiladas?|quesadillas?|nachos?|chili con carne|chilli con carne)\b/i, ['Ground cumin', 'Chilli powder', 'Smoked paprika', 'Mexican oregano', 'Garlic powder', 'Fresh coriander']],
  [/\bjerk\b/i, ['Jerk seasoning', 'Allspice', 'Dried thyme', 'Scotch bonnet peppers', 'Spring onions']],
  [/\b(gumbo|jambalaya|cajun|creole)\b/i, ['Cajun seasoning', 'Dried thyme', 'Bay leaves', 'Smoked paprika', 'Hot sauce']],
  [/\b(shawarma|kebabs?|kebap|kofta|shish|mixed grill)\b/i, ['Shawarma seasoning', 'Ground cumin', 'Sumac', 'Paprika', 'Garlic powder', 'Ground coriander']],
  [/\bfalafel|hummus\b/i, ['Ground cumin', 'Ground coriander', 'Tahini', 'Garlic', 'Fresh parsley']],
  [/\btagine|couscous\b/i, ['Ras el hanout', 'Ground cumin', 'Ground ginger', 'Turmeric', 'Cinnamon sticks', 'Preserved lemons']],
  [/\bpaella\b/i, ['Saffron', 'Smoked paprika', 'Bay leaves', 'Chicken stock']],
  [/\b(pasta|spaghetti|lasagn[ae]|bolognese|pizza|penne|ragu|minestrone)\b/i, ['Dried oregano', 'Fresh basil', 'Garlic', 'Black pepper', 'Bay leaves', 'Parmesan']],
  [/\bgoulash|gul[aá]š\b/i, ['Paprika', 'Caraway seeds', 'Bay leaves', 'Dried marjoram']],
  [/\b(barbecue|bbq|brisket|pulled pork|ribs|wings|fried chicken)\b/i, ['Smoked paprika', 'Garlic powder', 'Onion powder', 'Cayenne pepper', 'Black pepper', 'Brown sugar']],
];
const BY_COUNTRY: [RegExp, string[]][] = [
  [/^(India|Pakistan|Bangladesh|Nepal|Sri Lanka)/, ['Turmeric', 'Cumin seeds', 'Ground coriander', 'Garam masala', 'Chilli powder', 'Fresh ginger']],
  [/^Afghanistan/, ['Ground cumin', 'Ground coriander', 'Green cardamom', 'Black pepper']],
  [/^(China|Taiwan|Hong Kong)/, ['Soy sauce', 'Fresh ginger', 'Garlic', 'Chinese five spice', 'White pepper', 'Toasted sesame oil']],
  [/^Japan/, ['Soy sauce', 'Miso paste', 'Dashi powder', 'Rice vinegar']], [/^(South |North )?Korea/, ['Gochujang', 'Korean chilli flakes', 'Soy sauce', 'Garlic', 'Toasted sesame oil']],
  [/^(Thailand|Laos|Cambodia)/, ['Fish sauce', 'Lemongrass', 'Garlic', 'Thai basil', 'Bird\'s eye chillies']], [/^Vietnam/, ['Fish sauce', 'Star anise', 'Garlic', 'Fresh coriander']],
  [/^(Indonesia|Malaysia|Singapore|Brunei)/, ['Kecap manis', 'Shrimp paste', 'Lemongrass', 'Galangal', 'Turmeric', 'Sambal oelek']], [/^Philippines/, ['Soy sauce', 'White vinegar', 'Bay leaves', 'Garlic', 'Black pepper']],
  [/^(Ethiopia|Eritrea)/, ['Berbere', 'Mitmita', 'Ground cardamom', 'Ghee', 'Fresh ginger']], [/^(Morocco|Algeria|Tunisia|Libya)/, ['Ras el hanout', 'Ground cumin', 'Paprika', 'Harissa paste', 'Turmeric']],
  [/^(Nigeria|Ghana|Benin|Togo|Cameroon|Sierra Leone|Liberia|Senegal|Gambia|Mali|Guinea|C[oô]te|Burkina|Niger)/, ['Stock cubes', 'Dried thyme', 'Curry powder', 'Fresh ginger', 'Scotch bonnet peppers', 'Ground crayfish']],
  [/^(Kenya|Tanzania|Uganda|Rwanda|Somalia|Djibouti)/, ['Curry powder', 'Ground cumin', 'Fresh coriander', 'Garlic', 'Fresh ginger']], [/^(South Africa|Mozambique|Angola|Namibia|Zimbabwe|Botswana)/, ['Peri-peri seasoning', 'Paprika', 'Bay leaves', 'Ground coriander']],
  [/^(Lebanon|Syria|Jordan|Palestin|Israel|Iraq|Egypt)/, ['Baharat', 'Sumac', 'Za\'atar', 'Allspice', 'Ground cumin']], [/^(Saudi|United Arab|Kuwait|Qatar|Bahrain|Oman|Yemen)/, ['Baharat', 'Dried lime', 'Green cardamom', 'Turmeric', 'Cinnamon sticks']],
  [/^Iran/, ['Saffron', 'Turmeric', 'Dried lime', 'Dried mint']], [/^T(urkey|ürkiye)/, ['Aleppo pepper', 'Dried mint', 'Sumac', 'Ground cumin', 'Tomato paste']], [/^(Georgia|Armenia|Azerbaijan)$/, ['Khmeli suneli', 'Ground coriander', 'Fresh dill', 'Garlic']],
  [/^(Mexico|Guatemala|Honduras|El Salvador|Nicaragua)/, ['Ground cumin', 'Mexican oregano', 'Ancho chillies', 'Fresh coriander', 'Garlic']], [/^(Peru|Bolivia|Ecuador|Colombia|Venezuela)/, ['Ground cumin', 'Annatto seeds', 'Dried oregano', 'Garlic', 'Fresh coriander']], [/^(Brazil|Argentina|Chile|Uruguay|Paraguay)/, ['Garlic', 'Bay leaves', 'Dried oregano', 'Smoked paprika', 'Fresh parsley']],
  [/^(Jamaica|Trinidad|Barbados|Haiti|Grenada|Saint|St |Bahamas|Guyana|Antigua|Dominica$)/, ['Allspice', 'Dried thyme', 'Scotch bonnet peppers', 'Jamaican curry powder', 'Green seasoning']], [/^(Cuba|Puerto Rico|Dominican)/, ['Ground cumin', 'Dried oregano', 'Sazon seasoning', 'Adobo seasoning', 'Garlic']],
  [/^Italy/, ['Dried oregano', 'Fresh basil', 'Garlic', 'Black pepper', 'Fresh rosemary']], [/^(Greece|Cyprus)/, ['Dried oregano', 'Fresh dill', 'Lemon juice', 'Garlic']], [/^(Spain|Portugal)/, ['Smoked paprika', 'Saffron', 'Bay leaves', 'Garlic']], [/^France/, ['Herbes de Provence', 'Fresh thyme', 'Bay leaves', 'Dijon mustard']],
  [/^(Hungary|Czech|Slovakia|Austria|Germany|Poland|Croatia|Serbia|Slovenia|Bosnia)/, ['Paprika', 'Caraway seeds', 'Dried marjoram', 'Bay leaves', 'Black pepper']], [/^(Russia|Ukraine|Belarus|Lithuania|Latvia|Estonia|Romania|Moldova|Bulgaria)/, ['Fresh dill', 'Bay leaves', 'Black pepper', 'Garlic']], [/^(Sweden|Norway|Denmark|Finland|Iceland)/, ['Fresh dill', 'Allspice berries', 'White pepper', 'Bay leaves']],
  [/^(United Kingdom|England|Scotland|Wales|Ireland)/, ['Black pepper', 'Fresh thyme', 'Bay leaves', 'Worcestershire sauce', 'Stock cubes']], [/^(United States|Canada|Australia|New Zealand)/, ['Black pepper', 'Garlic powder', 'Onion powder', 'Paprika', 'Dried thyme']],
];
const SWEET = /\b(cakes?|cookies?|biscuits?|brownies?|muffins?|pancakes?|waffles?|crepes?|doughnuts?|puddings?|pies?, sweet|tarts?|halva|halwa|baklava|kheer|flan|custard|cheesecake|crumble|cobbler|porridge|oatmeal|french toast|cinnamon rolls?)\b/i;
const PLAIN = /\b(juice|smoothie|milkshake|tea|coffee|latte|water|lemonade|soda|ice cream|sorbet|gelato|yogh?urt|fruit salad|cereal|toast)\b/i;

/** Only for savoury cooked dishes, and only names the grocery list knows. */
export function usualSeasonings(name: string, source: Food['source'] = 'recipe'): string[] {
  const n = splitName(name).title;
  if (source !== 'recipe' && source !== 'custom') return [];
  if (PLAIN.test(n)) return [];
  const type = mealTypeOf(n), sweet = SWEET.test(n) || type === 'Desserts' || type === 'Drinks';
  const list = sweet ? (type === 'Drinks' ? [] : ['Ground cinnamon', 'Vanilla essence', 'Nutmeg']) : ['Salt', ...(BY_DISH.find(([re]) => re.test(n))?.[1] ?? BY_COUNTRY.find(([re]) => re.test(dishPlace(n)?.country ?? ''))?.[1] ?? ['Black pepper', 'Garlic', 'Mixed herbs', 'Paprika'])];
  return list.map((x) => listed(x)?.name).filter((x): x is string => !!x);
}

/** For several dishes: the ones most of them use first, without what's already there. */
export function seasoningsFor(dishes: string[], have: string[] = [], limit = 12): { name: string; dishes: string[] }[] {
  const got = new Set(have.map((h) => (listed(h)?.name ?? h).toLowerCase())), by = new Map<string, string[]>();
  for (const d of new Set(dishes)) for (const s of usualSeasonings(d)) if (!got.has(s.toLowerCase()) && !have.some((h) => h.toLowerCase().includes(s.toLowerCase()))) by.set(s, [...(by.get(s) ?? []), d]);
  return [...by].map(([name, ds]) => ({ name, dishes: ds })).sort((a, b) => b.dishes.length - a.dishes.length).slice(0, limit);
}
