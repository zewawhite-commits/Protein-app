/**
 * Extra nutrients tracked beyond the macros. Values are copied from the source tables
 * (USDA FoodData Central, UK CoFID, AFCD, Open Food Facts); missing stays null.
 * Daily values: US FDA reference daily values for adults (21 CFR 101.9), used only to show
 * "% of daily value" — they are general references, not personal targets.
 */
export const EXTRA_KEYS = [
  'sugar', 'satFat', 'cholesterol', 'sodium', 'potassium', 'calcium', 'iron',
  'magnesium', 'zinc', 'vitA', 'vitC', 'vitD', 'vitB12', 'folate', 'addedSugar',
  'vitE', 'vitK', 'thiamin', 'riboflavin', 'niacin', 'vitB6', 'phosphorus', 'monoFat', 'polyFat',
  // Added Dec 2026 (same order as extraFields in public/data/foods.json, see scripts/add-more-nutrients.py).
  'pantothenic', 'biotin', 'selenium', 'copper', 'manganese', 'iodine', 'transFat', 'omega3', 'omega6', 'starch',
] as const;

/**
 * Detailed nutrients. They live in their own file (public/data/nutrient-details.json, same order as its keys),
 * loaded when a screen needs them, and are read through lib/nutrientDetails.ts.
 */
export const AMINO_KEYS = [
  'histidine', 'isoleucine', 'leucine', 'lysine', 'methionine', 'phenylalanine', 'threonine', 'tryptophan', 'valine',
  'alanine', 'arginine', 'asparticAcid', 'cystine', 'glutamicAcid', 'glycine', 'proline', 'serine', 'tyrosine',
] as const;
export const DETAIL_KEYS = [
  'solubleFiber', 'insolubleFiber', 'glucose', 'fructose', 'sucrose', 'lactose', 'maltose', 'galactose', 'resistantStarch',
  'ala', 'epa', 'dha', 'dpa', 'linoleic', 'arachidonic',
  'retinol', 'betaCarotene', 'vitD2', 'vitD3', 'vitK2', 'folicAcid',
  'chloride', 'chromium', 'molybdenum', 'fluoride',
  ...AMINO_KEYS,
  'choline', 'betaine', 'alphaCarotene', 'cryptoxanthin', 'lycopene', 'lutein', 'phytosterols', 'caffeine', 'theobromine', 'oxalate', 'phytate', 'foodWater',
  'flavonoids', 'isoflavones', 'anthocyanins',
  'niacinEq', 'otherTocopherols', 'tocotrienols', 'hydroxyproline', 'sulphur', 'purines',
] as const;
export type DetailKey = (typeof DETAIL_KEYS)[number];
export type ExtraKey = (typeof EXTRA_KEYS)[number] | DetailKey;
/** Every nutrient beyond the macros: the everyday set first, then the detailed one. */
export const ALL_KEYS: readonly ExtraKey[] = [...EXTRA_KEYS, ...DETAIL_KEYS];
const DETAIL = new Set<string>(DETAIL_KEYS);
export const isDetail = (k: string): k is DetailKey => DETAIL.has(k);

export interface NutrientInfo {
  label: string;
  unit: 'g' | 'mg' | 'µg';
  /** FDA daily value (null = no DV, e.g. total sugars). */
  dv: number | null;
  /** For these, less is better (shown as a limit). */
  limit?: boolean;
  group: 'carbs' | 'fat' | 'minerals' | 'vitamins' | 'amino' | 'other';
  /** A few words on what it is, where the name alone could mislead. */
  note?: string;
}

export const NUTRIENTS: Record<ExtraKey, NutrientInfo> = {
  sugar: { label: 'Sugars', unit: 'g', dv: null, group: 'carbs' },
  satFat: { label: 'Saturated fat', unit: 'g', dv: 20, limit: true, group: 'fat' },
  cholesterol: { label: 'Cholesterol', note: 'From food, not your blood cholesterol (LDL or HDL)', unit: 'mg', dv: 300, limit: true, group: 'fat' },
  sodium: { label: 'Sodium', unit: 'mg', dv: 2300, limit: true, group: 'minerals' },
  potassium: { label: 'Potassium', unit: 'mg', dv: 4700, group: 'minerals' },
  calcium: { label: 'Calcium', unit: 'mg', dv: 1300, group: 'minerals' },
  iron: { label: 'Iron', unit: 'mg', dv: 18, group: 'minerals', note: 'The body takes in iron from meat and fish more easily than from plants. Vitamin C in the same meal helps.' },
  magnesium: { label: 'Magnesium', unit: 'mg', dv: 420, group: 'minerals' },
  zinc: { label: 'Zinc', unit: 'mg', dv: 11, group: 'minerals' },
  vitA: { label: 'Vitamin A', unit: 'µg', dv: 900, group: 'vitamins' },
  vitC: { label: 'Vitamin C', unit: 'mg', dv: 90, group: 'vitamins' },
  vitD: { label: 'Vitamin D', unit: 'µg', dv: 20, group: 'vitamins' },
  vitB12: { label: 'Vitamin B12', unit: 'µg', dv: 2.4, group: 'vitamins' },
  folate: { label: 'Folate (B9)', unit: 'µg', dv: 400, group: 'vitamins' },
  // FDA daily value for added sugars is 50 g. Only known for plain foods (none added), pack labels and your own foods.
  addedSugar: { label: 'Added sugar', unit: 'g', dv: 50, limit: true, group: 'carbs' },
  monoFat: { label: 'Monounsaturated fat', unit: 'g', dv: null, group: 'fat' },
  polyFat: { label: 'Polyunsaturated fat', unit: 'g', dv: null, group: 'fat' },
  phosphorus: { label: 'Phosphorus', unit: 'mg', dv: 1250, group: 'minerals' },
  vitE: { label: 'Vitamin E', unit: 'mg', dv: 15, group: 'vitamins' },
  vitK: { label: 'Vitamin K', note: 'Mostly K1, the form food tables measure', unit: 'µg', dv: 120, group: 'vitamins' },
  thiamin: { label: 'Thiamin (B1)', unit: 'mg', dv: 1.2, group: 'vitamins' },
  riboflavin: { label: 'Riboflavin (B2)', unit: 'mg', dv: 1.3, group: 'vitamins' },
  niacin: { label: 'Niacin (B3)', unit: 'mg', dv: 16, group: 'vitamins' },
  vitB6: { label: 'Vitamin B6', unit: 'mg', dv: 1.7, group: 'vitamins' },
  pantothenic: { label: 'Pantothenic acid (B5)', unit: 'mg', dv: 5, group: 'vitamins' },
  biotin: { label: 'Biotin (B7)', unit: 'µg', dv: 30, group: 'vitamins' },
  selenium: { label: 'Selenium', unit: 'µg', dv: 55, group: 'minerals' },
  copper: { label: 'Copper', unit: 'mg', dv: 0.9, group: 'minerals' },
  manganese: { label: 'Manganese', unit: 'mg', dv: 2.3, group: 'minerals' },
  iodine: { label: 'Iodine', unit: 'µg', dv: 150, group: 'minerals' },
  // No FDA daily value for these: amounts are shown, never a made-up percentage.
  transFat: { label: 'Trans fat', unit: 'g', dv: null, limit: true, group: 'fat' },
  omega3: { label: 'Omega-3', unit: 'g', dv: null, group: 'fat' },
  omega6: { label: 'Omega-6', unit: 'g', dv: null, group: 'fat' },
  starch: { label: 'Starch', unit: 'g', dv: null, group: 'carbs' },

  solubleFiber: { label: 'Soluble fibre', unit: 'g', dv: null, group: 'carbs' },
  insolubleFiber: { label: 'Insoluble fibre', unit: 'g', dv: null, group: 'carbs' },
  resistantStarch: { label: 'Resistant starch', unit: 'g', dv: null, group: 'carbs' },
  glucose: { label: 'Glucose', unit: 'g', dv: null, group: 'carbs' },
  fructose: { label: 'Fructose', unit: 'g', dv: null, group: 'carbs' },
  sucrose: { label: 'Sucrose', unit: 'g', dv: null, group: 'carbs' },
  lactose: { label: 'Lactose', unit: 'g', dv: null, group: 'carbs' },
  maltose: { label: 'Maltose', unit: 'g', dv: null, group: 'carbs' },
  galactose: { label: 'Galactose', unit: 'g', dv: null, group: 'carbs' },
  ala: { label: 'ALA (omega-3)', unit: 'g', dv: null, group: 'fat', note: 'From plants, like flax and walnuts' },
  epa: { label: 'EPA (omega-3)', unit: 'g', dv: null, group: 'fat', note: 'From fish and seafood' },
  dha: { label: 'DHA (omega-3)', unit: 'g', dv: null, group: 'fat', note: 'From fish and seafood' },
  dpa: { label: 'DPA (omega-3)', unit: 'g', dv: null, group: 'fat' },
  linoleic: { label: 'Linoleic acid (omega-6)', unit: 'g', dv: null, group: 'fat' },
  arachidonic: { label: 'Arachidonic acid (omega-6)', unit: 'g', dv: null, group: 'fat' },
  retinol: { label: 'Vitamin A as retinol', unit: 'µg', dv: null, group: 'vitamins', note: 'The animal form, already part of vitamin A' },
  betaCarotene: { label: 'Beta-carotene', unit: 'µg', dv: null, group: 'vitamins', note: 'The plant form, turned into vitamin A' },
  vitD2: { label: 'Vitamin D2', unit: 'µg', dv: null, group: 'vitamins' },
  vitD3: { label: 'Vitamin D3', unit: 'µg', dv: null, group: 'vitamins' },
  vitK2: { label: 'Vitamin K2 (MK-4)', unit: 'µg', dv: null, group: 'vitamins', note: 'The only K2 form food tables measure' },
  folicAcid: { label: 'Folic acid', unit: 'µg', dv: null, group: 'vitamins', note: 'The added form, already part of folate' },
  niacinEq: { label: 'Niacin equivalents', unit: 'mg', dv: null, group: 'vitamins', note: 'Niacin plus what your body makes from tryptophan. Worked out, not measured' },
  otherTocopherols: { label: 'Other tocopherols', unit: 'mg', dv: null, group: 'vitamins', note: 'Beta, gamma and delta vitamin E. Not counted in vitamin E' },
  tocotrienols: { label: 'Tocotrienols', unit: 'mg', dv: null, group: 'vitamins', note: 'Vitamin E relatives, mostly in grains and palm oil' },
  sulphur: { label: 'Sulphur', unit: 'mg', dv: null, group: 'minerals' },
  chloride: { label: 'Chloride', unit: 'mg', dv: 2300, group: 'minerals' },
  chromium: { label: 'Chromium', unit: 'µg', dv: 35, group: 'minerals' },
  molybdenum: { label: 'Molybdenum', unit: 'µg', dv: 45, group: 'minerals' },
  fluoride: { label: 'Fluoride', unit: 'µg', dv: null, group: 'minerals', note: 'Food only. Tap water isn’t counted' },
  histidine: { label: 'Histidine', unit: 'mg', dv: null, group: 'amino' },
  isoleucine: { label: 'Isoleucine', unit: 'mg', dv: null, group: 'amino' },
  leucine: { label: 'Leucine', unit: 'mg', dv: null, group: 'amino' },
  lysine: { label: 'Lysine', unit: 'mg', dv: null, group: 'amino' },
  methionine: { label: 'Methionine', unit: 'mg', dv: null, group: 'amino' },
  phenylalanine: { label: 'Phenylalanine', unit: 'mg', dv: null, group: 'amino' },
  threonine: { label: 'Threonine', unit: 'mg', dv: null, group: 'amino' },
  tryptophan: { label: 'Tryptophan', unit: 'mg', dv: null, group: 'amino' },
  valine: { label: 'Valine', unit: 'mg', dv: null, group: 'amino' },
  alanine: { label: 'Alanine', unit: 'mg', dv: null, group: 'amino' },
  arginine: { label: 'Arginine', unit: 'mg', dv: null, group: 'amino' },
  asparticAcid: { label: 'Aspartic acid', unit: 'mg', dv: null, group: 'amino' },
  cystine: { label: 'Cysteine', unit: 'mg', dv: null, group: 'amino', note: 'Measured as cystine' },
  glutamicAcid: { label: 'Glutamic acid', unit: 'mg', dv: null, group: 'amino' },
  glycine: { label: 'Glycine', unit: 'mg', dv: null, group: 'amino' },
  proline: { label: 'Proline', unit: 'mg', dv: null, group: 'amino' },
  serine: { label: 'Serine', unit: 'mg', dv: null, group: 'amino' },
  tyrosine: { label: 'Tyrosine', unit: 'mg', dv: null, group: 'amino' },
  hydroxyproline: { label: 'Hydroxyproline', unit: 'mg', dv: null, group: 'amino', note: 'From collagen, in meat and fish' },
  choline: { label: 'Choline', unit: 'mg', dv: 550, group: 'other' },
  betaine: { label: 'Betaine', unit: 'mg', dv: null, group: 'other' },
  lutein: { label: 'Lutein + zeaxanthin', unit: 'µg', dv: null, group: 'other', note: 'Food tables measure the two together' },
  lycopene: { label: 'Lycopene', unit: 'µg', dv: null, group: 'other' },
  alphaCarotene: { label: 'Alpha-carotene', unit: 'µg', dv: null, group: 'other' },
  cryptoxanthin: { label: 'Beta-cryptoxanthin', unit: 'µg', dv: null, group: 'other' },
  flavonoids: { label: 'Flavonoids', unit: 'mg', dv: null, group: 'other', note: 'Plant compounds in tea, berries, citrus and onions. 29 kinds added together' },
  anthocyanins: { label: 'Anthocyanins', unit: 'mg', dv: null, group: 'other', note: 'The red and blue colours in berries. Part of flavonoids' },
  isoflavones: { label: 'Isoflavones', unit: 'mg', dv: null, group: 'other', note: 'Mostly from soy. Part of flavonoids' },
  phytosterols: { label: 'Plant sterols', unit: 'mg', dv: null, group: 'other' },
  caffeine: { label: 'Caffeine', unit: 'mg', dv: null, limit: true, group: 'other' },
  theobromine: { label: 'Theobromine', unit: 'mg', dv: null, group: 'other' },
  oxalate: { label: 'Oxalates', unit: 'mg', dv: null, group: 'other' },
  phytate: { label: 'Phytates', unit: 'mg', dv: null, group: 'other' },
  purines: { label: 'Purines', unit: 'mg', dv: null, group: 'other', note: 'The body turns these into uric acid. Measured for a few hundred foods, mostly raw' },
  foodWater: { label: 'Water in food', unit: 'g', dv: null, group: 'other', note: 'Separate from the water you log' },
};

/** Asked for, but no official food table we can use measures them, so the app doesn't show a number for them. */
export const NOT_MEASURED = ['Creatine', 'Taurine', 'Total polyphenols', 'Prebiotics', 'Phytates'] as const;
/** Kept so an old choice or a person's own food still reads, but not offered: no table we may use has figures for it. */
export const NO_FIGURES = new Set<string>(['phytate']);

/**
 * Added sugar, when it can honestly be known without a label: plain, single-ingredient foods
 * (fresh fruit, vegetables, plain meat, fish, eggs, beans, grains, milk, oils) have none added,
 * and a food with no sugar at all has no added sugar. Anything else stays unknown (null).
 */
const PLAIN = /^(fruits and fruit juices|fruit \(uk\)|fruits and their products|apples|bananas|grapes|melons|pears|pineapple|strawberries|blueberries|citrus fruits|mango and papaya|peaches|other fruits|vegetables|other dark green|other red and orange|other starchy|onions|tomatoes|spinach|string beans|broccoli|cabbage|carrots|corn$|lettuce|white potatoes, baked or boiled|starchy roots|poultry products|chicken, whole pieces|turkey, duck|beef products|beef, excludes|ground beef|pork$|pork products|lamb|liver and organ|meat, poultry and their products|finfish|fish$|fish and its products|shellfish$|eggs and omelets|eggs and their products|legumes|beans, peas, legumes$|nut and seed|nuts and seeds|nuts, seeds|cereal grains|cereals and their products|rice$|pasta, noodles, cooked grains|oatmeal|fats and oils|salad dressings and vegetable oils|butter and animal fats|spices|herbs and spices|milk, (whole|reduced fat|lowfat|nonfat)$|milk and its products|yogurt, (regular|greek)$|cheese$|tap water|bottled water|coffee$|tea$)/i;
const SWEETENED = /sweeten|sugar|syrup|candied|honey|glaze|\bjam\b|jelly|chocolate|flavou?red|vanilla|with fruit|juice drink|nectar|cocktail|cured|cereal|dessert|\bpie\b|cake|cookie|sauce|ketchup|marinade|breaded|condensed|dried fruit|\bcanned\b.*\bin (heavy|light)\b|pickle|\bsweet\b(?!\s*(potato|corn|pepper))/i;
export function knownAddedSugar(name: string, category: string | undefined, sugar: number | null | undefined, given?: number | null): number | null {
  if (given != null) return given;
  if (sugar === 0) return 0;
  if (category && PLAIN.test(category) && !SWEETENED.test(name)) return 0;
  return null;
}
