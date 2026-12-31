import { describe, expect, it } from 'vitest';
import { recipeLook } from './recipeLook';
import { RECIPE_PHOTOS } from '../../api/_lib/recipePhotos';

/** Photos that show meat or fish. A recipe without any must never get one of these. */
export const SHOWS_MEAT = /^(plate|stir-fry|traybake|curry|bowl|salad|wrap|pita|sandwich|stew|chilli|pasta)-(chicken|turkey|beef|lamb|pork|salmon|tuna|shrimp|white-fish|sausage|ham|fish|meat|bolognese)$|^(keema|toast-salmon|quesadilla-meat)$/;
const FLESH = /chicken|turkey|steak|beef|lamb|pork|bacon|ham\b|sausage|salmon|tuna|shrimp|prawn|cod|haddock|fish|keema|bolognese/i;

const NAMES = `Cajun Turkey with Steamed Green Beans and Rice=plate-turkey
Mediterranean Herb Tofu with Buttered Cabbage and Mashed Potatoes=plate-tofu
Garlic Honey Chicken Thigh Stir-Fry with Zucchini and Cauliflower and Brown Rice=stir-fry-chicken
Black Pepper Tofu Stir-Fry with Mushrooms and Zucchini and Egg Noodles=stir-fry-tofu
Banana and Kiwi Soy Milk Smoothie with Avocado=smoothie-green
Blueberry and Pear Smoothie Bowl with Oats (Soy Milk)=smoothie-bowl-purple
Pepper and Mushroom Quesadilla with Mozzarella and Salsa=quesadilla
Chicken and Pepper Quesadilla with Cheddar=quesadilla-meat
Spinach and Goat Cheese Omelette with Whole-Wheat Toast=omelette
Ham and Swiss-Style Pita Pocket=sandwich-ham
Toasted Hummus Roasted Pepper Pita Pocket with Rocket=pita-veg
Roasted Pepper Hummus with Carrot and Green Bean Dippers=dip-hummus
Herby Cottage Cheese Dip with Cucumber and Green Bean Dippers=dip-yogurt
Beef Bolognese Fusilli with Kale=pasta-bolognese
Mixed Bean and Chickpea Chilli with Rice and Cheddar=chilli-bean
Curried Coconut Red Lentil Soup with Yogurt Swirl=soup-lentil
Tomato Soup with Crispy Bacon=soup-tomato
Cherry Tomato and Beetroot and Spinach Salad with Feta (Honey Mustard)=salad-tomato
Turkey Quinoa Bowl with Sweetcorn, Red Onion and Red Cabbage and Chili Lime Dressing=bowl-chicken
Black Bean Quinoa Bowl with Pepper, Sweetcorn and Roasted Peppers=bowl-veg
Cardamom Rice Pudding with Plum (Soy Milk)=rice-pudding
Hummus Cucumber on Sourdough Toast with Boiled Egg=toast-veg`.split('\n').map((l) => l.split('='));

describe('the photo of a recipe shows that kind of dish', () => {
  it.each(NAMES)('%s → %s', (name, look) => { expect(recipeLook(name)).toBe(look); });
  it('a meatless recipe never gets a photo with meat or fish', () => {
    const veg = ['Tofu', 'Chickpea', 'Lentil', 'Halloumi', 'Hummus', 'Avocado', 'Mushroom', 'Black Bean', 'Beetroot', 'Boiled Egg', 'Tempeh'];
    const forms = ['# Wrap with Lettuce', '# Whole-Wheat Sandwich with Tomato', '# Pita Pocket', '# Stir-Fry with Rice', 'Pesto # Traybake with Zucchini', '# Rice Bowl with Avocado', '# Salad with Spinach', '# and Kale Coconut Curry with Rice', 'Herb # and Vegetable Stew with Leeks', '# Chilli with Rice', 'Arrabbiata Penne with #', 'Lemon Garlic # with Roasted Peppers and Rice', '# on Rye Toast', '# Quesadilla with Salsa'];
    for (const v of veg) for (const f of forms) { const n = f.replace('#', v); expect(FLESH.test(n)).toBe(false); expect(recipeLook(n) ?? '', n).not.toMatch(SHOWS_MEAT); }
  });
  it('a name it does not know stays without a guess', () => { for (const n of ['Mystery dish', 'Ginger Beetroot Soup', 'Ogbono']) expect(recipeLook(n)).toBeNull(); });
  it('every photo is credited, on an allowed host, under a free licence', () => {
    for (const [k, p] of Object.entries(RECIPE_PHOTOS)) {
      expect(k).toMatch(/^[a-z-]+$/); expect(p, k).toBeTruthy(); expect(p.author, k).toBeTruthy(); expect(p.page, k).toMatch(/^https:\/\//);
      expect(p.url, k).toMatch(/^https:\/\/(upload\.wikimedia\.org|live\.staticflickr\.com|images\.unsplash\.com)\//);
      expect(p.licence, k).toMatch(/^(CC|Public domain|Unsplash License|PDM|No restrictions)/i); expect(p.licence, k).not.toMatch(/\bN[CD]\b/);
    }
  });
});
