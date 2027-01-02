/**
 * Dish profiles for "Build your plate": what usually comes on the plate, and a starting amount for each part.
 *
 * Every part points at a food record, so the nutrition is always that record's own numbers. Amounts are
 * either the dish's stored recipe amounts ("recipe") or a typical serving ("typical", shown to the person as
 * a starting guess to check). These profiles are shared and read-only: a person's changes live on their own
 * plate and never come back here.
 *
 * To add a dish: only list parts people really serve with it, and give each one a record that exists in
 * public/data/foods.json (checked by plates.test.ts).
 */
export interface PlatePart {
  foodId: string;
  /** Everyday name, used on the plate and in the diary. */
  name: string;
  /** Amount on a regular plate. */
  grams: number;
  /** The measure to show first: a label from the food's own measures, or "g". */
  unit: string;
}
export interface PlateProfile {
  /** The dish record that opens this plate. */
  dish: string;
  name: string;
  /** Short label when a dish has several versions. */
  version: string;
  /** Versions of the same dish share this. */
  family: string;
  basis: 'typical' | 'recipe';
  /** Plate sizes, from the dish record's own small / medium / large plate weights. */
  sizes?: { small: number; regular: number; large: number };
  parts: PlatePart[];
  /** Usual sides that aren't on the plate by default: one tap adds them. */
  sides: PlatePart[];
  /** Meats and fish offered with it, most usual first (left out: the everyday list; false: the dish has its own). */
  meats?: MeatKind[] | false;
  /** How its meat is usually cooked, tried first when another meat is chosen. */
  way?: string;
}

export type MeatKind = 'chicken' | 'beef' | 'fish' | 'goat' | 'lamb' | 'prawns' | 'pork' | 'tofu' | 'beans';
export interface MeatChoice { kind: MeatKind; label: string; ways: { way: string; part: PlatePart }[] }
const w = (way: string, foodId: string, name: string, grams: number, unit = 'g') => ({ way, part: { foodId, name, grams, unit } });
/** "Which meat or fish?" on any plate: one normal piece of each, cooked the usual ways. */
export const MEATS: MeatChoice[] = [
  { kind: 'chicken', label: 'Chicken', ways: [w('Grilled', 'usda:2706039', 'Grilled chicken thigh', 80, '1 medium thigh'), w('Fried', 'usda:2706018', 'Fried chicken drumstick', 85, '1 medium drumstick'), w('Stewed', 'usda:2706037', 'Stewed chicken thigh', 90, '1 medium thigh'), w('Roast', 'usda:2706029', 'Roast chicken thigh', 80, '1 medium thigh')] },
  { kind: 'beef', label: 'Beef', ways: [w('Grilled', 'usda:171228', 'Grilled beef steak', 85), w('Stewed', 'usda:171203', 'Stewed beef', 85), w('Roast', 'usda:2705847', 'Roast beef', 90, '1 thick slice'), w('Minced', 'usda:2705854', 'Minced beef', 85)] },
  { kind: 'fish', label: 'Fish', ways: [w('Grilled', 'usda:2706320', 'Grilled tilapia', 90, '1 small/regular fillet'), w('Fried', 'usda:2706322', 'Fried tilapia', 90, '1 small/regular fillet'), w('Steamed', 'usda:2706323', 'Steamed tilapia', 90, '1 small/regular fillet'), w('Salmon', 'usda:2706287', 'Grilled salmon', 140, '1 small/regular fillet')] },
  { kind: 'goat', label: 'Goat', ways: [w('Grilled', 'afcd:F004238', 'Grilled goat', 85), w('Stewed', 'afcd:F004239', 'Stewed goat', 85)] },
  { kind: 'lamb', label: 'Lamb', ways: [w('Grilled', 'usda:2705906', 'Lamb chop', 90, '1 chop, any size'), w('Stewed', 'cofid:18-187', 'Stewed lamb', 85), w('Roast', 'cofid:18-480', 'Roast lamb', 85)] },
  { kind: 'prawns', label: 'Prawns', ways: [w('Grilled', 'usda:2706362', 'Grilled prawns (shrimp)', 80, '1 prawn'), w('Fried', 'usda:2706364', 'Fried prawns (shrimp)', 80, '1 prawn')] },
  { kind: 'pork', label: 'Pork', ways: [w('Grilled', 'usda:2705867', 'Pork chop', 120), w('Roast', 'usda:2705882', 'Roast pork', 90, '1 thick slice'), w('Pulled', 'usda:2705864', 'Pulled pork (carnitas)', 85)] },
  { kind: 'tofu', label: 'Tofu', ways: [w('Plain', 'usda:172448', 'Tofu', 91), w('Fried', 'usda:172451', 'Fried tofu', 91)] },
  { kind: 'beans', label: 'Beans', ways: [w('Boiled', 'usda:173759', 'Black-eyed beans', 85)] },
];
/** Offered on any savoury plate. Pork only where the dish is usually served with it. */
export const EVERYDAY_MEATS: MeatKind[] = ['chicken', 'beef', 'fish', 'goat', 'lamb', 'prawns', 'tofu'];
/** Cooked dishes that are a plate's meat, so choosing another meat takes their place. */
export const MEAT_DISHES: Record<string, MeatKind> = { 'recipe:r095': 'beef', 'recipe:r054': 'chicken', 'recipe:r259': 'beef' };
const meat = (kind: MeatKind, way: string, grams?: number): PlatePart => { const x = MEATS.find((m) => m.kind === kind)!.ways.find((y) => y.way === way)!.part; return grams ? { ...x, grams } : x; };

const WAAKYE = (grams: number): PlatePart => ({ foodId: 'recipe:r013', name: 'Waakye', grams, unit: '1 cooking spoon' });
const SPAGHETTI: PlatePart = { foodId: 'usda:169737', name: 'Spaghetti', grams: 62, unit: '1 cup spaghetti not packed' };
/** Boiled cow skin, as sold with waakye. */
const WELE: PlatePart = { foodId: 'ngfct:08_01_02', name: 'Cow skin (wele)', grams: 30, unit: 'g' };
const GARI: PlatePart = { foodId: 'cofid:11-899', name: 'Gari', grams: 20, unit: '1 tbsp' };
const SHITO = (grams: number): PlatePart => ({ foodId: 'recipe:r041', name: 'Shito', grams, unit: '1 tbsp' });
const STEW: PlatePart = { foodId: 'recipe:r030', name: 'Tomato stew', grams: 75, unit: '1 cooking spoon' };
const SALAD: PlatePart = { foodId: 'usda:2709822', name: 'Salad', grams: 73, unit: '1 cup' };
const AVOCADO: PlatePart = { foodId: 'usda:2709223', name: 'Avocado', grams: 75, unit: '1 fruit' };
const EGG: PlatePart = { foodId: 'usda:173424', name: 'Boiled egg', grams: 50, unit: '1 large' };
const PLANTAIN: PlatePart = { foodId: 'usda:2709559', name: 'Fried plantain', grams: 75, unit: 'g' };

const x = (foodId: string, name: string, grams: number, unit = 'g'): PlatePart => ({ foodId, name, grams, unit });
const RICE = (grams: number): PlatePart => x('usda:2708408', 'Rice', grams, '1 cup cooked');
const BLACK_BEANS = (grams: number) => x('usda:173735', 'Black beans', grams, '1 cup');
const FRIED_EGG = x('usda:173423', 'Fried egg', 46, '1 large');
const FRIES = x('usda:2709456', 'Fries', 111, '1 medium portion');
const COLESLAW = x('usda:2709815', 'Coleslaw', 100, '1 side plate');
const TOMATO = x('cofid:13-518', 'Grilled tomato', 80);
const CUCUMBER = x('usda:2709784', 'Cucumber', 40, '1 piece/slice');
const GRAVY = x('usda:2707149', 'Gravy', 60, '1 tbsp');
const CABBAGE = x('usda:2709891', 'Cabbage', 77.5, '1 cup');
const PICKLED = x('usda:2710101', 'Pickled vegetables', 40, '1 cup');
const TORTILLAS = x('usda:2707823', 'Corn tortillas', 56, '1 medium');
const CORN = x('usda:2709910', 'Sweetcorn', 82.5, '1 cup');
const CORN_COB = x('usda:2709910', 'Corn on the cob', 105, '1 regular ear');
const PITA = x('usda:2707616', 'Pita bread (wheat)', 57, '1 medium pita');
const HUMMUS = x('usda:2707402', 'Hummus', 60, '1 tablespoon');
const TZATZIKI = x('cofid:12-547', 'Tzatziki', 45, '1 tbsp');
const MASH = x('recipe:r2532', 'Mashed potatoes', 200, '1 portion');
const KACHUMBARI = x('recipe:r1015', 'Kachumbari (tomato and onion salad)', 77, '1 serving');
const VEG = x('cofid:15-364', 'Stir-fried vegetables', 80, '1 portion');
const SIZES = { small: 0.7, regular: 1, large: 1.35 };
const typical = { basis: 'typical', sizes: SIZES, version: 'Usual plate' } as const;

export const PLATES: PlateProfile[] = [
  // Nobody's seafood boil is the same: the plate opens with the usual things on it, every one of them can go, and the sauce is its own part.
  { basis: 'typical', dish: 'recipe:r198', family: 'seafood-boil', name: 'Seafood boil', version: 'Usual plate', sizes: SIZES, meats: false,
    parts: [x('usda:175180', 'Shrimp, peeled', 120), x('usda:2706344', 'Crab meat', 90), CORN_COB, x('usda:2709388', 'Boiled potatoes', 150), x('usda:172954', 'Smoked pork and beef sausage', 75), x('recipe:r14722', 'Garlic butter sauce', 30, '1 tablespoon')],
    sides: [EGG, x('usda:172008', 'Snow crab meat', 90), x('usda:174202', 'King crab meat', 90), x('usda:2706349', 'Lobster tail', 100, '1 tail'), x('usda:2706348', 'Crawfish tail meat', 60), x('usda:2706350', 'Mussels', 90, '1 mussel'), x('usda:2706342', 'Clams', 90, '1 clam'), x('afcd:F008825', 'Squid', 85), x('usda:2706358', 'Scallops', 75, '1 scallop'),
      x('usda:2709645', 'Broccoli', 80), x('usda:2709937', 'Mushrooms', 65, '1 whole'), x('usda:2709944', 'Okra', 50, '1 pod'), x('usda:170001', 'Onions', 64), x('usda:2709702', 'Sweet potato', 150, '1 medium'), RICE(158),
      x('recipe:r14723', 'Cajun butter sauce', 30, '1 tablespoon'), x('usda:2710170', 'Lemon butter sauce', 32, '1 tablespoon'), x('recipe:r14724', 'Spicy garlic butter sauce', 30, '1 tablespoon'), x('recipe:r14725', 'Garlic chilli oil sauce', 30, '1 tablespoon'), x('recipe:r6166', 'Seafood seasoning', 5, '1 teaspoon')] },
  // The two grills open with the amounts of their own stored recipe, under the names people order them by.
  { basis: 'recipe', dish: 'recipe:r14304', family: 'turkish-grill', name: 'Turkish mixed grill', version: 'Turkish mixed grill', meats: false,
    parts: [x('usda:171477', 'Chicken shish', 80), x('usda:172544', 'Adana kebab (minced lamb)', 90), x('cofid:18-149', 'Lamb chops', 70), x('usda:169457', 'Grilled beef', 70), x('usda:170287', 'Bulgur', 150), x('usda:170110', 'Red peppers', 40), x('cofid:13-518', 'Grilled tomato', 50), x('usda:172454', 'Hummus', 40), x('usda:174915', 'Pita bread (wheat)', 50), x('usda:2710169', 'Garlic sauce', 20)],
    sides: [RICE(158), FRIES, CUCUMBER, x('usda:171284', 'Yogurt', 60), x('usda:170000', 'Onions', 30)] },
  { basis: 'recipe', dish: 'recipe:r14305', family: 'lebanese-grill', name: 'Lebanese mixed grill', version: 'Lebanese mixed grill', meats: false,
    parts: [x('usda:171477', 'Chicken shish', 90), x('usda:172544', 'Kofta (minced lamb)', 90), x('cofid:18-131', 'Lamb pieces', 70), x('usda:172454', 'Hummus', 50), x('usda:169247', 'Lettuce', 40), x('usda:170457', 'Tomatoes', 40), x('usda:168409', 'Cucumber', 30), x('usda:174915', 'Pita bread (wheat)', 60), x('usda:2710169', 'Garlic sauce', 20)],
    sides: [RICE(158), FRIES, CABBAGE, x('usda:170000', 'Onions', 30)] },
  { ...typical, dish: 'recipe:r299', family: 'burrito-bowl', name: 'Burrito bowl', way: 'Grilled', meats: ['chicken', 'beef', 'pork', 'fish', 'prawns', 'tofu'],
    parts: [RICE(158), BLACK_BEANS(86), meat('chicken', 'Grilled'), x('usda:2709736', 'Salsa', 64, '1 tablespoon'), x('usda:2709307', 'Guacamole', 45, '1 tablespoon')],
    sides: [CORN, x('usda:2705741', 'Grated cheese', 30), x('usda:2705614', 'Sour cream', 30, '1 tablespoon'), SALAD, TORTILLAS] },
  { ...typical, dish: 'recipe:r295', family: 'rice-and-peas', name: 'Caribbean rice and peas plate', way: 'Stewed', meats: ['chicken', 'goat', 'beef', 'fish', 'prawns', 'pork', 'tofu'],
    parts: [x('recipe:r014', 'Rice and peas', 300, '1 cup'), meat('chicken', 'Stewed'), CABBAGE, PLANTAIN],
    sides: [COLESLAW, x('usda:2708811', 'Macaroni and cheese', 115, '1 cup'), SALAD, GRAVY] },
  {
    dish: 'recipe:r013', family: 'waakye', name: 'Waakye plate', version: 'With spaghetti, gari and shito', basis: 'typical',
    sizes: { small: 200 / 300, regular: 1, large: 400 / 300 },
    parts: [WAAKYE(300), SPAGHETTI, GARI, SHITO(15)],
    sides: [EGG, WELE, STEW, SALAD, AVOCADO, PLANTAIN],
  },
  {
    // The stored recipe for "Waakye with egg and fish": 350 g waakye, 1 egg, 100 g fish, 20 g shito.
    dish: 'recipe:r284', family: 'waakye', name: 'Waakye with egg and fish', version: 'With egg and fish', basis: 'recipe',
    sizes: { small: 300 / 450, regular: 1, large: 600 / 450 },
    parts: [WAAKYE(350), EGG, { foodId: 'usda:175177', name: 'Fish (tilapia)', grams: 100, unit: 'g' }, SHITO(20)],
    sides: [SPAGHETTI, GARI, WELE, STEW, SALAD, AVOCADO, PLANTAIN],
  },
  { ...typical, dish: 'recipe:r291', family: 'shawarma', name: 'Shawarma rice plate', way: 'Grilled', meats: ['chicken', 'beef', 'lamb', 'fish', 'tofu'],
    parts: [x('usda:2709077', 'Rice pilaf', 206, '1 cup'), meat('chicken', 'Grilled', 120), HUMMUS, SALAD, x('usda:2710097', 'Pickles', 40, '1 spear'), x('usda:2710169', 'Garlic sauce', 16, '1 tablespoon')],
    sides: [PITA, FRIES, x('usda:2709131', 'Tabbouleh (bulgur wheat)', 100, '1 side plate'), x('recipe:r063', 'Fattoush', 100, '1 side plate'), x('usda:2707587', 'Tahini (sesame)', 15, '1 tablespoon')] },
  { ...typical, dish: 'recipe:r330', family: 'thali', name: 'Indian thali', way: 'Stewed', meats: ['chicken', 'lamb', 'goat', 'fish', 'prawns', 'tofu'],
    parts: [RICE(158), x('recipe:r027', 'Dal', 150, '1 cup'), x('recipe:r219', 'Aloo gobi', 120), x('usda:171844', 'Chapati (wheat)', 68, '1 piece'), x('cofid:17-832', 'Raita (yogurt)', 60)],
    sides: [x('recipe:r326', 'Palak paneer', 125, '1 medium bowl'), x('recipe:r067', 'Chana masala', 150, '1 bowl'), x('usda:2707613', 'Naan (wheat)', 88, '1 piece (1/4 of 10" dia)'), x('cofid:11-998', 'Papadum', 15), x('usda:2709309', 'Chutney', 16, '1 tablespoon')] },
  { ...typical, dish: 'recipe:r113', family: 'sunday-roast', name: 'Sunday roast', way: 'Roast', meats: ['beef', 'chicken', 'lamb', 'pork', 'tofu'],
    parts: [meat('beef', 'Roast'), x('recipe:r2531', 'Roast potatoes', 200, '1 portion'), x('usda:2709664', 'Carrots', 80), x('usda:2709645', 'Broccoli', 80), x('cofid:11-1146', 'Yorkshire pudding (wheat, egg, milk)', 50, '1 piece'), GRAVY],
    sides: [x('usda:170420', 'Peas', 75, '1 serving spoon'), CABBAGE, MASH] },
  { ...typical, dish: 'recipe:r640', family: 'japanese-set', name: 'Japanese set meal', way: 'Grilled', meats: ['chicken', 'fish', 'beef', 'pork', 'prawns', 'tofu'],
    parts: [RICE(158), { ...x('usda:2706042', 'Chicken thigh, grilled with sauce', 100, '1 medium thigh') }, x('recipe:r092', 'Miso soup', 250, '1 bowl'), VEG],
    sides: [x('recipe:r1299', 'Tamagoyaki (rolled omelette)', 56.5, '1 serving'), PICKLED, CUCUMBER] },
  { ...typical, dish: 'recipe:r8791', family: 'korean', name: 'Korean plate with bulgogi', way: 'Grilled', meats: ['beef', 'chicken', 'pork', 'fish', 'prawns', 'tofu'],
    parts: [RICE(158), x('recipe:r095', 'Bulgogi', 150, '1 serving'), x('usda:2710077', 'Kimchi', 75, '1 cup'), x('usda:2709871', 'Bean sprouts', 57.5, '1 cup')],
    sides: [x('usda:2709618', 'Spinach', 80), FRIED_EGG, PICKLED, CUCUMBER] },
  { ...typical, dish: 'recipe:r1563', family: 'casado', name: 'Costa Rican casado', way: 'Grilled', meats: ['chicken', 'beef', 'fish', 'pork', 'tofu'],
    parts: [RICE(158), BLACK_BEANS(86), meat('chicken', 'Grilled'), PLANTAIN, SALAD],
    sides: [FRIED_EGG, TORTILLAS, AVOCADO, x('recipe:r130', 'Gallo pinto', 180, '1 cup')] },
  { ...typical, dish: 'recipe:r771', family: 'gyros', name: 'Greek gyros plate', way: 'Grilled', meats: ['chicken', 'pork', 'lamb', 'beef', 'fish', 'prawns', 'tofu'],
    parts: [meat('chicken', 'Grilled', 120), PITA, FRIES, TZATZIKI, SALAD],
    sides: [x('usda:2705714', 'Feta', 38, '1 wedge (1.33 oz)'), x('usda:2710090', 'Olives', 25, '1 olive'), x('usda:2709077', 'Rice pilaf', 206, '1 cup')] },
  { ...typical, dish: 'recipe:r1030', family: 'couscous', name: 'Moroccan couscous plate', way: 'Stewed', meats: ['lamb', 'chicken', 'beef', 'goat', 'fish', 'tofu'],
    parts: [x('usda:169700', 'Couscous (wheat)', 200, '1 small plate'), meat('lamb', 'Stewed'), x('recipe:r1028', 'Vegetable tagine', 176, '1 serving')],
    sides: [x('usda:2707414', 'Chickpeas', 75, '1 serving spoon'), SALAD, x('usda:2710090', 'Olives', 25, '1 olive')] },
  { ...typical, dish: 'recipe:r12599', family: 'injera', name: 'Ethiopian injera platter', way: 'Stewed', meats: ['chicken', 'beef', 'lamb', 'goat', 'fish', 'tofu'],
    parts: [x('usda:2707796', 'Injera (can contain wheat)', 127, '1 injera (12" dia)'), x('recipe:r054', 'Doro wat (chicken and egg)', 150, '1 serving'), x('recipe:r216', 'Misir wat', 100), x('recipe:r1017', 'Gomen (greens)', 97.5, '1 serving')],
    sides: [EGG, SALAD, KACHUMBARI] },
  { ...typical, dish: 'recipe:r8119', family: 'ugali', name: 'Ugali and sukuma wiki plate', way: 'Stewed',
    parts: [x('recipe:r018', 'Ugali', 250, '1 serving'), x('recipe:r019', 'Sukuma wiki (greens)', 150, '1 serving'), meat('beef', 'Stewed')],
    sides: [KACHUMBARI, AVOCADO, EGG, CABBAGE] },
  { ...typical, dish: 'recipe:r260', family: 'cuban', name: 'Cuban plate', way: 'Stewed', meats: ['beef', 'chicken', 'pork', 'fish', 'prawns', 'tofu'],
    parts: [x('recipe:r260', 'Moros y cristianos (rice and beans)', 200), x('recipe:r259', 'Ropa vieja (beef)', 150), PLANTAIN, SALAD],
    sides: [x('cofid:13-210', 'Boiled cassava (yuca)', 100, '1 chunk'), AVOCADO, FRIED_EGG] },
  { ...typical, dish: 'recipe:r11106', family: 'feijoada', name: 'Feijoada plate', meats: false,
    parts: [x('recipe:r105', 'Feijoada (black beans and pork)', 300, '1 bowl'), RICE(158), x('usda:2709582', 'Collard greens', 67.5, '1 cup'), x('recipe:r13961', 'Farofa (toasted cassava flour)', 38.5, '1 portion'), x('usda:2709171', 'Orange', 77, '1 fruit')],
    sides: [SALAD, FRIED_EGG] },
  { ...typical, dish: 'recipe:r021', family: 'full-english', name: 'Full English breakfast', meats: false,
    parts: [x('usda:174578', 'Pork sausage', 46, '1 link'), x('usda:167914', 'Bacon', 25, '1 rasher'), FRIED_EGG, x('usda:2707390', 'Baked beans', 130, '1 cup'), x('usda:2707599', 'White toast (wheat)', 50, '1 medium or regular slice'), TOMATO, x('cofid:13-546', 'Fried mushrooms', 80, '1 portion')],
    sides: [x('cofid:19-114', 'Black pudding', 40), FRIES] },
  { ...typical, dish: 'recipe:r899', family: 'southern', name: 'Southern US dinner plate', way: 'Fried', meats: ['chicken', 'fish', 'pork', 'beef', 'prawns', 'tofu'],
    parts: [meat('chicken', 'Fried'), x('usda:2708811', 'Macaroni and cheese', 115, '1 cup'), x('usda:2709582', 'Collard greens', 67.5, '1 cup'), x('recipe:r1853', 'Cornbread', 81.5, '1 slice')],
    sides: [COLESLAW, MASH, GRAVY, x('usda:2707390', 'Baked beans', 130, '1 cup'), x('recipe:r2536', 'Corn on the cob', 160, '1 cob'), FRIES] },
  { ...typical, dish: 'recipe:r2010', family: 'braai', name: 'South African braai plate', way: 'Grilled', meats: ['beef', 'lamb', 'chicken', 'fish', 'pork', 'tofu'],
    parts: [meat('beef', 'Grilled', 150), x('recipe:r018', 'Pap (maize)', 250, '1 serving'), x('recipe:r047', 'Chakalaka', 150, '1 serving')],
    sides: [COLESLAW, SALAD, x('recipe:r2536', 'Corn on the cob', 160, '1 cob')] },
  { ...typical, dish: 'recipe:r8826', family: 'thai', name: 'Thai sticky rice plate', way: 'Grilled', meats: ['chicken', 'pork', 'beef', 'fish', 'prawns', 'tofu'],
    parts: [x('usda:2708422', 'Sticky rice', 174, '1 cup cooked'), meat('chicken', 'Grilled', 120), x('recipe:r082', 'Som tam (papaya salad)', 100, '1 plate')],
    sides: [CUCUMBER, VEG, x('usda:2707546', 'Peanut sauce', 32, '1 tablespoon'), FRIED_EGG] },
  { ...typical, dish: 'recipe:r2418', family: 'stir-fry', name: 'Chinese rice and stir-fry plate', way: 'Grilled', meats: ['beef', 'chicken', 'pork', 'prawns', 'fish', 'tofu'],
    parts: [RICE(237), meat('beef', 'Grilled'), { ...VEG, grams: 160 }],
    sides: [FRIED_EGG, x('usda:2709871', 'Bean sprouts', 57.5, '1 cup'), PICKLED] },
  { ...typical, dish: 'recipe:r13780', family: 'silog', name: 'Filipino silog', way: 'Grilled', meats: ['beef', 'pork', 'chicken', 'fish', 'tofu'],
    parts: [x('usda:2708404', 'Rice cooked in oil', 163, '1 cup cooked'), FRIED_EGG, meat('beef', 'Grilled')],
    sides: [TOMATO, CUCUMBER, PICKLED] },
  { ...typical, dish: 'recipe:r245', family: 'chelo', name: 'Persian kebab and rice', way: 'Grilled', meats: ['lamb', 'beef', 'chicken', 'fish', 'tofu'],
    parts: [RICE(237), meat('lamb', 'Grilled'), TOMATO],
    sides: [x('cofid:17-832', 'Raita (yogurt)', 60), SALAD, x('usda:2707613', 'Naan (wheat)', 88, '1 piece (1/4 of 10" dia)')] },
  { ...typical, dish: 'recipe:r854', family: 'german', name: 'German sausage and potatoes', meats: false,
    parts: [x('usda:173877', 'Kielbasa sausage', 100), x('usda:2709541', 'German potato salad', 175, '1 cup'), x('usda:2709982', 'Sauerkraut', 70, '1 cup')],
    sides: [MASH, CABBAGE, GRAVY] },
  { ...typical, dish: 'recipe:r1904', family: 'hawaiian', name: 'Hawaiian plate lunch', way: 'Grilled', meats: ['chicken', 'pork', 'beef', 'fish', 'prawns', 'tofu'],
    parts: [RICE(237), { ...x('usda:2706042', 'Chicken thigh, grilled with sauce', 100, '1 medium thigh') }, x('usda:2708932', 'Macaroni salad (wheat, egg)', 100, '1 side plate')],
    sides: [CABBAGE, SALAD, FRIED_EGG] },
  { ...typical, dish: 'recipe:r12573', family: 'falafel', name: 'Falafel plate', way: 'Grilled', meats: ['chicken', 'lamb', 'beef', 'fish', 'tofu'],
    parts: [x('usda:2707408', 'Falafel', 85, '1 patty'), HUMMUS, SALAD, PITA],
    sides: [x('usda:2709131', 'Tabbouleh (bulgur wheat)', 100, '1 side plate'), x('usda:2710097', 'Pickles', 40, '1 spear'), x('usda:2707587', 'Tahini (sesame)', 15, '1 tablespoon'), FRIES] },
  { ...typical, dish: 'recipe:r283', family: 'banku', name: 'Banku and tilapia', way: 'Grilled', meats: ['fish', 'chicken', 'beef', 'goat', 'prawns', 'tofu'],
    parts: [x('recipe:r038', 'Banku', 250, '1 ball'), meat('fish', 'Grilled', 135), SHITO(15), SALAD],
    sides: [x('recipe:r8060', 'Okro stew', 132.5, '1 bowl'), EGG, STEW] },
  { ...typical, dish: 'recipe:r1154', family: 'kenkey', name: 'Kenkey and fish', way: 'Fried', meats: ['fish', 'chicken', 'beef', 'goat', 'prawns', 'tofu'],
    parts: [x('recipe:r14872', 'Kenkey', 250), meat('fish', 'Fried'), SHITO(15), SALAD],
    sides: [EGG, STEW, AVOCADO] },
  { ...typical, dish: 'recipe:r324', family: 'red-red', name: 'Red red with plantain', way: 'Fried', meats: ['fish', 'chicken', 'beef', 'goat', 'prawns', 'tofu'],
    parts: [x('recipe:r040', 'Red red (bean stew)', 300, '1 cooking spoon'), { ...PLANTAIN, grams: 100 }],
    sides: [GARI, EGG, AVOCADO] },
  { ...typical, dish: 'recipe:r124', family: 'jollof', name: 'Ghanaian jollof plate', way: 'Grilled',
    parts: [x('recipe:r124', 'Jollof rice', 300, '1 cooking spoon'), meat('chicken', 'Grilled'), SALAD],
    sides: [PLANTAIN, COLESLAW, SHITO(15), EGG] },
];

/** Shown first under "Add protein"; anything else is a search away. Amounts are one normal piece. */
export const PROTEINS: PlatePart[] = [
  { foodId: 'usda:173424', name: 'Boiled egg', grams: 50, unit: '1 large' },
  { foodId: 'usda:173423', name: 'Fried egg', grams: 46, unit: '1 large' },
  { foodId: 'usda:2706320', name: 'Grilled tilapia', grams: 90, unit: '1 small/regular fillet' },
  { foodId: 'usda:2706238', name: 'Fried fish (catfish)', grams: 90, unit: '1 small/regular fillet' },
  { foodId: 'usda:2706029', name: 'Chicken thigh, roasted', grams: 85, unit: 'g' },
  { foodId: 'usda:2706018', name: 'Fried chicken drumstick', grams: 85, unit: 'g' },
  { foodId: 'usda:171203', name: 'Stewed beef', grams: 85, unit: 'g' },
  { foodId: 'usda:172448', name: 'Tofu', grams: 91, unit: 'g' },
  { foodId: 'usda:173759', name: 'Black-eyed beans', grams: 85, unit: 'g' },
];
/** Shown first under "Add a side or food". */
export const SIDES: PlatePart[] = [SALAD, RICE(158), FRIES, CABBAGE, MASH, AVOCADO, SPAGHETTI, PLANTAIN];

/** More dishes offered on the start screen, from many cuisines. Their parts come from each dish's stored recipe (dishParts). */
export const MORE_PLATES = ['r14306', 'r14307', 'r14309', 'r14310', 'r14315', 'r14326', 'r14327', 'r14328', 'r14314', 'r14324', 'r267', 'r271', 'r276', 'r281', 'r11127', 'r8697', 'r677', 'r711', 'r13851', 'r2422'].map((id) => `recipe:${id}`);

/** Toppings, sauces and extras people put on a dish or mix into it. */
export const EXTRAS: PlatePart[] = [
  x('usda:2710169', 'Garlic sauce', 15, 'g'), x('usda:172454', 'Hummus', 30, 'g'), x('usda:2705448', 'Tzatziki (yogurt)', 30, 'g'), x('usda:174524', 'Salsa', 30, 'g'), x('usda:2709733', 'Ketchup', 15, 'g'), x('usda:2710204', 'Mayonnaise (egg)', 15, 'g'), x('usda:171186', 'Hot chilli sauce', 5, 'g'),
  x('usda:171413', 'Olive oil', 5, 'g'), x('usda:173410', 'Butter', 5, 'g'), x('usda:2705709', 'Cheddar cheese', 30, 'g'), x('usda:171247', 'Parmesan cheese', 10, 'g'), x('usda:171257', 'Sour cream', 30, 'g'),
  x('usda:169252', 'Cooked mushrooms', 50, 'g'), x('usda:170457', 'Tomatoes', 60, 'g'), x('usda:170000', 'Onions', 20, 'g'), x('usda:171705', 'Avocado', 50, 'g'), x('usda:169094', 'Olives', 15, 'g'), x('usda:170150', 'Sesame seeds', 5, 'g'),
];
