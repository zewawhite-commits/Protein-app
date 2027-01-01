import { describe, expect, it } from 'vitest';
import { photoKeyFor } from './foodPhotos';

// From the full photo audit: every food was checked against the photo it would show.
describe('photos only show on foods that look like them', () => {
  it.each([
    ['Fried eggplant', 'fried_egg'], ['Almond chicken', 'almonds'], ['Rock Salmon/Dogfish, raw', 'salmon'], ['Salmon, smoked (cold-smoked)', 'salmon'],
    ['Beans, snap, green, raw', 'beans'], ['Baked beans', 'beans'], ['Refried beans', 'beans'], ['Beans, pinto, mature seeds, cooked, boiled, without salt', 'beans'],
    ['Cheese, cottage, plain', 'cheese_wedge'], ['Cheese, mozzarella, whole milk', 'cheese_wedge'], ['Cheese, feta', 'cheese_wedge'], ['Cream cheese, regular, plain', 'cheese_wedge'],
    ['Bread, banana, homemade', 'bread'], ['Bread, garlic, commercial, baked', 'bread'], ['Bread, white, toasted', 'bread'], ['Bread, pitta, white', 'bread'],
    ['Fish, cod, steamed', 'fish'], ['Fish, eel', 'fish'], ['Beef, steak, country fried', 'cut_of_meat'], ['Beef, braising steak, braised, lean only', 'cut_of_meat'],
    ['Chicken breast, stewed, skin eaten', 'chicken_breast'], ['Chicken wing, stewed', 'chicken_wings'], ['Dessert pizza', 'pizza'], ['Chocolate, white', 'chocolate_bar'],
    ['Cherries, maraschino', 'cherries'], ['Tea, hot, hibiscus', 'teacup_without_handle'], ['Doughnut, jelly', 'doughnut'],
    ['Hot dog, beef', 'hot_dog'], ['Mapo tofu', 'tofu'], ['Milk, malted', 'glass_of_milk'], ['Popcorn, caramel coated', 'popcorn'],
  ])('%s does not get the %s photo', (name, key) => expect(photoKeyFor(name)).not.toBe(key));
  it.each([
    ['Egg, whole, cooked, fried', 'fried_egg'], ['Nuts, almonds', 'almonds'], ['Fish, salmon, Atlantic, farmed, raw', 'salmon'], ['Beans, black, mature seeds, raw', 'beans'],
    ['Cheese, Cheddar', 'cheese_wedge'], ['Bread, white', 'bread'], ['Fish, tilapia, fried', 'fish'], ['Beef, sirloin steak, grilled rare, lean', 'cut_of_meat'],
    ['Milk, whole', 'glass_of_milk'], ['Chocolate, dark, 70-85% cacao solids', 'chocolate_bar'], ['Cherries, sweet, raw', 'cherries'],
  ])('%s keeps the %s photo', (name, key) => expect(photoKeyFor(name)).toBe(key));
  // Every picture was looked at against the foods that use it (1 January 2027).
  it.each([
    'Almond croissant', 'Peanut butter ice cream', 'Vegan dubai chocolate strawberries', 'Chinchinga', 'Suya spice', 'Shawarma spice blend', 'Butter chicken poutine', 'Yuca fries', 'Hummus toast', 'Crab fried rice',
    'Hainanese shrimp, Cantonese white cut', 'Garlic prawn', 'Paneer biryani', 'Hyderabadi shrimp biryani', 'Beef paella', 'Vegan vegetable ramen', 'Prawn tikka masala', 'Lasagna, cheese, frozen, prepared', 'Squid, raw',
    'Sweet potato, white flesh, peeled, raw', 'Spices, saffron', 'Ginger, ground', 'Koko Samoa', 'Fish skewers', 'Tofu banh mi', 'Moi moi and ogi', 'Ugali and chicken stew', 'Goat pepper soup', 'Pretzels, soft, from school lunch', 'Bread, whole wheat',
  ])('%s does not borrow a picture of something else', (name) => { const k = photoKeyFor(name); expect(k === undefined || k.startsWith('dish_') || ['salt', 'oden'].includes(k), String(k)).toBe(true); });
  it.each([['Ice creams, vanilla', 'ice_cream_vanilla'], ['Ice cream, soft serve, chocolate', 'soft_ice_cream'], ['Sweet potato, orange flesh, raw', 'sweet_potato_raw'], ['Apple, granny smith, unpeeled, raw', 'green_apple'], ['Garlic butter naan', 'garlic_naan'],
    ['Lasagne, beef, homemade', 'lasagne'], ['Shrimp paella', 'shallow_pan_of_food'], ['Burrito bowl with steak', 'burrito_bowl'], ['Chicken biryani', 'chicken_biryani']])('%s shows its own picture', (name, key) => expect(photoKeyFor(name)).toBe(key));
});
