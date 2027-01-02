/**
 * The order of food search results. A broad search ("rice", "chicken") always reads the same way:
 *   1. the basic food   2. its varieties and types   3. popular dishes   4. dishes from around the world
 * and only then other database entries and, below those, branded products. A search for a particular
 * dish ("jollof rice") starts with that dish and its country versions instead.
 *
 * The lists below only say which foods come first and what people call them. Every row is a real record
 * from the food database: a name with no matching record is left out, never made up. Dishes that aren't
 * listed are still found, from the database's own names, main ingredients and countries.
 */
import { matchIsConfident, searchFoods, searchPool, type SearchOptions, plainRecord } from './foods';
import { dishPlace, parseNote, type Region } from './recipeIndex';
import { groupOf, varietiesFor } from './varieties';
import { SIMPLE_GROUPS } from './foodKind';
import { inEnglish } from './foodWords';
import { isAlcoholic } from './alcohol';
import { TYPES } from './foodTypes';
import type { Food } from './types';

export type Tier = 'basic' | 'varieties' | 'dishes' | 'world' | 'more';
export const TIER_TITLE: Record<Tier, string> = { basic: 'Basic food', varieties: 'Varieties and types', dishes: 'Popular dishes', world: 'International and regional dishes', more: 'More results' };
export interface OrderedRow { food: Food; /** What people call it, when the record's own name is a table entry. */ label?: string; country?: string; /** Set when there's no record for exactly this food and the closest one is used. */ near?: string }
export interface OrderedSection { tier: Tier; rows: OrderedRow[] }

/** "Name", "Name=exact record name" (as the food tables write it), or "Name~closest record" when there's no exact one. */
interface Group { basic: string[]; varieties: string[]; dishes: string[]; world: string[]; /** Main ingredient of dishes that belong here even without the word in their name (paella is a rice dish). */ main?: RegExp }

/** Types from varieties.ts whose record has another name in the food tables. */
const TABLE_NAME: Record<string, string> = { pawpaw: 'Pawpaw (papaya), peeled, raw',
  'beef steak': 'Beef, steak, NFS', 'black-eyed beans': 'Blackeyed peas, from dried', 'rye bread': 'Bread, rye', cola: 'Soft drink, cola', 'soft drink': 'Soft drink, NFS', 'iced tea': 'Tea, iced, bottled, black', 'energy drink': 'Energy Drink', 'sports drink': 'Sports drink (Gatorade G)',
  spaghetti: 'Pasta, white, spaghetti, dried, boiled in unsalted water', fusilli: 'Pasta, white,  twists, fusilli, dried, boiled in unsalted water', ravioli: 'Ravioli, cheese-filled, no sauce', 'instant noodles': 'Instant noodles (Indomie), made from wheat flour, previously fried and dried, without flavouring, boiled and drained*', 'pad thai': 'Pad Thai, NFS',
  'soy milk': 'Soy milk, unsweetened', 'almond milk': 'Almond milk, unsweetened', 'oat milk': 'Oat milk', 'boiled yam': 'Yam, cooked, boiled, drained, or baked, without salt', 'mashed potato': 'Potato, mashed, NFS', chips: 'Potato, french fries, NFS',
  smoothie: 'Fruit and vegetable smoothie, no dairy', sriracha: 'Sauce, hot chile, sriracha', 'whey protein': 'Beverages, Whey protein powder isolate', 'protein shake': 'Nutritional drink or shake, high protein, light, ready-to-drink, NFS', 'grilled cheese': 'Grilled cheese sandwich, NFS', stockfish: 'Cod, dried, salted, boiled', bagel: 'Bagel', ketchup: 'Ketchup', cheesecake: 'Cheesecake, plain', brownie: 'Cookie, brownie, NS as to icing', croissant: 'Croissant',
  cheddar: 'Cheese, Cheddar', mozzarella: 'Cheese, Mozzarella, NFS', feta: 'Cheese, Feta', parmesan: 'Cheese, Parmesan, hard', 'cream cheese': 'Cheese, cream', halloumi: 'Cheese, Halloumi',
  groundnuts: 'Peanuts, NFS', 'tiger nuts': 'Tigernuts', 'pulled pork': 'Pulled pork in barbecue sauce', 'lamb chop': 'Lamb, loin chops, grilled, lean', 'turkey sausage': 'Sausage, turkey, fresh, cooked', 'roast turkey': 'Turkey, whole, meat only, cooked, roasted',
  'green beans': 'Beans, snap, green, cooked, boiled, drained, without salt', granola: 'Cereal, granola', cupcake: 'Cake or cupcake, NFS', 'tomato sauce': 'Tomato sauce, homemade', 'cheese pizza': 'Pizza, cheese and tomato, retail', 'vegetable pizza': 'Pizza, vegetarian, retail and takeaway',
  'beef burger': 'Hamburger, NFS', 'chicken burger': 'Burger, chicken, takeaway', 'veggie burger': 'Veggie burger, on bun', 'fish burger': 'Fish sandwich, NFS', 'green tea': 'Tea, green, infusion', 'tea with milk': 'Tea, hot, with milk', 'black coffee': 'Coffee, brewed', 'coffee with milk': 'Coffee, infusion, average, with whole milk',
  'chia seeds': 'Chia seeds', 'pumpkin seeds': 'Seeds, pumpkin and squash seed kernels, roasted, without salt', 'sunflower seeds': 'Sunflower seeds, NFS', 'sesame seeds': 'Sesame seeds', gyro: 'Gyro sandwich', 'ice cream': 'Ice cream, NFS', 'greek salad': 'Salad, Greek', ramen: 'Ramen bowl, NFS',
};
const G: Record<string, Group> = {
  rice: {
    basic: ['Rice=Rice, white, cooked, no added fat'],
    varieties: ['Jasmine rice~Rice, white, long-grain, regular, enriched, cooked', 'Basmati rice=Rice, white, basmati, boiled in unsalted water', 'White rice, long-grain=Rice, white, long-grain, regular, enriched, cooked', 'Brown rice=Rice, brown, cooked, no added fat', 'Brown basmati rice=Rice, brown, basmati, boiled in unsalted water', 'Parboiled rice=Rice, white, long-grain, parboiled, enriched, cooked', 'Sticky rice=Rice, white, cooked, glutinous', 'Wild rice=Wild rice, cooked', 'Short-grain rice=Rice, white, short-grain, enriched, cooked', 'Coconut rice'],
    dishes: ['Egg fried rice', 'Vegetable fried rice', 'Chicken fried rice', 'Jollof rice', 'Rice and beans', 'Rice and stew with chicken', 'Rice with fried egg', 'Rice pudding'],
    world: ['Nigerian fried rice', 'Jollof rice, Ghanaian style', 'Egg fried rice with shrimp, Yangzhou', 'Nasi goreng', 'Japanese fried rice', 'Chicken biryani', 'Paella valenciana', 'Waakye', 'Rice and peas', 'Sierra Leone jollof rice', 'Thai fried rice with prawn', 'Kimchi fried rice', 'Risotto alla milanese', 'Arroz con pollo', 'Kabsa', 'Kacchi biryani', 'Pilau', 'Bibimbap'],
    main: /^rice\b/i,
  },
  chicken: {
    basic: ['Chicken=Chicken, broilers or fryers, meat only, cooked, roasted'],
    varieties: ['Chicken breast=Chicken, broilers or fryers, breast, meat only, cooked, roasted', 'Chicken thigh=Chicken, broilers or fryers, thigh, meat only, cooked, roasted', 'Chicken drumstick=Chicken, drumsticks, roasted, meat only', 'Chicken wings=Chicken, broilers or fryers, wing, meat and skin, cooked, roasted', 'Chicken leg', 'Minced chicken=Chicken, ground, crumbles, cooked, pan-browned', 'Chicken liver', 'Chicken gizzard'],
    dishes: ['Fried chicken=Chicken drumstick, fried, coated, skin / coating eaten, from raw', 'Grilled chicken=Chicken fillet, grilled', 'Chicken curry', 'Chicken soup', 'Chicken salad', 'Chicken nuggets', 'Chicken shawarma wrap'],
    world: ['Jerk chicken', 'Yassa chicken', 'Chicken tikka masala', 'Doro wat', 'Korean fried chicken', 'Chicken tagine', 'Butter chicken with naan', 'Kung pao chicken', 'Chicken katsu', 'Peri-peri chicken', 'Pollo a la brasa with fries', 'Moambe chicken', 'Chicken adobo', 'Coq au vin', 'Suya chicken'],
    main: /^chicken\b/i,
  },
  bread: {
    basic: ['Bread=Bread, white'],
    varieties: ['Brown bread=Bread, brown, average', 'Wholemeal bread=Bread, wholemeal, average', 'Sourdough=Bread, french or vienna (includes sourdough)', 'Naan=Bread, naan', 'Garlic naan', 'Ciabatta',  'Chapati=Chapatis, made without fat', 'Baguette', 'Rye bread=Bread, rye', 'Pita bread=Bread, pita', 'Bagel=Bagel', 'Bread roll=Roll, white, soft', 'Gluten-free bread=Bread, gluten free'],
    dishes: ['Toast=Bread, white, toasted', 'Eggs on toast', 'Beans on toast', 'French toast', 'Cheesy garlic bread', 'Bread and butter pudding'],
    world: ['Tea bread with egg', 'Injera', 'Irish soda bread', 'Hardo bread toast', 'Msemen', 'Kesra with olive oil', 'Focaccia', 'Bread omelette', 'Arepa with cheese', 'Pão de queijo', 'Kaya toast with eggs', 'Garlic butter naan', 'Manakish with zaatar', 'Roti canai', 'Simit'],
  },
  beans: {
    basic: ['Beans=Beans, NFS'],
    varieties: ['Black-eyed beans=Blackeyed peas, from dried', 'Kidney beans=Beans, kidney, red, mature seeds, cooked, boiled, without salt', 'Black beans=Beans, black, mature seeds, cooked, boiled, without salt', 'White beans=Beans, white, mature seeds, cooked, boiled, without salt', 'Pinto beans=Beans, pinto, mature seeds, cooked, boiled, without salt', 'Baked beans', 'Green beans=Beans, snap, green, cooked, boiled, drained, without salt', 'Broad beans=Beans, broad, whole, boiled in unsalted water', 'Chickpeas', 'Lentils'],
    dishes: ['Beans on toast', 'Rice and beans', 'Bean stew', 'Beans and fried plantain', 'Bean chili', 'Bean salad', 'Bean and cheese burrito'],
    world: ['Red red', 'Feijoada', 'Githeri', 'Chapati and beans', 'Ful medames', 'Rajma', 'Fasolada', 'Red beans and rice', 'Koki beans with plantain', 'Boston baked beans', 'Refried beans', 'Pasta e fagioli', 'Beans porridge', 'Ewa agoyin', 'Moi moi', 'Akara'],
    main: /^(beans|cowpeas)\b/i,
  },
  yam: {
    basic: ['Yam=Yam, cooked, boiled, drained, or baked, without salt'],
    varieties: ['Poundo yam', 'Water yam=Water yam, tuber, boiled* (without salt), drained', 'Baked yam=Yam, baked', 'Steamed yam=Yam, steamed', 'Pounded yam'],
    dishes: ['Fried yam', 'Yam and egg sauce', 'Fried yam, plantain and egg', 'Yam porridge', 'Pounded yam and egusi soup'],
    world: ['Yam balls', 'Shito with fried yam', 'Nkontomire stew with yam', 'Candied yams', 'Kanak yam with coconut', 'Pohnpei yam with coconut', 'Lu pulu with yam', 'Yam pottage with fish'],
    main: /^yam\b/i,
  },
  plantain: {
    basic: ['Plantain=Plantain, boiled in unsalted water, flesh only'],
    varieties: ['Fried plantain=Plantain, ripe, fried in rapeseed oil', 'Roasted plantain', 'Ripe plantain, raw=Plantains, yellow, raw', 'Unripe plantain, raw=Plantains, green, raw', 'Plantain chips', 'Plantain swallow'],
    dishes: ['Beans and fried plantain', 'Fried plantain and eggs', 'Plantain and egg', 'Rice, beans and plantain'],
    world: ['Kelewele', 'Red red with plantain', 'Mofongo', 'Tostones', 'Aloco with egg', 'Plantain porridge', 'Pikliz with fried plantain', 'Matoke', 'Roasted plantain with peanuts', 'Plantain mosa', 'Mangú'],
    main: /^plantain/i,
  },
  egg: {
    basic: ['Egg=Egg, whole, cooked, hard-boiled'],
    varieties: ['Fried egg=Egg, whole, cooked, fried', 'Scrambled egg=Egg, whole, cooked, scrambled', 'Poached egg=Egg, whole, cooked, poached', 'Omelette=Egg, whole, cooked, omelet', 'Egg white=Eggs, chicken, white, boiled', 'Egg yolk=Eggs, chicken, yolk, boiled', 'Egg, raw=Egg, whole, raw, fresh', 'Duck egg=Egg, duck, whole, fresh, raw', 'Quail egg=Egg, quail, whole, fresh, raw'],
    dishes: ['Eggs on toast', 'Bacon and eggs', 'Egg salad', 'Egg sandwich', 'Egg fried rice', 'Yam and egg sauce'],
    world: ['Shakshuka', 'Menemen', 'Egg curry', 'Tortilla española', 'Eggs Benedict', 'Huevos rancheros', 'Tomato and egg stir-fry', 'Aloco with egg', 'Scotch egg', 'Tamagoyaki', 'Frittata', 'Rolex', 'Egg hoppers'],
  },
  fish: {
    basic: ['Fish=Fish, NFS'],
    varieties: ['Salmon=Fish, salmon, grilled', 'Tilapia=Tilapia, fillet, steamed* (without salt)', 'Catfish', 'Mackerel=Mackerel, flesh only, grilled', 'Tuna=Fish, tuna, NFS', 'Cod=Cod, flesh only, baked', 'Sardines=Fish, sardines, canned', 'Croaker=Fish, croaker', 'Hake=Hake, flesh only, grilled', 'Trout=Fish, trout, grilled', 'Smoked fish=Fish, smoked', 'Stockfish=Cod, dried, salted, boiled'],
    dishes: ['Fried fish=Fish, cod, fried', 'Grilled fish=Fish, cod, grilled', 'Fish curry', 'Fish soup', 'Fish pie', 'Fish cakes=Fishcakes, white fish, coated in breadcrumbs, baked', 'Fish fingers=Fish fingers, cod, grilled/baked'],
    world: ['Fish and chips', 'Banku and tilapia', 'Kenkey with fried fish and shito', 'Thieboudienne', 'Escovitch fish', 'Ceviche', 'Fish amok', 'Kerala fish curry', 'Fisherman soup', 'Attiéké with grilled fish', 'Fish tacos', 'Moqueca', 'Cou-cou and flying fish', 'Chambo with nsima and greens', 'Fijian fish curry', 'Bouillabaisse'],
    main: /^fish\b/i,
  },
  pasta: {
    basic: ['Pasta=Pasta, cooked'],
    varieties: ['Spaghetti=Pasta, white, spaghetti, dried, boiled in unsalted water', 'Macaroni', 'Penne~Pasta, cooked', 'Wholewheat pasta=Pasta, whole grain, cooked', 'Vegetable pasta=Pasta, vegetable, cooked', 'Fresh pasta=Pasta, fresh-refrigerated, plain, cooked', 'Egg pasta=Pasta, homemade, made with egg, cooked', 'Gluten-free pasta=Pasta, gluten free'],
    dishes: ['Spaghetti bolognese', 'Mac and cheese', 'Pasta with tomato sauce', 'Lasagne', 'Chicken pasta', 'Tuna pasta', 'Pasta salad', 'Creamy chicken pasta'],
    world: ['Spaghetti carbonara', 'Pasta al pesto', 'Pasta aglio e olio', 'Pastitsio', 'Koshari', 'Pasta e fagioli', 'Pancit', 'Käsespätzle', 'Pasta alla norma', 'Jollof spaghetti=Jollof spaghetti (Burkina Faso)*: spaghetti in vegetable sauce'],
    main: /^(pasta|spaghetti|macaroni)\b/i,
  },
  noodles: {
    basic: ['Noodles=Noodles, cooked'],
    varieties: ["Instant noodles=Instant noodles (Indomie), made from wheat flour, previously fried and dried, without flavouring, boiled and drained*", 'Egg noodles=Noodles, egg, enriched, cooked', 'Rice noodles=Rice noodles, cooked', 'Udon noodles', 'Soba noodles=Noodles, japanese, soba, cooked', 'Wholegrain noodles=Noodles, whole grain, cooked', 'Glass noodles=Noodles, chinese, cellophane or long rice (mung beans), dehydrated'],
    dishes: ['Chicken noodle soup', 'Vegetable stir fry with noodles', 'Chow mein=Noodles, chow mein', 'Noodle salad', 'Buttered noodles'],
    world: ['Pad thai=Pad Thai, NFS', 'Ramen=Ramen bowl, NFS', 'Pho ga', 'Japchae', 'Pancit', 'Mie goreng', 'Dan dan noodles', 'Laksa', 'Hakka noodles', 'Lagman', 'Boat noodles', 'Lanzhou beef noodle soup', 'Mauritian fried noodles'],
    main: /^(noodles|rice noodles)\b/i,
  },
  potato: {
    basic: ['Potato=Potato, boiled, from fresh, peel not eaten, no added fat'],
    varieties: ['Baked potato=Potato, baked, NFS', 'Mashed potato=Potato, mashed, NFS', 'Roast potatoes', 'Chips and fries=Potato, french fries, NFS', 'Hash browns=Potato, hash brown, NFS', 'Sweet potato=Sweet potato, cooked, baked in skin, flesh, without salt', 'Potato, raw=Potatoes, flesh and skin, raw'],
    dishes: ['Potato salad', 'Potato wedges', 'Loaded baked potato', 'Leek and potato soup', 'Potato croquettes', 'Jacket potato with beans and cheese', 'Mashed potatoes with sausages'],
    world: ['Aloo gobi', 'Potato pierogi', 'Rösti', 'Gnocchi=Gnocchi, potato', 'Poutine', 'Patatas bravas', 'Papa a la huancaína', 'German potato salad', 'Irio', 'Llapingachos', 'Tortilla española', 'Batata harra', 'Gratin dauphinois'],
    main: /^potato/i,
  },
  beef: {
    basic: ['Beef=Beef, NFS'],
    varieties: ['Beef steak=Beef, steak, NFS', 'Minced beef=Beef, mince, stewed', 'Roast beef=Beef, roast', 'Corned beef=Beef, corned beef, canned', 'Beef ribs=Beef, shortribs', 'Beef liver', 'Tripe'],
    dishes: ['Beef stew with potatoes', 'Beef burger=Hamburger, NFS', 'Beef curry', 'Cottage pie', 'Beef stir-fry', 'Chili con carne=Chilli con carne, homemade'],
    world: ['Bulgogi', 'Beef rendang', 'Beef bourguignon', 'Bobotie', 'Lomo saltado', 'Beef stroganoff', 'Ropa vieja', 'Beef pho', 'Goulash', 'Nyama choma', 'Kitfo', 'Carne asada plate', 'Beef tagine', 'Sauerbraten', 'Suya'],
    main: /^beef\b/i,
  },
  milk: {
    basic: ['Milk=Milk, whole'],
    varieties: ['Semi-skimmed milk=Milk, reduced fat (2%)', 'Low-fat milk=Milk, low fat (1%)', 'Skimmed milk=Milk, fat free (skim)', 'Lactose-free milk=Milk, lactose free, whole', 'Evaporated milk=Milk, evaporated, whole', 'Condensed milk=Milk, condensed, sweetened', 'Powdered milk=Milk, dry, not reconstituted', 'Goat milk=Goat milk', 'Soy milk=Soy milk, unsweetened', 'Almond milk', 'Oat milk=Oat milk', 'Coconut milk=Coconut milk'],
    dishes: ['Milkshake', 'Hot chocolate', 'Rice pudding', 'Cornflakes with milk', 'Tea with milk and sugar'],
    world: ['Masala chai', 'Kheer', 'Tres leches cake', 'Horchata', 'Dulce de leche', 'Arroz con leche', 'Thai iced tea', 'Melktert'],
  },
};
/** The plain food for groups that keep their list of types in varieties.ts. */
const BASIC: Record<string, string> = {
  goat: 'Goat', lamb: 'Lamb, NS as to cut', pork: 'Pork, NFS', turkey: 'Turkey, NFS', cheese: 'Cheese, NFS', yogurt: 'Yogurt, NFS', tea: 'Tea, hot, leaf, black', coffee: 'Coffee, brewed', pizza: 'Pizza, cheese and tomato, retail', oil: 'Vegetable oil, NFS', soup: 'Soup, NFS', burger: 'Hamburger, NFS',
};

/** Groups that are dishes themselves: a table entry there is another dish, not a variety of a basic food. */
const DISH_GROUPS = /^(soup|stew|curry|salad|sandwich|wrap|pizza|burger|dessert|cake|snack|breakfast|dumplings|vegan|vegetarian|porridge|smoothie)$/;

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const own = (f: Food) => f.name.split(' (')[0];
/** A generated version of another dish ("… with goat", "Vegan …"): real, but listed after the dishes people know. */
const derived = (f: Food) => /version of |, served with /.test(`${f.sourceNote ?? ''} ${f.name}`) || /^(vegan|vegetarian) /i.test(f.name) || (!dishPlace(f.name) && !!dishPlace(own(f).split(' with ')[0]));
/** The same dish under two names ("Fried rice, Nigerian style" / "Nigerian fried rice") gives the same key. */
const keysSeen = new Map<string, string>();
const sameKey = (name: string): string => { let k = keysSeen.get(name); if (k == null) { k = makeKey(name); keysSeen.set(name, k); } return k; };
const makeKey = (name: string) => [...new Set(norm(name).split(' ').filter((w) => !/^(style|homemade|traditional|classic|the|and|with|of|a|in|on|party|dish|cooked|plain)$/.test(w)).map((w) => w.replace(/(?<=[a-z]{3})s$/, '')))].sort().join(' ');
/** Table entries that differ only in how they were measured (salt, enrichment, fat not specified) are one food to a person. */
const tableKey = (f: Food) => norm(f.name.replace(/\([^)]*\)|\*/g, ' ')).replace(/\b(nfs|ns as to [a-z ]*|with(out)? (added )?salt|with salt added|salt added|no added fat|fat added|made with (oil|butter|margarine)( or margarine)?|cooked with fat|(un)?enriched|(un)?fortified|as ingredient|as part of a recipe|average|drained|mature seeds|regular|in unsalted water|boiled|nlea serving|all types|flesh only|flesh|fresh|tuber|fruit|peeled|baby|mature( english)?|frozen|unprepared|lean|and)\b/g, ' ').replace(/\s+/g, ' ').trim();

interface Known { food: Food; name: string; place: { country: string; region: Region } | null; main: string; derived: boolean }
interface Index { exact: Map<string, Food>; alias: Map<string, Food>; /** "Milkshake" → "Milkshake, vanilla": only for the names listed above. */ short: Map<string, Food>; dishes: Known[] }
let built: { from: unknown; index: Index } | null = null;
function index(): Index {
  const pool = searchPool();
  if (built?.from === pool) return built.index;
  const exact = new Map<string, Food>(), alias = new Map<string, Food>(), short = new Map<string, Food>(), dishes: Known[] = [];
  const put = (m: Map<string, Food>, k: string, f: Food) => { if (k && !m.has(k)) m.set(k, f); };
  for (const { food: f } of pool) {
    put(exact, f.name.toLowerCase(), f);
    if (f.source !== 'recipe') continue;
    const ingredients = parseNote(f.sourceNote).ingredients;
    dishes.push({ food: f, name: own(f), place: dishPlace(f.name) ?? dishPlace(own(f).split(' with ')[0]), main: ingredients.reduce((a, b) => (b.grams > a.grams ? b : a), { grams: 0, name: '' }).name, derived: derived(f) });
  }
  // Dishes people know win a name over generated versions of them; a dish's own name wins over another's nickname.
  const known = [...dishes].sort((a, b) => Number(a.derived) - Number(b.derived));
  for (const d of known) put(alias, norm(d.name), d.food);
  for (const d of known) for (const a of d.food.aliases ?? []) put(alias, norm(a), d.food);
  for (const d of known) if (!d.derived && d.name.includes(',')) put(short, norm(d.name.split(',')[0]), d.food);
  built = { from: pool, index: { exact, alias, short, dishes } };
  return built.index;
}

const EATEN_COOKED = /\b(chicken|beef|goat|lamb|pork|turkey|fish|mince|shrimp|prawns?|liver|rice|beans|pasta)\b/i;
/** The record for a listed name; null when the database has none that really is that food. */
/** Exported for the test that every listed name has a real record. */
export function resolve(entry: string): OrderedRow | null {
  const { exact, alias, short } = index();
  const [, label, how, record] = /^([^=~]+)(?:([=~])(.+))?$/.exec(entry)!;
  const named = !record && exact.get(TABLE_NAME[label.toLowerCase()]?.toLowerCase());
  if (named) return { food: named, label };
  if (record) { const food = exact.get(record.toLowerCase()); return food ? { food, label, ...(how === '~' && { near: 'closest record' }) } : null; }
  const dish = alias.get(norm(label)) ?? short.get(norm(label));
  if (dish) return { food: dish, country: dishPlace(dish.name)?.country };
  // A table entry, only when it's that food and not something made with it (a roast beef sandwich isn't roast beef).
  const hit = searchFoods(label, { limit: 1 })[0];
  const made = /\b(sandwich|pudding|burger|pie|cake|wrap|topping|sauce|sticks|dinner|hash|toast|salad|soup|stew|flavou?red|flour|dry mix|curry|biryani|drink|juice|powder|dried)\b/i;
  const extra = hit && (hit.name.match(made)?.[0].toLowerCase() ?? (hit.state === 'raw' && EATEN_COOKED.test(hit.name) ? 'raw' : undefined));
  return hit && hit.source !== 'recipe' && matchIsConfident(label, hit, true) && !(extra && !label.toLowerCase().includes(extra)) ? { food: hit, label } : null;
}

const REGION_ORDER: (Region | '')[] = ['Africa', 'Asia', 'Middle East', 'North America & Caribbean', 'South America', 'Europe', 'Oceania', ''];
/** One from each part of the world in turn, so no region fills the list. */
function mixRegions(list: Known[]): Known[] {
  const lanes = REGION_ORDER.map((r) => {
    // Within a region, a different country each time where possible.
    const by = new Map<string, Known[]>();
    for (const d of list) if ((d.place?.region ?? '') === r) by.set(d.place?.country ?? '', [...(by.get(d.place?.country ?? '') ?? []), d]);
    const out: Known[] = [];
    for (let i = 0; [...by.values()].some((l) => l[i]); i++) for (const l of by.values()) if (l[i]) out.push(l[i]);
    return out;
  });
  const out: Known[] = [];
  for (let i = 0; lanes.some((l) => l[i]); i++) for (const l of lanes) if (l[i]) out.push(l[i]);
  return out;
}

/** Other everyday words for a food with its own list of kinds. */
const SAME_AS: Record<string, string> = { nan: 'naan', 'naan bread': 'naan', 'nan bread': 'naan', chapatti: 'chapati', parantha: 'paratha', 'pita bread': 'pita', pitta: 'pita', 'fizzy drink': 'soft drink', 'soda pop': 'soda', pop: 'soda', 'soft-drink': 'soft drink', coke: 'cola', 'boba tea': 'bubble tea', boba: 'bubble tea', 'ice tea': 'iced tea', 'milk shake': 'milkshake', hotcake: 'pancake', wing: 'chicken wing', icecream: 'ice cream', 'sushi roll': 'sushi', froyo: 'frozen yogurt', 'frozen yoghurt': 'frozen yogurt' };

/** Mixed dishes in the food tables ("Paella, NFS"): a search for one is a search for that dish. */
const MIXED = /mixed|dishes|meals|entrees|restaurant|fast foods|pizza|sandwich/i;
const stem = (w: string) => w.toLowerCase().replace(/oes$/, 'o').replace(/ies$/, 'y').replace(/([^s])s$/, '$1');

/**
 * Results for a broad search in the fixed order, or null when the search is for one particular food or
 * dish (use `searchInOrder`, which puts that food first).
 */
export function searchSections(query: string, opts: SearchOptions = {}): OrderedSection[] | null {
  const q = query.trim().toLowerCase().replace(/\s+/g, ' ');
  // A powder is its own food, not a kind of what it's named after ("protein powder" used to list chicken).
  if (!q || / powder$/.test(q)) return null;
  const { exact, alias, dishes } = index();
  const group = groupOf(q);
  const found = searchFoods(q, { ...opts, limit: 400 });
  // An ingredient without its own list ("spinach", "okra"): one word the food tables use as a food's main name.
  const w = SAME_AS[stem(group ?? q)] ?? stem(group ?? q);
  const kinds = Object.hasOwn(TYPES, w) ? TYPES[w] : undefined;
  // "Orange" is the fruit first, then its kinds, even though a dish also goes by that name.
  const isWord = !group && !kinds && !q.includes(' ') && (!alias.has(q) || (everydayFood(q) ?? { source: 'recipe' }).source !== 'recipe') && found.some((f) => f.source !== 'recipe' && new RegExp(`^${w.replace(/[^a-z]/g, '.')}(e?s)?(,|$)`, 'i').test(f.name) && !MIXED.test(f.category));
  if (!group && !isWord && !kinds) return null;

  const g = group ? G[group] : undefined;
  const rows: Record<Tier, OrderedRow[]> = { basic: [], varieties: [], dishes: [], world: [], more: [] };
  const ids = new Set<string>(), keys = new Set<string>();
  const bases = new Set<string>();
  const base = (f: Food) => sameKey(own(f).split(/ with |, served/)[0]);
  const add = (tier: Tier, r: OrderedRow | null, listed = false) => {
    if (!r) return;
    const k = r.food.source === 'recipe' ? `r:${sameKey(own(r.food))}` : `t:${tableKey(r.food)}`;
    // The same food is listed once. A type with no record of its own ("Jasmine rice") may share its closest one.
    if (!r.near && (ids.has(r.food.id) || (!listed && !r.label && keys.has(k)))) return;
    // "Goat karahi with rice / with naan / with chapati" is one dish here; the other plates are under the extra entries.
    if (!listed && r.food.source === 'recipe' && bases.has(base(r.food))) return;
    // A closest record (jasmine rice) doesn't stop that record's own row (white rice) from showing.
    if (!r.near) { ids.add(r.food.id); keys.add(k); }
    if (r.food.source === 'recipe') bases.add(base(r.food));
    rows[tier].push(r);
  };
  const tierOf = (r: OrderedRow): Tier => (r.food.source !== 'recipe' ? (DISH_GROUPS.test(group ?? '') ? 'dishes' : 'varieties') : r.country ? 'world' : 'dishes');

  if (g) {
    for (const t of ['basic', 'varieties', 'dishes', 'world'] as const) for (const e of g[t]) add(t, resolve(e), true);
    if (rows.basic[0]) rows.basic[0].label = asTyped(q);
  } else if (kinds) {
    // The word exactly as typed, then its kinds under the names people use.
    const plain = kinds.basic && exact.get(kinds.basic.toLowerCase());
    if (plain) add('basic', { food: plain, label: asTyped(q) }, true);
    for (const e of kinds.types) add('varieties', resolve(e), true);
  } else {
    const plain = group ? (BASIC[group] ? exact.get(BASIC[group].toLowerCase()) ?? resolve(BASIC[group])?.food : undefined) : everydayFood(q) ?? found.find((f) => f.source !== 'recipe');
    if (plain) add('basic', { food: plain, label: asTyped(q) });
    for (const o of group ? varietiesFor(q)!.options : []) { if (norm(o.label) === `${group} meat`) continue; const r = resolve(o.note ? o.q : o.label); if (r) { const row = o.note ? { ...r, label: o.label, near: o.note } : r; add(tierOf(row), row); } }
  }

  // Everything else the database has, sorted onto the same shelves.
  const word = new RegExp(`\\b${w.replace(/[^a-z ]/g, '.')}(e?s)?\\b`, 'i');
  const about = dishes.filter((d) => !d.derived && (word.test(d.name.split(/ with | and |, /)[0]) || (!!g?.main && !!d.place && g.main.test(d.main))));
  const plainFirst = (a: Known, b: Known) => a.name.split(' ').length - b.name.split(' ').length || a.name.length - b.name.length;
  for (const d of mixRegions(about.filter((x) => x.place).sort((a, b) => Number(word.test(b.name)) - Number(word.test(a.name)) || plainFirst(a, b)))) add('world', { food: d.food, country: d.place!.country });
  for (const d of about.filter((x) => !x.place).sort(plainFirst)) add('dishes', { food: d.food });
  for (const f of found) {
    if (ids.has(f.id)) continue;
    const table = f.source !== 'recipe' && f.source !== 'custom';
    // A type of the food by its table name ("Rice, red, cooked"), eaten form only; the rest are entries for looking up exact figures.
    const type = !g && !kinds && (isWord || (!!BASIC[group ?? ''] && !DISH_GROUPS.test(group ?? ''))) && table && f.state !== 'dry' && new RegExp(`^${w.replace(/[^a-z]/g, '.')}(e?s)?,`, 'i').test(f.name) && !keys.has(`t:${tableKey(f)}`) && rows.varieties.length < 8;
    if (type) add('varieties', { food: f });
    else { ids.add(f.id); rows.more.push({ food: f }); }
  }
  // The person's own foods come first among the extra entries.
  rows.more.sort((a, b) => Number(b.food.source === 'custom') - Number(a.food.source === 'custom'));
  return (['basic', 'varieties', 'dishes', 'world', 'more'] as const).map((tier) => ({ tier, rows: rows[tier] })).filter((s) => s.rows.length);
}

/** "sweet potato" → "Sweet potato": the first result carries the name people searched for. */
export const asTyped = (q: string) => q.charAt(0).toUpperCase() + q.slice(1);

/** The plain food someone typed the name of ("almonds"), or nothing when it's a dish or a product. */
export function plainFood(query: string): Food | undefined {
  return everydayFood(query) ?? (searchSections(query) ? undefined : plainRecord(query));
}

/** One list in the same order. For a particular dish: that dish, its country versions, then everything else that matches. */
export function searchInOrder(typed: string, opts: SearchOptions = {}): Food[] {
  const said = inEnglish(typed), query = /^fries$/i.test(said.trim()) ? 'french fries' : said; // "arroz", "poulet", "牛奶"
  if (isAlcoholic(query)) return []; // Not in Nutivili, so no guess at another food either.
  const limit = opts.limit ?? 60, list = ordered(query, opts), plain = everydayFood(query) ?? (searchSections(query, opts) ? undefined : plainRecord(query));
  // "Almonds" is almonds, before almond cookies and chocolate-covered almonds.
  if (!plain || (opts.state && opts.state !== 'all' && plain.state !== opts.state)) return list;
  // Then its other records, and only then dishes: "kiwi" isn't followed by kiwi shrimp, nor "fries" by fried eggs.
  const rest = list.filter((f) => f.id !== plain.id), one = plain.source !== 'recipe' && !query.trim().includes(' ') && !searchSections(query, opts);
  const root = stem(query.trim().toLowerCase()).replace(/[^a-z]/g, '.'), word = new RegExp(`\\b${root}${root.length > 4 ? '' : '(y|e?s)?\\b'}`, 'i');
  const place = (f: Food) => (f.source === 'custom' ? 0 : (word.test(f.name) ? 0 : 2) + (f.source === 'recipe' ? 2 : 1));
  return [plain, ...(one ? rest.map((f, i) => ({ f, i })).sort((a, b) => place(a.f) - place(b.f) || a.i - b.i).map((x) => x.f) : rest)].slice(0, limit);
}

/** More plain foods by the name people type, where a dish with that word in it would come first ("ricotta hotcakes"), or a raw or dry record would. */
const PLAIN_MORE = [
  'Ricotta=Cheese, ricotta, whole milk', 'Sour cream=Cream, sour, cultured', 'Black pepper=Spices, pepper, black', 'Rye bread=Bread, rye', 'Soybeans=Soybeans, mature cooked, boiled, without salt',
  'Broad beans=Beans, broad, whole, boiled in unsalted water', 'Fava beans=Broadbeans (fava beans), mature seeds, cooked, boiled, without salt', 'Mung beans=Mung beans, mature seeds, cooked, boiled, without salt',
  'White beans=Beans, white, mature seeds, cooked, boiled, without salt', 'Navy beans=Beans, navy, mature seeds, cooked, boiled, without salt', 'Collard greens=Collards, cooked, boiled, drained, without salt', 'Collards=Collards, cooked, boiled, drained, without salt',
  'Soba=Noodles, japanese, soba, cooked', 'Soba noodles=Noodles, japanese, soba, cooked', 'Gnocchi=Gnocchi, potato', 'Farro=Spelt, cooked', 'Spelt=Spelt, cooked', 'English muffin=English muffins, plain, enriched, without calcium propionate(includes sourdough)',
  'Golden syrup=Syrup, golden', 'Treacle=Treacle, black', 'Sushi rice=Rice, white, short-grain, enriched, cooked', 'Iced tea=Tea, iced, bottled, black', 'Scallops=Scallops, steamed or boiled', 'Leek=Leeks, (bulb and lower leaf-portion), cooked, boiled, drained, without salt', 'Leeks=Leeks, (bulb and lower leaf-portion), cooked, boiled, drained, without salt',
  'Snow peas=Peas, edible-podded, boiled, drained, without salt', 'Cheesecake=Cheesecake, plain', 'Cookies=Cookie, NFS', 'Potato salad=Potato salad, home-prepared', 'Pate=Pate, liver',
  // The ordinary kind first, not a fish, goat or lamb version (743 searches, 1 January 2027).
  'Caesar salad=Chicken Caesar salad', 'Greek salad=Greek salad', 'Fried rice=Egg fried rice', 'Spring rolls=Spring rolls, vegetable', 'Spring roll=Spring rolls, vegetable', 'Chow mein=Chicken chow mein', 'Ramen=Shoyu ramen', 'Pad thai=Pad Thai, NFS', 'Jamaican patty=Jamaican beef patty', 'Meat pie=Aussie meat pie', 'Crepe=Crepe, plain', 'Crepes=Crepe, plain', 'Quark=Cheese, Quark', 'Kofte=Kofta, beef, homemade', 'Kofta=Kofta, beef, homemade', 'Green curry=Thai green curry with chicken', 'Thai green curry=Thai green curry with chicken', 'Schnitzel=Wiener schnitzel', 'Tempura=Shrimp tempura', 'Khao niao=Rice, white, cooked, glutinous', 'Yorkshire pudding=Yorkshire pudding, made with semi-skimmed milk, homemade', 'Yorkshire puddings=Yorkshire pudding, made with semi-skimmed milk, homemade', 'Machboos=Machboos, Qatar', 'Roti trinidad=Chicken roti, Trinidad', 'Vegemite=Spread, yeast, vegemite', 'Expresso=Espresso', 'Picanha=Picanha steak', 'Poke bowl=Poke bowl, Hawaiian', 'Ceasar salad=Chicken Caesar salad', 'Milo=Milo drink', 'Weet bix=Weet-Bix (breakfast cereal), unfortified', 'Weet-bix=Weet-Bix (breakfast cereal), unfortified',
  'Sorghum=Sorghum, whole grains, boiled* (as part of a recipe)',
  'Olives=Olives, NFS', 'Fries=Potato, french fries, NFS', 'French fries=Potato, french fries, NFS', 'Mince=Beef, ground', 'Beef mince=Beef, ground', 'Clementine=Clementine, raw', 'Crisps=Potato chips, plain',
];
let plainNames: Map<string, string> | undefined;
/** The plain record for an everyday food's own name, as listed under Simple foods ("almonds", "feta"). */
export function everydayFood(query: string): Food | undefined {
  plainNames ??= new Map([...PLAIN_MORE, ...SIMPLE_GROUPS.flatMap((g) => g.foods)].map((e) => [sameKey(e.split('=')[0]), e]));
  const entry = plainNames.get(sameKey(query));
  return entry ? resolve(entry)?.food : undefined;
}

function ordered(query: string, opts: SearchOptions): Food[] {
  const limit = opts.limit ?? 60;
  const sections = searchSections(query, opts);
  if (sections) return [...new Map(sections.flatMap((s) => s.rows.map((r) => [r.food.id, r.food] as const))).values()].slice(0, limit);
  const found = searchFoods(query, { ...opts, limit: Math.max(limit, 120) });
  const q = norm(query), want = new Set(sameKey(query).split(' ').filter(Boolean));
  const dish = index().alias.get(q);
  // Not a dish ("brown rice", "chicken breast"): the usual best-match order.
  if (!want.size || !(dish || (found[0] && (found[0].source === 'recipe' || MIXED.test(found[0].category))))) return found.slice(0, limit);
  const rank = (f: Food): number => {
    if (f.id === (dish ?? found[0]).id || f.source === 'custom') return 0;
    if (f.source !== 'recipe') return 4;
    if (derived(f) || / with | and /.test(own(f))) return 3;
    // "Jollof rice, Ghanaian style", "Nasi goreng (indonesian fried rice)": the dish itself, as made somewhere.
    const fits = (n: string) => { const words = sameKey(n).split(' '); return [...want].every((x) => words.includes(x)) && words.length - want.size <= 2; };
    // Its own name first, then dishes only nicknamed that ("Fideuà", a noodle paella).
    if (fits(own(f))) return dishPlace(f.name) || /style$/i.test(own(f)) ? 1 : 1.5;
    return (f.aliases ?? []).some(fits) ? 2 : 3;
  };
  const seen = new Set<string>();
  return [...(dish ? [dish] : []), ...found.filter((f) => f.id !== dish?.id)].map((f, i) => ({ f, i, r: rank(f) })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.f)
    .filter((f) => { if (f.source !== 'recipe') return true; const k = sameKey(own(f)); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, limit);
}
/** For the same test. */
export const listedNames = (): string[] => [...Object.values(G).flatMap((g) => [...g.basic, ...g.varieties, ...g.dishes, ...g.world]), ...Object.values(TABLE_NAME).map((n) => `x=${n}`), ...Object.values(BASIC).map((n) => `x=${n}`)];
