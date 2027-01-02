import { groupOf, type FoodGroup } from './units';
import type { Food } from './types';

/** The categories food is found under: single everyday foods, complete dishes, and products with a brand. */
export type FoodKind = 'simple' | 'dish' | 'brand';
export const KIND_NAME: Record<FoodKind, string> = { simple: 'Simple foods', dish: 'Dishes & meals', brand: 'Branded products' };

type Kindable = Pick<Food, 'name' | 'category' | 'source'> & { recipe?: unknown };

/** US food tables write brands and chains in capitals: "KELLOGG'S CORN FLAKES", "McDONALD'S, Hamburger". */
const SHOUTED = /\b(?!(?:NFS|USDA|BBQ|UHT|IU|II|III|MSG|NS|UK|US|USA|TV|RTE|ALA|EPA|DHA|EDTA|WPI|LOIN|GRADE|KAMUT|IKMP|CTA|NERICA|SOSAT)\b)(?:Mc)?[A-Z][A-Z&'’-]{3,}\b/;
/** Makers the tables write in ordinary letters: "Nabisco Oreo Crunchies", "Cereal (Kellogg's Corn Flakes)". */
const MAKERS = /\b(Nabisco|Archway|Keebler|Kellogg|General Mills|Kraft|Pillsbury|Hershey|Nestl[eé]|Quaker|Kashi|Heinz|Campbell|Pepperidge|Gatorade|Powerade|Red Bull|Monster|Pepsi|Coca-Cola|Slim ?Fast|Ensure|Boost|Snickers|Twix|Oreo|Doritos|Pringles|Cheerios|Clif|Luna Bar|PowerBar|Tim Tam|Vegemite|Milo)\b/;
const EATING_OUT = /\b(restaurant|fast foods?|take-?away|takeout|from fast food|school lunch)\b/i;
const CHAIN = /^(McDONALD|BURGER KING|SUBWAY|TACO BELL|KFC|WENDY|DOMINO|PIZZA HUT|POPEYES|PAPA JOHN|LITTLE CAESARS|CHICK-FIL-A|APPLEBEE|DENNY|CRACKER BARREL|OLIVE GARDEN|T\.G\.I|ON THE BORDER|CARRABBA|DIGIORNO)/i;
/** Prepared food that is a dish whatever group its main ingredient puts it in. */
const COOKED_DISH = /\b(with (?:sauce|gravy|cheese|rice|noodles|vegetables|meat|chicken|beef|tomato)|sandwich|burger|hamburger|cheeseburger|hot ?dog|pizza|burrito|taco|enchilada|quesadilla|nachos|sushi|casserole|stir[- ]fry|lasagna|lasagne|moussaka|curry|stew|soup|chowder|chili con carne|biryani|pilau|pilaf|paella|risotto|jollof|fried rice|omelet|omelette|quiche|pie\b(?! crust)|pudding|cake|brownie|cheesecake|trifle|sundae|pancakes?|waffles?|french toast|salad\b(?! dressing)|kebab|shawarma|falafel|hummus|dumplings?|spring roll|egg roll|meatballs?|meatloaf|shepherd|cottage pie|bolognese|carbonara|macaroni and cheese|mac and cheese|frozen meal|dinner|entree|homemade)\b/i;
const DISH_GROUPS = new Set<FoodGroup>(['mixed', 'soups', 'salads', 'desserts']);
/** Desserts and salads that are really one simple food. */
const PLAIN = /^(wasabi|egg, whole|hummus|houmous|hot chocolate|dark chocolate|pickles?|bacon|sugar|honey|jam|chocolate|cocoa|gelatin|syrup|candies|sweets|lettuce|salad leaves|salad, green|ice cream|biscuits?|cookies?|cream)\b/i;

export function foodKind(f: Kindable): FoodKind {
  if (f.source === 'off' || f.source === 'usda-branded') return 'brand';
  if (f.source === 'recipe' || f.recipe) return 'dish';
  if (f.source === 'custom') return 'simple';
  const where = `${f.name} ${f.category ?? ''}`;
  if (CHAIN.test(f.name) || EATING_OUT.test(where)) return 'dish';
  if (SHOUTED.test(f.name) || MAKERS.test(f.name)) return 'brand';
  if (PLAIN.test(f.name)) return 'simple';
  return COOKED_DISH.test(f.name) || DISH_GROUPS.has(groupOf(f as Food)) ? 'dish' : 'simple';
}

/** The groups shown under Simple foods, each opening on everyday foods ("name=record", see `resolve`). Everything else is found by searching. */
export const SIMPLE_GROUPS: { id: string; label: string; foods: string[] }[] = [
  { id: 'fruit', label: 'Fruit', foods: ['Apple', 'Banana', 'Orange=Orange, raw', 'Mango', 'Strawberries', 'Blueberries', 'Grapes', 'Pineapple', 'Watermelon', 'Avocado', 'Kiwi=Kiwi fruit, raw', 'Pear', 'Peach', 'Papaya', 'Pomegranate', 'Dates'] },
  { id: 'veg', label: 'Vegetables', foods: ['Broccoli', 'Carrots', 'Tomato=Tomatoes, raw', 'Cucumber', 'Spinach', 'Onion=Onions, raw', 'Lettuce', 'Potato=Potato, boiled, from fresh, peel not eaten, no added fat', 'Sweet potato=Sweet potato, baked, no added fat', 'Cabbage', 'Mushrooms', 'Eggplant', 'Zucchini=Squash, summer, zucchini, includes skin, raw', 'Cauliflower', 'Okra', 'Corn'] },
  { id: 'meat', label: 'Meat and poultry', foods: ['Chicken breast', 'Chicken thigh', 'Turkey breast=Turkey, whole, breast, meat only, cooked, roasted', 'Beef steak=Beef, steak, NFS', 'Ground beef', 'Lamb chop=Lamb, loin chops, grilled, lean', 'Pork chop=Pork, loin chops, grilled, lean', 'Bacon=Pork, cured, bacon, cooked, baked', 'Ham=Ham', 'Sausage=Sausage, NFS', 'Duck=Duck, roasted, meat only', 'Goat', 'Liver'] },
  { id: 'fish', label: 'Fish and seafood', foods: ['Salmon=Fish, salmon, Atlantic, farmed, cooked, dry heat', 'Tuna=Tuna, unflavoured, canned in water, drained', 'Cod', 'Sardines=Sardines, canned in brine, drained', 'Mackerel=Mackerel, grilled, no added fat', 'Tilapia=Fish, tilapia, cooked, dry heat', 'Trout=Trout, rainbow, flesh only, baked', 'Shrimp=Crustaceans, shrimp, cooked', 'Crab', 'Squid=Squid or calamari, fried, no added fat', 'Mussels', 'Sea bass'] },
  { id: 'eggs', label: 'Eggs', foods: ['Boiled egg=Egg, whole, cooked, hard-boiled', 'Fried egg=Egg, whole, cooked, fried', 'Scrambled eggs=Egg, whole, cooked, scrambled', 'Poached egg=Egg, whole, cooked, poached', 'Raw egg', 'Egg white=Egg, white, cooked, no added fat', 'Egg yolk'] },
  { id: 'dairy', label: 'Milk, cheese and yogurt', foods: ['Whole milk', 'Skimmed milk=Milk, fat free (skim)', 'Semi-skimmed milk=Milk, reduced fat (2%)', 'Soy milk=Soy milk, unsweetened', 'Oat milk=Oat milk', 'Almond milk', 'Greek yogurt=Yogurt, Greek, plain, whole milk', 'Plain yogurt', 'Cheddar=Cheese, Cheddar', 'Mozzarella=Cheese, Mozzarella, NFS', 'Feta=Cheese, feta', 'Cottage cheese', 'Cream cheese=Cheese, cream', 'Butter'] },
  { id: 'grains', label: 'Bread and cereal', foods: ['White bread', 'Wholemeal bread', 'Sourdough=Bread, french or vienna (includes sourdough)', 'Bagel=Bagels, plain', 'Pita bread', 'Tortilla', 'Naan', 'Oats=Cereals, oats, regular and quick, not fortified, dry', 'Porridge=Porridge, made with water', 'Granola=Cereal, granola', 'Cornflakes', 'Muesli'] },
  { id: 'rice', label: 'Rice, pasta and grains', foods: ['White rice', 'Brown rice', 'Basmati rice', 'Jasmine rice=Rice, white, long-grain, regular, enriched, cooked', 'Pasta', 'Spaghetti=Pasta, white, spaghetti, dried, boiled in unsalted water', 'Noodles', 'Couscous=Couscous, cooked', 'Quinoa', 'Bulgur', 'Barley', 'Millet'] },
  { id: 'beans', label: 'Beans and lentils', foods: ['Lentils', 'Chickpeas', 'Kidney beans=Beans, kidney, red, mature seeds, cooked, boiled, without salt', 'Black beans', 'Baked beans', 'Green peas=Green peas, fresh, cooked, no added fat', 'Edamame=Edamame, cooked', 'Tofu', 'Pinto beans', 'Black-eyed beans=Blackeyed peas, NFS'] },
  { id: 'nuts', label: 'Nuts and seeds', foods: ['Almonds=Nuts, almonds', 'Cashews=Cashews, NFS', 'Walnuts=Walnuts, kernel only', 'Peanuts=Peanuts, NFS', 'Pistachios=Nuts, pistachio nuts, raw', 'Hazelnuts', 'Peanut butter', 'Chia seeds', 'Flaxseed', 'Sunflower seeds', 'Pumpkin seeds', 'Sesame seeds'] },
  { id: 'oils', label: 'Oils and fats', foods: ['Olive oil', 'Sunflower oil', 'Vegetable oil', 'Coconut oil', 'Sesame oil', 'Butter', 'Ghee=Ghee, butter', 'Margarine', 'Mayonnaise=Mayonnaise, regular'] },
  { id: 'drinks', label: 'Drinks', foods: ['Water', 'Black coffee', 'Tea', 'Green tea=Tea, hot, leaf, green', 'Orange juice=Orange juice, 100%, NFS', 'Apple juice=Apple juice, 100%', 'Cola=Soft drink, cola', 'Lemonade', 'Coconut water=Coconut water, unsweetened', 'Hot chocolate=Hot chocolate / cocoa, NFS'] },
  { id: 'other', label: 'Sauces, spreads and more', foods: ['Honey', 'Sugar', 'Jam', 'Ketchup', 'Mustard', 'Soy sauce', 'Salsa', 'Hummus=Hummus, plain', 'Dark chocolate=Dark chocolate candy', 'Milk chocolate', 'Popcorn=Popcorn, NFS', 'Whey protein powder'] },
];

/** Kinds of dish to start from, on top of the countries. Each one is an ordinary search. */
export const DISH_TYPES: [string, string][] = [
  ['Breakfast', 'breakfast'], ['Fast food', 'burger'], ['Street food', 'kebab'], ['Pizza', 'pizza'], ['Pasta dishes', 'pasta'], ['Noodles', 'noodles'], ['Curries', 'curry'], ['Soups and stews', 'soup'],
  ['Salads', 'salad'], ['Sandwiches', 'sandwich'], ['Rice dishes', 'fried rice'], ['Grills', 'grilled'], ['Desserts', 'cake'], ['Vegetarian', 'vegetable'],
];
