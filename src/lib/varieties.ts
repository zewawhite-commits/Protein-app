/**
 * Broad searches ("fish", "rice", "soup"…) show the actual varieties as one-tap choices, so people
 * pick exactly what they ate instead of answering questions. Each choice is just a more specific
 * search, so it works with every food in the database, including ones added later. These are
 * starting points, not a limit: the full results are always listed underneath.
 */
const V: Record<string, string[]> = {
  fish: ['Salmon', 'Catfish', 'Tilapia', 'Tuna', 'Cod', 'Mackerel', 'Sardines', 'Croaker', 'Hake', 'Trout', 'Haddock', 'Sea bass', 'Snapper', 'Herring', 'Smoked fish', 'Stockfish'],
  seafood: ['Shrimp', 'Prawns', 'Crab', 'Lobster', 'Mussels', 'Oysters', 'Squid', 'Octopus', 'Clams', 'Scallops', 'Crayfish', 'Seafood boil'],
  rice: ['White rice', 'Brown rice', 'Basmati rice', 'Jasmine rice|White rice long-grain', 'Sticky rice|Rice white cooked glutinous', 'Egg fried rice', 'Jeera rice', 'Pilau', 'Biryani', 'Risotto', 'Paella', 'Coconut rice', 'Nasi goreng', 'Jollof rice', 'Rice and peas', 'Wild rice'],
  soup: ['Chicken noodle soup', 'Tomato soup', 'Vegetable soup', 'Lentil soup', 'Mushroom soup', 'Minestrone', 'French onion soup', 'Clam chowder', 'Miso soup', 'Tom yum', 'Beef pho', 'Ramen', 'Wonton soup', 'Hot and sour soup', 'Borscht', 'Harira', 'Gazpacho', 'Pozole', 'Groundnut soup', 'Egusi soup'],
  chicken: ['Chicken breast', 'Chicken thigh', 'Chicken wings', 'Chicken drumstick', 'Fried chicken', 'Grilled chicken', 'Roast chicken', 'Chicken curry', 'Jerk chicken', 'Chicken shawarma wrap', 'Chicken tikka masala', 'Butter chicken'],
  beef: ['Beef steak', 'Minced beef', 'Roast beef', 'Beef stew', 'Corned beef', 'Beef burger', 'Filet mignon', 'Beef bulgogi', 'Beef rendang', 'Beef stroganoff', 'Beef kebab|Shish kebab', 'Tripe', 'Liver'],
  meat: ['Chicken', 'Beef', 'Lamb', 'Pork', 'Turkey', 'Goat meat', 'Duck', 'Sausage', 'Bacon'],
  swallow: ['Fufu', 'Banku', 'Ugali', 'Wheat swallow', 'Oat swallow', 'Plantain swallow', 'Eba', 'Pounded yam', 'Amala', 'Semovita', 'Tuwo shinkafa'],
  bread: ['White bread', 'Wholemeal bread', 'Sourdough', 'Naan', 'Garlic naan', 'Pita bread', 'Baguette', 'Focaccia', 'Ciabatta', 'Bagel', 'Croissant', 'Tortilla', 'Chapati', 'Rye bread', 'Bao'],
  pasta: ['Spaghetti', 'Macaroni', 'Penne|Pasta cooked', 'Fusilli', 'Lasagne', 'Spaghetti bolognese', 'Mac and cheese', 'Spaghetti carbonara', 'Fettuccine Alfredo', 'Pasta al pesto', 'Ravioli', 'Gnocchi'],
  noodles: ['Instant noodles', 'Ramen', 'Udon noodles', 'Rice noodles', 'Egg noodles', 'Pad thai', 'Chow mein', 'Singapore noodles', 'Pancit', 'Japchae', 'Laksa'],
  beans: ['Black-eyed beans', 'Kidney beans', 'Black beans', 'Baked beans', 'Chickpeas', 'Lentils', 'Red red', 'Feijoada', 'Beans porridge', 'Ewa agoyin', 'Moi moi', 'Akara'],
  egg: ['Boiled egg', 'Fried egg', 'Scrambled egg', 'Omelette', 'Poached egg', 'Egg white', 'Egg yolk', 'Duck egg', 'Quail egg'],
  milk: ['Whole milk', 'Semi-skimmed milk', 'Skimmed milk', 'Evaporated milk', 'Condensed milk', 'Powdered milk', 'Soy milk', 'Almond milk', 'Oat milk', 'Coconut milk'],
  yam: ['Boiled yam', 'Fried yam', 'Pounded yam', 'Yam porridge', 'Amala'],
  plantain: ['Fried plantain', 'Boiled plantain', 'Roasted plantain', 'Plantain chips', 'Kelewele', 'Plantain swallow'],
  potato: ['Boiled potato', 'Mashed potato', 'Baked potato', 'Chips', 'French fries', 'Roast potatoes', 'Sweet potato', 'Potato salad'],
  juice: ['Orange juice', 'Apple juice', 'Pineapple juice', 'Mango juice', 'Zobo drink', 'Grape juice', 'Smoothie'],
  drink: ['Water', 'Soft drink', 'Cola', 'Lemonade', 'Fresh orange juice', 'Iced tea', 'Tea', 'Coffee', 'Café latte', 'Cappuccino', 'Matcha latte', 'Hot chocolate', 'Bubble tea', 'Milkshake', 'Banana smoothie', 'Mango lassi', 'Masala chai', 'Thai iced tea', 'Moroccan mint tea', 'Horchata', 'Agua de jamaica', 'Coconut water', 'Energy drink', 'Sports drink'],
  cheese: ['Cheddar', 'Mozzarella', 'Feta', 'Parmesan', 'Cottage cheese', 'Cream cheese', 'Halloumi', 'Goat cheese'],
  yogurt: ['Greek yoghurt', 'Plain yoghurt', 'Fruit yoghurt', 'Low-fat yoghurt', 'Ayran'],
  curry: ['Chicken curry', 'Chicken tikka masala', 'Butter chicken', 'Chicken korma', 'Lamb rogan josh', 'Palak paneer', 'Chana masala', 'Dal', 'Thai green curry with chicken', 'Thai red curry', 'Massaman curry', 'Katsu curry', 'Goat curry', 'Fish curry'],
  stew: ['Beef stew', 'Chicken stew', 'Moqueca', 'Irish stew', 'Goulash', 'Beef bourguignon', 'Bo kho', 'Doro wat', 'Ghormeh sabzi', 'Kimchi jjigae', 'Lamb tagine with prunes', 'Feijoada'],
  salad: ['Green salad', 'Caesar salad', 'Greek salad', 'Cobb salad', 'Caprese salad', 'Coleslaw', 'Potato salad', 'Fattoush', 'Tabbouleh', 'Som tam', 'Quinoa salad', 'Seaweed salad'],
  fruit: ['Banana', 'Apple', 'Orange', 'Mango', 'Pineapple', 'Watermelon', 'Pawpaw', 'Grapes', 'Avocado', 'Strawberries', 'Guava', 'Dates'],
  oil: ['Olive oil', 'Vegetable oil', 'Palm oil', 'Coconut oil', 'Groundnut oil', 'Butter', 'Ghee'],
  nuts: ['Groundnuts', 'Almonds', 'Cashews', 'Walnuts', 'Tiger nuts', 'Pistachios', 'Peanut butter', 'Kuli kuli'],
  pork: ['Pork chop', 'Pork loin', 'Pork belly', 'Ham', 'Bacon', 'Pork sausage', 'Pulled pork', 'Pork ribs', 'Minced pork'],
  lamb: ['Lamb chop', 'Leg of lamb', 'Minced lamb', 'Irish stew', 'Lamb kofta kebab', 'Lamb curry'],
  goat: ['Goat meat', 'Goat curry', 'Goat biryani', 'Goat pepper soup', 'Asun'],
  turkey: ['Turkey breast', 'Turkey drumstick', 'Turkey wing', 'Minced turkey', 'Turkey sausage', 'Roast turkey'],
  vegetables: ['Broccoli', 'Spinach', 'Carrots', 'Cabbage', 'Green beans', 'Peas', 'Sweetcorn', 'Tomatoes', 'Cucumber', 'Lettuce', 'Peppers', 'Onions', 'Mushrooms', 'Okra', 'Eggplant', 'Cauliflower', 'Kale', 'Zucchini'],
  breakfast: ['Oats', 'Cornflakes', 'Granola', 'Muesli', 'Pancakes', 'Waffles', 'French toast', 'Toast', 'Scrambled egg', 'Omelette', 'Avocado toast', 'Croissant', 'Full English breakfast', 'Breakfast burrito', 'Yoghurt', 'Congee', 'Idli', 'Masala dosa', 'Shakshuka', 'Huevos rancheros', 'Turkish breakfast'],
  cereal: ['Cornflakes', 'Oats', 'Granola', 'Muesli', 'Bran flakes', 'Crisp rice cereal|Crisp rice', 'Shredded wheat', 'Pap'],
  porridge: ['Oatmeal', 'Rice porridge', 'Congee', 'Millet porridge', 'Semolina porridge', 'Pap'],
  snack: ['Crisps', 'Popcorn', 'Pretzels', 'Crackers', 'Granola bar', 'Trail mix', 'Peanuts', 'Samosa', 'Spring rolls, vegetable', 'Nachos', 'Empanada|Beef empanada', 'Onigiri', 'Edamame', 'Doughnut', 'Plantain chips'],
  dessert: ['Ice cream', 'Cheesecake', 'Brownie', 'Chocolate cake', 'Apple pie', 'Tiramisu', 'Crème brûlée', 'Pavlova', 'Baklava', 'Knafeh', 'Gulab jamun', 'Kheer', 'Rasmalai', 'Mochi', 'Mango sticky rice', 'Halo-halo', 'Bingsu|Patbingsu', 'Churros with chocolate', 'Flan', 'Tres leches cake', 'Brigadeiro', 'Pastel de nata', 'Malva pudding', 'Fruit salad'],
  cake: ['Chocolate cake', 'Sponge cake', 'Carrot cake', 'Cheesecake', 'Fruit cake', 'Cupcake', 'Pound cake', 'Banana bread'],
  sauce: ['Tomato sauce', 'Ketchup', 'Mayonnaise', 'Mustard', 'Soy sauce', 'Hot sauce', 'Sriracha', 'Barbecue sauce', 'Sweet chilli sauce', 'Pesto', 'Gravy', 'Salsa', 'Guacamole', 'Tahini', 'Tzatziki', 'Toum', 'Chimichurri', 'Aioli'],
  spread: ['Peanut butter', 'Butter', 'Margarine', 'Jam', 'Honey', 'Chocolate spread', 'Cream cheese', 'Almond butter'],
  protein: ['Whey protein', 'Protein shake', 'Protein bar', 'Chicken breast', 'Eggs', 'Greek yoghurt', 'Tuna', 'Tofu', 'Lentils', 'Cottage cheese'],
  sandwich: ['Chicken sandwich', 'Egg sandwich', 'Tuna sandwich', 'Ham sandwich', 'Cheese sandwich', 'BLT|Bacon lettuce tomato sandwich', 'Club sandwich', 'Grilled cheese', 'Philly cheesesteak', 'Cuban sandwich', 'Banh mi', 'Katsu sando', 'Croque monsieur', 'Peanut butter sandwich'],
  pizza: ['Cheese pizza', 'Pepperoni pizza', 'Margherita pizza|Cheese pizza', 'Vegetable pizza', 'Meat pizza'],
  burger: ['Beef burger', 'Cheeseburger', 'Chicken burger', 'Veggie burger', 'Fish burger'],
  tea: ['Black tea', 'Green tea', 'Tea with milk', 'Herbal tea', 'Iced tea', 'Masala chai', 'Karak tea', 'Matcha latte', 'Bubble tea'],
  coffee: ['Black coffee', 'Latte', 'Cappuccino', 'Flat white', 'Espresso', 'Iced coffee', 'Coffee with milk', 'Mocha', 'Caramel macchiato', 'Cortado', 'Turkish coffee'],
  smoothie: ['Banana smoothie', 'Strawberry smoothie', 'Mango smoothie', 'Green smoothie', 'Chocolate protein smoothie', 'Smoothie bowl'],
  seeds: ['Chia seeds', 'Flaxseeds', 'Pumpkin seeds', 'Sunflower seeds', 'Sesame seeds', 'Hemp seeds', 'Egusi seeds'],
  dumplings: ['Gyoza', 'Momo', 'Pierogi', 'Wontons', 'Bao'],
  vegan: ['Tofu scramble', 'Buddha bowl', 'Lentil soup', 'Bean chili', 'Vegetable curry with coconut', 'Chana masala', 'Dal', 'Falafel wrap', 'Vegetable fried rice', 'Tofu pad thai', 'Mujadara', 'Black bean tacos', 'Ratatouille', 'Lentil bolognese', 'Tempeh stir-fry with rice', 'Avocado cucumber sushi roll', 'Vegan pizza', 'Vegan jollof rice', 'Oat milk latte'],
  vegetarian: ['Palak paneer', 'Mushroom risotto', 'Vegetable lasagne', 'Vegetable thali', 'Bean and cheese burrito', 'Shakshuka', 'Menemen', 'Paneer tikka', 'Vegetable biryani', 'Gado gado', 'Veggie burger', 'Mac and cheese'],
  wrap: ['Chicken wrap', 'Chicken caesar wrap', 'Shawarma', 'Burrito', 'Tacos', 'Falafel sandwich', 'Gyro', 'Kati roll'],
};
const ALIAS: Record<string, string> = {
  fishes: 'fish', rices: 'rice', soups: 'soup', meats: 'meat', breads: 'bread', noodle: 'noodles', bean: 'beans', eggs: 'egg', drinks: 'drink', 'cold drinks': 'drink', 'cold drink': 'drink', 'cooldrink': 'drink', 'cool drinks': 'drink', beverage: 'drink', beverages: 'drink',
  yogurts: 'yogurt', yoghurt: 'yogurt', yoghurts: 'yogurt', curries: 'curry', stews: 'stew', salads: 'salad', fruits: 'fruit', oils: 'oil', nut: 'nuts',
  potatoes: 'potato', swallows: 'swallow', juices: 'juice', plantains: 'plantain', okro: 'okra', 'sea food': 'seafood', vegetable: 'vegetables', 'plant based': 'vegan', 'plant-based': 'vegan', veggie: 'vegetarian', 'vegan food': 'vegan', 'vegetarian food': 'vegetarian', veg: 'vegetables', veggies: 'vegetables', cereals: 'cereal', snacks: 'snack', desserts: 'dessert', sweets: 'dessert', cakes: 'cake', sauces: 'sauce', spreads: 'spread', 'protein powder': 'protein', sandwiches: 'sandwich', pizzas: 'pizza', burgers: 'burger', smoothies: 'smoothie', seed: 'seeds', dumpling: 'dumplings', wraps: 'wrap', goat: 'goat', 'goat meat': 'goat', 'pork meat': 'pork',
};

/** The group a broad search is about ("eggs" → "egg"), or null for a specific food or dish. */
export const groupOf = (query: string): string | null => { const k = query.trim().toLowerCase().replace(/\s+/g, ' '); const key = ALIAS[k] ?? k; return Object.hasOwn(V, key) ? key : null; };

/** "Label|search" lets a choice use the closest real record (e.g. jasmine rice → long-grain white rice). */
export function varietiesFor(query: string): { group: string; options: { label: string; q: string; note?: string }[] } | null {
  const k = query.trim().toLowerCase();
  const key = ALIAS[k] ?? k;
  if (!V[key]) return null;
  return { group: key, options: V[key].map((o) => { const [label, q] = o.split('|'); return { label, q: q ?? label, ...(q ? { note: `closest record: ${q.toLowerCase()}` } : {}) }; }) };
}
