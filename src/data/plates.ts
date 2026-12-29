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
}

const WAAKYE = (grams: number): PlatePart => ({ foodId: 'recipe:r013', name: 'Waakye', grams, unit: '1 cooking spoon' });
const SPAGHETTI: PlatePart = { foodId: 'usda:169737', name: 'Spaghetti', grams: 62, unit: '1 cup spaghetti not packed' };
const GARI: PlatePart = { foodId: 'wafct:02_039', name: 'Gari', grams: 20, unit: '1 tbsp' };
const SHITO = (grams: number): PlatePart => ({ foodId: 'recipe:r041', name: 'Shito', grams, unit: '1 tbsp' });
const STEW: PlatePart = { foodId: 'recipe:r030', name: 'Tomato stew', grams: 75, unit: '1 cooking spoon' };
const SALAD: PlatePart = { foodId: 'usda:2709822', name: 'Salad', grams: 45, unit: '1 cup' };
const AVOCADO: PlatePart = { foodId: 'usda:2709223', name: 'Avocado', grams: 75, unit: '1 fruit' };
const PLANTAIN: PlatePart = { foodId: 'usda:2709559', name: 'Fried plantain', grams: 75, unit: 'g' };

export const PLATES: PlateProfile[] = [
  {
    dish: 'recipe:r013', family: 'waakye', name: 'Waakye plate', version: 'With spaghetti, gari and shito', basis: 'typical',
    sizes: { small: 200 / 300, regular: 1, large: 400 / 300 },
    parts: [WAAKYE(300), SPAGHETTI, GARI, SHITO(15)],
    sides: [STEW, SALAD, AVOCADO, PLANTAIN],
  },
  {
    // The stored recipe for "Waakye with egg and fish": 350 g waakye, 1 egg, 100 g fish, 20 g shito.
    dish: 'recipe:r284', family: 'waakye', name: 'Waakye with egg and fish', version: 'With egg and fish', basis: 'recipe',
    sizes: { small: 300 / 450, regular: 1, large: 600 / 450 },
    parts: [WAAKYE(350), { foodId: 'usda:173424', name: 'Boiled egg', grams: 50, unit: '1 large' }, { foodId: 'usda:175177', name: 'Fish (tilapia)', grams: 100, unit: 'g' }, SHITO(20)],
    sides: [SPAGHETTI, GARI, STEW, SALAD, AVOCADO, PLANTAIN],
  },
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
export const SIDES: PlatePart[] = [STEW, SHITO(15), SALAD, PLANTAIN, AVOCADO, SPAGHETTI, GARI];

/** More dishes offered on the start screen, from many cuisines. Their parts come from each dish's stored recipe (dishParts). */
export const MORE_PLATES = ['r267', 'r271', 'r276', 'r281', 'r283', 'r324', 'r295', 'r11127', 'r330', 'r8697', 'r677', 'r711', 'r13851', 'r299', 'r2422'].map((id) => `recipe:${id}`);
