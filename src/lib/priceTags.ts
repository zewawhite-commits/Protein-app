/**
 * Everyday groceries and the category shoppers' prices are recorded under, shared by the app and the server.
 * Only this category and the country are ever sent out, never what the person wrote on their list.
 */
export interface ShopPrice { amount: number; per: 'kg' | 'L' | 'each'; cur: string; count: number; low: number; high: number; from: string; to: string; /** Who published it, when it's an official national average rather than shoppers' records. */ official?: string; /** What the official figure is for: "a 2 kg bag of white rice". */ basis?: string }

/** Grocery names → Open Food Facts category. The first that fits wins, so particular foods come first. */
export const PRICE_TAGS: [RegExp, string][] = ([
  [/\b(tin(ned)?|can(ned)?|chopped|plum|peeled) tomato/, 'canned-tomatoes'], [/\btomato (paste|puree|concentrate)/, 'tomato-pastes'], [/\bcherry tomato/, 'cherry-tomatoes'], [/^tomato(es)?\b|\b(fresh|red|roma|vine) tomato/, 'tomatoes'],
  [/\bsweet potato/, 'sweet-potatoes-and-their-products'], [/^(new |white |baking |irish )?potato(es)?\b/, 'potatoes'], [/\bspring onion|\bscallion/, 'scallions'], [/^(red |yellow |white |brown )?onions?\b/, 'onions'],
  [/^garlic\b/, 'garlics'], [/^(fresh |root )?ginger\b/, 'ginger'], [/\b(bell|sweet|red|green|yellow) peppers?\b|^capsicum/, 'sweet-peppers'], [/^carrots?\b/, 'carrots'], [/^broccoli\b/, 'broccoli'], [/^(baby |fresh )?spinach\b/, 'spinachs'],
  [/^(white |green |red )?cabbages?\b/, 'cabbages'], [/^cucumbers?\b/, 'cucumbers'], [/^(iceberg )?lettuce/, 'lettuces'], [/\b(courgettes?|zucchini)\b/, 'zucchini'], [/\b(aubergines?|eggplants?|garden eggs?)\b/, 'aubergines'], [/^okra/, 'okras'],
  [/^green beans\b/, 'green-beans'], [/^(button |white |fresh )?mushrooms?\b/, 'mushrooms'], [/^avocados?\b/, 'avocados'], [/^bananas?\b/, 'bananas'], [/^(\w+ )?apples?\b/, 'apples'], [/^oranges?\b/, 'oranges'], [/^lemons?\b/, 'lemons'], [/^limes?\b/, 'limes'],
  [/^mango(es)?\b/, 'mangoes'], [/^pineapples?\b/, 'pineapples'], [/^strawberr/, 'strawberries'], [/^blueberr/, 'blueberries'], [/^grapes?\b/, 'grapes'],
  [/\bchicken breasts?\b/, 'chicken-breasts'], [/\bchicken (thighs?|legs?)\b/, 'chicken-thighs'], [/\b(minced?|ground) beef\b|\bbeef mince\b/, 'ground-beef-meats'], [/^salmon\b/, 'salmons'], [/\b(tin(ned)?|can(ned)?) tuna|^tuna\b/, 'canned-tunas'], [/^(shrimps?|prawns?)\b/, 'shrimps'],
  [/^(whole |free range |large |medium |chicken |hen )*eggs?\b/, 'chicken-eggs'], [/\bsemi skimmed milk|\b2 milk/, 'semi-skimmed-milks'], [/\bskimmed milk|\bfat free milk/, 'skimmed-milks'], [/\bcoconut milk/, 'coconut-milks-and-creams'], [/^(whole |fresh |cow )*milk\b/, 'whole-milks'],
  [/\bgreek yog/, 'greek-style-yogurts'], [/^(plain |natural )?yog/, 'yogurts'], [/\bcheddar/, 'cheddar-cheese'], [/\bmozzarella/, 'mozzarella'], [/\bpeanut butter|\bgroundnut paste/, 'peanut-butters'], [/^(un)?(salted )?butter\b/, 'butters'],
  [/\bbasmati/, 'basmati-rices'], [/\bjasmine rice/, 'jasmine-rice'], [/^(white |brown |long grain |parboiled |uncooked )*rice\b(?!.*(cake|noodle|flour|milk|vinegar))/, 'rices'], [/\bspaghetti/, 'spaghetti'], [/^(dry |dried |wholewheat |penne )*(pasta|penne|macaroni|fusilli)\b/, 'dry-pastas'],
  [/^(rolled |porridge |jumbo )?oats\b|^oatmeal/, 'rolled-oats'], [/^(plain |wheat |all purpose |white |wholemeal )*flour\b/, 'wheat-flours'], [/^(white |brown |wholemeal |whole wheat |wheat |multigrain |sliced |granary )*bread\b(?!.*crumb)/, 'breads'], [/^(white |brown |granulated |caster |cane )*sugar\b/, 'sugars'], [/^honey\b/, 'honeys'],
  [/\bolive oil/, 'olive-oils'], [/\bsunflower oil/, 'sunflower-oils'], [/\bpalm oil/, 'palm-oils'], [/\bvegetable oil/, 'vegetable-oils'], [/\bred lentils?/, 'red-lentils'], [/\blentils?\b/, 'lentils'], [/\bchick ?peas?\b|\bgarbanzo/, 'chickpeas'],
  [/^almonds?\b/, 'almonds'], [/^(peanuts?|groundnuts?)\b/, 'peanuts'], [/^cassava\b(?!.*flour)/, 'cassava-roots'],
] as [RegExp, string][]);
export const PRICE_TAG_SET = new Set(PRICE_TAGS.map(([, t]) => t));

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** A next word that makes it a different thing in the shop: butter beans, banana bread, almond milk. */
const OTHER = /^(beans?|bread|butter|cake|cheese|chicken|curry|flour|grass|leaves|milk|noodles?|oil|paste|plant|salad|sauce|seeds?|stew|syrup|water|yogh?urt|yolk|white|vinegar)\b/;
const fits = (re: RegExp, n: string) => { const m = re.exec(n); return !!m && !OTHER.test(n.slice(m.index + m[0].length).trim()); };
/** "Chicken, breast, raw" and "Rice, white, uncooked" read the way people say them. */
export function priceTag(name: string): string | null {
  const parts = name.split(',').map(plain).filter(Boolean);
  if (/\b(powder|dried|juice|sauce|crisps|chips|soup|pie|cake|jam|flavou?red)\b/.test(plain(name)) && !/\bdried pasta\b/.test(plain(name))) return null;
  for (const n of [plain(name), parts.length > 1 ? `${parts[1]} ${parts[0]}` : '', parts.length > 1 ? `${parts[0]} ${parts[1]}` : '', parts[0] ?? '']) {
    const hit = n && PRICE_TAGS.find(([re]) => fits(re, n));
    if (hit) return hit[1];
  }
  return null;
}
