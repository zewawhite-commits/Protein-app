/**
 * Country by country (all 195 countries plus territories with their own food culture).
 * Each country lists its dishes: ones already in the database (by name) and new ones built
 * here from official records (one serving each; ingredients "key:grams"). The list is written
 * to src/data/countryDishes.json so searching a country shows its dishes.
 * Desserts and drinks are non-alcoholic; vegan / vegetarian versions are their own dishes.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { RECIPES, K as BASE } from './recipes-global.mjs';

const K = {
  ...BASE,
  millet: 'Millet, cooked', barley: 'Barley, pearled, cooked', buckwheat: 'Buckwheat groats, roasted, cooked', rye_bread: 'Bread, rye',
  herring: 'Fish, herring, Atlantic, cooked, dry heat', kipper: 'Fish, herring, Atlantic, kippered', smoked_salmon: 'Fish, salmon, chinook, smoked',
  sardine: 'Fish, sardine, Atlantic, canned in oil, drained solids with bone', trout: 'Fish, trout, rainbow, farmed, cooked, dry heat', haddock: 'Fish, haddock, cooked, dry heat',
  black_tea: 'Beverages, tea, black, brewed, prepared with tap water', coffee: 'Beverages, coffee, brewed, prepared with tap water', green_tea: 'Beverages, tea, green, brewed, regular',
  coconut_water: 'Coconut water', roselle: 'Roselle, raw', cocoa_powder: 'Cocoa, dry powder, unsweetened', rice_flour: 'Rice flour, white', pistachio: 'Pistachio nuts, NFS',
  hazelnut: 'Hazelnuts', coconut_meat: 'Nuts, coconut meat, raw', condensed: 'Milk, canned, condensed, sweetened', evaporated: 'Milk, canned, evaporated, with added vitamin A',
  gelatine: 'Gelatine', guava: 'Guava, raw', passion: 'Passionfruit, raw', lychee: 'Litchis, raw', watermelon: 'Watermelon, raw', blueberries: 'Blueberries, raw',
  raspberries: 'Raspberries, raw', cherries: 'Cherries, raw', peach: 'Peaches, yellow, raw', pear: 'Pears, raw', figs: 'Figs, raw', prunes: 'Plums, dried (prunes), uncooked',
  apricot_dried: 'Apricots, dried', amaranth: 'Amaranth grain, cooked', teff: 'Teff, cooked', fonio: 'Fonio, white, whole grains, raw', sorghum: 'Sorghum, grain, uncooked',
  kefir: 'Kefir', ice_cream: 'Ice creams, vanilla', choc_ice_cream: 'Ice creams, chocolate', sorbet: 'Sorbet', sponge: 'Cake, sponge', shortbread: 'Shortbread',
  molasses: 'Molasses', ripe_plantain: 'Plantains, yellow, baked', lamb_leg: 'Lamb, leg joint, roasted, lean', sugarcane: 'Sugar cane beverage', breadfruit_cooked: 'Breadfruit, cooked', dill: 'Dill weed, fresh',
  hummus: 'Hummus, home prepared', edamame: 'Edamame, cooked', chia: 'Chia seeds', rice_cake: 'Rice cake', cornflakes: 'Cereal, corn flakes, plain',
  halloumi: 'Cheese, Halloumi', cantaloupe: 'Melons, cantaloupe, raw', grapes: 'Grapes, american type (slip skin), raw', kiwi: 'Kiwifruit, green, raw',
  orange: 'Oranges, raw, all commercial varieties', popcorn: 'Snacks, popcorn, air-popped', marshmallow: 'Marshmallows', nutella: 'Chocolate-flavored hazelnut spread', egg_white: 'Egg, white, cooked, no added fat', root_beer: 'Beverages, carbonated, root beer',
  // Added for the Wikipedia world-dish check (national dishes, street foods, breakfast foods).
  rabbit: 'Game meat, rabbit, domesticated, composite of cuts, cooked, stewed', octopus: 'Mollusks, octopus, common, cooked, moist heat',
  blood_sausage: 'Blood sausage', fish_balls: 'Fish balls, steamed', rye_flour: 'Rye flour, medium', pork_hock: 'Pork, ham hocks',
  buckwheat_flour: 'Buckwheat flour, whole-groat', sago: 'Sago, cooked in water, no added salt', tofu_fried: 'Tofu, fried', mung_beans: 'Mung beans, cooked',
  currants: 'Currants, dried', sultanas: 'Sultanas', sev: 'Sev/ganthia, homemade', chutney: 'Chutney',
  herring_pickled: 'Herring, pickled', sweet_bean_paste: 'Bean paste, sweetened',
  // Grilled vegetables, dips and tempura on mixed plates.
  garlic_sauce: 'Garlic sauce', tomato_grilled: 'Tomatoes, standard, grilled, flesh and seeds only', tzatziki_dip: 'Tzatziki dip', red_pepper_cooked: 'Peppers, sweet, red, cooked, boiled, drained, without salt', veg_tempura: 'Vegetable tempura',
};

const norm = (n) => n.toLowerCase().split(' (')[0].normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();
const dbNames = JSON.parse(readFileSync(new URL('../public/data/foods.json', import.meta.url), 'utf8')).foods.filter((r) => r[10] !== 'r').map((r) => r[1]);
const known = new Map([...dbNames.map((n) => [norm(n), n]), ...RECIPES.map((r) => [norm(r.name), r.name])]);
const NEW = [];
const preferred = [];
const made = new Map(); // shown names of dishes built here, so 'X (y)' and 'X, y' are not made twice
const coverage = {};
const missingRefs = [];

/** One country: its demonym and dishes. "=Name" = already in the database; otherwise [name, "key:g ...", "alias; alias", unit]. */
/** Word-set key ("Cake, chocolate" = "Chocolate cake"), so a new everyday dish never shadows a real measured record. */
const wkey = (n) => norm(n.replace(/,/g, ' ')).split(' ').filter(Boolean).sort().join(' ');
const realByWords = new Map();
for (const n of dbNames) { const segs = n.split(' (')[0].split(', '); for (const k of [wkey(segs.join(' ')), wkey(segs.slice(0, 2).join(' '))]) if (k && !realByWords.has(k)) realByWords.set(k, n); }
const PREFER_REAL = new Set();
/** Same check against dishes already built ("Khinkali, mushroom" = "Mushroom khinkali"): no near-duplicates. */
const dishByWords = new Map(RECIPES.map((r) => [wkey(r.name), r.name]));
const KEEP_OURS = new Set(['Scrambled eggs', 'Mashed potatoes', 'Chicken nuggets', 'Potato salad', 'Rice salad', 'Chocolate milk', 'Potato wedges', 'Chicken and vegetable soup', 'Chicken rice soup', 'Mushroom soup']);

function C(country, demonym, dishes, region) {
  const list = (coverage[country] ??= { demonym, region, dishes: [] });
  for (const d of dishes) {
    if (typeof d === 'string') {
      const name = d.slice(1);
      const hit = known.get(norm(name));
      if (hit) list.dishes.push(hit.split(' (')[0]); else missingRefs.push(`${country}: ${name}`);
      continue;
    }
    const [rawName, spec, aliases = '', unit = 'serving'] = d;
    const name = rawName.replace(/\s*\(([^)]+)\)/g, ', $1'); // brackets are read as other names by the app
    const real = PREFER_REAL.has(rawName) ? realByWords.get(wkey(rawName)) ?? dishByWords.get(wkey(rawName)) : undefined;
    if (real) { list.dishes.push(real.split(' (')[0]); if (realByWords.get(wkey(rawName)) === real) preferred.push(`${rawName} -> ${real}`); continue; }
    const seen = known.get(norm(rawName)) ?? made.get(norm(name));
    if (seen) { list.dishes.push(seen.split(' (')[0]); continue; }
    const ingredients = spec.trim().split(/\s+/).map((t) => { const [k, g] = t.split(':'); if (!K[k]) throw new Error(`${country} / ${name}: unknown key ${k}`); return [K[k], Number(g)]; });
    const total = ingredients.reduce((s, [, g]) => s + g, 0);
    const al = [...aliases.split(';').map((x) => x.trim()).filter(Boolean)];
    NEW.push({ name, cuisine: demonym, aliases: al, yield: total, ingredients,
      portions: [[`1 ${unit}`, Math.round(total)], [`1 small ${unit}`, Math.round(total * 0.7)], [`1 large ${unit}`, Math.round(total * 1.35)]] });
    known.set(norm(rawName), name);
    made.set(norm(name), name);
    if (!dishByWords.has(wkey(name))) dishByWords.set(wkey(name), name);
    list.dishes.push(name);
  }
}

// ======================= AFRICA (54) =======================
const AF = 'Africa';
C('Algeria', 'Algerian', ['=Chorba', '=Chakhchoukha', '=Mhajeb', '=Couscous royale', ['Garantita', 'chickpea_flour:80 water:150 oil:15 egg:20 salt:2', 'karantika; calentica', 'slice'], ['Dolma (Algerian)', 'zucchini:200 beef_mince:80 rice:40 tomato_canned:80 onion:20 oil:10', 'dolma djazairia'], ['Makroudh', 'semolina:60 dates:40 oil:20 honey:15', 'makrout', 'serving (2)'], ['Shakshouka (Algerian)', 'egg:100 tomato:150 red_pepper:60 onion:30 olive_oil:12', 'chakchouka']], AF);
C('Angola', 'Angolan', ['=Muamba de galinha', ['Funge', 'cassava_cooked:250 water:50', 'funje; cassava porridge', 'portion'], ['Calulu', 'fish:150 okra:60 spinach:60 tomato:50 palm_oil:15 onion:20', 'kalulu fish stew'], ['Mufete', 'fish:180 cowpeas:120 sweet_potato:100 plantain:80 palm_oil:10', 'grilled fish with beans angola', 'plate'], ['Cocada amarela', 'coconut_meat:60 sugar:30 egg:20', 'angolan coconut pudding', 'portion']], AF);
C('Benin', 'Beninese', [['Amiwo', 'cornmeal:100 tomato_paste:20 tomato:50 onion:20 oil:15 chicken_thigh:100 water:150', 'red corn paste with chicken', 'plate'], ['Pâte with gboma sauce', 'cornmeal:100 water:200 spinach:100 palm_oil:15 fish:80', 'akassa; gboma dessi', 'plate'], ['Kuli-kuli (Benin)', 'peanuts:50 oil:5', 'peanut crunch', 'portion'], ['Ago glain', 'crab:150 tomato:60 onion:20 palm_oil:15', 'crab sauce benin'], '=Akara'], AF);
C('Botswana', 'Botswanan', [['Seswaa with pap', 'beef_brisket:150 salt:2 cornmeal:100 water:200', 'seswaa; chotlho', 'plate'], ['Bogobe jwa lerotse', 'sorghum:60 pumpkin:120 water:150', 'sorghum with melon'], ['Magwinya (Botswana)', 'flour:60 oil:15 sugar:5 water:35', 'fat cakes', 'serving (2)'], ['Morogo with pap', 'spinach:150 onion:20 tomato:40 oil:8 cornmeal:90 water:180', 'wild spinach and pap', 'plate']], AF);
C('Burkina Faso', 'Burkinabè', [['Tô with okra sauce', 'millet:200 okra:100 palm_oil:10 dried_shrimp:5 water:100', 'to; saghbo', 'plate'], ['Riz gras', 'rice:250 tomato_paste:20 beef:80 carrots:30 oil:15', 'fat rice burkina', 'plate'], ['Babenda', 'spinach:120 millet:60 peanuts:20 fish:40', 'babenda leaves'], ['Poulet bicyclette', 'chicken_leg:200 oil:8 chili:3', 'grilled free-range chicken']], AF);
C('Burundi', 'Burundian', [['Boko boko harees', 'chicken_stewed:120 bulgur:150 butter:10', 'burundi wheat and chicken'], ['Beans and plantain (Burundi)', 'kidney:180 plantain:120 palm_oil:10 onion:20', 'ibiharage; burundi beans', 'plate'], ['Ndagala', 'dried_shrimp:0 sardine:100 tomato:50 onion:20 oil:10', 'small fried fish lake tanganyika'], ['Isombe (Burundi)', 'spinach:150 peanuts:25 palm_oil:12 eggplant:40', 'cassava leaves burundi']], AF);
C('Cabo Verde', 'Cape Verdean', [['Cachupa', 'corn:150 kidney:80 pork_shoulder:60 sausage:30 sweet_potato:60 cabbage:40 water:100', 'katxupa; cape verde stew', 'bowl'], ['Pastel com diablo dentro', 'flour:60 tuna:50 onion:15 oil:20', 'cape verdean tuna pastry', 'serving (2)'], ['Buzio', 'clams:150 onion:30 tomato:40 oil:10', 'cape verde conch stew'], ['Pudim de leite (Cabo Verde)', 'milk:80 egg:30 sugar:25', 'cape verde flan', 'slice']], AF);
C('Cameroon', 'Cameroonian', ['=Ndolé', '=Eru soup', '=Achu and yellow soup', '=Koki', ['Poulet DG', 'chicken_thigh:150 plantain_fried:120 carrots:40 green_beans:40 tomato:40 oil:12', 'poulet directeur general', 'plate'], ['Beignets haricots', 'flour:60 oil:15 sugar:5 water:30 kidney:100', 'puff puff and beans cameroon', 'plate']], AF);
C('Central African Republic', 'Central African', [['Gozo with ngunza', 'cassava_cooked:200 spinach:120 palm_oil:12 peanuts:15', 'cassava paste with cassava leaves', 'plate'], ['Kanda ti nyma', 'beef_mince:120 onion:20 rice:150 tomato:40 oil:8', 'meatballs car', 'plate'], ['Makara', 'flour:60 oil:15 sugar:8 water:30', 'car fritters', 'serving (3)']], AF);
C('Chad', 'Chadian', [['Boule with okra sauce', 'millet:200 okra:90 beef:60 oil:10', 'la boule; aiysh', 'plate'], ['Daraba', 'okra:120 eggplant:60 sweet_potato:60 peanut_butter:20 tomato:40', 'chadian vegetable stew'], ['Jarret de boeuf', 'shank:160 onion:30 tomato:40 oil:8', 'chadian beef shank stew']], AF);
C('Comoros', 'Comorian', [['Langouste à la vanille', 'shrimp:160 butter:12 cream:30', 'lobster vanilla comoros'], ['Mataba', 'spinach:150 coconut_milk:60 fish:60', 'cassava leaves in coconut'], ['Pilao (Comoros)', 'rice:250 beef:80 onion:30 oil:12 cardamom:1', 'comorian pilau', 'plate']], AF);
C('Republic of the Congo', 'Congolese', ['=Pondu (cassava leaf stew)', '=Moambe chicken', ['Saka-saka', 'spinach:150 palm_oil:15 peanut_butter:20 dried_shrimp:5', 'saka saka'], ['Poisson salé', 'salt_cod:120 tomato:60 onion:20 oil:12', 'congo salted fish']], AF);
C('Democratic Republic of the Congo', 'Congolese (DRC)', ['=Pondu (cassava leaf stew)', '=Moambe chicken', ['Fufu with liboke fish', 'cassava_cooked:200 fish:150 tomato:40 onion:20 chili:3', 'liboke; fish in leaves', 'plate'], ['Makayabu', 'salt_cod:120 spinach:80 palm_oil:12 onion:20', 'salted fish drc'], ['Chikwanga', 'cassava_cooked:250', 'kwanga; cassava bread', 'portion']], AF);
C("Côte d'Ivoire", 'Ivorian', ['=Attiéké with grilled fish', '=Kedjenou', ['Aloco with egg', 'plantain_fried:200 egg_boiled:50 chili:3 onion:15', 'alloco', 'plate'], ['Sauce graine', 'palm_oil:30 chicken_thigh:120 tomato:40 onion:20 water:100', 'palm nut soup ivory coast'], ['Garba', 'cassava_cooked:200 fish:120 oil:20 chili:5 onion:20', 'attieke garba', 'plate']], AF);
C('Djibouti', 'Djiboutian', [['Skoudehkaris', 'rice:250 lamb:100 tomato:50 onion:30 oil:12 cardamom:1', 'djibouti rice with lamb', 'plate'], ['Fah-fah', 'goat:120 potato:80 kale:40 water:250', 'djiboutian soup', 'bowl'], ['Laxoox (Djibouti)', 'flour:70 water:80 oil:8', 'lahoh; canjeero', 'serving (2)']], AF);
C('Egypt', 'Egyptian', ['=Koshari', '=Ful medames', '=Taameya', '=Molokhia', '=Mahshi', '=Hawawshi', '=Fatta', ['Feteer meshaltet', 'flour:80 butter:30 water:30 honey:10', 'egyptian pastry', 'slice'], ['Om ali', 'puff_pastry:40 milk:120 sugar:20 cream:20 almonds:10 raisins:8', 'egyptian bread pudding', 'bowl'], ['Karkadeh', 'roselle:10 sugar:20 water:250', 'hibiscus tea egypt', 'glass']], AF);
C('Equatorial Guinea', 'Equatoguinean', [['Succotash (Equatorial Guinea)', 'corn:100 kidney:80 tomato:40 onion:20 oil:10', 'equatorial guinea corn and beans'], ['Pepesoup', 'fish:150 chili:5 onion:20 tomato:40 water:250', 'pepper soup equatorial guinea', 'bowl'], ['Chicken in peanut sauce (Equatorial Guinea)', 'chicken_thigh:150 peanut_butter:30 tomato:40 onion:20', 'pollo con salsa de cacahuete']], AF);
C('Eritrea', 'Eritrean', ['=Zigni', '=Injera, Ethiopian bread', '=Shiro', ['Ful (Eritrea)', 'fava:200 tomato:30 onion:20 oil:10 chili:2', 'eritrean ful'], ['Kicha fit-fit', 'flour:80 butter:15 chili_powder:2 yogurt:30', 'kitcha fitfit']], AF);
C('Eswatini', 'Swazi', [['Sishwala with beef stew', 'cornmeal:100 water:200 beef:120 tomato:40 onion:20', 'emasi; swazi porridge', 'plate'], ['Umncweba', 'beef:60 salt:1', 'swazi dried meat', 'portion'], ['Emasi emabele', 'sorghum:60 yogurt:150', 'sour milk with sorghum', 'bowl']], AF);
C('Ethiopia', 'Ethiopian', ['=Injera, Ethiopian bread', '=Doro wat', '=Shiro', '=Tibs', '=Kitfo', '=Misir wat', '=Key wat', '=Gomen', '=Beyaynetu', ['Firfir', 'flour:120 water:80 butter:15 chili_powder:3 onion:30 tomato:30', 'fitfit; injera firfir'], ['Atkilt wat', 'cabbage:120 potato:100 carrots:60 onion:30 oil:12 turmeric:1', 'ethiopian cabbage potato carrot'], ['Ethiopian coffee', 'coffee:120 sugar:5', 'buna', 'cup']], AF);
C('Gabon', 'Gabonese', [['Nyembwe chicken', 'chicken_thigh:160 palm_oil:30 onion:20 tomato:30', 'poulet nyembwe'], ['Atanga with bread', 'bread:60 butter:0 avocado:60', 'safou with bread'], ['Gabonese fish with bananas', 'fish:150 plantain:120 tomato:40 oil:10', 'poisson braisé gabon', 'plate']], AF);
C('The Gambia', 'Gambian', ['=Domoda', ['Benachin', 'rice:250 fish:100 tomato_paste:20 onion:30 oil:15 carrots:30', 'gambian jollof', 'plate'], ['Superkanja', 'okra:150 fish:80 palm_oil:15 onion:20', 'okra soup gambia'], ['Chere', 'millet:200 milk:80 sugar:10', 'gambian couscous']], AF);
C('Ghana', 'Ghanaian', ['=Waakye', '=Banku', '=Kelewele', '=Red red', '=Light soup', '=Groundnut soup', '=Kontomire stew', '=Omo tuo', '=Tuo zaafi', '=Jollof rice, Ghanaian style', '=Fufu and light soup', '=Banku and tilapia', '=Waakye with egg and fish', '=Red red with plantain', ['Kenkey with fried fish and shito', 'cornmeal:200 water:150 fish:120 oil:15 chili:5', 'kenkey and fish', 'plate'], ['Ampesi with kontomire', 'yam:150 plantain:120 spinach:100 palm_oil:15 egg_boiled:50', 'ampesi', 'plate'], ['Hausa koko with koose', 'millet:150 water:150 sugar:10 cowpeas:60 oil:15', 'koko and koose', 'bowl'], ['Sobolo', 'roselle:10 sugar:25 ginger:5 water:250', 'ghana hibiscus drink', 'glass']], AF);
C('Guinea', 'Guinean', [['Riz sauce arachide', 'rice:250 peanut_butter:30 chicken_thigh:100 tomato:40 onion:20', 'guinea peanut sauce rice', 'plate'], ['Fouti', 'eggplant:100 okra:80 rice:200 palm_oil:10', 'guinea eggplant okra', 'plate'], ['Konkoe', 'fish:150 tomato:40 onion:20 oil:10 chili:3', 'guinea smoked fish stew']], AF);
C('Guinea-Bissau', 'Bissau-Guinean', [['Caldo de mancarra', 'chicken_thigh:150 peanut_butter:30 tomato:40 onion:20 rice:200', 'peanut stew guinea-bissau', 'plate'], ['Jollof (Guinea-Bissau)', 'rice:250 fish:100 tomato_paste:20 oil:15', 'jollof bissau', 'plate'], ['Cashew fruit juice', 'apple:150 sugar:10 water:100', 'caju juice', 'glass']], AF);
C('Kenya', 'Kenyan', ['=Ugali', '=Sukuma wiki', '=Nyama choma (grilled goat)', '=Githeri', '=Irio', '=Pilau', '=Chapati and beans', '=Mandazi', '=Kachumbari', '=Kenyan beef stew with ugali', '=Kenyan chicken stew', '=Mishkaki with chips', ['Mukimo', 'potato:150 peas:50 corn:40 spinach:50 butter:5', 'kenyan mash'], ['Kenyan chai', 'black_tea:150 milk:100 sugar:10 ginger:2', 'chai ya maziwa', 'cup']], AF);
C('Lesotho', 'Basotho', [['Papa with moroho', 'cornmeal:100 water:200 spinach:120 onion:20 oil:8', 'pap and greens lesotho', 'plate'], ['Lesotho chicken stew', 'chicken_thigh:150 tomato:50 potato:60 onion:20 oil:8'], ['Likhobe', 'sorghum:60 kidney:100 water:150', 'samp and beans lesotho']], AF);
C('Liberia', 'Liberian', [['Palm butter soup', 'palm_oil:35 chicken_thigh:120 fish:40 onion:20 water:150 rice:200', 'liberian palm butter', 'plate'], ['Cassava leaf soup (Liberia)', 'spinach:150 palm_oil:20 chicken_thigh:80 fish:40 rice:200', 'potato greens liberia', 'plate'], ['Liberian jollof', 'rice:250 chicken_thigh:80 sausage:30 tomato_paste:20 oil:15', 'jollof liberia', 'plate'], ['Kanyan', 'peanuts:40 rice_flour:20 sugar:10', 'liberian peanut candy', 'serving (2)']], AF);
C('Libya', 'Libyan', [['Bazeen', 'barley:200 lamb:100 tomato_paste:20 potato:60 egg_boiled:50', 'libyan barley dough', 'plate'], ['Sharba libiya', 'lamb:80 tomato_paste:20 chickpeas:50 pasta:40 water:250 mint:2', 'libyan soup', 'bowl'], ['Usban', 'lamb:120 rice:80 parsley:5 onion:20', 'libyan stuffed sausage'], ['Asida', 'flour:60 butter:15 honey:20 water:100', 'libyan sweet dough', 'bowl']], AF);
C('Madagascar', 'Malagasy', ['=Romazava', ['Ravitoto', 'spinach:150 pork_shoulder:100 garlic:5 oil:8 rice:200', 'cassava leaves with pork', 'plate'], ['Akoho sy voanio', 'chicken_thigh:150 coconut_milk:80 tomato:40 onion:20 rice:200', 'chicken in coconut milk madagascar', 'plate'], ['Mofo gasy', 'rice_flour:60 sugar:10 coconut_milk:30', 'malagasy rice cakes', 'serving (2)']], AF);
C('Malawi', 'Malawian', [['Nsima with chambo', 'cornmeal:100 water:200 fish:150 tomato:40 oil:8', 'chambo fish and nsima', 'plate'], ['Kondowole', 'cassava_cooked:200 water:50', 'cassava nsima'], ['Ndiwo', 'spinach:150 peanuts:20 tomato:40 onion:20', 'malawi greens relish']], AF);
C('Mali', 'Malian', [['Tigadèguèna', 'peanut_butter:40 beef:120 tomato:50 onion:20 rice:200', 'maafe mali', 'plate'], ['Tô (Mali)', 'millet:200 okra:80 dried_shrimp:5', 'malian to'], ['Fakoye', 'lamb:120 spinach:80 onion:20 oil:8', 'mali herb stew'], ['Djouka', 'fonio:80 peanut_butter:20 water:150', 'fonio with peanuts']], AF);
C('Mauritania', 'Mauritanian', [['Thieboudienne (Mauritania)', 'rice:250 fish:150 tomato_paste:20 carrots:40 cabbage:40 oil:15', 'ceebu jen mauritania', 'plate'], ['Méchoui', 'lamb:180 butter:10 cumin:1', 'mauritanian roast lamb'], ['Lakh', 'millet:100 yogurt:100 sugar:10', 'millet yogurt pudding', 'bowl']], AF);
C('Mauritius', 'Mauritian', [['Dholl puri', 'flour:80 split_peas:40 oil:10 water:30', 'dhal puri', 'serving (2)'], ['Rougaille', 'tomato:150 sausage:80 onion:30 oil:10 ginger:3', 'mauritian rougaille'], ['Mine frite', 'egg_noodles:220 chicken_thigh:80 soy:15 oil:15 cabbage:40', 'mauritian fried noodles', 'plate'], ['Gateau piment', 'split_peas:80 oil:15 chili:3', 'chili cakes', 'serving (4)']], AF);
C('Morocco', 'Moroccan', ['=Chicken tagine', '=Harira', '=Pastilla', '=Msemen', '=Lamb tagine with prunes', '=Kefta tagine', '=Vegetable tagine', '=Fish tagine', '=Couscous royale', '=Zaalouk', '=Rfissa', ['Moroccan mint tea', 'green_tea:200 mint:3 sugar:15', 'atay', 'glass'], ['Bissara', 'fava:200 olive_oil:15 cumin:2 garlic:5 water:100', 'fava bean soup morocco', 'bowl'], ['Sellou', 'flour:30 almonds:15 sesame:10 butter:10 honey:10', 'sfouf', 'portion']], AF);
C('Mozambique', 'Mozambican', ['=Piri piri prawns', '=Matapa', ['Galinha à zambeziana', 'chicken_leg:200 coconut_milk:60 lime:10 chili:3', 'zambezi chicken'], ['Xima with fish', 'cornmeal:100 water:200 fish:150 tomato:40', 'mozambique xima', 'plate'], ['Prego roll', 'beef_sirloin:100 roll:80 garlic:3 chili:2', 'prego', 'sandwich']], AF);
C('Namibia', 'Namibian', [['Kapana', 'beef_sirloin:150 chili:3 onion:20', 'namibian street grilled beef'], ['Oshifima with beef stew', 'millet:200 beef:100 tomato:40', 'oshifima', 'plate'], ['Potjie (Namibia)', 'lamb:130 potato:80 carrots:40 pumpkin:40', 'namibian potjiekos'], ['Vetkoek with mince', 'flour:70 oil:15 water:40 beef_mince:70 onion:15', 'vetkoek and mince', 'serving']], AF);
C('Niger', 'Nigerien', [['Dambou', 'millet:150 spinach:60 peanuts:20 onion:20 oil:10', 'niger dambou'], ['Djerma stew', 'beef:120 tomato:50 peanut_butter:20 onion:20 rice:200', 'niger peanut stew', 'plate'], ['Kilishi (Niger)', 'beef:60 peanuts:10 chili:2', 'dried spiced beef niger', 'portion']], AF);
C('Nigeria', 'Nigerian', ['=Jollof rice', '=Egusi soup', '=Pounded yam', '=Efo riro', '=Moi moi', '=Akara', '=Suya', '=Goat pepper soup', '=Ofada stew', '=Nigerian fried rice', '=Abacha (African salad)', '=Vegan jollof rice', '=Vegan moi moi', '=Vegan egusi soup with mushrooms', '=Vegan efo riro', '=Ewa agoyin and dodo', '=Zobo drink', '=Chapman', '=Puff puff', '=Chin chin', ['Yam porridge (vegan)', 'yam:300 palm_oil:20 tomato:60 red_pepper:40 onion:30 spinach:40', 'vegan asaro; yam pottage vegan', 'plate'], ['Beans porridge (vegan)', 'cowpeas:300 palm_oil:20 tomato:50 onion:30 red_pepper:30', 'vegan ewa riro', 'plate']], AF);
C('Rwanda', 'Rwandan', ['=Isombe', ['Brochettes with chips', 'goat:150 fries:150 onion:15', 'rwandan brochettes', 'plate'], ['Ibihaza', 'pumpkin:200 kidney:80 onion:20 oil:8', 'pumpkin and beans rwanda'], ['Ugali with beans (Rwanda)', 'cornmeal:100 water:200 kidney:150', 'ubugali n ibishyimbo', 'plate']], AF);
C('São Tomé and Príncipe', 'São Toméan', [['Calulu (São Tomé)', 'fish:150 spinach:80 okra:50 palm_oil:15 tomato:40', 'calulu sao tome'], ['Banana pão', 'plantain:150 fish:120 oil:10', 'fish with breadfruit and banana', 'plate'], ['Molho no fogo', 'fish:150 palm_oil:15 spinach:60', 'sao tome fish sauce stew']], AF);
C('Senegal', 'Senegalese', ['=Thieboudienne', '=Yassa chicken', '=Mafe', ['Thiéré with mbuum', 'millet:200 spinach:60 kidney:60 beef:60', 'thiere', 'plate'], ['Pastels (Senegal)', 'flour:60 fish:50 onion:15 oil:20', 'senegalese fish pastels', 'serving (3)'], ['Bissap', 'roselle:10 sugar:25 water:250 mint:1', 'senegal hibiscus juice', 'glass'], ['Thiakry', 'millet:80 yogurt:150 sugar:15 raisins:10', 'degue senegal', 'bowl']], AF);
C('Seychelles', 'Seychellois', [['Octopus curry', 'squid:150 coconut_milk:80 curry:4 onion:20 rice:200', 'seychelles octopus curry', 'plate'], ['Ladob', 'ripe_plantain:150 coconut_milk:100 sugar:15', 'seychelles banana dessert', 'bowl'], ['Grilled fish creole', 'fish:170 tomato:50 onion:20 chili:3 oil:8', 'poisson creole']], AF);
C('Sierra Leone', 'Sierra Leonean', [['Cassava leaf stew', 'spinach:180 palm_oil:20 fish:60 beef:50 rice:200', 'cassava leaves sierra leone', 'plate'], ['Groundnut stew (Sierra Leone)', 'peanut_butter:40 chicken_thigh:120 tomato:40 rice:200', 'groundnut soup salone', 'plate'], ['Fry fry', 'fish:100 plantain_fried:100 bread:40', 'sierra leone street fry', 'plate'], ['Kanya (Sierra Leone)', 'peanuts:40 rice_flour:20 sugar:12', 'kanyah', 'serving (2)']], AF);
C('Somalia', 'Somali', ['=Suqaar', '=Bariis iskukaris', ['Canjeero', 'flour:70 water:90 oil:5', 'laxoox; lahoh', 'serving (2)'], ['Somali spiced tea', 'black_tea:200 milk:60 sugar:10 cardamom:1 cinnamon:1', 'shaah', 'cup'], ['Sambusa (Somali)', 'flour:60 beef_mince:50 onion:15 oil:20', 'sambuusa', 'serving (2)']], AF);
C('South Africa', 'South African', ['=Bobotie', '=Bunny chow', '=Chakalaka', '=Pap and wors', '=Potjiekos', '=Sosaties', '=Durban curry', '=Malva pudding', '=Vetkoek', ['Chakalaka and pap (vegan)', 'cornmeal:100 water:200 kidney:80 carrots:40 tomato:50 green_pepper:30 oil:10', 'vegan pap and chakalaka', 'plate'], ['Koeksister', 'flour:40 oil:15 sugar:25 water:15', 'koeksisters', 'serving (2)'], ['Rooibos tea', 'black_tea:250', 'red bush tea', 'cup']], AF);
C('South Sudan', 'South Sudanese', [['Kisra with mullah', 'sorghum:80 water:120 okra:60 beef:60 tomato:30', 'kisra; mullah stew', 'plate'], ['Ful sudani', 'peanuts:40 spinach:100 onion:20', 'peanut greens south sudan'], ['Wal-wal', 'sorghum:80 milk:100 sugar:10', 'sorghum balls', 'bowl']], AF);
C('Sudan', 'Sudanese', [['Ful sudani (beans)', 'fava:200 oil:12 cumin:2 bread:60', 'sudanese ful', 'plate'], ['Kisra with mulah', 'sorghum:80 water:120 beef:80 okra:60 tomato:40', 'kissra', 'plate'], ['Gurasa', 'flour:80 water:60 oil:8', 'sudanese pancake bread', 'serving'], ['Aseeda', 'millet:150 butter:10', 'asida sudan']], AF);
C('Tanzania', 'Tanzanian', ['=Chips mayai', '=Mishkaki', '=Pilau', '=Ugali', ['Ndizi nyama', 'plantain:200 beef:120 tomato:40 coconut_milk:40', 'bananas with beef tanzania'], ['Zanzibar pizza', 'flour:60 egg:50 beef_mince:50 onion:15 oil:15', 'zanzibar street pizza', 'piece'], ['Urojo', 'potato:100 chickpeas:50 tamarind:10 egg_boiled:50 water:200', 'zanzibar mix soup', 'bowl']], AF);
C('Togo', 'Togolese', [['Fufu with groundnut soup (Togo)', 'yam:250 peanut_butter:35 chicken_thigh:100 tomato:40', 'togolese fufu', 'plate'], ['Akoume with gboma', 'cornmeal:100 water:200 spinach:100 palm_oil:15 fish:60', 'akume', 'plate'], ['Ablo', 'rice_flour:80 sugar:5 water:60', 'togolese steamed rice cakes', 'serving (3)']], AF);
C('Tunisia', 'Tunisian', ['=Brik', '=Lablabi', '=Ojja', ['Couscous with fish (Tunisia)', 'couscous:200 fish:150 tomato_paste:20 carrots:40 olive_oil:15', 'kosksi bel hout', 'plate'], ['Mloukhia (Tunisia)', 'spinach:150 beef:100 olive_oil:20', 'tunisian mloukhia'], ['Tunisian tuna sandwich', 'baguette:100 tuna:60 egg_boiled:30 olives:15 olive_oil:10 potato:40', 'casse-croute tunisien', 'sandwich']], AF);
C('Uganda', 'Ugandan', ['=Rolex', '=Luwombo', '=Matoke', ['Posho and beans', 'cornmeal:100 water:200 kidney:150 tomato:30', 'posho', 'plate'], ['Katogo', 'plantain:200 beef:80 tomato:40 onion:20', 'matoke and offal']], AF);
C('Zambia', 'Zambian', ['=Nshima with chicken', ['Ifisashi', 'spinach:150 peanuts:30 tomato:30 onion:20', 'zambian greens in peanut sauce'], ['Kapenta with nshima', 'sardine:80 tomato:50 onion:20 oil:8 cornmeal:100 water:200', 'kapenta', 'plate'], ['Chikanda', 'peanuts:40 water:40', 'african polony', 'portion']], AF);
C('Zimbabwe', 'Zimbabwean', ['=Sadza and beef stew', ['Muriwo une dovi', 'spinach:150 peanut_butter:25 tomato:30 onion:20', 'greens with peanut butter'], ['Dovi', 'chicken_thigh:150 peanut_butter:30 tomato:40 onion:20', 'zimbabwe peanut stew'], ['Mazondo', 'beef:150 tomato:40 onion:20', 'cow trotters stew zimbabwe']], AF);

// ======================= ASIA (48) =======================
const AS = 'Asia';
C('Afghanistan', 'Afghan', [['Kabuli pulao', 'rice:280 lamb:120 carrots:50 raisins:20 almonds:10 oil:15', 'qabuli palaw', 'plate'], ['Mantu (Afghan)', 'flour:80 beef_mince:80 onion:20 yogurt:50 tomato_paste:10 split_peas:20', 'afghan dumplings', 'plate'], ['Bolani', 'flour:80 potato:80 onion:15 oil:15 water:40', 'afghan stuffed flatbread', 'piece'], ['Qorma-e-sabzi', 'lamb:120 spinach:150 onion:30 oil:15', 'afghan spinach stew']], AS);
C('Armenia', 'Armenian', [['Khorovats', 'pork_shoulder:180 onion:30', 'armenian barbecue'], ['Harissa (Armenian)', 'barley:150 chicken_stewed:100 butter:10', 'armenian wheat porridge'], ['Lavash wrap', 'flour_tortilla:80 cheddar:30 cucumber:30 tomato:30 parsley:5', 'armenian lavash', 'wrap'], ['Ghapama', 'pumpkin:200 rice:80 raisins:15 apricot_dried:15 honey:10 butter:10', 'stuffed pumpkin armenia']], AS);
C('Azerbaijan', 'Azerbaijani', [['Plov (Azerbaijani)', 'rice:250 lamb:100 apricot_dried:15 raisins:10 butter:15 saffron:0.1', 'shah plov', 'plate'], ['Dolma (Azerbaijani)', 'cabbage_cooked:100 lamb_mince:80 rice:40 yogurt:30', 'yarpaq dolmasi'], ['Qutab', 'flour:70 spinach:60 butter:10 water:30', 'gutab', 'serving (2)'], ['Dushbara', 'flour:60 lamb_mince:50 stock:250 mint:1', 'azerbaijani dumpling soup', 'bowl']], AS);
C('Bahrain', 'Bahraini', [['Chicken machboos (Bahrain)', 'rice:260 chicken_thigh:150 tomato:40 onion:30 oil:15 cardamom:1', 'machbous dajaj bahrain', 'plate'], ['Muhammar', 'rice:250 dates:30 sugar:10 butter:10', 'bahraini sweet rice', 'plate'], ['Balaleet', 'rice_noodles:150 sugar:15 butter:10 egg:50 cardamom:1', 'sweet vermicelli with omelette', 'plate']], AS);
C('Bangladesh', 'Bangladeshi', ['=Bhuna khichuri', '=Panta bhat', '=Shorshe ilish', '=Beef bhuna (Bangladeshi)', '=Chicken rezala', ['Bharta platter', 'eggplant:100 potato:100 mustard:5 onion:20 oil:10 rice:200', 'vorta bhaat', 'plate'], ['Fuchka', 'flour:40 oil:15 potato:50 chickpeas:30 tamarind:10', 'phuchka', 'plate (6)']], AS);
C('Bhutan', 'Bhutanese', [['Ema datshi', 'chili:60 cheddar:60 onion:20 tomato:30 butter:5 rice:200', 'chilli cheese bhutan', 'plate'], ['Kewa datshi', 'potato:150 cheddar:50 chili:10', 'potato cheese bhutan'], ['Red rice with phaksha paa', 'rice:200 pork_shoulder:100 chili:10', 'bhutanese pork', 'plate']], AS);
C('Brunei', 'Bruneian', [['Ambuyat', 'tapioca:60 water:200', 'sago starch brunei', 'bowl'], ['Nasi katok', 'rice:200 chicken_fried:100 chili:10 oil:5', 'brunei rice with fried chicken', 'plate'], ['Beef rendang (Brunei)', 'beef:150 coconut_milk:60 chili:5 onion:20', 'rendang brunei']], AS);
C('Cambodia', 'Cambodian', [['Fish amok', 'fish:150 coconut_milk:80 egg:20 curry:3 lemongrass:5 rice:200', 'amok trey', 'plate'], ['Lok lak', 'beef_sirloin:150 lime:10 black_pepper:1 rice:200 lettuce:30 tomato:30', 'beef lok lak', 'plate'], ['Kuy teav', 'rice_noodles:220 pork_shoulder:80 shrimp:30 stock:300 sprouts_cooked:30', 'khmer noodle soup', 'bowl'], ['Num banh chok', 'rice_noodles:220 fish:60 coconut_milk:40 cucumber:30', 'khmer noodles', 'bowl']], AS);
C('China', 'Chinese', ['=Kung pao chicken', '=Mapo tofu', '=Peking duck', '=Char siu', '=Xiaolongbao', '=Hot and sour soup', '=Dan dan noodles', '=Chicken congee', ['Tomato and egg stir-fry', 'tomato:200 egg:100 oil:12 sugar:5 rice:200', 'xihongshi chao jidan', 'plate'], ['Jianbing', 'flour:60 egg:50 onion:10 hoisin:15 oil:10 water:50', 'chinese crepe', 'piece'], ['Ma po eggplant', 'eggplant:200 garlic:5 soy:15 chili:5 oil:15', 'yu xiang qiezi; fish-fragrant aubergine'], ['Mapo tofu (vegan)', 'tofu:200 soy:15 chili:6 mushrooms:50 oil:12', 'vegan mapo tofu']], AS);
C('Cyprus', 'Cypriot', [['Souvla', 'lamb:180 lemon:5 oregano:1', 'cypriot souvla'], ['Halloumi with salad', 'feta:100 tomato:60 cucumber:60 olive_oil:10', 'grilled halloumi cyprus'], ['Koupepia', 'cabbage_cooked:100 rice:50 beef_mince:70 tomato_canned:50', 'cypriot stuffed vine leaves'], ['Kolokasi', 'taro:200 pork_shoulder:80 tomato_canned:60 olive_oil:10', 'taro stew cyprus']], AS);
C('Georgia', 'Georgian', [['Khachapuri', 'flour:100 mozzarella:70 feta:30 egg:50 butter:10 water:50', 'adjarian khachapuri', 'piece'], ['Khinkali', 'flour:100 beef_mince:60 pork_ground:40 onion:15 water:50', 'georgian dumplings', 'serving (5)'], ['Lobio', 'kidney:200 onion:30 walnuts:15 coriander:5 oil:8', 'georgian bean stew'], ['Badrijani nigvzit', 'eggplant:150 walnuts:30 garlic:3 oil:10', 'eggplant walnut rolls']], AS);
C('India', 'Indian', ['=Chicken biryani', '=Butter chicken with naan', '=Chicken tikka masala', '=Dal', '=Chana masala', '=Palak paneer', '=Masala dosa', '=Idli sambar', '=Aloo gobi', '=Rajma chawal', '=Chole bhature', '=Pav bhaji', '=Poha', '=Upma', '=Vegetable biryani', '=Vegetable thali', '=Mango lassi', '=Kheer', '=Gulab jamun', ['Masala chai', 'black_tea:150 milk:100 sugar:10 ginger:2 cardamom:1', 'chai', 'cup'], ['Vada pav', 'potato:100 chickpea_flour:30 oil:20 bread:60 chili:3', 'wada pav', 'piece'], ['Pongal', 'rice:150 red_lentils:60 ghee:10 black_pepper:1', 'ven pongal']], AS);
C('Indonesia', 'Indonesian', ['=Nasi goreng', '=Beef rendang', '=Gado gado', '=Mie goreng', '=Soto ayam', '=Nasi uduk', '=Ayam penyet', '=Nasi campur', '=Chicken satay', '=Tempeh stir-fry with rice', ['Tempeh goreng', 'tempeh:150 oil:15 garlic:3', 'fried tempeh'], ['Es teler', 'avocado:60 coconut_meat:40 condensed:30 water:100', 'indonesian fruit cocktail drink', 'glass']], AS);
C('Iran', 'Iranian', ['=Kebab koobideh', '=Ghormeh sabzi', '=Tahdig', '=Joojeh kabab', '=Fesenjan', '=Kuku sabzi', '=Ash reshteh', '=Dizi', '=Khoresh gheymeh', '=Zereshk polo ba morgh', ['Sholeh zard', 'rice:80 sugar:30 water:150 saffron:0.1 almonds:5', 'saffron rice pudding', 'bowl'], ['Doogh', 'yogurt:150 water:100 mint:1', 'persian yogurt drink', 'glass']], AS);
C('Iraq', 'Iraqi', [['Masgouf', 'fish:200 tomato:40 onion:20 oil:8', 'iraqi grilled fish'], ['Quzi', 'lamb:150 rice:250 almonds:10 raisins:10 oil:15', 'qoozi', 'plate'], ['Kubba halab', 'rice:100 beef_mince:60 oil:20', 'iraqi rice kubba', 'serving (2)'], ['Dolma (Iraqi)', 'cabbage_cooked:80 eggplant:60 rice:60 beef_mince:50 tomato_paste:10', 'iraqi dolma'], ['Tepsi baytinijan', 'eggplant:150 beef_mince:80 tomato:60 potato:60 oil:15', 'iraqi eggplant casserole']], AS);
C('Israel', 'Israeli', ['=Shakshuka', '=Falafel', ['Sabich', 'pita:90 eggplant:80 egg_boiled:50 tahini:20 tomato:30 cucumber:30', 'sabich sandwich', 'pita'], ['Jachnun', 'flour:80 butter:25 water:30', 'yemenite jewish pastry', 'piece'], ['Israeli salad', 'tomato:100 cucumber:100 onion:20 olive_oil:10 lemon:8', 'salat katzutz']], AS);
C('Japan', 'Japanese', ['=Salmon sushi roll', '=Shoyu ramen', '=Miso soup', '=Gyudon', '=Chicken katsu curry', '=Onigiri', '=Okonomiyaki', '=Gyoza', '=Chicken teriyaki with rice', '=Agedashi tofu', ['Tamagoyaki', 'egg:100 sugar:5 soy:3 oil:5', 'japanese rolled omelette'], ['Matcha latte', 'green_tea:100 milk:150 sugar:8', 'matcha', 'cup'], ['Inari sushi', 'rice_short:120 tofu:40 sugar:8 soy:5', 'inarizushi', 'serving (3)']], AS);
C('Jordan', 'Jordanian', ['=Mansaf', ['Maqluba (Jordan)', 'rice:250 chicken_meat:100 eggplant:60 cauliflower:60 oil:15', 'jordanian maqluba', 'plate'], ['Zarb', 'lamb:120 chicken_meat:80 potato:80 carrots:40', 'bedouin barbecue'], ['Knafeh nabulsieh', 'phyllo:40 mozzarella:50 butter:15 sugar:20', 'jordan knafeh', 'slice']], AS);
C('Kazakhstan', 'Kazakh', [['Beshbarmak', 'pasta:150 lamb:150 onion:30 stock:50', 'beshbarmaq', 'plate'], ['Kazy', 'beef:80', 'horse sausage (shown as beef)'], ['Baursak', 'flour:60 oil:15 milk:20 sugar:5', 'baursaki', 'serving (4)'], ['Kuyrdak', 'lamb:120 liver:40 potato:80 onion:20 oil:10', 'kazakh fry']], AS);
C('Kuwait', 'Kuwaiti', [['Machboos laham', 'rice:260 lamb:140 tomato:40 onion:30 oil:15', 'kuwaiti meat machboos', 'plate'], ['Mutabbaq samak', 'rice:250 fish:150 onion:20 oil:15', 'kuwaiti fish rice', 'plate'], ['Gers ogaily', 'flour:40 sugar:20 egg:20 butter:10 cardamom:1', 'kuwaiti cake', 'slice']], AS);
C('Kyrgyzstan', 'Kyrgyz', [['Lagman', 'pasta:200 beef:100 green_pepper:40 tomato:40 onion:20 oil:10', 'laghman', 'bowl'], ['Plov (Kyrgyz)', 'rice:250 lamb:100 carrots:60 oil:20', 'kyrgyz plov', 'plate'], ['Manty (Kyrgyz)', 'flour:90 lamb_mince:80 onion:30', 'kyrgyz manti', 'serving (4)'], ['Boorsok', 'flour:50 oil:12 milk:20', 'kyrgyz fried dough', 'serving (4)']], AS);
C('Laos', 'Lao', ['=Larb', ['Sticky rice with jaew', 'sticky_rice:200 tomato:30 chili:5 fish_sauce:5', 'khao niao', 'serving'], ['Tam mak hoong', 'papaya:150 tomato:30 lime:10 fish_sauce:10 chili:5 peanuts:10', 'lao papaya salad'], ['Khao piak sen', 'rice_noodles:220 chicken_stewed:90 stock:300', 'lao chicken noodle soup', 'bowl']], AS);
C('Lebanon', 'Lebanese', ['=Kibbeh', '=Manakish', '=Fattoush', '=Hummus with lamb', '=Spinach fatayer', '=Sambousek', '=Muhammara', ['Tabbouleh (Lebanese)', 'parsley:60 bulgur:30 tomato:60 onion:15 olive_oil:15 lemon:10', 'tabouleh lebanese'], ['Mujaddara (Lebanese)', 'lentils:150 rice:120 onion:60 olive_oil:15', 'mjadra'], ['Lebanese hummus', 'chickpeas:150 tahini:30 lemon:10 olive_oil:10 garlic:3', 'hummus bi tahini', 'portion']], AS);
C('Malaysia', 'Malaysian', ['=Nasi lemak', '=Laksa', '=Roti canai', '=Char kway teow', '=Nasi kandar', '=Mee rebus', '=Nasi lemak with fried chicken', ['Teh tarik', 'black_tea:150 condensed:30 evaporated:20', 'pulled tea', 'cup'], ['Cendol', 'coconut_milk:80 rice_flour:20 brown_sugar:20 water:100', 'chendol', 'bowl']], AS);
C('Maldives', 'Maldivian', [['Mas huni with roshi', 'tuna:80 coconut_meat:40 onion:15 lime:5 flour:60 water:30', 'mas huni', 'plate'], ['Garudhiya', 'tuna_steak:120 water:250 rice:200 lime:5', 'maldivian fish soup', 'plate'], ['Hedhikaa', 'tuna:50 flour:30 oil:15 coconut_meat:15', 'maldivian short eats', 'serving (3)']], AS);
C('Mongolia', 'Mongolian', [['Buuz', 'flour:90 lamb_mince:90 onion:20', 'mongolian dumplings', 'serving (4)'], ['Khuushuur', 'flour:90 beef_mince:80 onion:20 oil:20', 'mongolian fried pastry', 'serving (2)'], ['Tsuivan', 'pasta:200 beef:80 carrots:30 cabbage:30 oil:10', 'mongolian noodle stir fry', 'plate'], ['Suutei tsai', 'green_tea:150 milk:100 salt:1', 'mongolian milk tea', 'cup']], AS);
C('Myanmar', 'Burmese', [['Mohinga', 'rice_noodles:200 catfish:80 chickpea_flour:15 lemongrass:5 stock:250', 'burmese fish noodle soup', 'bowl'], ['Lahpet thoke', 'cabbage:60 tomato:40 peanuts:20 sesame:5 green_tea:20 oil:10', 'tea leaf salad'], ['Shan noodles', 'rice_noodles:220 chicken_thigh:80 tomato:40 peanuts:10 oil:10', 'shan khauk swe', 'bowl'], ['Ohn no khao swe', 'egg_noodles:200 chicken_stewed:80 coconut_milk:80 chickpea_flour:10', 'burmese coconut noodle soup', 'bowl']], AS);
C('Nepal', 'Nepali', ['=Dal bhat', '=Thukpa', '=Momo (momos, dumplings nepali)', ['Sel roti', 'rice_flour:60 sugar:10 oil:15 milk:20', 'nepali rice doughnut', 'piece'], ['Aloo tama', 'potato:120 bamboo:60 black_beans:60 tomato:40 oil:8', 'nepali potato bamboo curry'], ['Chatamari', 'rice_flour:60 egg:30 beef_mince:40 onion:15', 'newari rice crepe', 'piece']], AS);
C('North Korea', 'North Korean', [['Pyongyang naengmyeon', 'soba:220 beef:60 egg_boiled:25 cucumber:20 stock:300', 'cold noodles pyongyang', 'bowl'], ['Injogogi bap', 'tofu:150 rice:200 chili:3 soy:10', 'tofu rice north korea', 'plate'], ['Kimchi (North Korean)', 'cabbage:150 chili:5 garlic:3', 'baek kimchi']], AS);
C('Oman', 'Omani', [['Shuwa', 'lamb:180 chili_powder:3 garlic:5 vinegar:5', 'omani slow-roasted lamb'], ['Majboos (Omani)', 'rice:260 chicken_thigh:140 tomato:40 onion:30 oil:15', 'omani majboos', 'plate'], ['Omani halwa', 'sugar:40 cornstarch:20 ghee:15 almonds:5 cardamom:1', 'halwa omani', 'portion'], ['Mashuai', 'fish:180 rice:220 lime:10', 'kingfish with rice oman', 'plate']], AS);
C('Pakistan', 'Pakistani', ['=Chicken karahi', '=Haleem', '=Nihari', '=Seekh kebab', '=Chapli kebab', '=Chicken handi', '=Aloo keema', '=Daal chawal', '=Chicken pulao', ['Sajji', 'chicken_leg:220 rice:150 salt:2', 'balochi sajji', 'plate'], ['Halwa puri', 'flour:80 oil:20 semolina:40 sugar:25 ghee:10 chickpeas:80', 'pakistani breakfast', 'plate'], ['Pakistani doodh patti', 'black_tea:100 milk:150 sugar:10', 'doodh patti chai', 'cup']], AS);
C('Palestine', 'Palestinian', ['=Musakhan', '=Maqluba', ['Palestinian falafel', 'chickpeas:150 parsley:20 onion:20 oil:30 garlic:5', 'falafel palestinian', 'serving (5)'], ['Fattet hummus', 'chickpeas:120 pita:60 yogurt:100 tahini:15 olive_oil:10', 'fatteh palestinian', 'bowl'], ['Knafeh (Palestinian)', 'phyllo:40 mozzarella:50 butter:15 sugar:20', 'kunafa nablusia', 'slice']], AS);
C('Philippines', 'Filipino', ['=Chicken adobo', '=Pork adobo', '=Pork sinigang', '=Kare-kare', '=Pancit canton', '=Chicken tinola', '=Lechon kawali', '=Lumpia shanghai', '=Chicken inasal', '=Tapsilog', ['Halo-halo', 'ice_cream:60 evaporated:40 sugar:15 kidney:30 banana:40 water:60', 'halo halo', 'glass'], ['Ginataang gulay', 'pumpkin:120 green_beans:60 coconut_milk:80 onion:20', 'vegetables in coconut milk']], AS);
C('Qatar', 'Qatari', [['Machboos (Qatar)', 'rice:260 lamb:130 tomato:40 onion:30 oil:15', 'qatari machboos', 'plate'], ['Harees', 'barley:150 chicken_stewed:100 butter:10', 'harees qatar', 'bowl'], ['Thareed', 'bread:60 lamb:100 potato:60 zucchini:40 tomato:40 water:150', 'tharid', 'bowl'], ['Luqaimat', 'flour:50 oil:15 honey:20 sesame:3', 'luqaimat dumplings', 'serving (5)']], AS);
C('Saudi Arabia', 'Saudi', ['=Kabsa', '=Lamb kabsa', '=Mandi', '=Chicken mandi', ['Jareesh', 'barley:150 chicken_stewed:80 yogurt:50 butter:10', 'jarish', 'bowl'], ['Mutabbaq', 'flour:60 egg:50 beef_mince:50 onion:15 oil:15', 'saudi stuffed pancake', 'piece'], ['Arabic coffee with dates', 'coffee:80 dates:30 cardamom:1', 'gahwa and dates', 'serving']], AS);
C('Singapore', 'Singaporean', ['=Hainanese chicken rice', '=Chilli crab', '=Hokkien mee', ['Kaya toast with eggs', 'bread:60 coconut_milk:15 sugar:15 egg:30 butter:10 egg_poached:50', 'kaya toast', 'set'], ['Bak kut teh', 'pork_shoulder:150 garlic:10 black_pepper:2 stock:300 rice:150', 'pork rib soup', 'bowl'], ['Singapore laksa', 'rice_noodles:200 shrimp:50 tofu:30 coconut_milk:100 stock:200 curry:4', 'katong laksa', 'bowl']], AS);
C('South Korea', 'Korean', ['=Bulgogi', '=Beef bibimbap', '=Kimchi fried rice', '=Japchae', '=Kimbap', '=Kimchi jjigae', '=Sundubu jjigae', '=Dak galbi', '=Korean fried chicken', '=Samgyetang', ['Tteokbokki', 'rice_short:150 sriracha:25 sugar:8 stock:80 onion:15', 'spicy rice cakes', 'serving'], ['Hotteok', 'flour:60 brown_sugar:15 peanuts:5 oil:10', 'korean sweet pancake', 'piece']], AS);
C('Sri Lanka', 'Sri Lankan', ['=Kottu roti', '=Chicken kottu', '=Egg hoppers', '=Lamprais', '=Fish ambul thiyal', '=Rice and curry', ['Pol sambol', 'coconut_meat:60 chili:5 onion:15 lime:5', 'coconut sambol', 'portion'], ['Parippu', 'red_lentils:150 coconut_milk:60 onion:20 oil:5', 'sri lankan dhal curry']], AS);
C('Syria', 'Syrian', [['Syrian kibbeh', 'bulgur:80 lamb_mince:100 onion:20 oil:15 pistachio:5', 'kibbeh halabieh', 'serving (3)'], ['Shish barak', 'flour:70 beef_mince:60 yogurt:120 mint:1', 'syrian dumplings in yogurt'], ['Fatteh (Syrian)', 'chickpeas:120 pita:60 yogurt:100 tahini:15', 'fatteh shamieh', 'bowl'], ['Muhammara (Aleppo)', 'red_pepper:100 walnuts:30 breadcrumbs:15 olive_oil:15', 'aleppo muhammara', 'portion (100 g)'], ['Halawet el jibn', 'semolina:40 mozzarella:40 sugar:25 cream:20', 'syrian cheese rolls', 'serving (2)']], AS);
C('Tajikistan', 'Tajik', [['Oshi palov', 'rice:250 lamb:110 carrots:70 chickpeas:30 oil:20', 'tajik plov', 'plate'], ['Qurutob', 'bread:80 yogurt:120 onion:30 tomato:40 cucumber:40 oil:10', 'qurutob', 'bowl'], ['Sambusa (Tajik)', 'flour:70 lamb_mince:60 onion:20 butter:10', 'tajik samsa', 'serving (2)']], AS);
C('Thailand', 'Thai', ['=Pad thai with chicken', '=Thai green curry with chicken', '=Tom yum', '=Tom kha gai', '=Som tam', '=Massaman curry', '=Pad krapow with pork', '=Mango sticky rice', '=Khao man gai', '=Moo ping', '=Tofu pad thai', ['Thai iced tea', 'black_tea:200 condensed:30 evaporated:20', 'cha yen', 'glass'], ['Khao soi', 'egg_noodles:200 chicken_thigh:100 coconut_milk:100 curry:5 stock:150', 'northern thai curry noodles', 'bowl']], AS);
C('Timor-Leste', 'Timorese', [['Ikan pepes (Timor)', 'fish:160 chili:5 tomato:30 lime:5', 'timorese grilled fish'], ['Batar daan', 'corn:120 pumpkin:80 kidney:60 water:80', 'corn pumpkin mung bean stew'], ['Tukir', 'lamb:150 garlic:5 tamarind:5', 'timor slow-cooked meat']], AS);
C('Türkiye', 'Turkish', ['=Lahmacun', '=Adana kebab', '=Iskender kebab', '=Doner kebab wrap', '=Menemen', '=Cheese pide', '=Manti', '=Imam bayildi', '=Kisir', '=Mercimek kofte', '=Cheese borek', '=Baklava', '=Turkish breakfast', ['Turkish tea', 'black_tea:100 sugar:5', 'çay', 'glass'], ['Simit', 'flour:90 sesame:10 molasses:8 water:40', 'turkish sesame bagel', 'piece'], ['Mercimek çorbası', 'red_lentils:120 onion:30 carrots:30 butter:10 water:200', 'turkish lentil soup', 'bowl']], AS);
C('Turkmenistan', 'Turkmen', [['Palaw (Turkmen)', 'rice:250 lamb:110 carrots:60 oil:20', 'turkmen plov', 'plate'], ['Ishlekli', 'flour:100 lamb_mince:80 onion:20 butter:10', 'turkmen meat pie', 'slice'], ['Unash', 'pasta:120 kidney:80 tomato:40 water:200', 'turkmen noodle soup', 'bowl']], AS);
C('United Arab Emirates', 'Emirati', [['Al harees', 'barley:150 chicken_stewed:100 butter:10', 'harees uae', 'bowl'], ['Machboos (Emirati)', 'rice:260 chicken_thigh:140 tomato:40 oil:15', 'emirati machboos', 'plate'], ['Luqaimat (Emirati)', 'flour:50 oil:15 dates:15 sesame:3', 'emirati date syrup dumplings', 'serving (5)'], ['Khameer', 'flour:70 dates:15 sugar:5 water:40', 'emirati bread', 'piece']], AS);
C('Uzbekistan', 'Uzbek', ['=Plov', ['Samsa', 'flour:80 lamb_mince:70 onion:30 butter:10', 'uzbek samsa', 'serving (2)'], ['Shurpa', 'lamb:120 potato:80 carrots:40 tomato:40 water:250', 'uzbek lamb soup', 'bowl'], ['Lagman (Uzbek)', 'pasta:200 beef:100 green_pepper:40 tomato:40 oil:10', 'uzbek laghman', 'bowl']], AS);
C('Vietnam', 'Vietnamese', ['=Beef pho', '=Chicken pho', '=Banh mi', '=Bun cha', '=Bun bo hue', '=Bun thit nuong', '=Com tam', '=Bo luc lac', '=Ca kho to', '=Canh chua', '=Goi cuon', '=Tofu banh mi', ['Ca phe sua da', 'coffee:100 condensed:30', 'vietnamese iced coffee', 'glass'], ['Banh xeo', 'rice_flour:60 coconut_milk:40 shrimp:40 pork_shoulder:30 sprouts_cooked:30 oil:15', 'vietnamese crepe', 'piece']], AS);
C('Yemen', 'Yemeni', ['=Mandi', '=Chicken mandi', ['Saltah', 'lamb:80 potato:80 tomato:50 fenugreek:15 stock:100', 'saltah yemen', 'bowl'], ['Fahsa', 'lamb:120 tomato:40 stock:80 fenugreek:10', 'yemeni lamb stew'], ['Bint al sahn', 'flour:60 butter:20 egg:15 honey:20', 'honey cake yemen', 'slice'], ['Shafut', 'yogurt:120 bread:40 cucumber:20 mint:1', 'yemeni yogurt bread']], AS);

// ======================= EUROPE (44) =======================
const EUR = 'Europe';
C('Albania', 'Albanian', [['Tavë kosi', 'lamb:130 yogurt:120 egg:30 rice:30 butter:10', 'baked lamb with yogurt'], ['Byrek', 'phyllo:70 spinach:80 feta:40 butter:15', 'albanian burek', 'slice'], ['Fërgesë', 'red_pepper:100 tomato:80 feta:60 olive_oil:10', 'fergese'], ['Flija', 'flour:60 cream:40 butter:15 water:40', 'flia', 'slice']], EUR);
C('Andorra', 'Andorran', [['Escudella', 'chicken_thigh:80 sausage:50 chickpeas:60 potato:60 cabbage:50 pasta:30 water:200', 'escudella i carn dolla', 'bowl'], ['Trinxat', 'potato:150 cabbage_cooked:100 bacon:25 olive_oil:8', 'andorran trinxat'], ['Crema catalana (Andorra)', 'milk:120 egg:25 sugar:20 cornstarch:8', 'crema catalana', 'bowl']], EUR);
C('Austria', 'Austrian', ['=Wiener schnitzel', ['Tafelspitz', 'pot_roast:170 potato:120 carrots:40 stock:80', 'boiled beef austria', 'plate'], ['Kaiserschmarrn', 'flour:60 egg:60 milk:80 sugar:15 butter:15 raisins:10', 'shredded pancake', 'portion'], ['Apfelstrudel', 'phyllo:40 apple:100 sugar:15 butter:12 raisins:10 cinnamon:1', 'apple strudel', 'slice'], ['Sachertorte', 'dark_choc:25 flour:20 butter:20 sugar:20 egg:20 jam:10', 'sacher cake', 'slice']], EUR);
C('Belarus', 'Belarusian', [['Draniki', 'potato:150 egg:20 flour:10 onion:15 oil:15 sour_cream:30', 'potato pancakes belarus', 'serving (3)'], ['Machanka with blini', 'pork_shoulder:100 sausage:40 sour_cream:40 flour:50 milk:80 egg:20', 'machanka', 'plate'], ['Kalduny', 'potato:120 pork_ground:60 onion:15', 'belarusian dumplings', 'serving']], EUR);
C('Belgium', 'Belgian', [['Moules-frites', 'mussels:250 fries:150 butter:10 onion:20 celery_raw:20', 'mussels and fries', 'plate'], ['Carbonnade flamande', 'beef:160 onion:60 brown_sugar:10 mustard:5 bread:20', 'flemish beef stew'], ['Belgian waffle', 'flour:50 milk:50 egg:20 butter:15 sugar:15', 'liege waffle', 'piece'], ['Stoemp', 'potato:150 carrots:60 butter:10 sausage:80', 'belgian mash with sausage', 'plate']], EUR);
C('Bosnia and Herzegovina', 'Bosnian', [['Ćevapi', 'beef_mince:150 onion:30 pita:80', 'cevapcici bosnia', 'serving (10)'], ['Burek (Bosnian)', 'phyllo:80 beef_mince:70 onion:20 oil:15', 'bosnian meat burek', 'slice'], ['Begova čorba', 'chicken_stewed:100 carrots:30 celery:20 cream:20 water:250', 'bey soup', 'bowl'], ['Tufahija', 'apple:150 walnuts:20 sugar:20 cream:20', 'bosnian stuffed apple', 'piece']], EUR);
C('Bulgaria', 'Bulgarian', [['Shopska salad', 'tomato:100 cucumber:80 red_pepper:40 feta:40 onion:15 olive_oil:10', 'shopska salata'], ['Banitsa', 'phyllo:70 feta:50 egg:30 yogurt:30 butter:10', 'banica', 'slice'], ['Kavarma', 'pork_shoulder:150 onion:40 mushrooms:40 tomato:40 oil:10', 'bulgarian kavarma'], ['Tarator', 'yogurt:150 cucumber:80 walnuts:10 dill:2 water:80', 'cold cucumber soup', 'bowl']], EUR);
C('Croatia', 'Croatian', [['Peka', 'lamb:120 potato:120 carrots:40 olive_oil:10', 'croatian peka'], ['Crni rižot', 'rice_short:220 squid:100 olive_oil:15 onion:20', 'black risotto', 'plate'], ['Štrukli', 'flour:60 cottage:80 egg:20 cream:30 butter:10', 'zagorski strukli', 'portion'], ['Pašticada', 'beef:160 prunes:15 tomato:40 onion:30 gnocchi:150', 'dalmatian beef stew', 'plate']], EUR);
C('Czechia', 'Czech', [['Svíčková', 'pot_roast:150 cream:40 carrots:40 bread:80', 'beef sirloin in cream sauce', 'plate'], ['Vepřo knedlo zelo', 'pork_roast:140 bread:80 sauerkraut:100', 'pork dumplings sauerkraut', 'plate'], ['Smažený sýr', 'cheddar:100 breadcrumbs:20 egg:20 oil:15 fries:120', 'fried cheese czech', 'plate'], ['Trdelník', 'flour:60 sugar:15 butter:10 cinnamon:1 walnuts:5', 'trdlo', 'piece']], EUR);
C('Denmark', 'Danish', [['Smørrebrød with herring', 'rye_bread:60 herring:60 onion:15 butter:8', 'danish open sandwich', 'serving (2)'], ['Frikadeller', 'pork_ground:100 beef_mince:40 egg:15 breadcrumbs:10 oil:10 potato:150', 'danish meatballs', 'plate'], ['Stegt flæsk med persillesovs', 'bacon:80 potato:200 milk:80 flour:8 butter:8 parsley:5', 'pork belly with parsley sauce', 'plate'], ['Danish pastry', 'puff_pastry:60 sugar:10 butter:5 jam:10', 'wienerbrød', 'piece']], EUR);
C('Estonia', 'Estonian', [['Verivorst (Estonia)', 'sausage:120 barley:60 potato:100 jam:15', 'estonian sausage plate', 'plate'], ['Mulgipuder', 'potato:150 barley:60 bacon:20 onion:15', 'potato barley mash'], ['Kama with kefir', 'kefir:200 barley:20 oats:15 sugar:8', 'kama', 'bowl']], EUR);
C('Finland', 'Finnish', [['Karjalanpiirakka', 'rye_bread:40 rice:60 milk:40 butter:10 egg:20', 'karelian pasties', 'serving (2)'], ['Lohikeitto', 'salmon:100 potato:100 cream:40 leeks:30 water:150', 'finnish salmon soup', 'bowl'], ['Poronkäristys', 'beef:150 butter:10 mash:180', 'sautéed reindeer (shown as beef)', 'plate'], ['Korvapuusti', 'flour:50 butter:15 sugar:12 milk:20 cinnamon:1', 'finnish cinnamon bun', 'piece']], EUR);
C('France', 'French', ['=Quiche lorraine', '=Croque monsieur', '=Croque madame', '=Ratatouille', '=Cassoulet', '=Bouillabaisse', '=Steak frites', '=Salade niçoise', '=French onion soup', '=Crème brûlée', '=Ham and cheese crêpe', ['Croissant with coffee', 'croissant:60 coffee:150 milk:30', 'petit dejeuner', 'set'], ['Tarte tatin', 'pie_crust:40 apple:100 sugar:20 butter:12', 'upside-down apple tart', 'slice'], ['Pain au chocolat', 'puff_pastry:60 dark_choc:12', 'chocolatine', 'piece']], EUR);
C('Germany', 'German', ['=Pork schnitzel', '=Chicken schnitzel', '=Bratwurst with sauerkraut', '=Currywurst with fries', '=Sauerbraten', '=Beef rouladen', '=Käsespätzle', '=German potato salad', '=Kartoffelpuffer', ['Black Forest cake (alcohol-free)', 'sponge:50 cream:40 cherries:30 dark_choc:10 sugar:10', 'schwarzwälder kirschtorte', 'slice'], ['Brezel with butter', 'flour:90 water:50 butter:10 salt:2', 'pretzel bavarian', 'piece'], ['Maultaschen', 'pasta:120 pork_ground:50 spinach:40 onion:15 stock:150', 'swabian dumplings', 'bowl']], EUR);
C('Greece', 'Greek', ['=Moussaka', '=Pastitsio', '=Spanakopita', '=Beef stifado', '=Keftedes', '=Fasolada', '=Gemista', '=Chicken souvlaki pita', '=Pork gyros plate', '=Tzatziki', '=Greek salad with chicken', ['Horiatiki', 'tomato:120 cucumber:100 feta:60 olives:20 onion:20 olive_oil:15', 'greek village salad'], ['Loukoumades', 'flour:50 honey:25 oil:15 cinnamon:1 water:30', 'greek honey doughnuts', 'serving (5)'], ['Galaktoboureko', 'phyllo:30 milk:100 semolina:20 sugar:25 egg:20 butter:10', 'greek custard pie', 'slice']], EUR);
C('Holy See (Vatican City)', 'Vatican', [['Fettuccine alla papalina', 'pasta:250 ham_slice:40 cream:40 egg:30 parmesan:15 peas:30', 'papal fettuccine', 'plate'], ['Saltimbocca alla romana', 'veal_loin:150 ham_slice:30 butter:10', 'roman saltimbocca'], ['Supplì', 'rice_short:100 marinara:30 mozzarella:25 breadcrumbs:15 oil:15', 'roman rice croquettes', 'serving (2)']], EUR);
C('Hungary', 'Hungarian', ['=Hungarian goulash', '=Chicken paprikash', ['Lángos', 'flour:80 oil:20 sour_cream:30 cheddar:30 garlic:3 water:40', 'hungarian fried bread', 'piece'], ['Töltött káposzta', 'cabbage_cooked:120 pork_ground:80 rice:50 sauerkraut:60 sour_cream:30', 'hungarian stuffed cabbage', 'serving (2)'], ['Dobos torte', 'sponge:50 dark_choc:15 butter:15 sugar:15', 'dobos cake', 'slice']], EUR);
C('Iceland', 'Icelandic', [['Plokkfiskur', 'haddock:120 potato:120 milk:40 butter:10 onion:20', 'icelandic fish stew'], ['Kjötsúpa', 'lamb:110 potato:80 carrots:40 cabbage:40 water:250', 'icelandic lamb soup', 'bowl'], ['Skyr with berries', 'greek_yogurt:170 blueberries:60 sugar:5', 'skyr', 'bowl'], ['Rúgbrauð with smoked salmon', 'rye_bread:60 smoked_salmon:50 butter:8', 'icelandic rye bread', 'serving']], EUR);
C('Ireland', 'Irish', [['Irish stew', 'lamb:130 potato:150 carrots:50 onion:30 water:100', 'irish lamb stew', 'bowl'], ['Colcannon', 'potato:200 cabbage_cooked:60 butter:15 milk:30', 'irish colcannon'], ['Boxty', 'potato:150 flour:30 milk:40 butter:10', 'irish potato pancake', 'serving (2)'], ['Irish breakfast', 'sausage:80 bacon:40 egg_fried:50 tomato:50 baked_beans:80 bread:30', 'full irish', 'plate'], ['Irish soda bread', 'flour:60 buttermilk:40 butter:5', 'soda bread', 'slice']], EUR);
C('Italy', 'Italian', ['=Spaghetti carbonara', '=Margherita pizza', '=Lasagne, homemade', '=Penne arrabbiata', '=Pasta al pesto', '=Fettuccine alfredo', '=Mushroom risotto', '=Chicken parmigiana', '=Eggplant parmigiana', '=Minestrone', '=Caprese salad', '=Tiramisu', '=Panna cotta', '=Spaghetti marinara', '=Vegetable lasagne', '=Vegetarian pizza', ['Pasta e fagioli', 'pasta:80 kidney:120 tomato_canned:60 olive_oil:10 onion:15 water:150', 'pasta fazool', 'bowl'], ['Cannoli', 'flour:30 ricotta:50 sugar:15 oil:10 dark_choc:5', 'sicilian cannoli', 'serving (2)'], ['Gelato (vanilla)', 'ice_cream:120', 'italian gelato', 'scoop (2)'], ['Affogato (alcohol-free)', 'ice_cream:70 coffee:40', 'affogato al caffè', 'serving']], EUR);
C('Latvia', 'Latvian', [['Grey peas with bacon', 'split_peas:180 bacon:30 onion:20', 'pelēkie zirņi ar speķi'], ['Sklandrausis', 'rye_bread:40 potato:50 carrots:50 sugar:10 butter:8', 'latvian carrot pie', 'piece'], ['Rasols', 'potato:100 beets:60 herring:40 sour_cream:40 pickles:20', 'latvian potato salad']], EUR);
C('Liechtenstein', 'Liechtenstein', [['Käsknöpfle', 'flour:100 egg:50 milk:30 swiss:50 onion:30 butter:10', 'liechtenstein cheese dumplings', 'plate'], ['Ribel', 'cornmeal:80 milk:150 butter:10 sugar:5', 'liechtenstein corn dish', 'bowl'], ['Hafalaab', 'flour:60 bacon:40 cabbage_cooked:60 water:150', 'liechtenstein dumpling soup', 'bowl']], EUR);
C('Lithuania', 'Lithuanian', [['Cepelinai', 'potato:200 pork_ground:60 sour_cream:30 bacon:15', 'zeppelins lithuania', 'serving (2)'], ['Šaltibarščiai', 'kefir:200 beets:80 cucumber:40 egg_boiled:25 dill:2', 'cold beet soup', 'bowl'], ['Kugelis', 'potato:200 bacon:30 egg:20 milk:30 onion:20', 'potato pudding'], ['Šakotis', 'flour:20 egg:25 butter:15 sugar:15', 'tree cake', 'slice']], EUR);
C('Luxembourg', 'Luxembourgish', [['Judd mat Gaardebounen', 'ham_slice:120 fava:150 potato:100 cream:20', 'smoked pork with broad beans', 'plate'], ['Gromperekichelcher', 'potato:150 onion:20 egg:20 flour:10 oil:15', 'luxembourg potato fritters', 'serving (3)'], ['Bouneschlupp', 'green_beans:150 potato:80 bacon:20 cream:20 water:150', 'green bean soup', 'bowl']], EUR);
C('Malta', 'Maltese', [['Pastizzi', 'puff_pastry:60 ricotta:40 peas:20', 'maltese pastizzi', 'serving (2)'], ['Rabbit stew (Maltese)', 'rabbit:150 tomato_canned:80 potato:80 peas:30 olive_oil:10', 'stuffat tal-fenek; maltese rabbit stew'], ['Ftira', 'bread:100 tuna:50 tomato:40 olives:10 capers:5 olive_oil:10', 'maltese ftira', 'sandwich'], ['Timpana', 'pasta:150 beef_mince:70 egg:25 puff_pastry:40 marinara:60', 'maltese pasta pie', 'slice']], EUR);
C('Moldova', 'Moldovan', [['Mămăligă with cheese', 'cornmeal:100 water:200 feta:50 sour_cream:30', 'mamaliga', 'plate'], ['Plăcinte', 'flour:70 cottage:60 butter:10 egg:15', 'moldovan pies', 'piece'], ['Zeamă', 'chicken_stewed:100 pasta:40 carrots:30 onion:20 water:250', 'moldovan chicken soup', 'bowl'], ['Sarmale (Moldova)', 'cabbage_cooked:100 pork_ground:70 rice:40 sour_cream:30', 'moldovan cabbage rolls', 'serving (3)']], EUR);
C('Monaco', 'Monégasque', [['Barbagiuan', 'flour:50 spinach:50 ricotta:30 oil:15', 'monaco fritters', 'serving (3)'], ['Socca', 'chickpea_flour:60 water:100 olive_oil:10', 'chickpea pancake', 'serving'], ['Stocafi', 'salt_cod:120 tomato:80 olives:15 olive_oil:12', 'monaco stockfish stew']], EUR);
C('Montenegro', 'Montenegrin', [['Njeguški pršut plate', 'ham_slice:60 feta:40 olives:15 bread:40', 'montenegrin prosciutto', 'plate'], ['Kačamak', 'cornmeal:80 potato:80 feta:40 butter:15 water:150', 'kacamak'], ['Crni rižot (Montenegro)', 'rice_short:220 squid:100 olive_oil:15', 'black risotto montenegro', 'plate']], EUR);
C('Netherlands', 'Dutch', ['=Stamppot', ['Bitterballen', 'beef:50 flour:15 butter:10 breadcrumbs:15 oil:15', 'dutch bitterballen', 'serving (5)'], ['Erwtensoep', 'split_peas:150 sausage:50 potato:50 carrots:30 water:150', 'snert; dutch pea soup', 'bowl'], ['Poffertjes', 'flour:50 milk:60 egg:15 butter:10 icing_sugar:10', 'mini dutch pancakes', 'serving (10)'], ['Stroopwafel', 'flour:20 butter:8 sugar:10 molasses:8', 'syrup waffle', 'piece'], ['Haring with onions', 'herring:100 onion:20 pickles:15', 'hollandse nieuwe']], EUR);
C('North Macedonia', 'Macedonian', [['Tavče gravče', 'kidney:200 onion:30 red_pepper:20 oil:15 paprika:2', 'macedonian baked beans'], ['Ajvar with bread', 'red_pepper:100 eggplant:40 oil:15 bread:60', 'ajvar', 'serving'], ['Pastrmajlija', 'flour:100 pork_shoulder:60 egg:25 water:50', 'macedonian meat pie', 'slice']], EUR);
C('Norway', 'Norwegian', [['Fårikål', 'lamb:150 cabbage_cooked:150 black_pepper:1 potato:120', 'mutton and cabbage', 'plate'], ['Kjøttkaker', 'beef_mince:130 potato:150 gravy:60 peas:40', 'norwegian meatcakes', 'plate'], ['Laks with potatoes', 'salmon:160 potato:150 butter:10 dill:2', 'norwegian salmon', 'plate'], ['Brunost on bread', 'bread:40 cheddar:20 butter:5', 'brown cheese sandwich', 'slice'], ['Skillingsbolle', 'flour:50 butter:15 sugar:12 milk:20 cinnamon:1', 'norwegian cinnamon bun', 'piece']], EUR);
C('Poland', 'Polish', ['=Bigos', '=Gołąbki', '=Potato pierogi', ['Żurek', 'rye_bread:20 sausage:60 egg_boiled:50 potato:60 water:250 sour_cream:20', 'sour rye soup', 'bowl'], ['Kotlet schabowy', 'pork_tenderloin:150 breadcrumbs:20 egg:15 oil:15 potato:150 cabbage:60', 'polish pork cutlet', 'plate'], ['Placki ziemniaczane', 'potato:150 egg:20 flour:10 oil:15 sour_cream:20', 'polish potato pancakes', 'serving (3)'], ['Pączki', 'flour:50 sugar:10 egg:10 oil:15 jam:15', 'polish doughnuts', 'piece']], EUR);
C('Portugal', 'Portuguese', ['=Bacalhau à Brás', '=Pastel de nata', '=Piri piri chicken', '=Francesinha', '=Caldo verde', '=Bitoque', ['Bifana', 'pork_shoulder:100 roll:80 garlic:3 mustard:5', 'portuguese pork sandwich', 'sandwich'], ['Arroz de marisco', 'rice:200 shrimp:60 mussels:50 crab:40 tomato:50 olive_oil:12 water:100', 'seafood rice portugal', 'plate'], ['Grilled sardines (Portuguese)', 'sardine:150 potato:150 olive_oil:10 red_pepper:40', 'sardinhas assadas', 'plate']], EUR);
C('Romania', 'Romanian', [['Sarmale', 'cabbage_cooked:100 pork_ground:80 rice:40 sour_cream:30', 'romanian cabbage rolls', 'serving (3)'], ['Mici', 'beef_mince:100 pork_ground:50 garlic:5 mustard:10 bread:40', 'mititei', 'serving (4)'], ['Ciorbă de burtă', 'tripe:120 sour_cream:40 egg:15 vinegar:5 water:250', 'tripe soup romania', 'bowl'], ['Papanași', 'cottage:80 flour:30 egg:20 oil:15 sour_cream:30 jam:20', 'romanian doughnuts', 'serving']], EUR);
C('Russia', 'Russian', ['=Beef stroganoff', '=Blini', '=Shashlik', '=Borscht', ['Pelmeni with sour cream', 'flour:90 beef_mince:50 pork_ground:40 onion:15 sour_cream:30', 'russian pelmeni', 'serving (15)'], ['Olivier salad', 'potato:100 carrots:30 peas:30 egg_boiled:30 pickles:20 ham_slice:40 mayo:30', 'russian salad', 'portion'], ['Shchi', 'cabbage:120 potato:60 carrots:30 beef:50 sour_cream:20 water:250', 'cabbage soup', 'bowl'], ['Syrniki (Russian)', 'cottage:150 egg:25 flour:25 sugar:10 oil:12', 'tvorog pancakes', 'serving (3)']], EUR);
C('San Marino', 'Sammarinese', [['Torta Tre Monti', 'flour:20 butter:12 sugar:12 dark_choc:10 hazelnut:5', 'three towers cake', 'slice'], ['Piadina', 'flour:70 olive_oil:8 water:35 ham_slice:30 mozzarella:30', 'piadina romagnola', 'piece'], ['Nidi di rondine', 'pasta:150 ham_slice:30 mozzarella:40 marinara:60', 'swallow nests pasta', 'portion']], EUR);
C('Serbia', 'Serbian', [['Ćevapčići', 'beef_mince:150 onion:30 bread:60', 'cevapi serbia', 'serving (10)'], ['Pljeskavica', 'beef_mince:150 pork_ground:30 onion:20 bread:70', 'serbian burger', 'sandwich'], ['Sarma (Serbian)', 'cabbage_cooked:100 pork_ground:70 rice:40', 'serbian cabbage rolls', 'serving (3)'], ['Karađorđeva šnicla', 'pork_tenderloin:150 cream_cheese:40 breadcrumbs:20 oil:15', 'karadjordje schnitzel']], EUR);
C('Slovakia', 'Slovak', [['Bryndzové halušky', 'potato:120 flour:60 feta:60 bacon:20', 'potato dumplings with sheep cheese', 'plate'], ['Kapustnica', 'sauerkraut:150 sausage:50 mushrooms:20 sour_cream:20 water:200', 'slovak cabbage soup', 'bowl'], ['Lokše', 'potato:100 flour:30 butter:10', 'slovak potato flatbread', 'piece']], EUR);
C('Slovenia', 'Slovenian', [['Kranjska klobasa', 'sausage:150 sauerkraut:80 mustard:10 bread:40', 'carniolan sausage', 'plate'], ['Jota', 'sauerkraut:120 kidney:100 potato:60 bacon:20 water:200', 'slovenian bean soup', 'bowl'], ['Potica', 'flour:40 walnuts:20 sugar:15 butter:10 milk:15', 'slovenian nut roll', 'slice']], EUR);
C('Spain', 'Spanish', ['=Seafood paella', '=Chicken paella', '=Mixed paella', '=Gambas al ajillo', '=Albóndigas', '=Gazpacho', '=Ham croquetas', '=Fabada asturiana', '=Patatas bravas', '=Spanish omelette', '=Churros with chocolate', ['Pisto', 'zucchini:100 red_pepper:60 tomato:80 onion:30 olive_oil:15', 'spanish ratatouille'], ['Pan con tomate', 'baguette:60 tomato:50 olive_oil:10', 'pa amb tomaquet', 'serving'], ['Pulpo a la gallega', 'squid:150 potato:100 olive_oil:12 paprika:2', 'galician octopus']], EUR);
C('Sweden', 'Swedish', ['=Swedish meatballs', ['Gravlax with potatoes', 'smoked_salmon:80 potato:150 mustard:10 dill:2', 'gravad lax', 'plate'], ['Raggmunk', 'potato:150 flour:20 milk:50 egg:20 bacon:30 jam:15', 'swedish potato pancakes', 'serving'], ['Kanelbulle', 'flour:50 butter:15 sugar:12 milk:20 cinnamon:1', 'swedish cinnamon bun', 'piece'], ['Ärtsoppa', 'split_peas:150 ham_slice:40 onion:20 water:200', 'swedish pea soup', 'bowl']], EUR);
C('Switzerland', 'Swiss', ['=Rösti', ['Cheese fondue (alcohol-free)', 'swiss:120 gouda:60 bread:100 cornstarch:5 milk:60', 'fondue', 'serving'], ['Raclette', 'swiss:100 potato:200 pickles:30 onion:20', 'swiss raclette', 'plate'], ['Zürcher Geschnetzeltes', 'veal_loin:150 mushrooms:50 cream:50 butter:10', 'zurich veal in cream'], ['Birchermüesli', 'oats:50 yogurt:100 apple:60 milk:50 hazelnut:10', 'bircher muesli', 'bowl']], EUR);
C('Ukraine', 'Ukrainian', ['=Borscht', '=Chicken kiev', '=Varenyky with potato', '=Syrniki', ['Holubtsi', 'cabbage_cooked:100 pork_ground:70 rice:40 tomato_canned:50 sour_cream:20', 'ukrainian cabbage rolls', 'serving (3)'], ['Deruny', 'potato:150 onion:20 egg:20 flour:10 oil:15 sour_cream:30', 'ukrainian potato pancakes', 'serving (3)'], ['Banosh', 'cornmeal:80 sour_cream:60 feta:40 bacon:15 water:100', 'hutsul cornmeal', 'plate']], EUR);
C('United Kingdom', 'British', ['=Fish and chips', '=Full English breakfast', '=Sunday roast', '=Shepherd’s pie', '=Cottage pie', '=Bangers and mash', '=Beans on toast', '=Cornish pasty', '=Toad in the hole', '=Steak and kidney pie', '=Chicken and mushroom pie', '=Jacket potato with cheese', '=Kedgeree', '=Sticky toffee pudding', '=Apple crumble', '=Eton mess', ['Scones with jam and cream', 'flour:60 butter:15 milk:25 sugar:8 jam:20 cream:25', 'cream tea', 'serving (2)'], ['Victoria sponge', 'sponge:70 jam:15 cream:20', 'victoria sandwich', 'slice'], ['English breakfast tea with milk', 'black_tea:220 milk:30', 'cuppa', 'cup'], ['Haggis, neeps and tatties', 'lamb_mince:120 oats:30 carrots:80 potato:150 butter:10', 'haggis (shown with lamb and oats)', 'plate'], ['Welsh cawl', 'lamb:110 potato:100 leeks:40 carrots:40 water:200', 'cawl', 'bowl']], EUR);

// ======================= NORTH & CENTRAL AMERICA, CARIBBEAN (23) =======================
const NA = 'North America & Caribbean';
C('Antigua and Barbuda', 'Antiguan', [['Fungee and pepperpot', 'cornmeal:80 okra:40 water:150 beef:80 spinach:60 pumpkin:50 eggplant:40', 'antigua national dish', 'plate'], ['Ducana', 'sweet_potato:120 coconut_meat:30 flour:20 sugar:10', 'antiguan sweet potato dumpling', 'piece'], ['Saltfish with chop up', 'salt_cod:80 eggplant:80 spinach:60 okra:30 oil:10', 'antigua saltfish']], NA);
C('The Bahamas', 'Bahamian', [['Conch salad', 'squid:120 tomato:40 onion:20 green_pepper:20 lime:15', 'bahamian conch salad (shown with squid)'], ['Cracked conch with fries', 'squid:130 flour:20 oil:20 fries:120', 'cracked conch', 'plate'], ['Peas and rice (Bahamian)', 'rice:200 split_peas:60 bacon:15 tomato_paste:10', 'bahamian peas n rice', 'plate'], ['Guava duff', 'guava:80 flour:40 butter:15 sugar:20', 'bahamian guava duff', 'slice']], NA);
C('Barbados', 'Barbadian', [['Cou-cou and flying fish', 'cornmeal:80 okra:50 water:150 fish:130 tomato:40 onion:20', 'bajan cou cou', 'plate'], ['Macaroni pie', 'pasta:150 cheddar:50 egg:20 milk:40 mustard:3', 'bajan macaroni pie', 'slice'], ['Fish cakes (Bajan)', 'salt_cod:60 flour:40 onion:10 oil:20', 'bajan fishcakes', 'serving (4)'], ['Pudding and souse', 'sweet_potato:150 pork_shoulder:100 lime:10 cucumber:30 onion:15', 'bajan pudding and souse', 'plate']], NA);
C('Belize', 'Belizean', [['Rice and beans with stew chicken', 'rice:200 kidney:80 coconut_milk:30 chicken_thigh:130 onion:20', 'belize stew chicken', 'plate'], ['Hudut', 'fish:150 coconut_milk:100 plantain:150', 'garifuna hudut', 'plate'], ['Fry jacks', 'flour:60 oil:15 water:35', 'belize fry jacks', 'serving (2)'], ['Garnaches', 'corn_tortilla:60 refried:50 cheddar:20 cabbage:20 oil:10', 'belizean garnaches', 'serving (3)']], NA);
C('Canada', 'Canadian', ['=Poutine', '=Butter tart', '=Tourtière', ['Nanaimo bar', 'dark_choc:15 butter:15 icing_sugar:20 coconut_meat:10', 'nanaimo', 'piece'], ['Peameal bacon sandwich', 'pork_tenderloin:100 roll:80 mustard:5', 'back bacon sandwich', 'sandwich'], ['Montreal-style bagel with cream cheese', 'bagel:90 cream_cheese:30', 'montreal bagel', 'bagel'], ['Pancakes with maple syrup', 'pancake:150 maple:40 butter:8', 'canadian pancakes', 'plate']], NA);
C('Costa Rica', 'Costa Rican', ['=Gallo pinto', ['Casado', 'rice:180 black_beans:100 chicken_thigh:100 plantain_fried:60 cabbage:40', 'costa rican casado', 'plate'], ['Olla de carne', 'beef:120 potato:80 yam:60 corn:60 carrots:40 water:250', 'costa rica beef soup', 'bowl'], ['Arroz con leche (Costa Rica)', 'rice:80 milk:150 sugar:20 cinnamon:1', 'rice pudding costa rica', 'bowl']], NA);
C('Cuba', 'Cuban', ['=Ropa vieja', '=Moros y cristianos', '=Cuban sandwich', '=Picadillo with rice', ['Lechón asado', 'pork_roast:170 oj:20 garlic:5', 'cuban roast pork'], ['Tostones', 'plantain_fried:150 salt:1', 'fried green plantains'], ['Yuca con mojo', 'cassava_cooked:200 olive_oil:15 garlic:5 lime:10', 'cuban yuca'], ['Batido de mamey', 'papaya:150 milk:150 sugar:15', 'mamey shake cuba', 'glass']], NA);
C('Dominica', 'Dominican (Dominica)', [['Callaloo soup (Dominica)', 'spinach:150 okra:50 coconut_milk:60 crab:40 water:150', 'dominica callaloo', 'bowl'], ['Bakes and saltfish (Dominica)', 'flour:80 oil:20 salt_cod:60 tomato:30', 'dominica bakes', 'plate'], ['Provisions with stew chicken', 'yam:100 taro:100 plantain:80 chicken_thigh:120', 'dominica provisions', 'plate']], NA);
C('Dominican Republic', 'Dominican', ['=Mangú', ['La bandera', 'rice:200 kidney:100 chicken_thigh:120 lettuce:30 tomato:30', 'dominican flag lunch', 'plate'], ['Los tres golpes', 'plantain:150 sausage:60 egg_fried:50 cheddar:30 onion:20', 'mangu con los tres golpes', 'plate'], ['Sancocho dominicano', 'chicken_stewed:80 pork_shoulder:50 yam:80 cassava_cooked:80 plantain:60 corn:50 water:200', 'dominican sancocho', 'bowl'], ['Habichuelas con dulce', 'kidney:100 milk:100 sweet_potato:50 sugar:25 coconut_milk:30', 'sweet cream of beans', 'bowl']], NA);
C('El Salvador', 'Salvadoran', [['Pupusas de queso', 'masa:90 water:60 mozzarella:50 cabbage:30', 'cheese pupusas', 'serving (2)'], ['Pupusas revueltas', 'masa:90 water:60 pork_shoulder:40 refried:40 mozzarella:30', 'pupusas', 'serving (2)'], ['Yuca frita con chicharrón', 'cassava_cooked:180 pork_shoulder:60 cabbage:40 oil:15', 'yuca con chicharron', 'plate'], ['Sopa de pata', 'beef:100 corn:60 yam:60 cassava_cooked:60 water:250', 'salvadoran soup', 'bowl']], NA);
C('Grenada', 'Grenadian', [['Oil down', 'breadfruit_cooked:150 salt_cod:50 coconut_milk:80 spinach:40 chicken_thigh:60', 'grenada oil down', 'plate'], ['Lambie souse', 'squid:120 lime:10 cucumber:30 onion:15', 'conch souse grenada'], ['Nutmeg ice cream', 'ice_cream:100 cinnamon:0.5', 'grenadian ice cream', 'scoop (2)']], NA);
C('Guatemala', 'Guatemalan', [['Pepián', 'chicken_thigh:150 tomato:60 pumpkin:20 sesame:5 chili:5 rice:150', 'pepian de pollo', 'plate'], ['Jocón', 'chicken_thigh:150 green_pepper:40 coriander:10 rice:150', 'green chicken stew', 'plate'], ['Kak’ik', 'turkey:150 tomato:60 chili:5 water:200', 'turkey soup guatemala', 'bowl'], ['Rellenitos', 'plantain:120 black_beans:40 sugar:10 oil:10', 'plantain with beans dessert', 'serving (2)']], NA);
C('Haiti', 'Haitian', ['=Griot', '=Diri ak pwa', '=Legim', ['Soup joumou', 'pumpkin:150 beef:80 pasta:40 potato:50 cabbage:30 water:200', 'haitian pumpkin soup', 'bowl'], ['Pikliz with fried plantain', 'cabbage:60 carrots:30 vinegar:10 chili:3 plantain_fried:120', 'bannann peze ak pikliz', 'plate'], ['Akasan', 'cornmeal:40 milk:200 sugar:15 cinnamon:1', 'haitian corn drink', 'glass']], NA);
C('Honduras', 'Honduran', [['Baleadas', 'flour_tortilla:80 refried:60 cheddar:25 sour_cream:20', 'honduran baleada', 'serving (2)'], ['Plato típico', 'beef_sirloin:120 rice:150 refried:80 plantain_fried:60 sour_cream:20', 'honduran typical plate', 'plate'], ['Sopa de caracol', 'squid:120 coconut_milk:100 cassava_cooked:60 plantain:60 water:150', 'conch soup honduras', 'bowl']], NA);
C('Jamaica', 'Jamaican', ['=Jerk chicken', '=Ackee and saltfish', '=Curry goat', '=Rice and peas', '=Brown stew chicken', '=Stew peas with rice', '=Jamaican curry chicken', '=Escovitch fish', '=Jamaican festival', '=Bammy', '=Callaloo', ['Jamaican beef patty', 'flour:60 butter:15 beef_mince:60 onion:10 curry:2', 'beef patty', 'patty'], ['Ital stew', 'kidney:100 pumpkin:80 sweet_potato:60 carrots:40 coconut_milk:80', 'rastafarian ital stew (vegan)'], ['Sorrel drink', 'roselle:10 ginger:5 sugar:25 water:250', 'jamaican sorrel (alcohol-free)', 'glass']], NA);
C('Mexico', 'Mexican', ['=Chicken tacos', '=Al pastor tacos', '=Carne asada tacos', '=Chicken enchiladas', '=Cheese quesadilla', '=Pozole rojo', '=Chicken mole poblano', '=Huevos rancheros', '=Chilaquiles rojos', '=Cochinita pibil', '=Elote', '=Flan', '=Tres leches cake', ['Horchata', 'rice:40 milk:100 water:150 sugar:20 cinnamon:1', 'agua de horchata', 'glass'], ['Agua de jamaica', 'roselle:8 sugar:20 water:250', 'hibiscus water', 'glass'], ['Bean and vegetable tacos', 'corn_tortilla:90 black_beans:100 red_pepper:40 onion:20 salsa:30 avocado:30', 'vegan tacos mexico', 'serving (3)'], ['Champurrado', 'masa:25 milk:200 dark_choc:15 sugar:10', 'mexican chocolate atole', 'cup']], NA);
C('Nicaragua', 'Nicaraguan', ['=Gallo pinto', ['Nacatamal', 'masa:100 pork_shoulder:60 rice:20 potato:30 tomato:20 oil:10', 'nicaraguan tamal', 'piece'], ['Vigorón', 'cassava_cooked:150 pork_shoulder:60 cabbage:60 tomato:20 vinegar:5', 'vigoron', 'plate'], ['Indio viejo', 'beef:100 masa:30 tomato:40 onion:20 oj:20', 'nicaraguan beef stew']], NA);
C('Panama', 'Panamanian', [['Sancocho panameño', 'chicken_stewed:120 yam:120 corn:40 coriander:5 water:250', 'panama sancocho', 'bowl'], ['Arroz con pollo (Panama)', 'rice:220 chicken_thigh:110 peas:30 red_pepper:20 oil:12', 'panamanian chicken rice', 'plate'], ['Carimañolas', 'cassava_cooked:120 beef_mince:50 oil:15', 'cassava fritters panama', 'serving (2)'], ['Patacones', 'plantain_fried:150 salt:1', 'panama tostones']], NA);
C('Saint Kitts and Nevis', 'Kittitian', [['Stewed saltfish with spicy plantain', 'salt_cod:80 tomato:50 onion:20 oil:10 plantain:150 coconut_meat:30', 'st kitts national dish', 'plate'], ['Goat water', 'goat:120 tomato:50 breadfruit_cooked:60 water:250', 'kittitian goat stew', 'bowl'], ['Coconut dumplings', 'flour:60 coconut_meat:30 water:30', 'st kitts dumplings', 'serving']], NA);
C('Saint Lucia', 'Saint Lucian', [['Green fig and saltfish', 'banana:200 salt_cod:80 onion:20 oil:10', 'saint lucia national dish', 'plate'], ['Bouyon', 'kidney:60 beef:60 yam:60 flour:30 water:250', 'saint lucian soup', 'bowl'], ['Accra (Saint Lucia)', 'salt_cod:50 flour:40 oil:15', 'saltfish fritters', 'serving (4)']], NA);
C('Saint Vincent and the Grenadines', 'Vincentian', [['Roasted breadfruit and jackfish', 'breadfruit_cooked:200 fish:150 oil:10 lime:5', 'vincy national dish', 'plate'], ['Callaloo soup (Saint Vincent)', 'spinach:150 okra:40 coconut_milk:50 water:150', 'vincentian callaloo', 'bowl'], ['Buljol', 'salt_cod:80 tomato:40 onion:20 olive_oil:10 bread:50', 'saltfish buljol', 'plate']], NA);
C('Trinidad and Tobago', 'Trinidadian', ['=Doubles', '=Pelau', '=Chicken roti, Trinidad', '=Goat roti', '=Channa and aloo roti', '=Bake and saltfish', '=Stew chicken with rice and peas', ['Bake and shark', 'flour:80 oil:20 fish:120 lettuce:20 tomato:20', 'bake n shark', 'sandwich'], ['Trini macaroni pie', 'pasta:150 cheddar:50 egg:20 evaporated:40', 'macaroni pie trinidad', 'slice'], ['Sorrel (Trinidad)', 'roselle:10 sugar:25 cinnamon:1 water:250', 'trini sorrel', 'glass']], NA);
C('United States of America', 'American', ['=Cheeseburger', '=Mac and cheese', '=BBQ ribs', '=Pulled pork sandwich', '=Fried chicken with fries', '=Philly cheesesteak', '=Chicken Caesar salad', '=Jambalaya', '=Buffalo wings', '=Pancakes with bacon and syrup', '=Eggs Benedict', '=New York cheesecake', '=Apple pie', '=Chocolate brownie', ['Peanut butter and jelly sandwich (homemade)', 'bread:70 peanut_butter:30 jam:20', 'pb&j', 'sandwich'], ['Vegan Buddha burger', 'veggie_patty:100 burger_bun:60 lettuce:15 tomato:20 avocado:30', 'plant-based burger', 'burger'], ['Milkshake (vanilla)', 'ice_cream:120 milk:150', 'vanilla shake', 'glass'], ['Iced coffee with milk', 'coffee:200 milk:60 sugar:8', 'american iced coffee', 'glass']], NA);

// ======================= SOUTH AMERICA (12) =======================
const SA = 'South America';
C('Argentina', 'Argentinian', ['=Milanesa', '=Locro', '=Carbonada', '=Choripán', '=Beef empanadas', '=Churrasco', ['Asado plate', 'flank:150 sausage:50 parsley:5 olive_oil:8 tomato:40 lettuce:30', 'argentine asado', 'plate'], ['Provoleta', 'provolone:100 oregano:0.5 olive_oil:5', 'grilled provolone'], ['Alfajores', 'flour:30 cornstarch:20 butter:15 condensed:20 coconut_meat:5', 'dulce de leche cookies', 'serving (2)'], ['Mate', 'green_tea:250', 'yerba mate', 'cup']], SA);
C('Bolivia', 'Bolivian', ['=Salteñas', ['Silpancho', 'beef_sirloin:120 breadcrumbs:20 rice:150 potato:100 egg_fried:50 tomato:30', 'bolivian silpancho', 'plate'], ['Pique a lo macho', 'beef_sirloin:120 sausage:50 fries:120 egg_boiled:30 tomato:30 chili:5', 'bolivian pique', 'plate'], ['Sopa de maní', 'peanuts:40 beef:60 potato:60 pasta:30 water:250', 'peanut soup bolivia', 'bowl'], ['Api morado with pastel', 'cornmeal:40 sugar:20 water:200 cinnamon:1 flour:30 oil:10', 'purple corn drink with pastry', 'set']], SA);
C('Brazil', 'Brazilian', ['=Feijoada', '=Pão de queijo', '=Coxinha', '=Moqueca', '=Acarajé', '=Bobó de camarão', '=Strogonoff de frango', '=Feijão tropeiro', '=Brigadeiro', '=Rice, beans and steak', ['Açaí bowl', 'blueberries:100 banana:60 granola:30 honey:10', 'acai na tigela (shown with berries)', 'bowl'], ['Pastel de feira', 'flour:60 beef_mince:50 oil:20', 'brazilian pastel', 'piece'], ['Caipirinha-style limeade (alcohol-free)', 'lime:40 sugar:20 water:200', 'limonada suíça', 'glass'], ['Vegan feijoada', 'black_beans:200 sweet_potato:80 mushrooms:60 kale:40 onion:20 oil:10 rice:150', 'feijoada vegana', 'plate']], SA);
C('Chile', 'Chilean', ['=Pastel de choclo', '=Cazuela', ['Completo', 'sausage:60 roll:70 avocado:40 tomato:30 mayo:20', 'chilean hot dog', 'hot dog'], ['Porotos granados', 'pinto:150 corn:80 pumpkin:80 onion:20 basil:3', 'chilean bean stew'], ['Sopaipillas', 'flour:50 pumpkin:30 oil:15', 'chilean pumpkin fritters', 'serving (2)'], ['Mote con huesillo', 'barley:60 apricot_dried:40 sugar:20 water:200', 'chilean peach drink', 'glass']], SA);
C('Colombia', 'Colombian', ['=Bandeja paisa', '=Ajiaco', '=Arepa with cheese', ['Sancocho colombiano', 'chicken_stewed:100 yam:80 plantain:80 corn:50 cassava_cooked:60 water:200', 'colombian sancocho', 'bowl'], ['Arepa de huevo', 'masa:70 egg:50 oil:15 beef_mince:20', 'egg arepa', 'piece'], ['Lechona', 'pork_roast:150 rice:100 peas:30', 'colombian stuffed pork', 'plate'], ['Changua', 'milk:200 egg_poached:50 bread:30 onion:5', 'colombian milk egg soup', 'bowl']], SA);
C('Ecuador', 'Ecuadorian', [['Encebollado', 'tuna_steak:120 cassava_cooked:100 onion:30 tomato:30 water:200', 'ecuador fish soup', 'bowl'], ['Llapingachos', 'potato:150 cheddar:30 peanut_butter:15 egg_fried:50 sausage:40', 'ecuadorian potato patties', 'plate'], ['Bolón de verde', 'plantain:150 cheddar:30 butter:8', 'plantain dumpling ecuador', 'piece'], ['Ceviche ecuatoriano', 'shrimp:150 tomato:60 lime:20 onion:20 oj:20', 'ecuador shrimp ceviche', 'bowl']], SA);
C('Guyana', 'Guyanese', [['Guyanese pepperpot', 'beef:150 cinnamon:1 brown_sugar:8 chili:3 onion:20 bread:60', 'pepper pot guyana', 'plate'], ['Cook-up rice', 'rice:220 split_peas:60 coconut_milk:60 chicken_thigh:80', 'guyanese cook up', 'plate'], ['Metemgee', 'cassava_cooked:100 plantain:80 yam:60 coconut_milk:80 salt_cod:40', 'metemgee', 'bowl'], ['Guyanese roti and curry', 'flour:90 oil:15 water:40 chicken_thigh:120 curry:5 potato:50', 'guyana roti', 'plate']], SA);
C('Paraguay', 'Paraguayan', [['Sopa paraguaya', 'cornmeal:60 cheddar:40 onion:30 milk:50 egg:20 butter:10', 'paraguayan cornbread', 'slice'], ['Chipa', 'tapioca:50 cheddar:30 egg:15 butter:8 milk:15', 'paraguay cheese bread', 'serving (2)'], ['Bori bori', 'chicken_stewed:100 cornmeal:40 cheddar:20 water:250', 'chicken dumpling soup paraguay', 'bowl'], ['Tereré', 'green_tea:250 mint:1', 'cold yerba mate', 'cup']], SA);
C('Peru', 'Peruvian', ['=Lomo saltado', '=Ceviche', '=Ají de gallina', '=Causa limeña', '=Anticuchos', '=Arroz chaufa', '=Pollo a la brasa with fries', '=Tacu tacu', '=Chupe de camarones', ['Papa a la huancaína', 'potato:180 cheddar:30 evaporated:30 chili:5 egg_boiled:25', 'huancaina potatoes'], ['Chicha morada', 'pineapple:40 sugar:20 water:200 cinnamon:1', 'purple corn drink', 'glass'], ['Quinoa stew (vegan)', 'quinoa:180 potato:60 pumpkin:60 peas:30 onion:20 oil:8', 'quinoa atamalada vegan']], SA);
C('Suriname', 'Surinamese', [['Pom', 'taro:150 chicken_thigh:100 oj:20 tomato:30 butter:10', 'surinamese pom', 'slice'], ['Moksi alesi', 'rice:200 kidney:60 salt_cod:40 chicken_thigh:50 oil:10', 'mixed rice suriname', 'plate'], ['Roti kip (Suriname)', 'flour:90 split_peas:30 chicken_thigh:110 potato:60 curry:5 oil:12', 'surinamese roti', 'plate']], SA);
C('Uruguay', 'Uruguayan', [['Chivito', 'beef_sirloin:100 ham_slice:30 mozzarella:30 egg_fried:50 bread:80 lettuce:20 tomato:20 mayo:15', 'uruguay chivito', 'sandwich'], ['Asado uruguayo', 'flank:180 sausage:40 bread:30', 'uruguayan barbecue', 'plate'], ['Torta frita', 'flour:60 oil:15 water:30 sugar:5', 'uruguayan fried bread', 'piece']], SA);
C('Venezuela', 'Venezuelan', ['=Pabellón criollo', '=Arepa reina pepiada', '=Arepa with shredded beef', ['Cachapa', 'corn:120 flour:20 mozzarella:50 butter:10', 'corn pancake with cheese', 'piece'], ['Tequeños', 'flour:40 mozzarella:40 oil:15', 'cheese sticks venezuela', 'serving (4)'], ['Hallaca', 'masa:80 pork_shoulder:40 chicken_thigh:30 raisins:5 olives:5 oil:10', 'venezuelan tamal', 'piece']], SA);

// ======================= OCEANIA (14) =======================
const OC = 'Oceania';
C('Australia', 'Australian', ['=Vegemite toast', '=Lamington', '=Pavlova', '=Anzac biscuits', '=Avocado toast', ['Aussie meat pie', 'pie_crust:80 beef_mince:90 gravy:40 onion:15', 'australian meat pie', 'pie'], ['Chicken parmy with chips', 'chicken_fried:160 marinara:60 mozzarella:40 fries:150', 'parma; parmi', 'plate'], ['Barramundi with salad', 'fish:170 lettuce:50 tomato:40 olive_oil:10 lemon:5', 'grilled barramundi', 'plate'], ['Flat white', 'coffee:60 milk:120', 'australian flat white', 'cup']], OC);
C('Fiji', 'Fijian', ['=Kokoda', '=Lovo', ['Rourou', 'spinach:150 coconut_milk:80 onion:20', 'taro leaves in coconut fiji'], ['Fijian fish curry', 'fish:150 curry:5 coconut_milk:60 tomato:40 rice:200', 'fiji indian fish curry', 'plate'], ['Cassava cake (Fiji)', 'cassava_cooked:100 coconut_milk:40 sugar:20', 'fijian cassava pudding', 'slice']], OC);
C('Kiribati', 'I-Kiribati', [['Te bua toro', 'fish:150 coconut_milk:60 rice:200', 'kiribati fish in coconut', 'plate'], ['Palusami (Kiribati)', 'spinach:120 coconut_milk:80 onion:15', 'coconut wrapped greens'], ['Breadfruit chips', 'breadfruit_cooked:150 oil:15', 'kiribati breadfruit fries']], OC);
C('Marshall Islands', 'Marshallese', [['Coconut crab with rice', 'crab:150 coconut_milk:50 rice:200', 'marshall islands crab', 'plate'], ['Bwiro', 'breadfruit_cooked:150', 'preserved breadfruit', 'portion'], ['Fish with breadfruit', 'tuna_steak:150 breadfruit_cooked:150 coconut_milk:40', 'marshallese fish plate', 'plate']], OC);
C('Federated States of Micronesia', 'Micronesian', [['Pohnpei taro and fish', 'taro:150 fish:150 coconut_milk:40', 'micronesia taro fish', 'plate'], ['Kelaguen (Micronesia)', 'chicken_meat:120 lemon:15 coconut_meat:30 onion:15', 'micronesian kelaguen'], ['Breadfruit in coconut', 'breadfruit_cooked:180 coconut_milk:60', 'micronesian breadfruit']], OC);
C('Nauru', 'Nauruan', [['Coconut fish', 'fish:150 coconut_milk:60 lime:10', 'nauru coconut fish'], ['Nauruan fried rice', 'rice:250 egg:50 sausage:40 soy:10 oil:15', 'nauru fried rice', 'plate'], ['Noddy bird with rice (shown as chicken)', 'chicken_thigh:150 rice:200', 'nauru bird and rice', 'plate']], OC);
C('New Zealand', 'New Zealander', ['=Hangi', ['Pāua fritters', 'squid:100 egg:30 flour:20 oil:15', 'paua fritters (shown with squid)', 'serving (2)'], ['Kiwi meat pie', 'pie_crust:80 beef_mince:90 cheddar:20 gravy:30', 'mince and cheese pie', 'pie'], ['Hokey pokey ice cream', 'ice_cream:100 sugar:10', 'hokey pokey', 'scoop (2)'], ['Kūmara and lamb roast', 'lamb_leg:150 sweet_potato:150 carrots:40 gravy:40', 'nz roast lamb', 'plate']], OC);
C('Palau', 'Palauan', [['Taro with fish (Palau)', 'taro:150 fish:150 coconut_milk:40', 'palauan taro', 'plate'], ['Ulkoll', 'tapioca:60 coconut_milk:40 sugar:10', 'palau tapioca pudding', 'bowl'], ['Palauan fish soup', 'fish:120 coconut_milk:50 water:250', 'palau fish soup', 'bowl']], OC);
C('Papua New Guinea', 'Papua New Guinean', [['Mumu', 'pork_shoulder:120 sweet_potato:120 spinach:60 coconut_milk:40', 'png earth oven', 'plate'], ['Sago with fish', 'tapioca:70 fish:120 water:100', 'png sago', 'plate'], ['Kaukau with greens', 'sweet_potato:200 spinach:80 coconut_milk:40', 'sweet potato png (vegan)']], OC);
C('Samoa', 'Samoan', [['Oka', 'fish:150 coconut_milk:80 lime:15 cucumber:30 onion:15', 'samoan raw fish'], ['Palusami', 'spinach:120 coconut_milk:100 onion:15', 'samoan palusami (vegan)'], ['Sapasui', 'rice_noodles:200 beef:80 soy:15 cabbage:40 oil:10', 'samoan chop suey', 'plate'], ['Panipopo', 'flour:50 coconut_milk:50 sugar:15 butter:8', 'samoan coconut buns', 'serving (2)']], OC);
C('Solomon Islands', 'Solomon Islander', [['Poi (Solomon Islands)', 'taro:200 coconut_milk:40', 'solomon taro pudding'], ['Fish in coconut (Solomons)', 'fish:150 coconut_milk:70 onion:15 rice:200', 'solomon fish curry', 'plate'], ['Cassava pudding (Solomons)', 'cassava_cooked:120 coconut_milk:40 sugar:15', 'solomon cassava pudding', 'slice']], OC);
C('Tonga', 'Tongan', [['Ota ika', 'fish:150 coconut_milk:80 lime:15 tomato:30 onion:15', 'tongan raw fish'], ['Lu pulu', 'beef:120 spinach:100 coconut_milk:80 onion:15', 'tongan corned beef in taro leaves'], ['Faikakai topai', 'flour:50 coconut_milk:50 brown_sugar:20', 'tongan dumplings', 'serving']], OC);
C('Tuvalu', 'Tuvaluan', [['Pulaka with fish', 'taro:180 fish:120 coconut_milk:40', 'tuvalu swamp taro', 'plate'], ['Tuvalu coconut tuna', 'tuna_steak:150 coconut_milk:60 lime:10', 'tuvaluan tuna'], ['Fekei', 'taro:120 coconut_meat:30 sugar:10', 'tuvalu pudding', 'portion']], OC);
C('Vanuatu', 'Ni-Vanuatu', [['Laplap', 'yam:150 cassava_cooked:80 coconut_milk:60 pork_shoulder:60', 'vanuatu national dish', 'portion'], ['Simboro', 'cassava_cooked:120 spinach:40 coconut_milk:50', 'vanuatu leaf parcels', 'serving'], ['Tuluk', 'cassava_cooked:120 pork_ground:60 coconut_milk:30', 'vanuatu tuluk', 'piece']], OC);

// ======================= TERRITORIES & DISTINCT FOOD MARKETS =======================
const TE = 'Territories';
C('Taiwan', 'Taiwanese', [['Beef noodle soup', 'egg_noodles:220 beef:120 pak_choi:40 soy:15 stock:350', 'niu rou mian', 'bowl'], ['Lu rou fan', 'rice:220 pork_ground:100 soy:15 egg_boiled:30 sugar:5', 'braised pork rice', 'bowl'], ['Bubble tea', 'black_tea:200 milk:60 tapioca:30 sugar:20', 'boba milk tea', 'glass'], ['Gua bao', 'flour:60 pork_shoulder:60 peanuts:10 sugar:5 pickles:10', 'taiwanese pork bun', 'piece']], TE);
C('Kosovo', 'Kosovar', [['Flija (Kosovo)', 'flour:60 cream:40 butter:15 water:40', 'kosovo flia', 'slice'], ['Pite', 'phyllo:70 beef_mince:60 onion:20 butter:15', 'kosovar pie', 'slice'], ['Tavë prizreni', 'lamb:120 eggplant:60 tomato:50 green_pepper:30 olive_oil:10', 'prizren casserole']], TE);
C('Cook Islands', 'Cook Islands', [['Ika mata', 'fish:150 coconut_milk:80 lime:15 tomato:30 cucumber:30', 'cook islands raw fish'], ['Rukau', 'spinach:150 coconut_milk:80', 'taro leaves in coconut (vegan)'], ['Poke (Cook Islands)', 'banana:150 tapioca:30 coconut_milk:40', 'cook islands banana pudding', 'portion']], TE);
C('Niue', 'Niuean', [['Takihi', 'taro:120 papaya:100 coconut_milk:60', 'niue takihi', 'portion'], ['Niue fish in coconut', 'fish:150 coconut_milk:60 lime:10'], ['Uga with rice (shown as crab)', 'crab:150 coconut_milk:40 rice:200', 'coconut crab niue', 'plate']], TE);
C('Hong Kong', 'Hong Kong', [['Wonton noodles', 'egg_noodles:200 shrimp:60 pork_ground:30 stock:300', 'hong kong wonton mein', 'bowl'], ['Pineapple bun with butter', 'flour:60 sugar:15 butter:15 egg:10', 'bolo bao', 'piece'], ['Hong Kong milk tea', 'black_tea:180 evaporated:50 sugar:10', 'silk stocking tea', 'cup'], ['Egg tart (Hong Kong)', 'pie_crust:30 egg:30 milk:40 sugar:12', 'dan tat', 'piece'], ['Cheung fun', 'rice_flour:60 water:80 shrimp:40 soy:10', 'rice noodle rolls', 'serving']], TE);
C('Macau', 'Macanese', [['Minchi', 'beef_mince:100 pork_ground:40 potato:80 soy:10 egg_fried:50 rice:150', 'macanese minchi', 'plate'], ['Portuguese egg tart (Macau)', 'puff_pastry:30 egg:25 milk:40 cream:15 sugar:12', 'pastel de nata macau', 'piece'], ['Pork chop bun', 'pork_tenderloin:100 roll:70 soy:5', 'zhu pa bao', 'sandwich']], TE);
C('Puerto Rico', 'Puerto Rican', ['=Arroz con gandules', '=Pastelón', ['Mofongo con camarones', 'plantain_fried:200 shrimp:100 garlic:5 olive_oil:10', 'shrimp mofongo', 'plate'], ['Alcapurrias', 'banana:80 taro:40 beef_mince:50 oil:15', 'puerto rican fritters', 'serving (2)'], ['Coquito-style coconut drink (alcohol-free)', 'coconut_milk:80 condensed:40 evaporated:60 cinnamon:1', 'coquito sin alcohol', 'glass']], TE);
C('Greenland', 'Greenlandic', [['Suaasat', 'lamb:120 barley:40 onion:20 water:250', 'greenlandic soup (shown with lamb)', 'bowl'], ['Greenland halibut with potatoes', 'fish:160 potato:150 butter:10', 'kalaalit fish', 'plate'], ['Musk ox stew (shown as beef)', 'beef:150 potato:80 carrots:40 gravy:40', 'greenland stew']], TE);
C('French Polynesia', 'Tahitian', [['Poisson cru', 'fish:150 coconut_milk:80 lime:15 cucumber:30 tomato:30', 'tahitian raw fish'], ['Tahitian fish with taro', 'fish:150 taro:150 coconut_milk:30', 'tahiti fish and taro', 'plate'], ['Po’e', 'banana:120 tapioca:30 coconut_milk:40 sugar:10', 'tahitian fruit pudding', 'portion']], TE);
C('Guam', 'Chamorro', [['Chicken kelaguen', 'chicken_meat:130 lemon:15 coconut_meat:30 onion:15 chili:3', 'kelaguen mannok'], ['Red rice (Chamorro)', 'rice:250 tomato_paste:5 oil:8 onion:15', 'hineksa agaga', 'plate'], ['Chamorro BBQ plate', 'chicken_leg:150 pork_shoulder:60 rice:200 soy:10', 'guam barbecue', 'plate']], TE);
C('Aruba', 'Aruban', [['Keshi yena', 'cheddar:60 gouda:40 chicken_meat:80 olives:10 raisins:5 tomato:30', 'stuffed cheese aruba'], ['Pastechi', 'flour:60 beef_mince:50 cheddar:20 oil:20', 'aruban pastechi', 'piece'], ['Funchi', 'cornmeal:80 water:150 butter:8', 'aruban cornmeal']], TE);
C('Curaçao', 'Curaçaoan', [['Stoba', 'goat:150 papaya:60 onion:20 tomato:30', 'curacao goat stew'], ['Funchi with fish', 'cornmeal:80 water:150 fish:130', 'curacao funchi', 'plate'], ['Keshi yena (Curaçao)', 'gouda:100 chicken_meat:80 tomato:30 olives:10', 'curacao stuffed cheese']], TE);
C('Bermuda', 'Bermudian', [['Bermuda fish chowder', 'fish:120 tomato_canned:80 potato:60 onion:20 carrots:20 water:200', 'bermudian chowder', 'bowl'], ['Codfish and potatoes', 'salt_cod:100 potato:200 banana:60 avocado:40 tomato:40', 'bermuda sunday breakfast', 'plate'], ['Fish sandwich (Bermuda)', 'fish:120 bread:80 cabbage:30 mayo:15', 'bermuda fish sandwich', 'sandwich']], TE);
C('New Caledonia', 'New Caledonian', [['Bougna', 'chicken_thigh:120 yam:100 sweet_potato:80 banana:60 coconut_milk:60', 'kanak bougna', 'portion'], ['Venison curry (shown as beef)', 'beef:150 curry:5 coconut_milk:50 rice:200', 'new caledonia curry', 'plate'], ['Coconut crab salad', 'crab:120 lettuce:50 lime:10 coconut_milk:20', 'new caledonian crab salad']], TE);
C('Réunion', 'Réunionese', [['Rougail saucisse', 'sausage:120 tomato:100 onion:30 ginger:3 rice:200', 'reunion rougail', 'plate'], ['Cari poulet', 'chicken_thigh:150 tomato:60 turmeric:2 onion:30 rice:200', 'reunion chicken curry', 'plate'], ['Samoussas (Réunion)', 'flour:50 beef_mince:40 onion:15 oil:20', 'reunion samosas', 'serving (3)']], TE);
C('Martinique', 'Martinican', [['Colombo de poulet', 'chicken_thigh:150 curry:5 eggplant:40 potato:60 rice:200', 'martinique colombo', 'plate'], ['Accras de morue', 'salt_cod:50 flour:40 oil:15 chili:2', 'cod fritters', 'serving (4)'], ['Féroce d’avocat', 'avocado:100 salt_cod:40 cassava_cooked:40 chili:3', 'martinique feroce']], TE);
C('Guadeloupe', 'Guadeloupean', [['Bokit', 'flour:70 oil:15 water:35 salt_cod:40 tomato:20', 'guadeloupe bokit', 'sandwich'], ['Court-bouillon de poisson', 'fish:160 tomato:60 onion:20 lime:10 water:100', 'guadeloupe fish stew'], ['Blaff', 'fish:150 lime:15 onion:15 water:200', 'guadeloupe blaff', 'bowl']], TE);
C('Western Sahara', 'Sahrawi', [['Sahrawi couscous', 'couscous:200 lamb:100 carrots:40 zucchini:40 chickpeas:30', 'sahrawi couscous', 'plate'], ['Sahrawi tea', 'green_tea:150 mint:2 sugar:15', 'atay sahrawi', 'glass'], ['Camel meat stew (shown as beef)', 'beef:150 onion:30 tomato:40 oil:10', 'sahrawi meat stew']], TE);

// ======================= DESSERTS & DRINKS FROM EVERYWHERE (no alcohol) =======================
C('Worldwide desserts', 'International dessert', [['Chocolate mousse', 'dark_choc:40 cream:50 egg:20 sugar:10', 'mousse au chocolat', 'pot'], ['Crêpe Suzette (alcohol-free)', 'flour:30 milk:60 egg:20 butter:10 oj:30 sugar:10', 'orange crepes', 'serving'], ['Profiteroles', 'flour:30 butter:20 egg:30 cream:40 dark_choc:15', 'cream puffs', 'serving (4)'], ['Carrot cake', 'flour:30 carrots:30 sugar:20 oil:15 egg:15 cream_cheese:20 walnuts:5', 'carrot cake with frosting', 'slice'], ['Red velvet cake', 'flour:35 sugar:25 butter:15 egg:15 buttermilk:20 cream_cheese:20 cocoa_powder:3', 'red velvet', 'slice'], ['Fruit salad', 'apple:60 banana:60 strawberries:50 pineapple:50', 'mixed fruit salad', 'bowl'], ['Mango sorbet', 'mango:100 sugar:20 water:30', 'mango sorbet', 'scoop (2)'], ['Bread and butter pudding', 'bread:50 milk:80 egg:25 butter:10 sugar:12 raisins:10', 'bread pudding', 'portion'], ['Cinnamon roll', 'flour:60 butter:15 sugar:15 milk:25 cinnamon:1 cream_cheese:10', 'cinnamon bun', 'piece'], ['Granola bar (homemade)', 'granola:30 butter:5 sugar:15', 'cereal bar homemade', 'piece'], ['Coconut macaroons', 'coconut_meat:40 sugar:15 egg:10', 'macaroons', 'serving (2)'], ['Banana bread', 'flour:35 banana:40 sugar:15 butter:10 egg:10', 'banana loaf', 'slice'], ['Lemon tart', 'pie_crust:40 lemon:15 egg:25 sugar:20 butter:10', 'tarte au citron', 'slice'], ['Pecan pie', 'pie_crust:40 walnuts:25 sugar:25 butter:10 egg:15', 'pecan tart', 'slice'], ['Mochi ice cream', 'sticky_rice:30 ice_cream:40 sugar:5', 'mochi ice', 'serving (2)'], ['Halva', 'tahini:40 sugar:30', 'tahini halva', 'portion'], ['Dulce de leche crepes', 'flour:30 milk:60 egg:20 condensed:30', 'panqueques con dulce de leche', 'serving'], ['Sweet potato pie', 'pie_crust:40 sweet_potato:80 sugar:15 milk:30 egg:15 cinnamon:1', 'soul food sweet potato pie', 'slice'], ['Vegan chocolate cake', 'flour:40 sugar:25 oil:15 cocoa_powder:8 water:40 vinegar:2', 'plant-based chocolate cake', 'slice'], ['Coconut rice pudding (vegan)', 'rice:60 coconut_milk:120 sugar:15', 'vegan rice pudding', 'bowl']], 'Worldwide');
C('Worldwide drinks', 'International drink', [['Fresh orange juice', 'oj:250', 'freshly squeezed orange juice', 'glass'], ['Lemonade (homemade)', 'lemon:40 sugar:25 water:200', 'fresh lemonade', 'glass'], ['Iced tea (homemade)', 'black_tea:250 lemon:10 sugar:15', 'sweet tea', 'glass'], ['Hot chocolate', 'milk:220 cocoa_powder:10 sugar:15', 'hot cocoa', 'cup'], ['Cappuccino', 'coffee:60 milk:120', 'cappuccino', 'cup'], ['Café latte', 'coffee:60 milk:200', 'latte', 'cup'], ['Americano', 'coffee:240', 'black coffee americano', 'cup'], ['Espresso', 'coffee:40', 'espresso shot', 'cup'], ['Green smoothie', 'spinach:40 banana:80 apple:60 water:150', 'green juice smoothie', 'glass'], ['Banana smoothie', 'banana:120 milk:200 honey:10', 'banana shake', 'glass'], ['Strawberry smoothie', 'strawberries:120 yogurt:100 milk:100 honey:8', 'strawberry shake', 'glass'], ['Mango smoothie', 'mango:120 yogurt:100 milk:100', 'mango shake', 'glass'], ['Protein shake with milk', 'milk:250 banana:60 peanut_butter:15', 'homemade protein shake', 'glass'], ['Coconut water (fresh)', 'coconut_water:300', 'young coconut water', 'glass'], ['Watermelon juice (fresh)', 'watermelon:300', 'agua de sandia', 'glass'], ['Sugarcane juice', 'sugarcane:250', 'ganne ka ras; caldo de cana', 'glass'], ['Ginger beer (homemade, alcohol-free)', 'ginger:15 sugar:25 lemon:10 water:250', 'ginger drink', 'glass'], ['Tamarind drink', 'tamarind:30 sugar:25 water:250', 'agua de tamarindo', 'glass'], ['Passion fruit juice', 'passion:60 sugar:20 water:200', 'maracuya juice', 'glass'], ['Guava juice', 'guava:120 sugar:15 water:150', 'guava nectar homemade', 'glass'], ['Lychee drink', 'lychee:100 sugar:10 water:150', 'lychee juice', 'glass'], ['Golden milk', 'milk:220 turmeric:2 honey:8 ginger:2', 'turmeric latte', 'cup'], ['Soy milk tea', 'black_tea:150 soy_milk:100 sugar:8', 'vegan milk tea', 'cup'], ['Kefir drink', 'kefir:250', 'kefir', 'glass'], ['Lassi (sweet)', 'yogurt:150 water:100 sugar:15', 'sweet lassi', 'glass'], ['Salt lassi', 'yogurt:150 water:100 cumin:1', 'namkeen lassi', 'glass'], ['Ayran (homemade)', 'yogurt:150 water:100 salt:1', 'turkish yogurt drink', 'glass']], 'Worldwide');

// ======================= MORE AMERICAN (USA) =======================
C('United States of America', 'American', [
  // Southern & soul food
  ['Fried chicken, collard greens and mac and cheese', 'chicken_fried:180 kale:100 pasta:100 cheddar:40 milk:30 butter:10', 'soul food plate', 'plate'],
  ['Smothered pork chops', 'pork_tenderloin:170 gravy:80 onion:30 flour:10 oil:10', 'southern smothered chops'],
  ['Chicken fried steak with gravy', 'beef_sirloin:150 flour:25 egg:20 oil:20 milk:80 butter:10', 'country fried steak', 'plate'],
  ['Shrimp po’ boy', 'shrimp:120 flour:20 oil:20 baguette:100 lettuce:20 tomato:20 mayo:15', 'po boy sandwich', 'sandwich'],
  ['Red beans and rice', 'kidney:180 sausage:50 rice:200 onion:20 celery_raw:15 green_pepper:15', 'new orleans red beans', 'plate'],
  ['Dirty rice', 'rice:220 beef_mince:60 liver:30 onion:20 green_pepper:20 celery_raw:15 oil:10', 'cajun dirty rice', 'plate'],
  ['Chicken and dumplings', 'chicken_stewed:130 flour:60 milk:40 butter:15 carrots:30 celery:20 stock:200', 'southern chicken and dumplings', 'bowl'],
  ['Hoppin’ John', 'cowpeas:160 rice:180 bacon:20 onion:20', 'hoppin john', 'plate'],
  ['Collard greens with smoked turkey', 'kale:200 turkey:60 onion:20 vinegar:5', 'southern collards'],
  ['Cornbread', 'cornmeal:50 flour:25 buttermilk:50 egg:15 butter:15 sugar:8', 'southern cornbread', 'slice'],
  ['Hush puppies (homemade)', 'cornmeal:50 flour:15 buttermilk:30 oil:20 onion:10', 'hushpuppies', 'serving (5)'],
  ['Fried catfish with fries', 'catfish:160 cornmeal:25 oil:20 fries:150', 'southern fried catfish', 'plate'],
  ['Candied yams', 'sweet_potato:200 brown_sugar:25 butter:15 cinnamon:1', 'candied sweet potatoes'],
  ['Banana pudding', 'banana:80 milk:100 sugar:20 egg:15 cornstarch:8 shortbread:20 whipped:20', 'southern banana pudding', 'bowl'],
  ['Peach cobbler', 'peach:150 flour:40 butter:20 sugar:30 milk:30', 'peach cobbler', 'portion'],
  ['Pecan pie (Southern)', 'pie_crust:40 walnuts:25 brown_sugar:25 butter:12 egg:15', 'southern pecan pie', 'slice'],
  ['Biscuits with honey butter', 'flour:70 butter:25 buttermilk:40 honey:10', 'buttermilk biscuits', 'serving (2)'],
  ['Shrimp boil (homemade)', 'shrimp:200 corn:150 potato:150 sausage:60 butter:20', 'lowcountry boil', 'plate'],
  // Cajun & Creole
  ['Crawfish étouffée', 'shrimp:150 butter:20 flour:15 onion:30 celery_raw:20 green_pepper:20 rice:200', 'etouffee', 'plate'],
  ['Seafood gumbo', 'shrimp:80 crab:50 okra:60 flour:15 oil:15 onion:30 rice:150 stock:200', 'creole seafood gumbo', 'bowl'],
  ['Blackened salmon with rice', 'salmon:160 paprika:3 butter:10 rice:200', 'cajun blackened salmon', 'plate'],
  ['Muffuletta', 'bread:120 ham_slice:40 provolone:30 olives:30 olive_oil:10', 'muffuletta sandwich', 'sandwich'],
  ['Beignets', 'flour:60 oil:20 sugar:8 icing_sugar:15 milk:25 egg:10', 'new orleans beignets', 'serving (3)'],
  // BBQ
  ['Smoked brisket with sides', 'beef_brisket:170 bbq:30 bread:30 potato:100 mayo:15 cabbage:60', 'texas bbq plate', 'plate'],
  ['Pulled pork plate', 'pork_roast:150 bbq:30 cabbage:60 mayo:10 baked_beans:120 bread:30', 'carolina bbq plate', 'plate'],
  ['Baby back ribs with corn', 'ribs:250 bbq:40 corn:120 butter:8', 'bbq ribs and corn', 'plate'],
  ['Burnt ends', 'beef_brisket:150 bbq:35 brown_sugar:8', 'kansas city burnt ends'],
  ['Smoked chicken with mac and cheese', 'chicken_leg:200 pasta:120 cheddar:40 milk:30 butter:8', 'bbq chicken plate', 'plate'],
  ['Baked beans with bacon', 'baked_beans:200 bacon:20 brown_sugar:10', 'bbq baked beans'],
  ['Coleslaw (creamy)', 'cabbage:120 carrots_raw:30 mayo:30 vinegar:5 sugar:5', 'creamy coleslaw', 'portion'],
  ['Potato salad (American)', 'potato:180 mayo:35 egg_boiled:30 celery_raw:15 mustard:5 pickles:10', 'classic potato salad', 'portion'],
  // Tex-Mex
  ['Texas chili', 'beef:170 tomato_canned:80 onion:30 chili_powder:5 cumin:2', 'chili con carne texas', 'bowl'],
  ['Beef fajita plate', 'flank:150 red_pepper:50 onion:40 flour_tortilla:90 rice:120 refried:80 guacamole:30', 'tex-mex fajitas', 'plate'],
  ['Cheese enchiladas with chili gravy', 'corn_tortilla:90 cheddar:70 gravy:60 onion:15 rice:120 refried:80', 'tex-mex enchiladas', 'plate'],
  ['Breakfast tacos', 'flour_tortilla:80 egg_scrambled:100 potato:50 bacon:20 cheddar:20 salsa:20', 'texas breakfast tacos', 'serving (2)'],
  ['Queso dip with chips', 'monterey:80 milk:30 tomato:30 chili:5 taco_shell:60', 'chile con queso', 'serving'],
  ['Frito pie', 'taco_shell:60 beef:80 kidney:40 tomato_canned:40 cheddar:30 onion:10', 'walking taco', 'bowl'],
  // Diner & classics
  ['Classic diner breakfast', 'egg_fried:100 bacon:30 potato:120 bread:60 butter:10 jam:15', 'two eggs any style', 'plate'],
  ['Buttermilk pancakes', 'pancake:150 butter:10 maple:40', 'pancake stack', 'stack (3)'],
  ['Waffles with fried chicken and syrup', 'waffle:90 chicken_fried:120 maple:30', 'chicken and waffles diner', 'plate'],
  ['Western omelette', 'egg:150 ham_slice:40 green_pepper:30 onion:20 cheddar:25 butter:8', 'denver omelette'],
  ['Corned beef hash with eggs', 'beef_brisket:100 potato:150 onion:20 egg_fried:100 oil:10', 'hash and eggs', 'plate'],
  ['Patty melt', 'beef_patty:110 rye_bread:70 swiss:30 onion:40 butter:10', 'patty melt', 'sandwich'],
  ['Grilled cheese and tomato soup', 'bread:70 cheddar:40 butter:10 tomato_canned:200 cream:20', 'grilled cheese with tomato soup', 'meal'],
  ['Meatball sub', 'beef_mince:120 roll:100 marinara:80 mozzarella:30', 'meatball sandwich', 'sandwich'],
  ['Chicken pot pie (homemade)', 'chicken_meat:100 peas:30 carrots:30 milk:60 butter:15 flour:10 pie_crust:60', 'pot pie', 'pie'],
  ['Pot roast with vegetables', 'pot_roast:170 potato:100 carrots:60 onion:30 gravy:40', 'sunday pot roast', 'plate'],
  ['Salisbury steak', 'beef_mince:150 onion:30 gravy:80 mash:180', 'salisbury steak dinner', 'plate'],
  ['Turkey club wrap', 'flour_tortilla:80 turkey:70 bacon:15 lettuce:20 tomato:20 mayo:12', 'turkey wrap', 'wrap'],
  ['Chicken salad sandwich', 'bread:70 chicken_meat:90 mayo:25 celery_raw:15', 'chicken salad on bread', 'sandwich'],
  ['Egg salad sandwich', 'bread:70 egg_boiled:100 mayo:25 mustard:3', 'egg mayo sandwich', 'sandwich'],
  ['BLT (homemade)', 'bread:70 bacon:30 lettuce:20 tomato:40 mayo:15', 'bacon lettuce tomato', 'sandwich'],
  ['Hot dog with mustard and onions', 'sausage:60 burger_bun:50 mustard:8 onion:10', 'classic hot dog', 'hot dog'],
  ['Corn dog', 'sausage:60 cornmeal:30 flour:15 oil:15 milk:15', 'corndog', 'piece'],
  ['Chicken nuggets (homemade)', 'chicken_breast:120 breadcrumbs:25 egg:15 oil:15', 'homemade nuggets', 'serving (6)'],
  ['Onion rings', 'onion:100 flour:25 breadcrumbs:15 oil:20 milk:20', 'beer-free onion rings', 'serving'],
  ['Loaded baked potato', 'potato_baked:250 cheddar:30 bacon:15 sour_cream:30 onion:5', 'loaded potato', 'potato'],
  ['Clam chowder (New England)', 'clams:80 potato:80 milk:150 cream:30 bacon:15 onion:20 butter:8', 'new england chowder', 'bowl'],
  ['Lobster bisque-style crab soup', 'crab:80 cream:60 milk:100 tomato_paste:10 butter:10', 'crab bisque', 'bowl'],
  ['Fish tacos (Baja-style)', 'cod:120 flour:15 oil:12 corn_tortilla:90 cabbage:30 mayo:15 lime:5', 'baja fish tacos usa', 'serving (3)'],
  ['Cobb salad with ranch', 'lettuce:120 chicken_breast:90 bacon:20 egg_boiled:50 avocado:40 blue_cheese:20 mayo:20 buttermilk:10', 'cobb with ranch', 'bowl'],
  ['Wedge salad', 'iceberg:150 blue_cheese:25 bacon:15 tomato:30 mayo:15', 'iceberg wedge'],
  ['Taco salad', 'lettuce:100 beef_mince:90 cheddar:25 tomato:40 taco_shell:30 sour_cream:20 salsa:20', 'tex-mex taco salad', 'bowl'],
  ['Chicken caesar wrap', 'flour_tortilla:80 chicken_breast:90 lettuce:30 parmesan:10 mayo:15', 'caesar wrap', 'wrap'],
  ['Mac and cheese (baked)', 'pasta:180 cheddar:60 milk:80 butter:15 flour:8 breadcrumbs:10', 'baked macaroni and cheese', 'portion'],
  ['Green bean casserole', 'green_beans:150 mushrooms:40 cream:30 milk:30 onion:15 oil:5', 'thanksgiving green beans'],
  ['Mashed potatoes and gravy', 'mash:200 gravy:60', 'mash and gravy'],
  ['Stuffing (homemade)', 'bread:60 butter:15 celery_raw:20 onion:20 stock:60', 'thanksgiving stuffing', 'portion'],
  ['Pumpkin pie', 'pie_crust:40 pumpkin:80 evaporated:40 sugar:20 egg:15 cinnamon:1', 'thanksgiving pumpkin pie', 'slice'],
  // Regional
  ['Hawaiian plate lunch', 'rice:250 chicken_thigh:120 teriyaki:20 pasta:80 mayo:20', 'plate lunch with mac salad', 'plate'],
  ['Loco moco', 'rice:250 beef_patty:110 egg_fried:50 gravy:60', 'hawaiian loco moco', 'plate'],
  ['Kalua pork with rice', 'pork_roast:150 cabbage:40 rice:220', 'kalua pig', 'plate'],
  ['Spam musubi (shown as ham)', 'rice_short:120 ham_slice:50 soy:8 sugar:4 laver:2', 'musubi', 'piece'],
  ['Huli huli chicken', 'chicken_thigh:180 pineapple:20 soy:15 brown_sugar:10 ginger:3', 'hawaiian grilled chicken'],
  ['Chicago deep-dish pizza', 'flour:110 butter:15 mozzarella:90 marinara:80 italian_sausage:40', 'deep dish', 'slice (2)'],
  ['New York-style pizza slice', 'flour:80 water:45 mozzarella:50 marinara:40 olive_oil:5', 'ny pizza', 'slice'],
  ['Italian beef sandwich', 'beef_sirloin:110 roll:100 green_pepper:30 stock:40', 'chicago italian beef', 'sandwich'],
  ['Cincinnati chili spaghetti', 'pasta:200 beef_mince:100 tomato_canned:60 cheddar:30 cinnamon:1 chili_powder:3', 'cincinnati chili', 'plate'],
  ['Hot chicken (Nashville)', 'chicken_fried:180 chili_powder:5 oil:15 bread:30 pickles:15', 'nashville hot chicken', 'plate'],
  ['Philly roast pork sandwich', 'pork_roast:110 roll:100 provolone:30 spinach:40', 'roast pork italian', 'sandwich'],
  ['Maryland crab cake sandwich', 'crab:110 breadcrumbs:15 mayo:15 egg:10 burger_bun:60 oil:10', 'crab cake sandwich', 'sandwich'],
  ['Pastrami on rye', 'beef_brisket:120 rye_bread:70 mustard:10 pickles:20', 'new york pastrami sandwich', 'sandwich'],
  ['Bagel with lox and cream cheese', 'bagel:100 smoked_salmon:50 cream_cheese:30 onion:10 capers:3', 'lox bagel nyc', 'bagel'],
  ['Philly cheesesteak with fries', 'beef_sirloin:120 roll:90 provolone:40 onion:40 oil:8 fries:120', 'cheesesteak meal', 'meal'],
  ['Southwest chicken bowl', 'rice:180 chicken_breast:120 black_beans:80 corn:50 salsa:30 avocado:30 sour_cream:15', 'southwest bowl', 'bowl'],
  ['Poke bowl (Hawaiian)', 'rice_short:200 tuna_raw:110 soy:15 sesame_oil:5 onion:10 avocado:30', 'ahi poke hawaii', 'bowl'],
  ['Clam bake plate', 'clams:150 shrimp:80 corn:120 potato:150 butter:20', 'new england clambake', 'plate'],
  // Health / gym staples
  ['Chicken, rice and broccoli', 'chicken_breast:150 rice:200 broccoli:100 olive_oil:5', 'meal prep chicken rice broccoli', 'container'],
  ['Turkey chili', 'turkey_mince:150 kidney:100 tomato_canned:100 onion:30 chili_powder:4', 'lean turkey chili', 'bowl'],
  ['Egg white omelette with spinach', 'egg_white:150 spinach:50 mushrooms:40 oil:5 tomato:30', 'egg white veggie omelette'],
  ['Protein pancakes', 'oats:50 egg:50 banana:60 greek_yogurt:50', 'oat banana protein pancakes', 'stack'],
  ['Greek yogurt bowl with berries', 'greek_yogurt:200 blueberries:60 granola:30 honey:8', 'protein yogurt bowl', 'bowl'],
  ['Salmon quinoa bowl', 'salmon:140 quinoa:150 avocado:40 cucumber:40 spinach_raw:30 olive_oil:8', 'healthy salmon bowl', 'bowl'],
  ['Tuna salad lettuce wraps', 'tuna:100 mayo:15 celery_raw:15 lettuce:60', 'low carb tuna wraps', 'serving'],
  // Drinks & sweets
  ['Sweet tea (Southern)', 'black_tea:300 sugar:25', 'southern sweet tea', 'glass'],
  ['Root beer float (alcohol-free)', 'ice_cream:70 root_beer:250', 'root beer float', 'glass'],
  ['Chocolate milkshake', 'choc_ice_cream:120 milk:150', 'chocolate shake', 'glass'],
  ['Strawberry milkshake', 'ice_cream:110 strawberries:60 milk:150', 'strawberry shake', 'glass'],
  ['Pumpkin spice latte', 'coffee:60 milk:200 pumpkin:20 sugar:15 cinnamon:1', 'psl', 'cup'],
  ['Chocolate chip cookies', 'flour:30 butter:15 sugar:15 egg:8 dark_choc:12', 'homemade cookies', 'serving (2)'],
  ['Blueberry muffin', 'flour:45 sugar:18 butter:12 egg:12 milk:20 blueberries:25', 'muffin', 'muffin'],
  ['Cinnamon apple pie à la mode', 'pie_crust:40 apple:90 sugar:20 butter:8 cinnamon:1 ice_cream:60', 'apple pie with ice cream', 'serving'],
  ['Key lime pie', 'pie_crust:40 condensed:50 lime:15 egg:15', 'florida key lime pie', 'slice'],
  ['Strawberry shortcake', 'flour:40 butter:15 sugar:15 milk:20 strawberries:80 whipped:30', 'shortcake', 'serving'],
  ['S’mores', 'shortbread:30 dark_choc:15 sugar:10', 'smores', 'serving (2)'],
  ['Funnel cake', 'flour:50 milk:40 egg:15 oil:20 icing_sugar:15', 'fair funnel cake', 'piece'],
], 'North America & Caribbean');

// ======================= MORE DISHES FOR SMALLER FOOD CULTURES (Africa) =======================
C('Botswana', 'Botswanan', [['Beef stew with samp', 'beef:120 corn:120 kidney:60 tomato:30', 'samp and beef', 'plate'], ['Vegetable morogo', 'spinach:150 tomato:40 onion:20 oil:8', 'morogo vegan'], ['Diphaphata', 'flour:70 water:35 oil:5', 'botswana muffins', 'serving (2)']], AF);
C('Burkina Faso', 'Burkinabè', [['Ragout d’igname', 'yam:200 beef:80 tomato:50 onion:20 oil:10', 'yam stew burkina'], ['Gonre', 'cowpeas:150 oil:10 chili:3', 'bean cakes burkina', 'serving'], ['Zoom-koom', 'millet:40 ginger:5 sugar:20 water:250 lemon:5', 'millet ginger drink', 'glass']], AF);
C('Burundi', 'Burundian', [['Mukeke', 'fish:170 tomato:40 onion:20 oil:10 rice:180', 'lake tanganyika perch', 'plate'], ['Burundi chapati', 'flour:70 oil:12 water:35', 'chapati burundi', 'piece'], ['Burundi peanut sauce with cassava', 'cassava_cooked:200 peanuts:30 tomato:40', 'cassava with peanuts (vegan)', 'plate']], AF);
C('Cabo Verde', 'Cape Verdean', [['Cachupa refogada', 'corn:150 kidney:80 egg_fried:50 sausage:40 oil:10', 'fried cachupa breakfast', 'plate'], ['Djagacida', 'corn:150 kidney:100 onion:20 oil:10', 'corn and beans cabo verde (vegan)'], ['Canja de galinha', 'chicken_stewed:120 rice:80 water:250 onion:15', 'cape verde chicken rice soup', 'bowl']], AF);
C('Central African Republic', 'Central African', [['Kanda', 'beef_mince:120 peanut_butter:20 tomato:40 rice:150', 'kanda meatballs peanut', 'plate'], ['Chicken in palm butter (CAR)', 'chicken_thigh:150 palm_oil:20 onion:20 cassava_cooked:150', 'poulet sauce graine', 'plate'], ['Ngago', 'cassava_cooked:250', 'cassava loaf', 'portion']], AF);
C('Chad', 'Chadian', [['Kissar with meat sauce', 'sorghum:80 water:120 beef:80 tomato:40 onion:20', 'kisra chad', 'plate'], ['Bouillie', 'millet:60 milk:150 sugar:10 peanuts:10', 'chadian porridge', 'bowl'], ['Karkanji', 'roselle:10 sugar:25 ginger:3 water:250', 'chad hibiscus drink', 'glass']], AF);
C('Comoros', 'Comorian', [['Mkatra foutra', 'flour:70 coconut_milk:40 sugar:5', 'comorian coconut bread', 'piece'], ['Ntrovi ya nazi', 'fish:150 coconut_milk:80 banana:120', 'fish with green banana coconut', 'plate'], ['Comorian pea curry', 'split_peas:150 coconut_milk:60 curry:3', 'pois au coco (vegan)']], AF);
C('Republic of the Congo', 'Congolese', [['Liboke de poisson', 'fish:170 tomato:40 onion:20 chili:3', 'fish in leaves congo'], ['Mbika', 'peanuts:40 fish:60 spinach:60', 'squash seed paste congo'], ['Chikwangue with grilled fish', 'cassava_cooked:200 fish:150 chili:3', 'kwanga and fish', 'plate']], AF);
C('Djibouti', 'Djiboutian', [['Yetakelt wat (Djibouti)', 'carrots:80 potato:80 green_beans:60 onion:20 oil:10', 'djibouti vegetable stew (vegan)'], ['Djibouti fish with rice', 'fish:160 rice:220 tomato:40 onion:20 cumin:1', 'poisson yemeni djibouti', 'plate'], ['Halwo (Djibouti)', 'sugar:40 cornstarch:20 butter:15 cardamom:1', 'djiboutian halwa', 'portion']], AF);
C('Equatorial Guinea', 'Equatoguinean', [['Fish in banana leaves (Equatorial Guinea)', 'fish:170 tomato:40 onion:20 chili:3', 'fish in leaves'], ['Plantain with peanut sauce', 'plantain:200 peanut_butter:30 tomato:30', 'plátano con cacahuete (vegan)'], ['Tortilla de yuca', 'cassava_cooked:150 egg:50 oil:10', 'cassava omelette']], AF);
C('Eswatini', 'Swazi', [['Sitfubi', 'milk:200 cornmeal:30', 'swazi milk porridge', 'bowl'], ['Swazi chicken stew', 'chicken_thigh:150 tomato:50 potato:60 onion:20 oil:8'], ['Tinkhobe', 'corn:200 salt:1', 'boiled maize', 'cob']], AF);
C('Gabon', 'Gabonese', [['Poulet au coco (Gabon)', 'chicken_thigh:150 coconut_milk:80 tomato:30 rice:180', 'gabon coconut chicken', 'plate'], ['Folon with fish', 'spinach:150 fish:80 peanut_butter:20', 'gabonese greens'], ['Manioc with smoked fish', 'cassava_cooked:200 fish:120', 'gabon cassava fish', 'plate']], AF);
C('The Gambia', 'Gambian', [['Afra', 'beef_sirloin:150 onion:30 mustard:5 bread:60', 'gambian grilled meat', 'plate'], ['Plasas', 'spinach:150 palm_oil:20 fish:60 beef:40 rice:200', 'gambian plasas', 'plate'], ['Wonjo', 'roselle:10 sugar:25 mint:1 water:250', 'gambian hibiscus', 'glass']], AF);
C('Guinea', 'Guinean', [['Poulet yassa (Guinea)', 'chicken_thigh:150 onion:80 lemon:10 mustard:5 rice:200', 'guinea yassa', 'plate'], ['Kansiyé', 'beef:120 peanut_butter:30 tomato:40 rice:200', 'guinean peanut beef', 'plate'], ['Tô with leaf sauce (Guinea)', 'fonio:80 water:150 spinach:100 palm_oil:12', 'fonio guinea (vegan)', 'plate']], AF);
C('Guinea-Bissau', 'Bissau-Guinean', [['Siga', 'shrimp:130 okra:60 palm_oil:15 rice:200', 'bissau shrimp okra', 'plate'], ['Caldo de chabeu', 'palm_oil:30 fish:120 rice:200 onion:20', 'palm oil fish stew', 'plate'], ['Bissau rice and beans', 'rice:200 cowpeas:120 oil:10', 'arroz com feijão bissau (vegan)', 'plate']], AF);
C('Lesotho', 'Basotho', [['Motoho', 'sorghum:60 water:200', 'fermented sorghum porridge', 'bowl'], ['Lesotho beef stew with papa', 'beef:130 tomato:40 onion:20 cornmeal:90 water:180', 'nama papa', 'plate'], ['Chakalaka, Lesotho', 'kidney:100 carrots:50 tomato:50 green_pepper:30 oil:10', 'chakalaka basotho (vegan)']], AF);
C('Liberia', 'Liberian', [['Pepper soup (Liberia)', 'chicken_stewed:120 chili:6 onion:20 water:250', 'liberian pepper soup', 'bowl'], ['Liberian rice bread', 'rice_flour:50 banana:40 sugar:15 oil:10 egg:15', 'rice bread', 'slice'], ['Check rice', 'rice:220 okra:60 spinach:40 palm_oil:10', 'jollof check rice (vegan)', 'plate']], AF);
C('Libya', 'Libyan', [['Libyan couscous with lamb', 'couscous:200 lamb:110 chickpeas:40 pumpkin:50 onion:20', 'kusksi libyan', 'plate'], ['Mbatten', 'potato:150 beef_mince:60 egg:20 breadcrumbs:15 oil:15', 'libyan stuffed potato', 'serving'], ['Libyan imbakbaka', 'pasta:200 lamb:80 tomato_paste:20 chickpeas:30', 'mbakbaka', 'plate']], AF);
C('Madagascar', 'Malagasy', [['Henan-kisoa sy tsaramaso', 'pork_shoulder:120 kidney:100 tomato:30 rice:200', 'pork with beans madagascar', 'plate'], ['Koba', 'peanuts:30 rice_flour:40 banana:40 sugar:15', 'malagasy peanut cake', 'slice'], ['Lasary voatabia', 'tomato:120 onion:20 vinegar:5 rice:200', 'tomato relish with rice (vegan)', 'plate']], AF);
C('Malawi', 'Malawian', [['Malawi chicken curry', 'chicken_thigh:150 curry:4 tomato:40 rice:200', 'nkhuku curry', 'plate'], ['Mandasi', 'flour:60 sugar:10 oil:15 milk:20', 'malawi doughnuts', 'serving (2)'], ['Thobwa', 'millet:40 water:250 sugar:15', 'malawi millet drink', 'glass']], AF);
C('Mali', 'Malian', [['Riz au gras (Mali)', 'rice:250 beef:80 tomato_paste:20 oil:15', 'mali fat rice', 'plate'], ['Capitaine with fries', 'fish:170 fries:150 onion:20', 'nile perch mali', 'plate'], ['Ginger juice (Mali)', 'ginger:15 sugar:25 lemon:5 water:250', 'gnamakoudji', 'glass']], AF);
C('Mauritania', 'Mauritanian', [['Mauritanian couscous', 'couscous:200 lamb:100 carrots:40 zucchini:40', 'mauritanian kuskus', 'plate'], ['Maru we-llham', 'rice:250 lamb:100 onion:30 oil:12', 'rice and meat mauritania', 'plate'], ['Zrig', 'milk:150 water:100 sugar:15', 'camel-style milk drink (cow milk)', 'glass']], AF);
C('Mauritius', 'Mauritian', [['Bol renversé', 'rice:220 chicken_thigh:80 egg_fried:50 pak_choi:40 soy:10', 'upside down bowl', 'bowl'], ['Mauritian fish vindaye', 'fish:150 mustard:8 turmeric:2 vinegar:8 oil:10', 'vindaye poisson'], ['Alouda', 'milk:200 sugar:20 tapioca:15', 'mauritian milk drink', 'glass']], AF);
C('Namibia', 'Namibian', [['Mahangu porridge', 'millet:200 milk:50', 'oshifima porridge', 'bowl'], ['Braaivleis with pap', 'beef_sirloin:150 sausage:50 cornmeal:90 water:180', 'namibian braai', 'plate'], ['Namibian bean stew', 'kidney:150 tomato:50 onion:20 oil:8', 'vegan bean stew namibia']], AF);
C('Niger', 'Nigerien', [['Kopto', 'spinach:150 peanuts:25 onion:20', 'niger leaf salad'], ['Niger rice with tomato sauce', 'rice:250 tomato:60 beef:60 oil:12', 'riz sauce niger', 'plate'], ['Fura (Niger)', 'millet:60 yogurt:150 sugar:10', 'fura da nono niger', 'bowl']], AF);
C('Rwanda', 'Rwandan', [['Ugali with isombe', 'cornmeal:100 water:200 spinach:120 peanuts:20', 'ubugali isombe (vegan)', 'plate'], ['Rwandan goat brochettes', 'goat:150 onion:20', 'rwanda goat skewers'], ['Mandazi (Rwanda)', 'flour:60 sugar:10 oil:15 coconut_milk:20', 'rwandan mandazi', 'serving (2)']], AF);
C('São Tomé and Príncipe', 'São Toméan', [['Feijoada santomense', 'kidney:150 pork_shoulder:60 sausage:30 rice:150', 'sao tome feijoada', 'plate'], ['Fruta-pão frita', 'breadfruit_cooked:200 oil:15', 'fried breadfruit (vegan)'], ['Cacau drink', 'milk:200 cocoa_powder:10 sugar:12', 'sao tome hot cocoa', 'cup']], AF);
C('Seychelles', 'Seychellois', [['Seychelles chicken curry', 'chicken_thigh:150 coconut_milk:60 curry:4 rice:200', 'cari poulet seychelles', 'plate'], ['Breadfruit chips (Seychelles)', 'breadfruit_cooked:150 oil:15', 'seychelles breadfruit chips'], ['Lentil curry (Seychelles)', 'lentils:180 coconut_milk:60 curry:3 rice:180', 'cari lantiy (vegan)', 'plate']], AF);
C('Sierra Leone', 'Sierra Leonean', [['Okra soup (Sierra Leone)', 'okra:150 palm_oil:15 fish:60 beef:40 rice:200', 'okra sauce salone', 'plate'], ['Akara (Sierra Leone)', 'rice_flour:40 banana:50 sugar:8 oil:15', 'banana rice fritters', 'serving (3)'], ['Ginger beer (Sierra Leone, alcohol-free)', 'ginger:15 sugar:25 water:250', 'salone ginger drink', 'glass']], AF);
C('South Sudan', 'South Sudanese', [['Kudra', 'spinach:150 peanut_butter:25 onion:20', 'south sudan greens (vegan)'], ['Asida with meat stew', 'sorghum:80 water:150 beef:90 tomato:40', 'south sudan asida', 'plate'], ['Shaiyah', 'beef:150 onion:30 chili:3', 'south sudan fried meat']], AF);
C('Sudan', 'Sudanese', [['Shaiyah (Sudan)', 'lamb:150 onion:30 green_pepper:20 oil:10', 'sudanese fried lamb'], ['Tamia', 'chickpeas:150 parsley:15 oil:25 onion:20', 'sudanese falafel', 'serving (5)'], ['Karkadeh (Sudan)', 'roselle:10 sugar:20 water:250', 'sudan hibiscus', 'glass']], AF);
C('Togo', 'Togolese', [['Koklo meme', 'chicken_leg:200 chili:5 onion:20 oil:8', 'togo grilled chicken'], ['Gboma dessi', 'spinach:150 palm_oil:15 tomato:40 fish:60', 'togo spinach stew'], ['Djenkoume', 'cornmeal:100 tomato_paste:15 oil:12 water:150', 'red cornmeal togo (vegan)']], AF);
C('Zambia', 'Zambian', [['Village chicken stew', 'chicken_stewed:150 tomato:40 onion:20', 'zambian chicken'], ['Nshima with beans', 'cornmeal:100 water:200 kidney:150 tomato:30', 'nshima ifyumbu (vegan)', 'plate'], ['Vitumbuwa', 'flour:60 sugar:10 oil:15 water:30', 'zambian fritters', 'serving (3)']], AF);
C('Zimbabwe', 'Zimbabwean', [['Sadza with covo', 'cornmeal:100 water:200 kale:120 tomato:30 oil:8', 'sadza and greens (vegan)', 'plate'], ['Zimbabwean mushroom stew', 'mushrooms:180 tomato:40 onion:20 oil:8', 'zimbabwe mushroom stew'], ['Maputi', 'corn:60 oil:3', 'zimbabwe popcorn', 'portion'], ['Rupiza', 'split_peas:180 water:100', 'pea porridge zimbabwe']], AF);

// ======================= MORE DISHES (Asia) =======================
C('Afghanistan', 'Afghan', [['Ashak', 'flour:80 leeks:50 yogurt:60 beef_mince:40 water:40', 'afghan leek dumplings', 'plate'], ['Shorwa', 'lamb:100 potato:80 chickpeas:40 water:250', 'afghan soup', 'bowl'], ['Firni', 'milk:180 cornstarch:15 sugar:20 pistachio:5 cardamom:1', 'afghan milk pudding', 'bowl']], AS);
C('Armenia', 'Armenian', [['Tolma', 'cabbage_cooked:100 beef_mince:70 rice:40 yogurt:30', 'armenian dolma', 'serving'], ['Armenian lentil and apricot soup', 'red_lentils:120 apricot_dried:20 onion:20 water:200', 'vospov kofte soup'], ['Gata', 'flour:50 butter:20 sugar:20 milk:15', 'armenian sweet bread', 'slice']], AS);
C('Azerbaijan', 'Azerbaijani', [['Lula kebab (Azerbaijan)', 'lamb_mince:160 onion:20 bread:60', 'lyulya kabab', 'plate'], ['Piti', 'lamb:120 chickpeas:60 potato:60 water:200', 'azerbaijani lamb pot', 'bowl'], ['Pakhlava', 'phyllo:30 walnuts:25 honey:15 butter:10', 'azerbaijani baklava', 'serving (2)']], AS);
C('Bahrain', 'Bahraini', [['Mashkool', 'rice:250 onion:30 oil:12', 'bahraini white rice with onion (vegan)', 'plate'], ['Bahraini harees', 'barley:150 chicken_stewed:90 butter:10', 'harees bahrain', 'bowl'], ['Samboosa (Bahrain)', 'flour:60 beef_mince:50 onion:15 oil:20', 'bahraini samosa', 'serving (3)']], AS);
C('Bhutan', 'Bhutanese', [['Shamu datshi', 'mushrooms:150 cheddar:50 chili:10 butter:5', 'mushroom cheese bhutan'], ['Jasha maru', 'chicken_thigh:150 tomato:40 ginger:5 onion:20 rice:180', 'bhutanese spicy chicken', 'plate'], ['Hoentay', 'buckwheat:100 spinach:60 cheddar:30', 'buckwheat dumplings bhutan', 'serving']], AS);
C('Brunei', 'Bruneian', [['Kelupis', 'sticky_rice:150 coconut_milk:30', 'brunei glutinous rice parcels', 'serving'], ['Ayam penyet (Brunei)', 'chicken_fried:160 rice:200 chili:10', 'brunei smashed chicken', 'plate'], ['Kuih cincin', 'rice_flour:40 brown_sugar:20 oil:15', 'brunei ring cookies', 'serving (3)']], AS);
C('Cambodia', 'Cambodian', [['Bai sach chrouk', 'pork_shoulder:120 rice:220 cucumber:30 coconut_milk:15', 'pork and rice breakfast', 'plate'], ['Samlor korko', 'pumpkin:80 green_beans:60 eggplant:50 fish:60 rice:20 water:200', 'cambodian stirring soup', 'bowl'], ['Nom banh chok (vegan)', 'rice_noodles:220 cucumber:40 coconut_milk:50 lemongrass:5', 'vegan khmer noodles', 'bowl']], AS);
C('Cyprus', 'Cypriot', [['Sheftalia', 'pork_ground:150 onion:20 parsley:5 pita:60', 'cypriot sausage pita', 'serving'], ['Afelia', 'pork_shoulder:160 coriander_seed:3 potato:120', 'cypriot coriander pork', 'plate'], ['Loukoumades (Cyprus)', 'flour:50 honey:25 oil:15', 'cypriot honey puffs', 'serving (5)']], AS);
C('Georgia', 'Georgian', [['Mtsvadi', 'pork_shoulder:180 onion:30', 'georgian skewers'], ['Chakhokhbili', 'chicken_thigh:160 tomato:80 onion:40 coriander:5', 'georgian chicken stew'], ['Pkhali', 'spinach:120 walnuts:30 garlic:3 coriander:5', 'georgian spinach walnut (vegan)', 'portion'], ['Churchkhela', 'walnuts:30 raisins:25 flour:10 sugar:5', 'georgian candle sweet', 'piece']], AS);
C('Jordan', 'Jordanian', [['Galayet bandora', 'tomato:200 onion:30 olive_oil:15 chili:3 pita:60', 'tomato stew jordan (vegan)'], ['Jordanian falafel sandwich', 'pita:90 chickpeas:100 oil:20 tomato:30 tahini:15', 'falafel jordan', 'sandwich'], ['Shrak with labneh', 'flour:70 water:40 yogurt:60 olive_oil:8', 'jordanian bread with labneh', 'serving']], AS);
C('Kazakhstan', 'Kazakh', [['Plov (Kazakh)', 'rice:250 lamb:100 carrots:60 oil:20', 'kazakh palau', 'plate'], ['Samsa (Kazakh)', 'flour:80 lamb_mince:70 onion:30 butter:10', 'kazakh samsa', 'serving (2)'], ['Kurt', 'yogurt:60 salt:1', 'kurt (dried yogurt)', 'portion']], AS);
C('Kuwait', 'Kuwaiti', [['Murabyan', 'rice:250 shrimp:120 onion:20 oil:12', 'kuwaiti shrimp rice', 'plate'], ['Kuwaiti harees', 'barley:150 lamb:80 butter:10', 'harees kuwait', 'bowl'], ['Mutabbaq zubaidi', 'fish:170 rice:220 onion:20', 'pomfret rice kuwait', 'plate']], AS);
C('Kyrgyzstan', 'Kyrgyz', [['Ashlan-fu', 'rice_noodles:150 egg:30 vinegar:10 chili:3 water:200', 'kyrgyz cold noodles (vegetarian)', 'bowl'], ['Kuurdak', 'lamb:130 potato:80 onion:20 oil:10', 'kyrgyz fried meat'], ['Shorpo', 'lamb:100 potato:80 carrots:40 water:250', 'kyrgyz soup', 'bowl']], AS);
C('Laos', 'Lao', [['Or lam', 'beef:100 eggplant:60 green_beans:50 lemongrass:5 water:150', 'lao stew', 'bowl'], ['Khao jee pâté', 'baguette:100 pork_shoulder:50 carrots_raw:20 cucumber:20', 'lao baguette sandwich', 'sandwich'], ['Lao vegetable larb', 'mushrooms:150 rice:15 lime:10 mint:3 chili:3', 'vegan larb', 'portion']], AS);
C('Maldives', 'Maldivian', [['Mas riha', 'tuna_steak:150 coconut_milk:80 curry:4 rice:200', 'maldivian tuna curry', 'plate'], ['Bis keemiya', 'flour:50 egg:20 cabbage:30 tuna:30 oil:15', 'maldivian samosa', 'serving (2)'], ['Bondibai', 'rice:60 coconut_milk:100 sugar:20 cardamom:1', 'maldivian rice pudding', 'bowl']], AS);
C('Mongolia', 'Mongolian', [['Khorkhog', 'lamb:180 potato:80 carrots:40', 'mongolian stone-cooked lamb'], ['Bansh', 'flour:80 beef_mince:70 onion:15 water:200', 'mongolian dumplings in soup', 'bowl'], ['Guriltai shul', 'pasta:100 lamb:80 water:300', 'noodle soup mongolia', 'bowl']], AS);
C('Myanmar', 'Burmese', [['Burmese chicken curry', 'chicken_thigh:150 onion:50 tomato:30 oil:15 turmeric:2 rice:200', 'kyet thar hin', 'plate'], ['Burmese tofu salad', 'chickpea_flour:60 water:150 onion:15 peanuts:10 chili:2', 'tohu thoke (vegan)'], ['Mont lin ma yar', 'rice_flour:50 egg:20 onion:10 oil:10', 'husband and wife snack', 'serving']], AS);
C('North Korea', 'North Korean', [['Pyongyang onban', 'rice:220 chicken_stewed:80 mushrooms:30 stock:200', 'pyongyang warm rice soup', 'bowl'], ['Songpyeon', 'rice_flour:60 sesame:10 honey:8', 'korean half-moon rice cakes', 'serving (4)'], ['Bean sprout rice', 'rice:220 sprouts_cooked:80 soy:10 sesame_oil:5', 'kongnamul bap (vegan)', 'bowl']], AS);
C('Oman', 'Omani', [['Mashuai (Omani grilled fish)', 'fish:170 lemon:10 rice:200', 'omani kingfish', 'plate'], ['Omani mishkak', 'beef_sirloin:150 tamarind:5 chili:3', 'omani skewers'], ['Kahwa with dates (Oman)', 'coffee:80 cardamom:1 dates:30', 'omani coffee', 'serving']], AS);
C('Qatar', 'Qatari', [['Madrouba', 'rice:150 chicken_stewed:100 butter:10 water:150', 'qatari rice porridge', 'bowl'], ['Balaleet (Qatar)', 'rice_noodles:150 sugar:15 egg:50 butter:10', 'qatari sweet vermicelli', 'plate'], ['Karak tea', 'black_tea:150 evaporated:50 sugar:12 cardamom:1', 'karak chai', 'cup']], AS);
C('Tajikistan', 'Tajik', [['Kurutob vegetarian', 'bread:80 yogurt:120 tomato:40 cucumber:40 onion:20', 'tajik bread salad', 'bowl'], ['Shirchoy', 'black_tea:150 milk:100 butter:10', 'tajik milk tea', 'cup'], ['Mantu (Tajik)', 'flour:90 lamb_mince:80 onion:30', 'tajik dumplings', 'serving (4)']], AS);
C('Timor-Leste', 'Timorese', [['Ai-manas fish', 'fish:150 chili:5 lime:10 rice:200', 'timorese chili fish', 'plate'], ['Timorese corn soup', 'corn:120 pumpkin:60 spinach:40 water:200', 'batar da’an soup (vegan)', 'bowl'], ['Pork with tamarind (Timor)', 'pork_shoulder:150 tamarind:10 onion:20', 'timorese pork']], AS);
C('Turkmenistan', 'Turkmen', [['Dograma', 'bread:80 lamb:100 tomato:40 onion:20 water:150', 'turkmen bread soup', 'bowl'], ['Gutap', 'flour:80 spinach:60 butter:10', 'turkmen stuffed flatbread', 'piece'], ['Chorek', 'flour:90 water:50 oil:5', 'turkmen bread', 'portion']], AS);
C('United Arab Emirates', 'Emirati', [['Chabab', 'flour:50 egg:20 milk:40 sugar:8 cardamom:1', 'emirati pancakes', 'serving (2)'], ['Saloona', 'chicken_thigh:150 tomato:60 potato:60 zucchini:40', 'emirati stew'], ['Emirati shawarma plate', 'chicken_thigh:150 rice:200 tahini:15 pickles:15', 'uae shawarma plate', 'plate']], AS);
C('Uzbekistan', 'Uzbek', [['Manti (Uzbek)', 'flour:90 lamb_mince:80 onion:30 pumpkin:20', 'uzbek manti', 'serving (4)'], ['Uzbek non with tea', 'bread:100 green_tea:200', 'non bread', 'serving'], ['Chuchvara', 'flour:80 beef_mince:60 water:200 yogurt:30', 'uzbek dumpling soup', 'bowl']], AS);

// ======================= MORE DISHES (Europe) =======================
C('Albania', 'Albanian', [['Qofte', 'beef_mince:140 onion:20 mint:2 bread:40', 'albanian meatballs', 'serving (5)'], ['Jani me fasule', 'kidney:200 tomato_paste:15 onion:20 olive_oil:10', 'albanian bean soup (vegan)', 'bowl'], ['Trileçe', 'sponge:60 milk:60 condensed:30', 'albanian three milk cake', 'slice']], EUR);
C('Andorra', 'Andorran', [['Andorran trout', 'trout:170 ham_slice:20 olive_oil:8', 'trucha a la andorrana'], ['Andorran mushroom stew', 'mushrooms:180 potato:80 olive_oil:12 garlic:5', 'vegan bolets stew'], ['Coca de pa', 'flour:70 olive_oil:10 sugar:8 water:35', 'andorran flatbread', 'slice']], EUR);
C('Belarus', 'Belarusian', [['Babka (Belarus)', 'potato:200 bacon:30 onion:20 egg:15', 'potato babka', 'portion'], ['Belarusian borscht', 'beets:120 cabbage:50 potato:50 sour_cream:20 water:200', 'belarus borscht', 'bowl'], ['Kletski', 'potato:100 flour:20 water:200 onion:10', 'potato dumpling soup (vegan)', 'bowl']], EUR);
C('Belgium', 'Belgian', [['Vol-au-vent', 'puff_pastry:40 chicken_meat:80 mushrooms:40 cream:40 fries:100', 'belgian vol au vent', 'plate'], ['Chicons au gratin', 'ham_slice:40 swiss:30 milk:60 butter:10 flour:8 leeks:120', 'endive gratin (shown with leeks)'], ['Speculoos', 'flour:25 brown_sugar:12 butter:8 cinnamon:1', 'belgian spiced biscuits', 'serving (3)']], EUR);
C('Bosnia and Herzegovina', 'Bosnian', [['Bosanski lonac', 'beef:100 potato:80 cabbage:60 carrots:30 water:200', 'bosnian pot', 'bowl'], ['Sogan dolma', 'onion:150 beef_mince:70 rice:30', 'bosnian stuffed onions'], ['Pita krompiruša', 'phyllo:70 potato:100 onion:20 oil:15', 'bosnian potato pie (vegan)', 'slice']], EUR);
C('Bulgaria', 'Bulgarian', [['Kebapche', 'beef_mince:100 pork_ground:50 fries:120', 'bulgarian kebapche', 'plate'], ['Lyutenitsa on bread', 'red_pepper:80 tomato:40 eggplant:20 oil:10 bread:60', 'lutenica toast (vegan)', 'serving'], ['Bulgarian yogurt with honey', 'yogurt:200 honey:15 walnuts:10', 'kiselo mlyako', 'bowl']], EUR);
C('Croatia', 'Croatian', [['Ćevapi (Croatia)', 'beef_mince:150 onion:30 bread:60', 'croatian cevapi', 'serving (10)'], ['Fritule', 'flour:50 egg:15 sugar:10 oil:15 raisins:8', 'croatian doughnuts', 'serving (5)'], ['Brudet', 'fish:170 tomato_canned:80 onion:30 olive_oil:12', 'croatian fish stew']], EUR);
C('Czechia', 'Czech', [['Guláš (Czech)', 'beef:150 onion:50 paprika:4 bread:80', 'czech goulash with dumplings', 'plate'], ['Kulajda', 'potato:100 mushrooms:50 cream:40 egg_poached:50 dill:2 water:150', 'czech dill soup', 'bowl'], ['Ovocné knedlíky', 'flour:60 cottage:40 strawberries:60 butter:10 sugar:10', 'czech fruit dumplings', 'serving (3)']], EUR);
C('Denmark', 'Danish', [['Flæskesteg', 'pork_roast:160 potato:150 cabbage_cooked:60 gravy:40', 'danish roast pork', 'plate'], ['Rugbrød with avocado', 'rye_bread:60 avocado:50', 'danish rye with avocado (vegan)', 'serving'], ['Æbleskiver', 'flour:50 buttermilk:60 egg:15 butter:8 icing_sugar:8 jam:10', 'danish pancake balls', 'serving (5)']], EUR);
C('Estonia', 'Estonian', [['Kiluvõileib', 'rye_bread:60 sardine:40 egg_boiled:25 butter:8', 'sprat sandwich', 'serving (2)'], ['Seljanka (Estonia)', 'sausage:60 pickles:30 tomato_paste:15 olives:10 water:250', 'estonian solyanka', 'bowl'], ['Estonian beet salad', 'beets:120 potato:60 pickles:20 sour_cream:30', 'rosolje']], EUR);
C('Finland', 'Finnish', [['Kalakukko', 'rye_bread:80 fish:80 bacon:20', 'finnish fish pie', 'slice'], ['Mustikkapiirakka', 'flour:30 butter:12 sugar:15 blueberries:60 sour_cream:20', 'finnish blueberry pie', 'slice'], ['Pea soup (Finnish)', 'split_peas:160 ham_slice:40 water:200', 'hernekeitto', 'bowl']], EUR);
C('Holy See (Vatican City)', 'Vatican', [['Carciofi alla romana', 'olive_oil:15 mint:2 garlic:3 zucchini:150', 'roman-style vegetables (vegan)'], ['Cacio e pepe (Rome)', 'pasta:250 parmesan:35 black_pepper:2', 'roman cacio e pepe', 'plate'], ['Maritozzo', 'flour:50 sugar:10 butter:8 cream:40', 'roman cream bun', 'piece']], EUR);
C('Iceland', 'Icelandic', [['Pylsur', 'sausage:70 burger_bun:50 onion:20 ketchup:15 mustard:10', 'icelandic hot dog', 'hot dog'], ['Fish stew rye toast', 'haddock:100 potato:80 milk:40 rye_bread:40', 'plokkari with rye', 'plate'], ['Kleina', 'flour:40 sugar:10 butter:8 oil:12', 'icelandic doughnut', 'piece']], EUR);
C('Latvia', 'Latvian', [['Pīrāgi', 'flour:60 bacon:30 onion:15 butter:8', 'latvian bacon buns', 'serving (2)'], ['Latvian rye bread soup', 'rye_bread:60 raisins:10 sugar:10 cream:30 water:150', 'maizes zupa', 'bowl'], ['Kartupeļu pankūkas', 'potato:150 egg:20 flour:10 oil:15', 'latvian potato pancakes', 'serving (3)']], EUR);
C('Liechtenstein', 'Liechtenstein', [['Rösti with egg (Liechtenstein)', 'potato:200 butter:15 egg_fried:50', 'rösti mit spiegelei', 'plate'], ['Apple fritters (Liechtenstein)', 'apple:100 flour:30 milk:30 egg:15 oil:15', 'öpfelchüachli', 'serving'], ['Liechtenstein vegetable soup', 'carrots:60 potato:80 leeks:40 water:250', 'gemüsesuppe (vegan)', 'bowl']], EUR);
C('Lithuania', 'Lithuanian', [['Kibinai', 'flour:70 lamb_mince:60 onion:15 butter:10', 'lithuanian pastries', 'serving (2)'], ['Balandėliai', 'cabbage_cooked:100 pork_ground:70 rice:40', 'lithuanian cabbage rolls', 'serving (3)'], ['Lithuanian mushroom soup', 'mushrooms:150 potato:80 sour_cream:20 water:200', 'grybų sriuba', 'bowl']], EUR);
C('Luxembourg', 'Luxembourgish', [['Kniddelen', 'flour:100 egg:30 milk:40 bacon:20 butter:10', 'luxembourg dumplings', 'plate'], ['Luxembourg pork pie', 'pie_crust:60 pork_ground:80 onion:15', 'luxembourg meat pie', 'slice'], ['Quetschentaart', 'pie_crust:40 sugar:15 apricot_dried:20 apple:50', 'luxembourg plum tart (shown with apple)', 'slice']], EUR);
C('Malta', 'Maltese', [['Ħobż biż-żejt', 'bread:80 tomato:40 tuna:40 olives:10 capers:5 olive_oil:10', 'maltese bread with oil', 'serving'], ['Lampuki pie', 'fish:100 spinach:50 olives:10 pie_crust:70', 'maltese fish pie', 'slice'], ['Kapunata', 'eggplant:100 red_pepper:60 tomato:60 capers:5 olive_oil:12', 'maltese ratatouille (vegan)']], EUR);
C('Moldova', 'Moldovan', [['Moldovan placinta with pumpkin', 'flour:70 pumpkin:80 sugar:10 oil:10', 'placinte cu dovleac (vegan)', 'piece'], ['Chicken with mamaliga', 'chicken_thigh:150 cornmeal:80 water:150 sour_cream:30', 'moldovan chicken mamaliga', 'plate'], ['Moldovan zama', 'chicken_stewed:100 pasta:40 water:250 lemon:5', 'zeama', 'bowl']], EUR);
C('Monaco', 'Monégasque', [['Pissaladière', 'flour:70 onion:80 olives:15 olive_oil:12', 'onion tart monaco', 'slice'], ['Fougasse monégasque', 'flour:50 sugar:15 butter:10 almonds:8', 'sweet fougasse', 'piece'], ['Pan bagnat', 'bread:100 tuna:50 egg_boiled:30 tomato:40 olives:10 olive_oil:10', 'nice sandwich', 'sandwich']], EUR);
C('Montenegro', 'Montenegrin', [['Cicvara', 'cornmeal:60 feta:60 butter:20 water:100', 'montenegrin cheese polenta'], ['Montenegrin lamb in milk', 'lamb:150 milk:100 potato:80', 'jagnjetina u mlijeku'], ['Popara', 'bread:60 milk:150 butter:10 feta:20', 'montenegrin bread porridge', 'bowl']], EUR);
C('North Macedonia', 'Macedonian', [['Ohrid trout', 'trout:170 olive_oil:8 lemon:5 potato:100', 'ohrid trout plate', 'plate'], ['Selsko meso', 'pork_shoulder:130 mushrooms:50 onion:30 feta:20', 'village meat'], ['Macedonian shopska with tavce', 'tomato:80 cucumber:60 feta:30 kidney:100', 'macedonian lunch plate', 'plate']], EUR);
C('Romania', 'Romanian', [['Mămăligă cu brânză și smântână', 'cornmeal:100 water:200 feta:50 sour_cream:40', 'romanian polenta', 'plate'], ['Zacuscă on bread', 'eggplant:80 red_pepper:60 onion:20 oil:12 bread:60', 'zacusca (vegan)', 'serving'], ['Cozonac', 'flour:50 sugar:12 walnuts:12 butter:8 milk:20', 'romanian sweet bread', 'slice']], EUR);
C('San Marino', 'Sammarinese', [['Cappelletti in brodo', 'pasta:120 ricotta:20 chicken_stewed:30 stock:300', 'san marino pasta soup', 'bowl'], ['Pasta e ceci (San Marino)', 'pasta:80 chickpeas:120 olive_oil:10 water:150', 'vegan pasta and chickpeas', 'bowl'], ['Bustrengo', 'flour:30 cornmeal:20 apple:40 raisins:10 sugar:15 milk:30', 'sammarinese cake', 'slice']], EUR);
C('Serbia', 'Serbian', [['Gibanica', 'phyllo:70 feta:50 egg:30 yogurt:30 oil:10', 'serbian cheese pie', 'slice'], ['Pasulj', 'kidney:200 sausage:40 onion:20 paprika:2', 'serbian bean stew', 'bowl'], ['Ajvar and bread (Serbia)', 'red_pepper:100 eggplant:40 oil:15 bread:60', 'serbian ajvar (vegan)', 'serving']], EUR);
C('Slovakia', 'Slovak', [['Segedínsky guláš', 'pork_shoulder:130 sauerkraut:120 sour_cream:30 bread:60', 'szekely goulash', 'plate'], ['Parené buchty', 'flour:70 milk:30 jam:20 butter:10 sugar:8', 'slovak steamed buns', 'serving (2)'], ['Šošovicová polievka', 'lentils:150 potato:50 vinegar:5 water:200', 'slovak lentil soup (vegan)', 'bowl']], EUR);
C('Slovenia', 'Slovenian', [['Štruklji', 'flour:60 cottage:80 egg:20 butter:10', 'slovenian rolled dumplings', 'portion'], ['Ričet', 'barley:120 kidney:60 sausage:30 water:200', 'slovenian barley stew', 'bowl'], ['Kremšnita', 'puff_pastry:40 milk:80 cream:40 sugar:15 egg:15', 'bled cream cake', 'slice']], EUR);

// ======================= MORE DISHES (Americas, Caribbean, Oceania, territories) =======================
C('Antigua and Barbuda', 'Antiguan', [['Antiguan pepperpot (vegan)', 'spinach:100 pumpkin:80 eggplant:60 okra:40 kidney:60', 'vegetable pepperpot'], ['Antiguan black pineapple', 'pineapple:200', 'antigua black pineapple', 'portion'], ['Johnny cakes', 'flour:60 butter:10 milk:25 oil:15', 'antiguan fried dumplings', 'serving (2)']], NA);
C('The Bahamas', 'Bahamian', [['Bahamian stew fish', 'fish:160 tomato_paste:15 onion:30 celery_raw:15 flour:10 oil:10', 'stew fish'], ['Johnnycake (Bahamas)', 'flour:60 butter:15 milk:30 sugar:8', 'bahamian johnnycake', 'slice'], ['Bahamian mac and cheese', 'pasta:150 cheddar:60 evaporated:50 egg:20', 'baked macaroni bahamas', 'slice']], NA);
C('Barbados', 'Barbadian', [['Bajan fried flying fish', 'fish:150 flour:15 oil:12 lime:5', 'flying fish cutter', 'serving'], ['Bajan rice and peas', 'rice:220 split_peas:60 coconut_milk:30', 'bajan peas n rice (vegan)', 'plate'], ['Conkies', 'cornmeal:40 pumpkin:40 coconut_meat:20 sugar:15 raisins:8', 'bajan conkies', 'piece']], NA);
C('Belize', 'Belizean', [['Escabeche (Belize)', 'chicken_stewed:120 onion:80 vinegar:10 water:200 corn_tortilla:60', 'belizean onion soup', 'bowl'], ['Salbutes', 'corn_tortilla:60 chicken_meat:60 cabbage:20 tomato:20 oil:10', 'belizean salbutes', 'serving (3)'], ['Belize coconut rice and beans (vegan)', 'rice:200 kidney:80 coconut_milk:40', 'vegan rice and beans belize', 'plate']], NA);
C('Costa Rica', 'Costa Rican', [['Chifrijo', 'rice:120 kidney:80 pork_shoulder:60 tomato:40 avocado:30 taco_shell:20', 'costa rican chifrijo', 'bowl'], ['Arroz con pollo (Costa Rica)', 'rice:220 chicken_thigh:100 peas:30 carrots:30 oil:12', 'costa rica chicken rice', 'plate'], ['Agua dulce', 'brown_sugar:25 water:250', 'costa rican sugar drink', 'cup']], NA);
C('Dominica', 'Dominican (Dominica)', [['Dominica fish broth', 'fish:120 potato:60 carrots:30 water:250 lime:5', 'fish broth dominica', 'bowl'], ['Coconut bread (Dominica)', 'flour:60 coconut_meat:25 sugar:15 butter:10', 'dominica coconut bread', 'slice'], ['Dasheen and saltfish', 'taro:200 salt_cod:80 onion:20 oil:10', 'dominica dasheen', 'plate']], NA);
C('El Salvador', 'Salvadoran', [['Pupusas de frijol con queso', 'masa:90 water:60 refried:50 mozzarella:30 cabbage:30', 'bean and cheese pupusas', 'serving (2)'], ['Panes con pollo', 'roll:100 chicken_meat:90 tomato:40 lettuce:20', 'salvadoran chicken sandwich', 'sandwich'], ['Quesadilla salvadoreña', 'rice_flour:30 cheddar:30 sour_cream:20 sugar:20 egg:15', 'salvadoran cheese cake', 'slice']], NA);
C('Grenada', 'Grenadian', [['Grenadian callaloo soup', 'spinach:150 okra:40 coconut_milk:50 water:150', 'callaloo grenada (vegan)', 'bowl'], ['Grenada stew chicken', 'chicken_thigh:150 brown_sugar:6 tomato:30 rice:200', 'grenadian stew chicken', 'plate'], ['Grenadian bakes', 'flour:60 oil:15 water:30 sugar:3', 'fried bakes', 'serving (2)']], NA);
C('Guatemala', 'Guatemalan', [['Hilachas', 'beef:130 tomato:60 potato:60 rice:150', 'shredded beef guatemala', 'plate'], ['Chuchitos', 'masa:70 chicken_meat:40 salsa:20 oil:8', 'guatemalan tamales', 'serving (2)'], ['Frijoles volteados with plantain', 'black_beans:150 plantain_fried:100 sour_cream:20', 'guatemalan breakfast beans', 'plate']], NA);
C('Honduras', 'Honduran', [['Pollo con tajadas', 'chicken_fried:160 plantain_fried:120 cabbage:40 sour_cream:15', 'chicken with plantain chips', 'plate'], ['Catrachitas', 'taco_shell:40 refried:60 cheddar:20', 'honduran bean tostadas', 'serving'], ['Honduran beans and rice (vegan)', 'kidney:150 rice:180 oil:10', 'casamiento honduras', 'plate']], NA);
C('Nicaragua', 'Nicaraguan', [['Quesillo', 'corn_tortilla:60 mozzarella:60 sour_cream:30 onion:15 vinegar:3', 'nicaraguan quesillo', 'serving'], ['Nicaraguan tres leches', 'sponge:60 condensed:30 evaporated:30 milk:30', 'pío quinto-style cake', 'slice'], ['Baho', 'beef:120 plantain:120 cassava_cooked:100', 'nicaraguan steamed beef', 'plate']], NA);
C('Panama', 'Panamanian', [['Ropa vieja (Panama)', 'beef_brisket:140 tomato:60 red_pepper:40 rice:180', 'panamanian ropa vieja', 'plate'], ['Hojaldras', 'flour:60 oil:20 sugar:5 water:30', 'panamanian fried bread', 'piece'], ['Raspao', 'sugar:25 condensed:20 water:150', 'panama shaved ice', 'cup']], NA);
C('Saint Kitts and Nevis', 'Kittitian', [['Kittitian conkies', 'cornmeal:40 pumpkin:40 coconut_meat:20 sugar:15', 'st kitts conkies', 'piece'], ['Saltfish cakes (St Kitts)', 'salt_cod:50 flour:40 oil:15', 'kittitian fishcakes', 'serving (4)'], ['Coconut tart (St Kitts)', 'pie_crust:40 coconut_meat:40 sugar:20', 'kittitian coconut tart', 'slice']], NA);
C('Saint Lucia', 'Saint Lucian', [['Saint Lucian bakes', 'flour:60 oil:15 water:30', 'lucian bakes', 'serving (2)'], ['Lambi (Saint Lucia)', 'squid:150 tomato:40 onion:20 oil:10 rice:180', 'lucian conch stew (shown with squid)', 'plate'], ['Cocoa tea (Saint Lucia)', 'milk:200 cocoa_powder:10 sugar:12 cinnamon:1', 'lucian cocoa tea', 'cup']], NA);
C('Saint Vincent and the Grenadines', 'Vincentian', [['Vincentian souse', 'pork_shoulder:120 cucumber:40 lime:15 onion:15', 'vincy souse'], ['Arrowroot cookies (SVG)', 'cornstarch:30 flour:15 butter:10 sugar:12', 'vincentian arrowroot biscuits', 'serving (3)'], ['Vincy pelau', 'rice:220 chicken_thigh:100 kidney:50 brown_sugar:5 coconut_milk:20', 'vincentian pelau', 'plate']], NA);
C('Ecuador', 'Ecuadorian', [['Seco de pollo', 'chicken_thigh:150 tomato:50 oj:20 rice:180 plantain_fried:60', 'ecuadorian chicken stew', 'plate'], ['Locro de papa', 'potato:200 milk:80 cheddar:30 avocado:30', 'ecuadorian potato soup', 'bowl'], ['Humitas (Ecuador)', 'corn:150 cheddar:20 butter:10', 'ecuadorian humitas', 'serving (2)']], SA);
C('Guyana', 'Guyanese', [['Guyanese chow mein', 'egg_noodles:220 chicken_thigh:80 cabbage:40 carrots:30 soy:15 oil:12', 'guyana chowmein', 'plate'], ['Dhal and rice (Guyana)', 'split_peas:150 rice:200 oil:8', 'guyanese dhal rice (vegan)', 'plate'], ['Guyanese cheese roll', 'puff_pastry:40 cheddar:30', 'cheese roll guyana', 'serving (2)']], SA);
C('Paraguay', 'Paraguayan', [['Mbejú', 'tapioca:60 cheddar:30 milk:30 butter:10', 'paraguayan starch cake', 'piece'], ['Vori vori', 'chicken_stewed:100 cornmeal:40 cheddar:20 water:250', 'paraguay vori vori', 'bowl'], ['Asado paraguayo', 'beef_sirloin:170 cassava_cooked:120', 'paraguayan barbecue with mandioca', 'plate']], SA);
C('Suriname', 'Surinamese', [['Bami', 'egg_noodles:220 chicken_thigh:80 cabbage:40 soy:15 oil:12', 'surinamese bami', 'plate'], ['Saoto soup', 'chicken_stewed:100 rice_noodles:80 sprouts_cooked:40 egg_boiled:30 stock:250', 'saoto', 'bowl'], ['Bara', 'red_lentils:80 flour:30 oil:15', 'surinamese bara (vegan)', 'serving (3)']], SA);
C('Uruguay', 'Uruguayan', [['Pascualina', 'pie_crust:60 spinach:80 egg:30 ricotta:30', 'uruguayan spinach pie', 'slice'], ['Milanesa napolitana', 'beef_sirloin:150 breadcrumbs:20 egg:15 oil:15 ham_slice:20 mozzarella:30 marinara:40', 'milanesa a la napolitana', 'plate'], ['Uruguayan mate with bizcochos', 'green_tea:250 croissant:40', 'mate y bizcochos', 'set']], SA);
C('Kiribati', 'I-Kiribati', [['Kiribati fried fish and rice', 'fish:150 oil:10 rice:200', 'kiribati fish rice', 'plate'], ['Kiribati pumpkin coconut soup', 'pumpkin:150 coconut_milk:80 water:100', 'vegan pumpkin soup kiribati', 'bowl']], OC);
C('Marshall Islands', 'Marshallese', [['Marshallese breadfruit pancakes', 'breadfruit_cooked:100 flour:30 coconut_milk:30 oil:10', 'jaankun', 'serving (3)'], ['Marshallese chicken and rice', 'chicken_thigh:150 soy:10 rice:200', 'marshall islands chicken plate', 'plate']], OC);
C('Federated States of Micronesia', 'Micronesian', [['Pohnpei fish soup', 'fish:120 coconut_milk:50 water:250', 'micronesian fish soup', 'bowl'], ['Micronesian banana pudding', 'banana:150 coconut_milk:50 tapioca:20', 'chuukese banana dessert', 'portion']], OC);
C('Nauru', 'Nauruan', [['Nauru coconut prawns', 'shrimp:150 coconut_milk:60 rice:180', 'nauru coconut shrimp', 'plate'], ['Nauru coconut water', 'coconut_water:300', 'nauru coconut water', 'glass']], OC);
C('Palau', 'Palauan', [['Palauan sashimi', 'tuna_raw:120 soy:10 lime:5', 'palau tuna sashimi', 'serving'], ['Palau taro with coconut (vegan)', 'taro:200 coconut_milk:50', 'vegan taro palau']], OC);
C('Papua New Guinea', 'Papua New Guinean', [['Kokoda (PNG)', 'fish:150 coconut_milk:70 lime:15 onion:15', 'png kokoda'], ['PNG chicken pot', 'chicken_thigh:150 sweet_potato:100 coconut_milk:50 spinach:40', 'chicken mumu style', 'plate'], ['Saksak', 'tapioca:60 banana:60 coconut_milk:30', 'png sago dumplings (vegan)', 'portion']], OC);
C('Samoa', 'Samoan', [['Sapasui with chicken', 'rice_noodles:200 chicken_thigh:80 soy:15 cabbage:40 oil:10', 'samoan chop suey chicken', 'plate'], ['Fa’alifu fa’i', 'banana:200 coconut_milk:80', 'green bananas in coconut cream (vegan)', 'plate'], ['Koko Samoa', 'cocoa_powder:15 sugar:15 water:200', 'samoan cocoa drink', 'cup']], OC);
C('Solomon Islands', 'Solomon Islander', [['Solomon fish and chips', 'fish:150 flour:15 oil:15 fries:120', 'honiara fish and chips', 'plate'], ['Slippery cabbage soup', 'spinach:150 coconut_milk:60 water:150', 'solomon greens soup (vegan)', 'bowl']], OC);
C('Tonga', 'Tongan', [['Tongan sipi', 'lamb:150 sweet_potato:120 coconut_milk:30', 'tongan mutton plate', 'plate'], ['Lu pulu (vegan version)', 'spinach:150 coconut_milk:80 onion:20 taro:100', 'vegan lu', 'plate']], OC);
C('Tuvalu', 'Tuvaluan', [['Tuvalu fish curry', 'tuna_steak:150 curry:4 coconut_milk:60 rice:180', 'tuvaluan curry', 'plate'], ['Tuvalu coconut drink', 'coconut_water:250 sugar:5', 'kaleve-style coconut drink', 'glass']], OC);
C('Vanuatu', 'Ni-Vanuatu', [['Vanuatu beef and rice', 'beef_sirloin:150 rice:200 soy:8', 'santo beef plate', 'plate'], ['Laplap (vegan)', 'yam:150 cassava_cooked:80 coconut_milk:60 banana:50', 'vegan laplap', 'portion']], OC);
C('Taiwan', 'Taiwanese', [['Three-cup chicken', 'chicken_thigh:170 sesame_oil:10 soy:15 basil:5 ginger:5 sugar:5', 'san bei ji'], ['Taiwanese popcorn chicken', 'chicken_fried:150 cornstarch:15 basil:3 oil:15', 'yan su ji'], ['Oyster omelette (shown with shrimp)', 'egg:100 shrimp:50 tapioca:15 pak_choi:30 oil:12', 'o-a-chian'], ['Taro balls dessert', 'taro:100 tapioca:30 sugar:20 water:150', 'yu yuan (vegan)', 'bowl']], TE);
C('Kosovo', 'Kosovar', [['Kosovo bean stew', 'kidney:200 onion:20 paprika:2 oil:10', 'pasul (vegan)', 'bowl'], ['Kosovar qebapa', 'beef_mince:150 onion:20 bread:60', 'qebapa', 'serving (10)'], ['Kosovo baklava', 'phyllo:30 walnuts:25 butter:12 sugar:15', 'bakllava', 'serving (2)']], TE);
C('Cook Islands', 'Cook Islands', [['Cook Islands curry chicken', 'chicken_thigh:150 coconut_milk:60 curry:4 rice:180', 'rarotonga chicken curry', 'plate'], ['Cook Islands taro and fish', 'taro:150 fish:120 coconut_milk:30', 'cook islands plate', 'plate']], TE);
C('Niue', 'Niuean', [['Niue chicken and taro', 'chicken_thigh:150 taro:150 coconut_milk:30', 'niue plate', 'plate'], ['Niue papaya pudding (vegan)', 'papaya:150 coconut_milk:50 tapioca:15', 'niue pawpaw dessert', 'portion']], TE);
C('Macau', 'Macanese', [['African chicken (Macau)', 'chicken_leg:200 peanut_butter:20 coconut_milk:30 chili:3 paprika:2', 'galinha à africana'], ['Serradura', 'cream:80 condensed:30 shortbread:20', 'sawdust pudding', 'cup'], ['Macanese curry crab', 'crab:150 curry:4 coconut_milk:50 rice:180', 'macau curry crab', 'plate']], TE);
C('Greenland', 'Greenlandic', [['Greenlandic shrimp sandwich', 'shrimp:80 rye_bread:60 mayo:15 egg_boiled:25', 'greenland shrimp open sandwich', 'serving'], ['Kalaalimernit fish soup', 'cod:120 potato:60 milk:80 water:150', 'greenland fish soup', 'bowl']], TE);
C('French Polynesia', 'Tahitian', [['Chicken fafa', 'chicken_thigh:150 spinach:100 coconut_milk:60', 'tahitian chicken with taro leaves'], ['Tahitian vanilla fish', 'fish:160 cream:30 butter:10 rice:180', 'poisson à la vanille', 'plate']], TE);
C('Guam', 'Chamorro', [['Chamorro chicken kadon', 'chicken_thigh:150 coconut_milk:60 onion:20 rice:180', 'kadon pika', 'plate'], ['Titiyas', 'flour:60 coconut_milk:30 sugar:8 butter:8', 'chamorro flatbread', 'piece'], ['Finadene with rice', 'soy:15 vinegar:10 onion:20 chili:3 rice:220', 'chamorro sauce rice (vegan)', 'plate']], TE);
C('Aruba', 'Aruban', [['Aruban pan bati', 'cornmeal:40 flour:30 milk:40 sugar:5 oil:8', 'aruba pancake bread', 'piece'], ['Aruban fish creole', 'fish:160 tomato:60 onion:20 green_pepper:20 oil:10 rice:150', 'aruba creole fish', 'plate']], TE);
C('Curaçao', 'Curaçaoan', [['Sopi di galiña', 'chicken_stewed:120 potato:60 carrots:30 water:250', 'curacao chicken soup', 'bowl'], ['Pastechi (Curaçao)', 'flour:60 cheddar:30 oil:20', 'curacao cheese pastechi', 'piece'], ['Kadushi soup', 'zucchini:150 water:200 onion:20', 'cactus soup (shown with zucchini, vegan)', 'bowl']], TE);
C('Bermuda', 'Bermudian', [['Bermuda fish cakes', 'salt_cod:60 potato:80 oil:15 onion:10', 'bermudian fishcakes', 'serving (2)'], ['Bermuda cassava pie', 'cassava_cooked:120 chicken_meat:60 egg:20 sugar:10 butter:10', 'bermudian cassava pie', 'slice']], TE);
C('New Caledonia', 'New Caledonian', [['Kanak yam with coconut', 'yam:200 coconut_milk:60', 'kanak yam (vegan)'], ['Prawns New Caledonia style', 'shrimp:160 butter:10 garlic:5 rice:180', 'crevettes bleues', 'plate']], TE);
C('Réunion', 'Réunionese', [['Rougail morue', 'salt_cod:100 tomato:100 onion:30 oil:12 rice:200', 'reunion salt cod rougail', 'plate'], ['Carry lentilles', 'lentils:180 tomato:40 onion:20 turmeric:2 rice:180', 'reunion lentil curry (vegan)', 'plate'], ['Bouchons', 'flour:50 pork_ground:60 soy:8', 'reunion steamed dumplings', 'serving (5)']], TE);
C('Martinique', 'Martinican', [['Fish blaff (Martinique)', 'fish:160 lime:15 onion:15 water:200', 'martinique blaff', 'bowl'], ['Christophine gratin', 'zucchini:200 milk:50 swiss:30 butter:10', 'chayote gratin (shown with zucchini)'], ['Martinique coconut flan', 'condensed:50 coconut_milk:60 egg:30', 'flan coco', 'slice']], TE);
C('Guadeloupe', 'Guadeloupean', [['Colombo de cabri', 'goat:150 curry:5 potato:60 rice:180', 'goat colombo', 'plate'], ['Guadeloupe chicken fricassee', 'chicken_thigh:150 tomato:40 onion:20 oil:10 rice:180', 'fricassée de poulet', 'plate'], ['Sorbet coco (Guadeloupe)', 'coconut_milk:100 sugar:20 condensed:20', 'coconut sorbet', 'scoop (2)']], TE);
C('Western Sahara', 'Sahrawi', [['Sahrawi lentil stew', 'lentils:180 tomato:40 onion:20 olive_oil:10', 'vegan lentils sahrawi', 'bowl'], ['Sahrawi bread with dates', 'bread:80 dates:30', 'sahrawi bread', 'serving']], TE);


// ======================= EVERYDAY FOOD (not tied to any country) =======================
/** Lines "Name | key:g ... | aliases; ... | unit". */
function L(country, demonym, region, text) {
  C(country, demonym, text.trim().split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => {
    const [n, s, a = '', u = 'serving'] = l.split('|').map((x) => x.trim());
    // ":0" amounts and "_alt" keys were left out on purpose (ingredient not in the tables).
    const spec = s.split(/\s+/).filter((t) => t && !/:0$/.test(t) && !/_alt:/.test(t)).join(' ');
    // Names with a "(country)" note, and ones whose closest record is a different form (dry, frozen), stay as built here.
    if (!n.includes('(') && !KEEP_OURS.has(n)) PREFER_REAL.add(n);
    return [n, spec, a, u || 'serving'];
  }), region);
}
const WW = 'Worldwide';
L('Worldwide salads', 'Salad', WW, `
Garden salad | lettuce:80 tomato:50 cucumber:50 carrots_raw:30 olive_oil:10 vinegar:5 | green salad; side salad | bowl
Mixed green salad with vinaigrette | lettuce:60 arugula:20 spinach_raw:20 olive_oil:12 vinegar:5 mustard:2 | mixed leaves salad | bowl
Chicken salad bowl | chicken_breast:120 lettuce:80 tomato:50 cucumber:40 olive_oil:10 lemon:5 | grilled chicken salad | bowl
Chicken avocado salad | chicken_breast:110 avocado:70 lettuce:60 tomato:40 lime:5 olive_oil:8 | avocado chicken salad | bowl
Tuna salad bowl | tuna:100 lettuce:70 tomato:50 cucumber:40 egg_boiled:50 olive_oil:10 | tuna green salad | bowl
Tuna mayo salad | tuna:100 mayo:25 onion:15 celery_raw:20 | tuna salad spread | portion
Egg salad | egg_boiled:120 mayo:20 mustard:3 celery_raw:15 | egg mayo | portion
Salmon salad | salmon:120 lettuce:70 cucumber:40 avocado:40 lemon:5 olive_oil:8 | grilled salmon salad | bowl
Shrimp salad | shrimp:120 lettuce:70 tomato:40 avocado:40 lime:5 olive_oil:8 | prawn salad | bowl
Steak salad | beef_sirloin:120 arugula:50 lettuce:40 tomato:40 parmesan:10 olive_oil:10 balsamic:5 | beef salad | bowl
Quinoa salad | quinoa:150 cucumber:50 tomato:50 red_pepper:30 parsley:5 olive_oil:10 lemon:8 | quinoa bowl salad | bowl
Chickpea salad | chickpeas:150 cucumber:50 tomato:50 onion:15 parsley:5 olive_oil:10 lemon:8 | chickpea salad bowl | bowl
Lentil salad | lentils:150 tomato:40 cucumber:40 onion:15 parsley:5 olive_oil:10 vinegar:5 | lentil salad bowl | bowl
Bean salad | kidney:80 black_beans:80 corn_canned:40 red_pepper:30 onion:15 olive_oil:10 vinegar:8 | three bean salad | bowl
Pasta salad | pasta:150 tomato:40 cucumber:30 red_pepper:30 olives:15 olive_oil:12 vinegar:5 | cold pasta salad | bowl
Potato salad | potato:180 mayo:30 onion:15 celery_raw:15 mustard:3 | creamy potato salad | portion
Coleslaw | cabbage:120 carrots_raw:30 mayo:25 vinegar:5 sugar:3 | slaw | portion
Macaroni salad | pasta:150 mayo:35 celery_raw:15 onion:10 | mac salad | portion
Rice salad | rice:150 corn_canned:30 peas:30 red_pepper:30 olive_oil:10 vinegar:5 | cold rice salad | bowl
Cucumber tomato salad | cucumber:100 tomato:100 onion:20 olive_oil:10 vinegar:5 | tomato cucumber salad | bowl
Tomato and mozzarella salad | tomato:150 mozzarella:60 basil:3 olive_oil:10 balsamic:5 | tomato mozzarella | plate
Spinach salad | spinach_raw:80 strawberries:50 walnuts:15 feta:20 olive_oil:10 balsamic:5 | spinach strawberry salad | bowl
Kale salad | kale_raw:80 apple:50 walnuts:15 parmesan:10 olive_oil:10 lemon:8 | massaged kale salad | bowl
Beet and goat cheese salad | beets:120 goat_cheese:30 arugula:40 walnuts:15 olive_oil:10 balsamic:5 | beetroot salad | bowl
Avocado salad | avocado:120 tomato:60 onion:15 lime:8 coriander:3 | avocado tomato salad | bowl
Corn salad | corn_canned:150 red_pepper:40 onion:15 lime:8 olive_oil:8 coriander:3 | sweetcorn salad | bowl
Broccoli salad | broccoli:120 raisins:15 onion:15 mayo:20 bacon:15 | broccoli crunch salad | portion
Carrot salad | carrots_raw:150 raisins:15 lemon:8 olive_oil:8 | grated carrot salad | portion
Fruit and nut salad | apple:60 banana:60 walnuts:15 raisins:10 honey:8 | fruit salad with nuts | bowl
Couscous salad | couscous:150 cucumber:40 tomato:40 mint:3 olive_oil:10 lemon:8 | couscous bowl salad | bowl
Orzo salad | pasta:150 feta:30 tomato:40 cucumber:40 olives:15 olive_oil:10 lemon:5 | orzo feta salad | bowl
Noodle salad | rice_noodles:150 carrots_raw:30 cucumber:40 peanuts:15 soy:10 lime:8 sesame_oil:5 | cold noodle salad | bowl
Tofu salad | tofu:120 lettuce:60 cucumber:40 carrots_raw:30 sesame:5 soy:8 sesame_oil:5 | tofu salad bowl | bowl
Grilled vegetable salad | zucchini:80 eggplant:80 red_pepper:60 olive_oil:12 balsamic:5 | roasted veg salad | bowl
Egg and avocado salad | egg_boiled:100 avocado:70 lettuce:40 lemon:5 | avocado egg salad | bowl
Turkey salad | turkey:110 lettuce:70 tomato:40 cucumber:40 olive_oil:10 | turkey green salad | bowl
Ham and cheese salad | ham_slice:60 cheddar:30 lettuce:70 tomato:40 egg_boiled:50 mayo:10 | chef salad | bowl
Cobb salad | chicken_breast:90 bacon:15 egg_boiled:50 avocado:40 blue_cheese:15 lettuce:80 tomato:40 | cobb | bowl
Waldorf salad | apple:100 celery_raw:40 walnuts:20 mayo:20 raisins:10 | waldorf | bowl
Taco salad | beef_mince:100 lettuce:80 tomato:40 cheddar:25 sour_cream:20 salsa:30 corn_tortilla:20 | taco salad bowl | bowl
Pesto pasta salad | pasta:150 pesto:20 tomato:40 mozzarella:30 | pesto salad | bowl
Watermelon feta salad | watermelon:200 feta:30 mint:3 olive_oil:5 | watermelon salad | bowl
Mango salad | mango:120 cucumber:50 red_pepper:30 lime:8 chili:2 coriander:3 | mango cucumber salad | bowl
Cabbage salad | cabbage:150 carrots_raw:30 olive_oil:10 vinegar:8 | cabbage carrot salad | bowl
Vegan power salad | quinoa:100 chickpeas:80 kale_raw:40 avocado:50 tahini:15 lemon:8 | vegan salad bowl | bowl
Burrata salad | mozzarella:80 tomato:120 basil:3 olive_oil:10 | burrata tomato | plate
Seafood salad | shrimp:60 squid:50 mussels:40 lettuce:40 lemon:10 olive_oil:10 | mixed seafood salad | bowl
`);
L('Worldwide breakfast', 'Breakfast', WW, `
Oatmeal with milk | oats:50 milk:200 | porridge with milk; oats with milk | bowl
Oatmeal with water | oats:50 water:250 | plain porridge; oats with water | bowl
Oatmeal with banana | oats:50 milk:200 banana:80 | banana oats; banana porridge | bowl
Oatmeal with berries | oats:50 milk:200 blueberries:50 strawberries:40 | berry oats; berry porridge | bowl
Oatmeal with honey | oats:50 milk:200 honey:15 | honey porridge | bowl
Oatmeal with peanut butter | oats:50 milk:200 peanut_butter:20 banana:50 | peanut butter oats | bowl
Oatmeal with apple and cinnamon | oats:50 milk:200 apple:80 cinnamon:1 sugar:5 | apple cinnamon oats | bowl
Oatmeal with raisins | oats:50 milk:200 raisins:20 | raisin porridge | bowl
Chocolate oatmeal | oats:50 milk:200 cocoa_powder:8 sugar:8 banana:50 | chocolate porridge | bowl
Protein oats | oats:50 milk:200 greek_yogurt:100 blueberries:40 | high protein oatmeal | bowl
Savory oats with egg | oats:50 water:200 egg_fried:50 spinach:40 | savoury porridge | bowl
Overnight oats | oats:50 milk:120 yogurt:80 honey:10 | overnight oatmeal | jar
Overnight oats with berries | oats:50 milk:120 yogurt:80 strawberries:50 blueberries:30 | berry overnight oats | jar
Overnight oats with peanut butter and banana | oats:50 milk:120 peanut_butter:15 banana:60 | pb banana overnight oats | jar
Vegan overnight oats | oats:50 soy_milk:150 banana:60 maple:10 | plant-based overnight oats | jar
Baked oats | oats:50 egg:30 milk:80 banana:60 | baked oatmeal | portion
Granola with yogurt | granola:50 yogurt:150 | yogurt and granola | bowl
Granola with milk | granola:60 milk:200 | granola cereal with milk | bowl
Yogurt parfait | greek_yogurt:150 granola:30 strawberries:50 honey:8 | parfait | cup
Yogurt with fruit | yogurt:150 banana:50 strawberries:50 | fruit yogurt bowl | bowl
Greek yogurt with honey and nuts | greek_yogurt:170 honey:12 walnuts:15 | yogurt honey walnuts | bowl
Muesli with milk | oats:40 raisins:10 almonds:10 apple:30 milk:200 | bircher muesli | bowl
Plain bagel | bagel:100 | bagel | bagel
Bagel with cream cheese | bagel:100 cream_cheese:30 | cream cheese bagel | bagel
Bagel with butter | bagel:100 butter:10 | buttered bagel | bagel
Bagel with peanut butter | bagel:100 peanut_butter:25 | peanut butter bagel | bagel
Bagel with egg and cheese | bagel:100 egg_fried:50 cheddar:20 | egg cheese bagel | bagel
Bagel with bacon, egg and cheese | bagel:100 bacon:20 egg_fried:50 cheddar:20 | bec bagel | bagel
Bagel with smoked salmon and cream cheese | bagel:100 smoked_salmon:50 cream_cheese:25 capers:3 onion:10 | lox bagel; bagel and lox | bagel
Bagel with avocado | bagel:100 avocado:60 tomato:20 | avocado bagel | bagel
Bagel with ham and cheese | bagel:100 ham_slice:40 swiss:20 | ham cheese bagel | bagel
Bagel with hummus | bagel:100 hummus:50 cucumber:20 | hummus bagel | bagel
Toast with butter | bread:60 butter:10 | buttered toast | serving (2 slices)
Toast with jam | bread:60 butter:8 jam:20 | jam toast | serving (2 slices)
Toast with peanut butter | bread:60 peanut_butter:30 | peanut butter toast | serving (2 slices)
Toast with peanut butter and banana | bread:60 peanut_butter:25 banana:60 | pb banana toast | serving (2 slices)
Avocado toast | bread:60 avocado:70 lemon:3 | smashed avocado toast | serving (2 slices)
Avocado toast with egg | bread:60 avocado:60 egg_poached:50 | avo egg toast | serving (2 slices)
Eggs on toast | bread:60 egg_fried:100 butter:5 | fried eggs on toast | plate
Scrambled eggs on toast | bread:60 egg_scrambled:120 butter:5 | scrambled egg toast | plate
Beans on toast | bread:60 baked_beans:200 butter:5 | baked beans on toast | plate
Cheese on toast | bread:60 cheddar:40 | cheese toastie open | serving (2 slices)
Mushrooms on toast | bread:60 mushrooms:120 butter:10 garlic:3 | garlic mushrooms on toast | plate
Wholemeal toast with butter | wholemeal:60 butter:10 | brown toast | serving (2 slices)
French toast | bread:70 egg:50 milk:40 butter:10 | eggy bread | serving (2 slices)
French toast with syrup | bread:70 egg:50 milk:40 butter:10 maple:20 | french toast and maple syrup | serving (2 slices)
Pancakes with syrup | pancake:150 maple:30 butter:10 | pancakes and syrup | stack (3)
Pancakes with berries | pancake:150 blueberries:50 strawberries:40 maple:15 | berry pancakes | stack (3)
Banana pancakes | pancake:150 banana:80 maple:15 | banana pancake stack | stack (3)
Protein pancakes | oats:40 egg:60 banana:60 greek_yogurt:50 | oat banana pancakes | stack (3)
Waffles with syrup | waffle:120 maple:30 butter:10 | waffles and syrup | serving (2)
Waffles with fruit and cream | waffle:120 strawberries:60 whipped:20 | fruit waffles | serving (2)
Scrambled eggs | egg_scrambled:150 | scrambled eggs | serving
Fried eggs | egg_fried:100 | fried egg | serving (2)
Boiled eggs | egg_boiled:100 | hard boiled eggs | serving (2)
Poached eggs | egg_poached:100 | poached egg | serving (2)
Cheese omelette | egg:120 cheddar:30 butter:8 | cheese omelet | omelette
Vegetable omelette | egg:120 onion:20 red_pepper:30 tomato:30 spinach:20 oil:5 | veggie omelet | omelette
Ham and cheese omelette | egg:120 ham_slice:30 cheddar:25 butter:8 | ham cheese omelet | omelette
Mushroom omelette | egg:120 mushrooms:50 butter:8 | mushroom omelet | omelette
Spinach and feta omelette | egg:120 spinach:40 feta:25 oil:5 | spinach feta omelet | omelette
Egg white omelette | egg_white:150 spinach:30 tomato:30 oil:3 | egg white omelet | omelette
Breakfast burrito | flour_tortilla:70 egg_scrambled:100 cheddar:25 potato:60 salsa:30 | egg burrito | burrito
Breakfast sandwich | english_muffin:60 egg_fried:50 cheddar:20 ham_slice:25 | egg muffin sandwich | sandwich
Egg and cheese sandwich | bread:60 egg_fried:50 cheddar:20 | egg cheese sandwich | sandwich
Bacon and eggs | bacon:30 egg_fried:100 | eggs and bacon | plate
Sausage and eggs | sausage:80 egg_fried:100 | eggs and sausage | plate
Full breakfast plate | egg_fried:100 bacon:30 sausage:60 baked_beans:100 bread:30 tomato:50 mushrooms:40 | big breakfast; fry up | plate
Breakfast potatoes | potato:200 onion:20 red_pepper:20 oil:10 | home fries | portion
Hash browns | potato:120 oil:12 | hash brown | serving (2)
Croissant with butter and jam | croissant:60 butter:8 jam:15 | croissant breakfast | croissant
Ham and cheese croissant | croissant:60 ham_slice:30 swiss:20 | croissant sandwich | croissant
English muffin with butter | english_muffin:60 butter:8 | toasted muffin | muffin
Cornflakes with milk | cornflakes:30 milk:200 | cereal with milk | bowl
Rice porridge, sweet | rice:150 milk:150 sugar:10 | sweet rice porridge | bowl
Cornmeal porridge | cornmeal:50 milk:200 sugar:10 | cornmeal mush | bowl
Semolina porridge | semolina:50 milk:200 sugar:10 | cream of wheat | bowl
Quinoa breakfast bowl | quinoa:120 milk:100 banana:60 honey:8 | quinoa porridge | bowl
Chia pudding | chia:30 milk:200 honey:10 | chia seed pudding | jar
Smoothie bowl with granola | banana:100 strawberries:80 yogurt:100 granola:30 | acai style bowl | bowl
Breakfast bowl with eggs and avocado | egg_fried:100 avocado:60 black_beans:80 rice:100 salsa:20 | egg avocado bowl | bowl
Tofu scramble | tofu:150 onion:20 red_pepper:30 spinach:30 turmeric:1 oil:8 | vegan scrambled tofu | serving
Vegan breakfast plate | tofu:100 baked_beans:100 mushrooms:60 bread:30 avocado:40 tomato:40 | plant-based breakfast | plate
Peanut butter and jelly toast | bread:60 peanut_butter:20 jam:15 | pb and j toast | serving (2 slices)
Cottage cheese with fruit | cottage:150 pineapple:60 | cottage cheese bowl | bowl
`);
L('Worldwide lunch and dinner', 'Everyday meal', WW, `
Grilled chicken with rice and vegetables | chicken_breast:150 rice:180 broccoli:80 carrots:50 olive_oil:5 | chicken rice and veg | plate
Grilled chicken with sweet potato | chicken_breast:150 sweet_potato:180 green_beans:80 olive_oil:5 | chicken and sweet potato | plate
Grilled chicken with salad | chicken_breast:150 lettuce:60 tomato:50 cucumber:40 olive_oil:10 | chicken and salad | plate
Grilled chicken with potatoes | chicken_breast:150 potato_roast:200 broccoli:80 | chicken and potatoes | plate
Chicken and broccoli | chicken_breast:150 broccoli:150 olive_oil:5 | chicken broccoli | plate
Chicken thighs with rice | chicken_thigh:160 rice:180 peas:50 | chicken thigh and rice | plate
Roast chicken dinner | chicken_meat:150 potato_roast:180 carrots:60 peas:50 gravy:50 | roast chicken plate | plate
Baked chicken drumsticks with rice | drumstick:200 rice:180 green_beans:60 | drumsticks and rice | plate
Chicken wings with fries | wing:180 fries:150 | wings and chips | plate
Chicken stir fry with rice | chicken_breast:130 broccoli:60 red_pepper:40 carrots:30 soy:12 oil:10 rice:180 | chicken stir-fry | plate
Beef stir fry with rice | flank:130 broccoli:60 red_pepper:40 onion:30 soy:12 oil:10 rice:180 | beef stir-fry | plate
Tofu stir fry with rice | tofu:150 broccoli:60 red_pepper:40 snow_peas:40 soy:12 oil:10 rice:180 | vegan stir fry | plate
Vegetable stir fry with noodles | egg_noodles:180 broccoli:60 carrots:40 cabbage:50 soy:12 oil:10 | veg noodles | plate
Shrimp stir fry with rice | shrimp:130 broccoli:60 snow_peas:40 garlic:5 soy:12 oil:10 rice:180 | prawn stir fry | plate
Steak with potatoes | beef_sirloin:200 potato_baked:200 butter:10 green_beans:60 | steak and potatoes | plate
Steak and fries | beef_sirloin:200 fries:150 | steak frites | plate
Steak with salad | beef_sirloin:180 lettuce:60 tomato:50 olive_oil:8 | steak salad plate | plate
Salmon with rice and vegetables | salmon:150 rice:180 asparagus:80 lemon:5 | salmon rice veg | plate
Salmon with potatoes | salmon:150 potato:200 green_beans:70 butter:8 | salmon and potatoes | plate
Baked fish with vegetables | cod:170 zucchini:80 tomato:60 olive_oil:10 lemon:5 | baked white fish | plate
Fish and rice | fish:160 rice:200 tomato:40 onion:20 oil:8 | fish with rice | plate
Tuna pasta | pasta:200 tuna:80 tomato_canned:80 olive_oil:8 onion:20 | tuna spaghetti | plate
Tuna pasta bake | pasta:180 tuna:80 cheddar:30 milk:60 corn_canned:30 | tuna bake | portion
Chicken pasta | pasta:200 chicken_breast:110 tomato_canned:80 olive_oil:8 garlic:3 | chicken penne | plate
Creamy chicken pasta | pasta:200 chicken_breast:110 cream:50 parmesan:15 garlic:3 | chicken alfredo style | plate
Spaghetti bolognese | pasta:200 beef_mince:100 tomato_canned:100 onion:20 carrots:20 olive_oil:8 | spag bol | plate
Spaghetti with meatballs | pasta:200 beef_mince:110 breadcrumbs:10 egg:10 marinara:100 parmesan:10 | meatball spaghetti | plate
Pasta with tomato sauce | pasta:220 marinara:120 parmesan:10 | pasta marinara | plate
Garlic butter pasta | pasta:220 butter:15 garlic:5 parmesan:10 | buttered pasta | plate
Pesto pasta | pasta:220 pesto:30 parmesan:10 | pasta with pesto | plate
Mac and cheese | pasta:200 cheddar:60 milk:80 butter:10 flour:8 | macaroni cheese | portion
Baked ziti | pasta:200 marinara:100 ricotta:50 mozzarella:40 | ziti bake | portion
Lasagna | pasta:120 beef_mince:90 marinara:90 ricotta:40 mozzarella:40 parmesan:8 | beef lasagne | portion
Vegetable lasagna | pasta:120 zucchini:60 spinach:50 marinara:90 ricotta:50 mozzarella:40 | veggie lasagne | portion
Vegan pasta with lentil sauce | pasta:200 red_lentils:100 tomato_canned:100 onion:20 olive_oil:8 | vegan bolognese | plate
Shrimp pasta | pasta:200 shrimp:110 garlic:5 olive_oil:12 parsley:3 | garlic prawn pasta | plate
Chicken curry with rice | chicken_thigh:150 curry:6 coconut_milk:60 onion:30 tomato:40 oil:10 rice:180 | chicken curry and rice | plate
Vegetable curry with rice | potato:80 cauliflower:80 peas:40 chickpeas:60 curry:6 coconut_milk:60 oil:10 rice:180 | veg curry | plate
Chickpea curry with rice | chickpeas:180 tomato_canned:100 onion:30 curry:6 oil:10 rice:180 | chickpea curry | plate
Lentil curry with rice | red_lentils:180 tomato:60 onion:30 curry:5 oil:10 rice:180 | lentil dal and rice | plate
Beef stew with potatoes | beef:150 potato:150 carrots:60 onion:30 gravy:60 | beef stew | bowl
Chicken stew | chicken_thigh:150 potato:100 carrots:60 celery:30 stock:150 | chicken casserole | bowl
Bean stew | kidney:150 tomato_canned:100 onion:30 carrots:40 olive_oil:8 | vegan bean stew | bowl
Chili con carne with rice | beef_mince:110 kidney:80 tomato_canned:100 onion:30 chili_powder:3 rice:180 | chili and rice | plate
Vegetarian chili | kidney:100 black_beans:80 corn_canned:40 tomato_canned:120 red_pepper:40 chili_powder:3 | veggie chili | bowl
Burrito bowl | rice:150 black_beans:80 chicken_breast:100 corn_canned:30 salsa:40 lettuce:30 cheddar:20 | chicken burrito bowl | bowl
Vegan burrito bowl | rice:150 black_beans:100 corn_canned:40 guacamole:40 salsa:40 lettuce:30 | bean burrito bowl | bowl
Poke bowl | tuna_raw:110 rice_short:180 avocado:40 cucumber:40 soy:10 sesame:3 | tuna poke bowl | bowl
Salmon poke bowl | salmon_raw:110 rice_short:180 avocado:40 edamame:40 soy:10 | salmon poke | bowl
Teriyaki chicken bowl | chicken_thigh:140 teriyaki:25 rice:180 broccoli:60 sesame:3 | teriyaki bowl | bowl
Rice and beans | rice:180 kidney:120 onion:15 oil:8 | beans and rice | plate
Rice and chicken | rice:200 chicken_meat:120 | chicken and rice | plate
Rice with fried egg | rice:200 egg_fried:50 soy:5 | egg and rice | plate
Egg fried rice | rice:220 egg:50 peas:30 carrots:20 soy:10 oil:10 | fried rice with egg | plate
Chicken fried rice | rice:220 chicken_breast:80 egg:30 peas:30 soy:10 oil:10 | chicken egg fried rice | plate
Shrimp fried rice | rice:220 shrimp:80 egg:30 peas:30 soy:10 oil:10 | prawn fried rice | plate
Vegetable fried rice | rice:220 peas:40 carrots:30 corn_canned:30 soy:10 oil:10 | veg fried rice | plate
Mashed potatoes with sausages | sausage:120 mash:200 gravy:60 | sausage and mash; bangers and mash | plate
Baked potato with beans and cheese | potato_baked:250 baked_beans:120 cheddar:30 | jacket potato beans cheese | potato
Baked potato with tuna | potato_baked:250 tuna:80 mayo:15 corn_canned:20 | jacket potato tuna | potato
Baked potato with chili | potato_baked:250 beef_mince:80 kidney:50 tomato_canned:60 | chili jacket potato | potato
Loaded baked potato | potato_baked:250 bacon:15 cheddar:30 sour_cream:30 | loaded potato | potato
Roast beef dinner | pot_roast:150 potato_roast:180 carrots:60 yorkshire:30 gravy:60 | sunday roast beef | plate
Pork chops with vegetables | pork_tenderloin:170 potato:150 green_beans:70 | pork chop dinner | plate
Lamb chops with potatoes | lamb_chops:160 potato_roast:180 peas:60 | lamb chop dinner | plate
Turkey dinner | turkey:150 mash:150 carrots:50 peas:40 gravy:60 | roast turkey plate | plate
Meatloaf with mashed potatoes | beef_mince:140 breadcrumbs:15 egg:15 ketchup:15 mash:180 | meatloaf dinner | plate
Shepherd-style pie | lamb_mince:120 carrots:30 peas:30 onion:20 gravy:50 mash:180 | mince and mash pie | portion
Chicken pot pie | chicken_meat:100 peas:30 carrots:30 pie_crust:60 milk:50 butter:10 | chicken pie | portion
Fish tacos | fish:120 corn_tortilla:60 cabbage:30 salsa:30 lime:5 | fish taco | serving (2)
Chicken tacos | chicken_breast:110 corn_tortilla:60 salsa:30 lettuce:20 cheddar:15 | chicken taco | serving (2)
Beef tacos | beef_mince:110 taco_shell:30 lettuce:20 cheddar:20 salsa:30 | ground beef tacos | serving (2)
Chicken quesadilla | flour_tortilla:70 chicken_breast:80 cheddar:40 red_pepper:20 | quesadilla | quesadilla
Cheese quesadilla | flour_tortilla:70 cheddar:60 | cheese quesadilla | quesadilla
Chicken fajitas | chicken_breast:130 red_pepper:50 onion:40 oil:8 flour_tortilla:70 sour_cream:20 | fajitas | serving (2)
Veggie burger meal | veggie_patty:90 burger_bun:60 lettuce:15 tomato:20 fries:120 | veggie burger and fries | meal
Cheeseburger with fries | beef_patty:110 burger_bun:60 cheddar:20 lettuce:15 tomato:20 ketchup:10 fries:150 | burger and fries | meal
Chicken burger | chicken_breast:120 flour:10 oil:10 burger_bun:60 lettuce:15 mayo:15 | chicken sandwich burger | burger
Grilled tofu with vegetables | tofu:180 broccoli:80 zucchini:60 soy:10 oil:8 | tofu and veg | plate
Tempeh bowl | tempeh:120 brown_rice:150 kale:50 carrots:30 soy:10 | tempeh rice bowl | bowl
Stuffed peppers | red_pepper:200 beef_mince:80 rice:60 tomato_canned:60 cheddar:20 | stuffed bell peppers | serving (2)
Vegan stuffed peppers | red_pepper:200 quinoa:80 black_beans:60 corn_canned:30 tomato_canned:60 | vegan stuffed bell peppers | serving (2)
Pizza margherita slice | flour:70 marinara:30 mozzarella:35 olive_oil:3 | cheese pizza slice | slice
Pepperoni pizza slice | flour:70 marinara:30 mozzarella:30 pepperoni:15 | pepperoni slice | slice
Vegetable pizza slice | flour:70 marinara:30 mozzarella:30 red_pepper:15 mushrooms:15 olives:5 | veggie pizza slice | slice
Chicken wrap | flour_tortilla:70 chicken_breast:100 lettuce:20 tomato:20 mayo:10 | grilled chicken wrap | wrap
Falafel wrap | flour_tortilla:70 chickpeas:80 oil:10 lettuce:20 tomato:20 tahini:15 | falafel roll | wrap
Tuna wrap | flour_tortilla:70 tuna:80 mayo:15 lettuce:20 | tuna roll | wrap
Turkey wrap | flour_tortilla:70 turkey:80 lettuce:20 tomato:20 mustard:5 | turkey roll up | wrap
Veggie wrap | flour_tortilla:70 hummus:40 lettuce:20 cucumber:30 red_pepper:30 | hummus veggie wrap | wrap
Halloumi wrap | flour_tortilla:70 halloumi:60 lettuce:20 tomato:30 | grilled halloumi wrap | wrap
`);
L('Worldwide soups', 'Soup', WW, `
Chicken noodle soup | chicken_meat:60 egg_noodles:60 carrots:30 celery:20 stock:250 | chicken soup with noodles | bowl
Chicken and vegetable soup | chicken_meat:70 potato:50 carrots:40 celery:20 peas:20 stock:250 | chicken veg soup | bowl
Tomato soup | tomato_canned:250 onion:20 olive_oil:8 cream:20 | cream of tomato soup | bowl
Vegetable soup | potato:60 carrots:50 celery:30 onion:20 green_beans:30 tomato_canned:80 stock:200 | mixed veg soup | bowl
Lentil soup | red_lentils:80 carrots:40 onion:30 cumin:1 olive_oil:8 water:250 | red lentil soup | bowl
Split pea soup | split_peas:80 carrots:30 onion:20 ham:30 water:250 | pea and ham soup | bowl
Mushroom soup | mushrooms:150 onion:20 butter:10 cream:40 stock:150 | cream of mushroom | bowl
Pumpkin soup | pumpkin:250 onion:20 coconut_milk:40 stock:100 | pumpkin squash soup | bowl
Butternut squash soup | butternut:250 onion:20 olive_oil:8 stock:150 | squash soup | bowl
Potato leek soup | potato:150 leeks:80 butter:10 milk:60 stock:150 | leek and potato soup | bowl
Broccoli cheddar soup | broccoli:120 cheddar:35 milk:100 butter:10 flour:8 stock:100 | broccoli cheese soup | bowl
Carrot ginger soup | carrots:200 ginger:5 onion:20 olive_oil:8 stock:150 | carrot soup | bowl
Bean soup | black_beans:150 onion:20 tomato:40 cumin:1 stock:200 | black bean soup | bowl
Minestrone-style vegetable soup | pasta:30 kidney:50 zucchini:40 carrots:30 tomato_canned:80 stock:200 | italian vegetable soup | bowl
Beef and vegetable soup | beef:90 potato:60 carrots:40 celery:20 tomato_canned:60 stock:200 | beef soup | bowl
Fish soup | fish:120 potato:60 tomato:50 onion:20 stock:200 | fish broth | bowl
Seafood soup | shrimp:60 mussels:50 squid:40 tomato:60 stock:200 | seafood chowder broth | bowl
Corn chowder | corn_canned:120 potato:80 milk:120 bacon:10 butter:8 | sweetcorn chowder | bowl
Clam chowder | clams:80 potato:80 milk:150 bacon:10 butter:8 flour:8 | new england chowder | bowl
Chicken rice soup | chicken_meat:60 rice:60 carrots:30 celery:20 stock:250 | chicken and rice soup | bowl
Egg drop soup | egg:50 stock:300 cornstarch:5 | egg flower soup | bowl
Miso soup with tofu | miso:15 tofu:50 wakame:3 water:250 | miso soup | bowl
Cauliflower soup | cauliflower:200 onion:20 milk:80 butter:8 | cream of cauliflower | bowl
Spinach soup | spinach:150 potato:60 onion:20 cream:20 stock:150 | green soup | bowl
Chickpea soup | chickpeas:150 tomato:60 onion:20 cumin:1 olive_oil:8 stock:200 | chickpea stew soup | bowl
Bone broth | stock:300 | beef bone broth | mug
`);
L('Worldwide sandwiches', 'Sandwich', WW, `
Ham sandwich | bread:70 ham_slice:50 butter:8 | ham sarnie | sandwich
Ham and cheese sandwich | bread:70 ham_slice:40 cheddar:25 butter:5 | ham cheese sandwich | sandwich
Cheese sandwich | bread:70 cheddar:40 butter:8 | cheese sarnie | sandwich
Grilled cheese sandwich | bread:70 cheddar:45 butter:12 | toasted cheese sandwich | sandwich
Chicken sandwich | bread:70 chicken_breast:80 lettuce:15 mayo:15 | chicken mayo sandwich | sandwich
Chicken salad sandwich | bread:70 chicken_meat:70 mayo:20 celery_raw:10 | chicken salad sarnie | sandwich
Turkey sandwich | bread:70 turkey:70 lettuce:15 tomato:20 mustard:5 | turkey sarnie | sandwich
Tuna sandwich | bread:70 tuna:70 mayo:20 | tuna mayo sandwich | sandwich
Egg mayo sandwich | bread:70 egg_boiled:60 mayo:15 | egg salad sandwich | sandwich
BLT sandwich | bread:70 bacon:25 lettuce:20 tomato:40 mayo:15 | bacon lettuce tomato | sandwich
Club sandwich | bread:100 chicken_breast:60 bacon:20 lettuce:20 tomato:30 mayo:15 | triple decker | sandwich
Roast beef sandwich | bread:70 pot_roast:70 lettuce:15 mustard:5 | beef sandwich | sandwich
Peanut butter and jelly sandwich | bread:70 peanut_butter:30 jam:25 | pb&j | sandwich
Peanut butter sandwich | bread:70 peanut_butter:35 | peanut butter sarnie | sandwich
Avocado sandwich | bread:70 avocado:70 tomato:30 lettuce:15 | avo sandwich | sandwich
Caprese sandwich | baguette:80 mozzarella:50 tomato:50 basil:3 pesto:10 | tomato mozzarella sandwich | sandwich
Veggie sandwich | bread:70 cucumber:30 tomato:30 lettuce:20 cheddar:20 mayo:10 | vegetable sandwich | sandwich
Vegan sandwich | bread:70 tofu:60 avocado:40 lettuce:20 tomato:30 | plant-based sandwich | sandwich
Bacon sandwich | bread:70 bacon:40 ketchup:10 | bacon butty | sandwich
Sausage sandwich | bread:70 sausage:80 ketchup:10 | sausage butty | sandwich
Egg sandwich | bread:70 egg_fried:50 butter:5 | fried egg sandwich | sandwich
Steak sandwich | baguette:90 beef_sirloin:100 onion:30 mustard:5 | steak sub | sandwich
Meatball sub | baguette:100 beef_mince:100 marinara:60 mozzarella:30 | meatball sandwich | sub
Tuna melt | bread:70 tuna:70 mayo:10 cheddar:30 | tuna melt sandwich | sandwich
Chicken panini | baguette:90 chicken_breast:80 mozzarella:30 pesto:10 | grilled chicken panini | panini
Hot dog | sausage:60 roll:50 ketchup:10 mustard:5 | frankfurter in bun | hot dog
Pulled pork sandwich | pork_shoulder:110 bbq:30 burger_bun:60 cabbage:20 | pulled pork bun | sandwich
Fish sandwich | fish:100 flour:10 oil:10 burger_bun:60 mayo:15 lettuce:10 | fish burger | sandwich
`);
L('Worldwide snacks and sides', 'Snack', WW, `
Apple with peanut butter | apple:150 peanut_butter:30 | apple slices pb | serving
Banana with peanut butter | banana:120 peanut_butter:25 | banana pb | serving
Celery with peanut butter | celery_raw:100 peanut_butter:30 | ants on a log | serving
Carrot sticks with hummus | carrots_raw:100 chickpeas:40 tahini:10 olive_oil:5 lemon:3 | veggie sticks and dip | serving
Cheese and crackers | cheddar:30 flour:20 butter:5 | crackers and cheese | serving
Trail mix | peanuts:20 almonds:15 raisins:20 dark_choc:10 | nuts and raisins mix | handful (65 g)
Mixed nuts | almonds:15 cashews:15 walnuts:15 | nut mix | handful (45 g)
Roasted chickpeas | chickpeas:100 olive_oil:5 paprika:1 | crunchy chickpeas | portion
Edamame with salt | edamame:150 salt:1 | salted edamame | bowl
Buttered popcorn | popcorn:30 butter:5 | popcorn | bowl
Garlic bread | baguette:60 butter:15 garlic:3 parsley:2 | garlic baguette | serving (2 slices)
Cheesy garlic bread | baguette:60 butter:12 garlic:3 mozzarella:30 | cheese garlic bread | serving (2 slices)
Onion rings | onion:100 flour:25 oil:20 | battered onion rings | portion
Sweet potato fries | sweet_potato:150 oil:12 | sweet potato chips | portion
Potato wedges | potato:200 oil:12 paprika:1 | wedges | portion
Roast potatoes | potato_roast:200 | roasties | portion
Mashed potatoes | mash:200 | mash | portion
Steamed vegetables | broccoli:60 carrots:50 green_beans:50 | mixed steamed veg | portion
Roasted vegetables | zucchini:60 red_pepper:60 onion:40 carrots:50 olive_oil:10 | roast veg | portion
Garlic green beans | green_beans:150 garlic:3 olive_oil:8 | sauteed green beans | portion
Corn on the cob with butter | corn:150 butter:10 | buttered corn | cob
Steamed rice | rice:180 | plain white rice | portion
Brown rice | brown_rice:180 | plain brown rice | portion
Buttered noodles | egg_noodles:180 butter:10 | butter noodles | portion
Chicken nuggets | chicken_breast:100 breadcrumbs:20 oil:15 | nuggets | serving (6)
Mozzarella sticks | mozzarella:80 breadcrumbs:20 oil:15 | cheese sticks | serving (4)
Nachos with cheese | corn_tortilla:60 oil:15 cheddar:40 salsa:30 | cheesy nachos | plate
Loaded nachos | corn_tortilla:60 oil:15 beef_mince:60 cheddar:40 sour_cream:20 salsa:30 guacamole:30 | supreme nachos | plate
Guacamole with tortilla chips | guacamole:80 corn_tortilla:50 oil:12 | chips and guac | serving
Salsa with tortilla chips | salsa:80 corn_tortilla:50 oil:12 | chips and salsa | serving
Deviled eggs | egg_boiled:100 mayo:15 mustard:3 paprika:1 | stuffed eggs | serving (4 halves)
Hard boiled egg snack | egg_boiled:50 salt:0.5 | boiled egg | egg
Yogurt with honey | yogurt:150 honey:12 | honey yogurt | pot
Rice cakes with peanut butter | rice_cake:20 peanut_butter:20 | rice cake pb | serving (2)
Energy balls | oats:30 peanut_butter:20 honey:10 dark_choc:8 | protein balls | serving (3)
Date and nut bites | dates:40 almonds:20 cocoa_powder:3 | vegan energy bites | serving (3)
Stuffed mushrooms | mushrooms:120 cream_cheese:25 breadcrumbs:10 parmesan:8 | stuffed mushroom caps | serving (4)
Spring rolls, vegetable | flour:40 cabbage:40 carrots:20 bean_sprouts:20 oil:12 | veg spring rolls | serving (3)
Chicken skewers | chicken_breast:120 olive_oil:5 lemon:5 | chicken kebab sticks | serving (2)
Fruit cup | pineapple:60 cantaloupe:60 grapes:50 | mixed fruit cup | cup
`);
L('Worldwide desserts', 'International dessert', WW, `
Chocolate cake | flour:35 sugar:30 butter:15 egg:15 cocoa_powder:8 milk:20 | chocolate sponge with frosting | slice
Vanilla cake | flour:40 sugar:30 butter:18 egg:18 milk:20 | vanilla sponge cake | slice
Chocolate fudge cake | flour:30 sugar:30 butter:18 egg:15 dark_choc:20 cocoa_powder:5 | fudge cake | slice
Lemon drizzle cake | flour:35 sugar:30 butter:18 egg:18 lemon:10 | lemon cake | slice
Coffee and walnut cake | flour:35 sugar:28 butter:20 egg:18 walnuts:10 coffee:10 | coffee cake | slice
Marble cake | flour:38 sugar:28 butter:18 egg:18 cocoa_powder:4 | marble pound cake | slice
Pound cake | flour:35 sugar:30 butter:25 egg:20 | butter pound cake | slice
Angel food cake | flour:20 sugar:30 egg_white:40 | angel cake | slice
Funfetti birthday cake | flour:38 sugar:32 butter:18 egg:18 icing_sugar:20 | birthday cake | slice
Strawberry shortcake | sponge:60 strawberries:80 whipped:30 sugar:8 | strawberry cream cake | portion
Black forest cake | sponge:60 cherries:40 cream:40 dark_choc:10 sugar:8 | chocolate cherry cake (alcohol-free) | slice
Pineapple upside-down cake | flour:30 sugar:25 butter:15 egg:15 pineapple:50 | upside down cake | slice
Upside-down apple cake | flour:30 sugar:25 butter:15 egg:15 apple:60 | apple cake | slice
Plain cheesecake | cream_cheese:80 sugar:20 egg:15 butter:10 flour:15 | baked cheesecake | slice
Strawberry cheesecake | cream_cheese:75 sugar:20 egg:12 butter:10 flour:15 strawberries:40 | berry cheesecake | slice
Chocolate cheesecake | cream_cheese:75 sugar:22 egg:12 butter:10 flour:15 dark_choc:20 | choc cheesecake | slice
No-bake cheesecake | cream_cheese:70 cream:30 sugar:20 butter:12 flour:18 | fridge cheesecake | slice
Chocolate brownie | dark_choc:25 butter:20 sugar:25 egg:15 flour:15 | brownie | piece
Blondie | butter:20 brown_sugar:28 egg:15 flour:25 | blondie bar | piece
Chocolate chip cookies | flour:30 butter:15 sugar:18 dark_choc:12 egg:5 | choc chip cookies | serving (2)
Oatmeal raisin cookies | oats:20 flour:15 butter:12 brown_sugar:15 raisins:12 egg:5 | oat cookies | serving (2)
Peanut butter cookies | peanut_butter:25 sugar:18 egg:8 flour:8 | pb cookies | serving (2)
Sugar cookies | flour:30 butter:15 sugar:18 egg:5 | butter cookies | serving (2)
Double chocolate cookies | flour:25 butter:15 sugar:18 cocoa_powder:6 dark_choc:12 egg:5 | chocolate cookies | serving (2)
Vegan cookies | flour:30 coconut_oil:12 sugar:18 dark_choc:10 soy_milk:8 | plant-based cookies | serving (2)
Snickerdoodles | flour:30 butter:15 sugar:20 cinnamon:1 egg:5 | cinnamon sugar cookies | serving (2)
Chocolate cupcake | flour:25 sugar:20 butter:15 egg:10 cocoa_powder:5 icing_sugar:20 | choc cupcake | cupcake
Vanilla cupcake | flour:28 sugar:20 butter:15 egg:12 icing_sugar:20 | cupcake with frosting | cupcake
Blueberry muffin | flour:45 sugar:20 oil:12 egg:12 milk:20 blueberries:25 | blueberry muffin | muffin
Chocolate chip muffin | flour:45 sugar:22 oil:12 egg:12 milk:20 dark_choc:15 | choc chip muffin | muffin
Banana muffin | flour:40 banana:40 sugar:18 oil:10 egg:10 | banana muffin | muffin
Bran-style oat muffin | oats:30 flour:25 brown_sugar:15 oil:10 egg:10 milk:25 raisins:10 | oat muffin | muffin
Apple pie | pie_crust:50 apple:90 sugar:15 butter:8 cinnamon:1 | apple pie slice | slice
Cherry pie | pie_crust:50 cherries:90 sugar:18 cornstarch:5 | cherry pie slice | slice
Blueberry pie | pie_crust:50 blueberries:90 sugar:15 cornstarch:5 | blueberry pie slice | slice
Pumpkin pie | pie_crust:45 pumpkin:80 condensed:30 egg:15 cinnamon:1 | pumpkin pie slice | slice
Key lime pie | pie_crust:40 condensed:50 egg:15 lime:15 | lime pie | slice
Lemon meringue pie | pie_crust:40 lemon:15 sugar:25 egg:25 butter:8 meringue:10 | lemon meringue | slice
Banana cream pie | pie_crust:40 banana:50 milk:60 sugar:15 egg:10 whipped:20 | banana pie | slice
Chocolate pie | pie_crust:40 dark_choc:25 milk:60 sugar:15 egg:10 | chocolate cream pie | slice
Peach cobbler | peach:120 flour:25 sugar:20 butter:12 milk:20 | peach crumble | portion
Apple crumble | apple:130 flour:25 butter:15 sugar:18 oats:10 | apple crisp | portion
Berry crumble | blueberries:60 raspberries:60 flour:25 butter:15 sugar:18 | mixed berry crisp | portion
Rice pudding | rice:80 milk:150 sugar:15 cinnamon:1 | creamy rice pudding | bowl
Bread pudding with custard | bread:50 milk:80 egg:25 sugar:15 raisins:10 | bread pudding custard | portion
Chocolate pudding | milk:150 sugar:18 cocoa_powder:8 cornstarch:10 | choc pudding | cup
Vanilla pudding | milk:150 sugar:18 egg:10 cornstarch:10 | vanilla custard pudding | cup
Banana pudding | banana:60 milk:100 sugar:15 egg:10 sponge:20 whipped:15 | banana pudding cup | cup
Caramel custard | milk:100 egg:35 sugar:25 | creme caramel; flan | portion
Crème brûlée | cream:80 egg:25 sugar:18 | creme brulee | ramekin
Panna cotta | cream:90 milk:30 sugar:15 gelatine:2 | panna cotta | pot
Tiramisu (alcohol-free) | sponge:40 coffee:30 cream_cheese:40 cream:30 sugar:12 egg:10 cocoa_powder:2 | tiramisu | portion
Trifle (alcohol-free) | sponge:40 strawberries:40 jam:15 milk:60 egg:10 sugar:10 whipped:20 | english trifle | bowl
Eton mess | meringue:15 strawberries:80 whipped:40 | strawberries cream meringue | bowl
Pavlova | meringue:25 whipped:40 strawberries:40 kiwi:30 passion:10 | pavlova slice | slice
Fruit tart | pie_crust:40 milk:40 egg:10 sugar:10 strawberries:40 kiwi:20 | fresh fruit tart | slice
Chocolate tart | pie_crust:40 dark_choc:35 cream:30 | chocolate ganache tart | slice
Custard tart | pie_crust:40 milk:60 egg:20 sugar:12 | egg custard tart | tart
Jam tarts | pie_crust:40 jam:25 | jam tart | serving (2)
Doughnut, glazed | flour:45 sugar:15 oil:15 milk:15 icing_sugar:10 | glazed donut | doughnut
Doughnut, jam-filled | flour:45 sugar:12 oil:15 milk:15 jam:20 | jelly doughnut | doughnut
Chocolate doughnut | flour:45 sugar:15 oil:15 milk:15 dark_choc:15 | chocolate donut | doughnut
Churros with chocolate | flour:50 water:50 oil:20 sugar:10 dark_choc:20 milk:30 | churros | serving (4)
Waffles with ice cream | waffle:100 ice_cream:60 maple:10 | waffle sundae | serving
Crepes with chocolate spread | flour:30 milk:60 egg:20 nutella:30 | nutella crepes | serving (2)
Crepes with lemon and sugar | flour:30 milk:60 egg:20 lemon:10 sugar:10 | lemon sugar pancakes | serving (2)
Crepes with strawberries and cream | flour:30 milk:60 egg:20 strawberries:60 whipped:20 | strawberry crepes | serving (2)
Ice cream sundae | ice_cream:120 dark_choc:15 whipped:15 cherries:10 peanuts:10 | sundae | sundae
Brownie with ice cream | dark_choc:20 butter:15 sugar:20 egg:12 flour:12 ice_cream:60 | brownie sundae | serving
Milkshake, vanilla | ice_cream:100 milk:200 | vanilla shake | glass
Milkshake, chocolate | choc_ice_cream:100 milk:200 | chocolate shake | glass
Milkshake, strawberry | ice_cream:100 milk:180 strawberries:60 | strawberry shake | glass
Frozen yogurt with fruit | yogurt:150 sugar:15 strawberries:40 | froyo | cup
Fruit sorbet | sorbet:120 | sorbet | scoop (2)
Chocolate mousse cake | sponge:30 dark_choc:30 cream:40 sugar:8 | mousse cake | slice
Chocolate lava cake | dark_choc:30 butter:20 egg:25 sugar:15 flour:8 | molten chocolate cake | cake
Sticky toffee pudding | dates:30 flour:30 butter:15 brown_sugar:25 egg:12 cream:20 | toffee pudding | portion
Carrot cake muffin | flour:35 carrots:30 sugar:18 oil:12 egg:12 walnuts:5 | carrot muffin | muffin
Scone with jam and cream | flour:50 butter:12 sugar:8 milk:20 jam:15 cream:20 | cream tea scone | scone
Shortbread biscuits | shortbread:40 | shortbread | serving (2)
Flapjack | oats:35 butter:15 brown_sugar:15 honey:8 | oat bar | bar
Rocky road | dark_choc:30 marshmallow:10 shortbread:15 butter:8 | rocky road bar | piece
Chocolate truffles | dark_choc:30 cream:15 cocoa_powder:2 | truffles | serving (3)
Fudge | condensed:30 sugar:15 butter:8 | vanilla fudge | piece (2)
Caramel popcorn | popcorn:25 sugar:15 butter:8 | toffee popcorn | bowl
Baked apple | apple:180 brown_sugar:10 butter:5 raisins:10 cinnamon:1 | stuffed baked apple | apple
Poached pears | pear:180 sugar:15 cinnamon:1 water:50 | poached pear | serving
Chocolate covered strawberries | strawberries:100 dark_choc:25 | dipped strawberries | serving (5)
Fruit with yogurt dip | strawberries:60 apple:60 yogurt:60 honey:8 | fruit and dip | serving
Jelly with fruit | gelatine:3 sugar:15 water:100 strawberries:40 | fruit jelly | cup
Lemon bars | flour:25 butter:15 sugar:25 egg:15 lemon:10 | lemon squares | piece
Millionaire's shortbread | shortbread:20 condensed:20 butter:8 dark_choc:15 | caramel shortbread | piece
Cinnamon sugar toast | bread:60 butter:10 sugar:8 cinnamon:1 | cinnamon toast | serving (2 slices)
Nutella toast | bread:60 nutella:30 | chocolate spread toast | serving (2 slices)
Coconut cake | flour:30 sugar:28 butter:15 egg:15 coconut_meat:20 | coconut sponge | slice
Pistachio cake | flour:30 sugar:25 butter:15 egg:15 pistachio:15 | pistachio sponge | slice
Almond cake | almonds:35 sugar:25 egg:20 butter:10 | flourless almond cake | slice
Flourless chocolate cake | dark_choc:35 butter:15 egg:25 sugar:15 | gluten-free chocolate cake | slice
Matcha-style green tea cake | flour:35 sugar:25 butter:15 egg:15 green_tea:5 | green tea cake | slice
Honey cake | flour:35 honey:25 butter:12 egg:15 sour_cream:20 | honey layer cake | slice
Date squares | dates:50 oats:25 flour:15 butter:15 brown_sugar:10 | date bars | piece
Vegan brownie | flour:20 sugar:25 coconut_oil:15 cocoa_powder:12 soy_milk:20 | plant-based brownie | piece
Vegan banana bread | flour:35 banana:50 sugar:15 oil:10 | egg-free banana loaf | slice
Vegan chocolate mousse | tofu:100 dark_choc:30 maple:10 | silken tofu mousse | pot
Vegan ice cream with berries | coconut_milk:100 sugar:15 blueberries:40 | dairy-free ice cream | scoop (2)
Vegan apple crumble | apple:130 flour:25 coconut_oil:12 sugar:18 oats:10 | dairy-free apple crisp | portion
Vegan cheesecake | cashews:50 coconut_milk:30 sugar:15 dates:15 almonds:15 lemon:5 | cashew cheesecake | slice
Vegan rice pudding | rice:80 soy_milk:150 sugar:15 cinnamon:1 | dairy-free rice pudding | bowl
Peanut butter chocolate bar | peanut_butter:25 dark_choc:20 oats:15 | pb chocolate bar | bar
`);
L('Worldwide drinks', 'International drink', WW, `
Chocolate milk | milk:250 cocoa_powder:8 sugar:12 | choc milk | glass
Strawberry milk | milk:250 strawberries:60 sugar:10 | strawberry milk drink | glass
Iced coffee | coffee:180 milk:80 sugar:10 | iced latte | glass
Mocha | coffee:60 milk:180 cocoa_powder:6 sugar:10 | cafe mocha | cup
Flat white | coffee:60 milk:120 | flat white coffee | cup
Coffee with milk and sugar | coffee:200 milk:40 sugar:8 | white coffee | cup
Tea with milk and sugar | black_tea:220 milk:30 sugar:8 | builders tea; milk tea | cup
Chai latte | black_tea:120 milk:150 sugar:12 cinnamon:1 cardamom:1 ginger:2 | spiced tea latte | cup
Green tea with honey | green_tea:250 honey:10 | honey green tea | cup
Lemon ginger tea | water:250 lemon:10 ginger:5 honey:10 | ginger lemon honey | cup
Iced lemon tea | black_tea:250 lemon:10 sugar:20 | lemon iced tea | glass
Apple juice (fresh) | apple:350 | pressed apple juice | glass
Carrot juice | carrots_raw:350 | fresh carrot juice | glass
Pineapple juice (fresh) | pineapple:300 | fresh pineapple juice | glass
Mixed fruit juice | apple:120 oj:100 pineapple:80 | fruit punch homemade | glass
Berry smoothie | strawberries:60 blueberries:60 raspberries:40 yogurt:100 milk:100 | mixed berry smoothie | glass
Peanut butter banana smoothie | banana:100 peanut_butter:20 milk:250 | pb banana shake | glass
Oat smoothie | oats:30 banana:80 milk:250 honey:8 | breakfast smoothie | glass
Vegan smoothie | banana:100 strawberries:60 soy_milk:200 | dairy-free smoothie | glass
Avocado smoothie | avocado:80 milk:200 sugar:12 | avocado shake | glass
Pineapple coconut smoothie | pineapple:120 coconut_milk:80 water:100 | coconut pineapple smoothie | glass
Spinach banana smoothie | spinach_raw:40 banana:100 milk:200 | green banana smoothie | glass
Chocolate protein smoothie | milk:250 banana:80 cocoa_powder:6 greek_yogurt:100 | chocolate high protein smoothie | glass
Sparkling lemonade | lemon:30 sugar:25 water:250 | fizzy lemonade | glass
Mint lemonade | lemon:30 mint:3 sugar:25 water:250 | mint lemon drink | glass
Fruit punch (alcohol-free) | oj:100 pineapple:80 sugar:10 water:100 | party punch | glass
Hot milk with honey | milk:250 honey:12 | warm honey milk | cup
`);

// ======================= MORE DISHES PER COUNTRY (everyday and lesser-known) =======================
L('Algeria', 'Algerian', AF, `
Rechta | pasta:180 chicken_thigh:100 chickpeas:40 turnip_alt:0 onion:20 | | plate
Berkoukes | couscous:150 lamb:70 tomato:60 zucchini:40 chickpeas:30 | algerian pearl pasta stew | bowl
Bourek (Algerian) | phyllo:40 beef_mince:50 egg:15 onion:15 oil:15 | algerian bourek | serving (2)
Tlitli | pasta:180 chicken_thigh:100 tomato_paste:15 chickpeas:30 onion:20 | algerian orzo with chicken | plate
`);
L('Angola', 'Angolan', AF, `
Moamba de peixe | fish:160 palm_oil:20 okra:50 onion:20 tomato:40 | angolan fish palm stew | bowl
Feijão de óleo de palma | kidney:180 palm_oil:15 onion:20 | palm oil beans | bowl
Kizaka | spinach:150 peanut_butter:25 palm_oil:10 onion:15 | cassava leaf stew | bowl
`);
L('Benin', 'Beninese', AF, `
Wagasi frit | cottage:100 oil:10 | fried wagashi cheese | portion
Akpan | cornmeal:50 water:100 milk:80 sugar:15 | fermented corn yogurt drink | cup
Klaklou | ripe_plantain:120 flour:10 oil:12 | plantain fritters benin | serving (4)
`);
L('Botswana', 'Batswana', AF, `
Phane with pap | beef:60 tomato:40 onion:20 oil:8 cornmeal:90 water:180 | mopane worms with pap | plate
Mabele porridge | sorghum:60 water:200 milk:50 | sorghum porridge | bowl
Dikgobe | sorghum:60 cowpeas:60 water:150 | samp and beans botswana | bowl
`);
L('Cameroon', 'Cameroonian', AF, `
Mbongo tchobi | fish:160 palm_oil:12 onion:20 tomato:30 | black pepper fish stew | bowl
Sanga | corn:100 spinach:100 palm_oil:12 | corn and leaves cameroon | bowl
Kwacoco bible | cocoyam:150 spinach:60 palm_oil:12 fish:40 | cocoyam pudding | portion
Okok | spinach:150 peanut_butter:30 cassava_cooked:100 | eru with peanut | plate
Soya (Cameroonian suya) | beef:150 peanuts:10 chili_powder:3 onion:20 | cameroon beef skewers | serving
`);
L("Côte d'Ivoire", 'Ivorian', AF, `
Foutou banane with sauce claire | plantain:200 cassava_cooked:80 fish:100 tomato:50 water:150 | foutou | plate
Sauce gombo (Ivorian) | okra:120 fish:80 palm_oil:15 onion:20 | okra sauce ivory coast | bowl
Placali | cassava_cooked:250 | cassava paste ivory coast | portion
`);
L('Egypt', 'Egyptian', AF, `
Bamia (Egyptian) | okra:150 beef:100 tomato_canned:100 onion:20 garlic:3 | okra stew egypt | bowl
Feteer with honey | flour:70 butter:25 honey:20 | egyptian pie with honey | slice
Basbousa | semolina:40 sugar:25 butter:12 yogurt:20 coconut_meat:8 | semolina cake | piece
Roz bel laban | rice:60 milk:150 sugar:15 | egyptian rice pudding | bowl
Mesaka'a | eggplant:200 tomato:80 onion:20 oil:15 | egyptian moussaka | portion
Kofta with tahini | beef_mince:150 onion:20 parsley:3 tahini:20 | egyptian kofta | plate
`);
L('Ethiopia', 'Ethiopian', AF, `
Genfo | flour:80 butter:15 chili_powder:2 water:120 | ethiopian porridge | bowl
Dulet | liver:80 beef_mince:50 tripe:40 onion:30 butter:10 chili:3 | minced tripe liver | portion
Tegabino shiro | chickpea_flour:60 onion:30 oil:15 garlic:3 water:150 | thick shiro | bowl
Ayib with gomen | cottage:80 kale:120 oil:8 | cottage cheese with greens | plate
Kik alicha | split_peas:160 onion:30 turmeric:1 oil:10 | yellow split pea stew | bowl
Fasolia (Ethiopian) | green_beans:150 carrots:60 onion:30 oil:10 | green beans and carrots | portion
`);
L('Ghana', 'Ghanaian', AF, `
Tatale | ripe_plantain:150 flour:20 onion:10 oil:15 | plantain pancakes | serving (3)
Aprapransa | cornmeal:80 palm_oil:20 crab:60 fish:40 kidney:40 | palm nut corn dish | bowl
Etor | yam:200 palm_oil:20 egg_boiled:50 peanuts:15 | mashed yam with palm oil | plate
Abenkwan | palm_oil:30 chicken_thigh:120 tomato:40 onion:20 water:150 | palm nut soup | bowl
Ga kenkey with pepper and fish | cornmeal:200 fish:100 tomato:40 chili:5 onion:15 | ga kenkey | plate
Nkatenkwan | peanut_butter:40 chicken_thigh:120 tomato:40 onion:20 water:150 | groundnut soup with chicken | bowl
Oto | yam:200 palm_oil:15 egg_boiled:50 onion:10 | mashed yam oto | plate
`);
L('Kenya', 'Kenyan', AF, `
Matoke (Kenyan) | green_plantain:200 tomato:50 onion:20 oil:10 beef:60 | green banana stew | bowl
Mukimo | potato:150 peas:50 corn:40 spinach:40 | mashed potato with greens | portion
Kachumbari | tomato:100 onion:30 coriander:3 lime:5 chili:2 | kenyan salsa salad | portion
Mandazi | flour:60 sugar:10 coconut_milk:20 oil:15 | kenyan doughnuts | serving (2)
Omena with ugali | sardine:80 tomato:40 onion:20 oil:10 cornmeal:100 water:200 | silver cyprinid | plate
Mutura | beef_mince:100 liver:20 onion:15 | kenyan sausage | portion
Kenyan chai | black_tea:150 milk:120 sugar:12 ginger:2 | chai ya maziwa | cup
`);
L('Nigeria', 'Nigerian', AF, `
Ofada rice with ayamase | rice:200 green_pepper:60 palm_oil:20 beef:60 egg_boiled:30 | designer stew | plate
Gizdodo | gizzard:100 plantain_fried:120 tomato:40 green_pepper:20 oil:10 | gizzard and plantain | plate
Nkwobi | goat:150 palm_oil:20 onion:10 | spicy cow foot | portion
Abacha | cassava_cooked:150 palm_oil:20 fish:40 onion:15 | african salad | plate
Ekuru | cowpeas:150 oil:10 | white moin moin | portion
Boli and fish | plantain:200 fish:120 oil:8 chili:3 | roasted plantain with fish | plate
Ofe akwu | palm_oil:30 chicken_thigh:100 onion:20 | banga stew igbo | bowl
Ukwa | kidney:200 palm_oil:10 | african breadfruit porridge | bowl
`);
L('Senegal', 'Senegalese', AF, `
Thiakry | millet:80 yogurt:120 sugar:15 raisins:10 | millet yogurt dessert | bowl
Pastels (Senegal) | flour:50 fish:50 onion:15 oil:20 | senegalese fish pastries | serving (3)
Soupou kandja | okra:150 fish:100 palm_oil:20 rice:200 | okra palm sauce with rice | plate
Ceebu yapp | rice:220 beef:110 onion:40 oil:15 | rice with meat senegal | plate
Lakh | millet:80 yogurt:100 sugar:10 | millet porridge with yogurt | bowl
`);
L('South Africa', 'South African', AF, `
Vetkoek with mince | flour:70 oil:20 beef_mince:80 onion:15 | fat cakes with mince | serving
Chakalaka and pap | baked_beans:100 carrots:40 red_pepper:30 onion:20 cornmeal:90 water:180 | chakalaka pap | plate
Malva pudding | flour:30 sugar:25 butter:12 jam:10 milk:30 cream:20 | malva | portion
Melktert | pie_crust:35 milk:80 sugar:15 egg:15 cinnamon:1 | milk tart | slice
Koeksisters | flour:40 oil:15 sugar:30 | koesister | serving (2)
Umngqusho | corn:100 kidney:80 onion:15 oil:5 | samp and beans | bowl
Sosaties | lamb:150 apricot_dried:20 onion:20 curry:3 | south african kebabs | serving (2)
`);
L('Tanzania', 'Tanzanian', AF, `
Mshikaki | beef:150 lemon:5 ginger:3 oil:5 | tanzanian beef skewers | serving (3)
Mchemsho | beef:100 potato:80 green_plantain:80 carrots:40 water:200 | tanzanian boiled stew | bowl
Wali wa nazi | rice:200 coconut_milk:60 | coconut rice | plate
Ndizi nyama | green_plantain:180 beef:90 tomato:50 onion:20 coconut_milk:30 | plantain with meat | bowl
Vitumbua | rice_flour:50 coconut_milk:40 sugar:10 oil:8 | rice coconut pancakes | serving (4)
`);
L('Uganda', 'Ugandan', AF, `
Luwombo | chicken_thigh:150 peanut_butter:20 tomato:40 onion:20 | ugandan steamed chicken | portion
Katogo | green_plantain:180 beef:80 tomato:40 onion:20 oil:8 | matoke with offal | bowl
Groundnut stew with matoke | peanut_butter:40 green_plantain:200 tomato:40 | g-nut sauce with matooke | plate
Malakwang | spinach:150 peanut_butter:30 | sour greens with peanut | portion
`);
L('Morocco', 'Moroccan', AF, `
Zaalouk | eggplant:200 tomato:80 garlic:3 olive_oil:15 cumin:1 | eggplant salad morocco | portion
Taktouka | red_pepper:120 tomato:100 olive_oil:12 garlic:3 | pepper tomato salad | portion
Rfissa | chicken_thigh:150 lentils:60 flour:60 butter:10 onion:30 | rfissa | plate
Seffa | couscous:180 butter:15 sugar:10 cinnamon:1 almonds:10 | sweet couscous | plate
Msemen | flour:70 semolina:15 butter:10 oil:8 | moroccan pancake | piece
Baghrir | semolina:50 flour:15 milk:60 butter:8 honey:15 | thousand hole pancakes | serving (2)
Bissara | fava:200 olive_oil:15 cumin:1 garlic:3 | fava bean soup | bowl
`);
L('Tunisia', 'Tunisian', AF, `
Lablabi | chickpeas:200 bread:40 egg:50 olive_oil:12 cumin:1 | chickpea soup tunisia | bowl
Kafteji | potato:80 zucchini:60 red_pepper:50 egg:50 oil:20 | fried vegetables with egg | plate
Fricassé | flour:60 oil:15 tuna:40 egg_boiled:25 olives:8 potato:30 | tunisian fried sandwich | sandwich
Mloukhia (Tunisian) | beef:120 olive_oil:20 spinach:50 | jute leaf stew | bowl
`);
L('Libya', 'Libyan', AF, `
Bazeen | flour:120 lamb:80 tomato_paste:20 potato:60 egg_boiled:30 | libyan barley dough | plate
Shorba Libya | lamb:70 pasta:40 chickpeas:30 tomato_paste:15 mint:2 | libyan soup | bowl
Usban | rice:60 lamb:60 liver:30 parsley:5 | libyan stuffed sausage | portion
`);
L('Sudan', 'Sudanese', AF, `
Kisra with mullah | sorghum:80 okra:60 beef:60 onion:20 oil:8 | kisra and stew | plate
Ful sudani | fava:200 oil:12 feta:20 cumin:1 | sudanese ful | bowl
Gurasa | flour:90 water:60 oil:5 | sudanese thick pancake | piece
Aseeda | flour:100 water:150 butter:10 | sudanese porridge | bowl
`);
L('Somalia', 'Somali', AF, `
Bariis iskukaris | rice:220 goat:100 onion:30 raisins:10 oil:12 | somali spiced rice | plate
Suqaar | beef:150 onion:30 green_pepper:30 oil:10 | somali beef cubes | portion
Sambusa (Somali) | flour:40 beef_mince:50 onion:15 oil:15 | somali samosa | serving (2)
Muufo | cornmeal:80 flour:20 water:60 | somali flatbread | piece
Xalwo | sugar:40 cornstarch:15 butter:15 cardamom:1 | somali halwa | portion
`);
L('Madagascar', 'Malagasy', AF, `
Romazava | beef:120 spinach:120 tomato:40 onion:20 water:200 | malagasy beef and greens | bowl
Ravitoto | pork_shoulder:100 spinach:150 coconut_milk:40 | cassava leaves with pork | bowl
Mofo gasy | rice_flour:60 sugar:10 milk:30 oil:8 | malagasy rice cakes | serving (3)
Koba | peanuts:30 rice_flour:30 banana:40 sugar:15 | malagasy peanut cake | slice
`);
L('Zimbabwe', 'Zimbabwean', AF, `
Sadza with nyama | cornmeal:110 water:220 beef:120 tomato:40 onion:20 | sadza and beef stew | plate
Muriwo unedovi | kale:150 peanut_butter:25 tomato:30 onion:15 | greens in peanut butter | portion
Dovi | peanut_butter:40 chicken_thigh:120 tomato:40 onion:20 | zimbabwe peanut stew | bowl
Mupunga unedovi | rice:200 peanut_butter:30 | rice with peanut butter | plate
`);
L('Zambia', 'Zambian', AF, `
Nshima with ifisashi | cornmeal:110 water:220 spinach:120 peanuts:25 | nshima and greens | plate
Kapenta with nshima | sardine:80 tomato:40 onion:20 oil:10 cornmeal:100 water:200 | kapenta | plate
Chikanda | peanuts:40 chili:2 | african polony | slice
`);
L('Mali', 'Malian', AF, `
Tiguadege na | peanut_butter:40 beef:100 tomato:40 onion:20 rice:200 | malian peanut stew | plate
Fakoye | goat:120 okra:40 onion:20 oil:10 | jute mallow lamb | bowl
Fonio salad | fonio:60 tomato:40 cucumber:40 onion:15 oil:8 lemon:5 | fonio grain salad | bowl
`);
L('Rwanda', 'Rwandan', AF, `
Isombe | spinach:150 peanut_butter:25 palm_oil:12 eggplant:40 | cassava leaves rwanda | bowl
Igisafuria | chicken_thigh:120 green_plantain:100 tomato:40 onion:20 | rwandan pot stew | bowl
Brochettes (Rwanda) | goat:150 onion:20 | goat skewers | serving (3)
`);
L('India', 'Indian', AS, `
Poha | rice:120 peanuts:15 onion:20 oil:8 turmeric:1 | flattened rice | plate
Upma | semolina:60 onion:20 oil:10 peas:20 | rava upma | bowl
Aloo paratha | flour:80 potato:80 butter:10 | potato stuffed flatbread | paratha
Paneer paratha | flour:80 paneer:50 butter:10 | paneer stuffed flatbread | paratha
Rajma chawal | kidney:180 tomato:50 onion:20 oil:10 rice:180 | rajma rice | plate
Kadhi chawal | yogurt:150 chickpea_flour:20 oil:8 rice:180 | kadhi rice | plate
Pav bhaji | potato:100 cauliflower:40 peas:30 tomato:50 butter:15 roll:80 | pav bhaji | plate
Vada pav | potato:100 chickpea_flour:25 oil:15 roll:60 | vada pav | serving
Bhindi masala | okra:180 onion:30 tomato:40 oil:12 | okra masala | portion
Baingan bharta | eggplant:250 onion:30 tomato:50 oil:12 | smoked eggplant mash | portion
Malai kofta | paneer:60 potato:50 cream:40 tomato:60 cashews:10 | malai kofta | portion
Egg curry (Indian) | egg_boiled:100 onion:40 tomato:60 oil:12 curry:3 | anda curry | portion
Fish curry (Kerala) | fish:160 coconut_milk:80 tamarind:5 curry:3 oil:8 | kerala fish curry | bowl
Uttapam | rice:80 lentils:30 onion:20 tomato:20 oil:8 | onion uttapam | piece
Pongal | rice:80 lentils:40 ghee:10 black_pepper:1 | ven pongal | bowl
Khichdi | rice:70 lentils:50 ghee:8 turmeric:1 | moong dal khichdi | bowl
Kheer | rice:40 milk:200 sugar:20 cardamom:1 almonds:5 | rice kheer | bowl
Gajar halwa | carrots:150 milk:100 sugar:25 ghee:10 | carrot halwa | portion
Besan ladoo | chickpea_flour:30 ghee:15 sugar:20 | besan laddu | serving (2)
Dhokla | chickpea_flour:60 yogurt:30 oil:5 | khaman dhokla | serving (4 pieces)
Masala chai | black_tea:120 milk:120 sugar:10 cardamom:1 ginger:2 | indian tea | cup
`);
L('Pakistan', 'Pakistani', AS, `
Aloo keema | beef_mince:110 potato:100 onion:30 tomato:40 oil:12 | mince and potato | portion
Daal chawal | lentils:180 rice:180 oil:10 onion:15 | lentils and rice | plate
Halwa puri | flour:80 oil:25 semolina:30 sugar:20 chickpeas:80 | halwa poori breakfast | plate
Chapli kebab | beef_mince:120 onion:20 tomato:20 oil:15 | peshawari kebab | serving (2)
Saag with makki roti | spinach:200 butter:15 cornmeal:80 | sarson ka saag | plate
`);
L('Bangladesh', 'Bangladeshi', AS, `
Bhuna khichuri | rice:80 lentils:50 beef:80 oil:12 | beef khichuri | plate
Shorshe ilish | fish:150 mustard:15 oil:12 | hilsa in mustard | portion
Aloo bhorta | potato:200 onion:15 oil:8 chili:3 | mashed potato bangladeshi | portion
Begun bhaja | eggplant:150 oil:20 turmeric:1 | fried eggplant | portion
Pitha (Bangladeshi) | rice_flour:60 coconut_meat:20 sugar:15 | rice cake pitha | serving (2)
`);
L('Sri Lanka', 'Sri Lankan', AS, `
Pol sambol | coconut_meat:60 onion:15 chili:3 lime:5 | coconut relish | portion
Parippu | red_lentils:150 coconut_milk:50 onion:15 turmeric:1 | sri lankan dhal | bowl
String hoppers with curry | rice_flour:80 water:60 chicken_thigh:100 coconut_milk:40 | idiyappam | plate
Wattalappam | coconut_milk:80 egg:30 sugar:25 | coconut custard | portion
`);
L('Nepal', 'Nepali', AS, `
Sel roti | rice_flour:60 sugar:15 oil:15 | nepali rice doughnut | piece
Aloo tama | potato:100 bamboo:60 black_eyed_alt:0 kidney:50 | potato bamboo shoot curry | bowl
Gundruk soup | spinach:80 tomato:30 onion:15 water:200 | fermented greens soup | bowl
Chatamari | rice_flour:60 egg:30 chicken_mince:40 | nepali rice crepe | piece
`);
L('China', 'Chinese', AS, `
Tomato and egg stir fry | tomato:200 egg:100 oil:12 sugar:5 | fanqie chao dan | plate
Congee with century egg | rice:60 water:300 egg:40 | pidan shourou zhou | bowl
Mapo eggplant | eggplant:200 pork_mince:40 oil:15 soy:10 | yu xiang qiezi | plate
Dan dan noodles | egg_noodles:180 pork_mince:50 peanut_butter:10 soy:10 chili:3 | dan dan mian | bowl
Scallion pancake | flour:70 oil:15 onion:15 | cong you bing | pancake
Steamed fish with ginger | fish:170 ginger:5 soy:10 oil:8 onion:10 | qing zheng yu | plate
Dry fried green beans | green_beans:180 pork_mince:30 oil:15 garlic:3 | gan bian si ji dou | plate
Hot and sour soup | tofu:60 mushrooms:30 egg:25 vinegar:10 soy:8 stock:250 | suan la tang | bowl
Zhajiang noodles | egg_noodles:180 pork_mince:70 soy:15 cucumber:30 | fried sauce noodles | bowl
Lanzhou beef noodle soup | egg_noodles:180 beef:70 stock:300 | lamian | bowl
Rou jia mo | flour:80 pork_belly:70 | chinese hamburger | piece
Jianbing | flour:50 egg:50 oil:8 hoisin:10 | chinese crepe | piece
Tangyuan | sticky_rice:60 sesame:10 sugar:15 | sweet rice balls | bowl
Egg tart (Chinese) | puff_pastry:30 egg:20 milk:20 sugar:10 | dan tat | tart
`);
L('Japan', 'Japanese', AS, `
Oyakodon | chicken_thigh:100 egg:60 onion:30 soy:10 rice_short:200 | chicken egg rice bowl | bowl
Gyudon | beef:100 onion:40 soy:12 sugar:5 rice_short:200 | beef rice bowl | bowl
Katsu curry | pork_loin:120 breadcrumbs:20 oil:15 curry:8 rice_short:200 | japanese curry with cutlet | plate
Omurice | rice_short:180 chicken_thigh:50 ketchup:20 egg:80 | omelette rice | plate
Tamagoyaki | egg:100 sugar:5 soy:3 oil:3 | rolled omelette | serving
Nikujaga | beef:80 potato:150 carrots:40 onion:30 soy:12 sugar:8 | meat and potato stew | bowl
Okonomiyaki | flour:50 cabbage:100 egg:50 pork_belly:30 mayo:10 | japanese savory pancake | pancake
Onigiri with salmon | rice_short:120 salmon:25 laver:2 | rice ball salmon | serving (1)
Zaru soba | soba:200 soy:15 | cold soba | plate
Chawanmushi | egg:60 stock:120 shrimp:20 | savory egg custard | cup
Dorayaki | flour:40 egg:20 sugar:15 kidney:40 | red bean pancake | piece
`);
L('South Korea', 'Korean', AS, `
Kimchi fried rice | rice:220 kimchi:60 pork_belly:30 egg_fried:50 oil:8 | kimchi bokkeumbap | plate
Japchae | rice_noodles:120 beef:50 spinach:40 carrots:20 soy:12 sesame_oil:8 | glass noodles stir fry | plate
Doenjang jjigae | tofu:80 zucchini:50 potato:40 miso:20 water:250 | soybean paste stew | bowl
Gimbap | rice_short:180 laver:3 egg:30 carrots:20 spinach:20 ham_slice:20 | kimbap | roll
Dakgalbi | chicken_thigh:150 cabbage:60 sweet_potato:50 chili_powder:4 | spicy stir fried chicken | plate
Kimchi pancake | flour:50 kimchi:80 oil:12 | kimchijeon | pancake
Gyeran-jjim | egg:100 water:60 | steamed egg | bowl
Sundubu jjigae | tofu:150 egg:50 shrimp:30 chili_powder:5 water:200 | soft tofu stew | bowl
Hotteok | flour:50 brown_sugar:15 peanuts:5 oil:8 | sweet korean pancake | piece
`);
L('Thailand', 'Thai', AS, `
Pad krapow with egg | chicken_mince:120 basil:5 oil:10 soy:8 rice:200 egg_fried:50 | holy basil stir fry | plate
Khao man gai | chicken_breast:130 rice:200 ginger:3 | thai chicken rice | plate
Khao pad | rice:220 egg:40 onion:20 fish_sauce:8 oil:10 | thai fried rice | plate
Pad see ew | rice_noodles:200 chicken_breast:80 broccoli:60 soy:15 egg:30 oil:10 | pad siew | plate
Larb gai | chicken_mince:130 lime:10 fish_sauce:8 mint:3 onion:15 | thai minced chicken salad | portion
Tom kha gai | chicken_breast:100 coconut_milk:120 mushrooms:30 lime:5 | coconut chicken soup | bowl
Khao soi | egg_noodles:150 chicken_thigh:100 coconut_milk:100 curry:6 | northern curry noodles | bowl
Mango sticky rice | sticky_rice:120 mango:120 coconut_milk:40 sugar:10 | khao niao mamuang | plate
Thai iced tea | black_tea:200 condensed:30 milk:30 | cha yen | glass
`);
L('Vietnam', 'Vietnamese', AS, `
Com tam | rice:200 pork_loin:100 egg_fried:50 fish_sauce:8 | broken rice with pork | plate
Bun bo Hue | rice_noodles:180 beef:80 stock:300 lemongrass:5 | hue beef noodle soup | bowl
Bun thit nuong | rice_noodles:150 pork_loin:100 lettuce:30 peanuts:10 fish_sauce:10 | grilled pork vermicelli | bowl
Goi cuon | rice_noodles:40 shrimp:40 pork_loin:30 lettuce:20 | fresh spring rolls | serving (2)
Ca kho to | fish:160 fish_sauce:10 sugar:8 | caramelised fish clay pot | portion
Banh xeo | rice_flour:50 coconut_milk:30 shrimp:40 pork_belly:30 bean_sprouts:40 oil:12 | vietnamese crepe | piece
Che ba mau | kidney:50 coconut_milk:40 sugar:20 tapioca:10 | three color dessert | glass
Ca phe sua da | coffee:100 condensed:25 | vietnamese iced coffee | glass
`);
L('Philippines', 'Filipino', AS, `
Tapsilog | beef:100 rice:200 egg_fried:50 garlic:3 | tapa garlic rice egg | plate
Longsilog | sausage:100 rice:200 egg_fried:50 | longganisa rice egg | plate
Bistek tagalog | beef:150 onion:40 soy:15 lemon:10 | filipino beef steak | portion
Pancit canton | egg_noodles:180 chicken_breast:60 cabbage:40 carrots:20 soy:12 | stir fried noodles | plate
Arroz caldo | rice:60 chicken_thigh:80 ginger:5 stock:250 | chicken rice porridge | bowl
Ginataang kalabasa | pumpkin:150 green_beans:50 shrimp:50 coconut_milk:80 | squash in coconut milk | bowl
Turon | banana:80 flour:15 brown_sugar:12 oil:12 | banana spring roll | serving (2)
Leche flan | egg:40 condensed:50 milk:30 sugar:10 | filipino flan | slice
Ube halaya | taro:100 condensed:40 butter:8 | purple yam jam | portion
Champorado | sticky_rice:60 cocoa_powder:10 sugar:20 milk:50 | chocolate rice porridge | bowl
`);
L('Indonesia', 'Indonesian', AS, `
Nasi uduk | rice:200 coconut_milk:40 egg_fried:50 peanuts:15 | coconut rice indonesia | plate
Bakso | beef_mince:100 rice_noodles:80 stock:250 | meatball soup | bowl
Soto ayam | chicken_breast:90 rice_noodles:60 egg_boiled:30 turmeric:1 stock:250 | chicken turmeric soup | bowl
Tempeh goreng | tempeh:120 oil:15 | fried tempeh | portion
Tahu telur | tofu:100 egg:60 oil:15 peanut_butter:15 soy:10 | tofu omelette | plate
Pisang goreng | banana:120 flour:25 oil:15 | fried banana | serving (2)
Martabak manis | flour:60 sugar:15 butter:15 dark_choc:15 peanuts:10 | sweet thick pancake | slice (2)
`);
L('Malaysia', 'Malaysian', AS, `
Roti canai with dhal | flour:80 ghee:15 lentils:100 | roti canai | plate
Mee goreng mamak | egg_noodles:180 tofu:40 egg:30 ketchup:15 soy:10 oil:12 | mamak fried noodles | plate
Nasi kandar | rice:200 chicken_thigh:100 curry:5 egg_boiled:30 | penang rice and curry | plate
Char kway teow (Malaysian) | rice_noodles:200 shrimp:50 egg:30 bean_sprouts:30 soy:10 oil:15 | fried flat noodles | plate
Kuih lapis | rice_flour:30 coconut_milk:40 sugar:20 tapioca:10 | layer cake | serving (2)
Teh tarik | black_tea:180 condensed:30 | pulled tea | cup
`);
L('Singapore', 'Singaporean', AS, `
Kaya toast with soft-boiled eggs | bread:60 butter:10 jam:20 egg_boiled:100 | kaya toast set | serving
Bak kut teh | ribs:150 garlic:5 stock:300 rice:150 | pork rib soup | bowl
Carrot cake (Singapore) | rice_flour:80 egg:40 oil:12 soy:5 | chai tow kway | plate
Fish soup bee hoon | fish:120 rice_noodles:100 stock:300 | fish noodle soup | bowl
`);
L('Iran', 'Iranian', AS, `
Ash reshteh | pasta:50 kidney:40 chickpeas:40 lentils:30 spinach:60 yogurt:20 | herb noodle soup | bowl
Kashk-e bademjan | eggplant:200 yogurt:40 onion:20 oil:15 walnuts:10 | eggplant dip | portion
Zereshk polo ba morgh | rice:200 chicken_thigh:130 raisins:15 saffron:0.1 butter:8 | barberry rice with chicken | plate
Kuku sabzi | egg:100 spinach:60 parsley:10 walnuts:10 oil:10 | herb frittata | slice
Sholeh zard | rice:50 sugar:30 saffron:0.1 almonds:5 water:150 | saffron rice pudding | bowl
`);
L('Türkiye', 'Turkish', AS, `
Menemen | egg:100 tomato:100 green_pepper:40 olive_oil:10 | turkish scrambled eggs | plate
Mercimek çorbası | red_lentils:80 onion:20 carrots:30 butter:8 water:250 | turkish lentil soup | bowl
Karnıyarık | eggplant:200 beef_mince:70 tomato:50 onion:20 oil:15 | stuffed eggplant | portion
Kuru fasulye with rice | kidney:180 tomato_paste:15 onion:20 oil:10 rice:150 | turkish beans and rice | plate
Simit | flour:80 sesame:10 molasses:8 | turkish sesame ring | piece
Sütlaç | rice:30 milk:180 sugar:20 | turkish rice pudding | bowl
Çılbır | egg_poached:100 yogurt:100 butter:10 chili_powder:1 | poached eggs in yogurt | plate
Lahmacun | flour:70 beef_mince:50 tomato:30 onion:15 | turkish flatbread with mince | piece
`);
L('Lebanon', 'Lebanese', AS, `
Manakish za'atar | flour:80 olive_oil:15 sesame:5 oregano:3 | zaatar flatbread | piece
Fatteh with chickpeas | pita:50 chickpeas:120 yogurt:100 tahini:10 olive_oil:5 | lebanese fatteh | bowl
Mujadara | lentils:150 rice:100 onion:50 olive_oil:15 | lentils and rice with onions | plate
Kibbeh | bulgur:50 beef_mince:70 onion:20 oil:15 | fried kibbeh | serving (3)
Halloumi and tomato | halloumi:80 tomato:60 olive_oil:5 | grilled halloumi | plate
Mouhalabieh | milk:150 sugar:15 cornstarch:12 pistachio:5 | milk pudding | cup
`);
L('Israel', 'Israeli', AS, `
Sabich | pita:70 eggplant:80 egg_boiled:50 tahini:15 tomato:30 | sabich pita | sandwich
Israeli salad | tomato:100 cucumber:100 onion:15 olive_oil:10 lemon:5 | chopped salad | bowl
Jachnun | flour:80 butter:25 sugar:5 | yemeni rolled pastry | piece
Malabi | milk:150 sugar:15 cornstarch:12 coconut_meat:5 | rose milk pudding | cup
`);
L('Saudi Arabia', 'Saudi', AS, `
Mutabbaq | flour:60 beef_mince:50 egg:30 onion:15 oil:15 | stuffed pan bread | piece
Jareesh | bulgur:80 chicken_meat:60 yogurt:40 onion:15 butter:8 | crushed wheat porridge | bowl
Saleeg | rice:200 milk:100 chicken_meat:100 butter:10 | creamy rice with chicken | plate
Luqaimat | flour:40 oil:15 dates:20 sugar:10 | sweet dumplings with date syrup | serving (5)
`);
L('Iraq', 'Iraqi', AS, `
Tashreeb | bread:60 chickpeas:60 chicken_meat:80 stock:200 | bread soaked in broth | bowl
Masgouf | fish:200 tomato:40 onion:20 | grilled carp | portion
Kahi with geymar | flour:60 butter:20 cream:30 honey:15 | iraqi pastry with cream | serving
Timman bagilla | rice:200 fava:60 dill:5 lamb:80 | rice with fava beans and dill | plate
`);
L('Afghanistan', 'Afghan', AS, `
Bolani | flour:70 potato:60 onion:10 oil:15 | stuffed flatbread | piece
Shorwa | lamb:90 potato:80 chickpeas:30 tomato:30 water:250 | afghan soup | bowl
Firni | milk:150 sugar:15 cornstarch:10 pistachio:5 cardamom:1 | afghan milk pudding | cup
`);
L('Uzbekistan', 'Uzbek', AS, `
Lagman | egg_noodles:180 beef:80 red_pepper:40 tomato:40 onion:20 | uzbek noodles | bowl
Shashlik (Uzbek) | lamb:160 onion:30 | lamb skewers | serving (2)
Shurpa | lamb:90 potato:80 carrots:40 tomato:30 water:250 | uzbek lamb soup | bowl
`);
L('Kazakhstan', 'Kazakh', AS, `
Baursak | flour:60 oil:15 milk:20 sugar:5 | fried dough kazakh | serving (4)
Kuyrdak | lamb:120 liver:40 potato:80 onion:30 oil:10 | fried offal and meat | plate
Kazakh pilaf | rice:180 lamb:90 carrots:50 onion:30 oil:15 | palau | plate
`);
L('Mongolia', 'Mongolian', AS, `
Khuushuur | flour:60 lamb_mince:60 onion:15 oil:20 | fried meat pastry | serving (2)
Tsuivan | egg_noodles:180 beef:80 cabbage:40 carrots:30 oil:10 | mongolian fried noodles | plate
Suutei tsai | green_tea:150 milk:100 salt:1 | mongolian milk tea | cup
`);
L('Myanmar', 'Burmese', AS, `
Tea leaf salad | cabbage:80 tomato:40 peanuts:20 sesame:5 green_tea:5 oil:8 lime:5 | lahpet thoke | bowl
Shan noodles | rice_noodles:180 chicken_mince:70 tomato:40 peanuts:10 | shan khao swe | bowl
Burmese chicken curry | chicken_thigh:150 onion:40 tomato:30 oil:15 turmeric:1 | kyet thar hin | portion
`);
L('Cambodia', 'Cambodian', AS, `
Bai sach chrouk | pork_loin:110 rice:200 cucumber:30 | pork and rice | plate
Kuy teav | rice_noodles:180 pork_loin:60 shrimp:30 stock:300 | phnom penh noodle soup | bowl
Nom banh chok | rice_noodles:180 fish:60 coconut_milk:40 cucumber:30 | khmer noodles | bowl
`);
L('Laos', 'Lao', AS, `
Khao piak sen | rice_noodles:180 chicken_meat:80 stock:300 | lao chicken noodle soup | bowl
Or lam | beef:80 eggplant:60 green_beans:40 lemongrass:3 water:200 | lao stew | bowl
Mok pa | fish:150 coconut_milk:30 lemongrass:3 | steamed fish in banana leaf | portion
`);
L('Taiwan', 'Taiwanese', AS, `
Lu rou fan | pork_belly:80 soy:12 sugar:5 rice:200 | braised pork rice | bowl
Taiwanese beef noodle soup | egg_noodles:180 shank:100 soy:15 stock:300 | niu rou mian | bowl
Scallion egg pancake | flour:50 egg:50 onion:10 oil:10 | dan bing | piece
Bubble milk tea | black_tea:200 milk:60 sugar:20 tapioca:30 | boba tea | glass
`);
L('Hong Kong', 'Hong Kong', TE, `
Hong Kong milk tea | black_tea:200 evaporated:40 sugar:10 | silk stocking tea | cup
Pineapple bun with butter | flour:60 sugar:15 butter:15 egg:10 | bolo bao | bun
Macaroni soup with ham | pasta:100 ham_slice:40 egg_fried:50 stock:250 | hk breakfast macaroni | bowl
`);
L('United Kingdom', 'British', EUR, `
Bubble and squeak | potato:150 cabbage_cooked:80 butter:10 | fried leftover veg | portion
Toad in the hole | sausage:120 flour:30 egg:25 milk:60 oil:8 | sausages in batter | portion
Cottage pie | beef_mince:120 carrots:30 onion:20 gravy:50 mash:180 | beef and mash pie | portion
Ploughman's lunch | bread:60 cheddar:50 pickles:20 apple:60 ham_slice:30 | ploughmans | plate
Jacket potato with cheese | potato_baked:250 cheddar:40 butter:8 | baked potato cheese | potato
Cheese and onion pasty | puff_pastry:80 cheddar:40 onion:20 potato:30 | cheese pasty | pasty
Sausage roll | puff_pastry:50 sausage:50 | sausage roll | roll
Scotch egg | egg_boiled:50 sausage:50 breadcrumbs:15 oil:10 | scotch egg | egg
Crumpets with butter | flour:50 butter:10 | crumpets | serving (2)
Welsh rarebit | bread:60 cheddar:45 milk:15 mustard:3 worcestershire:2 | cheese on toast welsh | serving
Kedgeree | rice:180 haddock:80 egg_boiled:50 curry:2 butter:10 | kedgeree | plate
Spotted dick with custard | flour:40 butter:15 sugar:15 raisins:20 milk:80 egg:10 | spotted dick | portion
Victoria sponge | flour:35 sugar:30 butter:25 egg:20 jam:15 cream:15 | victoria sandwich | slice
Treacle tart | pie_crust:40 molasses:30 breadcrumbs:15 lemon:3 | treacle tart | slice
`);
L('Ireland', 'Irish', EUR, `
Colcannon | potato:200 cabbage_cooked:60 butter:15 milk:30 | irish mash with cabbage | portion
Boxty | potato:150 flour:25 milk:30 butter:10 | irish potato pancake | serving (2)
Coddle | sausage:100 bacon:30 potato:120 onion:30 water:150 | dublin coddle | bowl
Soda bread with butter | flour:60 buttermilk:40 butter:10 | irish soda bread | slice (2)
Barmbrack | flour:40 raisins:20 sugar:12 egg:10 black_tea:20 | tea brack | slice
`);
L('France', 'French', EUR, `
Croque monsieur | bread:70 ham_slice:40 swiss:30 milk:30 butter:8 | ham cheese toastie french | sandwich
Croque madame | bread:70 ham_slice:40 swiss:30 milk:30 butter:8 egg_fried:50 | croque with egg | sandwich
Quiche lorraine | pie_crust:50 egg:40 cream:40 bacon:25 swiss:15 | quiche | slice
Ratatouille | eggplant:80 zucchini:80 red_pepper:60 tomato:80 olive_oil:15 | ratatouille | portion
Soupe à l'oignon | onion:150 butter:10 stock:250 bread:30 swiss:30 | french onion soup | bowl
Gratin dauphinois | potato:200 cream:50 milk:30 garlic:3 | potato gratin | portion
Salade niçoise | tuna:80 egg_boiled:50 green_beans:50 potato:60 olives:15 tomato:50 olive_oil:10 | nicoise salad | bowl
Hachis parmentier | beef_mince:110 mash:180 swiss:15 | french cottage pie | portion
Pain perdu | bread:70 egg:50 milk:50 sugar:10 butter:10 | french toast | serving
Clafoutis | cherries:100 egg:30 milk:60 flour:15 sugar:15 | cherry clafoutis | portion
Madeleines | flour:25 butter:20 sugar:20 egg:15 | madeleine cakes | serving (3)
Pain au chocolat | croissant:60 dark_choc:10 | chocolate croissant | pastry
Tarte tatin | puff_pastry:40 apple:100 sugar:20 butter:12 | upside down apple tart | slice
`);
L('Germany', 'German', EUR, `
Käsespätzle | flour:80 egg:40 swiss:50 onion:30 butter:10 | cheese spaetzle | plate
Kartoffelsalat | potato:200 onion:20 vinegar:10 oil:10 | german potato salad | portion
Frikadellen | beef_mince:70 pork_mince:50 breadcrumbs:15 egg:15 onion:15 oil:10 | german meat patties | serving (2)
Rouladen | beef:150 bacon:15 pickles:15 onion:15 mustard:5 gravy:50 | beef rolls | portion
Kartoffelpuffer with applesauce | potato:150 egg:20 flour:10 oil:20 apple:80 | potato pancakes | serving (3)
Leberkäse roll | pork_mince:100 roll:60 mustard:5 | leberkaese semmel | sandwich
Linsensuppe | lentils:150 potato:60 carrots:30 sausage:40 water:200 | german lentil soup | bowl
Bienenstich | flour:40 sugar:20 butter:15 milk:40 almonds:10 honey:5 | bee sting cake | slice
Apfelstrudel | phyllo:30 apple:100 sugar:15 raisins:10 butter:10 breadcrumbs:5 | apple strudel | slice
Pfannkuchen | flour:40 milk:80 egg:40 butter:8 | german pancakes | pancake
`);
L('Italy', 'Italian', EUR, `
Pasta e fagioli | pasta:60 kidney:100 tomato_canned:80 olive_oil:10 stock:150 | pasta and beans | bowl
Cacio e pepe | pasta:220 parmesan:30 black_pepper:2 butter:5 | cheese and pepper pasta | plate
Pasta aglio e olio | pasta:220 olive_oil:20 garlic:6 chili:2 | garlic oil spaghetti | plate
Penne arrabbiata | pasta:220 tomato_canned:120 olive_oil:10 chili:3 garlic:3 | spicy penne | plate
Gnocchi with tomato sauce | gnocchi:200 marinara:100 parmesan:10 | gnocchi pomodoro | plate
Eggplant parmigiana | eggplant:200 marinara:100 mozzarella:50 parmesan:15 olive_oil:15 | melanzane alla parmigiana | portion
Chicken cacciatore | chicken_thigh:160 tomato_canned:100 red_pepper:40 onion:30 olive_oil:10 | hunters chicken | portion
Saltimbocca | veal:130 ham_slice:20 sage_alt:0 butter:10 | | portion
Arancini | rice_short:100 mozzarella:20 breadcrumbs:15 oil:15 | fried rice balls | serving (2)
Bruschetta | baguette:60 tomato:80 olive_oil:10 basil:3 garlic:2 | tomato bruschetta | serving (2)
Panzanella | bread:60 tomato:120 cucumber:50 onion:15 olive_oil:15 | bread salad | bowl
Frittata | egg:150 potato:50 onion:20 parmesan:10 olive_oil:8 | italian omelette | slice
Affogato | ice_cream:80 coffee:40 | ice cream with espresso | cup
Cannoli | flour:30 oil:10 ricotta:50 sugar:15 dark_choc:5 | sicilian cannoli | serving (2)
Zeppole | flour:40 egg:20 oil:15 sugar:10 | italian doughnuts | serving (3)
`);
L('Spain', 'Spanish', EUR, `
Patatas bravas | potato:200 oil:20 tomato:40 paprika:1 | spicy potatoes | portion
Croquetas de jamón | ham:30 milk:60 flour:20 butter:10 breadcrumbs:15 oil:12 | ham croquettes | serving (4)
Pisto | zucchini:100 red_pepper:60 tomato:100 onion:30 olive_oil:15 | spanish ratatouille | portion
Lentejas | lentils:180 chorizo:30 carrots:30 potato:50 | spanish lentil stew | bowl
Pan con tomate | baguette:60 tomato:50 olive_oil:10 | tomato bread | serving (2)
Salmorejo | tomato:250 bread:40 olive_oil:20 egg_boiled:20 ham:10 | cold tomato soup | bowl
Pollo al ajillo | chicken_thigh:180 garlic:8 olive_oil:15 | garlic chicken | portion
Arroz con leche (Spanish) | rice:50 milk:180 sugar:18 cinnamon:1 lemon:2 | spanish rice pudding | bowl
Torrijas | bread:60 milk:60 egg:30 sugar:15 oil:15 cinnamon:1 | spanish french toast | serving (2)
`);
L('Portugal', 'Portuguese', EUR, `
Bacalhau à Brás | salt_cod:100 potato:100 egg:50 onion:30 olive_oil:15 olives:10 | cod with eggs and potatoes | plate
Caldo verde | potato:150 kale:60 chorizo:20 olive_oil:10 water:200 | kale potato soup | bowl
Bifana | pork_loin:100 roll:70 garlic:3 | pork sandwich portugal | sandwich
Arroz de pato | rice:180 duck_meat:100 chorizo:20 | duck rice | plate
Bolo de arroz | flour:20 rice_flour:20 sugar:20 butter:12 egg:15 | rice muffin portugal | cake
`);
L('Greece', 'Greek', EUR, `
Spanakopita | phyllo:50 spinach:80 feta:40 egg:15 olive_oil:10 | spinach pie | slice
Gemista | tomato:200 rice:60 onion:20 olive_oil:15 | stuffed tomatoes and peppers | serving (2)
Fasolakia | green_beans:200 tomato_canned:80 potato:60 olive_oil:15 | greek green beans | portion
Briam | potato:100 zucchini:100 eggplant:60 tomato:60 olive_oil:20 | greek roasted vegetables | portion
Gigantes plaki | fava:200 tomato_canned:80 olive_oil:15 | baked giant beans | portion
Kolokithokeftedes | zucchini:150 feta:30 flour:20 egg:15 oil:15 | zucchini fritters | serving (3)
Loukoumades | flour:40 oil:15 honey:20 cinnamon:1 | greek honey doughnuts | serving (5)
Galaktoboureko | phyllo:30 semolina:20 milk:80 sugar:25 egg:15 butter:10 | custard pie | piece
Yogurt with honey and walnuts (Greek) | greek_yogurt_full:170 honey:15 walnuts:15 | yiaourti me meli | bowl
`);
L('Poland', 'Polish', EUR, `
Kotlet schabowy | pork_loin:150 breadcrumbs:20 egg:15 oil:15 | polish pork cutlet | portion
Placki ziemniaczane | potato:150 egg:20 flour:15 oil:20 | potato pancakes polish | serving (3)
Gołąbki | cabbage_cooked:120 beef_mince:70 rice:50 tomato_canned:60 | cabbage rolls | serving (2)
Żurek | sausage:50 egg_boiled:50 potato:60 rye_bread:20 water:250 | sour rye soup | bowl
Naleśniki with cheese | flour:40 milk:80 egg:30 cottage:60 sugar:8 | polish crepes | serving (2)
Pączki | flour:50 sugar:12 egg:10 oil:15 jam:15 | polish doughnut | doughnut
`);
L('Russia', 'Russian', EUR, `
Syrniki | cottage:120 flour:20 egg:20 sugar:10 oil:10 | cottage cheese pancakes | serving (3)
Olivier salad | potato:100 carrots:30 peas:30 egg_boiled:30 ham:30 mayo:30 pickles:15 | russian salad | portion
Kasha with butter | buckwheat:180 butter:10 | buckwheat porridge | bowl
Shchi | cabbage:150 potato:60 carrots:30 beef:60 water:250 | cabbage soup | bowl
Pelmeni | flour:60 pork_mince:40 beef_mince:40 sour_cream:20 | russian dumplings | serving (12)
Blini with sour cream | flour:40 milk:80 egg:20 butter:8 sour_cream:30 | russian pancakes | serving (3)
Medovik | flour:35 honey:20 sugar:15 butter:12 sour_cream:30 | honey cake | slice
`);
L('Ukraine', 'Ukrainian', EUR, `
Holubtsi | cabbage_cooked:120 pork_mince:70 rice:50 tomato_canned:60 | ukrainian cabbage rolls | serving (2)
Deruny | potato:150 egg:20 flour:15 oil:20 sour_cream:20 | ukrainian potato pancakes | serving (3)
Nalysnyky | flour:40 milk:80 egg:30 cottage:60 | ukrainian crepes | serving (2)
Kapusniak | sauerkraut:100 potato:60 carrots:30 pork_loin:50 water:250 | sauerkraut soup | bowl
`);
L('Hungary', 'Hungarian', EUR, `
Lángos | flour:80 oil:20 sour_cream:30 cheddar:20 garlic:2 | fried flatbread | piece
Lecsó | red_pepper:150 tomato:100 onion:30 sausage:40 oil:10 | pepper stew | portion
Túrós csusza | pasta:180 cottage:80 sour_cream:30 bacon:15 | pasta with cottage cheese | plate
Paprikás krumpli | potato:250 sausage:50 onion:30 paprika:3 oil:10 | paprika potatoes | bowl
Somlói galuska | sponge:60 dark_choc:15 cream:30 walnuts:10 raisins:10 | hungarian trifle | portion
`);
L('Netherlands', 'Dutch', EUR, `
Hutspot | potato:180 carrots:80 onion:40 butter:10 | dutch mash | portion
Erwtensoep | split_peas:100 sausage:40 carrots:30 potato:40 water:250 | dutch pea soup | bowl
Kroket | beef:40 flour:15 butter:10 milk:40 breadcrumbs:15 oil:12 | dutch croquette | piece
Poffertjes | flour:40 milk:50 egg:10 butter:10 icing_sugar:8 | mini pancakes | serving (10)
Hagelslag sandwich | bread:60 butter:8 dark_choc:20 | chocolate sprinkles bread | serving
`);
L('Belgium', 'Belgian', EUR, `
Carbonnade (alcohol-free) | beef:160 onion:60 brown_sugar:5 mustard:5 bread:20 stock:150 | belgian beef stew | bowl
Belgian waffle with strawberries | waffle:110 strawberries:60 whipped:20 icing_sugar:5 | brussels waffle | waffle
Speculoos | flour:20 brown_sugar:12 butter:8 cinnamon:1 | spice biscuits | serving (3)
`);
L('Sweden', 'Swedish', EUR, `
Pyttipanna | potato:180 beef:60 onion:30 egg_fried:50 oil:10 | swedish hash | plate
Kanelbulle | flour:45 butter:15 sugar:12 milk:20 cinnamon:1 | cinnamon bun swedish | bun
Ärtsoppa with pancakes | split_peas:100 pork_shoulder:40 water:250 pancake:60 jam:15 | pea soup thursday | meal
Raggmunk | potato:150 flour:20 egg:20 milk:40 bacon:20 oil:10 | potato pancakes with bacon | serving
Prinsesstårta | sponge:40 cream:40 milk:30 jam:10 sugar:15 | princess cake | slice
`);
L('Norway', 'Norwegian', EUR, `
Fiskesuppe | fish:120 salmon:40 carrots:30 cream:40 stock:200 | norwegian fish soup | bowl
Fårikål | lamb:160 cabbage:150 black_pepper:1 water:100 | lamb in cabbage | bowl
Lefse | potato:60 flour:30 butter:10 sugar:5 | norwegian potato flatbread | piece
Brunost on bread | bread:40 butter:5 cheddar:20 | brown cheese sandwich | serving
`);
L('Denmark', 'Danish', EUR, `
Smørrebrød with egg and shrimp | rye_bread:50 butter:5 egg_boiled:50 shrimp:40 mayo:10 | open sandwich | piece
Frikadeller | pork_mince:120 onion:20 egg:15 flour:10 oil:10 | danish meatballs | serving (3)
Æbleskiver | flour:40 milk:50 egg:15 butter:8 jam:15 | danish pancake balls | serving (5)
Danish pastry | puff_pastry:60 sugar:10 jam:10 | wienerbrod | pastry
`);
L('Finland', 'Finnish', EUR, `
Karjalanpiirakka | rye_bread:30 rice:50 milk:30 butter:5 egg_boiled:20 | karelian pie | serving (2)
Lohikeitto | salmon:120 potato:80 cream:40 dill:2 stock:150 | salmon soup | bowl
Mustikkapiirakka | flour:35 butter:15 sugar:15 blueberries:50 sour_cream:20 | blueberry pie finnish | slice
`);
L('Switzerland', 'Swiss', EUR, `
Rösti | potato:200 butter:15 | swiss potato cake | portion
Älplermagronen | pasta:150 potato:80 swiss:40 cream:30 onion:20 | alpine macaroni | plate
Zürcher Geschnetzeltes | veal:140 mushrooms:50 cream:50 onion:20 | zurich veal | portion
Bircher muesli | oats:50 apple:60 yogurt:100 milk:50 honey:8 | swiss muesli | bowl
`);
L('Austria', 'Austrian', EUR, `
Kaiserschmarrn | flour:50 milk:80 egg:50 sugar:10 butter:10 raisins:10 | shredded pancake | plate
Tafelspitz | beef:180 potato:150 carrots:40 stock:100 | boiled beef | plate
Germknödel | flour:60 sugar:10 jam:15 butter:15 | sweet dumpling | dumpling
Sachertorte | flour:25 dark_choc:30 butter:18 sugar:20 egg:20 jam:10 | sacher cake | slice
`);
L('Czechia', 'Czech', EUR, `
Svíčková | beef:150 carrots:40 cream:50 flour:60 | beef sirloin in cream sauce with dumplings | plate
Bramboráky | potato:150 flour:20 egg:20 oil:20 garlic:2 | czech potato pancakes | serving (2)
Kolache | flour:50 sugar:12 butter:10 cottage:30 | kolache | serving (2)
`);
L('Romania', 'Romanian', EUR, `
Mămăligă with cheese and sour cream | cornmeal:90 water:200 feta:40 sour_cream:30 | romanian polenta | plate
Ciorbă de perișoare | beef_mince:80 rice:20 carrots:30 potato:40 tomato:40 water:250 | meatball sour soup | bowl
Papanași | cottage:80 flour:30 egg:20 oil:15 sour_cream:20 jam:15 | romanian doughnuts | serving (2)
`);
L('Bulgaria', 'Bulgarian', EUR, `
Banitsa | phyllo:50 feta:40 egg:30 yogurt:20 butter:10 | cheese pastry | slice
Shopska salad | tomato:100 cucumber:80 red_pepper:40 feta:30 olive_oil:8 | shopska | bowl
Tarator | yogurt:150 cucumber:80 walnuts:10 dill:2 water:60 | cold cucumber soup | bowl
`);
L('Serbia', 'Serbian', EUR, `
Pljeskavica | beef_mince:100 pork_mince:50 onion:20 roll:60 | serbian burger | serving
Gibanica | phyllo:50 feta:40 egg:30 sour_cream:20 oil:10 | cheese pie | slice
Prebranac | kidney:200 onion:40 paprika:2 oil:15 | baked beans serbian | portion
`);
L('Croatia', 'Croatian', EUR, `
Pašticada | beef:160 prunes:15 tomato_paste:10 gnocchi:150 | dalmatian beef stew | plate
Štrukli | flour:50 cottage:60 egg:15 cream:20 | cheese dumplings | portion
Black risotto | rice_short:180 squid:100 olive_oil:10 onion:20 | crni rizot | plate
`);
L('Georgia', 'Georgian', AS, `
Lobio | kidney:200 onion:20 coriander:5 walnuts:10 | georgian bean stew | bowl
Pkhali | spinach:150 walnuts:25 garlic:3 | spinach walnut pate | portion
Chakapuli | lamb:150 green_beans:30 parsley:5 | lamb and tarragon stew | bowl
Badrijani nigvzit | eggplant:150 walnuts:30 oil:15 garlic:3 | eggplant walnut rolls | serving (3)
`);
L('Armenia', 'Armenian', AS, `
Ghapama | pumpkin:200 rice:60 dates:15 apricot_dried:15 butter:10 honey:10 | stuffed pumpkin | portion
Harissa (Armenian porridge) | bulgur:80 chicken_meat:80 butter:10 water:150 | wheat and chicken porridge | bowl
Gata | flour:40 butter:20 sugar:15 | armenian sweet bread | slice
`);
L('Azerbaijan', 'Azerbaijani', AS, `
Qutab | flour:60 spinach:40 lamb_mince:30 butter:8 | stuffed flatbread | serving (2)
Dushbara | flour:40 lamb_mince:40 stock:250 | dumpling soup | bowl
Shah plov | rice:150 lamb:80 apricot_dried:15 raisins:10 butter:15 flour_tortilla:30 | crown pilaf | plate
`);
L('Jamaica', 'Jamaican', NA, `
Callaloo and saltfish | spinach:120 salt_cod:70 onion:20 tomato:30 oil:8 | callaloo with saltfish | plate
Jamaican fried dumplings | flour:70 oil:15 water:30 | johnny cakes | serving (2)
Boiled dumplings and green banana | flour:60 water:30 green_plantain:150 | hard food | plate
Jamaican oxtail with rice and peas | oxtail:200 kidney:60 rice:180 coconut_milk:30 onion:20 | oxtail plate | plate
Jamaican fried chicken | chicken_fried:200 | jamaican fried chicken | portion
Jerk pork | pork_shoulder:180 chili:3 onion:15 | jerk pork | portion
Pepper pot soup | spinach:100 beef:60 yam:60 coconut_milk:40 water:200 | jamaican pepperpot | bowl
Red pea soup | kidney:120 beef:50 yam:50 flour:20 water:250 | jamaican red pea soup | bowl
Chicken foot soup | chicken_meat:60 pumpkin:60 yam:50 carrots:30 flour:20 water:250 | jamaican chicken soup | bowl
Mackerel rundown | mackerel:120 coconut_milk:80 onion:20 tomato:30 | run down | portion
Steamed fish with okra | fish:180 okra:60 carrots:30 onion:20 | jamaican steamed fish | portion
Curry shrimp (Jamaican) | shrimp:150 curry:5 coconut_milk:40 onion:20 oil:8 | jamaican curry shrimp | portion
Cabbage and saltfish | cabbage_cooked:150 salt_cod:60 onion:20 oil:8 | steamed cabbage saltfish | plate
Ackee and callaloo (vegan) | ackee:120 spinach:100 onion:20 oil:10 | vegan ackee | plate
Jamaican coco bread | flour:80 butter:15 coconut_milk:30 sugar:5 | coco bread | bread
Hardo bread toast | bread:70 butter:10 | hard dough bread toast | serving (2 slices)
Bulla cake | flour:60 molasses:25 brown_sugar:15 ginger:2 | bulla | piece
Gizzada | pie_crust:30 coconut_meat:30 brown_sugar:15 | pinch me round | tart
Grater cake | coconut_meat:40 sugar:30 | coconut drops | piece
Jamaican sweet potato pudding | sweet_potato:100 coconut_milk:50 brown_sugar:20 flour:10 raisins:10 | sweet potato pone | slice
Jamaican rum-free fruit cake | flour:30 raisins:25 prunes:15 brown_sugar:20 butter:15 egg:15 molasses:5 | black cake (alcohol-free) | slice
Cornmeal porridge (Jamaican) | cornmeal:50 coconut_milk:60 milk:120 condensed:20 cinnamon:1 | jamaican cornmeal porridge | bowl
Peanut porridge | peanuts:40 oats:20 milk:150 condensed:20 | jamaican peanut punch porridge | bowl
Hominy porridge | hominy:150 milk:120 condensed:20 cinnamon:1 | jamaican hominy corn porridge | bowl
Carrot juice (Jamaican) | carrots_raw:250 condensed:25 milk:50 | jamaican carrot juice | glass
Peanut punch (alcohol-free) | peanut_butter:30 milk:250 condensed:20 | jamaican peanut drink | glass
`);
L('Trinidad and Tobago', 'Trinidadian', NA, `
Pelau | rice:200 chicken_thigh:100 kidney:50 brown_sugar:5 coconut_milk:30 | trini pelau | plate
Buss up shut with curry chicken | flour:80 oil:15 chicken_thigh:120 curry:5 | paratha roti and curry | plate
Aloo pie | flour:50 potato:60 oil:15 | trini aloo pie | pie
Bake and saltfish | flour:70 oil:15 salt_cod:60 tomato:30 onion:15 | fry bake and saltfish | serving
Pholourie | chickpea_flour:20 flour:30 oil:15 | split pea fritters | serving (6)
Sweet bread (Trinidad) | flour:50 coconut_meat:20 sugar:15 butter:10 raisins:10 | coconut sweet bread | slice
`);
L('Barbados', 'Barbadian', NA, `
Pudding and souse | sweet_potato:150 pork_shoulder:80 cucumber:30 lime:5 | bajan pudding and souse | plate
Macaroni pie (Bajan) | pasta:150 cheddar:40 egg:20 milk:40 | bajan macaroni pie | slice
Fish cakes (Bajan) | salt_cod:40 flour:40 oil:15 onion:10 | bajan fishcakes | serving (4)
`);
L('Haiti', 'Haitian', NA, `
Diri ak djon djon | rice:200 mushrooms:30 kidney:40 oil:8 | black mushroom rice | plate
Pikliz with fried plantain | cabbage:60 carrots_raw:20 vinegar:10 plantain_fried:150 | pikliz and bannann peze | plate
Soup joumou | pumpkin:150 beef:60 potato:40 pasta:20 cabbage:30 water:200 | haitian squash soup | bowl
Legim | eggplant:100 cabbage:80 spinach:60 beef:60 oil:10 | haitian vegetable stew | bowl
`);
L('Dominican Republic', 'Dominican', NA, `
Mangú with los tres golpes | green_plantain:200 salami_alt:0 cheddar:40 egg_fried:50 onion:20 oil:8 | mangu breakfast | plate
Sancocho (Dominican) | chicken_thigh:80 pork_shoulder:40 yam:60 plantain:60 corn:40 water:250 | dominican stew | bowl
La bandera | rice:200 kidney:100 chicken_stewed:100 lettuce:20 | dominican flag plate | plate
Habichuelas con dulce | kidney:80 coconut_milk:80 sweet_potato:40 sugar:25 milk:60 | sweet cream of beans | bowl
`);
L('Cuba', 'Cuban', NA, `
Picadillo (Cuban) | beef_mince:120 tomato_canned:60 olives:10 raisins:10 onion:20 rice:180 | cuban picadillo | plate
Vaca frita | flank:130 onion:40 lime:10 oil:10 rice:150 | fried shredded beef | plate
Moros y cristianos | rice:180 black_beans:100 onion:15 oil:8 | black beans and rice cuban | plate
Cuban sandwich | baguette:90 pork_roast:60 ham_slice:30 swiss:25 pickles:15 mustard:5 | cubano | sandwich
Tostones | green_plantain:150 oil:15 | twice fried plantain | portion
`);
L('Puerto Rico', 'Puerto Rican', TE, `
Mofongo | green_plantain:200 pork_belly:30 garlic:5 oil:12 | plantain mash with pork | portion
Pastelón | ripe_plantain:150 beef_mince:80 cheddar:30 egg:15 | plantain lasagna | portion
Arroz con gandules | rice:200 kidney:60 pork_shoulder:30 olives:10 | rice with pigeon peas | plate
Tembleque | coconut_milk:100 sugar:20 cornstarch:12 cinnamon:1 | coconut pudding | portion
`);
L('Mexico', 'Mexican', NA, `
Chilaquiles | corn_tortilla:80 oil:15 salsa:80 egg_fried:50 sour_cream:20 cheddar:15 | chilaquiles | plate
Huevos rancheros | corn_tortilla:50 egg_fried:100 salsa:80 refried:60 | ranchero eggs | plate
Enchiladas verdes | corn_tortilla:90 chicken_meat:80 salsa:80 sour_cream:20 cheddar:20 | green enchiladas | serving (3)
Chiles rellenos | green_pepper:150 monterey:50 egg:30 flour:10 oil:15 tomato:60 | stuffed peppers mexican | serving (2)
Tamales de pollo | masa:100 chicken_meat:50 salsa:30 oil:10 | chicken tamales | serving (2)
Pozole rojo | hominy:150 pork_shoulder:90 chili_powder:3 cabbage:20 water:250 | red pozole | bowl
Sopa de fideo | pasta:50 tomato:80 onion:15 oil:8 stock:250 | mexican noodle soup | bowl
Molletes | baguette:80 refried:60 cheddar:30 salsa:20 | bean and cheese toast | serving (2)
Elote | corn:150 mayo:15 feta:15 chili_powder:1 lime:5 | mexican street corn | cob
Tostadas de tinga | taco_shell:30 chicken_meat:80 tomato:40 onion:20 sour_cream:15 | chicken tinga tostadas | serving (2)
Arroz con leche (Mexican) | rice:50 milk:180 sugar:18 cinnamon:1 condensed:15 | mexican rice pudding | bowl
Conchas | flour:50 sugar:15 butter:10 egg:10 | mexican sweet bread | bun
Agua de horchata | rice:30 milk:100 sugar:20 cinnamon:1 water:150 | horchata | glass
Agua de jamaica | roselle:10 sugar:25 water:250 | hibiscus agua fresca | glass
`);
L('Guatemala', 'Guatemalan', NA, `
Pepián | chicken_thigh:150 tomato:60 sesame:5 squash_alt:0 rice:150 | guatemalan stew | plate
Rellenitos | ripe_plantain:120 black_beans:40 sugar:10 oil:10 | sweet plantain stuffed with beans | serving (2)
Chuchitos | masa:80 chicken_meat:40 tomato:30 | guatemalan tamales | serving (2)
`);
L('Honduras', 'Honduran', NA, `
Baleada | flour_tortilla:70 refried:60 sour_cream:20 cheddar:20 | honduran baleada | piece
Plato típico | beef:100 rice:150 refried:60 plantain_fried:60 avocado:30 cheddar:20 | honduran typical plate | plate
Sopa de caracol | clams:100 coconut_milk:100 yam:50 green_plantain:50 water:150 | conch soup | bowl
`);
L('El Salvador', 'Salvadoran', NA, `
Pupusas de queso | masa:120 mozzarella:40 cabbage:40 | cheese pupusas | serving (2)
Pupusas revueltas | masa:120 pork_shoulder:30 refried:30 mozzarella:30 | mixed pupusas | serving (2)
Yuca frita con chicharrón | cassava:150 oil:15 pork_belly:40 cabbage:30 | fried yuca | plate
`);
L('Costa Rica', 'Costa Rican', NA, `
Gallo pinto | rice:150 black_beans:100 onion:15 oil:8 egg_fried:50 | costa rican rice and beans | plate
Casado | rice:150 black_beans:80 chicken_breast:100 plantain_fried:60 lettuce:30 tomato:30 | costa rican plate | plate
Olla de carne | beef:100 potato:60 yam:50 corn:40 carrots:30 water:250 | costa rican beef soup | bowl
`);
L('Panama', 'Panamanian', NA, `
Sancocho panameño | chicken_thigh:120 yam:100 corn:40 onion:20 water:250 | panama chicken soup | bowl
Carimañolas | cassava:100 beef_mince:40 oil:15 | yuca fritters | serving (2)
Arroz con pollo (Panama) | rice:200 chicken_thigh:100 peas:30 red_pepper:30 oil:8 | panama chicken rice | plate
`);
L('Nicaragua', 'Nicaraguan', NA, `
Vigorón | cassava:150 pork_belly:40 cabbage:60 tomato:20 vinegar:5 | yuca with pork crackling | plate
Nacatamal | masa:120 pork_shoulder:60 rice:20 potato:20 | nicaraguan tamale | tamal
Indio viejo | beef:100 cornmeal:40 tomato:40 onion:20 oil:8 | nicaraguan beef porridge | bowl
`);
L('Canada', 'Canadian', NA, `
Bannock | flour:70 butter:10 milk:30 | indigenous frybread | piece
Split pea soup (Québec) | split_peas:100 ham:40 carrots:30 onion:20 water:250 | soupe aux pois | bowl
Pouding chômeur | flour:35 sugar:15 butter:10 maple:30 milk:20 | poor man's pudding | portion
Beaver tail pastry | flour:60 oil:15 sugar:15 cinnamon:1 | fried dough pastry | piece
Maple glazed salmon | salmon:160 maple:15 soy:5 | maple salmon | portion
Montreal smoked meat sandwich | rye_bread:70 beef_brisket:110 mustard:8 | smoked meat on rye | sandwich
Ginger beef | flank:120 cornstarch:15 oil:15 sugar:12 ginger:5 rice:150 | calgary ginger beef | plate
Donair | pita:70 beef_mince:110 tomato:30 onion:15 condensed:20 | halifax donair | wrap
Saskatoon berry pie | pie_crust:50 blueberries:90 sugar:15 | saskatoon pie | slice
Bacon and maple pancakes | pancake:150 bacon:30 maple:25 | canadian breakfast pancakes | plate
Fish and brewis | salt_cod:80 bread:80 pork_belly:20 | newfoundland fish and brewis | plate
Tarte au sucre | pie_crust:45 brown_sugar:30 cream:20 | sugar pie | slice
`);
L('United States of America', 'American', NA, `
Biscuits and gravy | flour:60 butter:15 buttermilk:30 sausage:40 milk:80 | biscuits with sausage gravy | plate
Chicken and waffles | chicken_fried:150 waffle:100 maple:25 | chicken waffles | plate
Grits with butter | cornmeal:50 water:200 butter:10 | southern grits | bowl
Corned beef hash | beef_brisket:80 potato:120 onion:20 egg_fried:50 oil:8 | hash with egg | plate
Sloppy joe | beef_mince:110 ketchup:25 onion:15 burger_bun:60 | sloppy joe | sandwich
Philly cheesesteak | baguette:100 beef_sirloin:100 provolone:30 onion:30 green_pepper:20 oil:5 | cheesesteak | sandwich
Reuben sandwich | rye_bread:70 beef_brisket:80 sauerkraut:30 swiss:25 mayo:10 | reuben | sandwich
Patty melt | rye_bread:70 beef_patty:110 swiss:25 onion:30 butter:8 | patty melt | sandwich
Chicken pot pie (American) | chicken_meat:100 peas:30 carrots:30 pie_crust:60 milk:50 | pot pie | portion
Tuna noodle casserole | egg_noodles:150 tuna:70 peas:30 milk:60 cheddar:20 | tuna casserole | portion
Green bean casserole | green_beans:150 mushrooms:30 milk:40 onion:15 oil:8 | thanksgiving green beans | portion
Sweet potato casserole | sweet_potato:150 brown_sugar:15 butter:10 marshmallow:10 | sweet potato with marshmallows | portion
Cornbread | cornmeal:40 flour:20 milk:30 egg:12 butter:10 sugar:8 | southern cornbread | piece
Jambalaya | rice:200 chicken_thigh:70 sausage:50 shrimp:40 tomato_canned:60 | cajun jambalaya | plate
Gumbo | chicken_thigh:70 sausage:50 shrimp:40 okra:50 flour:10 oil:10 rice:150 | louisiana gumbo | bowl
Red beans and rice | kidney:150 sausage:50 rice:180 onion:20 celery:20 | new orleans red beans | plate
Shrimp and grits | shrimp:120 cornmeal:50 milk:100 cheddar:20 butter:10 bacon:10 | low country shrimp grits | bowl
Chicken and dumplings | chicken_meat:100 flour:50 milk:30 carrots:30 stock:200 | southern dumplings | bowl
Buffalo chicken wrap | flour_tortilla:70 chicken_fried:90 lettuce:20 blue_cheese:10 | buffalo wrap | wrap
Lobster roll | crab:100 mayo:15 roll:60 butter:8 celery_raw:10 | lobster roll | roll
Clam bake plate | clams:120 potato:100 corn:100 sausage:40 butter:10 | new england clambake | plate
Tex-Mex fajita bowl | flank:120 rice:150 red_pepper:40 onion:30 guacamole:30 salsa:30 | fajita bowl | bowl
Hawaiian loco moco | rice:200 beef_patty:110 egg_fried:50 gravy:60 | loco moco | plate
Spam musubi | rice_short:100 ham_slice:40 laver:2 soy:5 | musubi | piece
Navajo frybread taco | flour:70 oil:20 beef_mince:60 kidney:40 lettuce:20 cheddar:15 | indian taco | piece
Boston baked beans | baked_beans:200 molasses:10 bacon:10 | baked beans boston | portion
Whoopie pie | flour:35 cocoa_powder:5 sugar:20 butter:12 marshmallow:15 | whoopie pie | piece
S'mores | dark_choc:15 marshmallow:15 shortbread:20 | smores | serving
Funnel cake | flour:50 milk:40 egg:15 oil:20 icing_sugar:10 | funnel cake | piece
Rice Krispie-style treat | marshmallow:20 butter:5 granola:15 | marshmallow cereal bar | bar
Apple cider donut | flour:45 sugar:18 oil:15 apple:20 cinnamon:1 | cider doughnut | doughnut
Boston cream pie | sponge:60 milk:40 egg:10 sugar:10 dark_choc:15 | boston cream | slice
Peanut butter and banana sandwich | bread:70 peanut_butter:30 banana:60 | elvis sandwich | sandwich
Root beer float | root_beer:250 ice_cream:80 | root beer float | glass
`);
L('Brazil', 'Brazilian', SA, `
Pão de queijo | cassava:0 tapioca:40 mozzarella:30 milk:20 egg:10 oil:8 | cheese bread brazil | serving (4)
Arroz e feijão | rice:180 black_beans:120 onion:10 oil:8 | rice and beans brazil | plate
Prato feito | rice:150 black_beans:100 beef:100 egg_fried:50 lettuce:20 fries:60 | brazilian plate lunch | plate
Moqueca de camarão | shrimp:160 coconut_milk:80 palm_oil:10 tomato:50 red_pepper:30 | shrimp moqueca | bowl
Escondidinho | cassava_cooked:180 beef:80 mozzarella:30 butter:8 | cassava mash with beef | portion
Tapioca crepe with cheese | tapioca:50 mozzarella:30 | tapioca brasileira | piece
Coxinha | flour:50 chicken_meat:40 cream_cheese:10 breadcrumbs:10 oil:15 | chicken croquette | piece
Açaí bowl with banana | banana:100 strawberries:60 granola:40 honey:10 | acai na tigela style | bowl
Brigadeiro | condensed:30 cocoa_powder:4 butter:4 | brazilian fudge balls | serving (3)
Quindim | egg:40 sugar:25 coconut_meat:15 | coconut custard | piece
Bolo de cenoura | flour:35 carrots:30 sugar:25 oil:15 egg:15 dark_choc:10 | carrot cake with chocolate | slice
`);
L('Argentina', 'Argentine', SA, `
Milanesa napolitana | beef:150 breadcrumbs:20 egg:15 oil:15 marinara:40 mozzarella:30 ham_slice:15 | milanesa a la napolitana | portion
Choripán | sausage:100 baguette:80 parsley:3 olive_oil:5 | chorizo sandwich | sandwich
Locro | corn:100 kidney:50 pumpkin:80 pork_shoulder:50 chorizo:20 water:200 | argentine stew | bowl
Provoleta | provolone:100 oregano:1 olive_oil:5 | grilled provolone | portion
Alfajores | flour:30 cornstarch:15 butter:12 condensed:25 coconut_meat:4 | dulce de leche cookies | serving (2)
Medialunas | croissant:50 sugar:5 | argentine croissants | serving (1)
`);
L('Peru', 'Peruvian', SA, `
Ají de gallina | chicken_meat:120 bread:20 milk:60 walnuts:10 potato:100 rice:120 | creamy chicken peru | plate
Causa limeña | potato:180 chicken_meat:60 avocado:40 mayo:15 lime:5 | layered potato | portion
Papa a la huancaína | potato:200 feta:30 milk:40 egg_boiled:25 oil:10 | potatoes in cheese sauce | portion
Tacu tacu | rice:150 kidney:100 oil:12 egg_fried:50 | rice and bean cake | plate
Arroz chaufa | rice:220 chicken_breast:80 egg:30 soy:12 oil:10 | peruvian fried rice | plate
Picarones | sweet_potato:50 flour:40 oil:15 molasses:15 | peruvian doughnuts | serving (3)
Suspiro limeño | condensed:50 egg:20 meringue:8 | caramel meringue dessert | cup
Chicha morada (alcohol-free) | corn:30 pineapple:40 sugar:20 water:250 | purple corn drink | glass
`);
L('Colombia', 'Colombian', SA, `
Bandeja paisa | rice:150 kidney:100 beef_mince:70 pork_belly:40 egg_fried:50 plantain_fried:60 avocado:30 | paisa platter | plate
Ajiaco | chicken_breast:100 potato:150 corn:60 cream:20 avocado:30 | colombian chicken potato soup | bowl
Arepa with cheese | masa:90 mozzarella:30 butter:5 | arepa con queso | arepa
Changua | milk:200 egg_poached:50 bread:30 onion:5 | milk and egg soup | bowl
Pandebono | cassava:0 tapioca:30 cornmeal:15 feta:30 egg:10 | cheese bread colombia | serving (2)
Buñuelos | flour:20 cornstarch:10 feta:25 egg:10 oil:15 | colombian cheese fritters | serving (2)
`);
L('Venezuela', 'Venezuelan', SA, `
Arepa reina pepiada | masa:90 chicken_meat:60 avocado:40 mayo:10 | chicken avocado arepa | arepa
Pabellón criollo | rice:150 black_beans:100 flank:100 plantain_fried:60 | venezuelan national plate | plate
Cachapa | corn:120 flour:15 sugar:8 butter:8 mozzarella:40 | corn pancake with cheese | piece
Tequeños | flour:40 feta:40 oil:15 | cheese sticks venezuela | serving (4)
Hallaca | masa:100 beef:40 pork_shoulder:30 olives:10 raisins:8 | christmas tamal | piece
`);
L('Chile', 'Chilean', SA, `
Pastel de choclo | corn:180 beef_mince:80 chicken_meat:40 onion:30 egg_boiled:20 sugar:5 | corn pie | portion
Porotos granados | kidney:150 corn:60 pumpkin:80 onion:20 oil:8 | bean corn squash stew | bowl
Sopaipillas | flour:40 pumpkin:30 oil:15 | pumpkin fritters | serving (3)
Completo | sausage:60 roll:60 avocado:40 tomato:30 mayo:15 | chilean hot dog | hot dog
Leche asada | milk:120 egg:35 sugar:20 | baked milk custard | portion
`);
L('Ecuador', 'Ecuadorian', SA, `
Encebollado | tuna_steak:100 cassava_cooked:80 onion:40 tomato:20 lime:5 water:200 | fish and yuca soup | bowl
Llapingachos | potato:180 mozzarella:30 oil:12 egg_fried:50 | potato patties | plate
Bolón de verde | green_plantain:180 cheddar:30 butter:10 | green plantain ball | piece
`);
L('Bolivia', 'Bolivian', SA, `
Salteña | flour:60 butter:10 beef:40 potato:20 peas:10 | bolivian empanada | piece
Silpancho | beef:120 breadcrumbs:15 rice:150 potato:80 egg_fried:50 | bolivian breaded steak | plate
Sopa de maní | peanuts:30 beef:60 potato:60 pasta:20 water:250 | peanut soup | bowl
`);
L('Uruguay', 'Uruguayan', SA, `
Chivito | roll:80 beef_sirloin:100 ham_slice:20 mozzarella:25 egg_fried:50 lettuce:15 mayo:10 | uruguayan steak sandwich | sandwich
Torta frita | flour:60 oil:15 | fried dough uruguay | piece
Chajá | sponge:50 meringue:10 peach:40 cream:30 | meringue peach cake | slice
`);
L('Paraguay', 'Paraguayan', SA, `
Sopa paraguaya | cornmeal:50 cheddar:30 onion:20 milk:40 egg:15 oil:10 | paraguayan corn bread | slice
Chipa | tapioca:40 cheddar:20 egg:10 butter:8 | paraguayan cheese bread | serving (2)
Mbejú | tapioca:50 cheddar:30 milk:20 butter:8 | cassava starch cake | piece
`);
L('Guyana', 'Guyanese', SA, `
Pepperpot (Guyanese) | beef:150 molasses:5 cinnamon:1 chili:2 | guyana pepperpot | bowl
Cook-up rice | rice:200 kidney:60 coconut_milk:50 chicken_thigh:60 | guyanese cook up | plate
Metemgee | cassava_cooked:80 green_plantain:80 coconut_milk:80 salt_cod:40 flour:20 | mettagee | bowl
`);
L('Suriname', 'Surinamese', SA, `
Pom | taro:150 chicken_thigh:100 oj:10 onion:15 | surinamese casserole | portion
Bara | split_peas:30 flour:40 oil:15 | surinamese fritters | serving (2)
Moksi alesi | rice:200 salt_cod:50 kidney:50 oil:10 | mixed rice suriname | plate
`);
L('Australia', 'Australian', OC, `
Smashed avo with feta | bread:60 avocado:70 feta:20 lemon:3 | smashed avocado | serving
Sausage sizzle | sausage:80 bread:30 onion:20 ketchup:10 | snag in bread | serving
Chiko-style roll | flour:40 cabbage:30 beef_mince:20 barley:10 oil:15 | fried veg roll | roll
Fairy bread | bread:40 butter:8 sugar:8 | sprinkles bread | serving (2 slices)
Damper | flour:70 butter:10 milk:30 | bush bread | slice
Lamb roast dinner | lamb_leg:150 potato_roast:150 peas:50 pumpkin:60 gravy:50 | aussie roast lamb | plate
Prawn cocktail | shrimp:100 lettuce:30 mayo:15 ketchup:10 | prawn cocktail | glass
Vanilla slice | puff_pastry:30 milk:80 sugar:15 cornstarch:10 icing_sugar:10 | custard square | piece
Caramel slice | shortbread:20 condensed:25 butter:8 dark_choc:12 | millionaire slice aussie | piece
Weet-Bix-style cereal with milk | oats:35 milk:200 banana:50 | wheat biscuit breakfast | bowl
Milo drink | milk:250 cocoa_powder:10 sugar:10 | malted chocolate milk | glass
Iced coffee (Australian) | coffee:100 milk:150 ice_cream:40 | aussie iced coffee | glass
`);
L('New Zealand', 'New Zealander', OC, `
Hāngī | pork_shoulder:100 chicken_thigh:80 potato:100 sweet_potato:80 pumpkin:60 | earth oven feast | plate
Kiwi mince on toast | beef_mince:110 onion:20 gravy:40 bread:60 | savoury mince | plate
Whitebait fritter | fish:60 egg:50 flour:10 butter:10 | whitebait patty | fritter
Hokey pokey ice cream | ice_cream:120 sugar:10 | honeycomb ice cream | scoop (2)
Afghan biscuits | flour:25 butter:18 sugar:12 cocoa_powder:5 granola:10 | chocolate cornflake biscuit | serving (2)
Pineapple lumps-style chocolate | dark_choc:20 sugar:15 pineapple:10 | chocolate pineapple chew | serving
`);
L('Fiji', 'Fijian', OC, `
Kokoda | fish:120 coconut_milk:60 lime:15 tomato:30 onion:15 | fijian ceviche | bowl
Rourou | spinach:150 coconut_milk:60 onion:15 | taro leaves in coconut | portion
Fijian curry with roti | chicken_thigh:120 curry:5 potato:60 flour:60 oil:10 | fiji indian curry | plate
`);
L('Samoa', 'Samoan', OC, `
Palusami | spinach:120 coconut_milk:80 onion:15 | taro leaves coconut cream | portion
Oka | tuna_raw:120 coconut_milk:50 lime:10 cucumber:30 | samoan raw fish | bowl
Panipopo | flour:50 sugar:15 butter:10 coconut_milk:50 | coconut buns | bun
`);
L('Tonga', 'Tongan', OC, `
Lu pulu | beef:100 spinach:100 coconut_milk:60 onion:15 | corned beef in taro leaves | portion
Ota ika | fish:120 coconut_milk:60 lime:10 tomato:30 | tongan raw fish | bowl
`);
L('Papua New Guinea', 'Papua New Guinean', OC, `
Mumu | pork_shoulder:100 sweet_potato:120 taro:80 spinach:50 | earth oven pork | plate
Sago with coconut | tapioca:60 coconut_milk:60 sugar:10 | sago pudding png | bowl
Kaukau with greens | sweet_potato:200 spinach:80 coconut_milk:40 | sweet potato and greens | plate
`);
L('Solomon Islands', 'Solomon Islander', OC, `
Poi (Solomon Islands) | taro:200 coconut_milk:40 | pounded taro | portion
Fish in coconut milk | fish:150 coconut_milk:80 onion:15 | solomon fish coconut | bowl
`);
L('Vanuatu', 'Ni-Vanuatu', OC, `
Lap lap | yam:150 coconut_milk:60 chicken_thigh:60 | vanuatu pudding | portion
Tuluk | cassava_cooked:120 pork_mince:50 coconut_milk:30 | cassava pork parcel | piece
`);
L('Kiribati', 'I-Kiribati', OC, `
Te bua toro | breadfruit:150 coconut_milk:40 | breadfruit in coconut | portion
Kiribati raw tuna | tuna_raw:120 coconut_milk:40 lime:10 | ika mata | bowl
`);
L('Marshall Islands', 'Marshallese', OC, `
Bwiro with fish | breadfruit:150 fish:100 coconut_milk:30 | breadfruit paste with fish | plate
Coconut crab with rice | crab:120 rice:150 coconut_milk:30 | marshallese crab | plate
`);
L('Federated States of Micronesia', 'Micronesian', OC, `
Pounded taro with coconut | taro:180 coconut_milk:40 | micronesian taro | portion
Grilled reef fish with breadfruit | fish:160 breadfruit:120 | fish and breadfruit | plate
`);
L('Palau', 'Palauan', OC, `
Ulkoy | taro:100 flour:20 fish:40 oil:15 | palauan taro fritters | serving (3)
Palauan fish soup | fish:120 onion:20 ginger:3 water:250 | fish broth palau | bowl
`);
L('Nauru', 'Nauruan', OC, `
Coconut fish (Nauru) | fish:150 coconut_milk:60 lime:8 | nauru coconut fish | portion
Nauruan fried rice | rice:200 egg:30 ham_slice:30 soy:8 oil:10 | island fried rice | plate
`);
L('Tuvalu', 'Tuvaluan', OC, `
Pulaka with coconut | taro:180 coconut_milk:40 | swamp taro | portion
Tuvalu tuna with rice | tuna_steak:120 rice:180 coconut_milk:20 | fresh tuna and rice | plate
`);
L('Cook Islands', 'Cook Islander', TE, `
Ika mata (Cook Islands) | fish:120 coconut_milk:60 lime:10 cucumber:30 tomato:20 | cook islands raw fish | bowl
Poke (banana pudding) | banana:120 tapioca:20 coconut_milk:40 | banana arrowroot pudding | portion
`);
L('Niue', 'Niuean', TE, `
Takihi | taro:120 papaya:80 coconut_milk:40 | niue taro papaya bake | portion
Niue coconut crab | crab:150 coconut_milk:30 | uga | portion
`);
L('French Polynesia', 'Tahitian', TE, `
Poisson cru | tuna_raw:120 coconut_milk:60 lime:10 cucumber:30 tomato:20 | tahitian raw fish | bowl
Po'e | banana:120 tapioca:20 coconut_milk:40 sugar:10 | tahitian fruit pudding | portion
`);
L('Guam', 'Chamorro', TE, `
Chicken kelaguen | chicken_meat:120 lemon:15 coconut_meat:15 onion:15 chili:2 | kelaguen | portion
Red rice (Guam) | rice:200 oil:8 | hineksa agaga | plate
Kadon pika | chicken_thigh:150 coconut_milk:50 soy:10 onion:20 | spicy chicken stew guam | bowl
`);
L('New Caledonia', 'New Caledonian', TE, `
Bougna | yam:120 sweet_potato:80 chicken_thigh:100 coconut_milk:60 | kanak bougna | portion
Salade tahitienne (New Caledonia) | tuna_raw:100 coconut_milk:50 lime:10 cucumber:30 | raw tuna salad | bowl
`);
L('Greenland', 'Greenlandic', TE, `
Suaasat | lamb:120 rice:40 onion:20 water:250 | greenland soup | bowl
Greenland shrimp sandwich | rye_bread:50 shrimp:60 mayo:10 butter:5 | prawn open sandwich | piece
`);
// ---- two or three more for every remaining country ----
const X = (country, demonym, region, text) => L(country, demonym, region, text);
X('Albania', 'Albanian', EUR, `
Fërgesë | red_pepper:100 tomato:80 cottage:60 butter:10 | peppers with cottage cheese | portion
Tavë kosi | lamb:120 yogurt:120 egg:30 rice:20 butter:10 | baked lamb with yogurt | portion
Byrek me spinaq | phyllo:50 spinach:80 feta:30 olive_oil:10 | spinach burek | slice
`);
X('Andorra', 'Andorran', EUR, `
Trinxat | potato:150 cabbage_cooked:100 bacon:20 olive_oil:8 | cabbage potato cake | portion
Escudella | beef:60 chicken_meat:50 chickpeas:40 pasta:30 potato:40 water:250 | andorran stew | bowl
`);
X('Antigua and Barbuda', 'Antiguan', NA, `
Fungee and pepperpot | cornmeal:80 okra:40 spinach:80 beef:60 pumpkin:40 | fungi pepperpot | plate
Ducana | sweet_potato:120 coconut_meat:30 flour:20 sugar:10 | sweet potato dumpling | piece
Saltfish and chop-up | salt_cod:60 eggplant:80 spinach:60 okra:30 oil:8 | antigua breakfast | plate
`);
X('Aruba', 'Aruban', TE, `
Keshi yena | cheddar:60 chicken_meat:80 olives:10 raisins:8 tomato:30 | stuffed cheese | portion
Pan bati | cornmeal:40 flour:30 milk:40 sugar:5 oil:5 | aruban pancake | piece
`);
X('Bahrain', 'Bahraini', AS, `
Muhammar | rice:200 dates:20 sugar:10 butter:10 cardamom:1 | sweet rice bahrain | plate
Gabout | flour:60 lamb:80 tomato:40 onion:20 | stuffed dumplings stew | bowl
`);
X('Belarus', 'Belarusian', EUR, `
Draniki | potato:150 egg:20 flour:10 oil:20 sour_cream:20 | potato pancakes belarus | serving (3)
Machanka with pancakes | pork_shoulder:80 sausage:40 sour_cream:30 flour:40 milk:60 | meat gravy with blini | plate
Kalduny | potato:80 pork_mince:50 flour:20 | potato dumplings with meat | serving (3)
`);
X('Belize', 'Belizean', NA, `
Belizean stew chicken with rice and beans | chicken_stewed:150 rice:180 kidney:60 coconut_milk:30 | rice and beans belize | plate
Fry jacks | flour:60 oil:15 | belizean fried dough | serving (2)
Hudut | fish:150 coconut_milk:100 green_plantain:150 | garifuna fish and plantain | bowl
`);
X('Bermuda', 'Bermudian', TE, `
Bermuda fish chowder | fish:120 tomato:60 potato:50 onion:20 water:200 | fish chowder | bowl
Codfish and potatoes | salt_cod:100 potato:150 banana:60 avocado:40 egg_boiled:25 | bermuda sunday breakfast | plate
`);
X('Bhutan', 'Bhutanese', AS, `
Kewa datshi | potato:150 cheddar:40 chili:5 butter:8 | potato and cheese | portion
Shamu datshi | mushrooms:150 cheddar:40 chili:5 butter:8 | mushroom cheese | portion
Red rice (Bhutanese) | brown_rice:200 | bhutan red rice | portion
`);
X('Bosnia and Herzegovina', 'Bosnian', EUR, `
Burek (Bosnian) | phyllo:60 beef_mince:60 onion:20 oil:10 | bosnian meat pie | slice
Begova čorba | chicken_meat:80 carrots:30 celery:20 okra:20 sour_cream:20 water:250 | bey's soup | bowl
Klepe | flour:50 beef_mince:50 yogurt:40 butter:8 | bosnian dumplings | serving
`);
X('Brunei', 'Bruneian', AS, `
Ambuyat | tapioca:80 water:200 | sago starch dish | portion
Nasi katok | rice:180 chicken_fried:100 chili:5 | brunei rice and chicken | plate
`);
X('Burkina Faso', 'Burkinabè', AF, `
Zoom-koom | millet:40 water:200 sugar:15 ginger:3 | millet ginger drink | glass
Benga | cowpeas:200 oil:10 onion:20 | burkina beans | bowl
`);
X('Burundi', 'Burundian', AF, `
Bugali with beans | cassava_cooked:200 kidney:120 palm_oil:8 | ubugali | plate
Burundian brochettes | goat:150 onion:20 green_plantain:100 | brochettes with plantain | plate
`);
X('Cabo Verde', 'Cape Verdean', AF, `
Cachupa refogada | corn:120 kidney:60 egg_fried:50 sausage:30 oil:8 | fried cachupa breakfast | plate
Xerém | cornmeal:80 fish:80 water:150 | cape verde corn porridge | bowl
`);
X('Central African Republic', 'Central African', AF, `
Ngukassa | cassava_cooked:150 peanuts:20 | cassava with peanuts | portion
Koko leaf stew | spinach:150 peanut_butter:25 fish:50 | koko leaves car | bowl
`);
X('Chad', 'Chadian', AF, `
Kissar with stew | sorghum:70 water:60 beef:60 okra:40 | chadian flatbread | plate
Bouillie | millet:50 milk:100 sugar:12 water:100 | chadian millet porridge | bowl
`);
X('Comoros', 'Comorian', AF, `
Ntrovi ya nazi | green_plantain:180 coconut_milk:60 fish:60 | plantain in coconut milk | bowl
Ladu | rice_flour:40 sugar:15 | comorian rice sweet | serving (2)
`);
X('Curaçao', 'Curaçaoan', TE, `
Stoba (Curaçao) | goat:150 tomato:40 onion:20 potato:60 | curacao stew | bowl
Funchi | cornmeal:80 water:180 butter:8 | curacao polenta | portion
`);
X('Cyprus', 'Cypriot', EUR, `
Halloumi with watermelon | halloumi:60 watermelon:200 mint:2 | summer halloumi | plate
Koupepia | grape_alt:0 rice:60 beef_mince:60 tomato:40 | cypriot stuffed vine leaves | serving (5)
Kolokasi | taro:200 pork_shoulder:80 tomato:60 celery:20 | taro stew | bowl
`);
X('Democratic Republic of the Congo', 'Congolese (DRC)', AF, `
Madesu | kidney:200 palm_oil:12 onion:20 tomato:30 | congolese beans | bowl
Ntaba | goat:150 onion:20 chili:2 | grilled goat | portion
Lituma | ripe_plantain:200 peanuts:15 | mashed plantain balls | portion
`);
X('Djibouti', 'Djiboutian', AF, `
Banana fritters (Djibouti) | banana:100 flour:30 oil:15 sugar:5 | djibouti banana fritters | serving (3)
Cambaabur | flour:60 water:60 sugar:5 | djiboutian pancakes | serving (2)
`);
X('Dominica', 'Dominican (Dominica)', NA, `
Callaloo soup (Dominica) | spinach:120 okra:40 coconut_milk:60 crab:40 water:150 | dominica callaloo | bowl
Bakes and saltfish (Dominica) | flour:70 oil:15 salt_cod:60 onion:15 | dominica bakes | serving
`);
X('Equatorial Guinea', 'Equatoguinean', AF, `
Fish with cassava leaves | fish:150 spinach:100 palm_oil:12 | equatorial guinea fish stew | bowl
Plantain fufu with peanut soup | plantain:200 peanut_butter:30 chicken_thigh:80 | plantain fufu | plate
`);
X('Eritrea', 'Eritrean', AF, `
Tsebhi dorho | chicken_leg:150 egg_boiled:50 onion:50 butter:15 chili_powder:3 | eritrean chicken stew | bowl
Hilbet | fava:60 lentils:40 oil:10 garlic:3 | lentil fava paste | portion
Ga'at | flour:80 butter:15 chili_powder:2 yogurt:40 | eritrean porridge | bowl
`);
X('Estonia', 'Estonian', EUR, `
Mulgipuder | potato:150 barley:60 pork_belly:30 onion:20 | potato barley porridge | bowl
Kama with kefir | oats:20 barley:15 kefir:200 sugar:8 | kama drink | glass
Kiluvõileib | rye_bread:50 butter:5 sardine:30 egg_boiled:25 | sprat sandwich | piece
`);
X('Eswatini', 'Swazi', AF, `
Sidvudvu | pumpkin:150 cornmeal:50 butter:8 | pumpkin porridge | bowl
Tinkhobe | corn:200 salt:1 | boiled corn kernels | portion
`);
X('Gabon', 'Gabonese', AF, `
Poulet au nyembwe with rice | chicken_thigh:150 palm_oil:20 rice:180 | gabon chicken with rice | plate
Odika fish | fish:150 peanut_butter:20 onion:20 | wild mango sauce fish | portion
`);
X('Grenada', 'Grenadian', NA, `
Oil down | breadfruit:150 salt_cod:40 chicken_thigh:60 spinach:40 coconut_milk:100 | grenada national dish | bowl
Grenadian nutmeg ice cream | ice_cream:120 sugar:5 | nutmeg ice cream | scoop (2)
`);
X('Guadeloupe', 'Guadeloupean', TE, `
Colombo de cabri | goat:160 curry:5 potato:60 rice:180 | goat colombo | plate
Blanc-manger coco | coconut_milk:100 milk:40 sugar:20 gelatine:2 | coconut panna cotta | portion
`);
X('Guinea', 'Guinean', AF, `
Kansiyé | peanut_butter:40 chicken_thigh:120 tomato:40 rice:180 | guinea peanut chicken | plate
Fouti | rice:180 okra:60 eggplant:40 palm_oil:12 | guinean okra rice | plate
`);
X('Guinea-Bissau', 'Bissau-Guinean', AF, `
Caldo de mancarra | peanut_butter:40 chicken_thigh:120 rice:180 | bissau peanut stew | plate
Jollof de peixe | rice:220 fish:100 tomato_paste:20 oil:15 | bissau fish rice | plate
`);
X('Holy See (Vatican City)', 'Vatican', EUR, `
Saltimbocca alla romana | veal:130 ham_slice:20 butter:10 | roman veal | portion
Supplì | rice_short:100 mozzarella:20 tomato_canned:30 breadcrumbs:15 oil:15 | roman rice croquettes | serving (2)
`);
X('Iceland', 'Icelandic', EUR, `
Plokkfiskur | haddock:150 potato:120 milk:60 butter:10 onion:20 | icelandic fish stew | plate
Kjötsúpa | lamb:120 potato:60 carrots:40 cabbage:30 water:250 | icelandic lamb soup | bowl
Skyr with berries | greek_yogurt:170 blueberries:50 sugar:5 | skyr bowl | bowl
Kleinur | flour:40 sugar:10 butter:5 oil:12 | icelandic twisted doughnut | serving (2)
`);
X('Jordan', 'Jordanian', AS, `
Galayet bandora | tomato:200 olive_oil:15 onion:20 chili:2 | tomato stew jordan | portion
Maqluba | rice:180 chicken_thigh:100 eggplant:80 cauliflower:60 oil:15 | upside down rice | plate
Knafeh | phyllo:40 mozzarella:40 sugar:20 butter:12 pistachio:5 | jordanian kunafa | portion
`);
X('Kosovo', 'Kosovar', EUR, `
Flija | flour:60 cream:30 butter:15 yogurt:30 | layered crepe pie | slice
Pite me mish | phyllo:60 beef_mince:60 onion:20 oil:10 | meat pie kosovo | slice
`);
X('Kuwait', 'Kuwaiti', AS, `
Murabyan | rice:200 shrimp:120 onion:30 oil:12 | kuwaiti shrimp rice | plate
Balaleet | pasta:100 sugar:20 egg:50 butter:10 saffron:0.1 | sweet vermicelli with omelette | plate
`);
X('Kyrgyzstan', 'Kyrgyz', AS, `
Ashlan-fu | rice_noodles:150 egg:30 vinegar:15 starch_alt:0 chili:2 | cold noodle soup | bowl
Kuurdak | lamb:150 potato:100 onion:30 oil:10 | kyrgyz fried meat | plate
Boorsok | flour:60 oil:15 milk:20 | kyrgyz fried bread | serving (4)
`);
X('Latvia', 'Latvian', EUR, `
Pelēkie zirņi ar speķi | split_peas:150 bacon:30 onion:20 | grey peas with bacon | portion
Rupjmaize kārtojums | rye_bread:40 whipped:40 jam:15 | rye bread dessert | cup
Sklandrausis | rye_bread:30 potato:40 carrots:40 sugar:10 butter:8 | latvian carrot pie | piece
`);
X('Lesotho', 'Basotho', AF, `
Papa le moroho | cornmeal:110 water:220 spinach:120 onion:15 | pap and greens lesotho | plate
Likhobe | sorghum:60 kidney:60 water:150 | lesotho beans and sorghum | bowl
`);
X('Liberia', 'Liberian', AF, `
Liberian pepper soup | goat:120 chili:5 onion:20 water:250 | pepper soup liberia | bowl
Potato greens with rice | sweet_potato:0 spinach:150 palm_oil:20 fish:50 rice:180 | liberian potato greens | plate
Liberian rice bread | rice_flour:40 banana:40 sugar:15 oil:10 | rice bread | slice
`);
X('Liechtenstein', 'Liechtensteiner', EUR, `
Käsknöpfle | flour:80 egg:40 swiss:50 onion:30 butter:10 | cheese dumplings liechtenstein | plate
Ribel | cornmeal:80 milk:150 butter:12 | liechtenstein cornmeal | bowl
`);
X('Lithuania', 'Lithuanian', EUR, `
Cepelinai | potato:200 pork_mince:50 sour_cream:30 bacon:10 | potato zeppelins | serving (2)
Šaltibarščiai | beets:100 kefir:200 cucumber:40 egg_boiled:25 dill:2 | cold beet soup | bowl
Kugelis | potato:200 bacon:20 egg:20 milk:30 onion:20 | potato pudding | slice
`);
X('Luxembourg', 'Luxembourgish', EUR, `
Judd mat Gaardebounen | pork_shoulder:150 fava:150 potato:100 | smoked pork with broad beans | plate
Bouneschlupp | green_beans:120 potato:80 bacon:20 sausage:30 water:200 | green bean soup | bowl
Gromperekichelcher | potato:150 onion:20 egg:15 flour:10 oil:20 | potato fritters lux | serving (3)
`);
X('Macau', 'Macanese', TE, `
Minchi | beef_mince:80 pork_mince:40 potato:60 soy:10 rice:180 egg_fried:50 | macanese minced meat | plate
Pork chop bun | pork_loin:100 roll:70 | zhu pa bao | sandwich
Serradura | cream:60 condensed:30 shortbread:20 | sawdust pudding | cup
`);
X('Malawi', 'Malawian', AF, `
Nsima with chambo | cornmeal:110 water:220 fish:150 tomato:40 | nsima and chambo | plate
Kondowole | cassava_cooked:250 | cassava nsima | portion
Mandasi (Malawi) | flour:60 sugar:10 oil:15 milk:20 | malawi doughnuts | serving (2)
`);
X('Maldives', 'Maldivian', AS, `
Garudhiya with rice | tuna_steak:120 water:300 rice:180 lime:5 | fish broth maldives | plate
Mas huni | tuna:80 coconut_meat:40 onion:15 lime:5 | tuna coconut salad | portion
Bis keemiya | flour:40 cabbage:40 egg_boiled:20 tuna:20 oil:15 | maldivian samosa | serving (2)
`);
X('Malta', 'Maltese', EUR, `
Ftira | bread:80 tuna:50 tomato:40 olives:10 capers:3 olive_oil:8 | maltese sandwich | sandwich
Timpana | pasta:120 beef_mince:60 marinara:50 egg:15 puff_pastry:40 | baked macaroni pie | slice
Imqaret | semolina:40 dates:30 oil:15 | date pastries | serving (2)
`);
X('Martinique', 'Martinican', TE, `
Chiquetaille de morue | salt_cod:80 onion:20 lime:10 olive_oil:10 | salt cod salad | portion
Féroce d'avocat | avocado:100 salt_cod:40 cassava:0 flour:20 chili:2 | avocado and cod | portion
`);
X('Mauritania', 'Mauritanian', AF, `
Mahfe | rice:200 lamb:100 onion:30 oil:12 | mauritanian meat rice | plate
Couscous with dates (Mauritania) | couscous:150 dates:30 milk:80 | sweet couscous dates | bowl
`);
X('Mauritius', 'Mauritian', AF, `
Dholl puri with curry | flour:70 split_peas:30 oil:10 kidney:80 tomato:30 | dholl puri | serving (2)
Gateau piment | split_peas:60 oil:15 chili:3 | chili cakes | serving (5)
Mine frit | egg_noodles:180 chicken_breast:60 cabbage:40 soy:10 oil:12 | mauritian fried noodles | plate
Rougaille (Mauritian) | sausage:100 tomato:120 onion:30 rice:180 | mauritian rougaille | plate
`);
X('Moldova', 'Moldovan', EUR, `
Plăcintă with cheese | flour:60 cottage:60 egg:15 oil:10 | moldovan pie | piece
Zeamă | chicken_meat:80 pasta:40 carrots:30 onion:20 water:250 | sour chicken soup | bowl
Sarmale (Moldovan) | cabbage_cooked:120 pork_mince:60 rice:40 sour_cream:20 | moldovan cabbage rolls | serving (3)
`);
X('Monaco', 'Monégasque', EUR, `
Barbagiuan | flour:40 spinach:40 ricotta:30 oil:12 | monaco fritters | serving (3)
Socca | chickpea_flour:60 olive_oil:12 water:80 | chickpea pancake | portion
Fougasse monégasque | flour:50 sugar:10 butter:10 almonds:5 | sweet monaco bread | slice
`);
X('Montenegro', 'Montenegrin', EUR, `
Kačamak | cornmeal:60 potato:60 feta:30 butter:12 | cornmeal potato mash | bowl
Njeguški steak | pork_loin:150 ham_slice:20 cheddar:20 | stuffed steak | portion
`);
X('Mozambique', 'Mozambican', AF, `
Matapa | spinach:150 peanuts:30 coconut_milk:60 shrimp:30 | cassava leaf peanut stew | bowl
Frango à zambeziana | chicken_thigh:180 coconut_milk:60 lime:10 | zambezi chicken | portion
Xima with fish | cornmeal:110 water:220 fish:120 tomato:40 | mozambique xima | plate
`);
X('Namibia', 'Namibian', AF, `
Kapana | beef:150 chili:2 onion:20 | street grilled beef | portion
Oshifima with spinach | millet:200 spinach:100 oil:8 | mahangu porridge | plate
Potjiekos | beef:120 potato:80 carrots:40 pumpkin:40 onion:20 | pot stew namibia | bowl
`);
X('Niger', 'Nigerien', AF, `
Dambou | couscous:180 spinach:60 peanuts:20 oil:8 | moringa couscous | plate
Kilishi | beef:40 peanuts:10 chili_powder:2 | spiced dried beef | portion (40 g)
Fura | millet:60 yogurt:150 sugar:10 | millet with sour milk | bowl
`);
X('North Korea', 'North Korean', AS, `
Pyongyang naengmyeon | soba:180 beef:50 egg_boiled:25 cucumber:30 stock:250 | cold buckwheat noodles | bowl
Injogogi bap | tofu:100 rice:150 chili_powder:3 soy:10 | tofu rice | plate
Onban | rice:200 chicken_meat:60 mushrooms:30 stock:250 | warm rice soup | bowl
`);
X('North Macedonia', 'Macedonian', EUR, `
Tavče gravče | kidney:200 onion:40 paprika:2 oil:15 | baked beans macedonia | portion
Pastrmajlija | flour:80 pork_loin:60 egg:25 butter:10 | macedonian meat pie | slice
Ajvar on bread | bread:50 red_pepper:60 eggplant:30 oil:10 | ajvar toast | serving
`);
X('Oman', 'Omani', AS, `
Shuwa | lamb:180 garlic:3 cumin:1 rice:150 | slow cooked lamb | plate
Omani halwa | sugar:40 cornstarch:15 ghee:15 almonds:5 cardamom:1 | omani sweet | portion
Mashuai | fish:150 lemon:8 rice:180 | grilled kingfish with rice | plate
`);
X('Palestine', 'Palestinian', AS, `
Musakhan | chicken_leg:180 onion:60 olive_oil:20 flour_tortilla:70 | sumac chicken flatbread | serving
Maftoul | couscous:150 chicken_meat:80 chickpeas:50 onion:20 | palestinian couscous | plate
Ka'ak | flour:70 sesame:8 | jerusalem sesame bread | ring
`);
X('Qatar', 'Qatari', AS, `
Harees | bulgur:100 chicken_meat:80 butter:10 water:150 | wheat porridge | bowl
Thareed | bread:60 lamb:80 potato:50 zucchini:40 tomato:40 water:200 | bread and meat stew | bowl
`);
X('Republic of the Congo', 'Congolese', AF, `
Liboke de poisson | fish:160 tomato:40 onion:20 chili:2 | fish steamed in leaves | portion
Mbika | melon_seed:60 fish:30 | pumpkin seed paste | portion
`);
X('Réunion', 'Réunionese', TE, `
Rougail morue | salt_cod:80 tomato:100 onion:30 rice:180 | salt cod rougail | plate
Bonbons piment | split_peas:60 oil:15 chili:3 | reunion chili fritters | serving (5)
`);
X('Saint Kitts and Nevis', 'Kittitian', NA, `
Stewed saltfish with dumplings | salt_cod:80 tomato:40 onion:20 flour:60 | kittitian stewed saltfish | plate
Goat water | goat:120 tomato:40 flour:10 water:250 | kittitian goat stew | bowl
`);
X('Saint Lucia', 'Saint Lucian', NA, `
Green fig and saltfish | green_plantain:180 salt_cod:70 onion:20 oil:8 | st lucia national dish | plate
Bouyon | kidney:60 beef:60 yam:60 flour:20 water:250 | st lucian soup | bowl
`);
X('Saint Vincent and the Grenadines', 'Vincentian', NA, `
Roasted breadfruit and jackfish | breadfruit:180 fish:120 oil:8 | vincy national dish | plate
Vincy callaloo soup | spinach:120 coconut_milk:50 okra:30 water:150 | callaloo soup svg | bowl
`);
X('San Marino', 'Sammarinese', EUR, `
Torta Tre Monti | shortbread:40 dark_choc:20 hazelnut:8 | three towers cake | slice
Piadina with ham and cheese | flour:70 olive_oil:8 ham_slice:30 mozzarella:30 | piadina | piece
`);
X('Seychelles', 'Seychellois', AF, `
Kari koko | fish:150 coconut_milk:80 curry:4 rice:180 | seychelles coconut curry | plate
Ladob | banana:120 coconut_milk:80 sugar:15 | banana in coconut milk | bowl
`);
X('Sierra Leone', 'Sierra Leonean', AF, `
Cassava leaf stew | spinach:150 palm_oil:20 fish:60 peanut_butter:15 | sierra leone cassava leaves | bowl
Groundnut soup with rice (Sierra Leone) | peanut_butter:40 chicken_thigh:100 rice:180 | peanut soup salone | plate
Kanya | peanuts:30 rice_flour:20 sugar:15 | peanut rice bar | piece
`);
X('Slovakia', 'Slovak', EUR, `
Bryndzové halušky | potato:150 flour:50 feta:50 bacon:15 | potato dumplings with sheep cheese | plate
Kapustnica | sauerkraut:120 sausage:50 mushrooms:20 water:250 | sauerkraut soup slovakia | bowl
Lokše | potato:80 flour:30 butter:8 | potato flatbread | piece
`);
X('Slovenia', 'Slovenian', EUR, `
Kranjska klobasa with sauerkraut | sausage:120 sauerkraut:100 mustard:5 | carniolan sausage | plate
Potica | flour:35 walnuts:20 sugar:15 butter:10 milk:15 | walnut roll | slice
Jota | sauerkraut:80 kidney:80 potato:60 water:250 | bean sauerkraut stew | bowl
`);
X('South Sudan', 'South Sudanese', AF, `
Kisra with okra (South Sudan) | sorghum:80 okra:80 beef:60 oil:8 | south sudan kisra | plate
Kajaik | fish:150 peanut_butter:20 onion:20 | dried fish stew | bowl
`);
X('Syria', 'Syrian', AS, `
Muhammara | red_pepper:120 walnuts:30 breadcrumbs:10 olive_oil:15 | red pepper walnut dip | portion
Fattet hummus | chickpeas:150 pita:40 yogurt:80 tahini:15 | syrian fatteh | bowl
Kibbeh labaniyeh | bulgur:50 beef_mince:60 yogurt:150 | kibbeh in yogurt | bowl
`);
X('São Tomé and Príncipe', 'Santomean', AF, `
Calulu (São Tomé) | fish:150 okra:60 eggplant:60 palm_oil:15 | sao tome calulu | bowl
Banana pão | ripe_plantain:150 flour:20 sugar:10 | banana bread sao tome | slice
`);
X('Tajikistan', 'Tajik', AS, `
Qurutob | flour_tortilla:70 yogurt:120 onion:30 tomato:40 oil:10 | bread with yogurt sauce | plate
Oshi palov | rice:180 lamb:90 carrots:60 oil:15 | tajik plov | plate
Sambusa (Tajik) | flour:50 lamb_mince:50 onion:20 oil:15 | tajik samsa | serving (2)
`);
X('The Bahamas', 'Bahamian', NA, `
Cracked conch with fries | clams:120 flour:20 oil:15 fries:120 | cracked conch | plate
Bahamian peas and rice | rice:200 kidney:60 bacon:15 tomato:30 | pigeon peas and rice | plate
Johnnycake (Bahamian) | flour:60 butter:10 milk:30 sugar:8 | bahamian johnny cake | slice
Guava duff | flour:50 guava:60 butter:10 sugar:15 | guava roll pudding | slice
`);
X('The Gambia', 'Gambian', AF, `
Yassa (Gambian) | chicken_leg:180 onion:80 lemon:15 oil:12 rice:180 | gambian yassa | plate
Mbahal | rice:200 peanuts:30 fish:60 oil:8 | peanut rice gambia | plate
`);
X('Timor-Leste', 'Timorese', AS, `
Ikan pepes | fish:150 chili:3 lemongrass:3 | fish in banana leaf | portion
Batar da'an | corn:120 pumpkin:100 kidney:60 | corn pumpkin stew | bowl
`);
X('Togo', 'Togolese', AF, `
Fufu with gboma dessi | yam:250 spinach:100 palm_oil:15 fish:60 | togo fufu and greens | plate
Ablo | cornmeal:60 rice_flour:20 sugar:8 | steamed corn cakes | serving (3)
Koklo meme | chicken_leg:180 chili:3 tomato:30 | togolese grilled chicken | portion
`);
X('Turkmenistan', 'Turkmen', AS, `
Dograma | bread:60 lamb:100 tomato:40 onion:20 stock:200 | bread and lamb soup | bowl
Ichlekli | flour:80 lamb_mince:70 onion:20 | turkmen meat pie | slice
`);
X('United Arab Emirates', 'Emirati', AS, `
Chebab | flour:50 egg:20 milk:40 sugar:8 cardamom:1 | emirati pancakes | serving (2)
Balaleet (Emirati) | pasta:100 sugar:20 egg:50 butter:10 | sweet noodles with egg | plate
Machboos | rice:200 chicken_thigh:120 tomato:40 onion:30 oil:12 | emirati spiced rice | plate
`);
X('Western Sahara', 'Sahrawi', TE, `
Sahrawi lamb stew | lamb:150 potato:60 onion:20 | sahrawi stew | bowl
Sahrawi flatbread | flour:80 water:50 oil:5 | sahrawi bread | piece
`);
X('Yemen', 'Yemeni', AS, `
Saltah | lamb:60 potato:60 fenugreek:3 tomato:40 egg:30 stock:150 | yemeni stew | bowl
Fahsa | lamb:120 tomato:40 fenugreek:3 onion:20 | lamb fahsa | bowl
Bint al sahn | flour:50 butter:20 egg:15 honey:20 | honey cake yemen | slice
Shafut | yogurt:150 flour_tortilla:40 cucumber:30 mint:2 | yogurt bread salad | bowl
`);


// ======================= SPICE BLENDS FROM AROUND THE WORLD (for building your own dishes) =======================
/** Blends made from the single-spice records; measured by the teaspoon. Spices with no record (sumac, star anise, nigella, grains of selim) are left out rather than guessed. */
Object.assign(K, {
  sp_allspice: 'Spices, allspice, ground', sp_anise: 'Spices, anise seed', sp_basil: 'Spices, basil, dried', sp_bay: 'Spices, bay leaf', sp_caraway: 'Spices, caraway seed',
  sp_cardamom: 'Spices, cardamom', sp_celery_seed: 'Spices, celery seed', sp_chili_powder: 'Spices, chili powder', sp_cinnamon: 'Spices, cinnamon, ground', sp_cloves: 'Spices, cloves, ground',
  sp_coriander: 'Spices, coriander seed', sp_cumin: 'Spices, cumin seed', sp_curry: 'Spices, curry powder', sp_fennel: 'Spices, fennel seed', sp_fenugreek: 'Spices, fenugreek seed',
  sp_garlic: 'Spices, garlic powder', sp_ginger: 'Spices, ginger, ground', sp_mace: 'Spices, mace, ground', sp_marjoram: 'Spices, marjoram, dried', sp_mustard: 'Spices, mustard seed, ground',
  sp_nutmeg: 'Spices, nutmeg, ground', sp_onion: 'Spices, onion powder', sp_oregano: 'Spices, oregano, dried', sp_paprika: 'Spices, paprika', sp_pepper: 'Spices, pepper, black',
  sp_cayenne: 'Spices, pepper, red or cayenne', sp_white_pepper: 'Spices, pepper, white', sp_rosemary: 'Spices, rosemary, dried', sp_sage: 'Spices, sage, ground', sp_tarragon: 'Spices, tarragon, dried',
  sp_thyme: 'Spices, thyme, dried', sp_turmeric: 'Spices, turmeric, ground', sp_dill: 'Spices, dill weed, dried', sp_parsley: 'Spices, parsley, dried',
  thyme_fresh: 'Thyme, fresh', crackers: 'Crackers, saltine', spring_onion: 'Onions, spring or scallions (includes tops and bulb), raw', calabash_nutmeg: 'Calabash nutmeg, seed, dried', soumbala: 'African locust bean, fermented (soumbala)',
});
const SPICE_PORTIONS = [['1 teaspoon', 2.5], ['1 tablespoon', 7]];
const PASTE_PORTIONS = [['1 teaspoon', 5], ['1 tablespoon', 15]];
function SPICES(text, portions) {
  const before = NEW.length;
  L('Worldwide spices and seasonings', 'Spice blend', WW, text);
  for (const r of NEW.slice(before)) r.portions = portions;
}
SPICES(`
Berbere spice blend | sp_cayenne:35 sp_paprika:25 sp_fenugreek:8 sp_coriander:8 sp_ginger:6 sp_cardamom:4 sp_cloves:2 sp_allspice:3 sp_pepper:5 sp_cinnamon:2 salt:2 | berbere; ethiopian spice | 100 g
Mitmita spice blend | sp_cayenne:60 sp_cardamom:15 sp_cloves:10 salt:15 | mitmita; ethiopian hot spice | 100 g
Jerk seasoning, dry | sp_allspice:20 sp_thyme:15 sp_cayenne:10 sp_garlic:12 sp_onion:12 brown_sugar:15 sp_pepper:6 sp_cinnamon:4 sp_nutmeg:3 salt:3 | jamaican jerk seasoning; jerk spice rub | 100 g
Suya spice | peanuts:50 sp_cayenne:15 sp_ginger:10 sp_garlic:8 sp_onion:8 sp_paprika:7 salt:2 | yaji; suya pepper; kuli kuli spice | 100 g
Ras el hanout spice blend | sp_cumin:15 sp_coriander:15 sp_ginger:12 sp_turmeric:10 sp_cinnamon:10 sp_pepper:8 sp_paprika:10 sp_cardamom:5 sp_allspice:5 sp_nutmeg:5 sp_cloves:5 | ras el hanout; moroccan spice | 100 g
Za'atar spice blend | sp_thyme:40 sesame:30 sp_oregano:15 sp_marjoram:10 salt:5 | zaatar; zatar; thyme sesame blend | 100 g
Baharat spice blend | sp_pepper:20 sp_cumin:15 sp_coriander:15 sp_cinnamon:10 sp_cloves:8 sp_paprika:15 sp_cardamom:7 sp_nutmeg:10 | baharat; seven spice; lebanese 7 spice | 100 g
Five-spice powder | sp_anise:30 sp_cinnamon:25 sp_fennel:25 sp_cloves:10 sp_pepper:10 | chinese five spice | 100 g
Cajun seasoning | sp_paprika:30 sp_garlic:15 sp_onion:15 sp_cayenne:10 sp_pepper:10 sp_oregano:8 sp_thyme:7 salt:5 | creole seasoning; cajun spice | 100 g
Italian seasoning | sp_oregano:25 sp_basil:25 sp_thyme:15 sp_rosemary:15 sp_marjoram:15 sp_sage:5 | italian herbs; mixed herbs | 100 g
Herbes de Provence | sp_thyme:30 sp_rosemary:20 sp_marjoram:20 sp_oregano:15 sp_basil:10 sp_tarragon:5 | provence herbs | 100 g
Chaat masala | sp_cumin:25 sp_coriander:20 sp_pepper:10 sp_ginger:10 salt:25 sp_cayenne:10 | chaat spice | 100 g
Tandoori masala | sp_paprika:30 sp_cumin:15 sp_coriander:15 sp_ginger:10 sp_garlic:10 sp_turmeric:5 sp_cayenne:5 sp_cardamom:5 sp_cinnamon:5 | tandoori spice | 100 g
Panch phoron | sp_cumin:25 sp_fennel:25 sp_fenugreek:25 sp_mustard:25 | bengali five seed | 100 g
Sambar powder | sp_coriander:30 sp_cayenne:20 sp_cumin:15 sp_fenugreek:10 sp_pepper:10 sp_mustard:5 sp_turmeric:5 red_lentils:5 | sambar masala | 100 g
Biryani masala | sp_coriander:20 sp_cumin:15 sp_cinnamon:12 sp_cardamom:12 sp_cloves:8 sp_pepper:10 sp_nutmeg:5 sp_mace:5 sp_bay:5 sp_ginger:8 | biryani spice | 100 g
Mixed spice | sp_cinnamon:40 sp_nutmeg:20 sp_allspice:20 sp_ginger:10 sp_cloves:10 | british mixed spice; pudding spice | 100 g
Shawarma spice blend | sp_cumin:20 sp_coriander:15 sp_paprika:20 sp_turmeric:10 sp_cinnamon:10 sp_pepper:10 sp_garlic:10 sp_cloves:5 | shawarma seasoning | 100 g
Adobo seasoning, dry | sp_garlic:30 sp_onion:15 sp_oregano:15 sp_pepper:10 sp_turmeric:5 salt:25 | latin adobo seasoning; all purpose seasoning | 100 g
Seafood seasoning | sp_celery_seed:30 sp_paprika:25 sp_mustard:10 sp_pepper:10 sp_cayenne:5 sp_bay:5 sp_ginger:5 sp_mace:5 salt:5 | old bay style; crab boil seasoning | 100 g
Dukkah | hazelnut:40 sesame:25 sp_coriander:15 sp_cumin:10 sp_pepper:5 salt:5 | duqqa; egyptian nut spice | 100 g
Pepper soup spice | calabash_nutmeg:40 sp_ginger:20 sp_cayenne:20 sp_cloves:10 sp_pepper:10 | nigerian pepper soup seasoning; ehuru blend | 100 g
Curry powder, Caribbean | sp_turmeric:30 sp_coriander:25 sp_cumin:15 sp_fenugreek:8 sp_allspice:7 sp_ginger:7 sp_pepper:5 sp_cayenne:3 | jamaican curry powder; trini curry | 100 g
Garam masala, Pakistani | sp_cumin:20 sp_coriander:20 sp_cardamom:15 sp_pepper:15 sp_cinnamon:10 sp_cloves:10 sp_nutmeg:5 sp_bay:5 | pakistani garam masala | 100 g
Chili lime seasoning | sp_chili_powder:50 sp_cayenne:10 sp_garlic:10 salt:30 | tajin style | 100 g
Taco spice mix, homemade | sp_chili_powder:35 sp_cumin:25 sp_paprika:15 sp_garlic:8 sp_onion:8 sp_oregano:5 salt:4 | homemade taco seasoning | 100 g
Barbecue dry rub | brown_sugar:30 sp_paprika:25 sp_garlic:10 sp_onion:10 sp_pepper:10 sp_chili_powder:10 salt:5 | bbq rub | 100 g
Steak seasoning | sp_pepper:35 sp_garlic:20 sp_onion:15 sp_coriander:10 sp_paprika:10 salt:10 | montreal style steak spice | 100 g
Pumpkin spice, homemade | sp_cinnamon:50 sp_ginger:20 sp_nutmeg:15 sp_cloves:10 sp_allspice:5 | pumpkin pie spice homemade | 100 g
Soumbala seasoning | soumbala:80 sp_cayenne:10 salt:10 | dawadawa; iru; netetu seasoning | 100 g
`, SPICE_PORTIONS);
SPICES(`
Harissa paste | chili:50 olive_oil:20 garlic:10 sp_cumin:5 sp_coriander:5 sp_caraway:5 salt:5 | harissa; north african chili paste | 100 g
Chimichurri | parsley:40 olive_oil:40 vinegar:10 garlic:5 sp_oregano:3 sp_cayenne:2 | chimichurri sauce | 100 g
Green seasoning, Caribbean | coriander:30 spring_onion:25 thyme_fresh:10 garlic:15 green_pepper:20 | trini green seasoning; bajan seasoning | 100 g
Jerk marinade, wet | onion:30 chili:15 sp_allspice:5 sp_thyme:3 soy:15 lime:10 brown_sugar:7 garlic:5 oil:10 | jerk paste | 100 g
Thai red curry paste | chili:35 onion:20 garlic:12 lemongrass:12 ginger:8 dried_shrimp:5 sp_coriander:4 sp_cumin:2 salt:2 | red curry paste | 100 g
Ginger garlic paste | ginger:50 garlic:45 oil:5 | adrak lehsun paste | 100 g
Niter kibbeh | butter:90 sp_fenugreek:2 sp_cumin:2 sp_cardamom:2 sp_turmeric:2 garlic:2 | ethiopian spiced butter | 100 g
Pepper mix, Nigerian | chili:40 red_pepper:40 onion:20 | ata lilo; blended pepper | 100 g
`, PASTE_PORTIONS);

// ======================= MORE BREAKFASTS AND SNACKS =======================
L('Worldwide breakfast', 'Breakfast', WW, `
Oatmeal with dates and walnuts | oats:50 milk:200 dates:20 walnuts:10 | date porridge | bowl
Oatmeal with mango | oats:50 milk:200 mango:80 | mango porridge | bowl
Oatmeal with almond butter | oats:50 milk:200 almonds:15 banana:50 | almond oats | bowl
Oatmeal with cocoa and peanut butter | oats:50 milk:200 cocoa_powder:6 peanut_butter:15 | chocolate pb oats | bowl
Oatmeal with pumpkin and spice | oats:50 milk:180 pumpkin:60 sp_cinnamon:1 maple:10 | pumpkin spice oats | bowl
Oatmeal with coconut milk | oats:50 coconut_milk:80 water:150 banana:50 | coconut porridge | bowl
Oatmeal with soy milk and berries | oats:50 soy_milk:200 blueberries:50 | vegan berry oats | bowl
Oatmeal with egg whites | oats:50 water:200 egg_white:100 blueberries:40 | egg white oats | bowl
Oatmeal with yogurt and honey | oats:50 milk:150 yogurt:80 honey:10 | yogurt porridge | bowl
Steel-cut oats with milk | oats:50 milk:150 water:100 | steel cut porridge | bowl
Overnight oats with mango and coconut | oats:50 coconut_milk:60 yogurt:80 mango:60 | tropical overnight oats | jar
Overnight oats with chocolate | oats:50 milk:120 cocoa_powder:6 yogurt:80 maple:10 | chocolate overnight oats | jar
Overnight oats with apple pie spice | oats:50 milk:120 apple:60 sp_cinnamon:1 yogurt:60 | apple pie overnight oats | jar
Overnight oats with chia and berries | oats:40 chia:10 milk:150 raspberries:50 | chia overnight oats | jar
Banana oat pancakes | oats:50 banana:80 egg:50 | 3 ingredient pancakes | stack (3)
Oat waffles | oats:40 flour:20 egg:30 milk:60 oil:5 | oatmeal waffles | serving (2)
Buttermilk pancakes | flour:60 buttermilk:100 egg:25 butter:10 sugar:8 | buttermilk pancake stack | stack (3)
Blueberry pancakes | flour:60 milk:90 egg:25 blueberries:50 butter:8 | blueberry pancake stack | stack (3)
Chocolate chip pancakes | flour:60 milk:90 egg:25 dark_choc:15 butter:8 | choc chip pancakes | stack (3)
Vegan pancakes | flour:60 soy_milk:100 oil:8 sugar:8 | egg-free pancakes | stack (3)
Cottage cheese pancakes | cottage:100 egg:50 oats:30 | high protein pancakes | stack (3)
Sweet potato pancakes | sweet_potato:100 egg:50 flour:20 | sweet potato flapjacks | stack (3)
Breakfast quesadilla | flour_tortilla:70 egg_scrambled:100 cheddar:25 salsa:20 | egg quesadilla | quesadilla
Breakfast tacos | corn_tortilla:60 egg_scrambled:100 cheddar:20 salsa:30 | egg tacos | serving (2)
Breakfast wrap with egg and spinach | flour_tortilla:70 egg_scrambled:100 spinach:30 feta:20 | spinach egg wrap | wrap
Egg muffins with vegetables | egg:150 red_pepper:30 spinach:20 onion:15 cheddar:15 | egg bites | serving (3)
Shakshuka with bread | egg:100 tomato_canned:150 red_pepper:40 onion:30 olive_oil:10 bread:60 | eggs in tomato sauce | plate
Green shakshuka | egg:100 spinach:100 kale:50 feta:20 olive_oil:10 | green eggs skillet | plate
Eggs and avocado on rye | rye_bread:60 egg_poached:100 avocado:60 | avocado eggs rye | plate
Smoked salmon and scrambled eggs | egg_scrambled:120 smoked_salmon:50 bread:40 | salmon eggs | plate
Turkey sausage and eggs | turkey_mince:80 egg_scrambled:100 | turkey breakfast | plate
Egg fried bread | bread:60 egg:50 oil:10 | eggy bread savory | serving (2 slices)
Steak and eggs | beef_sirloin:150 egg_fried:100 | steak eggs | plate
Hash with eggs and peppers | potato:150 red_pepper:40 onion:30 egg_fried:100 oil:10 | breakfast hash | plate
Sweet potato hash | sweet_potato:150 onion:30 egg_fried:100 oil:10 | sweet potato breakfast hash | plate
Avocado and tomato toast | bread:60 avocado:60 tomato:50 | avo tomato toast | serving (2 slices)
Ricotta toast with honey | bread:60 ricotta:60 honey:10 | ricotta honey toast | serving (2 slices)
Cream cheese and jam toast | bread:60 cream_cheese:30 jam:15 | cream cheese toast | serving (2 slices)
Hummus toast | bread:60 hummus:50 cucumber:30 | hummus on toast | serving (2 slices)
Banana toast with cinnamon | bread:60 banana:80 sp_cinnamon:1 honey:8 | banana cinnamon toast | serving (2 slices)
Tomato toast | bread:60 tomato:80 olive_oil:8 | tomato on toast | serving (2 slices)
Sardines on toast | bread:60 sardine:80 | sardine toast | plate
Peanut butter bagel with banana | bagel:100 peanut_butter:25 banana:60 | pb banana bagel | bagel
Bagel with egg and avocado | bagel:100 egg_fried:50 avocado:40 | avocado egg bagel | bagel
Bagel with turkey and cheese | bagel:100 turkey:50 swiss:20 | turkey bagel | bagel
Bagel with tuna | bagel:100 tuna:70 mayo:15 | tuna bagel | bagel
Cinnamon raisin bagel with butter | bagel:100 raisins:15 butter:10 | raisin bagel | bagel
Bagel with jam | bagel:100 jam:25 | jam bagel | bagel
Everything bagel with cream cheese | bagel:100 sesame:5 cream_cheese:30 | everything bagel | bagel
English muffin with peanut butter | english_muffin:60 peanut_butter:20 | pb english muffin | muffin
English muffin with egg | english_muffin:60 egg_fried:50 | egg muffin | muffin
Croissant with ham and egg | croissant:60 ham_slice:30 egg_fried:50 | breakfast croissant | croissant
Croissant with chocolate spread | croissant:60 nutella:20 | chocolate croissant spread | croissant
Granola with milk and banana | granola:50 milk:200 banana:60 | granola banana | bowl
Granola with yogurt and berries | granola:40 greek_yogurt:150 blueberries:40 strawberries:40 | berry granola bowl | bowl
Muesli with yogurt | oats:40 raisins:10 almonds:10 yogurt:150 | muesli yogurt | bowl
Cornflakes with banana | cornflakes:30 milk:200 banana:60 | cereal and banana | bowl
Bran-style cereal with milk | oats:30 raisins:15 milk:200 | bran cereal | bowl
Rice porridge with egg | rice:100 water:200 egg:50 soy:5 | savory rice porridge | bowl
Millet porridge | millet:150 milk:100 sugar:8 | millet breakfast porridge | bowl
Quinoa porridge with berries | quinoa:120 milk:120 blueberries:40 maple:8 | quinoa berry porridge | bowl
Buckwheat porridge with milk | buckwheat:150 milk:120 butter:5 | grechka with milk | bowl
Teff porridge | teff:150 milk:100 honey:8 | teff breakfast | bowl
Sorghum porridge | sorghum:50 water:200 milk:60 sugar:8 | sorghum breakfast porridge | bowl
Amaranth porridge | amaranth:150 milk:100 honey:8 | amaranth breakfast | bowl
Chia pudding with mango | chia:30 coconut_milk:60 milk:120 mango:60 | mango chia | jar
Chia pudding with berries | chia:30 milk:180 raspberries:40 honey:8 | berry chia pudding | jar
Greek yogurt with granola and honey | greek_yogurt:170 granola:30 honey:10 | yogurt granola honey | bowl
Skyr bowl with fruit | greek_yogurt:170 banana:50 strawberries:40 | high protein yogurt bowl | bowl
Cottage cheese with tomato and pepper | cottage:150 tomato:60 sp_pepper:0.5 | savory cottage cheese | bowl
Cottage cheese on toast | bread:60 cottage:100 | cottage cheese toast | serving (2 slices)
Fruit plate | apple:80 orange:100 banana:80 grapes:60 | breakfast fruit | plate
Papaya with lime | papaya:200 lime:5 | papaya breakfast | plate
Melon and yogurt | cantaloupe:150 yogurt:100 | melon yogurt | bowl
Grapefruit-style citrus bowl | orange:200 honey:5 | citrus breakfast bowl | bowl
Breakfast smoothie with oats | oats:30 banana:80 milk:200 peanut_butter:10 | oat breakfast shake | glass
Protein smoothie bowl | banana:100 greek_yogurt:150 blueberries:50 granola:20 | protein bowl | bowl
Tofu breakfast burrito | flour_tortilla:70 tofu:100 black_beans:50 salsa:30 avocado:30 | vegan breakfast burrito | burrito
Vegan banana oat muffins | oats:30 flour:20 banana:50 maple:10 oil:8 | egg-free oat muffins | muffin
Peanut butter oat bars | oats:40 peanut_butter:20 honey:10 | breakfast bars | bar
Breakfast cookies | oats:30 banana:40 raisins:10 peanut_butter:10 | oat cookies breakfast | serving (2)
Zucchini bread | flour:35 zucchini:30 sugar:18 oil:12 egg:12 | courgette loaf | slice
Pumpkin bread | flour:35 pumpkin:35 sugar:20 oil:12 egg:12 sp_cinnamon:1 | pumpkin loaf | slice
Cinnamon raisin toast | bread:60 raisins:10 butter:8 sp_cinnamon:1 | raisin toast | serving (2 slices)
Sausage biscuit | flour:50 butter:15 buttermilk:30 sausage:50 | breakfast biscuit sandwich | biscuit
Egg and cheese biscuit | flour:50 butter:15 buttermilk:30 egg_fried:50 cheddar:20 | egg cheese biscuit | biscuit
`);
L('Worldwide snacks and sides', 'Snack', WW, `
Hummus with pita | hummus:80 pita:60 | pita and hummus | serving
Hummus with vegetables | hummus:80 carrots_raw:60 cucumber:60 red_pepper:50 | crudites and hummus | serving
Tzatziki with pita | yogurt:80 cucumber:30 garlic:2 olive_oil:5 pita:60 | pita and tzatziki | serving
Baba ganoush with pita | eggplant:120 tahini:15 olive_oil:8 lemon:5 pita:60 | eggplant dip pita | serving
Guacamole with vegetables | guacamole:80 carrots_raw:60 cucumber:60 | veggie guac | serving
Cheese cubes | cheddar:40 | cheddar cubes | serving
Cheese and apple | cheddar:30 apple:120 | apple and cheese | serving
Cheese and grapes | cheddar:30 grapes:100 | grapes and cheese | serving
String cheese | mozzarella:28 | mozzarella stick snack | stick
Crackers with peanut butter | crackers:25 peanut_butter:20 | pb crackers | serving
Crackers with hummus | crackers:25 hummus:40 | crackers and hummus | serving
Rice cakes with avocado | rice_cake:20 avocado:50 | avocado rice cake | serving (2)
Rice cakes with cottage cheese | rice_cake:20 cottage:60 | cottage rice cake | serving (2)
Rice cake with chocolate spread | rice_cake:20 nutella:15 | chocolate rice cake | serving (2)
Almonds, handful | almonds:30 | almonds | handful (30 g)
Cashews, handful | cashews:30 | cashew nuts | handful (30 g)
Peanuts, handful | peanuts:30 | roasted peanuts | handful (30 g)
Walnuts, handful | walnuts:30 | walnut halves | handful (30 g)
Pistachios, handful | pistachio:30 | pistachio nuts | handful (30 g)
Spiced roasted nuts | almonds:15 cashews:15 peanuts:10 oil:3 sp_paprika:0.5 | spiced nuts | handful (43 g)
Dried fruit mix | raisins:20 apricot_dried:20 dates:20 | dried fruit | handful (60 g)
Dates with peanut butter | dates:40 peanut_butter:15 | stuffed dates | serving (3)
Dates with almonds | dates:40 almonds:10 | almond stuffed dates | serving (3)
Banana and nuts | banana:120 walnuts:15 | banana walnut snack | serving
Orange slices | orange:150 | orange | serving
Apple slices with cinnamon | apple:150 sp_cinnamon:0.5 | cinnamon apple | serving
Frozen grapes | grapes:150 | grapes snack | cup
Berries bowl | strawberries:80 blueberries:60 raspberries:40 | mixed berries | bowl
Fruit skewers | strawberries:50 pineapple:50 grapes:50 melon_seed:0 | fruit kebabs | serving (3)
Yogurt with berries | yogurt:150 blueberries:50 | berry yogurt | pot
Greek yogurt with honey | greek_yogurt:170 honey:12 | honey greek yogurt | pot
Kefir with fruit | kefir:200 strawberries:50 | kefir fruit | glass
Protein yogurt bowl with nuts | greek_yogurt:170 almonds:15 | yogurt and almonds | bowl
Hard boiled eggs with salt | egg_boiled:100 salt:0.5 | two boiled eggs | serving (2)
Egg and cheese snack plate | egg_boiled:50 cheddar:25 cucumber:50 | protein snack box | plate
Turkey roll-ups | turkey:60 cheddar:20 lettuce:10 | turkey cheese roll | serving (3)
Ham and cheese roll-ups | ham_slice:50 swiss:20 | ham roll ups | serving (3)
Tuna with crackers | tuna:80 crackers:25 | tuna crackers | serving
Edamame with chili | edamame:150 sp_cayenne:0.5 salt:1 | spicy edamame | bowl
Roasted seaweed snack | laver:5 sesame_oil:1 | seaweed snack | pack
Kale chips | kale_raw:60 olive_oil:5 salt:0.5 | baked kale crisps | bowl
Baked sweet potato chips | sweet_potato:120 oil:6 | sweet potato crisps | bowl
Plantain chips | green_plantain:100 oil:15 salt:1 | chifles; plantain crisps | bag
Cassava chips | cassava:100 oil:15 salt:1 | yuca chips | bag
Pita chips | pita:50 olive_oil:5 | baked pita crisps | serving
Homemade tortilla chips | corn_tortilla:60 oil:10 salt:1 | baked tortilla chips | serving
Air-popped popcorn | popcorn:25 | plain popcorn | bowl
Sweet and salty popcorn | popcorn:25 sugar:8 butter:5 salt:0.5 | kettle corn | bowl
Cinnamon popcorn | popcorn:25 butter:5 sugar:5 sp_cinnamon:0.5 | cinnamon sugar popcorn | bowl
Chocolate rice cakes | rice_cake:20 dark_choc:15 | chocolate topped rice cake | serving (2)
Dark chocolate squares | dark_choc:25 | dark chocolate | serving (25 g)
Chocolate almonds | almonds:20 dark_choc:15 | choc almonds | handful
Peanut butter balls | peanut_butter:30 oats:20 honey:10 | pb bites | serving (3)
Coconut energy balls | dates:30 coconut_meat:15 almonds:15 | coconut bliss balls | serving (3)
Protein bar, homemade | oats:30 peanut_butter:20 greek_yogurt:30 honey:10 | homemade protein bar | bar
Granola bites | granola:40 peanut_butter:10 | granola clusters | serving
Banana bread slice with butter | flour:35 banana:40 sugar:15 butter:15 egg:10 | buttered banana bread | slice
Toast with honey | bread:60 honey:15 butter:5 | honey toast | serving (2 slices)
Mini pizza on pita | pita:60 marinara:30 mozzarella:30 | pita pizza | piece
Cheese quesadilla snack | flour_tortilla:40 cheddar:30 | mini quesadilla | piece
Pigs in blankets | sausage:60 puff_pastry:30 | sausage rolls mini | serving (4)
Chicken wings, baked | wing:150 | baked wings | serving (5)
Spicy chicken bites | chicken_breast:100 flour:10 oil:8 sp_cayenne:1 | chicken bites | serving
Meatballs snack | beef_mince:100 breadcrumbs:10 egg:10 | cocktail meatballs | serving (5)
Shrimp skewers | shrimp:100 olive_oil:5 garlic:2 | grilled prawn skewers | serving (2)
Falafel with tahini | chickpeas:100 flour:10 oil:15 tahini:15 | falafel snack | serving (4)
Samosas, vegetable | flour:50 potato:60 peas:20 oil:15 | veg samosa | serving (2)
Spring rolls, chicken | flour:40 chicken_mince:40 cabbage:30 carrots:15 oil:12 | chicken spring rolls | serving (3)
Vegetable pakora | chickpea_flour:40 onion:40 spinach:20 potato:30 oil:15 | bhaji fritters | serving (4)
Corn fritters | corn_canned:80 flour:25 egg:20 oil:12 | sweetcorn fritters | serving (3)
Zucchini fritters | zucchini:120 flour:20 egg:20 feta:15 oil:12 | courgette fritters | serving (3)
Potato croquettes | potato:120 flour:10 egg:15 breadcrumbs:15 oil:12 | croquettes | serving (3)
Cheese straws | puff_pastry:40 cheddar:20 | cheese twists | serving (3)
Pretzels, soft | flour:80 butter:5 salt:1 | soft pretzel | pretzel
Bruschetta with mushrooms | baguette:60 mushrooms:60 olive_oil:8 garlic:2 | mushroom crostini | serving (2)
Caprese skewers | mozzarella:50 tomato:60 basil:2 balsamic:5 | caprese bites | serving (4)
Stuffed peppers with cheese | red_pepper:120 cream_cheese:40 | stuffed mini peppers | serving
Cucumber bites with cream cheese | cucumber:100 cream_cheese:30 | cucumber rounds | serving
Pickles | pickles:60 | dill pickles | serving
Olives | olives:40 | marinated olives | serving
Coconut chunks | coconut_meat:50 | fresh coconut | serving
Sugarcane sticks | sugarcane:150 | sugar cane | serving
Roasted corn | corn:150 | grilled corn | cob
Boiled peanuts | peanuts:60 water:40 salt:1 | salted boiled peanuts | serving
Roasted plantain | ripe_plantain:150 | roast plantain | serving
`);
// ---- breakfasts and snacks country by country ----
X('Nigeria', 'Nigerian', AF, `
Akara and ogi | cowpeas:120 oil:20 onion:15 cornmeal:40 water:200 sugar:8 | akara and pap; akara and akamu | plate
Bread and egg (Nigerian) | bread:80 egg:100 onion:15 tomato:20 oil:8 | bread and fried egg | plate
Yam and egg sauce | yam:250 egg:100 tomato:60 onion:20 oil:12 | boiled yam and egg | plate
Plantain and egg | plantain_fried:150 egg_scrambled:100 | dodo and egg | plate
Custard and akara | milk:150 cornstarch:20 sugar:10 cowpeas:100 oil:15 | custard with akara | plate
Moi moi and ogi | cowpeas:120 oil:12 red_pepper:20 cornmeal:40 water:200 | moin moin and pap; moi moi and akamu | plate
Agege bread with butter | bread:120 butter:10 | agege bread | serving (2 slices)
Bread and beans | bread:80 cowpeas:150 palm_oil:12 | ewa agoyin and bread | plate
Puff puff | flour:60 sugar:12 oil:20 water:35 | puff-puff | serving (4)
Chin chin | flour:50 sugar:12 butter:8 egg:8 oil:12 | chinchin | handful (50 g)
Plantain chips (Nigerian) | green_plantain:100 oil:15 | ipekere | bag
Kuli kuli | peanuts:50 oil:5 | groundnut cake | portion
Coconut candy | coconut_meat:50 sugar:25 | coconut sweet | serving (3)
Boiled groundnuts | peanuts:60 water:40 salt:1 | boiled peanuts nigeria | serving
Roasted corn and coconut | corn:150 coconut_meat:40 | corn and coconut | serving
Roasted corn and ube | corn:150 avocado:60 | corn and pear | serving
Meat pie (Nigerian) | flour:60 butter:20 beef_mince:40 potato:20 carrots:10 | nigerian meat pie | pie
Fish roll | flour:50 oil:15 sardine:30 | nigerian fish roll | roll
Sausage roll (Nigerian) | flour:50 butter:15 sausage:30 | gala style sausage roll | roll
Buns (Nigerian) | flour:60 sugar:12 oil:15 egg:10 | nigerian buns | serving (2)
Egg roll (Nigerian) | flour:50 oil:15 egg_boiled:50 sugar:5 | nigerian egg roll | roll
Zobo with pineapple | roselle:10 pineapple:60 sugar:20 water:250 | zobo drink | glass
Kunu | millet:40 ginger:3 sugar:15 water:250 | kunu zaki | glass
Tiger nut drink | coconut_meat:20 dates:20 water:250 | kunun aya | glass
`);
X('Ghana', 'Ghanaian', AF, `
Koko with bread | millet:40 water:250 sugar:12 bread:60 | hausa koko and bread | bowl
Tea bread with egg | bread:80 egg_fried:50 | ghana breakfast | plate
Oblayo | cornmeal:50 water:200 sugar:10 milk:50 | corn porridge ghana | bowl
Bofrot | flour:60 sugar:12 oil:20 | ghana doughnut | serving (3)
Plantain chips (Ghanaian) | green_plantain:100 oil:15 | chips ghana | bag
Nkate cake | peanuts:40 sugar:25 | peanut brittle ghana | piece
Kose | cowpeas:100 oil:15 onion:15 | koose | serving (4)
Ghana meat pie | flour:60 butter:20 beef_mince:40 onion:10 | ghana pie | pie
Roasted plantain with peanuts | ripe_plantain:150 peanuts:30 | kofi brokeman | serving
Asaana | corn:50 sugar:20 water:250 | caramelized corn drink | glass
`);
X('Kenya', 'Kenyan', AF, `
Mandazi with chai | flour:60 sugar:10 coconut_milk:20 oil:15 black_tea:150 milk:100 | chai and mandazi | serving
Uji | millet:40 water:250 sugar:10 lemon:3 | kenyan porridge | bowl
Smocha | flour:50 oil:10 sausage:50 tomato:20 onion:10 | chapati sausage roll | roll
Rolex (East African) | flour:60 oil:10 egg:100 cabbage:30 tomato:20 | chapati egg roll | roll
Bhajia | potato:150 chickpea_flour:25 oil:15 | kenyan potato bhajia | portion
Mutura snack | beef_mince:80 liver:20 onion:10 | street sausage | portion
Viazi karai | potato:150 chickpea_flour:20 oil:15 turmeric:1 | battered potatoes | portion
Roasted maize | corn:150 lemon:3 sp_cayenne:0.5 | mahindi choma | cob
Samosa (Kenyan) | flour:40 beef_mince:50 onion:15 oil:15 | kenyan samosa | serving (2)
`);
X('Ethiopia', 'Ethiopian', AF, `
Chechebsa | flour:80 butter:20 chili_powder:2 honey:10 | kita firfir | plate
Ful (Ethiopian) | fava:200 tomato:30 onion:20 butter:10 egg:50 | ethiopian ful breakfast | plate
Enkulal firfir | egg:120 tomato:40 onion:30 butter:10 chili:3 | ethiopian scrambled eggs | plate
Kolo | sorghum:40 peanuts:20 | roasted barley snack | handful
Dabo kolo | flour:40 oil:5 sugar:3 sp_cayenne:0.5 | ethiopian crunchy snack | handful
Sambusa (Ethiopian) | flour:40 lentils:50 onion:15 oil:15 | lentil sambusa | serving (2)
`);
X('South Africa', 'South African', AF, `
Mieliepap with milk and sugar | cornmeal:60 water:200 milk:80 sugar:10 | breakfast pap | bowl
Maltabella-style sorghum porridge | sorghum:50 water:200 milk:80 sugar:10 | sorghum breakfast | bowl
Rusks with coffee | flour:40 butter:12 sugar:10 buttermilk:15 coffee:200 milk:30 | beskuit | serving (2 rusks)
Boerewors roll | sausage:100 roll:70 onion:20 tomato:20 | boerie roll | roll
Vetkoek with apricot jam | flour:70 oil:20 jam:20 | vetkoek and jam | serving
Droëwors | beef:40 | dried sausage | portion (40 g)
Bunny chow, quarter | bread:150 chicken_thigh:100 potato:50 curry:4 oil:10 | quarter bunny | serving
`);
X('Jamaica', 'Jamaican', NA, `
Callaloo and boiled dumplings | spinach:120 onion:15 oil:8 flour:60 water:30 | jamaican breakfast callaloo | plate
Ackee and saltfish with fried dumplings | ackee:120 salt_cod:80 onion:20 oil:10 flour:70 | jamaican national breakfast | plate
Mackerel rundown with green banana | mackerel:100 coconut_milk:60 green_plantain:150 | rundown breakfast | plate
Liver and onions with dumplings | liver:120 onion:40 oil:8 flour:60 | jamaican liver breakfast | plate
Fried plantain and eggs | plantain_fried:150 egg_fried:100 | plantain breakfast | plate
Oats porridge (Jamaican) | oats:50 milk:150 condensed:20 sp_nutmeg:0.5 sp_cinnamon:0.5 | jamaican oats | bowl
Banana porridge (Jamaican) | green_plantain:100 milk:150 condensed:20 sp_nutmeg:0.5 | green banana porridge | bowl
Plantain porridge | green_plantain:100 milk:150 condensed:20 sp_cinnamon:0.5 | jamaican plantain porridge | bowl
Fried bread and butter | bread:80 butter:10 | hard dough fried | serving (2 slices)
Jamaican spice bun with cheese | flour:60 molasses:15 raisins:15 brown_sugar:10 cheddar:30 | bun and cheese | serving
Coconut drops | coconut_meat:40 brown_sugar:25 ginger:2 | jamaican coconut drops | piece
Tamarind balls | tamarind:30 sugar:25 | tambrin balls | serving (2)
Peanut drops | peanuts:30 brown_sugar:20 | jamaican peanut brittle | piece
Banana chips (Jamaican) | green_plantain:100 oil:15 | jamaican banana chips | bag
Toto | flour:40 coconut_meat:20 brown_sugar:20 butter:10 | jamaican coconut cake | piece
Coconut water with jelly | coconut_water:300 coconut_meat:40 | jelly coconut | coconut
`);
X('Trinidad and Tobago', 'Trinidadian', NA, `
Doubles with channa | flour:60 oil:15 chickpeas:80 curry:3 | trini doubles | serving
Sada roti with tomato choka | flour:80 water:40 tomato:100 onion:15 oil:8 | sada roti and choka | plate
Sada roti with baigan choka | flour:80 water:40 eggplant:150 oil:8 garlic:3 | roti and baigan choka | plate
Saheena | spinach:40 chickpea_flour:40 flour:15 oil:15 | dasheen fritters | serving (3)
Kurma (Trinidad) | flour:50 sugar:20 butter:10 | trini kurma sweet | serving
Tamarind ball (Trinidad) | tamarind:30 sugar:25 | trini tamarind ball | serving (2)
`);
X('Canada', 'Canadian', NA, `
Back bacon and eggs | pork_loin:80 egg_fried:100 bread:40 | peameal breakfast | plate
Maple oatmeal | oats:50 milk:200 maple:15 | maple porridge | bowl
Blueberry bannock | flour:60 butter:10 milk:30 blueberries:30 | berry bannock | piece
Maple butter tart | pie_crust:30 brown_sugar:20 butter:8 maple:10 egg:8 raisins:8 | mini butter tart | tart
Ketchup chips-style crisps | potato:80 oil:15 ketchup:5 | ketchup crisps homemade | bag
Timbit-style doughnut holes | flour:30 sugar:8 oil:10 | doughnut holes | serving (4)
`);
X('United States of America', 'American', NA, `
Bacon, egg and cheese sandwich | roll:70 bacon:20 egg_fried:50 cheddar:20 | bec sandwich; bodega breakfast | sandwich
Sausage, egg and cheese biscuit | flour:50 butter:15 buttermilk:30 sausage:50 egg_fried:50 cheddar:20 | sec biscuit | biscuit
Denver omelette | egg:120 ham:40 green_pepper:30 onion:20 cheddar:20 butter:8 | western omelet | omelette
Eggs Benedict | english_muffin:60 ham_slice:40 egg_poached:100 butter:20 egg:15 | eggs benny | plate
Eggs Florentine | english_muffin:60 spinach:60 egg_poached:100 butter:20 egg:15 | eggs florentine | plate
Breakfast skillet | potato:150 sausage:50 egg_fried:100 cheddar:25 onion:20 | skillet breakfast | plate
Grits and eggs | cornmeal:50 water:200 butter:10 egg_scrambled:100 | grits breakfast | plate
Cheese grits | cornmeal:50 water:180 cheddar:30 butter:10 | cheesy grits | bowl
Chicken biscuit | flour:50 butter:15 buttermilk:30 chicken_fried:80 | fried chicken biscuit | biscuit
Pop-tart-style toaster pastry | pie_crust:40 jam:20 icing_sugar:8 | toaster pastry | pastry
Peanut butter crackers | crackers:25 peanut_butter:20 | pb crackers sandwich | pack
Ants on a log with raisins | celery_raw:100 peanut_butter:30 raisins:15 | ants on a log | serving
Chex-style snack mix | cornflakes:25 peanuts:15 crackers:10 butter:8 worcestershire:2 | party mix | cup
Buffalo cauliflower bites | cauliflower:150 flour:15 oil:12 sp_cayenne:1 | cauliflower wings | serving
Jalapeño poppers | green_pepper:100 cream_cheese:40 cheddar:15 breadcrumbs:10 | poppers | serving (4)
Pigs in a blanket | sausage:60 flour:30 butter:10 | crescent dogs | serving (4)
Beef jerky snack | beef:40 soy:3 | jerky | bag (40 g)
`);
X('United Kingdom', 'British', EUR, `
Porridge with golden syrup | oats:50 milk:200 sugar:15 | scottish porridge syrup | bowl
Bacon roll | roll:70 bacon:40 ketchup:10 | bacon bap; bacon butty roll | roll
Sausage and egg muffin | english_muffin:60 sausage:50 egg_fried:50 | sausage egg muffin | muffin
Kippers on toast | kipper:120 bread:60 butter:8 | kippers breakfast | plate
Vegetarian fry-up | egg_fried:100 baked_beans:100 mushrooms:60 tomato:60 bread:30 | veggie full breakfast | plate
Marmite-style yeast spread on toast | bread:60 butter:8 vegemite:5 | yeast extract toast | serving (2 slices)
Hot cross bun with butter | flour:50 sugar:8 raisins:10 butter:15 | hot cross bun | bun
Teacake with butter | flour:50 sugar:8 raisins:10 butter:10 | toasted teacake | teacake
Digestive-style biscuits | flour:20 oats:5 butter:8 sugar:6 | digestive biscuits | serving (2)
Pork pie | pie_crust:60 pork_shoulder:50 | pork pie | pie
Cheese and pickle sandwich | bread:70 cheddar:40 pickles:20 | cheese pickle sarnie | sandwich
Crisp sandwich | bread:70 butter:8 potato:20 oil:8 | crisp butty | sandwich
`);
X('France', 'French', EUR, `
Tartine with butter and jam | baguette:80 butter:10 jam:20 | tartine beurre confiture | serving
Croissant and café au lait | croissant:60 coffee:150 milk:100 | french breakfast | serving
Pain aux raisins | croissant:60 raisins:15 milk:20 sugar:8 | raisin swirl | pastry
Chausson aux pommes | puff_pastry:60 apple:50 sugar:8 | apple turnover | pastry
Brioche with chocolate | flour:50 butter:15 egg:15 sugar:8 dark_choc:10 | pain brioche chocolat | serving
Œufs cocotte | egg:100 cream:30 butter:5 | baked eggs in cream | ramekin
Gougères | flour:20 butter:12 egg:20 swiss:15 | cheese puffs | serving (4)
`);
X('Spain', 'Spanish', EUR, `
Tostada con tomate y aceite | baguette:70 tomato:50 olive_oil:10 | spanish breakfast toast | serving
Churros con chocolate (breakfast) | flour:50 oil:20 sugar:8 milk:120 dark_choc:20 | churros breakfast | serving
Tortilla de patatas pintxo | potato:80 egg:40 onion:15 olive_oil:10 baguette:30 | tortilla pincho | piece
Magdalenas | flour:25 sugar:20 oil:12 egg:15 | spanish muffins | serving (2)
Jamón and cheese bocadillo | baguette:90 ham:40 swiss:20 | bocadillo | sandwich
`);
X('Italy', 'Italian', EUR, `
Cornetto with cappuccino | croissant:60 coffee:60 milk:120 | italian breakfast | serving
Fette biscottate with jam | bread:30 jam:20 | rusks with jam | serving (3)
Maritozzo | flour:50 sugar:10 butter:10 cream:40 | cream bun | bun
Focaccia slice | flour:70 olive_oil:15 salt:1 | focaccia | slice
Crostini with olive tapenade | baguette:50 olives:30 olive_oil:5 | olive crostini | serving (3)
Grissini with prosciutto | flour:30 olive_oil:5 ham:30 | breadsticks and ham | serving
`);
X('Germany', 'German', EUR, `
Brötchen with butter and jam | roll:60 butter:10 jam:20 | german breakfast roll | roll
Brötchen with cheese and ham | roll:60 butter:8 swiss:20 ham_slice:20 | belegtes brötchen | roll
Müsli with yogurt (German) | oats:40 almonds:10 raisins:10 yogurt:150 | german muesli | bowl
Quark with fruit | cottage:150 strawberries:60 honey:8 | quark bowl | bowl
Bauernfrühstück | potato:180 egg:100 bacon:20 onion:30 oil:10 | farmers breakfast | plate
Pretzel with butter | flour:80 butter:10 salt:1 | butterbrezel | pretzel
`);
X('Netherlands', 'Dutch', EUR, `
Ontbijtkoek | flour:30 rye_bread:10 sugar:20 sp_cinnamon:1 | dutch spice cake | slice
Uitsmijter | bread:60 egg_fried:100 ham_slice:30 cheddar:20 | open egg sandwich | plate
Stroopwafel | flour:20 butter:8 sugar:8 molasses:8 | syrup waffle | waffle
Bitterballen | beef:30 flour:12 butter:8 milk:30 breadcrumbs:12 oil:10 | dutch meatballs snack | serving (4)
`);
X('Poland', 'Polish', EUR, `
Twarożek on bread | rye_bread:60 cottage:100 spring_onion:10 | polish cottage cheese spread | serving
Jajecznica | egg:150 butter:10 onion:15 | polish scrambled eggs | plate
Owsianka | oats:50 milk:200 apple:50 | polish porridge | bowl
Obwarzanek | flour:80 sesame:5 | krakow bagel | ring
`);
X('Russia', 'Russian', EUR, `
Tvorog with sour cream | cottage:150 sour_cream:30 sugar:8 | tvorog breakfast | bowl
Buterbrod with cheese | bread:40 butter:8 cheddar:20 | russian open sandwich | piece
Semolina kasha | semolina:40 milk:200 sugar:10 butter:5 | mannaya kasha | bowl
Oladyi | flour:50 kefir:80 egg:15 oil:10 sugar:8 | russian pancakes | serving (4)
Pirozhki with potato | flour:50 potato:50 onion:10 oil:12 | potato pirozhki | serving (2)
Sushki | flour:40 sugar:5 | russian bread rings | serving (5)
`);
X('Türkiye', 'Turkish', AS, `
Turkish breakfast plate | bread:60 feta:40 olives:20 tomato:60 cucumber:60 egg_boiled:50 honey:10 | kahvalti | plate
Sucuklu yumurta | sausage:50 egg_fried:100 | sujuk and eggs | plate
Gözleme with cheese | flour:70 feta:40 spinach:20 butter:8 | turkish flatbread cheese | piece
Poğaça | flour:50 butter:12 feta:15 yogurt:10 | turkish pastry | piece
Açma | flour:50 butter:10 sugar:5 milk:15 | soft simit | piece
Leblebi | chickpeas:50 | roasted chickpeas turkish | handful
`);
X('Lebanon', 'Lebanese', AS, `
Labneh with olive oil and pita | yogurt:100 olive_oil:10 pita:60 | labneh breakfast | plate
Ka'ak with za'atar | flour:70 sesame:8 sp_thyme:2 olive_oil:8 | street ka'ak | piece
Foul and fatteh breakfast | fava:150 chickpeas:60 olive_oil:12 lemon:5 pita:40 | lebanese foul | bowl
Cheese manakish | flour:80 mozzarella:40 olive_oil:5 | jibneh manoushe | piece
`);
X('India', 'Indian', AS, `
Aloo poha with peanuts | rice:120 potato:40 peanuts:15 oil:8 turmeric:1 | batata poha | plate
Rava idli | semolina:60 yogurt:40 | semolina idli | serving (3)
Medu vada | lentils:100 oil:15 | urad vada | serving (2)
Masala dosa | rice:80 lentils:30 potato:80 oil:10 | masala dosai | dosa
Plain dosa with chutney | rice:80 lentils:30 oil:8 coconut_meat:20 | sada dosa | dosa
Besan chilla | chickpea_flour:50 onion:20 tomato:20 oil:8 | gram flour pancake | serving (2)
Moong dal chilla | lentils:100 onion:15 oil:8 | lentil crepe | serving (2)
Paneer bhurji with paratha | paneer:80 onion:20 tomato:30 oil:8 flour:60 butter:8 | paneer scramble | plate
Egg bhurji with pav | egg:100 onion:20 tomato:20 oil:8 roll:60 | anda bhurji | plate
Bread omelette | bread:60 egg:100 onion:15 oil:8 | indian bread omelette | serving
Sabudana khichdi | tapioca:60 potato:50 peanuts:15 ghee:8 | tapioca pearls breakfast | bowl
Thepla | flour:60 fenugreek:2 yogurt:15 oil:8 | methi thepla | serving (2)
Kachori | flour:50 lentils:30 oil:20 | dal kachori | serving (2)
Pani puri | flour:30 oil:10 potato:40 chickpeas:30 tamarind:10 | golgappa | serving (6)
Bhel puri | rice:40 potato:30 onion:15 tomato:15 peanuts:10 tamarind:10 | bhel | plate
Sev puri | flour:30 oil:10 potato:30 onion:10 tamarind:10 | sev puri | serving (6)
Aloo tikki | potato:120 breadcrumbs:10 oil:12 | potato patties | serving (2)
Dabeli | roll:60 potato:70 peanuts:10 tamarind:8 butter:5 | kutchi dabeli | serving
Murukku | rice_flour:30 chickpea_flour:10 oil:12 | chakli | handful
Masala peanuts | peanuts:40 chickpea_flour:10 oil:8 | spiced peanuts | handful
Banana chips (Kerala) | green_plantain:100 coconut_oil:20 | kerala chips | bag
`);
X('Pakistan', 'Pakistani', AS, `
Paratha with omelette | flour:80 ghee:15 egg:100 onion:15 | anda paratha | plate
Chana with puri | chickpeas:150 oil:30 flour:60 | chana puri | plate
Nihari-style breakfast with naan | beef:100 flour:10 ghee:15 naan:90 | nihari naan | plate
Lassi and paratha | yogurt:200 sugar:15 flour:80 ghee:15 | paratha lassi | serving
Dahi baray | lentils:80 oil:10 yogurt:100 tamarind:8 | dahi bhalla | serving (3)
Chana chaat | chickpeas:150 onion:20 tomato:30 tamarind:10 | chickpea chaat | bowl
Fruit chaat | apple:60 banana:60 orange:60 guava:40 sugar:5 | pakistani fruit chaat | bowl
Pakora (Pakistani) | chickpea_flour:40 onion:40 potato:30 oil:15 | pakoray | serving (4)
`);
X('China', 'Chinese', AS, `
Youtiao with soy milk | flour:50 oil:15 soy_milk:250 | fried dough and soy milk | serving
Baozi, pork | flour:60 pork_mince:40 cabbage:15 | pork bun | serving (2)
Baozi, vegetable | flour:60 cabbage:30 mushrooms:20 tofu:20 | veg bun | serving (2)
Mantou | flour:70 sugar:5 | steamed bun | bun
Shaobing | flour:70 sesame:5 oil:10 | sesame flatbread | piece
Tea eggs | egg_boiled:100 soy:5 black_tea:5 | cha ye dan | serving (2)
Rice noodle rolls | rice_flour:60 shrimp:40 soy:10 oil:5 | cheung fun | plate
Sesame balls | sticky_rice:40 kidney:20 sesame:8 oil:10 sugar:10 | jian dui | serving (3)
Spicy cucumber salad | cucumber:150 garlic:3 vinegar:8 sesame_oil:5 chili:2 | pai huang gua | plate
Roasted sweet potato (street) | sweet_potato:200 | kao hong shu | potato
`);
X('Japan', 'Japanese', AS, `
Japanese breakfast set | rice_short:150 salmon:60 miso:12 tofu:30 egg:50 | washoku breakfast | tray
Tamago kake gohan | rice_short:180 egg:50 soy:5 | egg on rice | bowl
Japanese toast with egg | bread:80 egg_fried:50 mayo:8 | tamago toast | serving
Onigiri with tuna mayo | rice_short:120 tuna:30 mayo:8 laver:2 | tuna mayo rice ball | serving (1)
Onigiri with pickled plum | rice_short:120 laver:2 salt:1 | umeboshi rice ball | serving (1)
Taiyaki | flour:40 egg:15 sugar:10 milk:20 kidney:30 | fish shaped cake | piece
Senbei | rice_flour:30 soy:3 | rice crackers | serving
Edamame (Japanese) | edamame:150 salt:1 | salted soybeans | bowl
`);
X('South Korea', 'Korean', AS, `
Gyeran-ppang | flour:40 egg:60 sugar:10 milk:20 | egg bread | piece
Tteokbokki snack cup | rice_short:120 chili_powder:5 sugar:8 fish:20 | rice cake snack | cup
Hotteok with seeds | flour:50 brown_sugar:15 sesame:5 peanuts:5 oil:8 | seed hotteok | piece
Korean corn dog | sausage:50 flour:40 oil:15 sugar:5 | korean hot dog | piece
Bungeoppang | flour:40 egg:15 sugar:10 kidney:30 | korean fish bread | piece
Gim snack | laver:5 sesame_oil:2 salt:0.5 | seasoned laver | pack
`);
X('Thailand', 'Thai', AS, `
Jok | rice:60 pork_mince:40 egg:50 ginger:3 water:250 | thai rice porridge | bowl
Patongo with pandan custard | flour:50 oil:15 milk:60 egg:15 sugar:15 | thai doughnuts | serving
Khao tom | rice:80 pork_mince:40 water:250 garlic:3 | thai rice soup | bowl
Moo ping with sticky rice | pork_loin:100 sticky_rice:120 soy:5 | grilled pork skewers | serving
Khanom krok | rice_flour:40 coconut_milk:50 sugar:10 | coconut pancakes | serving (6)
`);
X('Vietnam', 'Vietnamese', AS, `
Xoi ga | sticky_rice:180 chicken_meat:60 | sticky rice with chicken | plate
Banh mi op la | baguette:80 egg_fried:100 soy:3 | egg banh mi | serving
Banh cuon | rice_flour:60 pork_mince:40 mushrooms:10 | steamed rice rolls | plate
Che chuoi | banana:100 coconut_milk:60 tapioca:15 sugar:10 | banana coconut pudding | bowl
`);
X('Philippines', 'Filipino', AS, `
Pandesal with butter | flour:60 sugar:5 butter:10 | filipino bread rolls | serving (2)
Champorado with tuyo | sticky_rice:60 cocoa_powder:10 sugar:20 milk:50 sardine:30 | chocolate porridge and fish | bowl
Cornsilog | beef_brisket:80 rice:200 egg_fried:50 | corned beef rice egg | plate
Banana cue | banana:150 brown_sugar:20 oil:10 | caramelised banana skewer | serving
Kwek kwek | egg_boiled:60 flour:20 oil:10 | battered quail eggs | serving
Fishballs (Filipino) | fish:60 flour:20 oil:12 | street fishballs | serving (8)
Puto | rice_flour:40 sugar:10 milk:20 | steamed rice cakes | serving (3)
`);
X('Indonesia', 'Indonesian', AS, `
Bubur ayam | rice:60 chicken_meat:60 soy:5 water:250 egg_boiled:25 | chicken rice porridge | bowl
Lontong sayur | rice:150 coconut_milk:60 cabbage:40 egg_boiled:25 | rice cake curry | bowl
Kerupuk | tapioca:20 shrimp:5 oil:5 | shrimp crackers | serving
Klepon | rice_flour:40 brown_sugar:10 coconut_meat:10 | palm sugar rice balls | serving (5)
Lemper | sticky_rice:80 chicken_meat:30 coconut_milk:15 | sticky rice roll | serving (2)
`);
X('Mexico', 'Mexican', NA, `
Huevos a la mexicana | egg:120 tomato:50 onion:20 green_pepper:15 oil:8 corn_tortilla:50 | mexican scrambled eggs | plate
Huevos divorciados | egg_fried:100 salsa:60 corn_tortilla:50 refried:50 | divorced eggs | plate
Molletes con pico | baguette:80 refried:60 cheddar:30 tomato:30 onion:10 | molletes | serving (2)
Tamal with atole | masa:100 chicken_meat:40 milk:200 cornmeal:20 sugar:10 | guajolota style breakfast | serving
Atole | cornmeal:25 milk:200 sugar:15 sp_cinnamon:0.5 | atole de vainilla | cup
Champurrado | cornmeal:25 milk:200 dark_choc:20 sugar:10 | chocolate atole | cup
Esquites | corn:150 mayo:12 feta:10 lime:5 chili_powder:1 | corn cup | cup
Fruta con chile | mango:80 cucumber:60 watermelon:80 lime:5 chili_powder:1 | fruit cup with chili | cup
Pan dulce | flour:50 sugar:15 butter:10 egg:8 | mexican sweet bread | piece
`);
X('Brazil', 'Brazilian', SA, `
Pão na chapa | bread:60 butter:12 | buttered griddled bread | serving
Cuscuz nordestino | cornmeal:80 water:60 butter:8 egg_fried:50 | northeastern couscous | plate
Tapioca with coconut and condensed milk | tapioca:50 coconut_meat:15 condensed:20 | sweet tapioca crepe | piece
Misto quente | bread:70 ham_slice:30 mozzarella:30 butter:5 | ham cheese toastie brazil | sandwich
Pastel de feira | flour:50 oil:15 beef_mince:40 | brazilian fried pastry | piece
Pão de mel | flour:30 honey:15 dark_choc:15 | honey cake brazil | piece
`);
X('Colombia', 'Colombian', SA, `
Calentado | rice:150 kidney:80 egg_fried:50 masa:50 | colombian breakfast leftovers | plate
Huevos pericos with arepa | egg:100 tomato:30 spring_onion:10 oil:5 masa:80 | colombian eggs | plate
Almojábana | cornmeal:30 feta:30 egg:10 milk:10 | colombian cheese bun | piece
Arepa de huevo | masa:80 egg:50 oil:15 | egg arepa | piece
`);
X('Peru', 'Peruvian', SA, `
Pan con chicharrón | baguette:80 pork_belly:70 sweet_potato:40 onion:15 | chicharron sandwich | sandwich
Tamal peruano | masa:120 chicken_meat:40 olives:5 egg_boiled:15 | peruvian tamal | tamal
Quinoa con leche | quinoa:120 milk:150 sugar:12 sp_cinnamon:0.5 | quinoa milk porridge | bowl
Cancha | corn:50 oil:5 salt:1 | toasted corn | handful
`);
X('Argentina', 'Argentine', SA, `
Tostadas with dulce de leche | bread:60 condensed:25 | toast with dulce de leche | serving (2 slices)
Facturas | croissant:60 jam:10 | argentine pastries | pastry
Tostado de jamón y queso | bread:70 ham_slice:30 swiss:25 | argentine toastie | sandwich
`);
X('Australia', 'Australian', OC, `
Vegemite and cheese toast | bread:60 butter:5 vegemite:5 cheddar:20 | vegemite cheese | serving (2 slices)
Big brekkie | egg_fried:100 bacon:30 sausage:60 mushrooms:50 tomato:50 bread:40 avocado:40 | aussie big breakfast | plate
Bacon and egg roll | roll:70 bacon:30 egg_fried:50 bbq:10 | bacon egg roll | roll
Bircher muesli (Australian) | oats:50 apple:50 yogurt:100 oj:30 | aussie bircher | bowl
Banana bread with butter (café) | flour:40 banana:45 sugar:18 butter:20 egg:12 | cafe banana bread | slice
Sausage roll (Australian) | puff_pastry:60 sausage:60 | aussie sausage roll | roll
Tim Tam-style chocolate biscuit | flour:10 dark_choc:12 sugar:5 butter:3 | chocolate biscuit | biscuit
Anzac slice | oats:20 flour:15 coconut_meat:8 butter:10 sugar:10 molasses:5 | anzac bar | piece
`);
X('New Zealand', 'New Zealander', OC, `
Pikelets with jam and cream | flour:40 milk:40 egg:15 sugar:8 jam:15 cream:15 | kiwi pikelets | serving (3)
Mince and cheese pie | pie_crust:70 beef_mince:70 cheddar:25 gravy:30 | nz pie | pie
Kiwifruit snack | kiwi:150 | kiwifruit | serving (2)
`);
X('Morocco', 'Moroccan', AF, `
Harcha with honey | semolina:60 butter:12 milk:30 honey:15 | semolina flatbread | piece
Khlii with eggs | beef:40 egg:100 oil:8 | preserved meat eggs | plate
Amlou on bread | almonds:20 olive_oil:10 honey:10 bread:60 | almond argan spread | serving
Sfenj | flour:60 oil:20 sugar:5 | moroccan doughnut | piece
Mint tea with pastries | green_tea:150 mint:2 sugar:15 flour:20 almonds:10 honey:10 | atay and sweets | serving
`);
X('Egypt', 'Egyptian', AF, `
Egyptian breakfast plate | fava:150 pita:60 egg_boiled:50 feta:30 tomato:40 | ful breakfast set | plate
Eish baladi with tahini | pita:80 tahini:20 | bread and tahini | serving
Feteer with cheese | flour:70 butter:20 feta:40 | savory feteer | slice
Roasted sweet potato (Egyptian street) | sweet_potato:200 | batata | potato
Termes | fava:100 salt:1 | lupini beans | cup
`);
X('Iran', 'Iranian', AS, `
Noon o panir o gerdoo | pita:80 feta:40 walnuts:15 mint:3 | bread cheese walnuts | plate
Haleem (Iranian breakfast) | bulgur:80 turkey:60 sugar:10 butter:8 sp_cinnamon:0.5 | sweet wheat porridge | bowl
Adasi | lentils:200 onion:20 oil:8 | lentil breakfast soup | bowl
Nan-e berenji | rice_flour:30 sugar:15 butter:12 pistachio:3 | rice cookies | serving (3)
`);
X('Israel', 'Israeli', AS, `
Israeli breakfast | egg_fried:100 cucumber:60 tomato:60 cottage:60 bread:60 | israeli breakfast plate | plate
Bourekas with cheese | puff_pastry:60 feta:30 egg:10 | cheese bourekas | serving (2)
Rugelach | flour:30 butter:15 cream_cheese:10 sugar:10 dark_choc:10 | rugelach | serving (2)
Bamba-style peanut puffs | corn:25 peanut_butter:10 | peanut puffs | bag
`);
X('Vietnam', 'Vietnamese', AS, `
Banh bao | flour:60 pork_mince:40 egg_boiled:15 | vietnamese steamed bun | bun
`);
X('Greece', 'Greek', EUR, `
Bougatsa | phyllo:40 semolina:20 milk:80 sugar:15 butter:10 | custard pastry | piece
Koulouri | flour:80 sesame:8 | greek sesame bread ring | ring
Tiropita | phyllo:50 feta:50 egg:15 butter:10 | cheese pie | slice
Greek yogurt with walnuts and honey (breakfast) | greek_yogurt_full:200 walnuts:20 honey:15 | greek breakfast yogurt | bowl
`);
X('Sweden', 'Swedish', EUR, `
Knäckebröd with cheese | rye_bread:30 butter:5 cheddar:20 | crispbread and cheese | serving (2)
Filmjölk with muesli | yogurt:200 oats:30 raisins:10 | swedish sour milk breakfast | bowl
Kardemummabulle | flour:45 butter:15 sugar:12 milk:20 sp_cardamom:1 | cardamom bun | bun
`);


Object.assign(K, { mushroom_gravy: 'Gravy, mushroom, canned', veg_cheese: 'Cheese substitute, mozzarella', coconut_yogurt: 'Yogurt, coconut milk', veg_broth: 'Soup, vegetable broth, ready to serve', jackfruit: 'Jackfruit, raw', vegan_mayo: 'Vegan mayonnaise', oat_milk: 'Oat milk', almond_milk: 'Almond milk, unsweetened', seitan: 'Vital wheat gluten' });
// ======================= ROUND 3: PLANT DISHES, BREAKFASTS AND SNACKS (Americas, Oceania) =======================
X('Canada', 'Canadian', NA, `
Vegan poutine | fries:200 mushroom_gravy:100 veg_cheese:40 | dairy-free poutine | plate
Vegetarian tourtière | pie_crust:80 lentils:80 mushrooms:50 potato:40 onion:20 | lentil meat pie | slice
Vegan Nanaimo bar | dark_choc:15 coconut_oil:12 icing_sugar:20 coconut_meat:10 oats:10 | dairy-free nanaimo | piece
Maple baked beans | kidney:200 maple:20 onion:20 mustard:3 | quebec beans | portion
Wild rice salad | brown_rice:150 cranberry_alt:0 walnuts:15 celery_raw:30 olive_oil:10 | manitoba wild rice salad | bowl
Maple tofu with roasted vegetables | tofu:150 maple:15 soy:8 carrots:60 butternut:80 | maple glazed tofu | plate
Pea soup, vegan (Québec) | split_peas:100 carrots:30 onion:20 water:250 | soupe aux pois végane | bowl
Fiddlehead sauté | asparagus:150 butter:10 garlic:3 | fiddleheads | portion
Bannock with jam | flour:70 butter:10 milk:30 jam:20 | bannock and jam | piece
Maple walnut granola | oats:40 walnuts:15 maple:15 oil:5 | maple granola | serving
Montreal bagel with lox | bagel:90 smoked_salmon:50 cream_cheese:25 | montreal lox bagel | bagel
Caesar salad, Canadian-style kale | kale_raw:80 parmesan:15 olive_oil:12 lemon:8 bread:20 | kale caesar | bowl
Apple maple oatmeal | oats:50 milk:200 apple:60 maple:12 | maple apple porridge | bowl
Peanut butter and banana toast (Canadian café) | wholemeal:60 peanut_butter:25 banana:60 maple:5 | pb banana toast | serving
Maple popcorn | popcorn:25 maple:15 butter:5 | maple kettle corn | bowl
`);
X('Australia', 'Australian', OC, `
Vegan big brekkie | tofu:100 mushrooms:60 tomato:60 baked_beans:100 avocado:50 bread:40 | plant-based big breakfast | plate
Pumpkin and feta salad | pumpkin:200 feta:30 spinach_raw:40 walnuts:10 olive_oil:10 | roast pumpkin salad | bowl
Vegetable pasties | flour:70 butter:20 potato:40 carrots:20 peas:15 | aussie veggie pasty | pasty
Lentil shepherd's pie (Australian) | lentils:150 carrots:40 tomato_canned:60 mash:180 | vegetarian cottage pie | portion
Sweet potato and chickpea curry | sweet_potato:150 chickpeas:100 coconut_milk:60 curry:5 rice:150 | aussie veg curry | plate
Haloumi burger | halloumi:80 burger_bun:60 lettuce:15 tomato:20 | halloumi burger | burger
Acai bowl (Australian café) | banana:100 blueberries:80 granola:30 coconut_meat:10 | acai bowl aussie | bowl
Ricotta hotcakes | flour:50 ricotta:60 egg:30 milk:40 maple:20 | bills style hotcakes | stack (3)
Corn fritters with avocado | corn_canned:100 flour:30 egg:25 oil:12 avocado:50 | aussie corn fritters | plate
Vegemite scroll | flour:60 butter:10 vegemite:5 cheddar:20 | cheesymite scroll | scroll
Muesli bar | oats:25 honey:10 raisins:8 almonds:5 | aussie muesli bar | bar
Fruit toast with butter | bread:60 raisins:15 butter:10 | raisin toast aussie | serving (2 slices)
Iced vovo-style biscuit | flour:15 sugar:8 coconut_meat:4 jam:5 marshmallow:5 | iced biscuit | serving (2)
Golden gaytime-style ice cream | ice_cream:80 shortbread:15 sugar:5 | toffee crumb ice cream | stick
`);
X('New Zealand', 'New Zealander', OC, `
Kūmara and chickpea salad | sweet_potato:180 chickpeas:80 spinach_raw:30 olive_oil:10 | kumara salad | bowl
Vegetarian mince on toast | lentils:120 tomato_canned:60 onion:20 bread:60 | veggie savoury mince | plate
Vegan pavlova | sugar:40 coconut_milk:40 strawberries:50 kiwi:30 | aquafaba pavlova | slice
Cheese rolls (Southland) | bread:60 cheddar:30 milk:15 butter:8 | southland sushi | serving (2)
Kiwi breakfast bowl | kiwi:100 yogurt:150 granola:30 | kiwifruit yogurt bowl | bowl
Louise slice | flour:30 butter:12 sugar:15 jam:12 coconut_meat:10 egg_white:10 | louise cake | piece
`);
X('Brazil', 'Brazilian', SA, `
Feijoada vegana | black_beans:200 sweet_potato:60 tofu:60 kale:40 rice:150 | vegan feijoada | plate
Moqueca de banana | ripe_plantain:200 coconut_milk:80 palm_oil:10 tomato:50 red_pepper:40 rice:150 | plantain moqueca | plate
Couve à mineira | kale:150 garlic:4 oil:10 | brazilian collard greens | portion
Tropeiro de feijão | kidney:150 flour:30 egg:30 kale:40 oil:10 | feijao tropeiro vegetarian | plate
Salada de maionese | potato:150 carrots:30 peas:20 mayo:30 | brazilian potato salad | portion
Vitamina de abacate | avocado:80 milk:200 sugar:15 | avocado shake brazil | glass
Bolo de fubá | cornmeal:40 flour:15 sugar:25 oil:15 egg:15 milk:30 | cornmeal cake | slice
Pamonha | corn:150 sugar:15 milk:30 | sweet corn tamale | piece
Cocada | coconut_meat:50 sugar:30 | brazilian coconut sweet | piece
Pipoca doce | popcorn:25 sugar:15 | sweet popcorn brazil | bowl
Coxinha de jaca | flour:50 jackfruit:50 oil:15 breadcrumbs:10 | jackfruit coxinha | piece
`);
X('Argentina', 'Argentine', SA, `
Empanadas de humita | flour:50 butter:12 corn:50 onion:15 milk:15 | corn empanadas | serving (2)
Empanadas de verdura | flour:50 butter:12 spinach:50 ricotta:20 | spinach empanadas | serving (2)
Tarta de acelga | pie_crust:60 spinach:120 egg:30 cheddar:20 | chard tart | slice
Fainá | chickpea_flour:60 olive_oil:12 water:80 | chickpea flatbread | slice
Provoleta with salad | provolone:80 tomato:60 lettuce:30 olive_oil:5 | grilled provolone plate | plate
Vegan choripán | veggie_patty:90 baguette:80 parsley:3 olive_oil:5 | vegan chori | sandwich
Chipá (Argentine) | tapioca:40 cheddar:20 egg:10 | argentine cheese bread | serving (2)
Pastafrola | flour:40 butter:15 sugar:15 egg:10 jam:30 | quince tart | slice
Mate cocido with milk | green_tea:200 milk:50 sugar:8 | mate cocido | cup
`);
X('Peru', 'Peruvian', SA, `
Quinoa salad (Peruvian) | quinoa:150 tomato:40 cucumber:40 onion:15 lime:8 olive_oil:8 | ensalada de quinua | bowl
Solterito | fava:100 corn:60 feta:30 tomato:40 onion:15 olives:10 | arequipa salad | bowl
Ceviche de champiñones | mushrooms_raw:150 lime:20 onion:20 chili:3 sweet_potato:60 | mushroom ceviche | plate
Tallarines verdes | pasta:200 spinach:60 basil:10 milk:40 feta:25 | peruvian pesto pasta | plate
Ocopa | potato:200 peanuts:20 milk:40 feta:25 | potato in peanut sauce | portion
Rocoto relleno vegetariano | red_pepper:200 potato:50 cheddar:30 egg:20 milk:20 | stuffed rocoto vegetarian | portion
Mazamorra morada | corn:20 pineapple:40 apple:30 sugar:25 cornstarch:10 water:150 | purple corn pudding | bowl
Choclo con queso | corn:150 feta:40 | corn with cheese | plate
Alfajores peruanos | flour:30 cornstarch:15 butter:12 condensed:25 | peruvian alfajores | serving (2)
`);
X('Colombia', 'Colombian', SA, `
Arepa with avocado | masa:90 avocado:60 | arepa con aguacate | arepa
Patacones with hogao | green_plantain:150 oil:15 tomato:60 onion:20 | patacones | plate
Sopa de lentejas colombiana | lentils:150 potato:60 carrots:30 tomato:30 water:200 | colombian lentil soup | bowl
Frijoles con arroz (vegetarian) | kidney:150 rice:150 ripe_plantain:80 avocado:40 | colombian beans and rice | plate
Empanadas colombianas de papa | masa:60 potato:60 oil:15 | potato empanadas | serving (3)
Obleas con arequipe | flour:15 condensed:30 | wafer with dulce de leche | piece
Salpicón de frutas | papaya:60 watermelon:60 banana:40 pineapple:40 oj:60 | colombian fruit cocktail | cup
Aguapanela | brown_sugar:30 water:250 lime:5 | panela water | glass
Chocolate santafereño | milk:200 dark_choc:20 cheddar:20 | hot chocolate with cheese | cup
`);
X('Chile', 'Chilean', SA, `
Porotos con riendas | kidney:150 pasta:60 pumpkin:60 onion:20 oil:8 | beans with noodles | bowl
Pebre with bread | tomato:80 onion:20 coriander:5 olive_oil:8 bread:60 | pebre | serving
Humitas chilenas | corn:180 onion:20 basil:3 butter:8 | chilean humitas | serving (2)
Charquicán vegetariano | potato:150 pumpkin:100 corn:40 peas:30 egg_fried:50 | vegetarian charquican | plate
Calzones rotos | flour:40 sugar:10 oil:15 egg:10 icing_sugar:5 | chilean fried pastries | serving (3)
Mote con huesillo | barley:80 peach:100 sugar:25 water:150 | chilean peach drink | glass
Kuchen de manzana | flour:35 butter:15 sugar:20 apple:60 egg:10 | apple kuchen | slice
`);
X('Ecuador', 'Ecuadorian', SA, `
Locro de papa | potato:200 milk:80 feta:30 avocado:40 | ecuadorian potato soup | bowl
Tigrillo | green_plantain:150 egg:50 feta:30 oil:8 | plantain egg mash | plate
Humitas ecuatorianas | corn:150 feta:20 butter:8 egg:10 | ecuador humitas | serving (2)
Pan de yuca | tapioca:40 feta:30 egg:10 | yuca cheese bread | serving (3)
Colada morada (alcohol-free) | cornmeal:20 blueberries:50 pineapple:40 strawberries:30 sugar:25 water:150 | purple drink | glass
Chifles ecuatorianos | green_plantain:100 oil:15 | ecuador plantain chips | bag
`);
X('Bolivia', 'Bolivian', SA, `
Api with pastel | corn:30 sugar:20 sp_cinnamon:0.5 water:250 flour:40 oil:15 cheddar:15 | api morado | serving
Sopa de quinua | quinoa:80 potato:60 carrots:30 peas:20 water:250 | quinoa soup | bowl
Pique vegetariano | fries:150 egg_boiled:50 tomato:40 onion:20 green_pepper:20 | vegetarian pique | plate
Cuñapé | tapioca:40 cheddar:30 egg:10 | bolivian cheese bread | serving (3)
Llauchas | flour:50 cheddar:30 butter:8 | cheese pastry la paz | piece
`);
X('Venezuela', 'Venezuelan', SA, `
Arepa de dominó | masa:90 black_beans:60 feta:30 | domino arepa | arepa
Arepa vegana | masa:90 black_beans:50 avocado:40 ripe_plantain:50 | vegan arepa | arepa
Pabellón vegetariano | rice:150 black_beans:100 ripe_plantain:80 eggplant:80 oil:10 | vegetarian pabellon | plate
Empanada de queso | masa:60 feta:30 oil:15 | venezuelan cheese empanada | serving (2)
Bienmesabe | coconut_milk:60 egg:20 sugar:25 sponge:30 | coconut sponge dessert | portion
Chicha venezolana | rice:40 milk:150 condensed:25 sp_cinnamon:0.5 | rice milk drink | glass
`);
X('Uruguay', 'Uruguayan', SA, `
Pascualina | pie_crust:70 spinach:120 egg:40 ricotta:30 | spinach egg pie | slice
Bizcochos uruguayos | croissant:50 | uruguayan pastries | pastry
Martín fierro | cheddar:40 jam:30 | cheese and quince | serving
`);
X('Paraguay', 'Paraguayan', SA, `
Mbeyú with cocido | tapioca:50 cheddar:30 milk:40 green_tea:200 sugar:10 | breakfast mbeju | serving
Vori vori vegetariano | cornmeal:40 cheddar:30 pumpkin:60 water:250 | corn ball soup | bowl
Kivevé | pumpkin:200 cornmeal:20 cheddar:25 milk:40 sugar:10 | sweet pumpkin mash | portion
`);
X('Guyana', 'Guyanese', SA, `
Dhal and rice (Guyanese) | split_peas:120 rice:180 turmeric:1 oil:8 garlic:3 | guyana dal rice | plate
Bake and saltfish (Guyanese) | flour:70 oil:15 salt_cod:60 tomato:30 | guyanese bake | serving
Pine tart | puff_pastry:50 pineapple:50 sugar:15 | guyanese pine tart | tart
Vegan cook-up rice | rice:200 kidney:80 coconut_milk:50 spinach:30 pumpkin:40 | guyanese cook up vegan | plate
`);
X('Suriname', 'Surinamese', SA, `
Roti with potato and long beans | flour:80 oil:10 potato:80 green_beans:80 curry:3 | surinamese roti vegetarian | plate
Bakabana with peanut sauce | ripe_plantain:120 flour:25 oil:15 peanut_butter:20 | fried plantain peanut sauce | serving
Pindasoep vegan | peanut_butter:40 cassava_cooked:80 water:250 | peanut soup | bowl
`);
X('Fiji', 'Fijian', OC, `
Dhal soup with rice (Fiji) | red_lentils:100 rice:150 turmeric:1 garlic:3 oil:8 | fiji dhal | plate
Cassava with coconut cream | cassava_cooked:200 coconut_milk:60 | tavioka and lolo | plate
Bele with coconut | spinach:150 coconut_milk:60 onion:15 | fijian greens | portion
Babakau | flour:60 sugar:10 oil:15 | fijian fried bread | piece
Vakalolo | cassava_cooked:120 coconut_milk:40 brown_sugar:20 | fijian pudding | portion
`);
X('Samoa', 'Samoan', OC, `
Koko Samoa | cocoa_powder:15 sugar:15 water:250 | samoan cocoa | cup
Koko alaisa | rice:150 cocoa_powder:10 coconut_milk:40 sugar:15 | cocoa rice porridge | bowl
Fa'apapa | flour:50 coconut_meat:30 sugar:10 coconut_milk:20 | coconut bread | slice
Taro with coconut cream | taro:200 coconut_milk:60 | talo ma lu'au | plate
Vaisalo | coconut_meat:50 tapioca:20 water:150 sugar:10 | coconut porridge | bowl
`);
X('Tonga', 'Tongan', OC, `
Faikakai topai | flour:60 coconut_milk:40 brown_sugar:25 | dumplings in caramel coconut | serving
Manioke with coconut | cassava_cooked:200 coconut_milk:50 | tongan cassava | plate
Lu with vegetables | spinach:120 coconut_milk:60 onion:15 tomato:30 | vegetarian lu | portion
`);
X('Papua New Guinea', 'Papua New Guinean', OC, `
Kaukau and peanut sauce | sweet_potato:200 peanut_butter:25 | sweet potato peanut | plate
Saksak | tapioca:60 banana:60 coconut_milk:40 | sago dumplings | portion
Coconut rice (PNG) | rice:200 coconut_milk:60 | png coconut rice | plate
Kulau | coconut_water:300 | green coconut drink | coconut
`);
X('Solomon Islands', 'Solomon Islander', OC, `
Slippery cabbage with coconut | spinach:150 coconut_milk:60 | solomon greens | portion
Cassava pudding (Solomon) | cassava_cooked:150 coconut_milk:50 sugar:15 | solomon cassava pudding | portion
`);
X('Vanuatu', 'Ni-Vanuatu', OC, `
Banana lap lap | banana:150 cassava_cooked:60 coconut_milk:50 | sweet lap lap | portion
Nalot | taro:150 coconut_milk:40 | pounded taro vanuatu | portion
Island cabbage soup | spinach:120 coconut_milk:50 water:150 | vanuatu greens soup | bowl
`);
X('Kiribati', 'I-Kiribati', OC, `
Kiribati pandanus porridge | breadfruit:120 coconut_milk:40 sugar:10 | te tuae | bowl
Coconut toddy drink (alcohol-free) | coconut_water:250 sugar:10 | kamaimai | glass
`);
X('Marshall Islands', 'Marshallese', OC, `
Jukjuk | rice:150 coconut_meat:30 | coconut rice balls | serving (3)
Banana pancakes (Marshallese) | banana:80 flour:40 egg:20 oil:8 | marshallese pancakes | serving (3)
`);
X('Federated States of Micronesia', 'Micronesian', OC, `
Coconut breadfruit soup | breadfruit:150 coconut_milk:60 water:150 | micronesian soup | bowl
Banana and coconut pudding (Micronesia) | banana:120 coconut_milk:50 tapioca:15 | micronesian dessert | portion
`);
X('Palau', 'Palauan', OC, `
Tama | tapioca:40 coconut_milk:40 sugar:15 | palauan tapioca pudding | portion
Taro leaf soup (Palau) | spinach:120 coconut_milk:50 taro:60 water:150 | palau greens soup | bowl
`);
X('Nauru', 'Nauruan', OC, `
Coconut pancakes (Nauru) | flour:40 coconut_milk:40 sugar:8 oil:5 | nauru pancakes | serving (3)
Breadfruit chips | breadfruit:100 oil:15 | breadfruit crisps | bag
`);
X('Tuvalu', 'Tuvaluan', OC, `
Palusami (Tuvalu) | spinach:120 coconut_milk:70 onion:15 | tuvalu taro leaves | portion
Fekei | taro:150 coconut_milk:40 sugar:15 | tuvalu taro pudding | portion
`);
X('Cook Islands', 'Cook Islander', TE, `
Rukau | spinach:150 coconut_milk:60 onion:15 | taro leaves cook islands | portion
Mainese (Cook Islands) | potato:150 mayo:30 egg_boiled:25 | potato salad rarotonga | portion
`);
X('French Polynesia', 'Tahitian', TE, `
Firi firi | flour:50 coconut_milk:25 sugar:10 oil:15 | tahitian doughnuts | serving (2)
Uru with coconut cream | breadfruit:180 coconut_milk:50 | tahitian breadfruit | plate
`);
X('Guam', 'Chamorro', TE, `
Titiyas | flour:60 coconut_milk:30 sugar:10 butter:5 | chamorro flatbread | piece
Chamorro bonelos aga | banana:100 flour:30 oil:15 sugar:5 | banana doughnuts | serving (3)
Eggplant kelaguen-style salad | eggplant:150 lemon:15 coconut_meat:20 onion:15 | vegan kelaguen | portion
`);
X('New Caledonia', 'New Caledonian', TE, `
Vegetable bougna | yam:120 sweet_potato:80 taro:60 coconut_milk:60 | vegetarian bougna | portion
Pain coco | flour:50 coconut_meat:20 sugar:10 coconut_milk:20 | coconut bread caledonia | slice
`);
X('Niue', 'Niuean', TE, `
Nane pia | tapioca:40 coconut_milk:40 sugar:10 | arrowroot pudding | bowl
Pitako | breadfruit:150 coconut_milk:40 | niue breadfruit | portion
`);
// ---- round 3: Africa ----
X('Algeria', 'Algerian', AF, `
Kesra with olive oil | semolina:80 olive_oil:12 water:40 | algerian flatbread | wedge
Loubia | kidney:200 tomato:60 garlic:4 cumin:1 olive_oil:12 | algerian white bean stew | bowl
Mhadjeb with vegetables | semolina:70 tomato:60 onion:30 red_pepper:30 oil:10 | vegetable mahjouba | piece
Zlabia | flour:30 oil:15 sugar:30 | algerian honey fritter | serving (2)
`);
X('Angola', 'Angolan', AF, `
Feijão com banana | kidney:150 ripe_plantain:120 palm_oil:10 | beans and plantain angola | plate
Quiabos with funge | okra:120 tomato:40 palm_oil:10 cassava_cooked:200 | okra and funge | plate
Ginguba torrada | peanuts:40 | roasted peanuts angola | handful
`);
X('Benin', 'Beninese', AF, `
Atassi | rice:150 cowpeas:80 oil:8 | rice and beans benin | plate
Yovo doko | flour:60 sugar:12 oil:15 | benin doughnuts | serving (3)
`);
X('Botswana', 'Batswana', AF, `
Morogo wa dinawa | spinach:150 cowpeas:60 onion:15 oil:8 | beans leaves botswana | portion
Magwinya with jam | flour:60 oil:15 sugar:5 jam:15 | fat cakes and jam | serving (2)
`);
X('Burkina Faso', 'Burkinabè', AF, `
Gonré | cowpeas:150 oil:10 | bean cakes burkina | serving (3)
Bean fritters with chili (Burkina) | cowpeas:100 oil:15 chili:2 | samsa | serving (4)
`);
X('Burundi', 'Burundian', AF, `
Burundian bean stew with rice | kidney:180 tomato:40 onion:20 palm_oil:8 rice:150 | ibiharage na umuceri | plate
Fried sweet potato (Burundi) | sweet_potato:200 oil:15 | burundi street potato | portion
`);
X('Cabo Verde', 'Cape Verdean', AF, `
Cuscus de milho with milk | cornmeal:70 milk:150 honey:10 | cape verde cornmeal cake | bowl
Pastel de milho | cornmeal:50 oil:15 onion:10 | corn pastry cabo verde | serving (2)
`);
X('Cameroon', 'Cameroonian', AF, `
Koki beans with plantain | cowpeas:150 palm_oil:20 ripe_plantain:100 | koki corn and beans | plate
Puff puff and beans (vegan) | flour:60 oil:15 sugar:5 kidney:120 palm_oil:8 | accra banana beans | plate
Bobolo | cassava_cooked:200 | cassava stick | stick
Bouillie de maïs | cornmeal:50 water:200 sugar:12 peanuts:10 | corn pap cameroon | bowl
`);
X('Central African Republic', 'Central African', AF, `
Peanut stew with greens (CAR) | peanut_butter:35 spinach:100 tomato:40 rice:150 | car peanut greens | plate
Fried plantain with peanut sauce (CAR) | plantain_fried:150 peanut_butter:20 | car plantain | serving
`);
X('Chad', 'Chadian', AF, `
Mandazi tchadien | flour:60 sugar:10 oil:15 | chad doughnuts | serving (2)
Okra and peanut sauce with millet | okra:100 peanut_butter:25 millet:180 | chad okra boule | plate
`);
X('Comoros', 'Comorian', AF, `
Mkatra foutra | flour:70 coconut_milk:40 sugar:8 sesame:5 | comorian breakfast bread | piece
Cassava in coconut (Comoros) | cassava_cooked:200 coconut_milk:60 | mhogo wa nazi | bowl
`);
X('Democratic Republic of the Congo', 'Congolese (DRC)', AF, `
Mikate | flour:60 sugar:10 oil:15 | congolese doughnuts | serving (3)
Pondu with rice (vegan) | spinach:200 palm_oil:15 onion:20 peanut_butter:15 rice:150 | vegan pondu | plate
`);
X('Republic of the Congo', 'Congolese', AF, `
Beignets congolais | flour:60 sugar:10 oil:15 | congo beignets | serving (3)
Saka saka with rice (vegan) | spinach:150 palm_oil:15 peanut_butter:20 rice:150 | vegan saka saka | plate
`);
X('Djibouti', 'Djiboutian', AF, `
Djiboutian lentils with bread | lentils:180 onion:20 tomato:30 oil:8 bread:50 | djibouti lentils | plate
Sweet laxoox with honey | flour:70 water:80 honey:15 | sweet canjeero | serving (2)
`);
X('Equatorial Guinea', 'Equatoguinean', AF, `
Cassava with palm oil and greens | cassava_cooked:200 spinach:100 palm_oil:12 | equatorial greens | plate
Fried plantain (Equatorial Guinea) | plantain_fried:200 | platano frito | serving
`);
X('Eritrea', 'Eritrean', AF, `
Shiro tegamino | chickpea_flour:70 onion:30 oil:15 tomato:30 water:150 | eritrean shiro pot | bowl
Himbasha | flour:70 sugar:10 oil:10 sp_cardamom:1 | eritrean celebration bread | slice
`);
X('Eswatini', 'Swazi', AF, `
Incwancwa | cornmeal:60 water:250 sugar:10 | sour porridge | bowl
Emasi with pap | cornmeal:80 water:180 yogurt:150 | sour milk pap | bowl
`);
X('Gabon', 'Gabonese', AF, `
Gabonese peanut soup (vegan) | peanut_butter:40 tomato:50 spinach:60 water:200 | vegan peanut soup gabon | bowl
Banane pesée | plantain:200 oil:10 | boiled plantain gabon | serving
`);
X('The Gambia', 'Gambian', AF, `
Akara (Gambian) with bread | cowpeas:100 oil:15 bread:60 | gambian akara sandwich | serving
Monkey bread juice | yogurt:100 sugar:20 water:150 | baobab drink | glass
`);
X('Guinea', 'Guinean', AF, `
Fonio with peanut sauce | fonio:60 peanut_butter:30 tomato:40 | guinea fonio | plate
Guinean ginger juice | ginger:20 sugar:25 water:250 lemon:5 | gnamakoudji | glass
`);
X('Guinea-Bissau', 'Bissau-Guinean', AF, `
Bissau cashew snack | cashews:40 | roasted cashews bissau | handful
Arroz de coco | rice:200 coconut_milk:60 | coconut rice bissau | plate
`);
X('Lesotho', 'Basotho', AF, `
Motoho | sorghum:60 water:250 sugar:10 | fermented sorghum porridge | bowl
Lesotho bean salad | kidney:150 onion:15 tomato:30 oil:8 | basotho beans | portion
`);
X('Liberia', 'Liberian', AF, `
Liberian rice bread with butter | rice_flour:40 banana:40 sugar:15 oil:10 butter:8 | rice bread slice | slice
Plantain chips (Liberian) | green_plantain:100 oil:15 | liberian chips | bag
Kanyan | peanuts:30 rice_flour:20 sugar:15 | liberian peanut candy | piece
`);
X('Libya', 'Libyan', AF, `
Sfinz | flour:60 oil:20 | libyan doughnut | piece
Libyan chickpeas with cumin | chickpeas:180 olive_oil:10 cumin:1 lemon:5 | hummus mutabbal libya | bowl
`);
X('Madagascar', 'Malagasy', AF, `
Vary amin'anana | rice:80 spinach:80 water:200 | rice greens porridge | bowl
Mokary | rice_flour:50 coconut_milk:40 sugar:10 | malagasy rice cakes | serving (3)
Achards de légumes | cabbage:60 carrots_raw:40 green_beans:30 vinegar:10 oil:8 turmeric:1 | malagasy pickled veg | portion
`);
X('Malawi', 'Malawian', AF, `
Nsima with mpiru | cornmeal:110 water:220 spinach:120 tomato:30 | nsima and greens | plate
Phala | cornmeal:50 water:200 sugar:10 peanuts:15 | malawi porridge | bowl
`);
X('Mali', 'Malian', AF, `
Dégué | millet:60 yogurt:150 sugar:15 | millet yogurt mali | bowl
Malian bean fritters | cowpeas:100 oil:15 onion:10 | samsa mali | serving (4)
`);
X('Mauritania', 'Mauritanian', AF, `
Lakh with milk (Mauritania) | millet:60 milk:150 sugar:10 | mauritanian lakh | bowl
Zrig | yogurt:200 sugar:15 water:100 | mauritanian milk drink | glass
`);
X('Mauritius', 'Mauritian', AF, `
Farata with curry | flour:80 oil:12 kidney:80 curry:3 | mauritian farata | plate
Gâteau patate | sweet_potato:100 flour:20 coconut_meat:15 sugar:12 oil:12 | sweet potato cakes | serving (3)
Alouda | milk:200 tapioca:15 sugar:20 | mauritian milk drink | glass
`);
X('Mozambique', 'Mozambican', AF, `
Bolo polana | cashews:40 potato:40 sugar:25 butter:15 egg:15 | cashew potato cake | slice
Matapa with rice (vegan) | spinach:150 peanuts:30 coconut_milk:60 rice:150 | vegan matapa | plate
`);
X('Namibia', 'Namibian', AF, `
Oshifima with beans | millet:200 cowpeas:100 oil:5 | mahangu and beans | plate
Namibian vetkoek | flour:70 oil:20 | namibian fat cake | piece
`);
X('Niger', 'Nigerien', AF, `
Masa (Niger) | rice:80 sugar:8 oil:10 | rice cakes niger | serving (4)
Kopto salad | spinach:120 peanuts:25 onion:15 tomato:20 | moringa salad | bowl
`);
X('Rwanda', 'Rwandan', AF, `
Ibihaza | pumpkin:200 kidney:80 palm_oil:8 | pumpkin and beans | bowl
Akabanga-spiced beans | kidney:180 chili:3 oil:8 onion:15 | rwandan chili beans | bowl
Ikivuguto | yogurt:250 | rwandan fermented milk | glass
`);
X('São Tomé and Príncipe', 'Santomean', AF, `
Fried breadfruit (São Tomé) | breadfruit:150 oil:15 | fruta-pão frita | serving
Cocoa porridge | cornmeal:40 cocoa_powder:10 milk:150 sugar:15 | santomean cocoa porridge | bowl
`);
X('Senegal', 'Senegalese', AF, `
Ndambé | cowpeas:180 tomato:40 onion:20 oil:12 baguette:60 | bean sandwich senegal | sandwich
Fataya | flour:50 oil:15 beef_mince:40 onion:10 | senegalese fried pies | serving (3)
Bissap | roselle:10 sugar:25 water:250 mint:2 | senegalese hibiscus | glass
Bouye | yogurt:100 sugar:20 water:150 | baobab juice | glass
`);
X('Seychelles', 'Seychellois', AF, `
Breadfruit chips (Seychelles) | breadfruit:100 oil:15 | seychelles chips | bag
Lentil curry (Seychelles) | lentils:180 coconut_milk:40 curry:3 rice:150 | seychelles dal | plate
`);
X('Sierra Leone', 'Sierra Leonean', AF, `
Akara (Sierra Leone) | rice_flour:40 banana:50 sugar:10 oil:15 | rice akara salone | serving (4)
Ginger beer (Salone, alcohol-free) | ginger:20 sugar:25 water:250 | salone ginger beer | glass
`);
X('Somalia', 'Somali', AF, `
Canjeero with tea | flour:70 water:80 black_tea:200 sugar:10 | lahoh breakfast | serving
Bariis with vegetables | rice:200 carrots:40 peas:30 raisins:10 oil:12 | somali vegetable rice | plate
Somali shaah | black_tea:200 milk:50 sugar:12 sp_cardamom:0.5 | somali spiced tea | cup
`);
X('South Sudan', 'South Sudanese', AF, `
Asida | sorghum:80 water:200 | sorghum dough | portion
Bean stew with kisra (South Sudan) | kidney:150 sorghum:60 peanut_butter:20 | south sudan beans | plate
`);
X('Sudan', 'Sudanese', AF, `
Tamiya (Sudanese) | chickpeas:120 onion:15 oil:15 | sudanese falafel | serving (4)
Balila | chickpeas:180 oil:8 cumin:1 | boiled chickpeas sudan | bowl
Shai bil laban | black_tea:150 milk:100 sugar:12 | sudanese milk tea | cup
`);
X('Tanzania', 'Tanzanian', AF, `
Chipsi mayai | fries:150 egg:100 oil:8 | chips omelette | plate
Maharagwe | kidney:180 coconut_milk:50 onion:20 tomato:30 | tanzanian coconut beans | bowl
Mkate wa kumimina | rice_flour:50 coconut_milk:40 sugar:12 | zanzibar rice bread | slice
`);
X('Togo', 'Togolese', AF, `
Akassa with fried fish | cornmeal:100 water:150 fish:100 oil:10 | togo akassa | plate
Togolese peanut cookies | peanuts:30 flour:20 sugar:10 | kluiklui | serving
`);
X('Tunisia', 'Tunisian', AF, `
Bsissa | barley:50 sugar:15 olive_oil:8 water:100 | tunisian barley breakfast | bowl
Vegetable ojja | egg:100 tomato:100 red_pepper:50 olive_oil:10 | vegetable ojja | plate
Makroudh (Tunisian) | semolina:60 dates:40 oil:20 honey:15 | tunisian date cookie | serving (2)
`);
X('Uganda', 'Ugandan', AF, `
Rolex (Ugandan) | flour:60 oil:10 egg:100 tomato:30 cabbage:30 | ugandan rolex | roll
Kikomando | flour:70 oil:10 kidney:150 | chapati and beans | plate
Groundnut paste on bread | bread:60 peanut_butter:30 | g-nut paste bread | serving
`);
X('Zambia', 'Zambian', AF, `
Kalembula | spinach:150 peanuts:20 tomato:30 | sweet potato leaves | portion
Zambian fritters | flour:60 sugar:10 oil:15 | vitumbuwa | serving (3)
`);
X('Zimbabwe', 'Zimbabwean', AF, `
Bota | cornmeal:50 water:200 peanut_butter:20 sugar:8 | zimbabwe porridge | bowl
Maputi | corn:40 | popped maize | bowl
Mufushwa greens with sadza | kale:150 tomato:30 oil:8 cornmeal:110 water:220 | dried greens and sadza | plate
`);
X('Western Sahara', 'Sahrawi', TE, `
Sahrawi lentil stew | lentils:180 onion:20 tomato:30 oil:8 | sahrawi lentils | bowl
Dates with milk, Sahrawi | dates:40 milk:200 | dates and milk | serving
`);
// ---- round 3: Asia ----
X('Afghanistan', 'Afghan', AS, `
Sheer chai | green_tea:150 milk:120 sugar:10 sp_cardamom:0.5 | afghan milk tea | cup
Afghan breakfast eggs (tukhm-e-banjan-e-rumi) | egg:100 tomato:100 onion:20 oil:10 | eggs with tomato | plate
Kachalo bolani | flour:70 potato:80 oil:15 | potato bolani | piece
Banjan borani | eggplant:200 yogurt:80 tomato:40 oil:15 | eggplant with yogurt | portion
`);
X('Armenia', 'Armenian', AS, `
Lavash with cheese and herbs | flour:60 feta:40 parsley:10 | lavash breakfast | serving
Jingalov hats | flour:70 spinach:80 parsley:10 oil:8 | herb flatbread | piece
Gata with tea | flour:40 butter:20 sugar:15 black_tea:200 | gata and tea | serving
`);
X('Azerbaijan', 'Azerbaijani', AS, `
Kuku (Azerbaijani) | egg:100 spinach:60 parsley:10 oil:8 | herb omelette | slice
Gogal | flour:50 butter:15 sp_fennel:1 | turmeric pastry | piece
Shakarbura | flour:30 butter:12 almonds:15 sugar:15 | almond pastry | piece
`);
X('Bahrain', 'Bahraini', AS, `
Khubz with cheese and honey | pita:70 feta:30 honey:10 | bahraini breakfast | serving
Bahraini balaleet | pasta:100 sugar:20 egg:50 butter:10 | sweet vermicelli bahrain | plate
`);
X('Bangladesh', 'Bangladeshi', AS, `
Paratha and dal (Bangladeshi) | flour:80 ghee:12 lentils:120 | porota dal | plate
Chotpoti | chickpeas:120 potato:50 egg_boiled:25 tamarind:10 onion:15 | bangladeshi chaat | bowl
Fuchka | flour:30 oil:10 chickpeas:40 potato:30 tamarind:10 | bangladeshi pani puri | serving (6)
Shingara | flour:50 potato:60 peanuts:10 oil:15 | bengali samosa | serving (2)
Khichuri with egg | rice:80 lentils:50 egg_boiled:50 oil:10 | rainy day khichuri | plate
`);
X('Bhutan', 'Bhutanese', AS, `
Ema datshi | chili:120 cheddar:50 onion:20 butter:5 | chili cheese bhutan | portion
Suja | black_tea:150 butter:10 milk:50 salt:1 | butter tea | cup
Zaow | rice:60 butter:5 | fried rice snack bhutan | bowl
`);
X('Brunei', 'Bruneian', AS, `
Kuih cincin | rice_flour:40 brown_sugar:15 oil:12 | ring cookies | serving (3)
Pulut panggang | sticky_rice:100 coconut_milk:20 dried_shrimp:5 | grilled sticky rice | piece
`);
X('Cambodia', 'Cambodian', AS, `
Num banh chok samlor proher (vegetarian) | rice_noodles:180 coconut_milk:40 cucumber:30 green_beans:30 | khmer noodles vegetarian | bowl
Nom krok | rice_flour:40 coconut_milk:50 spring_onion:5 | khmer coconut cakes | serving (6)
Num pang | baguette:80 pickles:20 cucumber:20 tofu:40 | khmer sandwich | sandwich
`);
X('Georgia', 'Georgian', AS, `
Adjarian khachapuri | flour:90 mozzarella:60 feta:30 egg:50 butter:10 | boat khachapuri | piece
Imeruli khachapuri | flour:90 mozzarella:60 feta:30 | cheese bread | slice (2)
Mchadi | cornmeal:80 water:40 | corn cake georgia | piece
Lobiani | flour:90 kidney:80 onion:15 oil:8 | bean bread | slice (2)
Churchkhela-style nut sweet | walnuts:20 raisins:20 flour:5 | nut sweet | piece
`);
X('Hong Kong', 'Hong Kong', TE, `
French toast (Hong Kong) | bread:80 egg:40 peanut_butter:15 oil:15 maple:15 | hk french toast | serving
Egg waffle | flour:50 egg:30 sugar:15 milk:40 | gai daan zai | waffle
Cheung fun with sauce | rice_flour:60 soy:10 sesame:3 hoisin:10 | rice noodle roll street | plate
Curry fish balls | fish:80 flour:15 curry:3 | hk fishball | stick
`);
X('Iraq', 'Iraqi', AS, `
Kahi with date syrup | flour:60 butter:20 molasses:20 | iraqi pastry with dibis | serving
Bagila bil dihin | fava:150 bread:60 egg_fried:50 butter:10 | fava bread breakfast | plate
Iraqi falafel sandwich | chickpeas:100 oil:15 pita:70 tomato:20 pickles:10 | iraqi falafel | sandwich
`);
X('Jordan', 'Jordanian', AS, `
Jordanian falafel and hummus breakfast | chickpeas:100 oil:15 hummus:60 pita:70 | jordanian breakfast | plate
Mutabbal | eggplant:150 tahini:20 yogurt:20 lemon:5 | smoky eggplant dip | portion
Mujaddara (Jordanian) | lentils:150 bulgur:80 onion:50 olive_oil:15 | lentil bulgur | plate
`);
X('Kazakhstan', 'Kazakh', AS, `
Kazakh milk tea with baursak | black_tea:150 milk:80 flour:40 oil:10 | shai and baursak | serving
Pumpkin manty | flour:60 pumpkin:80 onion:15 butter:8 | pumpkin manty | serving (3)
`);
X('Kuwait', 'Kuwaiti', AS, `
Gers ogaily | flour:35 sugar:20 egg:20 sp_cardamom:0.5 sesame:3 | kuwaiti cake | slice
Nakhi | chickpeas:180 cumin:1 lemon:5 | kuwaiti chickpeas | bowl
`);
X('Kyrgyzstan', 'Kyrgyz', AS, `
Kattama | flour:70 butter:15 onion:20 | kyrgyz layered bread | piece
Samsa with pumpkin | flour:50 pumpkin:60 onion:15 butter:8 | pumpkin samsa | serving (2)
`);
X('Laos', 'Lao', AS, `
Khao niao with jaew | sticky_rice:150 tomato:40 chili:5 garlic:3 | sticky rice and dip | plate
Lao papaya salad (vegan) | papaya:150 tomato:30 lime:10 soy:8 chili:3 peanuts:10 | tam mak hoong vegan | plate
Khao jee sandwich, vegetarian | baguette:80 cucumber:30 carrots_raw:20 tofu:40 | lao baguette | sandwich
`);
X('Malaysia', 'Malaysian', AS, `
Nasi lemak (vegetarian) | rice:180 coconut_milk:40 peanuts:15 cucumber:30 egg_boiled:50 chili:5 | vegetarian nasi lemak | plate
Roti telur | flour:80 ghee:12 egg:50 | egg roti canai | piece
Kaya toast (Malaysian) | bread:60 butter:10 jam:20 | roti bakar kaya | serving
Apam balik | flour:50 sugar:15 peanuts:15 butter:8 | peanut pancake turnover | piece
Kuih keria | sweet_potato:80 flour:15 sugar:15 oil:12 | sweet potato doughnuts | serving (3)
Cucur udang | flour:50 shrimp:30 bean_sprouts:20 oil:15 | prawn fritters | serving (3)
`);
X('Maldives', 'Maldivian', AS, `
Roshi with mashuni | flour:70 tuna:50 coconut_meat:30 onion:10 | maldivian breakfast | plate
Gulha | flour:40 tuna:30 coconut_meat:15 oil:12 | fish balls maldives | serving (4)
Kulhi boakibaa | rice:60 tuna:50 coconut_meat:20 oil:8 | spicy fish cake | slice
`);
X('Mongolia', 'Mongolian', AS, `
Boortsog with milk tea | flour:50 oil:12 sugar:5 milk:150 green_tea:100 | boortsog breakfast | serving
Vegetable buuz | flour:60 cabbage:50 potato:30 onion:15 | veggie dumplings mongolia | serving (4)
`);
X('Myanmar', 'Burmese', AS, `
Mohinga (vegetarian) | rice_noodles:150 chickpea_flour:20 banana:0 onion:30 lemongrass:5 water:300 | vegetarian mohinga | bowl
Burmese tofu salad | chickpea_flour:60 cucumber:40 onion:15 peanuts:10 soy:5 | shan tofu salad | plate
Htamin jin | rice:180 tomato:60 potato:40 oil:10 | fermented rice balls | serving (3)
Mont lone yay paw | sticky_rice:60 brown_sugar:15 coconut_meat:10 | jaggery rice balls | serving (5)
`);
X('Nepal', 'Nepali', AS, `
Vegetable momo | flour:60 cabbage:60 carrots:20 onion:15 oil:5 | veg momo | serving (8)
Dal bhat (vegan) | lentils:150 rice:200 spinach:60 oil:8 | vegan dal bhat | plate
Chiura with yogurt | rice:60 yogurt:150 sugar:10 | beaten rice with curd | bowl
Aloo sandeko | potato:180 oil:10 chili:2 sesame:3 | nepali spiced potato | portion
Juju dhau | yogurt:200 sugar:10 | king curd | cup
`);
X('North Korea', 'North Korean', AS, `
Kimchi rice (North Korean) | rice:200 kimchi:60 sesame_oil:3 | north korean kimchi bap | plate
Potato pancakes (North Korean) | potato:150 oil:12 | gamja jeon north | serving (3)
`);
X('Oman', 'Omani', AS, `
Omani khubz ragag with egg | flour:40 egg:50 oil:5 | omani crepe bread | serving
Chickpea dango | chickpeas:180 lemon:5 | omani boiled chickpeas | bowl
Kahwa with dates | coffee:100 dates:30 sp_cardamom:0.5 | omani coffee | serving
`);
X('Palestine', 'Palestinian', AS, `
Zaatar and olive oil with bread | pita:70 olive_oil:15 sp_thyme:3 sesame:3 | zeit and zaatar | serving
Hummus msabaha | chickpeas:150 tahini:20 olive_oil:10 lemon:5 | warm whole chickpea hummus | bowl
Ka'ak with falafel | flour:70 sesame:8 chickpeas:60 oil:12 | jerusalem kaak falafel | sandwich
`);
X('Qatar', 'Qatari', AS, `
Qatari regag with cheese | flour:40 feta:30 oil:5 | regag cheese | serving
Khanfaroosh | flour:30 rice_flour:20 sugar:15 egg:15 oil:12 sp_cardamom:0.5 | qatari fritters | serving (3)
`);
X('Saudi Arabia', 'Saudi', AS, `
Ful with tamees | fava:180 olive_oil:10 cumin:1 flour:60 | saudi ful breakfast | plate
Shakshuka (Saudi) | egg:100 tomato:120 onion:20 oil:10 | saudi eggs tomato | plate
Masoob | bread:60 banana:100 honey:15 cream:20 | banana bread pudding saudi | bowl
Saudi coffee with dates | coffee:100 dates:30 sp_cardamom:0.5 | gahwa and dates | serving
`);
X('Singapore', 'Singaporean', AS, `
Chwee kueh | rice_flour:60 water:40 oil:8 radish_alt:0 | steamed rice cakes | serving (4)
Prata with curry | flour:80 ghee:12 lentils:80 | roti prata | plate
Ondeh ondeh | sticky_rice:40 brown_sugar:15 coconut_meat:10 | pandan balls | serving (5)
`);
X('Sri Lanka', 'Sri Lankan', AS, `
Kiribath with lunu miris | rice:180 coconut_milk:50 onion:15 chili:3 | milk rice | slice (2)
Pol roti | flour:60 coconut_meat:30 onion:10 | coconut roti | piece
Egg hoppers | rice_flour:60 coconut_milk:40 egg:50 | appa with egg | serving (2)
Vadai (Sri Lankan) | split_peas:80 onion:15 oil:15 | parippu vadai | serving (3)
Kokis | rice_flour:40 coconut_milk:20 oil:15 | sri lankan crisp cookie | serving (3)
`);
X('Syria', 'Syrian', AS, `
Syrian breakfast spread | pita:70 labneh_alt:0 yogurt:80 olives:20 tomato:40 olive_oil:8 | syrian breakfast | plate
Fatayer bi sabanekh | flour:60 spinach:80 onion:15 olive_oil:10 lemon:5 | spinach pies | serving (3)
Ma'amoul | semolina:40 butter:15 dates:25 | date cookies | serving (2)
`);
X('Taiwan', 'Taiwanese', AS, `
Taiwanese soy milk breakfast | soy_milk:300 flour:40 oil:12 | dou jiang and youtiao | serving
Fan tuan | sticky_rice:150 egg:30 flour:20 oil:10 | rice ball roll | roll
Taiwanese fried chicken cutlet | chicken_breast:150 flour:20 oil:20 | ji pai | piece
Pineapple cake (Taiwan) | flour:30 butter:15 sugar:10 pineapple:30 | feng li su | piece
`);
X('Tajikistan', 'Tajik', AS, `
Non with tea and jam | flour:80 black_tea:200 jam:20 | tajik breakfast | serving
Kurutob vegetarian | flour_tortilla:70 yogurt:100 tomato:60 onion:20 cucumber:40 oil:8 | vegetarian qurutob | plate
`);
X('Timor-Leste', 'Timorese', AS, `
Tukir | cassava_cooked:150 coconut_milk:40 | timor cassava | portion
Timorese coffee with bread | coffee:200 sugar:10 bread:60 | timor breakfast | serving
`);
X('Turkmenistan', 'Turkmen', AS, `
Chorek | flour:80 oil:5 | turkmen bread | piece
Pishme | flour:50 oil:15 sugar:5 | turkmen fried dough | serving (4)
`);
X('United Arab Emirates', 'Emirati', AS, `
Khameer | flour:60 sugar:10 milk:30 dates:20 | emirati bread | piece
Luqaimat with date syrup | flour:40 oil:15 molasses:20 sesame:3 | emirati sweet dumplings | serving (5)
Emirati breakfast with eggs and tomato | egg:100 tomato:80 onion:20 oil:8 pita:60 | emirati eggs | plate
`);
X('Uzbekistan', 'Uzbek', AS, `
Non with kaymak and honey | flour:80 cream:30 honey:15 | uzbek breakfast | serving
Samsa with pumpkin (Uzbek) | flour:60 pumpkin:80 onion:20 butter:8 | uzbek pumpkin samsa | serving (2)
Achichuk | tomato:150 onion:40 cucumber:50 | uzbek salad | portion
`);
X('Yemen', 'Yemeni', AS, `
Malawah | flour:80 butter:20 | yemeni flaky bread | piece
Ful Yemeni | fava:180 tomato:40 onion:20 oil:10 | yemeni ful | bowl
Shakshouka (Yemeni) | egg:100 tomato:100 green_pepper:30 oil:10 | yemeni eggs | plate
Yemeni tea with milk | black_tea:150 milk:80 sugar:12 sp_cardamom:0.5 | shai haleeb | cup
`);
// ---- round 3: Europe ----
X('Albania', 'Albanian', EUR, `
Petulla | flour:60 oil:15 feta:20 | albanian fried dough | serving (3)
Jani me fasule | kidney:200 onion:20 tomato_paste:10 oil:12 mint:2 | albanian bean soup | bowl
Trileçe | sponge:50 milk:60 condensed:20 cream:20 | tres leches albania | slice
`);
X('Andorra', 'Andorran', EUR, `
Coca de recapte | flour:60 red_pepper:40 eggplant:40 onion:20 olive_oil:10 | catalan vegetable flatbread | slice
Crema catalana | milk:120 egg:25 sugar:20 cornstarch:5 | catalan cream | ramekin
`);
X('Austria', 'Austrian', EUR, `
Semmel with butter and jam | roll:60 butter:10 jam:20 | austrian breakfast roll | roll
Käsekrainer | sausage:100 cheddar:15 roll:50 mustard:5 | cheese sausage | serving
Topfenstrudel | phyllo:30 cottage:80 sugar:15 egg:10 raisins:10 | quark strudel | slice
Liptauer on bread | rye_bread:50 cottage:60 butter:10 paprika:1 | liptauer spread | serving
Krautfleckerl | pasta:150 cabbage:120 onion:20 oil:10 | cabbage pasta | plate
Gemüselaibchen | potato:100 carrots:40 zucchini:40 egg:15 breadcrumbs:15 oil:12 | vegetable patties | serving (3)
`);
X('Belarus', 'Belarusian', EUR, `
Syrniki (Belarusian) | cottage:120 flour:20 egg:20 sugar:10 oil:10 | belarus cottage pancakes | serving (3)
Babka (potato) | potato:200 onion:20 egg:20 oil:10 | potato bake belarus | slice
Kholodnik | beets:100 kefir:200 cucumber:40 egg_boiled:25 | cold beet soup belarus | bowl
`);
X('Belgium', 'Belgian', EUR, `
Liège waffle | flour:50 butter:15 sugar:15 egg:10 | gaufre de liege | waffle
Belgian fries with mayonnaise | fries:200 mayo:30 | frites | cone
Chicons au gratin, vegetarian | celery:150 milk:80 cheddar:30 butter:8 flour:8 | endive gratin | portion
Pistolet with chocolate spread | roll:60 nutella:20 | belgian breakfast roll | roll
Stoemp | potato:180 carrots:50 leeks:40 butter:10 | belgian mash | portion
`);
X('Bosnia and Herzegovina', 'Bosnian', EUR, `
Sirnica | phyllo:60 cottage:60 egg:15 oil:10 | cheese pie bosnia | slice
Zeljanica | phyllo:60 spinach:80 cottage:30 oil:10 | spinach pie bosnia | slice
Krompiruša | phyllo:60 potato:80 onion:15 oil:10 | potato pie bosnia | slice
Bosnian coffee with lokum | coffee:60 sugar:15 | bosanska kafa | serving
`);
X('Bulgaria', 'Bulgarian', EUR, `
Mekitsi | flour:60 yogurt:20 oil:15 icing_sugar:5 | bulgarian fried dough | serving (2)
Kachamak | cornmeal:60 water:200 feta:30 butter:8 | bulgarian polenta | bowl
Lyutenitsa on bread | bread:60 red_pepper:50 tomato:30 oil:8 | lyutenitsa toast | serving
Gyuvech, vegetarian | potato:80 eggplant:60 red_pepper:50 tomato:60 okra:30 oil:12 | vegetable gyuvech | bowl
Boza | millet:40 sugar:20 water:250 | bulgarian millet drink | glass
`);
X('Croatia', 'Croatian', EUR, `
Burek sa sirom | phyllo:60 cottage:60 oil:12 | croatian cheese burek | slice
Fritule | flour:40 egg:10 raisins:10 oil:15 sugar:8 | croatian doughnuts | serving (5)
Blitva | spinach:150 potato:100 olive_oil:12 garlic:3 | chard and potatoes | portion
Zagorski štrukli | flour:50 cottage:60 cream:20 | baked cheese strukli | portion
`);
X('Cyprus', 'Cypriot', EUR, `
Halloumi and tomato breakfast | halloumi:60 tomato:60 cucumber:50 olives:15 bread:50 | cypriot breakfast | plate
Louvana | split_peas:150 onion:20 olive_oil:12 lemon:5 | yellow split pea puree | bowl
Pourgouri | bulgur:150 tomato:40 onion:20 olive_oil:10 | cypriot bulgur pilaf | plate
`);
X('Czechia', 'Czech', EUR, `
Smažený sýr | gouda:100 flour:10 egg:15 breadcrumbs:20 oil:15 fries:120 | fried cheese | plate
Chlebíček | baguette:30 potato:20 mayo:10 ham_slice:15 egg_boiled:15 | open sandwich czech | piece
Ovocné knedlíky | flour:60 cottage:30 strawberries:60 butter:10 sugar:10 | fruit dumplings | serving (3)
Bramborová polévka | potato:150 carrots:30 mushrooms:30 water:250 | czech potato soup | bowl
Koláče with poppy seed | flour:50 sugar:12 butter:10 milk:15 | czech poppy kolache | serving (2)
`);
X('Denmark', 'Danish', EUR, `
Rugbrød with cheese | rye_bread:50 butter:5 cheddar:25 | danish rye with cheese | piece
Smørrebrød with potato | rye_bread:50 butter:5 potato:60 mayo:10 onion:5 | potato open sandwich | piece
Risalamande | rice:60 milk:100 cream:40 almonds:10 sugar:10 | danish rice pudding | bowl
Øllebrød (alcohol-free) | rye_bread:80 water:150 sugar:15 milk:50 | rye bread porridge | bowl
`);
X('Estonia', 'Estonian', EUR, `
Hapukapsasupp | sauerkraut:120 potato:60 barley:20 water:250 | sauerkraut soup estonia | bowl
Kohuke | cottage:50 sugar:10 dark_choc:15 | curd snack bar | bar
Kringel | flour:50 butter:15 sugar:12 sp_cardamom:0.5 | estonian sweet braid | slice
`);
X('Finland', 'Finnish', EUR, `
Puuro with berries | oats:50 water:250 blueberries:50 butter:5 | finnish porridge | bowl
Korvapuusti | flour:45 butter:15 sugar:12 milk:20 sp_cinnamon:1 | slapped ear cinnamon bun | bun
Ruisleipä with cheese and cucumber | rye_bread:60 butter:5 cheddar:20 cucumber:30 | finnish rye breakfast | serving
Pinaattiletut | flour:40 milk:100 egg:30 spinach:50 butter:8 | spinach pancakes | serving (3)
`);
X('Hungary', 'Hungarian', EUR, `
Pogácsa | flour:50 butter:15 cheddar:15 sour_cream:10 | cheese scones hungary | serving (3)
Kakaós csiga | flour:50 butter:12 sugar:12 cocoa_powder:5 milk:20 | cocoa roll | piece
Főzelék with lentils | lentils:180 flour:8 oil:8 sour_cream:20 | lencsefozelek | bowl
Rakott krumpli, vegetarian | potato:200 egg_boiled:50 sour_cream:50 butter:8 | layered potatoes | portion
`);
X('Iceland', 'Icelandic', EUR, `
Hafragrautur | oats:50 water:250 milk:50 raisins:10 | icelandic porridge | bowl
Flatkaka with butter | rye_bread:50 butter:10 | icelandic flatbread | piece
Pönnukökur | flour:40 milk:100 egg:25 sugar:10 butter:8 | icelandic crepes | serving (3)
`);
X('Ireland', 'Irish', EUR, `
Irish porridge with honey | oats:50 milk:200 honey:12 | irish oatmeal | bowl
Vegetarian full Irish | egg_fried:100 potato:80 mushrooms:60 tomato:60 baked_beans:100 bread:40 | veggie full irish | plate
Potato farls | potato:120 flour:30 butter:8 | potato bread | serving (2)
Tayto-style cheese and onion crisps | potato:80 oil:15 cheddar:3 | crisps | bag
Irish brown bread with butter | wholemeal:60 buttermilk:20 butter:10 | wheaten bread | slice (2)
`);
X('Kosovo', 'Kosovar', EUR, `
Pite me spinaq | phyllo:60 spinach:80 cottage:30 oil:10 | kosovo spinach pie | slice
Llokuma | flour:60 yogurt:20 oil:15 | kosovo fried dough | serving (3)
`);
X('Latvia', 'Latvian', EUR, `
Pīrāgi, vegetarian | flour:50 butter:12 cabbage:50 onion:15 | cabbage pirags | serving (2)
Biezpiena sieriņš | cottage:50 sugar:10 dark_choc:15 | latvian curd snack | bar
Skābeņu zupa | spinach:120 potato:60 egg_boiled:25 sour_cream:20 water:200 | sorrel soup | bowl
`);
X('Liechtenstein', 'Liechtensteiner', EUR, `
Rösti with fried egg | potato:200 butter:15 egg_fried:50 | alpine rosti egg | plate
Apple strudel (Liechtenstein) | phyllo:30 apple:100 sugar:15 raisins:10 butter:10 | liechtenstein strudel | slice
`);
X('Lithuania', 'Lithuanian', EUR, `
Varškėčiai | cottage:120 flour:20 egg:20 sugar:10 oil:10 sour_cream:20 | lithuanian curd pancakes | serving (3)
Kibinai, vegetable | flour:60 butter:15 cabbage:50 mushrooms:30 | vegetable kibinai | piece
Šakotis | flour:20 butter:20 sugar:20 egg:40 | tree cake | slice
`);
X('Luxembourg', 'Luxembourgish', EUR, `
Quetschentaart | pie_crust:50 plum:100 sugar:15 | plum tart luxembourg | slice
Kniddelen | flour:60 egg:30 milk:40 butter:10 | luxembourg dumplings | plate
`);
X('Malta', 'Maltese', EUR, `
Pastizzi with ricotta | puff_pastry:60 ricotta:50 egg:5 | ricotta pastizzi | serving (2)
Pastizzi with peas | puff_pastry:60 peas:50 onion:10 curry:1 | pea pastizzi | serving (2)
Hobż biż-żejt | bread:80 tomato:50 olive_oil:12 capers:3 olives:10 | maltese bread with oil | serving
Kapunata | eggplant:100 red_pepper:60 tomato:80 capers:5 olive_oil:15 | maltese ratatouille | portion
`);
X('Moldova', 'Moldovan', EUR, `
Mămăligă with brânză | cornmeal:90 water:200 feta:40 | moldovan polenta and cheese | plate
Vărzări | flour:60 cabbage:80 oil:12 | moldovan cabbage pie | piece
`);
X('Monaco', 'Monégasque', EUR, `
Pan bagnat | baguette:100 tomato:50 egg_boiled:30 olives:15 olive_oil:12 lettuce:15 | nicoise sandwich | sandwich
Monaco vegetable stew | tomato:150 zucchini:80 olives:15 olive_oil:12 potato:80 | provencal vegetable stew | bowl
`);
X('Montenegro', 'Montenegrin', EUR, `
Priganice | flour:60 oil:15 honey:15 | montenegrin fritters with honey | serving (4)
Raštan | kale:150 potato:80 oil:10 | montenegrin kale stew | bowl
`);
X('North Macedonia', 'Macedonian', EUR, `
Mekici with feta | flour:60 yogurt:20 oil:15 feta:30 | macedonian fried dough cheese | serving (2)
Pindjur | red_pepper:100 eggplant:60 tomato:60 oil:15 garlic:3 | macedonian relish | portion
Gravče na tavče with bread | kidney:180 onion:30 oil:12 bread:50 | macedonian beans and bread | plate
`);
X('Norway', 'Norwegian', EUR, `
Brødskive with brown cheese and jam | bread:40 butter:5 cheddar:20 jam:10 | norwegian open sandwich | piece
Vafler (Norwegian) | flour:40 milk:60 egg:20 butter:10 sugar:8 jam:15 | norwegian waffles | serving (2)
Skillingsbolle | flour:45 butter:15 sugar:12 milk:20 sp_cinnamon:1 | bergen cinnamon bun | bun
Rømmegrøt | sour_cream:80 flour:15 milk:100 sugar:10 sp_cinnamon:0.5 | sour cream porridge | bowl
`);
X('Portugal', 'Portuguese', EUR, `
Pastel de nata | puff_pastry:30 milk:40 egg:15 sugar:12 | portuguese custard tart | tart
Torrada with butter | bread:80 butter:12 | portuguese toast | serving
Tosta mista | bread:70 ham_slice:30 cheddar:25 butter:5 | portuguese toastie | sandwich
Bolo do caco with garlic butter | flour:70 sweet_potato:20 butter:12 garlic:3 | madeira bread | piece
Sopa de legumes | potato:80 carrots:40 zucchini:40 onion:20 olive_oil:8 water:250 | portuguese vegetable soup | bowl
Feijoada vegetariana (Portuguese) | kidney:180 carrots:40 cabbage:40 tomato:40 rice:150 | portuguese bean stew veg | plate
`);
X('Romania', 'Romanian', EUR, `
Covrigi | flour:70 sesame:5 | romanian pretzels | piece
Zacuscă on bread | bread:60 eggplant:50 red_pepper:40 oil:10 | zacusca toast | serving
Plăcintă cu brânză | flour:60 cottage:60 oil:10 | romanian cheese pie | piece
Fasole bătută | kidney:180 olive_oil:12 garlic:3 onion:20 | romanian bean dip | portion
`);
X('San Marino', 'Sammarinese', EUR, `
Cassoni | flour:60 spinach:60 olive_oil:8 | filled flatbread san marino | piece
Bustrengo | cornmeal:30 flour:20 milk:60 apple:40 raisins:10 honey:10 | san marino cake | slice
`);
X('Serbia', 'Serbian', EUR, `
Kifle | flour:50 butter:10 milk:20 | serbian rolls | serving (2)
Proja | cornmeal:60 feta:25 egg:20 yogurt:30 oil:8 | serbian cornbread | slice
Ajvar with bread | bread:60 red_pepper:60 eggplant:30 oil:10 | ajvar sandwich | serving
Kačamak with yogurt | cornmeal:60 water:200 feta:20 yogurt:100 | serbian polenta | bowl
`);
X('Slovakia', 'Slovak', EUR, `
Šúľance with poppy seed | potato:150 flour:40 butter:10 sugar:10 | potato noodles sweet | plate
Pirohy | flour:60 potato:60 feta:20 butter:8 | slovak pierogi | serving (6)
Langoš (Slovak) | flour:80 oil:20 garlic:3 cheddar:20 | slovak langos | piece
`);
X('Slovenia', 'Slovenian', EUR, `
Ajdovi žganci | buckwheat:180 butter:10 | buckwheat spoonbread | bowl
Prekmurska gibanica | phyllo:40 cottage:40 apple:30 walnuts:15 sugar:15 butter:10 | layered cake | slice
Štruklji | flour:50 cottage:60 butter:10 | slovenian dumplings | portion
`);
X('Switzerland', 'Swiss', EUR, `
Zopf with butter and jam | flour:60 butter:15 milk:20 jam:15 | swiss braided bread | slice (2)
Raclette with potatoes | swiss:80 potato:200 pickles:20 | raclette | plate
Cheese fondue (alcohol-free) | swiss:100 bread:80 milk:40 cornstarch:5 | fondue moitie-moitie | serving
Basler Läckerli | flour:30 honey:20 almonds:10 | basel spice biscuits | serving (2)
`);
X('Ukraine', 'Ukrainian', EUR, `
Varenyky with potato | flour:60 potato:80 onion:20 oil:8 | potato dumplings ukraine | serving (8)
Varenyky with cherries | flour:60 cherries:80 sugar:10 sour_cream:20 | cherry varenyky | serving (8)
Pampushky with garlic | flour:60 oil:10 garlic:3 | garlic buns | serving (2)
Borscht, vegetarian | beets:120 cabbage:60 potato:60 carrots:30 kidney:40 water:250 | vegetarian borshch | bowl
Kasha with mushrooms | buckwheat:180 mushrooms:60 onion:20 oil:8 | buckwheat mushrooms | plate
`);
X('Holy See (Vatican City)', 'Vatican', EUR, `
Cornetto alla crema | croissant:60 milk:30 egg:10 sugar:8 | cream filled cornetto | pastry
Pizza bianca | flour:80 olive_oil:15 | roman white pizza | slice
`);
// ---- round 3: Caribbean and Central America ----
X('Antigua and Barbuda', 'Antiguan', NA, `
Antiguan black pineapple slices | pineapple:200 | black pineapple | serving
Johnny cakes (Antigua) | flour:60 butter:10 milk:25 oil:12 | antiguan johnny cakes | serving (2)
`);
X('Aruba', 'Aruban', TE, `
Pastechi with cheese | flour:50 oil:15 gouda:30 | aruban pastechi | piece
Funchi fries | cornmeal:80 water:150 oil:15 | fried funchi | portion
`);
X('Barbados', 'Barbadian', NA, `
Bajan salt bread with cheese | roll:70 cheddar:30 | salt bread and cheese | serving
Bajan coconut bread | flour:50 coconut_meat:25 sugar:15 butter:10 raisins:10 | barbados sweet bread | slice
Cou-cou | cornmeal:70 okra:60 water:150 butter:8 | bajan cou cou | portion
`);
X('Belize', 'Belizean', NA, `
Belizean powder buns | flour:50 sugar:15 butter:12 raisins:10 | powder bun | bun
Garnaches | corn_tortilla:40 oil:10 refried:50 cheddar:15 cabbage:20 | belize garnaches | serving (3)
Johnny cakes (Belizean) | flour:60 coconut_milk:20 butter:10 | belize johnny cakes | serving (2)
`);
X('Bermuda', 'Bermudian', TE, `
Bermuda Johnny bread | flour:60 butter:10 milk:30 sugar:5 | johnny bread | slice
Cassava pie (Bermudian, vegetarian) | cassava:120 egg:30 butter:15 sugar:20 | bermuda cassava pie | slice
`);
X('Costa Rica', 'Costa Rican', NA, `
Gallo pinto vegano | rice:150 black_beans:100 red_pepper:20 onion:15 oil:8 | vegan gallo pinto | plate
Tamal de elote | corn:150 milk:30 sugar:15 butter:8 | sweet corn tamal | piece
Arreglados | roll:60 kidney:40 cheddar:20 | costa rican snack sandwich | piece
Agua dulce | brown_sugar:30 water:250 milk:30 | costa rican sugar drink | cup
`);
X('Cuba', 'Cuban', NA, `
Tostada cubana with café con leche | bread:70 butter:12 coffee:60 milk:150 sugar:10 | cuban breakfast | serving
Congrí vegano | rice:180 black_beans:100 onion:15 green_pepper:20 oil:8 | vegan congri | plate
Yuca con mojo | cassava_cooked:200 olive_oil:15 garlic:5 lime:8 | yuca mojo | portion
Pastelito de guayaba | puff_pastry:60 guava:40 sugar:5 | guava pastry | pastry
Croqueta de queso | cheddar:30 milk:30 flour:15 breadcrumbs:10 oil:10 | cheese croquettes cuba | serving (3)
`);
X('Curaçao', 'Curaçaoan', TE, `
Pan dushi | flour:60 sugar:12 butter:10 | sweet bread curacao | roll
Kokada (Curaçao) | coconut_meat:40 sugar:25 | curacao coconut sweet | piece
`);
X('Dominica', 'Dominican (Dominica)', NA, `
Dominica bakes with cheese | flour:70 oil:15 cheddar:30 | fried bakes cheese | serving
Dasheen with coconut | taro:200 coconut_milk:50 | dominica dasheen | plate
`);
X('Dominican Republic', 'Dominican', NA, `
Mangú vegano | green_plantain:200 olive_oil:10 onion:40 vinegar:5 | vegan mangu | plate
Yaniqueques | flour:60 oil:20 | dominican johnny cakes | serving (2)
Locrio de berenjena | rice:200 eggplant:100 tomato_paste:15 oil:10 | eggplant rice | plate
Batida de lechosa | papaya:150 milk:150 sugar:15 | papaya shake | glass
`);
X('El Salvador', 'Salvadoran', NA, `
Pupusas de frijol | masa:120 refried:60 cabbage:40 | bean pupusas | serving (2)
Pupusas de loroco | masa:120 mozzarella:40 spinach:15 | loroco pupusas | serving (2)
Pastelitos salvadoreños de papa | masa:60 potato:50 oil:15 | potato pastelitos | serving (3)
Quesadilla salvadoreña | flour:40 cheddar:30 sugar:20 butter:12 egg:15 sour_cream:20 | salvadoran cheese cake | slice
`);
X('Grenada', 'Grenadian', NA, `
Grenadian bakes | flour:70 oil:15 | grenada bakes | serving (2)
Callaloo soup (Grenada, vegan) | spinach:120 okra:40 coconut_milk:60 pumpkin:40 water:150 | vegan callaloo soup | bowl
Nutmeg jam on bread | bread:60 jam:20 | grenada nutmeg jam toast | serving
`);
X('Guadeloupe', 'Guadeloupean', TE, `
Accras de légumes | flour:40 spinach:30 carrots:20 oil:15 | vegetable accras | serving (4)
Pain au beurre | flour:60 butter:15 sugar:10 | guadeloupe butter bread | slice
`);
X('Guatemala', 'Guatemalan', NA, `
Desayuno chapín | egg_scrambled:100 black_beans:80 plantain_fried:80 cheddar:20 corn_tortilla:50 | guatemalan breakfast | plate
Atol de elote | corn:100 milk:150 sugar:15 | corn drink | cup
Tostadas guatemaltecas | taco_shell:30 black_beans:50 tomato:40 onion:10 | guatemalan tostadas | serving (2)
Plátanos en mole | ripe_plantain:150 dark_choc:15 sesame:5 tomato:30 | plantains in mole | portion
`);
X('Haiti', 'Haitian', NA, `
Diri kole ak pwa | rice:180 kidney:100 oil:10 onion:15 | haitian rice and beans | plate
Akra (Haitian) | taro:100 flour:10 oil:15 | malanga fritters | serving (4)
Labouyi bannann | green_plantain:100 milk:150 sugar:15 sp_cinnamon:0.5 | plantain porridge haiti | bowl
Pen patat | sweet_potato:120 banana:40 coconut_milk:40 sugar:20 | sweet potato pudding haiti | slice
`);
X('Honduras', 'Honduran', NA, `
Baleada sencilla | flour_tortilla:70 refried:60 sour_cream:20 | simple baleada | piece
Baleada with egg and avocado | flour_tortilla:70 refried:60 egg_scrambled:50 avocado:40 sour_cream:15 | baleada especial | piece
Pastelitos de perro (vegetarian) | masa:60 potato:50 oil:15 | honduran pastelitos | serving (3)
`);
X('Martinique', 'Martinican', TE, `
Pain coco (Martinique) | flour:50 coconut_meat:20 sugar:12 butter:8 | martinique coconut bread | slice
Lentilles créoles | lentils:180 onion:20 tomato:30 thyme_fresh:2 oil:8 | creole lentils | bowl
`);
X('Nicaragua', 'Nicaraguan', NA, `
Gallo pinto nicaragüense | rice:150 kidney:100 onion:15 oil:10 | nicaraguan gallo pinto | plate
Quesillo | corn_tortilla:50 mozzarella:50 sour_cream:30 onion:10 | nicaraguan quesillo | serving
Rosquillas | cornmeal:40 feta:20 butter:10 egg:10 | corn cheese rings | serving (4)
`);
X('Panama', 'Panamanian', NA, `
Hojaldras | flour:60 oil:15 sugar:5 | panamanian fry bread | piece
Tortilla de maíz con queso blanco | masa:80 oil:10 feta:30 | panama corn tortilla breakfast | serving
Patacones panameños | green_plantain:150 oil:15 | panama tostones | serving
`);
X('Puerto Rico', 'Puerto Rican', TE, `
Pan sobao with butter | roll:70 butter:10 | puerto rican bread | roll
Mallorca | flour:50 butter:12 sugar:12 egg:10 icing_sugar:5 | sweet roll puerto rico | piece
Alcapurrias de yuca (vegetarian) | cassava:120 oil:15 | yuca fritters | serving (2)
Arroz con habichuelas | rice:180 kidney:100 tomato_paste:10 oil:8 | rice and beans puerto rico | plate
`);
X('Saint Kitts and Nevis', 'Kittitian', NA, `
Coconut dumplings (Kittitian) | flour:60 coconut_meat:15 water:30 | coconut dumplings | serving (3)
Spicy plantains (St Kitts) | plantain_fried:150 chili:2 | kittitian plantains | serving
`);
X('Saint Lucia', 'Saint Lucian', NA, `
Accra (Saint Lucia) | salt_cod:40 flour:40 oil:15 | saint lucia accra | serving (4)
Bakes and cocoa tea | flour:70 oil:15 cocoa_powder:10 milk:150 sugar:12 | st lucian breakfast | serving
`);
X('Saint Vincent and the Grenadines', 'Vincentian', NA, `
Vincy bakes | flour:70 oil:15 | vincentian bakes | serving (2)
Arrowroot biscuits | tapioca:20 flour:15 butter:8 sugar:8 | svg arrowroot cookies | serving (2)
`);
X('The Bahamas', 'Bahamian', NA, `
Bahamian grits breakfast | cornmeal:60 water:200 butter:10 egg_fried:50 | bahamian grits breakfast | plate
Coconut tart (Bahamian) | pie_crust:40 coconut_meat:30 sugar:20 | bahamian coconut tart | slice
`);
X('Trinidad and Tobago', 'Trinidadian', NA, `
Sweet bread and cocoa tea | flour:50 coconut_meat:20 sugar:15 butter:10 cocoa_powder:10 milk:150 | trini breakfast | serving
Channa and aloo | chickpeas:120 potato:100 curry:4 oil:10 | curry channa aloo | bowl
Vegan doubles | flour:60 oil:15 chickpeas:80 curry:3 tamarind:10 | doubles vegan | serving
Pumpkin talkari | pumpkin:200 oil:8 garlic:3 | pumpkin choka | portion
`);


/** Dishes from here on go to the second data file (public/data/foods-more.json): the main file is near its offline-cache limit. */
const LATER_FROM = NEW.length;
Object.assign(K, { cranberries: 'Cranberries, raw', nopales: 'Nopales, cooked, without salt', radish: 'Radish', chayote: 'Chayote, fruit, cooked, boiled, drained, without salt', jicama: 'Jicama, raw', tomatillo: 'Tomatillos, raw', green_chili: 'Peppers, hot chili, green, raw', squash_flowers: 'Pumpkin flowers, cooked, boiled, drained, without salt', cotija: 'Queso cotija', lard: 'Lard', guava_paste: 'Guava paste', epazote: 'Epazote, raw', summer_squash: 'Squash, summer, all varieties, cooked, boiled, drained, without salt' });
// ======================= ROUND 4: REGIONAL, FESTIVAL, STREET AND HOME DISHES — AMERICAS =======================
X('United States of America', 'American', NA, `
Hoppin' John with collards | cowpeas:150 rice:120 kale:80 onion:20 oil:8 | new year black-eyed peas | plate
Succotash | corn:100 fava:80 butter:8 onion:15 | southern succotash | portion
Fried green tomatoes | tomato:150 cornmeal:25 egg:15 oil:15 | fried green tomatoes | serving (4 slices)
Pimento cheese sandwich | bread:70 cheddar:40 mayo:15 red_pepper:15 | pimento cheese | sandwich
Tomato pie (Southern) | pie_crust:50 tomato:100 cheddar:30 mayo:15 | southern tomato pie | slice
Brunswick stew | chicken_meat:70 pork_shoulder:40 corn:40 fava:40 tomato_canned:80 | brunswick stew | bowl
Frogmore-style shrimp boil | shrimp:120 corn:100 potato:100 sausage:40 | low country boil | plate
Maque choux | corn:150 red_pepper:30 onion:20 butter:10 cream:20 | cajun corn | portion
Étouffée, crawfish-style shrimp | shrimp:130 butter:15 flour:10 onion:30 celery:20 rice:150 | etouffee | plate
Muffuletta | baguette:100 ham_slice:30 provolone:25 olives:25 olive_oil:8 | new orleans muffuletta | sandwich
Beignets | flour:50 sugar:8 milk:20 oil:15 icing_sugar:10 | new orleans beignets | serving (3)
Bread pudding with praline | bread:60 milk:80 egg:25 brown_sugar:20 walnuts:10 | praline bread pudding | portion
Chicago deep dish slice | flour:70 butter:10 mozzarella:60 marinara:50 sausage:30 | deep dish pizza | slice
Italian beef sandwich | baguette:90 beef:100 green_pepper:20 stock:30 | chicago italian beef | sandwich
Cincinnati chili | pasta:150 beef_mince:90 tomato_canned:60 cheddar:30 sp_cinnamon:0.5 | cincinnati chili spaghetti | plate
Hot brown | bread:60 turkey:80 bacon:15 milk:60 cheddar:25 tomato:30 | kentucky hot brown | plate
Burgoo | beef:50 chicken_meat:50 corn:40 potato:50 tomato_canned:60 water:150 | kentucky burgoo | bowl
Pierogi, Pittsburgh-style | flour:60 potato:60 cheddar:20 butter:10 onion:15 | pittsburgh pierogies | serving (6)
Scrapple | pork_shoulder:50 cornmeal:30 water:30 oil:8 | philadelphia scrapple | slice (2)
Soft pretzel, Philly | flour:80 salt:1 mustard:5 | philly pretzel | pretzel
Shoofly pie | pie_crust:40 molasses:30 flour:15 brown_sugar:15 butter:8 | pennsylvania dutch pie | slice
Chow-chow relish | cabbage:60 green_pepper:30 onion:20 vinegar:15 sugar:10 | chow chow | portion
New England boiled dinner | beef_brisket:120 cabbage:80 potato:100 carrots:50 | boiled dinner | plate
Clam cakes | clams:40 flour:40 milk:20 egg:10 oil:15 | rhode island clam cakes | serving (3)
Johnnycakes, Rhode Island | cornmeal:50 water:50 butter:8 | rhode island johnnycake | serving (2)
Fluffernutter sandwich | bread:70 peanut_butter:25 marshmallow:15 | fluffernutter | sandwich
Indian pudding | cornmeal:20 milk:150 molasses:20 sp_ginger:0.5 sp_cinnamon:0.5 | new england cornmeal pudding | bowl
Hotdish (tater tot) | beef_mince:80 potato:100 green_beans:50 milk:40 cheddar:20 | minnesota hotdish | portion
Juicy Lucy | beef_patty:120 cheddar:25 burger_bun:60 | jucy lucy burger | burger
Wild rice soup | brown_rice:60 chicken_meat:60 carrots:30 celery:20 cream:30 stock:200 | minnesota wild rice soup | bowl
Booyah | chicken_meat:70 beef:40 potato:50 cabbage:40 carrots:30 water:250 | wisconsin booyah | bowl
Cheese curds, fried | cheddar:60 flour:15 milk:15 oil:15 | wisconsin cheese curds | serving
Runza | flour:70 beef_mince:60 cabbage:50 onion:15 | nebraska runza | sandwich
Chislic | lamb:120 salt:1 | south dakota chislic | serving
Pasty, Michigan | flour:70 butter:20 beef:60 potato:50 onion:15 | yooper pasty | pasty
Coney dog | sausage:60 roll:50 beef_mince:40 onion:10 mustard:5 | detroit coney | hot dog
Green chile stew | pork_shoulder:100 green_pepper:80 potato:80 onion:20 water:200 | new mexico green chile stew | bowl
Navajo tacos, vegetarian | flour:70 oil:20 kidney:80 lettuce:20 cheddar:20 salsa:20 | frybread taco vegetarian | piece
Sopaipillas with honey | flour:50 oil:15 honey:15 | new mexico sopaipillas | serving (2)
Posole verde | hominy:150 chicken_meat:80 green_pepper:40 water:200 | green posole | bowl
Calabacitas | zucchini:150 corn:60 green_pepper:30 cheddar:20 oil:8 | new mexico squash | portion
Chimichanga | flour_tortilla:80 beef:80 kidney:30 oil:15 cheddar:20 | fried burrito | piece
Sonoran hot dog | sausage:60 roll:60 bacon:15 kidney:30 tomato:20 mayo:10 | arizona hot dog | hot dog
Indian fry bread with honey | flour:70 oil:20 honey:15 | frybread sweet | piece
Hatch chile cheeseburger | beef_patty:110 green_pepper:30 cheddar:20 burger_bun:60 | green chile burger | burger
Fish taco, Baja-style | fish:100 flour:15 oil:12 corn_tortilla:60 cabbage:30 mayo:10 | baja fish tacos | serving (2)
California roll | rice_short:150 crab:40 avocado:30 cucumber:20 laver:3 | california maki | roll (8)
Cioppino | fish:80 shrimp:50 mussels:40 clams:40 tomato_canned:150 | san francisco seafood stew | bowl
Sourdough bread bowl with chowder | bread:150 clams:60 potato:60 milk:150 butter:8 | clam chowder bread bowl | bowl
Mission burrito | flour_tortilla:110 rice:100 kidney:80 beef:80 cheddar:25 sour_cream:20 salsa:30 | san francisco burrito | burrito
Garlic noodles | egg_noodles:180 butter:15 garlic:8 parmesan:10 | sf garlic noodles | plate
Frito pie | corn_tortilla:50 oil:12 beef_mince:70 kidney:40 cheddar:20 onion:10 | frito pie | bag
Breakfast kolache | flour:60 sugar:8 butter:10 sausage:40 cheddar:15 | texas klobasnek | piece
Texas sheet cake | flour:35 sugar:30 butter:20 cocoa_powder:6 buttermilk:20 walnuts:5 | chocolate sheet cake | slice
Chicken fried chicken | chicken_breast:150 flour:25 egg:15 oil:20 gravy:60 | country fried chicken | plate
Brisket plate | beef_brisket:150 bread:30 pickles:15 onion:10 | texas bbq brisket | plate
Burnt ends | beef_brisket:120 bbq:30 | kansas city burnt ends | portion
Toasted ravioli | pasta:80 beef_mince:30 breadcrumbs:15 oil:15 marinara:30 | st louis toasted ravioli | serving (6)
Gooey butter cake | flour:30 butter:20 sugar:25 cream_cheese:25 egg:15 | st louis gooey cake | slice
St. Paul sandwich | egg:60 bean_sprouts:30 onion:15 oil:12 bread:70 mayo:10 | st paul egg foo young sandwich | sandwich
Hawaiian plate lunch, kalua pork | pork_shoulder:120 rice:180 pasta:60 mayo:20 | kalua pig plate | plate
Poke, ahi shoyu | tuna_raw:120 soy:12 onion:15 sesame_oil:5 | ahi shoyu poke | bowl
Saimin | egg_noodles:150 ham_slice:30 egg:25 stock:250 | hawaiian saimin | bowl
Malasadas (Hawaiian) | flour:50 sugar:15 egg:10 milk:20 oil:15 | portuguese doughnut hawaii | serving (2)
Haupia | coconut_milk:100 sugar:15 cornstarch:12 | coconut pudding hawaii | square
Shave ice | sugar:30 water:150 | hawaiian shave ice | cup
Butter mochi | sticky_rice:50 coconut_milk:40 butter:12 sugar:25 egg:15 | hawaiian butter mochi | square
Fry sauce and fries | fries:150 mayo:15 ketchup:15 | utah fry sauce | serving
Funeral potatoes | potato:150 sour_cream:30 cheddar:30 cornflakes:10 butter:8 | utah cheesy potatoes | portion
Huckleberry pancakes | flour:60 milk:90 egg:25 blueberries:50 butter:8 | montana huckleberry pancakes | stack (3)
Salmon candy | salmon:60 brown_sugar:10 | alaska smoked salmon candy | portion
Reindeer-style sausage with eggs | sausage:80 egg_scrambled:100 | alaskan sausage breakfast | plate
Pumpkin roll | flour:20 pumpkin:40 sugar:20 egg:20 cream_cheese:25 icing_sugar:10 | thanksgiving pumpkin roll | slice
Cranberry sauce, homemade | cranberries:100 sugar:30 oj:20 | thanksgiving cranberry sauce | portion
Stuffing, homemade | bread:80 butter:15 onion:20 celery:20 stock:60 | thanksgiving stuffing | portion
Deviled crab | crab:80 breadcrumbs:15 mayo:15 egg:10 | maryland deviled crab | serving
Crab cakes, Maryland | crab:120 breadcrumbs:15 mayo:15 egg:10 mustard:3 | maryland crab cake | serving (2)
Smith Island cake | flour:30 sugar:30 butter:15 egg:15 dark_choc:20 | maryland layer cake | slice
Pepperoni roll | flour:70 pepperoni:25 | west virginia pepperoni roll | roll
Half-smoke | sausage:100 roll:60 onion:15 beef_mince:30 | dc half smoke | hot dog
Garbage plate | beef_patty:110 pasta:80 fries:80 baked_beans:60 onion:15 | rochester garbage plate | plate
Buffalo wings with blue cheese | wing:200 butter:10 sp_cayenne:1 blue_cheese:20 celery_raw:30 | buffalo wings | serving (8)
Beef on weck | roll:70 beef:100 | buffalo beef on weck | sandwich
Chicken riggies | pasta:180 chicken_breast:80 red_pepper:30 cream:40 marinara:60 | utica riggies | plate
Spiedie | chicken_breast:120 olive_oil:10 lemon:5 roll:50 | binghamton spiedie | sandwich
Bagel with schmear and tomato | bagel:100 cream_cheese:30 tomato:30 | new york bagel | bagel
Black and white cookie | flour:40 sugar:25 butter:12 egg:10 icing_sugar:20 cocoa_powder:3 | new york cookie | cookie
Knish, potato | flour:40 potato:100 onion:20 oil:10 | potato knish | knish
Egg cream (soda fountain) | milk:120 cocoa_powder:8 sugar:20 water:150 | new york egg cream | glass
`);
X('Mexico', 'Mexican', NA, `
Cochinita pibil tacos | pork_shoulder:110 oj:20 corn_tortilla:60 onion:15 | yucatan cochinita | serving (3)
Panuchos | corn_tortilla:60 refried:40 chicken_meat:50 oil:10 lettuce:15 | yucatan panuchos | serving (2)
Salbutes | corn_tortilla:60 oil:15 chicken_meat:50 tomato:20 cabbage:15 | yucatan salbutes | serving (2)
Papadzules | corn_tortilla:90 egg_boiled:60 pumpkin:40 tomato:50 | yucatan papadzules | serving (3)
Sopa de lima | chicken_meat:80 corn_tortilla:20 oil:8 lime:15 stock:250 | yucatan lime soup | bowl
Mole negro with rice | chicken_thigh:150 dark_choc:15 chili_powder:5 raisins:8 sesame:5 rice:150 | oaxacan black mole | plate
Tlayuda | corn_tortilla:80 refried:60 mozzarella:40 cabbage:20 avocado:30 | oaxacan pizza | piece
Memelas | masa:90 refried:40 feta:20 salsa:20 | oaxacan memelas | serving (2)
Enfrijoladas | corn_tortilla:90 black_beans:100 feta:20 sour_cream:15 | bean sauce tortillas | serving (3)
Entomatadas | corn_tortilla:90 tomato:120 feta:20 sour_cream:15 | tomato sauce tortillas | serving (3)
Chiles en nogada | green_pepper:150 pork_mince:60 apple:30 walnuts:25 cream:30 | puebla stuffed chiles | serving
Cemita poblana | roll:90 chicken_breast:80 avocado:40 mozzarella:30 | puebla cemita | sandwich
Chalupas poblanas | corn_tortilla:60 oil:12 pork_shoulder:40 salsa:30 onion:10 | puebla chalupas | serving (4)
Mole de olla | beef:120 corn:50 zucchini:50 green_beans:30 water:250 | beef vegetable mole soup | bowl
Pozole blanco | hominy:150 pork_shoulder:80 cabbage:20 radish:15 water:250 | white pozole | bowl
Birria tacos | beef:110 corn_tortilla:60 onion:15 stock:80 | quesabirria | serving (3)
Tortas ahogadas | roll:80 pork_shoulder:100 tomato:80 chili:5 | guadalajara drowned sandwich | torta
Carne en su jugo | beef:130 kidney:60 bacon:15 stock:200 | jalisco beef in its juice | bowl
Machaca con huevo | beef:60 egg:100 tomato:30 onion:15 flour_tortilla:50 | northern machaca eggs | plate
Cabrito-style roast goat | goat:180 | monterrey cabrito | portion
Discada | beef:70 pork_shoulder:40 bacon:15 sausage:30 onion:30 | northern discada | serving
Burritos de frijol (Chihuahua) | flour_tortilla:70 refried:80 cheddar:20 | bean burrito northern | burrito
Tacos de canasta | corn_tortilla:60 potato:60 oil:15 | basket tacos | serving (3)
Tacos al pastor | pork_shoulder:100 pineapple:30 corn_tortilla:60 onion:10 | al pastor | serving (3)
Tacos de suadero | beef:100 corn_tortilla:60 onion:10 | suadero tacos | serving (3)
Tacos de carnitas | pork_shoulder:110 corn_tortilla:60 onion:10 | carnitas tacos | serving (3)
Tacos de nopal | nopales:100 corn_tortilla:60 onion:15 cotija:15 | cactus tacos | serving (3)
Tacos de hongos | mushrooms:120 onion:20 oil:8 corn_tortilla:60 | mushroom tacos | serving (3)
Tacos de papa | potato:120 oil:15 corn_tortilla:60 salsa:20 | potato tacos | serving (3)
Tacos dorados | corn_tortilla:60 chicken_meat:60 oil:15 sour_cream:15 lettuce:15 | flautas | serving (3)
Gorditas de chicharrón | masa:90 pork_belly:40 oil:10 | gorditas | serving (2)
Gorditas de requesón | masa:90 ricotta:40 oil:10 | ricotta gorditas | serving (2)
Sopes | masa:90 refried:40 lettuce:15 feta:15 sour_cream:15 | sopes | serving (2)
Huaraches | masa:100 refried:50 salsa:30 feta:20 | huarache | piece
Tlacoyos | masa:90 fava:50 feta:20 salsa:20 | blue corn tlacoyos | serving (2)
Quesadillas de flor de calabaza | masa:80 mozzarella:30 squash_flowers:40 | squash blossom quesadilla | serving (2)
Elote asado | corn:150 mayo:10 feta:10 chili_powder:1 lime:5 | grilled corn | cob
Tamales de rajas con queso | masa:100 green_pepper:30 mozzarella:30 oil:8 | rajas tamales | serving (2)
Tamales dulces | masa:100 sugar:20 raisins:10 butter:10 | sweet tamales | serving (2)
Arroz rojo | rice:180 tomato:40 onion:15 oil:8 | mexican red rice | portion
Frijoles charros | kidney:180 bacon:15 tomato:30 onion:15 | cowboy beans | bowl
Frijoles de la olla | black_beans:200 onion:15 | pot beans | bowl
Calabacitas a la mexicana | zucchini:150 corn:40 tomato:40 onion:15 oil:8 | mexican squash | portion
Nopales salad | nopales:120 tomato:50 onion:15 cotija:15 coriander:3 | ensalada de nopales | bowl
Caldo de res | beef:100 corn:50 potato:60 carrots:40 cabbage:40 water:250 | mexican beef soup | bowl
Caldo tlalpeño | chicken_meat:80 chickpeas:40 carrots:30 avocado:30 water:250 | tlalpeno soup | bowl
Sopa de tortilla | corn_tortilla:40 oil:10 tomato:80 avocado:30 feta:15 stock:200 | tortilla soup | bowl
Albóndigas en chipotle | beef_mince:120 rice:15 tomato:80 chili:3 | chipotle meatballs | serving
Bistec a la mexicana | beef:150 tomato:60 onion:20 green_pepper:15 oil:8 | mexican steak | portion
Pescado a la veracruzana | fish:170 tomato:80 olives:15 capers:5 olive_oil:10 | veracruz fish | portion
Camarones a la diabla | shrimp:150 tomato:60 chili:5 butter:8 | deviled shrimp | portion
Aguachile | shrimp:130 lime:20 cucumber:40 onion:15 chili:3 | sinaloa aguachile | plate
Tostada de ceviche | taco_shell:30 fish:80 lime:15 tomato:30 onion:10 | ceviche tostada | serving (2)
Huevos motuleños | corn_tortilla:50 egg_fried:100 black_beans:50 ham:20 peas:15 salsa:30 | motul eggs | plate
Chilaquiles verdes | corn_tortilla:80 oil:15 salsa:80 sour_cream:20 onion:10 | green chilaquiles | plate
Enchiladas suizas | corn_tortilla:90 chicken_meat:80 cream:40 mozzarella:30 salsa:50 | swiss enchiladas | serving (3)
Enchiladas mineras | corn_tortilla:90 potato:50 carrots:30 feta:20 salsa:40 | guanajuato enchiladas | serving (3)
Molletes dulces | baguette:80 butter:10 sugar:10 sp_cinnamon:0.5 | sweet molletes | serving (2)
Pan de muerto | flour:60 sugar:15 butter:12 egg:15 oj:5 | day of the dead bread | piece
Rosca de reyes | flour:60 sugar:15 butter:12 egg:15 apricot_dried:10 | kings cake | slice
Buñuelos mexicanos | flour:40 oil:15 sugar:10 sp_cinnamon:0.5 | mexican bunuelos | piece
Capirotada | bread:60 brown_sugar:25 raisins:10 cheddar:15 peanuts:10 | lenten bread pudding | portion
Jericalla | milk:120 egg:30 sugar:20 | guadalajara custard | ramekin
Cajeta crepes | flour:30 milk:60 egg:20 condensed:30 walnuts:8 | crepas de cajeta | serving (2)
Gelatina de mosaico | gelatine:4 condensed:40 milk:60 sugar:10 | mosaic jello | cup
Mangonada | mango:150 sorbet:60 chili_powder:1 lime:5 | mango chamoy | cup
Paletas de fresa | strawberries:80 sugar:15 water:30 | strawberry ice pop | pop
Agua de pepino con limón | cucumber:100 lime:20 sugar:20 water:200 | cucumber lime water | glass
Café de olla | coffee:240 brown_sugar:15 sp_cinnamon:0.5 | pot coffee | cup
`);
X('Canada', 'Canadian', NA, `
Pâté chinois | beef_mince:110 corn_canned:80 mash:180 | quebec shepherds pie | portion
Cretons on toast | pork_mince:50 bread:60 | quebec pork spread | serving
Fèves au lard | kidney:180 molasses:15 pork_belly:20 | quebec baked beans | portion
Tarte au sucre à la crème | pie_crust:45 brown_sugar:30 cream:25 | quebec sugar cream pie | slice
Grands-pères au sirop | flour:50 milk:30 butter:8 maple:40 | maple dumplings | serving (3)
Oreilles de crisse | pork_belly:40 | quebec crispy pork | serving
Ragoût de boulettes | pork_mince:120 flour:10 potato:80 gravy:60 | quebec meatball stew | bowl
Pea soup with ham hock (Québec) | split_peas:100 ham:40 carrots:30 onion:20 water:250 | soupe aux pois jaunes | bowl
Bannock, Métis style | flour:70 oil:8 milk:30 raisins:10 | metis bannock | piece
Three sisters soup | corn:80 kidney:80 butternut:100 water:250 | haudenosaunee soup | bowl
Pemmican-style bar | beef:30 blueberries:20 | dried meat berry bar | bar
Jiggs dinner | beef_brisket:100 potato:100 cabbage:80 carrots:50 split_peas:40 | newfoundland jiggs | plate
Toutons with molasses | flour:60 oil:12 molasses:20 | newfoundland fried dough | serving (2)
Cod au gratin | cod:150 milk:80 cheddar:30 breadcrumbs:10 butter:8 | newfoundland cod | portion
Lobster roll, Maritime | crab:110 mayo:15 roll:60 celery_raw:10 | maritime lobster roll | roll
Rappie pie | potato:200 chicken_meat:70 stock:80 | acadian rappie | portion
Hodge podge | potato:100 green_beans:60 carrots:50 peas:30 cream:40 butter:10 | nova scotia hodge podge | bowl
Blueberry grunt | blueberries:100 flour:30 sugar:15 butter:8 | nova scotia grunt | portion
Fricot | chicken_meat:80 potato:100 onion:20 flour:20 water:200 | acadian chicken stew | bowl
Pouding chômeur aux pommes | flour:35 sugar:15 butter:10 apple:50 maple:20 | apple poor man's pudding | portion
Halifax donair pizza slice | flour:70 beef_mince:50 mozzarella:30 condensed:15 | donair pizza | slice
Montreal steak spice burger | beef_patty:120 sp_pepper:1 burger_bun:60 | montreal burger | burger
Bagel with smoked meat | bagel:90 beef_brisket:60 mustard:5 | smoked meat bagel | bagel
Smoked meat poutine | fries:180 cheddar:40 gravy:60 beef_brisket:40 | smoked meat poutine | plate
Japadog-style hot dog | sausage:60 roll:50 laver:2 mayo:10 teriyaki:10 | vancouver japadog | hot dog
B.C. salmon burger | salmon:120 burger_bun:60 lettuce:15 mayo:10 | salmon burger | burger
Bannock tacos | flour:60 oil:15 beef_mince:60 lettuce:20 cheddar:15 salsa:20 | indian taco canada | piece
Perogies with sour cream (Prairies) | flour:60 potato:60 cheddar:15 sour_cream:30 onion:15 butter:8 | prairie perogies | serving (6)
Holubtsi, Prairie Ukrainian | cabbage_cooked:120 rice:60 onion:20 butter:8 | prairie cabbage rolls | serving (3)
Saskatoon berry pancakes | flour:60 milk:90 egg:25 blueberries:50 maple:15 | prairie pancakes | stack (3)
Alberta beef dip | baguette:90 beef:100 stock:60 | beef dip | sandwich
Ginger beef, vegetarian (tofu) | tofu:150 cornstarch:15 oil:15 sugar:12 ginger:5 rice:150 | ginger tofu | plate
Caesar salad with tofu bacon | lettuce:100 tofu:40 parmesan:15 mayo:15 bread:20 | vegetarian caesar | bowl
Flapper pie | pie_crust:40 milk:80 egg:20 sugar:20 meringue:8 | prairie custard pie | slice
Butter tart squares | flour:30 butter:15 brown_sugar:25 egg:10 raisins:10 | butter tart bars | square
Maple taffy | maple:30 | tire d'erable | stick
`);
X('Brazil', 'Brazilian', SA, `
Vatapá | bread:40 shrimp:60 coconut_milk:60 peanuts:15 palm_oil:10 | bahian vatapa | portion
Acarajé | cowpeas:100 palm_oil:20 shrimp:30 tomato:20 | bahian acaraje | piece
Caruru | okra:150 dried_shrimp:10 peanuts:15 palm_oil:10 | okra stew bahia | portion
Bobó de camarão | shrimp:120 cassava_cooked:100 coconut_milk:60 palm_oil:8 | shrimp cassava cream | bowl
Baião de dois | rice:120 cowpeas:80 feta:30 bacon:15 | northeastern rice and beans | plate
Carne de sol com mandioca | beef:130 cassava_cooked:150 butter:10 | sun-dried beef with cassava | plate
Arroz de carreteiro | rice:180 beef:80 onion:20 oil:10 | cart driver rice | plate
Galinhada | rice:180 chicken_thigh:120 turmeric:1 peas:20 | goias chicken rice | plate
Pequi rice-style arroz com pequi | rice:180 chicken_thigh:80 oil:10 | arroz com pequi | plate
Tutu de feijão | kidney:150 flour:20 bacon:15 onion:15 | minas bean puree | portion
Frango com quiabo | chicken_thigh:150 okra:80 tomato:40 onion:20 | chicken with okra minas | plate
Tropeiro (Minas) | kidney:120 flour:25 bacon:20 egg:30 kale:30 | feijao tropeiro mineiro | plate
Virado à paulista | rice:120 kidney:80 pork_loin:80 egg_fried:50 kale:40 plantain_fried:50 | sao paulo plate | plate
Sanduíche de mortadela | roll:80 ham_slice:100 provolone:20 | sao paulo mortadella | sandwich
Bauru | roll:80 beef:50 mozzarella:30 tomato:20 pickles:10 | bauru sandwich | sandwich
Cuscuz paulista | cornmeal:60 sardine:40 tomato:40 peas:20 egg_boiled:20 | sao paulo couscous | slice
Barreado | beef:150 onion:20 banana:60 | parana barreado | plate
Arroz de pato (Brazilian) | rice:180 duck_meat:90 | duck rice brazil | plate
Pato no tucupi | duck_meat:150 spinach:50 rice:120 | duck in tucupi | plate
Tacacá | shrimp:40 tapioca:30 spinach:30 water:250 | amazon tacaca | bowl
Maniçoba | spinach:150 pork_shoulder:50 sausage:30 | para manicoba | bowl
Caldo de cana with pastel | sugarcane:250 flour:50 oil:15 mozzarella:30 | street pastel and cane juice | serving
Pastel de queijo | flour:50 oil:15 mozzarella:40 | cheese pastel | piece
Esfiha | flour:50 beef_mince:40 tomato:15 onion:10 | brazilian sfiha | serving (2)
Kibe (Brazilian) | bulgur:40 beef_mince:50 oil:15 | brazilian kibbeh | serving (2)
Empadinha de palmito | flour:40 butter:15 asparagus:40 milk:15 | heart of palm pie | serving (2)
Torta de frango | flour:50 milk:60 egg:20 chicken_meat:60 corn_canned:20 | brazilian chicken pie | slice
Salpicão | chicken_meat:80 carrots_raw:30 corn_canned:20 mayo:25 raisins:8 potato:30 | brazilian chicken salad | portion
Escondidinho de frango | cassava_cooked:180 chicken_meat:80 mozzarella:25 | chicken cassava bake | portion
Polenta frita | cornmeal:70 water:150 oil:15 | fried polenta | portion
Pão de queijo recheado | tapioca:50 mozzarella:30 milk:20 egg:10 ham_slice:15 | stuffed cheese bread | serving (3)
Canjica | hominy:100 milk:150 condensed:25 coconut_meat:10 peanuts:10 | sweet hominy porridge | bowl
Curau | corn:120 milk:120 sugar:20 sp_cinnamon:0.5 | sweet corn cream | bowl
Paçoca | peanuts:30 sugar:10 | peanut candy | piece
Pé de moleque | peanuts:30 brown_sugar:20 | peanut brittle brazil | piece
Beijinho | condensed:30 coconut_meat:8 butter:3 | coconut truffles | serving (3)
Romeu e Julieta | guava_paste:40 feta:40 | guava and cheese | serving
Pudim de leite condensado | condensed:60 milk:60 egg:30 sugar:10 | brazilian flan | slice
Mousse de maracujá | condensed:40 cream:40 passion:30 | passion fruit mousse | cup
Bolo de rolo | flour:20 sugar:20 butter:20 egg:20 guava_paste:30 | roll cake pernambuco | slice
Brigadeiro de colher | condensed:50 cocoa_powder:5 butter:5 | spoon brigadeiro | cup
Açaí na tigela with banana and granola | banana:80 strawberries:40 granola:40 honey:10 | acai bowl brazil | bowl
Caldo de feijão | black_beans:180 bacon:10 onion:15 water:150 | bean broth | cup
Guaraná-style homemade soda | sugar:30 water:300 lime:5 | brazilian soda homemade | glass
`);
X('Argentina', 'Argentine', SA, `
Milanesa de berenjena | eggplant:180 breadcrumbs:25 egg:20 oil:15 | eggplant milanesa | portion
Matambre arrollado | flank:150 egg_boiled:40 carrots:40 red_pepper:30 | rolled flank | slice (2)
Pastel de papa | beef_mince:110 mash:180 olives:10 egg_boiled:20 | argentine cottage pie | portion
Carbonada criolla | beef:100 pumpkin:80 corn:40 potato:50 peach:30 | argentine carbonada | bowl
Guiso de lentejas | lentils:180 chorizo:30 potato:50 carrots:30 | argentine lentil stew | bowl
Sorrentinos | pasta:150 ricotta:40 ham_slice:15 marinara:60 | argentine stuffed pasta | plate
Ñoquis del 29 | gnocchi:220 marinara:80 parmesan:10 | gnocchi day | plate
Revuelto gramajo | potato:100 oil:12 egg:100 ham:30 peas:20 | gramajo scramble | plate
Tortilla de papas (Argentine) | potato:150 egg:80 onion:30 oil:12 | argentine potato omelette | slice
Sándwich de miga | bread:60 ham_slice:30 swiss:20 butter:5 | crustless sandwich | serving (2)
Lomito completo | roll:90 beef_sirloin:100 ham_slice:20 swiss:20 egg_fried:50 lettuce:15 | lomito sandwich | sandwich
Humita en chala | corn:180 onion:20 milk:30 feta:20 | corn husk humita | serving (2)
Tamales salteños | cornmeal:80 beef:50 onion:15 lard:8 | salta tamales | serving (2)
Empanadas tucumanas | flour:50 lard:10 beef:50 onion:15 egg_boiled:10 | tucuman empanadas | serving (2)
Empanadas de jamón y queso | flour:50 butter:12 ham_slice:30 mozzarella:30 | ham cheese empanadas | serving (2)
Medialunas de grasa | flour:50 lard:12 | savory croissants | serving (2)
Vigilante | cheddar:40 guava_paste:40 | cheese and quince | serving
Arroz con leche (Argentine) | rice:50 milk:180 sugar:18 lemon:2 | argentine rice pudding | bowl
Flan con dulce de leche | milk:100 egg:35 sugar:20 condensed:20 | flan mixto | slice
Panqueques de manzana | flour:30 milk:60 egg:20 apple:60 sugar:10 | apple crepes | serving (2)
Torta rogel | flour:30 butter:12 egg:10 condensed:40 meringue:8 | layered dulce cake | slice
Chocotorta | shortbread:40 condensed:35 cream_cheese:35 cocoa_powder:2 | chocolate cookie cake | slice
`);
X('Peru', 'Peruvian', SA, `
Cau cau | tripe:120 potato:100 turmeric:2 mint:2 oil:8 | tripe stew peru | bowl
Carapulcra | potato:120 pork_shoulder:80 peanuts:15 onion:20 | dried potato stew | bowl
Seco de res | beef:130 coriander:10 kidney:80 rice:150 | peruvian beef stew | plate
Arroz con pato | rice:180 duck_meat:100 coriander:10 peas:20 | chiclayo duck rice | plate
Juane | rice:150 chicken_thigh:80 egg_boiled:25 olives:5 turmeric:1 | amazon juane | parcel
Tacacho con cecina | green_plantain:180 lard:10 pork_loin:80 | amazon plantain balls | plate
Chupe de camarones | shrimp:120 potato:80 milk:80 corn:40 egg:30 rice:30 water:150 | shrimp chowder peru | bowl
Parihuela | fish:100 shrimp:50 clams:40 tomato:60 water:200 | peruvian seafood soup | bowl
Sudado de pescado | fish:170 tomato:60 onion:30 rice:150 | fish stew peru | plate
Tiradito | fish:120 lime:20 chili:3 | peruvian tiradito | plate
Leche de tigre | fish:40 lime:30 onion:10 water:60 | tigers milk | glass
Anticuchos (beef heart-style beef) | beef:130 chili_powder:3 vinegar:5 potato:80 | anticuchos | serving (2)
Pollo a la brasa with fries | chicken_leg:200 fries:150 lettuce:30 | peruvian rotisserie chicken | plate
Salchipapa | sausage:80 fries:150 ketchup:15 mayo:10 | salchipapas | plate
Butifarra | roll:80 ham:60 onion:20 lime:5 | peruvian ham sandwich | sandwich
Triple sandwich | bread:80 avocado:40 tomato:40 egg_boiled:40 mayo:10 | triple peruano | sandwich
Papa rellena | potato:200 beef_mince:50 egg_boiled:15 olives:5 oil:15 | stuffed potato | piece
Yuquitas fritas | cassava:150 oil:15 | fried yuca | portion
Choclo con queso y huacatay | corn:150 feta:40 | corn cheese andes | plate
Quinotto | quinoa:180 mushrooms:50 parmesan:15 butter:8 | quinoa risotto | plate
Picante de quinua | quinoa:150 potato:60 feta:30 milk:30 | spicy quinoa stew | bowl
Mazamorra de calabaza | pumpkin:120 sugar:20 cornstarch:10 | pumpkin pudding | bowl
King kong | flour:40 butter:15 condensed:30 pineapple:20 peanuts:10 | lambayeque cookie | slice
Turrón de Doña Pepa | flour:40 butter:15 molasses:30 | october nougat | slice
Emoliente | barley:20 sugar:20 lemon:5 water:250 | herbal emoliente | glass
`);
X('Colombia', 'Colombian', SA, `
Sancocho de gallina | chicken_thigh:120 green_plantain:80 cassava_cooked:80 corn:40 potato:50 water:250 | hen sancocho | bowl
Mondongo (Colombian) | tripe:120 pork_shoulder:40 potato:80 cassava_cooked:40 water:200 | tripe soup | bowl
Cazuela de mariscos | shrimp:60 fish:60 clams:40 coconut_milk:60 tomato:40 | seafood casserole | bowl
Arroz con coco y pescado | rice:180 coconut_milk:50 fish:150 plantain_fried:60 | coastal fish plate | plate
Posta negra | beef:150 brown_sugar:15 soy:5 rice:150 | cartagena black beef | plate
Arroz atollado | rice:150 pork_shoulder:60 chicken_meat:50 potato:50 water:100 | valle soupy rice | plate
Lechona | pork_shoulder:120 rice:80 peas:20 | tolima lechona | portion
Tamal tolimense | masa:120 pork_shoulder:40 chicken_meat:30 egg_boiled:20 peas:15 | tolima tamal | tamal
Envuelto de mazorca | corn:150 sugar:10 butter:8 | sweet corn wrap | piece
Carimañola (Colombian) | cassava:100 beef_mince:40 oil:15 | colombian carimanola | serving (2)
Arepa boyacense | masa:80 cheddar:20 sugar:10 butter:8 | sweet boyaca arepa | arepa
Arepa santandereana | masa:90 oil:8 pork_belly:20 | santander arepa | arepa
Pan de yuca (Colombian) | tapioca:40 feta:30 egg:10 | colombian yuca bread | serving (3)
Mazamorra antioqueña | hominy:120 milk:150 brown_sugar:15 | corn drink with milk | glass
Natilla | milk:150 brown_sugar:25 cornstarch:15 sp_cinnamon:0.5 | christmas custard | portion
Postre de natas | milk:200 sugar:25 egg:20 raisins:8 | milk skin dessert | portion
Cholado | strawberries:40 papaya:40 banana:40 condensed:20 sugar:10 | cali shaved fruit | cup
Avena colombiana | oats:30 milk:200 sugar:15 sp_cinnamon:0.5 | colombian oat drink | glass
Lulada | oj:0 lime:15 sugar:25 water:200 pineapple:40 | | glass
`);
X('Venezuela', 'Venezuelan', SA, `
Asado negro | beef:150 brown_sugar:15 onion:20 rice:150 | caracas black roast | plate
Pisca andina | potato:80 egg:50 milk:100 onion:15 water:150 | andean breakfast soup | bowl
Mandocas | cornmeal:50 ripe_plantain:40 brown_sugar:10 oil:15 feta:15 | zulia corn rings | serving (3)
Patacón maracucho | green_plantain:200 oil:15 beef:60 cheddar:20 lettuce:15 | plantain sandwich | sandwich
Tostones con queso | green_plantain:150 oil:15 feta:30 | tostones cheese | serving
Cachito | flour:60 butter:12 ham_slice:30 | ham croissant venezuela | piece
Golfeados | flour:50 brown_sugar:20 feta:15 butter:8 | sweet cheese rolls | piece
Pan de jamón | flour:60 ham_slice:40 olives:10 raisins:10 | christmas ham bread | slice
Polvorosas | flour:30 lard:12 sugar:10 | venezuelan shortbread | serving (3)
Quesillo venezolano | condensed:50 milk:60 egg:35 sugar:10 | venezuelan flan | slice
Papelón con limón | brown_sugar:30 lime:15 water:250 | panela lemonade | glass
`);
X('Chile', 'Chilean', SA, `
Cazuela de vacuno | beef:100 potato:80 pumpkin:60 corn:40 rice:20 water:250 | chilean beef cazuela | bowl
Caldillo de congrio | fish:150 potato:80 tomato:40 onion:20 water:200 | conger eel soup | bowl
Paila marina | fish:60 mussels:50 clams:50 shrimp:30 water:200 | seafood stew chile | bowl
Machas a la parmesana | clams:100 parmesan:20 butter:10 | razor clams parmesan | plate
Chorrillana | fries:200 beef:80 onion:40 egg_fried:50 | chilean chorrillana | plate
Lomo a lo pobre | beef_sirloin:150 fries:150 egg_fried:100 onion:30 | steak poor man style | plate
Barros Luco | roll:80 beef_sirloin:80 cheddar:30 | barros luco sandwich | sandwich
Churrasco italiano | roll:80 beef_sirloin:80 avocado:40 tomato:30 mayo:15 | chilean steak sandwich | sandwich
Empanada de pino | flour:60 lard:10 beef_mince:60 onion:30 egg_boiled:15 olives:5 raisins:5 | pino empanada | piece
Sopaipillas pasadas | flour:40 pumpkin:30 oil:15 brown_sugar:20 | sopaipillas in syrup | serving (3)
Leche nevada | milk:150 egg:30 sugar:20 | floating islands chile | bowl
Alfajor chileno | flour:30 butter:10 condensed:30 dark_choc:10 | chilean alfajor | piece
Calzones rotos con manjar | flour:40 oil:15 sugar:10 condensed:20 | calzones manjar | serving (3)
`);
X('Ecuador', 'Ecuadorian', SA, `
Fanesca | fava:40 kidney:40 corn:40 pumpkin:60 salt_cod:30 milk:80 rice:20 | easter fanesca | bowl
Seco de chivo | goat:150 tomato:40 onion:20 rice:150 ripe_plantain:60 | goat stew ecuador | plate
Encocado de pescado | fish:170 coconut_milk:80 tomato:30 rice:150 | coconut fish ecuador | plate
Ceviche ecuatoriano de camarón | shrimp:120 tomato:60 oj:30 lime:15 onion:20 | ecuador shrimp ceviche | bowl
Hornado | pork_shoulder:150 potato:100 corn:50 | roast pork ecuador | plate
Guatita | tripe:120 potato:100 peanut_butter:20 | tripe peanut stew | bowl
Bolón de verde con chicharrón | green_plantain:180 pork_belly:30 butter:8 | bolon mixto | piece
Empanadas de viento | flour:50 oil:15 mozzarella:30 sugar:5 | wind empanadas | piece
Quimbolitos | flour:30 cornmeal:20 butter:15 sugar:15 egg:15 raisins:5 | steamed corn cakes | serving (2)
Higos con queso | figs:80 sugar:20 feta:40 | figs with cheese | serving
`);
X('Bolivia', 'Bolivian', SA, `
Pique macho | beef:100 sausage:50 fries:150 egg_boiled:30 tomato:30 green_pepper:20 | pique macho | plate
Majadito | rice:180 beef:60 egg_fried:50 ripe_plantain:60 | santa cruz rice | plate
Fricasé paceño | pork_shoulder:120 hominy:80 potato:80 water:200 | la paz fricase | bowl
Chairo | beef:60 potato:60 hominy:30 carrots:30 water:250 | andean chairo soup | bowl
Sajta de pollo | chicken_thigh:150 potato:80 onion:30 | bolivian chicken | plate
Plato paceño | corn:100 fava:60 potato:80 cheddar:30 | la paz plate | plate
Anticucho boliviano | beef:120 potato:80 peanuts:10 | bolivian anticucho | serving
Masaco | green_plantain:150 cheddar:30 lard:10 | mashed plantain bolivia | portion
Tawa tawa | flour:50 oil:15 honey:15 | bolivian fritters | serving (4)
Helado de canela | sugar:30 water:150 sp_cinnamon:1 | cinnamon ice | cup
`);
X('Uruguay', 'Uruguayan', SA, `
Chivito canadiense | roll:80 beef_sirloin:100 bacon:15 mozzarella:25 egg_fried:50 olives:10 lettuce:15 | chivito al plato | sandwich
Pizza al tacho | flour:70 marinara:30 mozzarella:40 | uruguayan pizza | slice
Fainá con pizza | chickpea_flour:40 olive_oil:8 flour:50 marinara:20 mozzarella:20 | pizza a caballo | slice
Buseca | tripe:80 kidney:60 chorizo:20 tomato_canned:80 | uruguayan tripe stew | bowl
Torta de fiambre | pie_crust:60 ham_slice:40 mozzarella:30 egg:20 | ham cheese pie | slice
Arroz con leche uruguayo | rice:50 milk:180 sugar:18 | uruguayan rice pudding | bowl
`);
X('Paraguay', 'Paraguayan', SA, `
So'o yosopy | beef_mince:100 rice:30 water:250 | beef soup paraguay | bowl
Pastel mandi'o | cassava:120 beef_mince:50 oil:15 | cassava empanada | serving (2)
Mbeju mestizo | tapioca:40 cornmeal:20 cheddar:30 milk:20 | mixed mbeju | piece
Chipa guasu | corn:150 cheddar:30 egg:20 milk:40 onion:15 | corn souffle | slice
Kosereva | oj:0 orange:80 molasses:30 | bitter orange candy | portion
Tereré-style iced yerba drink | green_tea:250 mint:2 | cold yerba drink | glass
`);
X('Cuba', 'Cuban', NA, `
Ropa vieja | flank:130 tomato:60 green_pepper:30 onion:20 rice:150 | cuban shredded beef | plate
Lechón asado | pork_shoulder:150 oj:20 garlic:4 | cuban roast pork | portion
Ajiaco cubano | beef:60 pork_shoulder:40 corn:40 cassava_cooked:60 taro:50 water:200 | cuban ajiaco | bowl
Arroz con pollo a la chorrera | rice:180 chicken_thigh:100 tomato:30 peas:20 red_pepper:20 | soupy chicken rice | plate
Tamal en cazuela | cornmeal:60 pork_shoulder:50 tomato:40 water:200 | cuban polenta stew | bowl
Fufú de plátano | green_plantain:200 pork_belly:20 garlic:3 | cuban plantain mash | portion
Frita cubana | beef_mince:100 roll:60 potato:30 oil:8 | cuban burger | sandwich
Medianoche | roll:80 pork_roast:50 ham_slice:30 swiss:20 pickles:10 | midnight sandwich | sandwich
Papa rellena cubana | potato:200 beef_mince:50 breadcrumbs:15 oil:15 | cuban stuffed potato | piece
Pan con lechón | roll:80 pork_shoulder:80 onion:15 | cuban pork sandwich | sandwich
Boniatillo | sweet_potato:120 sugar:25 egg:10 sp_cinnamon:0.5 | sweet potato pudding cuba | portion
Flan de coco | coconut_meat:30 condensed:40 egg:30 milk:40 | coconut flan | slice
Guava and cheese pastelito | puff_pastry:60 guava_paste:30 cream_cheese:20 | pastelito de guayaba y queso | pastry
Batido de mamey-style milkshake | papaya:120 milk:200 sugar:15 | cuban fruit shake | glass
`);
X('Puerto Rico', 'Puerto Rican', TE, `
Pernil | pork_shoulder:160 garlic:4 oregano:1 | puerto rican roast pork | portion
Pasteles puertorriqueños | green_plantain:120 taro:40 pork_shoulder:50 olives:5 | puerto rican pasteles | serving (2)
Asopao de pollo | rice:60 chicken_thigh:100 tomato:30 peas:20 water:250 | chicken asopao | bowl
Bacalaítos | salt_cod:30 flour:50 oil:15 | cod fritters puerto rico | serving (3)
Piononos | ripe_plantain:120 beef_mince:50 egg:15 oil:12 | stuffed plantain rolls | serving (2)
Sorullitos | cornmeal:50 cheddar:20 oil:15 | corn sticks | serving (4)
Tripleta | roll:90 beef:40 ham_slice:30 pork_shoulder:40 cheddar:15 | puerto rican tripleta | sandwich
Arroz con dulce | rice:60 coconut_milk:60 sugar:20 raisins:10 ginger:2 | coconut rice pudding pr | bowl
Flan de queso | cream_cheese:40 condensed:40 egg:30 milk:40 | cheese flan | slice
Coquito-style coconut drink (alcohol-free) | coconut_milk:120 condensed:40 evaporated:60 sp_cinnamon:0.5 | coconut eggnog no alcohol | glass
`);
X('Dominican Republic', 'Dominican', NA, `
Sancocho de siete carnes | beef:40 chicken_thigh:40 pork_shoulder:30 sausage:20 yam:60 plantain:50 corn:30 water:200 | seven meat sancocho | bowl
Chivo guisado | goat:160 tomato:40 onion:20 rice:150 | dominican goat stew | plate
Pescado con coco (Samaná) | fish:170 coconut_milk:80 tomato:30 rice:150 | samana coconut fish | plate
Locrio de pollo | rice:180 chicken_thigh:100 tomato_paste:15 oil:10 | dominican chicken rice | plate
Moro de guandules | rice:180 kidney:80 coconut_milk:30 | pigeon pea rice | plate
Chimichurri burger (Dominican chimi) | beef_patty:100 roll:70 cabbage:30 ketchup:10 mayo:10 | dominican chimi | sandwich
Quipe | bulgur:40 beef_mince:50 oil:15 | dominican kibbeh | serving (2)
Pastelitos dominicanos | flour:50 oil:15 beef_mince:40 | dominican turnovers | serving (2)
Kipes de yuca | cassava:100 cheddar:20 oil:15 | yuca kipes | serving (2)
Dulce de leche cortada | milk:200 sugar:30 lemon:5 | curdled milk sweet | portion
Majarete | corn:120 coconut_milk:60 sugar:25 cornstarch:10 | corn pudding dominican | portion
Morir soñando | milk:150 oj:120 sugar:15 | dominican orange milk | glass
`);
X('Haiti', 'Haitian', NA, `
Diri ak pwa wouj | rice:180 kidney:100 oil:10 | rice and red beans haiti | plate
Bouillon (Haitian) | beef:80 spinach:60 yam:60 plantain:60 carrots:30 water:250 | haitian bouyon | bowl
Lambi creole | clams:150 tomato:60 onion:20 oil:10 | conch in creole sauce | portion
Poul nan sòs | chicken_thigh:160 tomato:50 onion:20 oil:10 rice:150 | haitian stewed chicken | plate
Mayi moulen ak sòs pwa | cornmeal:80 water:200 kidney:80 coconut_milk:20 | cornmeal with bean sauce | plate
Bannann peze | green_plantain:180 oil:20 | haitian fried plantain | serving
Pate kode | flour:60 oil:15 beef_mince:40 | haitian patties | piece
Kremas-style coconut cream drink (alcohol-free) | coconut_milk:100 condensed:40 evaporated:60 sp_nutmeg:0.5 | kremas no alcohol | glass
Dous makos | condensed:40 sugar:20 cocoa_powder:3 | haitian fudge | piece
`);
X('Jamaica', 'Jamaican', NA, `
Stew chicken (Jamaican) | chicken_thigh:160 brown_sugar:5 tomato:30 carrots:30 rice:150 | jamaican stew chicken | plate
Curry chicken back | chicken_meat:120 potato:60 curry:5 rice:150 | jamaican curry chicken back | plate
Brown stew fish | fish:180 tomato:40 onion:20 green_pepper:20 oil:10 | jamaican brown stew fish | portion
Escovitch fish with bammy | fish:180 oil:20 vinegar:15 carrots_raw:20 cassava_cooked:80 | fried fish bammy | plate
Fish tea | fish:80 potato:40 yam:40 water:250 | jamaican fish soup | bowl
Mannish water-style goat soup | goat:100 yam:60 green_plantain:50 flour:20 water:250 | goat soup jamaica | bowl
Saltfish fritters | salt_cod:40 flour:50 oil:15 onion:10 | stamp and go | serving (4)
Steamed callaloo with breadfruit | spinach:120 breadfruit:150 onion:15 oil:8 | callaloo breadfruit | plate
Roast breadfruit and ackee | breadfruit:180 ackee:100 oil:8 | breadfruit and ackee | plate
Rice and peas with oxtail gravy | rice:180 kidney:60 coconut_milk:30 gravy:40 | rice and peas gravy | plate
Ital run down | coconut_milk:120 pumpkin:80 carrots:40 kidney:60 | vegan rundown | bowl
Ital vegetable patty | flour:60 butter:15 carrots:30 cabbage:30 curry:2 | vegetable patty jamaica | patty
Cheese patty | flour:60 butter:15 cheddar:40 | jamaican cheese patty | patty
Coco bread with patty | flour:80 butter:15 coconut_milk:30 beef_mince:50 | patty in coco bread | sandwich
Fried breadfruit | breadfruit:150 oil:15 | jamaican fried breadfruit | serving
Plantain tarts | pie_crust:40 ripe_plantain:60 sugar:10 | jamaican plantain tart | tart
Easter bun with cheese | flour:60 molasses:15 raisins:15 brown_sugar:12 cheddar:30 | easter bun and cheese | serving
Cornmeal pudding | cornmeal:40 coconut_milk:60 brown_sugar:25 raisins:10 | jamaican cornmeal pudding | slice
Blue draws | cornmeal:30 sweet_potato:50 coconut_milk:40 brown_sugar:20 | duckunoo | parcel
Asham | corn:40 brown_sugar:15 | parched corn sweet | serving
Irish moss-style drink | milk:200 condensed:30 sp_nutmeg:0.5 | jamaican irish moss | glass
`);
X('Trinidad and Tobago', 'Trinidadian', NA, `
Curry crab and dumpling | crab:150 curry:5 coconut_milk:40 flour:60 | tobago crab dumpling | plate
Bake and shark | flour:70 oil:20 fish:100 lettuce:15 tomato:20 | maracas bake and shark | sandwich
Callaloo (Trinidadian) | spinach:150 okra:40 coconut_milk:60 crab:30 | trini callaloo | bowl
Stewed chicken (Trini) | chicken_thigh:160 brown_sugar:8 tomato:30 rice:150 | trini stew chicken | plate
Curry duck | duck_meat:150 curry:5 potato:60 | trini curry duck | portion
Macaroni pie (Trini) | pasta:150 cheddar:40 egg:20 evaporated:40 | trini macaroni pie | slice
Corn soup (Trinidad) | corn:100 split_peas:40 pumpkin:50 dumplings_alt:0 water:250 | trini corn soup | bowl
Bhaji (Trinidad) | spinach:150 onion:15 garlic:3 oil:8 | trini spinach bhaji | portion
Aloo pie with channa | flour:50 potato:60 oil:15 chickpeas:50 | aloo pie stuffed | pie
Chow (pineapple) | pineapple:150 garlic:2 chili:2 lime:5 | pineapple chow | cup
Pastelles | cornmeal:60 beef_mince:50 olives:5 raisins:5 | trini pastelles | parcel
Black cake (alcohol-free, Trinidad) | flour:30 raisins:25 prunes:15 brown_sugar:20 butter:15 egg:15 | trini fruit cake no alcohol | slice
Sorrel (Trinidad, alcohol-free) | roselle:10 sugar:25 sp_cloves:0.5 water:250 | trini sorrel | glass
Mauby | sugar:25 water:250 sp_cinnamon:0.5 | mauby drink | glass
`);
X('Barbados', 'Barbadian', NA, `
Flying fish and cou-cou | fish:150 cornmeal:60 okra:40 tomato:40 butter:8 | bajan national dish | plate
Fish cutter | roll:70 fish:100 oil:10 | bajan cutter | sandwich
Bajan pepperpot | beef:120 pork_shoulder:40 molasses:5 | barbados pepperpot | bowl
Jug jug | split_peas:60 cornmeal:30 beef:40 ham:20 | christmas jug jug | portion
Conkies | cornmeal:40 sweet_potato:40 pumpkin:30 coconut_meat:15 sugar:15 raisins:8 | bajan conkies | parcel
Turnovers (Bajan) | flour:50 butter:15 coconut_meat:25 sugar:15 | coconut turnover | piece
`);
X('The Bahamas', 'Bahamian', NA, `
Conch salad | clams:120 tomato:40 onion:20 green_pepper:20 lime:15 oj:10 | bahamian conch salad | bowl
Conch fritters | clams:50 flour:50 oil:15 green_pepper:10 | bahamian conch fritters | serving (5)
Stew fish (Bahamian) | fish:170 tomato:40 onion:20 flour:10 | bahamian stew fish | portion
Souse (Bahamian chicken) | chicken_meat:120 potato:60 lime:15 onion:20 water:200 | chicken souse | bowl
`);
X('Guatemala', 'Guatemalan', NA, `
Kak'ik | turkey:150 tomato:60 chili_powder:3 water:200 | mayan turkey soup | bowl
Jocón | chicken_thigh:150 tomatillo:80 green_pepper:30 coriander:5 rice:120 | green chicken stew | plate
Hilachas | beef:130 tomato:60 potato:60 | shredded beef guatemala | plate
Subanik | beef:60 chicken_thigh:60 pork_shoulder:40 tomato:60 | mixed meat stew | bowl
Shucos | roll:70 sausage:60 cabbage:30 guacamole:20 | guatemalan hot dog | hot dog
Garnachas guatemaltecas | corn_tortilla:50 oil:12 beef_mince:40 cabbage:20 | guatemalan garnachas | serving (4)
Chiles rellenos guatemaltecos | green_pepper:150 pork_mince:60 carrots:30 green_beans:20 egg:20 oil:15 | guatemalan stuffed peppers | serving
Fiambre | ham_slice:30 sausage:30 chicken_meat:30 beets:40 carrots:30 cauliflower:30 green_beans:30 cheddar:15 | all saints salad | plate
Atol de plátano | ripe_plantain:120 milk:150 sugar:10 | plantain atole | cup
`);
X('El Salvador', 'Salvadoran', NA, `
Sopa de pata | beef:80 corn:40 yam:40 cabbage:40 water:250 | cow foot soup | bowl
Gallo en chicha (alcohol-free) | chicken_thigh:150 brown_sugar:10 prunes:10 | salvadoran chicken stew | plate
Panes con pollo | roll:80 chicken_meat:80 tomato:40 cucumber:20 | salvadoran chicken sandwich | sandwich
Yuca frita con curtido | cassava:150 oil:15 cabbage:50 vinegar:5 | fried yuca salvador | plate
Empanadas de leche | ripe_plantain:120 milk:60 sugar:15 cornstarch:8 oil:10 | plantain custard empanadas | serving (2)
Atol de elote salvadoreño | corn:100 milk:150 sugar:15 | salvadoran corn atole | cup
`);
X('Honduras', 'Honduran', NA, `
Pollo con tajadas | chicken_fried:150 green_plantain:120 oil:12 cabbage:40 | honduran chicken plantain | plate
Sopa de frijoles con costilla | kidney:150 ribs:80 water:200 | bean soup with ribs | bowl
Enchiladas hondureñas | taco_shell:30 beef_mince:60 cabbage:30 egg_boiled:20 tomato:30 | honduran enchiladas | serving (3)
Montucas | corn:150 pork_shoulder:40 | honduran corn tamal | piece
Torrejas (Honduran) | bread:60 egg:30 brown_sugar:25 sp_cinnamon:0.5 | holy week torrejas | serving (2)
`);
X('Nicaragua', 'Nicaraguan', NA, `
Indio viejo nicaragüense | beef:100 cornmeal:40 tomato:40 oj:10 | nica indio viejo | bowl
Baho | beef:120 green_plantain:100 cassava_cooked:80 | nicaraguan baho | plate
Sopa de albóndigas | chicken_mince:80 cornmeal:20 potato:40 water:250 | nica meatball soup | bowl
Nacatamal de cerdo | masa:120 pork_shoulder:60 potato:20 rice:15 | nicaraguan pork tamal | tamal
Güirila | corn:150 sugar:10 milk:20 feta:30 | sweet corn tortilla cheese | piece
Pío V | cornmeal:30 sugar:25 butter:12 milk:40 egg:15 | pio quinto cake | slice
Cajeta de leche | milk:150 sugar:30 | milk candy | piece
`);
X('Costa Rica', 'Costa Rican', NA, `
Chifrijo | rice:100 kidney:80 pork_belly:40 tomato:30 avocado:30 | costa rican chifrijo | bowl
Arroz con camarones | rice:180 shrimp:100 red_pepper:20 oil:8 | costa rican shrimp rice | plate
Picadillo de papa | potato:150 beef_mince:50 onion:15 | potato hash costa rica | portion
Rice and beans, Caribbean coast | rice:180 kidney:80 coconut_milk:40 | limon rice and beans | plate
Rondón | fish:80 green_plantain:60 cassava_cooked:60 coconut_milk:100 | caribbean rondon | bowl
Patí | flour:60 butter:15 beef_mince:40 | limon pati | piece
Tres leches (Costa Rica) | sponge:60 milk:40 condensed:30 evaporated:30 cream:15 | costa rican tres leches | slice
`);
X('Panama', 'Panamanian', NA, `
Ropa vieja panameña | flank:130 tomato:50 green_pepper:20 rice:150 | panama ropa vieja | plate
Tamal de olla | cornmeal:60 chicken_meat:60 tomato:30 olives:5 | panama pot tamal | portion
Bollos de maíz | corn:150 butter:5 | panama corn bollos | piece
Arroz con guandú y coco | rice:180 kidney:70 coconut_milk:40 | pigeon pea rice panama | plate
Raspao | sugar:25 condensed:20 water:150 | panama shaved ice | cup
Chicheme | corn:60 milk:150 sugar:15 sp_cinnamon:0.5 | panama corn drink | glass
`);
X('Belize', 'Belizean', NA, `
Relleno negro | turkey:120 chili_powder:5 egg_boiled:25 water:200 | black soup belize | bowl
Escabeche (Belizean) | chicken_meat:100 onion:60 vinegar:10 corn_tortilla:40 | belize onion soup | bowl
Boil-up | fish:100 egg_boiled:50 cassava_cooked:60 green_plantain:60 sweet_potato:50 tomato:30 | belize boil up | plate
Cow foot soup (Belize) | beef:80 cassava_cooked:50 carrots:30 water:250 | belize cow foot soup | bowl
Hudut with fish | fish:150 coconut_milk:100 green_plantain:150 | garifuna hudut | bowl
Belizean meat pie | flour:50 butter:15 beef_mince:50 | belize meat pie | pie
`);
X('Grenada', 'Grenadian', NA, `
Grenadian oil down with breadfruit | breadfruit:150 salt_cod:40 coconut_milk:100 spinach:30 | oil down | bowl
Lambie souse | clams:120 lime:15 cucumber:30 onion:15 | conch souse | bowl
Grenada cocoa tea | cocoa_powder:12 milk:150 sugar:15 sp_nutmeg:0.5 | cocoa tea | cup
`);
X('Saint Lucia', 'Saint Lucian', NA, `
Bouyon (Saint Lucian) | kidney:60 beef:60 yam:60 dumplings_alt:0 flour:20 water:250 | st lucian soup | bowl
Accra with bakes | salt_cod:40 flour:100 oil:25 | st lucia accra bake | serving
Green fig salad | green_plantain:150 mayo:20 onion:15 | st lucian fig salad | portion
`);
X('Saint Vincent and the Grenadines', 'Vincentian', NA, `
Callaloo and saltfish (Vincentian) | spinach:120 salt_cod:60 onion:15 oil:8 | vincy callaloo saltfish | plate
Breadfruit balls | breadfruit:120 salt_cod:20 flour:10 oil:15 | vincy breadfruit balls | serving (3)
Duckanoo (Vincentian) | cornmeal:40 coconut_meat:20 sugar:15 | vincy duckanoo | parcel
`);
X('Dominica', 'Dominican (Dominica)', NA, `
Crab backs | crab:120 breadcrumbs:15 butter:10 onion:15 | crab backs | serving
Titiri-style fish fritters | fish:50 flour:40 oil:15 | dominica fish fritters | serving (4)
Kubouyon | fish:120 tomato:40 onion:20 water:150 | dominica fish broth | bowl
`);
X('Antigua and Barbuda', 'Antiguan', NA, `
Antiguan pepperpot with fungee | spinach:100 eggplant:50 pumpkin:50 beef:50 cornmeal:70 okra:30 | pepperpot and fungi | plate
Antiguan saltfish breakfast | salt_cod:70 tomato:30 onion:20 oil:8 bread:60 | antigua breakfast | plate
`);
X('Saint Kitts and Nevis', 'Kittitian', NA, `
Kittitian stewed goat | goat:150 tomato:40 onion:20 | stewed goat st kitts | portion
Coconut tart (Kittitian) | pie_crust:40 coconut_meat:30 sugar:20 | kittitian coconut tart | tart
`);

// ======================= ROUND 4: AFRICA =======================
X('Nigeria', 'Nigerian', AF, `
Ofe nsala | catfish:150 yam:40 water:250 onion:15 chili:3 | white soup | bowl
Ofe onugbu | spinach:120 cocoyam:40 palm_oil:20 beef:80 stock:150 | bitterleaf soup | bowl
Ofe oha | spinach:120 cocoyam:40 palm_oil:20 beef:80 stock:150 | oha soup | bowl
Ofe owerri | spinach:120 cocoyam:40 palm_oil:20 goat:80 stock:150 | owerri soup | bowl
Ofe akwu with rice | palm_oil:30 beef:80 rice:180 | banga stew with rice | plate
Ji mmiri oku | yam:150 goat:80 water:250 chili:3 | yam pepper soup | bowl
Ukodo | yam:180 goat:100 water:200 chili:3 | urhobo yam pepper soup | bowl
Owo soup with starch | palm_oil:25 fish:80 cassava_cooked:200 | urhobo owo | plate
Afang soup | spinach:150 palm_oil:25 beef:80 dried_shrimp:5 stock:150 | efik afang | bowl
Editan soup | spinach:150 palm_oil:25 fish:80 stock:150 | editan | bowl
Atama soup | spinach:120 palm_oil:30 clams:40 fish:60 stock:150 | atama | bowl
Ekpang nkukwo | cocoyam:200 spinach:80 palm_oil:20 dried_shrimp:5 | ekpang | portion
Abak atama | palm_oil:30 spinach:100 fish:80 | palm fruit atama | bowl
Efo riro | spinach:180 palm_oil:20 beef:80 red_pepper:40 | yoruba vegetable stew | bowl
Gbegiri | cowpeas:150 palm_oil:12 water:150 | bean soup gbegiri | bowl
Ewedu soup | spinach:120 water:150 | jute leaf soup | bowl
Amala with gbegiri and ewedu | cassava_cooked:250 cowpeas:80 palm_oil:8 spinach:60 | abula | plate
Asaro | yam:250 palm_oil:20 red_pepper:40 onion:20 | yam porridge yoruba | bowl
Ikokore | cocoyam:200 palm_oil:20 fish:60 | ijebu water yam pottage | bowl
Ofada stew with plantain | green_pepper:80 palm_oil:25 beef:60 plantain_fried:120 | ayamase plantain | plate
Ewa riro | cowpeas:200 palm_oil:15 red_pepper:30 | stewed beans yoruba | bowl
Dodo ikire | ripe_plantain:120 palm_oil:20 chili:2 | ikire plantain | serving
Lafun with efo | cassava_cooked:250 spinach:100 palm_oil:15 | lafun | plate
Tuwo shinkafa with miyan kuka | rice:200 spinach:60 beef:60 water:150 | tuwo and kuka | plate
Miyan taushe | pumpkin:150 spinach:60 peanut_butter:25 beef:60 | pumpkin soup hausa | bowl
Miyan geda | peanut_butter:40 beef:70 spinach:50 water:150 | groundnut soup hausa | bowl
Dan wake | cowpeas:80 flour:40 oil:10 | hausa bean dumplings | plate
Masa (Hausa) | rice:120 oil:10 sugar:5 | waina | serving (4)
Fura da nono | millet:60 yogurt:200 sugar:10 | fura and fermented milk | bowl
Kilishi with onions | beef:50 onion:20 | kilishi | portion
Gwaten doya | yam:200 palm_oil:15 red_pepper:30 | hausa yam porridge | bowl
Alkubus | flour:80 water:50 | steamed bread | piece
Kosai (Hausa) | cowpeas:120 oil:15 | hausa akara | serving (5)
Banga soup with starch | palm_oil:40 fish:80 cassava_cooked:200 | delta banga | plate
Black soup (Edo) | spinach:150 palm_oil:15 fish:60 goat:60 | omoebe | bowl
Groundnut soup (Edo) | peanut_butter:40 goat:80 water:150 | ukpoho | bowl
Pepper soup, catfish | catfish:200 onion:20 chili:5 water:250 | point and kill | bowl
Fisherman soup | fish:100 shrimp:50 clams:40 palm_oil:15 water:200 | rivers fisherman soup | bowl
Ukwa porridge | kidney:200 palm_oil:10 corn:40 | breadfruit porridge | bowl
Abacha with ugba | cassava_cooked:150 palm_oil:20 kidney:30 onion:10 | african salad with ugba | plate
Isi ewu | goat:150 palm_oil:20 onion:15 | goat head pepper | portion
Nkwobi with utazi | beef:150 palm_oil:20 | cow foot nkwobi | portion
Okpa | cowpeas:150 palm_oil:20 | bambara pudding | wrap
Ayamase stew | green_pepper:120 palm_oil:30 beef:80 egg_boiled:30 | designer stew | portion
Coconut rice (Nigerian) | rice:200 coconut_milk:60 tomato_paste:10 chicken_meat:60 | nigerian coconut rice | plate
Fried rice (Nigerian party) | rice:220 liver:30 carrots:30 peas:20 curry:2 oil:15 | party fried rice | plate
Native jollof (palm oil) | rice:220 palm_oil:20 fish:50 spinach:30 | concoction rice | plate
Yam pottage with fish | yam:220 palm_oil:20 fish:60 | yam porridge with fish | bowl
Beans and plantain porridge | cowpeas:150 ripe_plantain:100 palm_oil:15 | beans dodo porridge | bowl
Moi moi elemi meje | cowpeas:120 oil:15 egg_boiled:30 fish:20 | seven lives moin moin | wrap
Suya chicken | chicken_breast:150 peanuts:10 chili_powder:3 onion:20 | chicken suya | serving
Asun | goat:150 chili:5 onion:20 oil:8 | spicy goat asun | portion
Peppered gizzard | gizzard:150 red_pepper:40 oil:10 | peppered gizzard | portion
Ofe akwu vegan | palm_oil:30 spinach:80 mushrooms:80 | vegan banga | bowl
Gizdodo vegan (mushroom) | mushrooms:150 plantain_fried:120 red_pepper:30 oil:8 | mushroom dodo | plate
Boli and groundnuts | plantain:200 peanuts:40 | bole and groundnut | plate
Agidi with akara | cornmeal:60 water:150 cowpeas:100 oil:15 | eko and akara | plate
Abacha ncha (vegan) | cassava_cooked:150 palm_oil:20 garden_egg_alt:0 eggplant_raw:40 | vegan african salad | plate
Zobo with ginger | roselle:10 ginger:5 sugar:20 water:250 | zobo ginger | glass
Kunu aya | coconut_meat:20 dates:20 water:250 | tiger nut milk | glass
Fura (pounded millet balls) | millet:80 | fura balls | portion
Nigerian salad | lettuce:60 cabbage:40 carrots_raw:30 baked_beans:40 egg_boiled:30 mayo:25 | nigerian salad | bowl
Nigerian Scotch-egg-style snack | egg_boiled:50 sausage:40 breadcrumbs:15 oil:10 | nigerian scotch egg | piece
Gala-style sausage roll | flour:50 butter:15 sausage:30 | gala | roll
Plantain mosa | ripe_plantain:100 flour:15 oil:15 | mosa | serving (5)
Dundun with egg sauce | yam:200 oil:15 egg:100 tomato:50 onion:15 | fried yam with egg sauce | plate
`);
X('Ghana', 'Ghanaian', AF, `
Abunuabunu | spinach:150 palm_oil:20 goat:80 water:150 | ghana green soup | bowl
Nkontomire stew with yam | spinach:150 palm_oil:20 egg_boiled:50 yam:200 | kontomire and yam | plate
Garden egg stew | eggplant:150 palm_oil:20 fish:60 onion:20 | ghana garden egg stew | portion
Okro stew (Ghanaian) | okra:150 palm_oil:15 fish:60 crab:40 | okro stew | bowl
Akple with fetri detsi | cornmeal:150 water:150 okra:80 fish:60 | ewe akple | plate
Fante kenkey with fish | cornmeal:200 fish:120 chili:3 | fanti kenkey | plate
Gari foto | cassava_cooked:120 egg:50 tomato:40 onion:20 oil:12 | gari and egg | plate
Gari and beans | cassava_cooked:100 cowpeas:150 palm_oil:12 plantain_fried:60 | gob3 | plate
Yam balls | yam:150 egg:20 flour:10 oil:15 | ghana yam balls | serving (4)
Atadwe milkye | coconut_meat:40 sugar:20 | tiger nut coconut sweet | piece
Tuo zaafi with ayoyo | millet:200 spinach:100 beef:60 | tz and ayoyo | plate
Wasawasa | sorghum:150 spinach:60 oil:8 | dawadawa wasawasa | plate
Koko with koose (spicy) | millet:40 water:250 sugar:10 ginger:3 cowpeas:80 oil:12 | spicy koko | bowl
Brukina | millet:60 yogurt:200 sugar:10 | burkina milk drink | glass
Shito with fried yam | yam:200 oil:20 dried_shrimp:10 chili:5 | yam chips and shito | plate
Pinkaso | flour:60 sugar:10 oil:15 | ghana pancake doughnut | serving (2)
Ghana bread with avocado | bread:80 avocado:60 | sugar bread avocado | serving
Tatale with beans | ripe_plantain:120 flour:20 oil:15 cowpeas:100 | tatale and beans | plate
`);
X('Senegal', 'Senegalese', AF, `
Thieboudienne rouge | rice:220 fish:120 tomato_paste:20 cabbage:40 cassava_cooked:40 carrots:30 oil:15 | ceebu jen | plate
Thieboudienne blanc | rice:220 fish:120 cabbage:40 cassava_cooked:40 carrots:30 oil:15 | white ceebu jen | plate
Thiou poulet | chicken_thigh:150 tomato:50 potato:60 carrots:30 rice:150 | senegalese chicken stew | plate
Mafé (Senegalese) | peanut_butter:40 beef:100 sweet_potato:60 rice:150 | senegal mafe | plate
Yassa poisson | fish:170 onion:80 lemon:15 mustard:5 rice:150 | fish yassa | plate
Yassa végétarien | onion:100 lemon:15 mustard:5 kidney:100 rice:150 | vegetarian yassa | plate
Domoda (Senegalese) | peanut_butter:35 pumpkin:80 beef:60 rice:150 | senegal domoda | plate
Caldou | fish:150 lemon:10 okra:30 onion:30 rice:150 | casamance caldou | plate
Bassi salté | millet:150 beef:60 cabbage:40 sweet_potato:40 raisins:10 | millet couscous senegal | plate
Accara (Senegalese) | cowpeas:100 oil:15 onion:20 | senegalese accara | serving (5)
Dibi | lamb:150 onion:30 mustard:5 | grilled lamb dakar | portion
Thiakry with mango | millet:80 yogurt:120 sugar:15 mango:50 | thiakry mango | bowl
Ngalakh | millet:60 peanut_butter:25 sugar:15 water:100 | easter ngalakh | bowl
Café Touba | coffee:150 sugar:12 | spiced coffee touba | cup
`);
X("Côte d'Ivoire", 'Ivorian', AF, `
Sauce arachide (Ivorian) | peanut_butter:40 chicken_thigh:100 tomato:40 rice:150 | ivorian peanut sauce | plate
Sauce kplala | spinach:150 palm_oil:15 fish:60 | kplala | bowl
Kabato with sauce gombo | cornmeal:150 water:150 okra:80 fish:50 | kabato | plate
Foutou igname | yam:250 | pounded yam ivory coast | portion
Poisson braisé with attiéké | fish:180 cassava_cooked:180 tomato:30 onion:20 oil:10 | braised fish attieke | plate
Choukouya | lamb:150 onion:30 | ivorian grilled lamb | portion
Claclo | ripe_plantain:120 flour:20 oil:15 | ivorian plantain fritters | serving (4)
Gnamankoudji | ginger:20 sugar:25 lemon:5 water:250 | ivorian ginger juice | glass
Dégué (Ivorian) | millet:60 yogurt:150 sugar:15 | ivorian degue | bowl
`);
X('Cameroon', 'Cameroonian', AF, `
Ndolé with miondo | spinach:150 peanuts:40 shrimp:40 beef:60 oil:15 cassava_cooked:150 | ndole and miondo | plate
Kati kati with corn fufu | chicken_thigh:180 palm_oil:15 cornmeal:150 water:150 | kati kati | plate
Okok sucré | spinach:150 peanut_butter:30 sugar:10 cassava_cooked:100 | sweet okok | plate
Pepper soup (Cameroonian) | goat:120 chili:4 water:250 | cameroon pepper soup | bowl
Taro with yellow soup | taro:250 palm_oil:20 beef:60 water:100 | achu | plate
Beignets-haricots-bouillie | flour:60 oil:15 sugar:5 kidney:100 cornmeal:40 water:200 | bhb | plate
Sanga (vegan) | corn:100 spinach:100 sugar:5 | vegan sanga | bowl
Poulet braisé camerounais | chicken_leg:220 oil:8 chili:2 | cameroon grilled chicken | portion
Folong | spinach:150 peanut_butter:25 palm_oil:10 | folong greens | portion
`);
X('Ethiopia', 'Ethiopian', AF, `
Yetsom beyaynetu | lentils:100 split_peas:80 cabbage:60 kale:60 chickpea_flour:40 oil:20 flour:120 | fasting platter | platter
Misir alicha | red_lentils:150 onion:30 turmeric:1 oil:10 | mild lentil stew | bowl
Gomen besiga | kale:150 beef:80 oil:10 | collards with beef | portion
Doro wat with injera | chicken_leg:150 egg_boiled:50 onion:60 butter:15 chili_powder:4 flour:120 | doro wat injera | plate
Siga wat | beef:150 onion:50 butter:15 chili_powder:4 | beef wat | bowl
Yebeg alicha | lamb:150 onion:40 butter:10 turmeric:1 | lamb alicha | bowl
Kitfo leb leb | beef_mince:150 butter:15 chili_powder:2 cottage:30 | lightly cooked kitfo | portion
Gored gored | beef:150 butter:15 chili_powder:2 | gored gored | portion
Tegabino | chickpea_flour:70 oil:15 onion:20 water:150 | thick shiro pot | bowl
Azifa | lentils:150 onion:20 lemon:10 mustard:5 | green lentil salad | bowl
Timatim salata | tomato:120 onion:20 chili:3 lemon:5 oil:8 | tomato salad ethiopia | portion
Kategna | flour:80 butter:15 chili_powder:3 | injera with spiced butter | serving
Dabo | flour:70 honey:8 | ethiopian bread | slice
Ambasha | flour:70 oil:8 sp_coriander:1 | tigray bread | slice
Buticha | chickpea_flour:50 onion:15 lemon:5 oil:8 | chickpea mash | portion
Fossolia | green_beans:150 carrots:60 onion:20 oil:10 | ethiopian green beans | portion
Spris (Ethiopian layered juice) | avocado:80 mango:80 papaya:60 | ethiopian juice layers | glass
`);
X('Kenya', 'Kenyan', AF, `
Githeri | corn:120 kidney:100 onion:15 tomato:20 oil:8 | kenyan corn and beans | bowl
Irio | potato:150 peas:60 corn:40 spinach:40 | kenyan mash | portion
Sukuma wiki with ugali | kale:150 tomato:40 onion:20 oil:8 cornmeal:110 water:220 | sukuma ugali | plate
Nyama choma with kachumbari | goat:180 tomato:60 onion:20 | kenyan roast meat | plate
Pilau (Kenyan) | rice:200 beef:80 onion:30 oil:12 | swahili pilau kenya | plate
Biryani (Mombasa) | rice:200 chicken_thigh:100 potato:50 yogurt:30 oil:12 | swahili biryani | plate
Wali na maharage | rice:180 kidney:120 coconut_milk:40 | rice and beans coast | plate
Mahamri | flour:60 coconut_milk:25 sugar:10 oil:15 sp_cardamom:0.5 | swahili doughnut | serving (2)
Mbaazi wa nazi | kidney:150 coconut_milk:80 | pigeon peas in coconut | bowl
Viazi karai with kachumbari | potato:150 chickpea_flour:20 oil:15 tomato:40 onion:15 | potato bhajia salsa | plate
Kenyan fish stew (Luo) | fish:170 tomato:60 onion:30 oil:10 cornmeal:100 water:200 | fish and ugali | plate
Kienyeji chicken stew | chicken_leg:180 tomato:50 onion:30 oil:8 | kienyeji | bowl
Matumbo stew | tripe:150 tomato:50 onion:30 oil:8 | tripe stew kenya | bowl
Mutura with kachumbari | beef_mince:80 liver:20 tomato:40 onion:15 | mutura plate | plate
Ndengu | lentils:180 coconut_milk:40 onion:20 | green gram stew | bowl
Managu | spinach:150 milk:30 onion:15 | african nightshade | portion
Terere | spinach:150 onion:15 oil:5 | amaranth greens | portion
Chapati with beans (Kenyan) | flour:80 oil:10 kidney:150 tomato:30 | chapo beans | plate
Ugali with sour milk | cornmeal:110 water:220 yogurt:200 | ugali mala | plate
`);
X('Tanzania', 'Tanzanian', AF, `
Urojo | potato:80 chickpea_flour:20 lemon:10 coconut_meat:10 water:250 | zanzibar mix | bowl
Zanzibar pizza | flour:50 egg:40 beef_mince:40 onion:15 oil:12 | zanzibar pizza | piece
Pweza wa nazi | squid:150 coconut_milk:80 tomato:30 | octopus in coconut | bowl
Samaki wa kupaka | fish:170 coconut_milk:80 lemon:10 | grilled fish coconut sauce | portion
Kachori (Tanzanian) | potato:100 chickpea_flour:20 oil:15 | tanzanian kachori | serving (3)
Mishkaki with chapati | beef:120 flour:70 oil:10 | mishkaki chapati | plate
Ndizi kaanga | ripe_plantain:150 oil:12 | fried bananas tanzania | portion
Mtori | green_plantain:150 beef:50 water:200 | banana soup | bowl
Kashata | coconut_meat:40 sugar:25 peanuts:10 | coconut peanut candy | piece
Chai ya tangawizi | black_tea:200 ginger:5 sugar:10 milk:50 | ginger tea | cup
`);
X('Uganda', 'Ugandan', AF, `
Matooke with groundnut sauce | green_plantain:250 peanut_butter:35 | matoke and gnuts | plate
Posho and beans | cornmeal:110 water:220 kidney:150 | posho beans | plate
Malewa | bamboo:120 peanut_butter:20 | smoked bamboo shoots | portion
Eshabwe with millet | ghee:20 milk:50 millet:150 | ankole ghee sauce | plate
Firinda | kidney:180 tomato:30 onion:15 | mashed beans uganda | bowl
Kikalayi | beef:150 onion:30 tomato:30 oil:10 | fried beef uganda | portion
Ugandan chapati with egg (Rolex, double) | flour:80 oil:12 egg:150 cabbage:30 | double rolex | roll
Mandazi (Ugandan) | flour:60 sugar:10 oil:15 | ugandan mandazi | serving (2)
`);
X('Rwanda', 'Rwandan', AF, `
Isombe with ubugali | spinach:150 peanut_butter:25 palm_oil:12 cassava_cooked:200 | isombe and cassava | plate
Mizuzu | ripe_plantain:150 oil:15 | fried plantains rwanda | portion
Ubugari | cassava_cooked:250 | rwandan cassava paste | portion
Agatogo | green_plantain:200 beef:60 tomato:40 palm_oil:8 | rwandan plantain stew | bowl
`);
X('South Africa', 'South African', AF, `
Bobotie with yellow rice | beef_mince:130 bread:20 egg:25 milk:40 raisins:10 curry:3 rice:150 turmeric:1 | bobotie and rice | plate
Potjiekos (South African) | lamb:120 potato:80 carrots:40 pumpkin:40 onion:20 | potjie | bowl
Cape Malay chicken curry | chicken_thigh:150 potato:60 tomato:40 curry:5 rice:150 | cape malay curry | plate
Denningvleis | lamb:150 tamarind:10 onion:30 rice:150 | cape malay lamb | plate
Waterblommetjie bredie | lamb:120 green_beans:100 potato:60 | waterblommetjie stew | bowl
Tomato bredie | lamb:120 tomato_canned:120 potato:60 | tomato stew south africa | bowl
Umleqwa | chicken_leg:200 onion:20 water:150 | free range chicken stew | bowl
Mogodu | tripe:150 onion:20 water:150 | tripe south africa | bowl
Amagwinya with polony | flour:70 oil:20 ham_slice:30 | vetkoek polony | serving
Kota | bread:150 fries:80 ham_slice:20 cheddar:20 egg_fried:50 sausage:30 | spatlo | sandwich
Gatsby | baguette:150 fries:120 sausage:60 ketchup:20 | cape town gatsby | sandwich
Pap and wors | cornmeal:100 water:200 sausage:120 tomato:40 | pap en wors | plate
Samp and beans (vegan) | corn:120 kidney:100 onion:15 | umngqusho vegan | bowl
Morogo with chakalaka | spinach:120 baked_beans:80 carrots:30 cornmeal:80 water:160 | morogo chakalaka | plate
Butternut soup (South African) | butternut:250 onion:20 cream:20 | butternut soup | bowl
Bunny chow, bean | bread:150 kidney:120 potato:50 curry:5 oil:10 | vegetarian bunny chow | serving
Sosatie with apricot | chicken_thigh:150 apricot_dried:20 onion:15 | chicken sosaties | serving (2)
Snoek on the braai | fish:180 jam:15 butter:10 | braaied snoek | portion
Pickled fish (Cape) | fish:150 onion:40 vinegar:20 curry:3 sugar:10 | cape pickled fish | portion
Hertzoggies | pie_crust:30 jam:15 coconut_meat:15 sugar:10 | coconut jam tarts | serving (2)
Peppermint crisp tart | shortbread:40 condensed:30 cream:40 dark_choc:10 | peppermint tart | slice
Amasi with pap | cornmeal:80 water:180 yogurt:200 | maas and pap | bowl
`);
X('Morocco', 'Moroccan', AF, `
Couscous aux sept légumes | couscous:180 carrots:40 zucchini:40 pumpkin:40 cabbage:30 chickpeas:40 turnip_alt:0 | seven vegetable couscous | plate
Tajine kefta mkaouara | beef_mince:120 tomato:100 egg:50 onion:20 | meatball tagine with eggs | portion
Tajine poulet citron | chicken_thigh:160 olives:20 lemon:10 onion:30 | chicken preserved lemon tagine | portion
Tajine d'agneau aux pruneaux | lamb:150 prunes:30 almonds:10 onion:30 | lamb prune tagine | portion
Tanjia | beef:160 garlic:4 lemon:10 | marrakech tanjia | portion
Mrouzia | lamb:140 raisins:20 almonds:10 honey:10 | sweet lamb | portion
Pastilla au poulet | phyllo:50 chicken_meat:80 almonds:15 egg:20 sugar:8 | chicken bastilla | slice
Pastilla aux fruits de mer | phyllo:50 shrimp:50 fish:40 rice_noodles:20 | seafood pastilla | slice
Loubia (Moroccan) | kidney:200 tomato:60 olive_oil:12 cumin:1 | moroccan white beans | bowl
Lentilles à la marocaine | lentils:200 tomato:50 olive_oil:10 cumin:1 | moroccan lentils | bowl
Batbout | flour:70 semolina:10 | moroccan pita | piece
Maakouda | potato:150 egg:20 flour:10 oil:15 | potato fritters morocco | serving (4)
Sardine kefta | sardine:100 onion:15 coriander:5 oil:8 | sardine balls | serving (4)
Briouats au fromage | phyllo:40 feta:40 oil:12 | cheese briouats | serving (3)
Chebakia | flour:40 sesame:8 honey:25 oil:15 | sesame honey cookie | serving (3)
Ghriba | almonds:30 sugar:15 egg:10 | almond cookie | serving (2)
Sellou | flour:30 almonds:20 sesame:10 sugar:15 butter:10 | moroccan sellou | portion
Avocado smoothie (Moroccan) | avocado:100 milk:200 sugar:15 | jus d'avocat | glass
`);
X('Algeria', 'Algerian', AF, `
Couscous algérois | couscous:180 chicken_thigh:100 carrots:40 zucchini:40 chickpeas:40 | algiers couscous | plate
Chtitha djedj | chicken_thigh:160 chickpeas:40 paprika:2 oil:10 | algerian chicken stew | bowl
Tajine zitoune | chicken_thigh:150 olives:40 carrots:30 | olive tagine | portion
Mtewem | beef_mince:100 chickpeas:40 garlic:5 oil:10 | garlic meatballs | portion
Dobara | chickpeas:150 fava:50 cumin:1 oil:10 | biskra dobara | bowl
Garantita sandwich | baguette:80 chickpea_flour:50 oil:10 egg:10 | karantika sandwich | sandwich
Bourek annabi | phyllo:40 beef_mince:40 egg:20 oil:12 | annaba bourek | serving (2)
Rfiss | semolina:60 dates:30 butter:15 | algerian rfiss | portion
Mbesses | semolina:50 sugar:15 oil:12 | semolina cake algeria | slice
Kalb el louz | semolina:40 almonds:15 sugar:20 butter:10 | algerian almond cake | piece
`);
X('Tunisia', 'Tunisian', AF, `
Couscous au poisson | couscous:180 fish:120 tomato_paste:15 potato:40 pumpkin:40 | tunisian fish couscous | plate
Ojja merguez | sausage:80 egg:100 tomato:100 red_pepper:40 | tunisian ojja | plate
Tajine tunisien | egg:100 chicken_meat:60 feta:30 potato:40 | tunisian frittata tagine | slice
Mechouia salad | red_pepper:120 tomato:80 tuna:30 egg_boiled:25 olive_oil:12 | grilled salad tunisia | plate
Brik à l'oeuf | phyllo:30 egg:50 tuna:30 oil:15 | tunisian brik | piece
Chakchouka tunisienne | red_pepper:100 tomato:100 egg:100 olive_oil:10 | tunisian shakshuka | plate
Marka jelbana | peas:120 lamb:80 tomato_paste:10 | pea stew tunisia | bowl
Kamounia | beef:140 cumin:2 tomato_paste:10 | cumin stew | bowl
Bambalouni | flour:60 oil:15 sugar:10 | tunisian doughnut | piece
Assida zgougou-style pudding | flour:30 sugar:20 milk:100 pistachio:5 | tunisian assida | bowl
`);
X('Egypt', 'Egyptian', AF, `
Molokhia with chicken and rice | spinach:120 chicken_meat:100 garlic:5 rice:150 | molokhia chicken rice | plate
Macarona béchamel | pasta:150 beef_mince:70 milk:80 butter:10 flour:10 | egyptian pasta bake | portion
Kofta and rice (Egyptian) | beef_mince:120 rice:150 tomato:40 | kofta plate egypt | plate
Fiteer meshaltet with honey and cream | flour:70 butter:25 honey:15 cream:20 | fiteer sweet | slice
Bessara | fava:200 parsley:10 onion:20 oil:10 | egyptian bessara | bowl
Fattah with lamb | rice:150 bread:40 lamb:100 garlic:5 vinegar:5 | eid fatta | plate
Egyptian stuffed peppers | green_pepper:150 rice:60 tomato:40 onion:15 | egyptian stuffed peppers | serving (2)
Sayadeya | fish:160 rice:180 onion:40 oil:10 | egyptian fish rice | plate
Shakshuka masri | egg:100 tomato:100 onion:20 oil:10 | egyptian eggs | plate
Liver sandwich (kebda) | liver:100 baguette:70 green_pepper:20 | alexandrian liver | sandwich
Feteer with sugar | flour:70 butter:20 sugar:15 | sweet pie egypt | slice
Kunafa (Egyptian) | phyllo:40 butter:15 sugar:20 cream:30 | egyptian kunafa | portion
Qatayef | flour:40 walnuts:15 sugar:15 oil:10 | ramadan qatayef | serving (2)
Sobia | rice:20 coconut_meat:15 milk:150 sugar:20 | ramadan sobia | glass
Sahlab | milk:200 cornstarch:12 sugar:15 coconut_meat:5 | egyptian sahlab | cup
`);
X('Libya', 'Libyan', AF, `
Couscous bil bosla | couscous:180 lamb:80 onion:40 chickpeas:30 | libyan couscous | plate
Mbakbaka | pasta:150 lamb:80 tomato_paste:15 chickpeas:20 | libyan pasta | plate
Rishda | pasta:150 chickpeas:40 lamb:60 tomato_paste:10 | libyan noodle stew | bowl
Asida (Libyan) | flour:80 water:150 butter:10 molasses:15 | libyan asida | bowl
`);
X('Sudan', 'Sudanese', AF, `
Kisra with waika | sorghum:80 okra:80 beef:50 | kisra okra | plate
Mullah ahmar | beef:80 onion:30 tomato_paste:15 peanut_butter:10 | red sauce sudan | bowl
Shaiyah | lamb:150 onion:20 | sudanese fried meat | portion
Salata aswad | eggplant:150 peanut_butter:20 lemon:10 | eggplant peanut salad | portion
Gourrassa with mullah | flour:90 water:60 beef:60 tomato:30 | gurasa stew | plate
Basbousa (Sudanese) | semolina:40 sugar:25 butter:12 coconut_meat:8 | sudanese basbousa | piece
Hilu mur-style drink | sorghum:20 sugar:20 sp_ginger:0.5 water:250 | ramadan drink | glass
`);
X('Somalia', 'Somali', AF, `
Hilib ari | goat:160 onion:20 tomato:20 | somali goat | portion
Maraq | goat:80 potato:60 carrots:30 tomato:30 water:200 | somali stew | bowl
Baasto | pasta:200 beef_mince:70 tomato_paste:15 banana:60 | somali pasta with banana | plate
Soor | cornmeal:80 milk:150 butter:10 sugar:10 | somali porridge | bowl
Malawax | flour:40 milk:80 egg:25 sugar:10 | somali crepes | serving (2)
Kac kac | flour:50 sugar:12 oil:15 sp_cardamom:0.5 | somali doughnut | serving (3)
Bur | flour:50 sugar:10 oil:15 | somali fried bread | serving (2)
`);
X('Madagascar', 'Malagasy', AF, `
Henakisoa sy ravitoto | pork_shoulder:120 spinach:150 coconut_milk:30 rice:150 | pork and cassava leaves | plate
Akoho sy voanio | chicken_thigh:150 coconut_milk:80 tomato:30 rice:150 | chicken coconut madagascar | plate
Lasary voatabia | tomato:120 onion:20 lemon:5 | malagasy tomato relish | portion
Kitoza | beef:60 | smoked dried beef | portion
Mofo anana | flour:40 spinach:40 oil:15 | greens fritters | serving (4)
Vary sosoa | rice:80 water:300 | rice soup madagascar | bowl
`);
X('Mozambique', 'Mozambican', AF, `
Galinha à zambeziana with rice | chicken_thigh:150 coconut_milk:60 lime:10 rice:150 | zambezia chicken | plate
Camarão grelhado com piri-piri | shrimp:150 butter:10 chili:3 lemon:5 | piri piri prawns | plate
Caril de caranguejo | crab:150 coconut_milk:80 tomato:30 | crab curry mozambique | bowl
Mucapata | rice:150 coconut_milk:50 kidney:60 | rice beans coconut | plate
Pãozinho | flour:70 | mozambican roll | roll
`);
X('Zambia', 'Zambian', AF, `
Ifisashi with nshima | spinach:150 peanuts:30 tomato:30 cornmeal:110 water:220 | ifisashi nshima | plate
Chibwabwa | spinach:150 peanuts:25 | pumpkin leaves zambia | portion
Village chicken with nshima | chicken_leg:180 tomato:40 onion:20 cornmeal:110 water:220 | zambian chicken nshima | plate
Kalembula with groundnuts | spinach:150 peanuts:25 tomato:20 | sweet potato leaves groundnuts | portion
Munkoyo | cornmeal:40 water:250 sugar:10 | zambian maize drink | glass
`);
X('Zimbabwe', 'Zimbabwean', AF, `
Muboora | spinach:150 peanut_butter:20 tomato:30 | pumpkin leaves zimbabwe | portion
Nhedzi soup | mushrooms:150 peanut_butter:20 water:150 | wild mushroom soup | bowl
Huku ne dovi | chicken_leg:180 peanut_butter:35 tomato:30 | chicken peanut butter | bowl
Maputi with peanuts | corn:40 peanuts:20 | maputi nzungu | bowl
`);
X('Malawi', 'Malawian', AF, `
Chambo with nsima and greens | fish:150 cornmeal:110 water:220 spinach:80 | chambo nsima | plate
Kachumbari (Malawian) | tomato:100 onion:20 green_pepper:20 lemon:5 | malawi relish | portion
Mbatata cookies | sweet_potato:50 flour:30 sugar:12 butter:10 | sweet potato biscuits | serving (3)
`);
X('Botswana', 'Batswana', AF, `
Seswaa with morogo and pap | beef_brisket:120 spinach:80 cornmeal:100 water:200 | seswaa platter | plate
Serobe | tripe:100 liver:30 water:100 | serobe | portion
Mabele with milk | sorghum:60 water:200 milk:80 sugar:8 | sorghum porridge milk | bowl
`);
X('Namibia', 'Namibian', AF, `
Kapana with fat cakes | beef:120 flour:60 oil:15 | kapana and vetkoek | plate
Oshiwambo chicken | chicken_leg:180 onion:20 | ovambo chicken | portion
Mahangu porridge with milk | millet:60 milk:150 sugar:8 | oshifima milk | bowl
Namibian potato bake | potato:200 cream:40 cheddar:20 | potato bake | portion
`);
X('Mali', 'Malian', AF, `
Riz au gras malien | rice:200 beef:80 tomato_paste:20 carrots:30 oil:15 | malian fat rice | plate
Tô with baobab sauce | millet:200 spinach:60 okra:40 dried_shrimp:5 | to sauce feuille | plate
Fakoye with rice | goat:100 spinach:60 rice:150 | fakoye rice | plate
Capitaine sangha | fish:170 oil:15 ripe_plantain:100 | nile perch mali | plate
`);
X('Burkina Faso', 'Burkinabè', AF, `
Riz sauce arachide | rice:180 peanut_butter:35 chicken_thigh:80 tomato:30 | burkina peanut rice | plate
Haricots verts sauce tomate | green_beans:150 tomato:60 onion:15 oil:8 | burkina green beans | portion
Soumbala rice | rice:200 soumbala:10 oil:12 onion:20 | riz au soumbala | plate
Fonio salad (Burkina) | fonio:60 tomato:40 cucumber:40 peanuts:10 | burkina fonio salad | bowl
`);
X('Niger', 'Nigerien', AF, `
Djerma stew with rice | beef:100 peanut_butter:25 tomato:40 rice:150 | djerma stew | plate
Kilishi and fura plate | beef:40 millet:60 yogurt:150 | niger snack plate | plate
Tuwo with okra sauce (Niger) | millet:200 okra:80 dried_shrimp:5 | niger tuwo | plate
`);
X('Guinea', 'Guinean', AF, `
Riz gras guinéen | rice:200 beef:80 tomato_paste:20 oil:15 | guinean jollof | plate
Sauce feuille de patate | spinach:150 palm_oil:20 fish:60 rice:150 | potato leaf sauce | plate
Fouti with fish | rice:180 okra:60 fish:80 palm_oil:12 | fouti poisson | plate
`);
X('Sierra Leone', 'Sierra Leonean', AF, `
Plasas with rice | spinach:150 palm_oil:20 fish:60 rice:180 | potato leaf plassas | plate
Okra soup (Salone) | okra:150 palm_oil:15 fish:60 rice:150 | salone okra | plate
Pepe chicken | chicken_leg:180 chili:5 onion:20 | sierra leone pepper chicken | portion
Fry fry | cowpeas:100 oil:15 bread:60 | salone breakfast fry fry | plate
`);
X('Liberia', 'Liberian', AF, `
Palm butter soup | palm_oil:40 chicken_thigh:100 fish:40 rice:150 | liberian palm butter | plate
Jollof (Liberian) | rice:220 chicken_thigh:80 tomato_paste:20 oil:15 | liberian jollof | plate
Torborgee | eggplant:100 palm_oil:20 fish:60 rice:150 | liberian bitter ball stew | plate
Pepper soup (Liberian beef) | beef:120 chili:5 water:250 | liberian beef pepper soup | bowl
`);
X('Togo', 'Togolese', AF, `
Gboma dessi | spinach:150 palm_oil:20 fish:60 | togolese spinach stew | bowl
Ademe | spinach:150 palm_oil:15 crab:40 | jute leaves togo | bowl
Abobo | cowpeas:150 oil:12 | togo beans | bowl
`);
X('Benin', 'Beninese', AF, `
Pâte rouge | cornmeal:100 tomato_paste:20 palm_oil:15 chicken_thigh:80 | benin red paste | plate
Dja | fish:120 tomato:60 onion:20 oil:10 | benin fish sauce | portion
Télibo with sauce | cassava_cooked:200 okra:60 palm_oil:10 | benin yam flour paste | plate
`);
X('The Gambia', 'Gambian', AF, `
Afra | beef:150 onion:30 mustard:5 | gambian grilled meat | portion
Plasas (Gambian) | spinach:150 palm_oil:20 fish:50 rice:150 | gambian plasas | plate
Chew of fish | fish:150 tomato:40 onion:20 rice:150 | gambian fish stew | plate
`);
X('Mauritania', 'Mauritanian', AF, `
Thieboudienne mauritanien | rice:220 fish:120 tomato_paste:20 cabbage:30 carrots:30 oil:15 | mauritanian fish rice | plate
Méchoui (Mauritanian) | lamb:180 | roast lamb mauritania | portion
Bassi with lamb | millet:150 lamb:80 | mauritanian millet couscous | plate
`);
X('Eritrea', 'Eritrean', AF, `
Tsebhi birsen | red_lentils:150 onion:30 oil:12 chili_powder:3 | eritrean lentil stew | bowl
Alicha birsen | lentils:150 onion:20 turmeric:1 oil:10 | mild lentils eritrea | bowl
Silsi | tomato:120 onion:30 oil:10 chili_powder:2 | eritrean tomato sauce | portion
Tihlo | barley:80 beef:60 butter:10 | barley balls with stew | plate
`);
X('Djibouti', 'Djiboutian', AF, `
Sabayad with stew | flour:70 oil:12 beef:60 tomato:30 | djibouti flatbread stew | plate
Yemeni-style fish (Djibouti) | fish:170 tomato:30 chili:2 oil:10 | djibouti grilled fish | portion
`);
X('South Sudan', 'South Sudanese', AF, `
Wal wal | sorghum:80 milk:80 sugar:8 | sorghum balls in milk | bowl
Ful (South Sudan) | fava:180 oil:10 onion:15 | south sudan ful | bowl
`);
X('Lesotho', 'Basotho', AF, `
Lesotho chicken stew with papa | chicken_leg:160 tomato:40 onion:20 cornmeal:100 water:200 | basotho chicken | plate
Moroho with likhobe | spinach:120 sorghum:50 kidney:50 | greens and beans lesotho | plate
`);
X('Eswatini', 'Swazi', AF, `
Umbhidvo wetintsanga | pumpkin:100 peanut_butter:20 spinach:60 | pumpkin leaves peanut | portion
Swazi chicken stew | chicken_leg:170 tomato:40 onion:20 | eswatini chicken | bowl
`);
X('Angola', 'Angolan', AF, `
Calulu de peixe seco with funge | fish:100 okra:50 spinach:60 palm_oil:15 cassava_cooked:200 | calulu and funge | plate
Muamba de ginguba | peanut_butter:40 chicken_thigh:120 rice:150 | angolan peanut chicken | plate
Kizaca with fish | spinach:150 peanut_butter:25 fish:60 | kizaca peixe | bowl
`);
X('Democratic Republic of the Congo', 'Congolese (DRC)', AF, `
Liboke ya mbisi with chikwanga | fish:150 tomato:40 onion:20 cassava_cooked:200 | liboke fish | plate
Ngai ngai | spinach:150 palm_oil:15 fish:40 | sorrel leaves congo | bowl
Mbika with fish | melon_seed:60 fish:50 | pumpkin seed congo | portion
`);
X('Republic of the Congo', 'Congolese', AF, `
Poulet moambé with rice | chicken_thigh:150 palm_oil:25 rice:150 | moambe chicken rice | plate
Mbisi ya kalou | fish:150 spinach:80 palm_oil:12 | fish and greens brazzaville | bowl
`);
X('Gabon', 'Gabonese', AF, `
Poulet au gnemboué | chicken_thigh:160 palm_oil:25 cassava_cooked:150 | gabon palm nut chicken | plate
Feuilles de manioc au poisson | spinach:150 fish:60 peanut_butter:20 | gabon cassava leaves | bowl
`);
X('Equatorial Guinea', 'Equatoguinean', AF, `
Pepesup with fish | fish:150 chili:4 onion:20 water:250 | equatoguinean pepper soup | bowl
Bambucha with chicken | chicken_thigh:120 spinach:60 peanut_butter:20 rice:150 | equatorial chicken greens | plate
`);
X('Central African Republic', 'Central African', AF, `
Kanda with cassava | beef_mince:100 peanut_butter:20 cassava_cooked:200 | car meatballs cassava | plate
Ngunza stew with chicken | spinach:150 chicken_thigh:80 palm_oil:12 | cassava leaves chicken | bowl
`);
X('Chad', 'Chadian', AF, `
Boule with gombo and meat | millet:200 okra:80 beef:60 | chad boule gombo | plate
Chadian fish stew | fish:160 tomato:40 onion:20 rice:150 | lake chad fish | plate
`);
X('Burundi', 'Burundian', AF, `
Ndagala with ugali | sardine:80 tomato:30 onion:15 oil:8 cassava_cooked:200 | ndagala and ugali | plate
Burundian brochettes with fries | goat:150 fries:120 | brochettes frites | plate
`);
X('Comoros', 'Comorian', AF, `
Mkatra siniya | rice_flour:60 coconut_milk:50 sugar:15 | comorian rice cake | slice
Coconut fish, Comorian | fish:150 coconut_milk:80 | comoros coconut fish | portion
`);
X('Mauritius', 'Mauritian', AF, `
Bol renversé | rice:180 chicken_meat:60 egg_fried:50 cabbage:30 soy:10 | magic bowl mauritius | bowl
Mauritian biryani | rice:200 chicken_thigh:100 potato:60 yogurt:30 oil:12 | briani | plate
Vindaye poisson | fish:150 mustard:5 turmeric:1 onion:20 vinegar:5 | fish vindaye | portion
Gateau piment sandwich | baguette:60 split_peas:40 oil:10 | gato pima bread | sandwich
`);
X('Seychelles', 'Seychellois', AF, `
Octopus curry (Seychelles) | squid:150 coconut_milk:80 curry:4 rice:150 | kari zourit | plate
Fish chutney, Seychelles | fish:120 lemon:10 onion:15 | seychelles fish chutney | portion
Bouyon bred | spinach:150 water:200 | seychelles greens soup | bowl
`);
X('Cabo Verde', 'Cape Verdean', AF, `
Caldo de peixe | fish:150 potato:60 green_plantain:50 sweet_potato:50 water:200 | cape verde fish soup | bowl
Feijoada cabo-verdiana | kidney:150 pork_shoulder:50 sausage:30 rice:150 | cape verde feijoada | plate
`);
X('São Tomé and Príncipe', 'Santomean', AF, `
Calulu de galinha | chicken_thigh:150 okra:50 eggplant:50 palm_oil:12 | sao tome chicken calulu | bowl
Molho no fogo | fish:150 palm_oil:15 spinach:60 | sao tome fish stew | bowl
`);
X('Guinea-Bissau', 'Bissau-Guinean', AF, `
Caldo de chabéu | palm_oil:40 fish:100 rice:150 | bissau palm soup | plate
Siga | okra:120 fish:60 palm_oil:12 rice:150 | bissau okra | plate
`);
X('Western Sahara', 'Sahrawi', TE, `
Sahrawi couscous with vegetables | couscous:180 carrots:40 zucchini:40 chickpeas:40 | vegetable couscous sahrawi | plate
Sahrawi grilled lamb with bread | lamb:150 flour:60 | sahrawi lamb bread | plate
`);

Object.assign(K, { mung: 'Mung beans, mature seeds, cooked, boiled, without salt', pomegranate_juice: 'Pomegranate juice, 100%', pine_nuts: 'Pine nuts', lotus_root: 'Lotus root, cooked, boiled, drained, without salt' });
// ======================= ROUND 4: ASIA =======================
X('China', 'Chinese', AS, `
Kung pao chicken with rice | chicken_thigh:130 peanuts:20 chili:5 soy:12 oil:12 rice:180 | gong bao ji ding | plate
Twice-cooked pork | pork_belly:120 cabbage:60 green_pepper:30 soy:10 oil:10 | hui guo rou | plate
Fish-fragrant pork | pork_loin:120 carrots:30 bamboo:30 soy:10 vinegar:5 oil:10 | yu xiang rou si | plate
Shuizhu fish | fish:170 bean_sprouts:60 chili:6 oil:20 | sichuan boiled fish | bowl
Dandan noodles, vegetarian | egg_noodles:180 tofu:50 peanut_butter:15 soy:10 chili:3 | vegetarian dan dan | bowl
Mapo tofu with rice | tofu:200 pork_mince:40 chili:4 soy:10 oil:10 rice:150 | mapo tofu rice | plate
Mapo tofu, vegan | tofu:200 mushrooms:40 chili:4 soy:10 oil:10 | vegan mapo tofu | portion
Sichuan cold noodles | egg_noodles:180 cucumber:40 sesame_oil:8 chili:3 vinegar:8 | liang mian | bowl
Chongqing small noodles | egg_noodles:180 chili:5 peanuts:10 soy:10 oil:10 | xiao mian | bowl
Saliva chicken | chicken_meat:130 chili:5 sesame:5 soy:10 oil:10 | kou shui ji | plate
Hot pot (mixed) | beef:60 tofu:60 mushrooms:50 cabbage:60 shrimp:40 stock:300 | huoguo | bowl
Char siu with rice | pork_loin:120 hoisin:20 honey:10 rice:180 | cha siu fan | plate
Roast duck with rice | duck_meat:120 rice:180 soy:8 | siu ngaap fan | plate
Hainanese chicken (Cantonese white cut) | chicken_meat:140 ginger:5 rice:180 | bai qie ji | plate
Steamed spare ribs with black bean | ribs:150 soy:8 garlic:3 | dim sum ribs | serving
Har gow | flour:30 shrimp:40 | shrimp dumplings | serving (4)
Siu mai | flour:25 pork_mince:40 shrimp:20 | pork shrimp dumplings | serving (4)
Lo mai gai | sticky_rice:120 chicken_meat:40 mushrooms:15 | sticky rice in lotus leaf | parcel
Radish cake, Cantonese | rice_flour:60 radish:80 ham:10 oil:10 | lo bak go | serving (2)
Wonton noodle soup | egg_noodles:120 pork_mince:40 shrimp:30 stock:300 | wonton mein | bowl
Beef chow fun | rice_noodles:200 beef:80 bean_sprouts:40 soy:12 oil:12 | gon chow ngau ho | plate
Clay pot rice | rice:200 sausage:40 chicken_meat:50 soy:10 | bo zai fan | pot
Congee with pork and egg | rice:60 pork_mince:40 egg:30 water:300 | pork congee | bowl
Steamed egg custard (Chinese) | egg:100 water:100 soy:3 | zheng dan | bowl
Xiaolongbao | flour:50 pork_mince:50 stock:20 | soup dumplings | serving (6)
Shengjian bao | flour:60 pork_mince:50 oil:10 sesame:3 | pan-fried buns | serving (4)
Hong shao rou | pork_belly:150 soy:15 sugar:10 | red braised pork | portion
Lion's head meatballs | pork_mince:150 cabbage:80 soy:10 | shizitou | serving (2)
Scallion oil noodles | egg_noodles:180 oil:15 soy:12 onion:15 | cong you ban mian | bowl
Beggar's chicken-style roast | chicken_meat:150 soy:10 | jiaohua ji | portion
Dongpo pork | pork_belly:120 soy:15 sugar:8 | dongpo rou | portion
West Lake fish in vinegar sauce | fish:170 vinegar:15 sugar:10 soy:8 | xihu cu yu | portion
Peking duck with pancakes | duck_meat:100 flour:40 hoisin:20 cucumber:20 onion:10 | beijing kao ya | serving
Zhajiangmian, vegetarian | egg_noodles:180 tofu:60 mushrooms:40 soy:15 cucumber:30 | vegetarian zhajiang | bowl
Jiaozi, pork and cabbage | flour:60 pork_mince:50 cabbage:30 | boiled dumplings | serving (10)
Jiaozi, egg and chive | flour:60 egg:40 spring_onion:20 | vegetarian jiaozi | serving (10)
Guotie | flour:60 pork_mince:50 cabbage:20 oil:8 | potstickers | serving (8)
Lamb skewers (Xinjiang) | lamb:150 sp_cumin:2 chili_powder:2 | yangrou chuan | serving (5)
Big plate chicken | chicken_thigh:150 potato:100 green_pepper:30 egg_noodles:80 | da pan ji | plate
Lagman (Xinjiang) | egg_noodles:180 lamb:70 tomato:40 green_pepper:30 | xinjiang laghman | plate
Polo (Xinjiang pilaf) | rice:180 lamb:80 carrots:60 oil:15 | xinjiang pilaf | plate
Liangpi | rice_flour:80 cucumber:40 bean_sprouts:20 chili:3 vinegar:8 | cold skin noodles | bowl
Biangbiang noodles | flour:120 chili:4 oil:15 bean_sprouts:30 | biang biang mian | bowl
Yangrou paomo | flour:80 lamb:80 stock:250 | lamb soup with bread | bowl
Guilin rice noodles | rice_noodles:200 beef:50 peanuts:10 stock:150 | guilin mifen | bowl
Crossing-the-bridge noodles | rice_noodles:180 chicken_meat:50 egg:25 stock:300 | yunnan guoqiao mixian | bowl
Hunan chili pork | pork_belly:120 green_pepper:60 chili:5 oil:10 | nong jia xiao chao rou | plate
Steamed fish head with chili-style fish | fish:180 chili:10 oil:10 | duo jiao yu | portion
Three cup chicken | chicken_thigh:150 soy:10 sesame_oil:10 basil:5 | san bei ji | plate
Egg fried rice with shrimp (Yangzhou) | rice:220 shrimp:50 egg:40 ham:20 peas:20 oil:10 | yangzhou fried rice | plate
Ma po eggplant, vegan | eggplant:200 soy:10 chili:3 oil:15 garlic:3 | vegan yu xiang qiezi | plate
Buddha's delight | tofu:80 mushrooms:50 cabbage:60 carrots:30 bamboo:30 soy:10 | luohan zhai | plate
Di san xian | eggplant:100 potato:100 green_pepper:60 oil:20 soy:10 | earth three treasures | plate
Hot and sour potato shreds | potato:200 vinegar:10 chili:2 oil:12 | suan la tu dou si | plate
Stir-fried bok choy with garlic | pak_choi:200 garlic:4 oil:8 | qing chao | plate
Tiger salad | cucumber:80 coriander:10 green_chili:20 onion:20 sesame_oil:5 | lao hu cai | plate
Smashed cucumber with garlic | cucumber:200 garlic:5 vinegar:8 sesame_oil:5 | pai huang gua | plate
Tomato egg noodle soup | egg_noodles:150 tomato:100 egg:50 stock:200 | xihongshi jidan mian | bowl
Mooncake, lotus seed | flour:40 kidney:40 sugar:15 oil:10 | yuebing | piece
Nian gao (sweet) | sticky_rice:80 brown_sugar:25 | new year cake | slice
Zongzi | sticky_rice:120 pork_belly:30 kidney:20 | rice dumpling | parcel
Tang yuan with black sesame | sticky_rice:60 sesame:15 sugar:15 | glutinous balls | bowl
Douhua, sweet | tofu:150 brown_sugar:15 ginger:3 | tofu pudding | bowl
Eight treasure porridge | rice:30 kidney:20 peanuts:10 dates:10 raisins:10 water:250 | babao zhou | bowl
Red bean soup | kidney:60 sugar:20 water:250 | hong dou tang | bowl
Pineapple bun with butter (bolo yau) | flour:60 sugar:15 butter:20 egg:10 | bolo yau | bun
Dragon beard-style candy | sugar:20 peanuts:10 coconut_meat:5 | long xu tang | serving
`);
X('India', 'Indian', AS, `
Chole bhature | chickpeas:180 tomato:50 onion:30 oil:30 flour:80 | chole bhature | plate
Rajma masala | kidney:180 tomato:60 onion:30 oil:12 | rajma | bowl
Dal makhani | lentils:150 kidney:30 butter:15 cream:20 tomato:40 | dal makhni | bowl
Dal tadka | red_lentils:150 ghee:10 garlic:3 cumin:1 | tadka dal | bowl
Sarson ka saag with makki ki roti | spinach:200 butter:15 cornmeal:80 | saag and makki roti | plate
Kadhi pakora | yogurt:150 chickpea_flour:40 oil:15 onion:20 | punjabi kadhi | bowl
Amritsari kulcha | flour:90 potato:60 butter:12 | stuffed kulcha | piece
Paneer tikka | paneer:150 yogurt:30 red_pepper:30 onion:20 oil:5 | paneer tikka | serving
Paneer butter masala | paneer:120 tomato:80 butter:15 cream:25 cashews:10 | paneer makhani | portion
Kadai paneer | paneer:120 green_pepper:50 tomato:60 onion:30 oil:12 | karahi paneer | portion
Palak paneer with roti | paneer:100 spinach:150 cream:15 oil:10 flour:60 | palak paneer roti | plate
Matar paneer | paneer:100 peas:80 tomato:60 oil:12 | matar paneer | portion
Aloo gobi | potato:120 cauliflower:120 oil:15 turmeric:1 | aloo gobhi | portion
Aloo matar | potato:150 peas:80 tomato:50 oil:12 | potato peas curry | portion
Dum aloo | potato:200 yogurt:40 oil:15 | kashmiri dum aloo | portion
Baingan masala | eggplant:200 tomato:60 onion:30 oil:15 | eggplant masala | portion
Chana masala with rice | chickpeas:180 tomato:60 onion:30 oil:12 rice:150 | chole chawal | plate
Navratan korma | potato:50 carrots:40 peas:40 cauliflower:40 paneer:30 cream:30 cashews:10 | nine gem curry | portion
Mixed vegetable curry (Indian) | potato:60 carrots:50 peas:40 cauliflower:50 tomato:50 oil:12 | mix veg | portion
Butter chicken with naan | chicken_thigh:150 butter:15 cream:30 tomato:80 naan:90 | murgh makhani naan | plate
Chicken tikka with mint chutney | chicken_breast:150 yogurt:30 mint:5 | chicken tikka | serving
Chicken korma | chicken_thigh:150 yogurt:40 cream:20 cashews:15 onion:30 | murgh korma | portion
Chicken chettinad | chicken_thigh:160 coconut_meat:20 tomato:40 onion:30 oil:12 | chettinad chicken | portion
Mutton rogan josh | lamb:150 yogurt:40 oil:15 chili_powder:3 | rogan josh | portion
Laal maas | lamb:150 yogurt:30 chili_powder:5 ghee:15 | rajasthani red mutton | portion
Goan fish curry | fish:160 coconut_milk:80 tamarind:8 rice:150 | goan curry rice | plate
Goan prawn curry | shrimp:150 coconut_milk:80 tamarind:8 | prawn xec xec | bowl
Pork vindaloo (Goan) | pork_shoulder:150 vinegar:15 chili_powder:5 oil:10 | vindalho | portion
Chicken xacuti | chicken_thigh:150 coconut_meat:25 onion:30 oil:10 | goan xacuti | portion
Kerala beef fry | beef:150 coconut_meat:20 onion:30 coconut_oil:12 | beef ularthiyathu | portion
Kerala sadya plate | rice:200 lentils:60 coconut_meat:30 pumpkin:50 yogurt:50 banana:50 | onam sadya | plate
Avial | carrots:50 green_beans:50 potato:50 coconut_meat:30 yogurt:30 coconut_oil:8 | aviyal | portion
Thoran | cabbage:150 coconut_meat:30 coconut_oil:8 | cabbage thoran | portion
Appam with vegetable stew | rice_flour:80 coconut_milk:80 potato:60 carrots:30 | appam stew | plate
Puttu and kadala curry | rice_flour:80 coconut_meat:20 chickpeas:120 coconut_milk:30 | puttu kadala | plate
Idiyappam with egg curry | rice_flour:80 egg_boiled:50 coconut_milk:40 onion:20 | string hoppers egg | plate
Malabar parotta with chicken | flour:90 oil:15 chicken_thigh:100 | parotta chicken | plate
Hyderabadi chicken biryani | rice:200 chicken_thigh:120 yogurt:40 onion:30 ghee:12 | dum biryani | plate
Vegetable biryani | rice:200 carrots:40 peas:30 green_beans:30 potato:40 yogurt:30 ghee:10 | veg biryani | plate
Mirchi ka salan | green_chili:100 peanuts:20 sesame:10 tamarind:8 oil:12 | hyderabadi chili curry | portion
Haleem (Hyderabadi) | bulgur:60 lentils:40 lamb:80 ghee:15 | hyderabadi haleem | bowl
Pesarattu | mung:120 onion:15 oil:8 | green moong dosa | dosa
Bisi bele bath | rice:100 lentils:60 carrots:30 green_beans:30 tamarind:8 ghee:8 | karnataka rice lentils | plate
Mysore masala dosa | rice:80 lentils:30 potato:80 butter:10 | mysore dosa | dosa
Ragi mudde with saaru | millet:150 lentils:80 tomato:30 | finger millet balls | plate
Lemon rice | rice:200 peanuts:15 oil:10 lemon:10 turmeric:1 | chitranna | plate
Curd rice | rice:180 yogurt:150 | thayir sadam | bowl
Tamarind rice | rice:200 tamarind:15 peanuts:15 oil:12 | puliyodarai | plate
Sambar rice | rice:180 lentils:60 carrots:30 tamarind:8 | sambar sadam | plate
Rasam with rice | tomato:80 tamarind:10 lentils:20 rice:180 | rasam sadam | plate
Kothu parotta | flour:80 oil:15 egg:50 onion:20 tomato:20 | kothu | plate
Chicken 65 | chicken_breast:150 cornstarch:15 oil:15 chili_powder:2 | chicken 65 | portion
Gobi manchurian | cauliflower:150 flour:20 oil:15 soy:10 ketchup:10 | gobi manchurian | portion
Chilli paneer | paneer:120 cornstarch:10 green_pepper:40 soy:10 oil:12 | chilli paneer | portion
Hakka noodles | egg_noodles:180 cabbage:40 carrots:30 soy:10 oil:10 | indo chinese noodles | plate
Macher jhol | fish:160 potato:60 tomato:30 mustard:5 oil:10 | bengali fish curry | bowl
Chingri malai curry | shrimp:150 coconut_milk:80 oil:8 | prawn malai | bowl
Shukto | eggplant:50 potato:50 sweet_potato:50 milk:30 mustard:3 | bengali mixed veg | portion
Luchi with aloo dum | flour:60 oil:20 potato:150 | luchi aloo | plate
Kosha mangsho | lamb:150 onion:40 oil:15 yogurt:20 | bengali mutton | portion
Mishti doi | yogurt:150 sugar:20 | sweet yogurt | pot
Rasgulla | cottage:60 sugar:30 | rosogolla | serving (2)
Sandesh | cottage:60 sugar:15 | bengali sandesh | serving (2)
Litti chokha | flour:80 chickpea_flour:30 eggplant:80 potato:60 ghee:10 | bihar litti | plate
Dal baati churma | flour:90 ghee:25 lentils:100 sugar:15 | rajasthani dal baati | plate
Gatte ki sabzi | chickpea_flour:60 yogurt:80 oil:12 | gatte curry | portion
Ker sangri-style bean curry | green_beans:150 oil:12 | rajasthani beans | portion
Pyaaz kachori | flour:50 onion:40 oil:20 | onion kachori | piece
Undhiyu | potato:60 sweet_potato:60 eggplant:60 green_beans:40 peanuts:10 oil:15 | gujarati mixed veg | portion
Khandvi | chickpea_flour:40 yogurt:50 oil:5 | khandvi rolls | serving (6)
Handvo | rice:60 lentils:40 zucchini:40 yogurt:30 oil:8 | savoury cake | slice
Misal pav | lentils:120 onion:20 oil:10 roll:60 | misal | plate
Pav bhaji with butter | potato:100 cauliflower:40 peas:30 tomato:50 butter:20 roll:80 | pav bhaji butter | plate
Kanda poha | rice:120 onion:30 peanuts:15 oil:8 | maharashtrian poha | plate
Sabudana vada | tapioca:60 potato:60 peanuts:15 oil:15 | sago fritters | serving (3)
Puran poli | flour:60 lentils:60 brown_sugar:20 ghee:10 | maharashtrian sweet flatbread | piece
Modak | rice_flour:40 coconut_meat:25 brown_sugar:15 | ganesh modak | serving (2)
Rogan josh (Kashmiri) | lamb:150 yogurt:40 oil:15 | kashmiri lamb | portion
Kashmiri yakhni | lamb:150 yogurt:80 sp_fennel:1 | yakhni | portion
Thukpa (Ladakhi) | egg_noodles:150 chicken_meat:60 carrots:30 stock:250 | ladakh thukpa | bowl
Momos, chicken (Indian) | flour:60 chicken_mince:60 onion:15 | chicken momos | serving (8)
Bamboo shoot pork (Naga) | pork_shoulder:150 bamboo:60 chili:4 | naga pork | portion
Jadoh | rice:180 pork_shoulder:60 | khasi rice | plate
Masor tenga | fish:150 tomato:80 lemon:10 oil:8 | assamese sour fish | bowl
Chicken tikka masala with rice | chicken_breast:130 tomato:80 cream:30 oil:10 rice:150 | ctm rice | plate
Egg biryani | rice:200 egg_boiled:100 onion:30 yogurt:30 ghee:10 | anda biryani | plate
Gulab jamun | milk:40 flour:15 sugar:30 oil:10 | gulab jamun | serving (2)
Jalebi | flour:40 sugar:35 oil:15 | jalebi | serving (3)
Rasmalai | cottage:50 milk:100 sugar:20 pistachio:5 | ras malai | serving (2)
Kulfi | milk:150 sugar:20 pistachio:5 | kulfi | stick
Barfi | milk:60 sugar:25 cashews:10 | burfi | serving (2)
Laddoo, motichoor | chickpea_flour:30 sugar:25 ghee:10 | boondi laddu | serving (2)
Payasam | rice:30 milk:150 brown_sugar:25 cashews:8 | kheer payasam | bowl
Shrikhand | greek_yogurt:150 sugar:25 sp_cardamom:0.5 | shrikhand | bowl
Mango lassi | yogurt:150 mango:100 sugar:10 | mango lassi | glass
Filter coffee | coffee:100 milk:100 sugar:10 | south indian coffee | cup
Nimbu pani | lemon:20 sugar:20 water:250 salt:1 | indian lemonade | glass
`);
X('Pakistan', 'Pakistani', AS, `
Chicken karahi | chicken_thigh:160 tomato:80 oil:15 ginger:5 | karahi | portion
Mutton karahi | lamb:160 tomato:80 oil:15 | gosht karahi | portion
Nihari with naan | beef:150 flour:10 ghee:15 naan:90 | nihari | plate
Paya | beef:120 onion:30 oil:15 water:200 | trotters | bowl
Sindhi biryani | rice:200 chicken_thigh:120 potato:50 yogurt:40 oil:15 | sindhi biryani | plate
Pulao (Pakistani beef) | rice:200 beef:100 onion:30 oil:12 | yakhni pulao | plate
Seekh kebab with naan | beef_mince:150 onion:20 naan:90 | seekh kebab | plate
Chapli kebab with naan | beef_mince:150 tomato:20 onion:20 oil:15 naan:90 | peshawar chapli | plate
Saag gosht | spinach:150 lamb:120 oil:12 | spinach mutton | portion
Aloo keema with paratha | beef_mince:100 potato:80 flour:80 ghee:12 | keema paratha | plate
Daal chana | split_peas:180 onion:20 oil:10 | chana dal | bowl
Bhindi gosht | okra:120 lamb:100 tomato:40 oil:12 | okra mutton | portion
Shami kebab | beef_mince:80 split_peas:40 egg:15 oil:12 | shami kabab | serving (2)
Gol gappay | flour:30 oil:10 chickpeas:40 potato:30 tamarind:10 | pani puri pakistan | serving (6)
Bun kebab | roll:70 lentils:40 beef_mince:40 egg:20 oil:10 | karachi bun kabab | sandwich
Samosa chaat | flour:40 potato:50 chickpeas:80 yogurt:40 tamarind:10 oil:15 | samosa chaat | plate
Sheer khurma | pasta:30 milk:200 sugar:20 dates:15 almonds:8 | eid sheer khurma | bowl
Gajar ka halwa (Pakistani) | carrots:150 milk:100 sugar:25 ghee:10 | carrot halwa pakistan | portion
Kashmiri chai | green_tea:150 milk:120 sugar:10 pistachio:3 | pink tea | cup
`);
X('Bangladesh', 'Bangladeshi', AS, `
Kacchi biryani | rice:200 lamb:120 potato:50 yogurt:40 ghee:12 | dhaka kacchi | plate
Morog polao | rice:200 chicken_thigh:100 ghee:12 | chicken polao | plate
Beef kala bhuna | beef:150 onion:40 oil:15 | chittagong beef | portion
Ilish bhapa | fish:150 mustard:10 oil:10 | steamed hilsa | portion
Shutki bhorta | dried_shrimp:20 onion:20 chili:3 oil:5 | dried fish mash | portion
Dal bhat with bhorta | lentils:120 rice:200 potato:60 eggplant:40 oil:10 | bangladeshi dal bhat | plate
Panta bhat | rice:200 water:100 onion:15 chili:2 | fermented rice | bowl
Haleem (Bangladeshi) | bulgur:60 lentils:40 beef:80 ghee:12 | dhaka haleem | bowl
Chingri bhuna | shrimp:150 onion:40 oil:12 | prawn bhuna | portion
Mishti doi (Bogura) | yogurt:150 sugar:22 | bogura doi | pot
Pitha puli | rice_flour:50 coconut_meat:25 brown_sugar:15 | puli pitha | serving (3)
Bhapa pitha | rice_flour:60 coconut_meat:20 brown_sugar:15 | steamed winter pitha | serving (2)
`);
X('Sri Lanka', 'Sri Lankan', AS, `
Rice and curry (Sri Lankan) | rice:200 lentils:60 chicken_thigh:80 coconut_milk:40 cabbage:40 | lankan rice and curry | plate
Lamprais | rice:150 chicken_meat:50 egg_boiled:25 eggplant:40 ghee:8 | dutch burgher lamprais | parcel
Kottu roti | flour:80 oil:15 chicken_meat:60 cabbage:40 egg:30 | chicken kottu | plate
Fish ambul thiyal | fish:160 tamarind:10 chili_powder:2 | sour fish curry | portion
Jackfruit curry | jackfruit:200 coconut_milk:60 curry:3 | polos curry | portion
Dhal curry with coconut | red_lentils:150 coconut_milk:60 onion:15 turmeric:1 | parippu curry | bowl
Gotu kola sambol | spinach_raw:60 coconut_meat:30 onion:10 lime:5 | gotu kola salad | portion
Kiri hodi | coconut_milk:120 onion:15 turmeric:1 | coconut milk gravy | bowl
Isso wade | lentils:80 shrimp:30 oil:15 | prawn vadai | serving (3)
Watalappan | coconut_milk:80 egg:30 brown_sugar:25 cashews:5 | sri lankan watalappam | portion
Kavum | rice_flour:40 brown_sugar:20 oil:15 | oil cake | serving (2)
`);
X('Nepal', 'Nepali', AS, `
Dal bhat tarkari | lentils:120 rice:200 potato:60 cauliflower:50 spinach:40 oil:10 | nepali thali | plate
Chicken momo with achar | flour:60 chicken_mince:60 onion:15 tomato:30 sesame:5 | momo achar | serving (8)
Jhol momo | flour:60 chicken_mince:60 tomato:40 sesame:5 water:150 | soup momo | bowl
Thukpa (Nepali) | egg_noodles:150 chicken_meat:50 carrots:30 cabbage:30 stock:250 | nepali thukpa | bowl
Chowmein (Nepali) | egg_noodles:180 cabbage:40 carrots:30 egg:30 oil:12 | nepali chowmein | plate
Sekuwa | goat:150 chili:3 oil:5 | nepali grilled meat | serving
Choila | buffalo_alt:0 beef:120 chili:3 mustard:5 | newari choila | portion
Bara (Newari) | lentils:100 oil:12 egg:25 | newari lentil pancake | serving (2)
Yomari | rice_flour:60 brown_sugar:20 sesame:8 | newari yomari | serving (2)
Gundruk sadeko | spinach:80 onion:15 tomato:30 oil:5 | gundruk salad | portion
Kwati | kidney:60 chickpeas:40 fava:40 lentils:40 water:250 | nine bean soup | bowl
`);
X('Japan', 'Japanese', AS, `
Tonkotsu ramen | egg_noodles:180 pork_belly:50 egg_boiled:25 stock:350 | pork bone ramen | bowl
Shoyu ramen with chashu | egg_noodles:180 pork_belly:40 egg_boiled:25 soy:10 stock:300 | shoyu ramen | bowl
Miso ramen | egg_noodles:180 pork_mince:40 corn_canned:30 miso:20 stock:300 | sapporo miso ramen | bowl
Tsukemen | egg_noodles:200 pork_belly:40 soy:15 stock:150 | dipping ramen | bowl
Vegan ramen (miso) | egg_noodles:0 rice_noodles:180 tofu:60 corn_canned:30 miso:20 water:300 | vegan miso ramen | bowl
Kitsune udon | pasta:200 tofu:50 soy:10 stock:250 | fox udon | bowl
Tempura udon | pasta:200 shrimp:40 flour:15 oil:12 stock:250 | tempura udon | bowl
Curry udon | pasta:200 beef:50 curry:10 onion:20 stock:200 | curry udon | bowl
Tempura soba | soba:200 shrimp:40 flour:15 oil:12 stock:200 | tempura soba | bowl
Yakisoba | egg_noodles:180 pork_belly:40 cabbage:50 worcestershire:10 | fried soba | plate
Yakiniku don | beef:120 soy:10 sugar:5 rice_short:200 | grilled beef bowl | bowl
Katsudon | pork_loin:120 breadcrumbs:20 egg:50 oil:12 rice_short:200 | pork cutlet bowl | bowl
Tendon | shrimp:60 eggplant:40 sweet_potato:40 flour:20 oil:15 rice_short:200 | tempura rice bowl | bowl
Unadon-style grilled fish bowl | fish:120 soy:10 sugar:8 rice_short:200 | kabayaki don | bowl
Kaisendon | salmon_raw:50 tuna_raw:50 shrimp:30 rice_short:200 | seafood rice bowl | bowl
Chicken karaage | chicken_thigh:150 cornstarch:15 soy:8 oil:15 | japanese fried chicken | serving
Tonkatsu with cabbage | pork_loin:150 breadcrumbs:20 egg:15 oil:15 cabbage:60 | pork cutlet | plate
Chicken nanban | chicken_thigh:150 flour:10 egg:15 oil:12 vinegar:8 mayo:20 | miyazaki chicken | plate
Hayashi rice | beef:100 onion:50 ketchup:20 rice_short:200 | hashed beef rice | plate
Japanese curry rice, vegetable | potato:80 carrots:50 onion:40 curry:10 rice_short:200 | vegetable kare raisu | plate
Takoyaki | flour:40 squid:30 egg:15 mayo:10 | octopus balls | serving (6)
Hiroshima okonomiyaki | flour:40 cabbage:100 egg:50 egg_noodles:80 pork_belly:30 | hiroshima style | piece
Gyoza (Japanese) | flour:50 pork_mince:50 cabbage:30 oil:8 | japanese potstickers | serving (6)
Agedashi tofu | tofu:150 cornstarch:10 oil:12 soy:8 stock:50 | fried tofu in broth | serving
Hiyayakko | tofu:150 soy:5 ginger:3 spring_onion:5 | cold tofu | serving
Nasu dengaku | eggplant:200 miso:20 sugar:5 oil:8 | miso eggplant | serving
Kinpira gobo | carrots:100 soy:8 sesame_oil:5 sugar:3 | braised root | portion
Spinach goma-ae | spinach:150 sesame:10 soy:5 sugar:3 | sesame spinach | portion
Sukiyaki | beef:100 tofu:60 cabbage:60 mushrooms:30 soy:15 sugar:10 egg:50 | sukiyaki | bowl
Shabu-shabu | beef:100 tofu:50 cabbage:60 mushrooms:30 stock:200 | shabu shabu | bowl
Oden | egg_boiled:50 fish:50 tofu:50 radish:80 stock:250 | oden | bowl
Nikuman | flour:60 pork_mince:40 cabbage:15 | pork bun japan | bun
Inari sushi | rice_short:120 tofu:40 sugar:8 soy:5 | inarizushi | serving (2)
Nigiri, salmon | rice_short:80 salmon_raw:40 | salmon nigiri plate | serving (4)
Maki, cucumber | rice_short:120 cucumber:30 laver:3 | kappa maki | roll (6)
Chirashi sushi | rice_short:200 salmon_raw:40 tuna_raw:40 egg:30 | scattered sushi | bowl
Mochi with kinako | sticky_rice:80 soy_milk:0 sugar:10 | kinako mochi | serving (2)
Dango | rice_flour:60 soy:5 sugar:10 | mitarashi dango | skewer (2)
Matcha-style green tea ice cream | ice_cream:100 green_tea:5 | matcha ice cream | scoop (2)
Castella | flour:30 sugar:30 egg:40 honey:8 | kasutera | slice
Melon pan | flour:60 sugar:15 butter:12 egg:10 | melon bread | bun
`);
X('South Korea', 'Korean', AS, `
Dolsot bibimbap | rice_short:200 beef:50 spinach:30 bean_sprouts:30 carrots:20 egg_fried:50 sesame_oil:5 | stone bowl bibimbap | bowl
Bibimbap, vegan | rice_short:200 tofu:80 spinach:30 bean_sprouts:30 carrots:20 mushrooms:30 sesame_oil:5 | vegan bibimbap | bowl
Kimchi jjigae | kimchi:120 pork_belly:50 tofu:80 water:250 | kimchi stew | bowl
Budae jjigae | sausage:50 ham_slice:30 kimchi:60 egg_noodles:80 tofu:40 stock:250 | army stew | bowl
Galbitang | ribs:150 radish:60 egg_noodles:40 stock:300 | short rib soup | bowl
Seolleongtang | beef:80 rice_short:100 stock:350 | ox bone soup | bowl
Samgyetang | chicken_meat:200 sticky_rice:40 garlic:5 ginger:3 water:300 | ginseng chicken soup | bowl
Miyeok guk | wakame:10 beef:50 sesame_oil:5 water:300 | seaweed soup | bowl
Naengmyeon | soba:180 beef:40 egg_boiled:25 cucumber:30 stock:250 | cold noodles | bowl
Japchae with beef | rice_noodles:120 beef:60 spinach:40 carrots:20 soy:12 sesame_oil:8 | japchae beef | plate
Bulgogi with rice | beef:150 soy:15 sugar:8 onion:30 rice_short:200 | bulgogi rice | plate
Jeyuk bokkeum | pork_shoulder:150 chili_powder:5 onion:30 sugar:5 rice_short:200 | spicy pork | plate
Dakgangjeong | chicken_thigh:150 cornstarch:15 oil:15 sugar:10 soy:8 | sweet crispy chicken | serving
Korean fried chicken, yangnyeom | chicken_fried:200 sugar:15 chili_powder:4 | yangnyeom chicken | serving
Haemul pajeon | flour:60 spring_onion:40 squid:40 shrimp:30 egg:25 oil:12 | seafood pancake | pancake
Bindaetteok | mung:80 pork_mince:30 kimchi:30 oil:12 | mung bean pancake | pancake
Gamja jorim | potato:180 soy:12 sugar:8 | braised potatoes | portion
Japchae, vegan | rice_noodles:120 spinach:40 carrots:20 mushrooms:40 soy:12 sesame_oil:8 | vegan japchae | plate
Kongnamul muchim | bean_sprouts:150 sesame_oil:5 garlic:2 | soybean sprout side | portion
Sigeumchi namul | spinach:150 sesame_oil:5 sesame:3 | spinach namul | portion
Tteokguk | rice_short:150 beef:40 egg:25 stock:300 | rice cake soup | bowl
Rabokki | rice_short:100 egg_noodles:80 chili_powder:5 sugar:8 egg_boiled:25 | ramen tteokbokki | plate
Gimbap, tuna | rice_short:180 tuna:40 mayo:10 laver:3 cucumber:20 | tuna kimbap | roll
Kimchi bokkeumbap with egg | rice:220 kimchi:80 egg_fried:50 oil:8 | kimchi fried rice egg | plate
Bingsu with red bean | condensed:30 kidney:60 sugar:10 milk:80 | patbingsu | bowl
Yakgwa | flour:40 honey:20 sesame_oil:8 | honey cookie | serving (2)
Sikhye | rice:30 sugar:20 water:250 | rice punch | glass
`);
X('Thailand', 'Thai', AS, `
Gaeng keow wan gai | chicken_thigh:130 coconut_milk:120 eggplant:40 basil:5 curry:6 rice:150 | thai green curry rice | plate
Gaeng phed (red curry) | pork_shoulder:120 coconut_milk:120 bamboo:40 curry:6 rice:150 | red curry pork | plate
Massaman curry with beef | beef:120 coconut_milk:120 potato:60 peanuts:15 rice:150 | massaman beef | plate
Panang curry | chicken_thigh:130 coconut_milk:100 curry:6 rice:150 | phanaeng | plate
Gaeng som | fish:120 tamarind:15 cabbage:50 water:200 | sour orange curry | bowl
Gaeng jued | tofu:80 pork_mince:40 cabbage:50 stock:250 | clear soup | bowl
Tom yum goong | shrimp:120 mushrooms:40 lemongrass:5 lime:10 fish_sauce:8 water:250 | tom yum prawn | bowl
Tom yum, vegan | tofu:100 mushrooms:60 lemongrass:5 lime:10 soy:8 water:250 | vegan tom yum | bowl
Som tam thai | papaya:150 green_beans:30 tomato:30 peanuts:15 lime:10 fish_sauce:8 | papaya salad | plate
Yam woon sen | rice_noodles:80 shrimp:50 pork_mince:30 lime:10 fish_sauce:8 | glass noodle salad | plate
Nam tok moo | pork_shoulder:120 lime:10 fish_sauce:8 rice:15 | waterfall pork | plate
Pad prik king | green_beans:120 pork_shoulder:80 curry:5 oil:10 | dry curry beans | plate
Pad pak ruam | broccoli:60 carrots:40 cabbage:60 mushrooms:30 oyster_sauce:10 oil:10 | stir fried mixed veg | plate
Pad kee mao | rice_noodles:200 chicken_breast:80 basil:5 chili:4 soy:12 oil:12 | drunken noodles (no alcohol) | plate
Rad na | rice_noodles:200 pork_shoulder:60 broccoli:60 cornstarch:8 soy:10 | gravy noodles | plate
Boat noodles | rice_noodles:150 beef:60 stock:250 | kuay teow reua | bowl
Khao man gai with sauce | chicken_breast:130 rice:200 soy:10 ginger:3 | hainanese chicken thai | plate
Khao kha moo | pork_shoulder:130 egg_boiled:50 rice:200 soy:10 | braised pork leg rice | plate
Khao moo daeng | pork_loin:120 rice:200 egg_boiled:25 | red pork rice | plate
Kai jeow | egg:120 oil:15 fish_sauce:5 rice:180 | thai omelette rice | plate
Gai yang with sticky rice | chicken_leg:200 sticky_rice:150 | isaan grilled chicken | plate
Sai ua | pork_mince:100 lemongrass:5 chili:3 | northern thai sausage | portion
Nam prik ong | pork_mince:80 tomato:80 chili:3 cucumber:50 | northern chili dip | portion
Kanom jeen nam ngiao | rice_noodles:180 pork_shoulder:50 tomato:60 stock:200 | northern noodle curry | bowl
Satay gai | chicken_breast:120 coconut_milk:20 peanuts:20 | chicken satay | serving (4)
Thai fish cakes | fish:100 curry:5 green_beans:15 oil:12 | tod mun pla | serving (4)
Kluay buat chee | banana:120 coconut_milk:80 sugar:10 | banana in coconut milk | bowl
Thong yip | egg:40 sugar:30 | golden egg sweets | serving (3)
Khanom chan | rice_flour:40 coconut_milk:40 sugar:15 | layered dessert | serving (3)
Cha manao | black_tea:200 lime:10 sugar:20 | thai lime tea | glass
`);
X('Vietnam', 'Vietnamese', AS, `
Pho bo tai | rice_noodles:180 beef:80 onion:20 stock:350 | rare beef pho | bowl
Pho ga | rice_noodles:180 chicken_meat:80 onion:20 stock:350 | chicken pho | bowl
Pho chay | rice_noodles:180 tofu:80 mushrooms:40 water:350 | vegetarian pho | bowl
Bun rieu | rice_noodles:150 crab:40 tomato:60 tofu:30 stock:250 | crab noodle soup | bowl
Mi quang | rice_noodles:150 pork_shoulder:50 shrimp:40 peanuts:10 stock:100 | quang noodles | bowl
Cao lau | egg_noodles:150 pork_loin:60 bean_sprouts:30 | hoi an noodles | bowl
Bun cha Hanoi | rice_noodles:150 pork_mince:60 pork_belly:40 fish_sauce:10 lettuce:30 | hanoi bun cha | bowl
Bun bo Nam Bo | rice_noodles:150 beef:80 peanuts:15 lettuce:30 fish_sauce:10 | southern beef noodle salad | bowl
Bun chay | rice_noodles:150 tofu:80 lettuce:30 peanuts:10 soy:10 | vegan vermicelli bowl | bowl
Com ga Hoi An | rice:200 chicken_meat:100 turmeric:1 | hoi an chicken rice | plate
Thit kho trung | pork_belly:120 egg_boiled:50 coconut_water:80 fish_sauce:8 rice:150 | caramel pork eggs | plate
Canh chua ca | fish:120 pineapple:40 tomato:40 tamarind:10 water:250 | sour fish soup | bowl
Ga xao sa ot | chicken_thigh:150 lemongrass:5 chili:3 oil:10 | lemongrass chicken | plate
Bo luc lac | beef:150 onion:30 soy:10 oil:10 rice:150 | shaking beef | plate
Chao ga | rice:60 chicken_meat:60 ginger:3 water:300 | chicken congee | bowl
Banh mi thit | baguette:80 pork_loin:60 pickles:20 cucumber:20 mayo:10 | pork banh mi | sandwich
Banh mi chay | baguette:80 tofu:60 pickles:20 cucumber:20 | vegan banh mi | sandwich
Banh khot | rice_flour:40 coconut_milk:30 shrimp:30 oil:10 | mini savory pancakes | serving (6)
Nem ran | rice_noodles:30 pork_mince:50 carrots:15 oil:15 | fried spring rolls | serving (4)
Goi ga | chicken_meat:100 cabbage:80 peanuts:10 lime:10 fish_sauce:8 | chicken cabbage salad | plate
Rau muong xao toi | spinach:200 garlic:5 oil:8 | morning glory stir fry | plate
Dau phu sot ca chua | tofu:150 tomato:100 oil:10 | tofu in tomato sauce | plate
Che dau xanh | mung:80 coconut_milk:40 sugar:20 | mung bean sweet soup | bowl
Banh flan | egg:40 milk:80 sugar:20 coffee:10 | vietnamese flan | ramekin
Sinh to bo | avocado:100 condensed:30 milk:100 | avocado smoothie vietnam | glass
`);
X('Indonesia', 'Indonesian', AS, `
Nasi goreng kampung | rice:220 egg_fried:50 chili:3 soy:10 oil:12 | village fried rice | plate
Mie goreng (Indonesian) | egg_noodles:180 chicken_meat:50 cabbage:30 soy:12 oil:12 | indonesian fried noodles | plate
Gado-gado | potato:60 green_beans:50 cabbage:50 bean_sprouts:30 tofu:50 egg_boiled:25 peanut_butter:30 | gado gado | plate
Ketoprak | tofu:80 rice_noodles:60 bean_sprouts:30 peanut_butter:25 soy:8 | ketoprak | plate
Pecel | spinach:60 bean_sprouts:40 green_beans:40 peanut_butter:30 rice:150 | nasi pecel | plate
Ayam penyet | chicken_fried:180 tofu:50 tempeh:50 chili:5 rice:150 | smashed chicken | plate
Ayam bakar | chicken_leg:200 soy:10 brown_sugar:8 rice:150 | grilled chicken indonesia | plate
Rendang daging with rice | beef:130 coconut_milk:60 chili:5 rice:150 | beef rendang rice | plate
Gulai kambing | goat:150 coconut_milk:100 curry:5 | goat curry indonesia | bowl
Sayur lodeh | zucchini:60 eggplant:60 green_beans:40 tofu:40 coconut_milk:100 | vegetables in coconut | bowl
Sayur asem | corn:40 green_beans:40 peanuts:15 tamarind:10 water:250 | sour vegetable soup | bowl
Rawon | beef:100 stock:300 bean_sprouts:20 | black beef soup | bowl
Soto betawi | beef:100 milk:80 coconut_milk:50 potato:40 | jakarta beef soup | bowl
Nasi kuning | rice:180 coconut_milk:40 turmeric:1 egg_boiled:25 | yellow rice | plate
Nasi padang | rice:180 beef:60 egg_boiled:25 spinach:40 coconut_milk:30 | padang rice | plate
Tempe orek | tempeh:120 soy:10 brown_sugar:8 oil:10 | sweet soy tempeh | portion
Tahu gejrot | tofu:120 brown_sugar:10 vinegar:8 chili:2 | cirebon tofu | portion
Perkedel | potato:120 egg:15 oil:12 | potato fritters indonesia | serving (3)
Siomay | fish:80 tofu:40 potato:40 cabbage:30 peanut_butter:20 | bandung siomay | plate
Bakwan sayur | flour:40 cabbage:30 carrots:20 bean_sprouts:20 oil:15 | vegetable fritters | serving (3)
Es campur | coconut_milk:40 condensed:20 jackfruit:30 tapioca:15 sugar:10 | mixed ice | bowl
Kolak pisang | banana:100 sweet_potato:50 coconut_milk:60 brown_sugar:15 | banana compote | bowl
Bubur sumsum | rice_flour:40 coconut_milk:80 brown_sugar:20 | rice flour pudding | bowl
`);
X('Malaysia', 'Malaysian', AS, `
Nasi lemak with sambal and anchovies | rice:180 coconut_milk:40 dried_shrimp:10 peanuts:15 egg_boiled:50 cucumber:20 chili:5 | nasi lemak bungkus | plate
Laksa (curry) | rice_noodles:150 chicken_meat:50 shrimp:30 tofu:30 coconut_milk:100 curry:6 | curry laksa | bowl
Asam laksa | rice_noodles:150 fish:80 tamarind:10 cucumber:20 water:250 | penang asam laksa | bowl
Mee rebus | egg_noodles:180 sweet_potato:40 egg_boiled:25 stock:150 | mee rebus | bowl
Nasi kerabu | rice:180 fish:50 coconut_meat:20 cabbage:30 bean_sprouts:20 | blue rice salad | plate
Ayam percik | chicken_leg:200 coconut_milk:40 | kelantan grilled chicken | portion
Rendang tok | beef:130 coconut_milk:60 coconut_meat:15 | perak rendang | portion
Ikan bakar | fish:180 chili:5 oil:8 | grilled fish malaysia | portion
Murtabak | flour:80 beef_mince:60 egg:50 onion:20 oil:15 | martabak malaysia | piece
Roti john | baguette:80 beef_mince:50 egg:50 onion:15 oil:10 | roti john | sandwich
Char kway teow, vegetarian | rice_noodles:200 tofu:50 egg:30 bean_sprouts:30 soy:10 oil:15 | vegetarian ckt | plate
Satay with ketupat | chicken_breast:120 peanuts:25 rice:100 cucumber:20 | satay kajang | plate
Lok lok | fish:40 tofu:40 sausage:30 | lok lok skewers | serving
Cendol | coconut_milk:60 brown_sugar:25 kidney:20 rice_flour:15 | cendol | bowl
Kuih seri muka | sticky_rice:60 coconut_milk:40 sugar:15 egg:10 | pandan layer cake | serving (2)
Ais kacang | kidney:30 corn_canned:20 condensed:25 sugar:10 | abc ice | bowl
Milo dinosaur | milk:200 cocoa_powder:20 sugar:10 | milo ais | glass
`);
X('Singapore', 'Singaporean', AS, `
Hainanese chicken rice (Singapore) | chicken_meat:140 rice:200 ginger:3 soy:8 | singapore chicken rice | plate
Chilli crab with mantou | crab:180 tomato_paste:20 egg:20 chili:5 flour:60 | singapore chilli crab | plate
Black pepper crab | crab:180 butter:15 sp_pepper:3 | black pepper crab | portion
Hokkien mee (Singapore) | egg_noodles:100 rice_noodles:80 shrimp:50 squid:30 egg:30 | hokkien prawn mee | plate
Laksa (Katong) | rice_noodles:150 shrimp:50 tofu:30 coconut_milk:120 | katong laksa | bowl
Mee siam | rice_noodles:150 tofu:40 egg_boiled:25 tamarind:10 | mee siam | plate
Rojak | pineapple:50 cucumber:40 tofu:30 peanuts:15 brown_sugar:10 | singapore rojak | plate
Satay bee hoon | rice_noodles:150 peanut_butter:30 pork_loin:40 spinach:40 | satay bee hoon | plate
Popiah | flour:30 jicama:60 carrots:20 egg:20 peanuts:10 | fresh spring roll singapore | roll (2)
Fish head curry-style fish curry | fish:150 coconut_milk:80 eggplant:50 okra:40 curry:6 | singapore fish curry | bowl
Chwee kueh with chai poh | rice_flour:60 water:40 radish:20 oil:8 | steamed rice cakes | serving (4)
Kopi with kaya toast set | coffee:150 condensed:20 bread:60 jam:20 butter:10 egg_boiled:100 | kopi set | serving
`);
X('Philippines', 'Filipino', AS, `
Chicken adobo with rice | chicken_thigh:160 soy:15 vinegar:15 garlic:5 rice:180 | adobong manok | plate
Pork adobo with rice | pork_belly:140 soy:15 vinegar:15 garlic:5 rice:180 | adobong baboy | plate
Adobong kangkong | spinach:200 soy:10 vinegar:10 garlic:4 oil:8 | water spinach adobo | plate
Sinigang na baboy | pork_shoulder:120 tamarind:15 spinach:40 radish:40 water:250 | pork sinigang | bowl
Sinigang na hipon | shrimp:120 tamarind:15 spinach:40 radish:40 water:250 | shrimp sinigang | bowl
Kare-kare | oxtail:150 peanut_butter:35 eggplant:50 green_beans:40 | oxtail peanut stew | bowl
Kare-kare, vegetable | eggplant:80 green_beans:60 pak_choi:60 peanut_butter:35 tofu:60 | vegan kare kare | bowl
Bicol express | pork_belly:120 coconut_milk:80 chili:5 | bicol express | portion
Laing | spinach:150 coconut_milk:100 chili:3 | taro leaves coconut | portion
Pinakbet | eggplant:60 pumpkin:60 okra:40 green_beans:40 pork_belly:30 fish_sauce:8 | pakbet | portion
Tinolang manok | chicken_thigh:150 green_papaya_alt:0 papaya:60 spinach:30 ginger:5 water:250 | tinola | bowl
Bulalo | beef:120 corn:60 cabbage:50 water:300 | beef marrow soup | bowl
Nilagang baka | beef:120 potato:60 cabbage:50 corn:40 water:250 | boiled beef soup | bowl
Lechon kawali | pork_belly:150 oil:10 | crispy pork belly | portion
Sisig | pork_shoulder:120 onion:30 egg:25 lemon:5 | pork sisig | sizzling plate
Tokwa't baboy | tofu:100 pork_belly:60 vinegar:10 soy:8 onion:15 | tofu and pork | plate
Menudo (Filipino) | pork_shoulder:120 liver:30 potato:50 carrots:30 tomato_paste:15 | filipino menudo | plate
Caldereta | goat:150 potato:50 carrots:30 tomato_paste:15 olives:10 | kaldereta | plate
Mechado | beef:140 tomato_paste:15 potato:50 soy:10 | beef mechado | plate
Arroz valenciana (Filipino) | sticky_rice:150 chicken_thigh:60 sausage:30 coconut_milk:30 | filipino paella | plate
Palabok | rice_noodles:180 shrimp:40 egg_boiled:25 pork_belly:20 | pancit palabok | plate
Pancit bihon | rice_noodles:150 chicken_meat:50 cabbage:40 carrots:20 soy:10 | bihon | plate
Lumpiang shanghai | flour:30 pork_mince:60 carrots:15 oil:15 | fried spring rolls ph | serving (5)
Lumpiang sariwa | flour:30 sweet_potato:40 green_beans:30 tofu:30 peanuts:10 | fresh lumpia | roll
Tortang talong | eggplant:120 egg:60 oil:12 | eggplant omelette | piece
Ginisang monggo | mung:150 spinach:30 pork_belly:20 | sauteed mung beans | bowl
Bistek with rice | beef:130 soy:15 lemon:10 onion:30 rice:180 | bistek rice | plate
Halo-halo | kidney:20 banana:30 jackfruit:20 evaporated:50 sugar:15 ice_cream:40 | halo halo | glass
Bibingka | rice_flour:60 coconut_milk:40 egg:20 sugar:15 butter:8 | rice cake ph | piece
Puto bumbong | sticky_rice:80 coconut_meat:15 brown_sugar:10 butter:5 | purple rice cake | serving
Biko | sticky_rice:100 coconut_milk:50 brown_sugar:30 | sweet rice cake | slice
Maja blanca | coconut_milk:80 cornstarch:15 corn_canned:30 sugar:15 | coconut corn pudding | slice
Buko pie | pie_crust:50 coconut_meat:50 condensed:30 | young coconut pie | slice
Ensaymada | flour:50 butter:15 sugar:12 cheddar:15 | ensaymada | bun
Taho | tofu:150 brown_sugar:20 tapioca:15 | silken tofu snack | cup
`);
X('Türkiye', 'Turkish', AS, `
Iskender kebab | beef:120 bread:60 yogurt:80 butter:12 tomato_paste:10 | iskender | plate
Adana kebab with rice | lamb_mince:150 rice:150 tomato:40 | adana kebab | plate
Döner plate | beef:120 rice:150 tomato:40 lettuce:30 yogurt:30 | doner rice plate | plate
Tavuk şiş | chicken_breast:150 yogurt:20 red_pepper:30 | chicken shish | serving
Hünkar beğendi | lamb:120 eggplant:150 milk:60 butter:10 cheddar:15 | sultan's delight | plate
İmam bayıldı | eggplant:200 tomato:60 onion:40 olive_oil:20 | fainting imam | portion
Kuru fasulye, vegan | kidney:200 tomato_paste:15 olive_oil:12 onion:20 | vegan turkish beans | bowl
Etli nohut | chickpeas:150 lamb:60 tomato_paste:10 | chickpea stew with meat | bowl
Mantı | flour:70 beef_mince:40 yogurt:80 butter:10 | turkish dumplings | plate
Pide with cheese | flour:90 cheddar:50 egg:20 | kasarli pide | piece
Pide with minced meat | flour:90 beef_mince:60 tomato:20 | kiymali pide | piece
Çiğ köfte (vegan) | bulgur:80 tomato_paste:20 onion:20 lettuce:30 | vegan cig kofte | serving
Mercimek köftesi | red_lentils:80 bulgur:40 onion:20 olive_oil:10 | lentil balls | serving (4)
Yaprak sarma | rice:60 onion:20 olive_oil:15 lemon:5 | stuffed vine leaves | serving (6)
Börek, spinach and feta | phyllo:60 spinach:60 feta:40 egg:15 | ispanakli borek | slice
Sigara böreği | phyllo:40 feta:40 oil:15 | cheese cigars | serving (3)
Kumpir | potato_baked:300 butter:15 cheddar:30 corn_canned:20 olives:10 | stuffed baked potato | potato
Balık ekmek | fish:120 baguette:80 onion:15 lettuce:15 | fish sandwich istanbul | sandwich
Tantuni | beef:100 flour_tortilla:60 tomato:30 onion:15 | mersin tantuni | wrap
Midye dolma | mussels:80 rice:40 onion:10 olive_oil:8 | stuffed mussels | serving (6)
Ezogelin çorbası | red_lentils:60 bulgur:20 tomato_paste:10 mint:2 water:250 | ezogelin soup | bowl
Tarhana çorbası | flour:30 yogurt:30 tomato_paste:10 water:250 | tarhana soup | bowl
Künefe | phyllo:40 mozzarella:40 sugar:25 butter:15 pistachio:5 | kunefe | portion
Baklava | phyllo:40 walnuts:25 butter:15 sugar:20 | turkish baklava | serving (2)
Lokum | sugar:25 cornstarch:8 | turkish delight | serving (3)
Aşure | bulgur:30 chickpeas:20 kidney:20 dried_fruit_alt:0 apricot_dried:15 raisins:10 sugar:20 | noah's pudding | bowl
Turkish tea with simit | black_tea:200 sugar:8 flour:80 sesame:8 | cay and simit | serving
`);
X('Iran', 'Iranian', AS, `
Ghormeh sabzi with rice | lamb:100 kidney:60 spinach:80 parsley:20 lemon:8 rice:180 | herb stew | plate
Fesenjan | chicken_thigh:150 walnuts:40 pomegranate_juice:60 rice:150 | pomegranate walnut stew | plate
Gheimeh | lamb:100 split_peas:60 tomato_paste:15 fries:40 rice:150 | split pea stew | plate
Chelo kabab koobideh | beef_mince:150 rice:200 tomato:60 butter:10 | koobideh rice | plate
Joojeh kabab | chicken_breast:150 saffron:0.1 lemon:5 rice:200 | saffron chicken kebab | plate
Baghali polo ba mahicheh | rice:180 fava:60 dill:5 lamb:120 | dill rice with lamb shank | plate
Tahchin | rice:180 chicken_meat:80 yogurt:60 egg:25 saffron:0.1 | saffron rice cake | slice
Kashk bademjan, vegan | eggplant:200 onion:30 walnuts:10 oil:15 mint:2 | eggplant dip vegan | portion
Mirza ghasemi | eggplant:200 tomato:60 egg:50 garlic:5 oil:12 | smoky eggplant eggs | portion
Ash-e jo | barley:60 kidney:30 chickpeas:30 spinach:40 water:250 | barley soup | bowl
Dizi | lamb:100 chickpeas:50 kidney:30 potato:60 tomato:40 water:200 | abgoosht | bowl
Kuku sibzamini | potato:150 egg:60 oil:12 | potato kuku | slice
Sholeh zard (saffron pudding) | rice:50 sugar:30 saffron:0.1 water:150 | persian rice pudding | bowl
Faloodeh | rice_noodles:40 sugar:25 lemon:10 water:100 | persian sorbet | cup
Doogh | yogurt:150 water:150 mint:2 salt:1 | persian yogurt drink | glass
`);
X('Lebanon', 'Lebanese', AS, `
Kibbeh bil sanieh | bulgur:60 beef_mince:80 onion:20 pine_nuts:8 olive_oil:10 | baked kibbeh | slice
Shish tawook | chicken_breast:150 yogurt:20 garlic:4 lemon:5 | chicken shish lebanese | serving
Kafta bil sanieh | beef_mince:120 potato:100 tomato:60 | kafta tray bake | portion
Batata harra | potato:200 olive_oil:15 garlic:4 coriander:5 chili:2 | spicy potatoes | portion
Fattoush | lettuce:60 tomato:50 cucumber:50 pita:30 olive_oil:12 lemon:8 | fattoush salad | bowl
Tabbouleh | parsley:60 bulgur:30 tomato:60 olive_oil:15 lemon:10 | tabouleh | bowl
Loubieh bi zeit | green_beans:200 tomato:60 olive_oil:15 | green beans in oil | portion
Moussaka (Lebanese, vegan) | eggplant:150 chickpeas:60 tomato:80 olive_oil:15 | maghmour | portion
Fatayer bi jibneh | flour:60 feta:40 | cheese fatayer | serving (2)
Riz a djej | rice:180 chicken_meat:100 beef_mince:30 almonds:10 | rice with chicken lebanese | plate
Mloukhieh (Lebanese) | spinach:150 chicken_meat:80 rice:150 | lebanese molokhia | plate
Knefeh bi jibn | semolina:40 mozzarella:40 sugar:25 butter:12 | lebanese knefe | portion
Maamoul with walnuts | semolina:40 butter:15 walnuts:20 sugar:8 | walnut maamoul | serving (2)
Jallab | molasses:30 raisins:10 water:250 | jallab drink | glass
`);
X('Israel', 'Israeli', AS, `
Shakshuka with feta | egg:100 tomato:120 red_pepper:40 feta:30 olive_oil:10 | israeli shakshuka | plate
Hummus with ful | chickpeas:120 tahini:20 fava:60 olive_oil:10 | hummus ful | bowl
Falafel in pita | chickpeas:100 oil:15 pita:70 tahini:15 tomato:20 cucumber:20 | falafel pita | sandwich
Sabich with amba | pita:70 eggplant:80 egg_boiled:50 tahini:15 mango:15 | sabich amba | sandwich
Schnitzel in pita | chicken_breast:120 breadcrumbs:20 oil:15 pita:70 | schnitzel pita | sandwich
Jerusalem mixed grill | chicken_meat:80 liver:40 onion:30 pita:70 | meorav yerushalmi | sandwich
Shawarma laffa | chicken_thigh:120 flour_tortilla:80 tahini:15 tomato:20 | laffa shawarma | wrap
Israeli couscous salad | pasta:120 cucumber:40 tomato:40 parsley:10 olive_oil:10 | ptitim salad | bowl
Matzo ball soup | flour:30 egg:20 chicken_meat:50 carrots:30 stock:250 | kneidlach soup | bowl
Cholent | beef:80 potato:80 kidney:50 barley:30 water:150 | hamin | bowl
Challah with butter | flour:60 egg:10 sugar:6 oil:5 butter:8 | challah | slice (2)
Sufganiyot | flour:50 sugar:10 oil:15 jam:20 | hanukkah doughnut | doughnut
Latkes with apple sauce | potato:150 egg:20 flour:10 oil:20 apple:60 | potato latkes | serving (3)
Babka, chocolate | flour:40 butter:15 sugar:15 dark_choc:20 | chocolate babka | slice
`);
X('Syria', 'Syrian', AS, `
Kibbeh halabieh | bulgur:60 beef_mince:70 oil:15 | aleppo kibbeh | serving (3)
Shish barak | flour:50 beef_mince:40 yogurt:120 | dumplings in yogurt | bowl
Fattet makdous | eggplant:150 beef_mince:50 yogurt:80 pita:30 | eggplant fatteh | bowl
Yalanji | rice:70 tomato:40 parsley:10 olive_oil:15 | vegan stuffed vine leaves | serving (6)
Mujaddara (Syrian) | lentils:150 bulgur:60 onion:50 olive_oil:15 | syrian mujaddara | plate
Mutabbal shawandar | beets:150 tahini:20 yogurt:30 | beetroot dip | portion
Halawet el jibn | semolina:30 mozzarella:30 cream:30 sugar:20 | cheese rolls dessert | serving (2)
`);
X('Jordan', 'Jordanian', AS, `
Mansaf | lamb:150 rice:200 yogurt:120 almonds:10 bread:30 | jordanian mansaf | plate
Maqluba with eggplant | rice:180 chicken_thigh:100 eggplant:100 oil:15 | jordanian maqluba | plate
Zarb | lamb:100 chicken_thigh:80 potato:80 carrots:40 | bedouin underground bbq | plate
Musakhan rolls | chicken_meat:80 onion:40 olive_oil:15 flour_tortilla:50 | musakhan wraps | serving (3)
Galayet bandora with bread | tomato:200 olive_oil:15 onion:20 pita:60 | tomato pan with bread | plate
Kunafa nabulsiyeh | phyllo:40 mozzarella:40 sugar:25 butter:15 | nabulsi kunafa | portion
`);
X('Saudi Arabia', 'Saudi', AS, `
Kabsa with chicken | rice:220 chicken_thigh:140 tomato:40 onion:30 raisins:10 almonds:8 oil:12 | chicken kabsa | plate
Kabsa with lamb | rice:220 lamb:130 tomato:40 onion:30 oil:12 | lamb kabsa | plate
Mandi | rice:220 chicken_thigh:150 oil:10 | yemeni-style mandi saudi | plate
Mathbi | lamb:150 rice:180 | stone grilled meat | plate
Saleeg with chicken | rice:200 chicken_meat:100 milk:120 butter:10 | hejazi saleeg | plate
Harees (Saudi) | bulgur:100 lamb:80 butter:10 water:150 | saudi harees | bowl
Margoog | flour:60 lamb:60 zucchini:40 tomato:40 water:200 | najdi dumpling stew | bowl
Sambusa (Saudi) | flour:40 beef_mince:40 oil:15 | ramadan sambusa | serving (2)
Kleija | flour:50 dates:20 butter:15 sp_cardamom:0.5 | qassim date cookie | serving (2)
`);
X('United Arab Emirates', 'Emirati', AS, `
Harees (Emirati) | bulgur:100 chicken_meat:80 ghee:10 water:150 | emirati harees | bowl
Thareed (Emirati) | bread:60 lamb:80 zucchini:40 potato:40 water:200 | emirati thareed | bowl
Madrooba | rice:100 salt_cod:40 butter:10 water:150 | salted fish porridge | bowl
Machboos samak | rice:200 fish:120 tomato:40 onion:30 oil:12 | fish machboos | plate
Saloona | chicken_thigh:120 potato:50 tomato:40 zucchini:40 | emirati stew | bowl
`);
X('Qatar', 'Qatari', AS, `
Machboos (Qatari) | rice:200 chicken_thigh:120 tomato:40 onion:30 | qatari machboos | plate
Murabyan (Qatari) | rice:200 shrimp:100 onion:30 | qatari shrimp rice | plate
Balaleet (Qatari) | pasta:100 sugar:20 egg:50 butter:10 saffron:0.1 | qatari balaleet | plate
`);
X('Kuwait', 'Kuwaiti', AS, `
Machboos laham | rice:200 lamb:130 tomato:40 onion:30 | kuwaiti lamb machboos | plate
Mutabbaq samak | fish:150 rice:180 onion:30 | kuwaiti fish rice | plate
Jireesh (Kuwaiti) | bulgur:80 chicken_meat:60 yogurt:40 | kuwaiti jireesh | bowl
`);
X('Bahrain', 'Bahraini', AS, `
Machboos (Bahraini) | rice:200 chicken_thigh:120 tomato:40 | bahraini machboos | plate
Muhammar with fish | rice:200 dates:20 fish:120 | sweet rice with fish | plate
Gers ogaily (Bahraini) | flour:35 sugar:20 egg:20 sp_cardamom:0.5 | bahraini cake | slice
`);
X('Oman', 'Omani', AS, `
Shuwa with rice | lamb:160 rice:180 garlic:3 | omani shuwa rice | plate
Majboos (Omani) | rice:200 chicken_thigh:120 tomato:40 | omani majboos | plate
Mishkak | beef:150 garlic:3 | omani skewers | serving (3)
Harees (Omani) | bulgur:100 chicken_meat:80 ghee:10 | omani harees | bowl
`);
X('Yemen', 'Yemeni', AS, `
Mandi (Yemeni) | rice:220 lamb:150 oil:10 | yemeni mandi | plate
Haneeth | lamb:180 rice:150 | slow roast lamb | plate
Zurbian | rice:200 lamb:120 potato:60 yogurt:30 | yemeni biryani | plate
Fattah (Yemeni) | flour:80 honey:20 butter:15 | yemeni fatta sweet | bowl
Lahoh with honey | flour:70 honey:15 | yemeni pancake | serving (2)
`);
X('Iraq', 'Iraqi', AS, `
Dolma (Iraqi) | rice:80 onion:30 tomato:40 lamb_mince:40 | iraqi dolma | serving (6)
Quzi | lamb:150 rice:180 almonds:10 raisins:10 | iraqi quzi | plate
Tepsi baytinjan | eggplant:150 beef_mince:60 tomato:60 potato:60 | eggplant casserole | portion
Kubba halab | rice:80 beef_mince:50 oil:15 | rice kubba | serving (2)
Klecha | flour:40 butter:15 dates:20 | iraqi date cookies | serving (2)
`);
X('Afghanistan', 'Afghan', AS, `
Kabuli pulao | rice:200 lamb:100 carrots:40 raisins:15 almonds:8 oil:12 | qabili palau | plate
Mantu | flour:60 beef_mince:50 onion:15 yogurt:60 lentils:20 | afghan mantu | serving (5)
Ashak | flour:60 spring_onion:40 yogurt:60 beef_mince:30 | leek dumplings | serving (6)
Aushak, vegetarian | flour:60 spring_onion:40 yogurt:60 split_peas:20 | vegetarian aushak | serving (6)
Qorma-e-sabzi | spinach:150 lamb:80 oil:12 | afghan spinach stew | bowl
Kofta chalaw | beef_mince:120 tomato:60 rice:180 | meatballs and rice | plate
Chapli kebab (Afghan) | beef_mince:150 onion:20 oil:15 | afghan chapli | serving (2)
Sheer yakh | milk:150 sugar:20 pistachio:5 | afghan ice cream | scoop (2)
`);
X('Uzbekistan', 'Uzbek', AS, `
Plov (Tashkent) | rice:180 lamb:90 carrots:70 chickpeas:30 oil:20 | tashkent osh | plate
Manti (Uzbek) | flour:60 lamb_mince:60 onion:30 | uzbek manti | serving (4)
Chuchvara | flour:50 beef_mince:40 stock:200 | uzbek dumplings soup | bowl
Mastava | rice:50 lamb:60 potato:50 carrots:30 tomato:30 water:250 | rice soup uzbek | bowl
Dimlama | lamb:100 potato:80 cabbage:60 carrots:40 red_pepper:30 | layered stew | bowl
Naryn | egg_noodles:120 lamb:80 onion:20 | naryn | plate
Uzbek salad (achik-chuchuk) | tomato:120 onion:30 cucumber:40 | tomato onion salad | portion
`);
X('Kazakhstan', 'Kazakh', AS, `
Beshbarmak (beef) | egg_noodles:150 beef:120 onion:30 stock:100 | five fingers | plate
Kuyrdak (beef) | beef:120 liver:40 potato:80 onion:20 oil:10 | kazakh fry | plate
Manti (Kazakh) | flour:60 lamb_mince:60 pumpkin:20 onion:20 | kazakh manti | serving (4)
Samsa (Kazakh) | flour:60 lamb_mince:50 onion:20 butter:10 | kazakh samsa | serving (2)
Kurt | yogurt:60 | dried yogurt balls | serving
`);
X('Kyrgyzstan', 'Kyrgyz', AS, `
Beshbarmak (Kyrgyz) | egg_noodles:150 lamb:120 onion:30 | kyrgyz beshbarmak | plate
Oromo | flour:60 lamb_mince:50 pumpkin:40 onion:20 | steamed roll | slice (2)
Plov (Kyrgyz) | rice:180 lamb:90 carrots:70 oil:18 | kyrgyz plov | plate
Shorpo | lamb:100 potato:80 carrots:30 water:250 | kyrgyz soup | bowl
`);
X('Tajikistan', 'Tajik', AS, `
Oshi plov (Tajik) | rice:180 lamb:90 carrots:70 chickpeas:30 oil:18 | tajik osh | plate
Qurutob with lamb | flour_tortilla:70 yogurt:100 lamb:60 tomato:40 onion:20 | qurutob gosht | plate
Shirchoy | black_tea:150 milk:100 butter:10 salt:1 | tajik milk tea | cup
`);
X('Turkmenistan', 'Turkmen', AS, `
Palaw (Turkmen) | rice:180 lamb:90 carrots:70 oil:18 | turkmen palaw | plate
Gutap with pumpkin | flour:60 pumpkin:80 onion:20 oil:10 | pumpkin gutap | serving (2)
Gutap with meat | flour:60 lamb_mince:50 onion:20 oil:10 | meat gutap | serving (2)
`);
X('Mongolia', 'Mongolian', AS, `
Buuz | flour:60 lamb_mince:60 onion:20 | mongolian dumplings | serving (5)
Khorkhog | lamb:180 potato:80 carrots:40 | mongolian hot stone lamb | plate
Guriltai shul | egg_noodles:100 lamb:60 carrots:20 water:250 | noodle soup mongolia | bowl
Bansh with tea | flour:50 lamb_mince:40 milk:120 green_tea:100 | dumplings in milk tea | bowl
`);
X('Myanmar', 'Burmese', AS, `
Mohinga with fish | rice_noodles:150 fish:80 chickpea_flour:15 lemongrass:5 water:300 | mohinga | bowl
Ohn no khao swe | egg_noodles:150 chicken_meat:70 coconut_milk:100 chickpea_flour:10 | coconut chicken noodles | bowl
Nan gyi thoke | rice_noodles:150 chicken_meat:50 chickpea_flour:15 egg_boiled:25 | thick noodle salad | plate
Burmese pork curry | pork_belly:150 ginger:5 onion:30 oil:15 | wet thar hin | portion
Burmese fish curry | fish:150 tomato:40 onion:30 turmeric:1 oil:15 | nga hin | portion
Shan tofu with noodles | chickpea_flour:60 rice_noodles:120 peanuts:10 | shan tofu noodles | bowl
Shwe yin aye | coconut_milk:100 sticky_rice:30 tapioca:15 sugar:15 bread:20 | golden heart cooler | bowl
`);
X('Cambodia', 'Cambodian', AS, `
Fish amok | fish:160 coconut_milk:80 curry:5 egg:20 | amok trey | portion
Lok lak | beef:150 onion:30 lime:5 rice:150 egg_fried:50 | cambodian lok lak | plate
Samlor korko | pumpkin:60 green_beans:40 eggplant:40 pork_shoulder:50 rice:20 water:250 | stirring soup | bowl
Kuy teav (vegetarian) | rice_noodles:180 tofu:60 bean_sprouts:30 water:300 | vegetarian kuy teav | bowl
Num banh chok with fish curry | rice_noodles:180 fish:60 coconut_milk:50 lemongrass:5 | khmer noodles fish | bowl
Bai cha | rice:220 sausage:40 egg:30 soy:10 oil:12 | cambodian fried rice | plate
Num ansom | sticky_rice:120 kidney:20 banana:40 coconut_milk:20 | khmer sticky rice cake | parcel
`);
X('Laos', 'Lao', AS, `
Larb (Lao) | chicken_mince:130 lime:10 fish_sauce:8 rice:15 mint:3 | lao larb | portion
Larb tofu | tofu:150 lime:10 soy:8 rice:15 mint:3 | vegan larb | portion
Khao poon | rice_noodles:150 chicken_meat:60 coconut_milk:80 curry:5 | lao noodle curry | bowl
Sai oua (Lao) | pork_mince:100 lemongrass:5 | lao sausage | portion
Mok kai | chicken_meat:120 lemongrass:5 egg:15 | steamed chicken lao | portion
Khao jee with eggs | sticky_rice:120 egg:50 | grilled sticky rice | serving (2)
`);
X('Taiwan', 'Taiwanese', AS, `
Gua bao | flour:60 pork_belly:60 peanuts:10 sugar:5 | taiwanese pork bun | serving (2)
Mee sua with pork | rice_noodles:150 pork_shoulder:40 stock:250 | mee sua | bowl
Danzai noodles | egg_noodles:150 pork_mince:40 shrimp:20 stock:250 | tainan noodles | bowl
Three cup tofu | tofu:180 soy:10 sesame_oil:10 basil:5 | san bei tofu | plate
Taiwanese popcorn chicken | chicken_thigh:150 cornstarch:20 oil:15 basil:3 | yan su ji | serving
Scallion pancake with egg (Taiwanese) | flour:60 egg:50 oil:12 spring_onion:10 | dan bing | piece
Shaved ice with mango | mango:150 condensed:25 sugar:10 | mango shaved ice | bowl
Aiyu jelly | gelatine:3 lemon:10 sugar:20 water:200 | aiyu | cup
`);
X('Hong Kong', 'Hong Kong', TE, `
Pineapple bun with butter (HK) | flour:60 sugar:15 butter:20 egg:10 | bo lo yau hk | bun
Wonton noodles (HK) | egg_noodles:120 shrimp:50 pork_mince:30 stock:300 | wanton mein | bowl
Baked pork chop rice | rice:200 pork_loin:120 tomato:60 cheddar:20 | hk baked rice | plate
Satay beef noodles | rice_noodles:150 beef:60 peanut_butter:15 stock:200 | satay ngau yuk mein | bowl
Macaroni with ham and egg | pasta:100 ham_slice:30 egg_fried:50 stock:250 | hk breakfast macaroni | bowl
Mango pomelo sago | mango:100 tapioca:20 coconut_milk:40 orange:30 | yeung chi kam lo | bowl
`);
X('Macau', 'Macanese', TE, `
Galinha à portuguesa | chicken_thigh:150 coconut_milk:60 curry:4 potato:60 | portuguese chicken macau | plate
African chicken (Macanese) | chicken_leg:200 peanut_butter:20 chili:3 | galinha africana | portion
Portuguese egg tart (Macau) | puff_pastry:30 milk:40 egg:15 sugar:12 | macau egg tart | tart
Almond cookies (Macau) | flour:20 almonds:10 sugar:10 lard:6 | macau almond cookies | serving (3)
`);
X('Brunei', 'Bruneian', AS, `
Ambuyat with dips | tapioca:80 water:200 fish:40 chili:3 | brunei ambuyat set | plate
Nasi lemak (Brunei) | rice:180 coconut_milk:40 egg_boiled:50 peanuts:15 | brunei nasi lemak | plate
Beef rendang (Brunei) | beef:130 coconut_milk:60 | brunei rendang | portion
`);
X('Timor-Leste', 'Timorese', AS, `
Batar da'an with rice | corn:100 pumpkin:80 kidney:50 rice:120 | timor corn stew rice | plate
Timorese grilled fish | fish:170 lime:8 chili:2 | ikan sabuko | portion
`);
X('North Korea', 'North Korean', AS, `
Pyongyang raengmyon with egg | soba:180 egg_boiled:50 beef:30 cucumber:30 stock:250 | cold noodles egg | bowl
Injo gogi bap (tofu rice) | tofu:100 rice:180 soy:10 chili_powder:3 | tofu skin rice | plate
Kimchi (North Korean white kimchi) | cabbage:150 radish:30 salt:2 | baek kimchi | portion
`);
X('Georgia', 'Georgian', AS, `
Khinkali, beef and pork | flour:70 beef_mince:40 pork_mince:30 onion:10 | georgian dumplings | serving (4)
Khinkali, mushroom | flour:70 mushrooms:80 onion:15 butter:5 | mushroom khinkali | serving (4)
Chkmeruli | chicken_meat:150 milk:80 garlic:8 butter:10 | garlic milk chicken | portion
Mtsvadi | pork_shoulder:180 onion:30 | georgian skewers | serving
Kharcho | beef:100 rice:30 walnuts:20 tomato_paste:15 water:250 | beef walnut soup | bowl
Ajapsandali | eggplant:100 red_pepper:60 tomato:80 potato:50 oil:15 | georgian ratatouille | portion
Satsivi | chicken_meat:120 walnuts:40 garlic:4 | chicken in walnut sauce | portion
`);
X('Armenia', 'Armenian', AS, `
Khorovats | pork_shoulder:180 onion:30 | armenian barbecue | serving
Dolma (Armenian) | rice:50 beef_mince:60 onion:20 | grape leaf dolma armenia | serving (6)
Harissa (Armenian wheat stew) | bulgur:80 chicken_meat:80 butter:10 | armenian harissa | bowl
Spas | yogurt:200 barley:20 egg:15 | yogurt soup | bowl
Ishkhan-style trout | trout:180 butter:10 | grilled trout armenia | portion
`);
X('Azerbaijan', 'Azerbaijani', AS, `
Dushbara with vinegar | flour:40 lamb_mince:40 stock:250 vinegar:5 | azeri dumpling soup | bowl
Lyulya kebab | lamb_mince:150 onion:20 | lula kebab | serving (2)
Piti | lamb:120 chickpeas:40 potato:50 water:250 | sheki piti | pot
Dolma (Azerbaijani) | rice:50 lamb_mince:60 onion:20 | azeri dolma | serving (6)
Shekerbura (Azerbaijani) | flour:30 butter:12 walnuts:15 sugar:15 | novruz pastry | piece
`);
X('Cyprus', 'Cypriot', EUR, `
Souvla | pork_shoulder:180 | cypriot souvla | portion
Sheftalia | pork_mince:120 onion:20 parsley:5 | cypriot sausage | serving (2)
Afelia | pork_shoulder:150 coriander_seed:2 | cypriot pork | portion
Makaronia tou fournou | pasta:150 beef_mince:70 milk:80 halloumi:20 | cypriot pastitsio | portion
`);
X('Palestine', 'Palestinian', AS, `
Maqluba (Palestinian) | rice:180 chicken_thigh:100 cauliflower:80 eggplant:60 oil:15 | palestinian maqluba | plate
Mussakhan platter | chicken_leg:180 onion:60 olive_oil:20 flour:70 | musakhan taboon | plate
Fattet hummus (Palestinian) | chickpeas:150 pita:40 yogurt:60 tahini:15 | palestinian fatteh | bowl
Knafeh (Nablus) | phyllo:40 mozzarella:40 sugar:25 butter:15 | nablus knafeh | portion
`);
X('Maldives', 'Maldivian', AS, `
Mas riha | tuna_steak:120 coconut_milk:80 curry:4 rice:150 | maldivian fish curry | plate
Bambukeylu hiti | breadfruit:150 coconut_milk:60 curry:3 | breadfruit curry | bowl
Fihunu mas | fish:170 chili:3 | grilled fish maldives | portion
`);
X('Bhutan', 'Bhutanese', AS, `
Kewa datshi with red rice | potato:150 cheddar:40 brown_rice:150 | kewa datshi rice | plate
Phaksha paa | pork_belly:120 chili:10 radish:60 | pork with chilies | portion
Jasha maru | chicken_meat:120 tomato:40 ginger:5 | bhutanese chicken | bowl
`);

Object.assign(K, { plum: 'Plums, raw', swede: 'Swede, flesh only, boiled in unsalted water', rhubarb: 'Rhubarb', artichoke: 'Artichokes, (globe or french), cooked, boiled, drained, without salt', puffed_rice: 'Cereals ready-to-eat, rice, puffed, fortified', turnip: 'Turnip, cooked' });
// ======================= ROUND 4: EUROPE AND OCEANIA =======================
X('Italy', 'Italian', EUR, `
Spaghetti alla carbonara | pasta:200 egg:50 bacon:30 parmesan:20 | carbonara roman | plate
Bucatini all'amatriciana | pasta:200 bacon:30 tomato_canned:100 parmesan:15 | amatriciana | plate
Pasta alla gricia | pasta:200 bacon:35 parmesan:20 | gricia | plate
Spaghetti alle vongole | pasta:200 clams:100 olive_oil:15 garlic:4 | clam spaghetti | plate
Linguine allo scoglio | pasta:200 shrimp:40 mussels:40 clams:40 tomato:60 olive_oil:12 | seafood linguine | plate
Pasta alla norma | pasta:200 eggplant:100 tomato_canned:100 ricotta:30 olive_oil:15 | norma | plate
Pasta e ceci | pasta:80 chickpeas:120 tomato:40 olive_oil:10 water:150 | pasta with chickpeas | bowl
Orecchiette con cime di rapa | pasta:200 broccoli:120 olive_oil:15 garlic:4 | orecchiette broccoli rabe | plate
Trofie al pesto | pasta:200 pesto:30 potato:40 green_beans:40 | ligurian pesto pasta | plate
Pappardelle al ragù di manzo | pasta:200 beef:80 tomato_canned:80 | pappardelle ragu | plate
Tagliatelle al ragù | pasta:200 beef_mince:70 pork_mince:30 tomato_canned:60 milk:20 | bolognese ragu | plate
Tortellini in brodo | pasta:100 pork_mince:30 parmesan:10 stock:300 | tortellini soup | bowl
Lasagne verdi | pasta:120 spinach:40 beef_mince:70 milk:60 butter:8 parmesan:15 | green lasagne | portion
Ravioli di ricotta e spinaci | pasta:150 ricotta:50 spinach:40 butter:10 | spinach ricotta ravioli | plate
Gnocchi alla sorrentina | gnocchi:200 tomato_canned:100 mozzarella:40 | sorrento gnocchi | portion
Risotto alla milanese | rice_short:180 butter:15 parmesan:20 saffron:0.1 stock:150 | saffron risotto | plate
Risotto ai funghi | rice_short:180 mushrooms:80 butter:12 parmesan:15 stock:150 | mushroom risotto | plate
Risotto agli asparagi | rice_short:180 asparagus:80 butter:12 parmesan:15 | asparagus risotto | plate
Risotto alla pescatora | rice_short:180 shrimp:40 squid:40 mussels:40 olive_oil:10 | seafood risotto | plate
Ossobuco | veal:180 tomato:40 carrots:30 onion:20 | ossobuco | portion
Pollo alla diavola | chicken_leg:200 olive_oil:10 chili:2 | devil chicken | portion
Saltimbocca di pollo | chicken_breast:140 ham_slice:20 butter:10 | chicken saltimbocca | portion
Vitello tonnato | veal:120 tuna:30 mayo:20 capers:3 | veal tuna sauce | plate
Polpette al sugo | beef_mince:120 breadcrumbs:15 egg:15 parmesan:10 tomato_canned:100 | meatballs in sauce | portion
Involtini di melanzane | eggplant:150 ricotta:50 tomato_canned:80 mozzarella:20 | eggplant rolls | portion
Caponata | eggplant:150 celery:30 tomato:50 olives:15 capers:5 olive_oil:15 vinegar:5 | sicilian caponata | portion
Parmigiana di zucchine | zucchini:200 tomato_canned:80 mozzarella:40 parmesan:15 | zucchini parmigiana | portion
Peperonata | red_pepper:200 tomato:50 onion:30 olive_oil:15 | peperonata | portion
Ribollita | kidney:100 kale:80 bread:40 carrots:30 tomato:40 olive_oil:12 water:200 | tuscan bread soup | bowl
Pappa al pomodoro | tomato_canned:200 bread:50 olive_oil:15 basil:3 | tomato bread soup | bowl
Minestrone alla genovese | pasta:30 kidney:40 zucchini:40 potato:40 green_beans:30 pesto:10 water:200 | genoese minestrone | bowl
Farinata | chickpea_flour:60 olive_oil:15 water:90 | ligurian chickpea pancake | slice
Focaccia di Recco | flour:60 olive_oil:12 mozzarella:40 | cheese focaccia | slice
Piadina romagnola | flour:70 olive_oil:8 ham_slice:30 mozzarella:30 arugula:10 | piadina | piece
Panzerotti | flour:60 mozzarella:40 tomato_canned:30 oil:15 | fried calzone | piece
Calzone | flour:90 mozzarella:50 ham_slice:30 ricotta:20 | calzone | piece
Pizza marinara | flour:80 tomato_canned:60 olive_oil:8 garlic:3 | marinara pizza | slice (2)
Pizza quattro formaggi | flour:80 mozzarella:30 gouda:15 blue_cheese:15 parmesan:10 | four cheese pizza | slice (2)
Pizza capricciosa | flour:80 tomato_canned:40 mozzarella:40 ham_slice:20 mushrooms:20 olives:10 | capricciosa | slice (2)
Pizza al taglio, potato | flour:80 potato:60 olive_oil:10 rosemary:1 | roman potato pizza | slice
Supplì al telefono | rice_short:100 tomato_canned:30 mozzarella:20 breadcrumbs:15 oil:15 | roman suppli | serving (2)
Cotoletta alla milanese | veal:150 breadcrumbs:20 egg:15 butter:15 | milanese cutlet | portion
Fritto misto di mare | squid:60 shrimp:60 fish:50 flour:20 oil:20 | fried seafood | plate
Baccalà mantecato | salt_cod:100 olive_oil:20 baguette:40 | venetian cod spread | serving
Sarde in saor | sardine:100 onion:50 vinegar:10 raisins:8 | sweet sour sardines | portion
Polenta e funghi | cornmeal:80 water:200 mushrooms:80 butter:10 | polenta with mushrooms | plate
Frico | potato:100 gouda:60 | friulian cheese crisp | piece
Canederli | bread:70 ham:20 egg:20 milk:30 stock:200 | knodel soup | bowl
Arrosticini | lamb:150 | abruzzo lamb skewers | serving (8)
Tiramisù alle fragole (alcohol-free) | sponge:40 strawberries:60 cream_cheese:40 cream:30 sugar:12 | strawberry tiramisu | portion
Sfogliatella | phyllo:40 ricotta:30 semolina:10 sugar:10 | neapolitan sfogliatella | piece
Babà without rum | flour:30 egg:20 butter:10 sugar:20 water:30 | baba no rum | piece
Cassata | sponge:40 ricotta:50 sugar:20 dark_choc:10 | sicilian cassata | slice
Granita al limone | lemon:30 sugar:30 water:150 | lemon granita | cup
Granita di caffè con panna | coffee:150 sugar:20 whipped:20 | coffee granita | cup
Bomboloni | flour:50 sugar:10 oil:15 milk:30 egg:10 | italian custard doughnuts | doughnut
Torta della nonna | pie_crust:50 milk:50 egg:15 sugar:15 almonds:5 | grandma's cake | slice
Crostata di marmellata | pie_crust:60 jam:40 | jam tart italy | slice
Zabaione-style custard (alcohol-free) | egg:40 sugar:20 milk:30 | zabaglione no marsala | cup
`);
X('France', 'French', EUR, `
Coq au vin (alcohol-free, in stock) | chicken_leg:200 bacon:20 mushrooms:50 onion:30 stock:150 | chicken in stock burgundy style | portion
Bœuf bourguignon (alcohol-free) | beef:150 bacon:20 mushrooms:50 carrots:40 stock:150 | beef stew burgundy style | portion
Blanquette de veau | veal:150 carrots:40 mushrooms:40 cream:40 rice:120 | veal blanquette | plate
Pot-au-feu | beef:150 carrots:60 leeks:50 potato:80 water:200 | french boiled beef | bowl
Cassoulet | kidney:150 sausage:60 duck_meat:50 pork_belly:30 | cassoulet | bowl
Confit de canard with potatoes | duck_meat:150 potato:150 oil:10 | duck confit | plate
Magret de canard | duck_meat:180 | duck breast | portion
Poulet basquaise | chicken_thigh:160 red_pepper:80 tomato:60 onion:30 olive_oil:10 | basque chicken | portion
Hachis parmentier de canard | duck_meat:100 mash:200 | duck shepherds pie | portion
Moules marinières (alcohol-free) | mussels:200 butter:10 onion:20 cream:20 | mussels marinieres | bowl
Moules frites | mussels:200 butter:10 fries:150 | mussels and fries | plate
Bouillabaisse | fish:120 shrimp:40 mussels:40 tomato:60 potato:60 saffron:0.1 water:200 | marseille fish soup | bowl
Brandade de morue | salt_cod:100 potato:100 olive_oil:20 milk:20 | cod brandade | portion
Sole meunière | fish:180 butter:20 flour:10 lemon:5 | sole meuniere | portion
Steak frites with béarnaise | beef_sirloin:200 fries:150 butter:20 egg:10 | steak frites bearnaise | plate
Steak au poivre | beef_sirloin:200 cream:30 sp_pepper:2 | pepper steak | portion
Tartiflette | potato:200 bacon:30 cream:30 swiss:50 onion:20 | savoy tartiflette | portion
Aligot | potato:150 swiss:60 butter:15 cream:20 | cheesy mash aveyron | portion
Croziflette | pasta:150 bacon:30 cream:30 swiss:40 | savoy pasta bake | portion
Gratin de chou-fleur | cauliflower:200 milk:80 butter:10 flour:8 swiss:25 | cauliflower gratin | portion
Endives au jambon | celery:150 ham_slice:40 milk:80 swiss:20 | endives with ham | portion
Quiche aux poireaux | pie_crust:50 leeks:60 egg:40 cream:30 swiss:15 | leek quiche | slice
Quiche aux épinards et chèvre | pie_crust:50 spinach:60 egg:40 cream:30 goat_cheese:25 | spinach goat cheese quiche | slice
Salade lyonnaise | lettuce:80 bacon:25 egg_poached:50 bread:20 vinegar:5 | lyon salad | bowl
Salade de chèvre chaud | lettuce:80 goat_cheese:50 baguette:30 walnuts:10 honey:8 | warm goat cheese salad | bowl
Crêpe complète | flour:40 milk:60 egg:50 ham_slice:30 swiss:25 | buckwheat galette complete | crepe
Galette bretonne aux champignons | flour:40 milk:60 mushrooms:60 swiss:25 | mushroom galette | crepe
Pissaladière | flour:60 onion:100 olives:15 olive_oil:10 | nice onion tart | slice
Socca niçoise | chickpea_flour:60 olive_oil:15 water:90 | nice socca | portion
Soupe au pistou | kidney:60 green_beans:40 zucchini:50 potato:40 pasta:20 pesto:15 water:200 | provencal vegetable soup | bowl
Velouté de potiron | pumpkin:250 cream:30 onion:20 | pumpkin veloute | bowl
Lentilles du Puy salad | lentils:150 carrots:30 onion:15 mustard:5 olive_oil:10 | puy lentil salad | bowl
Œufs mayonnaise | egg_boiled:100 mayo:25 | eggs mayonnaise | serving (2)
Croque-monsieur végétarien | bread:70 swiss:40 tomato:40 milk:30 butter:8 | vegetarian croque | sandwich
Jambon-beurre | baguette:100 ham_slice:50 butter:15 | ham butter baguette | sandwich
Paris-Brest | flour:20 butter:15 egg:25 cream:30 hazelnut:15 sugar:10 | paris brest | piece
Éclair au chocolat | flour:20 butter:12 egg:20 milk:40 dark_choc:15 sugar:10 | chocolate eclair | eclair
Mille-feuille | puff_pastry:40 milk:50 egg:10 sugar:15 | napoleon pastry | piece
Far breton | flour:30 milk:100 egg:30 sugar:20 prunes:20 | breton prune flan | slice
Kouign-amann | flour:40 butter:25 sugar:20 | breton butter cake | piece
Canelé | flour:15 milk:60 egg:15 sugar:20 butter:5 | bordeaux caneles | serving (2)
Île flottante | milk:150 egg:40 sugar:25 | floating island | bowl
Tarte aux pommes normande | pie_crust:50 apple:80 cream:20 egg:10 sugar:12 | normandy apple tart | slice
Financiers | almonds:20 butter:15 sugar:15 egg_white:15 flour:8 | almond cakes | serving (2)
Macarons | almonds:20 sugar:25 egg_white:12 cream:10 | french macarons | serving (3)
Chocolat chaud à l'ancienne | milk:200 dark_choc:30 | french hot chocolate | cup
`);
X('Spain', 'Spanish', EUR, `
Paella valenciana | rice_short:180 chicken_thigh:80 green_beans:40 fava:30 olive_oil:15 saffron:0.1 | valencian paella | plate
Paella de marisco | rice_short:180 shrimp:50 mussels:40 squid:40 olive_oil:15 saffron:0.1 | seafood paella | plate
Paella de verduras | rice_short:180 red_pepper:40 green_beans:40 artichoke:40 tomato:40 olive_oil:15 | vegetable paella | plate
Arroz negro | rice_short:180 squid:100 olive_oil:15 | black rice | plate
Fideuà | pasta:180 shrimp:50 squid:40 olive_oil:15 | noodle paella | plate
Arroz al horno | rice_short:180 pork_belly:40 sausage:30 chickpeas:40 potato:40 | baked rice valencia | plate
Fabada asturiana | kidney:180 chorizo:30 pork_belly:30 | asturian bean stew | bowl
Cocido madrileño | chickpeas:120 beef:60 chicken_meat:40 chorizo:20 potato:60 cabbage:40 | madrid stew | plate
Pote gallego | kidney:120 potato:80 kale:60 pork_shoulder:40 | galician stew | bowl
Pulpo a la gallega | squid:150 potato:100 olive_oil:15 paprika:2 | galician octopus | plate
Empanada gallega | flour:80 tuna:60 red_pepper:30 onion:30 olive_oil:10 | galician pie | slice
Pimientos de Padrón | green_pepper:120 olive_oil:10 salt:1 | padron peppers | portion
Gambas al ajillo | shrimp:120 olive_oil:20 garlic:6 chili:2 | garlic prawns | portion
Calamares a la romana | squid:120 flour:20 oil:20 | fried calamari | portion
Bocadillo de calamares | baguette:100 squid:100 flour:15 oil:15 | calamari sandwich | sandwich
Boquerones en vinagre | sardine:100 vinegar:15 olive_oil:10 garlic:3 | marinated anchovies | portion
Albóndigas en salsa | beef_mince:120 breadcrumbs:10 tomato_canned:80 | spanish meatballs | portion
Pisto manchego | zucchini:100 red_pepper:60 tomato:100 egg_fried:50 olive_oil:15 | pisto with egg | plate
Huevos rotos | potato:150 oil:15 egg_fried:100 ham:30 | broken eggs | plate
Tortilla española con cebolla | potato:150 egg:80 onion:40 olive_oil:15 | spanish omelette onion | slice
Espinacas con garbanzos | spinach:150 chickpeas:120 olive_oil:12 cumin:1 | spinach chickpeas seville | bowl
Gazpacho andaluz | tomato:250 cucumber:50 red_pepper:30 olive_oil:15 bread:20 | gazpacho | bowl
Ajoblanco | almonds:40 bread:30 olive_oil:15 water:150 | white garlic soup | bowl
Escalivada | eggplant:120 red_pepper:120 onion:50 olive_oil:15 | roasted vegetables catalan | portion
Pan con tomate y jamón | baguette:70 tomato:50 olive_oil:10 ham:30 | catalan tomato bread ham | serving
Calçots with romesco | spring_onion:150 almonds:15 red_pepper:30 olive_oil:15 | calcotada | serving
Crema catalana (Spanish) | milk:120 egg:25 sugar:20 cornstarch:5 | catalan cream spain | ramekin
Pan de Cádiz-style marzipan | almonds:30 sugar:25 | spanish marzipan | serving
Tarta de Santiago | almonds:40 sugar:30 egg:30 | almond cake galicia | slice
Leche frita | milk:100 sugar:15 cornstarch:15 egg:10 oil:10 | fried milk | serving (2)
Natillas | milk:150 egg:20 sugar:20 cornstarch:5 | spanish custard | cup
Horchata de chufa-style drink | coconut_meat:25 sugar:20 water:250 | tiger nut horchata | glass
`);
X('Portugal', 'Portuguese', EUR, `
Francesinha | bread:80 ham_slice:30 sausage:40 beef:50 cheddar:40 tomato_paste:20 fries:120 | porto francesinha | plate
Cozido à portuguesa | beef:60 pork_shoulder:40 sausage:30 potato:60 cabbage:50 carrots:30 | portuguese boiled dinner | plate
Carne de porco à alentejana | pork_shoulder:130 clams:60 potato:80 oil:10 | pork with clams | plate
Bacalhau com natas | salt_cod:100 potato:100 cream:50 onion:20 | cod with cream | portion
Bacalhau à Gomes de Sá | salt_cod:100 potato:100 egg_boiled:30 olives:10 olive_oil:15 | gomes de sa cod | plate
Arroz de marisco | rice:150 shrimp:50 clams:40 mussels:40 tomato:40 water:150 | seafood rice portugal | bowl
Sardinhas assadas | sardine:150 bread:40 red_pepper:30 | grilled sardines | plate
Polvo à lagareiro | squid:150 potato:120 olive_oil:20 garlic:4 | octopus lagareiro | plate
Frango piri-piri | chicken_leg:200 chili:3 olive_oil:8 fries:120 | portuguese piri piri chicken | plate
Bitoque | beef_sirloin:150 egg_fried:50 fries:120 rice:80 | portuguese steak and egg | plate
Açorda alentejana | bread:80 egg_poached:50 olive_oil:15 garlic:4 water:200 | bread soup | bowl
Sopa da pedra | kidney:80 pork_belly:30 sausage:30 potato:60 water:200 | stone soup | bowl
Feijoada à transmontana | kidney:150 pork_belly:40 sausage:30 | northern bean stew | bowl
Prego no pão | roll:80 beef_sirloin:90 garlic:3 | portuguese steak roll | sandwich
Pastéis de bacalhau | salt_cod:40 potato:60 egg:10 oil:12 | cod cakes | serving (3)
Rissóis de camarão | flour:40 shrimp:30 milk:20 breadcrumbs:10 oil:12 | shrimp turnovers | serving (2)
Arroz doce | rice:50 milk:150 sugar:20 egg:10 sp_cinnamon:0.5 | portuguese rice pudding | bowl
Bolo de bolacha | shortbread:40 butter:15 sugar:15 coffee:15 | biscuit cake | slice
Pão de ló | flour:20 sugar:25 egg:40 | portuguese sponge | slice
Queijadas | cottage:40 sugar:20 egg:15 flour:10 | cheese tarts portugal | serving (2)
`);
X('Greece', 'Greek', EUR, `
Moussaka (Greek) | eggplant:120 beef_mince:80 potato:50 milk:60 butter:10 flour:8 | greek moussaka | portion
Pastitsio | pasta:120 beef_mince:70 milk:60 butter:10 parmesan:15 | greek pasta bake | portion
Souvlaki pita, pork | pork_shoulder:100 pita:70 tomato:20 onion:10 yogurt:20 | pork souvlaki wrap | wrap
Souvlaki pita, chicken | chicken_breast:100 pita:70 tomato:20 yogurt:20 | chicken souvlaki wrap | wrap
Gyros plate | pork_shoulder:120 pita:60 fries:80 yogurt:40 tomato:30 | gyros merida | plate
Kleftiko | lamb:180 potato:100 lemon:8 olive_oil:10 | slow lamb kleftiko | portion
Stifado | beef:150 onion:80 tomato_paste:15 | greek beef stew onions | bowl
Giouvetsi | pasta:120 beef:100 tomato_canned:80 | orzo beef bake | portion
Youvarlakia | beef_mince:100 rice:30 egg:20 lemon:8 water:200 | meatball avgolemono soup | bowl
Avgolemono soup | chicken_meat:70 rice:30 egg:30 lemon:10 stock:250 | egg lemon soup | bowl
Fasolada | kidney:180 tomato:60 carrots:30 olive_oil:15 | greek bean soup | bowl
Revithada | chickpeas:200 onion:30 olive_oil:15 lemon:5 | sifnos chickpea stew | bowl
Fava santorinis | split_peas:150 olive_oil:15 onion:15 | santorini fava | portion
Dolmades | rice:60 onion:20 olive_oil:15 lemon:5 | stuffed vine leaves greek | serving (6)
Horiatiki | tomato:120 cucumber:80 feta:40 olives:15 onion:15 olive_oil:15 | greek village salad | bowl
Dakos | rye_bread:50 tomato:80 feta:30 olive_oil:12 | cretan dakos | piece
Saganaki | feta:80 flour:10 oil:12 | fried cheese | portion
Shrimp saganaki | shrimp:130 tomato:80 feta:30 olive_oil:12 | prawn saganaki | portion
Tzatziki with pita | yogurt:100 cucumber:40 garlic:3 olive_oil:5 pita:50 | tzatziki pita | serving
Melitzanosalata | eggplant:150 olive_oil:12 garlic:3 lemon:5 | greek eggplant dip | portion
Tiropita triangles | phyllo:40 feta:40 egg:10 butter:8 | cheese triangles | serving (3)
Bougatsa with cinnamon | phyllo:40 semolina:20 milk:80 sugar:15 sp_cinnamon:0.5 | thessaloniki bougatsa | piece
Ekmek kataifi | phyllo:30 sugar:20 milk:60 egg:15 cream:20 | ekmek | piece
Portokalopita | phyllo:30 egg:20 yogurt:30 oj:30 sugar:20 | orange phyllo cake | slice
Koulourakia | flour:30 butter:12 sugar:10 egg:8 | easter cookies | serving (3)
Melomakarona | flour:30 oil:10 honey:15 walnuts:8 oj:5 | honey cookies | serving (2)
Greek frappé | coffee:100 sugar:10 milk:40 | iced frappe | glass
`);
X('United Kingdom', 'British', EUR, `
Fish pie | cod:80 salmon:40 shrimp:30 milk:60 mash:180 | british fish pie | portion
Steak and kidney pie | puff_pastry:60 beef:100 liver:20 gravy:60 | steak kidney pie | slice
Chicken and mushroom pie | puff_pastry:60 chicken_meat:90 mushrooms:40 milk:40 | chicken mushroom pie | slice
Lancashire hotpot | lamb:120 potato:150 onion:40 | hotpot | portion
Scouse | beef:80 potato:120 carrots:50 onion:30 water:150 | liverpool scouse | bowl
Cornish pasty | flour:70 butter:20 beef:60 potato:50 swede:25 onion:15 | cornish pasty | pasty
Faggots with peas | liver:60 pork_mince:60 breadcrumbs:15 peas:80 gravy:50 | faggots and peas | plate
Stovies | potato:200 beef:50 onion:30 oil:8 | scottish stovies | bowl
Cullen skink | haddock:100 potato:100 milk:150 onion:20 | smoked haddock soup | bowl
Cock-a-leekie | chicken_meat:80 leeks:60 prunes:10 rice:20 water:250 | chicken leek soup | bowl
Scotch broth | lamb:60 barley:30 carrots:30 leeks:30 water:250 | scotch broth | bowl
Neeps and tatties | potato:150 swede:100 butter:10 | turnip and potatoes | portion
Haggis-style vegetarian haggis | oats:40 lentils:60 kidney:30 onion:20 mushrooms:20 | vegetarian haggis | portion
Cawl | lamb:80 potato:80 leeks:50 carrots:40 water:200 | welsh cawl | bowl
Glamorgan sausages | breadcrumbs:40 cheddar:30 leeks:20 egg:15 oil:10 | welsh vegetarian sausages | serving (2)
Bara brith | flour:40 raisins:25 brown_sugar:15 black_tea:20 egg:10 | welsh tea bread | slice
Welsh cakes | flour:30 butter:12 sugar:10 raisins:8 egg:5 | welsh cakes | serving (2)
Ulster fry | egg_fried:50 bacon:30 sausage:50 potato:60 flour:30 bread:30 | ulster fry | plate
Pease pudding | split_peas:150 butter:10 | pease pudding | portion
Stottie cake with ham | flour:80 ham_slice:40 butter:8 | geordie stottie | sandwich
Parkin | oats:30 flour:15 molasses:20 butter:12 sp_ginger:0.5 | yorkshire parkin | slice
Eccles cake | puff_pastry:40 raisins:20 sugar:8 butter:5 | eccles cake | cake
Bakewell tart | pie_crust:40 jam:15 almonds:20 butter:12 sugar:12 egg:10 | bakewell | slice
Apple crumble with custard | apple:120 flour:25 butter:15 sugar:15 milk:80 egg:10 | crumble and custard | bowl
Rhubarb crumble | rhubarb:120 flour:25 butter:15 sugar:25 | rhubarb crisp | portion
Jam roly-poly | flour:40 butter:12 jam:25 milk:60 | jam roly poly | slice
Chicken balti | chicken_thigh:150 tomato:60 onion:30 oil:12 | birmingham balti | portion
Chip butty | bread:80 fries:120 butter:10 | chip sandwich | sandwich
Coronation chicken sandwich | bread:70 chicken_meat:70 mayo:20 curry:2 raisins:5 | coronation chicken | sandwich
Prawn mayonnaise sandwich | bread:70 shrimp:50 mayo:20 | prawn mayo sandwich | sandwich
Vegetarian sausage roll | puff_pastry:50 veggie_patty:50 | veggie sausage roll | roll
Cheese and onion pie | pie_crust:60 cheddar:40 potato:50 onion:30 | cheese onion pie | slice
`);
X('Ireland', 'Irish', EUR, `
Irish stew (lamb) | lamb:130 potato:150 carrots:50 onion:30 water:150 | irish lamb stew | bowl
Bacon and cabbage | ham:120 cabbage_cooked:100 potato:150 milk:20 | irish bacon and cabbage | plate
Irish beef stew | beef:130 potato:80 carrots:50 stock:150 | irish beef stew | bowl
Champ | potato:200 spring_onion:20 milk:30 butter:10 | irish champ | portion
Seafood chowder (Irish) | fish:60 salmon:30 mussels:30 potato:60 milk:100 cream:20 | irish chowder | bowl
Smoked salmon on brown bread | wholemeal:60 smoked_salmon:50 butter:8 | irish smoked salmon | serving
Spice bag | chicken_breast:100 fries:120 onion:20 red_pepper:20 oil:15 | dublin spice bag | bag
Irish apple cake | flour:35 butter:15 sugar:15 apple:50 egg:10 | apple cake ireland | slice
`);
X('Germany', 'German', EUR, `
Sauerbraten | beef:150 vinegar:15 raisins:10 gravy:50 | marinated pot roast | portion
Schweinshaxe | pork_shoulder:200 | roast pork knuckle | portion
Schnitzel Wiener Art | pork_loin:150 breadcrumbs:20 egg:15 oil:15 | pork schnitzel | portion
Jägerschnitzel | pork_loin:150 breadcrumbs:20 oil:15 mushrooms:60 cream:30 | hunter schnitzel | plate
Currywurst with fries | sausage:120 ketchup:30 curry:3 fries:150 | currywurst pommes | plate
Bratwurst with sauerkraut | sausage:120 sauerkraut:100 mustard:10 | bratwurst sauerkraut | plate
Königsberger Klopse | beef_mince:120 capers:5 cream:30 potato:150 | caper meatballs | plate
Maultaschen | flour:60 pork_mince:40 spinach:30 stock:200 | swabian dumplings | bowl
Labskaus | beef:80 potato:120 beets:40 egg_fried:50 | hamburg labskaus | plate
Himmel und Erde | potato:150 apple:80 sausage:60 onion:20 | heaven and earth | plate
Grünkohl mit Pinkel | kale:200 sausage:80 potato:100 | kale with sausage | plate
Eintopf (lentil) | lentils:150 potato:60 carrots:30 sausage:40 water:200 | german one pot | bowl
Spargel with hollandaise | asparagus:200 potato:150 butter:20 egg:15 | white asparagus | plate
Obatzda with pretzel | cheddar:50 butter:15 onion:10 paprika:1 flour:70 | bavarian cheese spread | serving
Flammkuchen | flour:60 sour_cream:50 bacon:20 onion:30 | tarte flambee | piece
Kartoffelsuppe | potato:180 carrots:30 leeks:30 sausage:30 water:200 | german potato soup | bowl
Rotkohl | cabbage:200 apple:40 vinegar:10 sugar:8 | red cabbage | portion
Semmelknödel | bread:80 milk:40 egg:20 | bread dumplings | serving (2)
Schwarzwälder Kirschtorte (alcohol-free) | sponge:50 cherries:40 cream:40 dark_choc:10 | black forest cake no kirsch | slice
Käsekuchen | cottage:100 sugar:20 egg:20 pie_crust:30 | german cheesecake | slice
Streuselkuchen | flour:40 butter:20 sugar:20 | crumb cake | slice
Pflaumenkuchen | flour:35 butter:10 sugar:15 plum:80 | plum cake | slice
Berliner | flour:50 sugar:10 oil:15 jam:20 | berliner doughnut | doughnut
Lebkuchen | flour:25 honey:15 almonds:10 sp_cinnamon:0.5 | gingerbread | serving (2)
`);
X('Austria', 'Austrian', EUR, `
Wiener Schnitzel with potato salad | veal:150 breadcrumbs:20 egg:15 oil:15 potato:150 vinegar:10 | viennese schnitzel | plate
Tafelspitz with apple horseradish | beef:180 potato:120 apple:40 | boiled beef vienna | plate
Gulasch (Viennese) | beef:150 onion:80 paprika:4 roll:50 | wiener saftgulasch | plate
Kasnocken | flour:70 egg:40 swiss:50 onion:20 butter:10 | austrian cheese noodles | plate
Tiroler Gröstl | potato:180 beef:60 onion:30 egg_fried:50 | tyrolean hash | plate
Spinatknödel | bread:60 spinach:60 egg:20 parmesan:15 butter:10 | spinach dumplings | serving (2)
Marillenknödel | cottage:60 flour:30 apricot_dried:30 breadcrumbs:15 butter:10 | apricot dumplings | serving (2)
Palatschinken | flour:40 milk:80 egg:30 jam:25 | austrian crepes | serving (2)
Linzer torte | flour:30 almonds:20 butter:15 sugar:15 jam:25 | linzer torte | slice
Kaiserschmarrn with plum compote | flour:50 milk:80 egg:50 sugar:10 butter:10 plum:60 | kaiserschmarrn plums | plate
`);
X('Switzerland', 'Swiss', EUR, `
Rösti with sausage | potato:200 butter:15 sausage:100 | rosti bratwurst | plate
Zürcher Geschnetzeltes with rösti | veal:130 mushrooms:50 cream:50 potato:150 butter:10 | geschnetzeltes rosti | plate
Malakoff | swiss:60 flour:15 egg:10 oil:12 bread:30 | fried cheese balls | serving (2)
Capuns | flour:50 spinach:40 sausage:30 milk:40 swiss:15 | swiss chard parcels | serving (3)
Polenta ticinese | cornmeal:80 water:200 butter:10 parmesan:15 | ticino polenta | plate
Basler Mehlsuppe | flour:30 butter:15 onion:20 stock:250 swiss:15 | basel flour soup | bowl
Nusstorte | flour:35 butter:15 walnuts:25 sugar:20 cream:15 | engadine nut tart | slice
Birchermüesli with berries | oats:50 apple:50 yogurt:100 milk:50 blueberries:40 | swiss bircher berries | bowl
`);
X('Netherlands', 'Dutch', EUR, `
Stamppot boerenkool | potato:200 kale:100 sausage:80 milk:30 | kale stamppot | plate
Zuurkool stamppot | potato:200 sauerkraut:100 bacon:20 | sauerkraut stamppot | plate
Hachee | beef:150 onion:60 vinegar:8 potato:150 | dutch beef stew | plate
Kibbeling | fish:150 flour:20 oil:15 mayo:15 | fried fish bites | portion
Haring (Hollandse nieuwe) | herring:100 onion:20 | dutch herring | serving
Kaassoufflé | gouda:50 flour:20 breadcrumbs:10 oil:12 | cheese souffle snack | piece
Frikandel speciaal | pork_mince:80 mayo:15 ketchup:15 onion:15 | frikandel | serving
Patat oorlog | fries:180 mayo:20 peanut_butter:20 onion:15 | war fries | cone
Pannenkoeken met spek | flour:60 milk:120 egg:30 bacon:30 | dutch bacon pancake | pancake
Appeltaart | pie_crust:50 apple:80 sugar:12 raisins:8 sp_cinnamon:0.5 | dutch apple pie | slice
Oliebollen | flour:50 raisins:15 oil:20 icing_sugar:5 | dutch doughnuts | serving (2)
`);
X('Belgium', 'Belgian', EUR, `
Waterzooi | chicken_meat:120 leeks:40 carrots:30 potato:60 cream:30 stock:150 | ghent waterzooi | bowl
Stoofvlees with fries | beef:150 onion:50 bread:20 fries:150 | flemish stew frites | plate
Boulets à la liégeoise | beef_mince:70 pork_mince:50 breadcrumbs:15 gravy:60 fries:150 | liege meatballs | plate
Vol-au-vent | puff_pastry:50 chicken_meat:70 mushrooms:30 milk:60 | belgian vol au vent | plate
Tomate crevettes | tomato:150 shrimp:60 mayo:20 | tomato with shrimp | plate
Croquettes aux crevettes | shrimp:40 milk:60 flour:15 butter:10 breadcrumbs:15 oil:12 | shrimp croquettes | serving (2)
Speculoos spread toast | bread:60 shortbread:20 butter:8 | speculoos toast | serving
Gaufre de Bruxelles | flour:40 milk:60 egg:15 butter:10 icing_sugar:5 | brussels waffle plain | waffle
`);
X('Poland', 'Polish', EUR, `
Bigos | sauerkraut:120 cabbage:60 pork_shoulder:60 sausage:40 mushrooms:20 | hunters stew | bowl
Pierogi ruskie | flour:60 potato:70 cottage:40 onion:15 butter:8 | potato cheese pierogi | serving (8)
Pierogi z mięsem | flour:60 pork_mince:60 onion:15 | meat pierogi | serving (8)
Pierogi z kapustą i grzybami | flour:60 sauerkraut:60 mushrooms:30 | cabbage mushroom pierogi | serving (8)
Barszcz czerwony | beets:200 water:200 lemon:5 | clear red borscht | bowl
Rosół | chicken_meat:80 carrots:40 pasta:40 stock:300 | polish chicken soup | bowl
Pomidorowa | tomato_canned:150 rice:40 cream:20 stock:200 | polish tomato soup | bowl
Gulasz (Polish) | pork_shoulder:120 onion:40 paprika:3 buckwheat:150 | polish goulash with kasha | plate
Kopytka | potato:150 flour:40 egg:15 butter:10 | potato dumplings poland | plate
Zapiekanka | baguette:100 mushrooms:50 cheddar:30 ketchup:15 | polish street pizza baguette | piece
Kiełbasa z grilla | sausage:120 mustard:10 bread:40 | grilled kielbasa | plate
Sernik | cottage:100 sugar:20 egg:20 butter:10 | polish cheesecake | slice
Szarlotka | flour:35 butter:15 sugar:15 apple:80 | polish apple cake | slice
Makowiec-style poppy seed roll | flour:40 sugar:15 butter:10 raisins:10 | poppy seed roll | slice
`);
X('Hungary', 'Hungarian', EUR, `
Gulyásleves | beef:100 potato:80 carrots:40 paprika:4 onion:30 water:250 | hungarian goulash soup | bowl
Pörkölt with nokedli | beef:150 onion:60 paprika:4 flour:60 egg:20 | porkolt dumplings | plate
Csirkepaprikás | chicken_thigh:150 sour_cream:40 paprika:4 flour:60 egg:20 | chicken paprikash | plate
Halászlé | fish:150 paprika:5 onion:30 water:250 | fisherman's soup | bowl
Töltött káposzta | cabbage_cooked:120 pork_mince:60 rice:30 sauerkraut:60 sour_cream:20 | stuffed cabbage hungary | portion
Rakott krumpli with sausage | potato:200 egg_boiled:50 sausage:40 sour_cream:40 | layered potatoes sausage | portion
Főzelék, pea | peas:180 flour:8 butter:8 milk:40 | pea stew hungary | bowl
Rántott sajt | gouda:100 breadcrumbs:20 egg:15 oil:15 | fried cheese hungary | portion
Kürtőskalács | flour:50 sugar:15 butter:10 walnuts:5 | chimney cake | piece
Dobos torta | sponge:50 dark_choc:15 butter:15 sugar:15 | dobos cake | slice
Rétes, cherry | phyllo:30 cherries:70 sugar:15 | cherry strudel | slice
`);
X('Czechia', 'Czech', EUR, `
Vepřo knedlo zelo | pork_shoulder:130 flour:60 sauerkraut:100 | pork dumplings sauerkraut | plate
Guláš s knedlíky | beef:130 onion:50 paprika:3 flour:60 | czech goulash dumplings | plate
Kulajda | potato:100 mushrooms:40 cream:40 egg_poached:50 dill:3 water:200 | dill potato soup | bowl
Česnečka | garlic:10 potato:60 bread:30 swiss:15 water:250 | garlic soup | bowl
Trdelník | flour:50 sugar:15 butter:10 walnuts:5 | czech chimney cake | piece
Buchty | flour:50 sugar:12 butter:10 jam:20 | czech filled buns | serving (2)
`);
X('Slovakia', 'Slovak', EUR, `
Bryndzové pirohy | flour:60 potato:50 feta:40 butter:10 | sheep cheese pierogi | serving (6)
Strapačky | potato:150 flour:50 sauerkraut:80 bacon:15 | sauerkraut dumplings | plate
Segedínsky guláš | pork_shoulder:120 sauerkraut:100 sour_cream:30 | szeged goulash | bowl
Fazuľová polievka | kidney:120 sausage:30 potato:40 water:250 | slovak bean soup | bowl
`);
X('Romania', 'Romanian', EUR, `
Sarmale cu mămăligă | cabbage_cooked:120 pork_mince:60 rice:30 cornmeal:60 water:150 sour_cream:20 | romanian cabbage rolls polenta | plate
Mici | beef_mince:80 pork_mince:40 mustard:10 | mititei | serving (3)
Tochitură | pork_shoulder:120 sausage:40 cornmeal:60 water:150 egg_fried:50 | romanian tochitura | plate
Ciorbă de burtă | tripe:120 sour_cream:30 egg:15 vinegar:5 water:250 | tripe sour soup | bowl
Ciorbă de legume | potato:60 carrots:40 green_beans:40 tomato:40 water:250 | vegetable sour soup | bowl
Salată de vinete | eggplant:150 onion:15 oil:12 | romanian eggplant salad | portion
Cozonac | flour:50 sugar:15 butter:10 walnuts:15 egg:10 | romanian sweet bread | slice
`);
X('Bulgaria', 'Bulgarian', EUR, `
Kavarma | pork_shoulder:130 onion:40 tomato:40 red_pepper:30 | bulgarian kavarma | bowl
Kebapche | beef_mince:70 pork_mince:50 | bulgarian grilled sausage | serving (2)
Sarmi (Bulgarian) | cabbage_cooked:120 pork_mince:50 rice:30 | bulgarian sarmi | serving (3)
Shkembe chorba | tripe:120 milk:50 paprika:2 water:200 | tripe soup bulgaria | bowl
Patatnik | potato:200 feta:40 egg:20 onion:20 | rhodope potato pie | slice
Mish-mash | red_pepper:80 tomato:60 egg:80 feta:30 oil:10 | bulgarian scramble | plate
Tikvenik | phyllo:40 pumpkin:80 walnuts:10 sugar:15 | pumpkin pie bulgaria | slice
`);
X('Serbia', 'Serbian', EUR, `
Ćevapi with kajmak | beef_mince:120 cream:20 onion:20 pita:60 | cevapcici | serving (10)
Sarma (Serbian) | sauerkraut:120 pork_mince:60 rice:30 | serbian sarma | serving (3)
Karađorđeva šnicla | pork_loin:150 cream:20 breadcrumbs:20 oil:15 | karadjordje schnitzel | portion
Punjene paprike | green_pepper:150 beef_mince:60 rice:30 tomato_canned:80 | serbian stuffed peppers | serving (2)
Pasulj | kidney:200 bacon:20 onion:20 paprika:2 | serbian bean stew | bowl
Gibanica with yogurt | phyllo:50 feta:40 egg:30 yogurt:100 | gibanica breakfast | plate
`);
X('Croatia', 'Croatian', EUR, `
Peka | lamb:120 potato:120 olive_oil:10 | under the bell lamb | plate
Brudet | fish:160 tomato:60 cornmeal:60 water:120 | fish stew with polenta | plate
Ćevapi (Croatian) | beef_mince:120 onion:20 roll:60 | croatian cevapi | serving (10)
Sarma (Croatian) | sauerkraut:120 pork_mince:60 rice:30 | croatian sarma | serving (3)
Fuži with mushrooms | pasta:180 mushrooms:80 cream:30 parmesan:10 | istrian fuzi | plate
Paški sir with olives | feta:60 olives:20 | pag cheese plate | serving
Rožata | milk:120 egg:35 sugar:20 | dubrovnik custard | ramekin
`);
X('Slovenia', 'Slovenian', EUR, `
Kranjska klobasa with mustard and bread | sausage:120 mustard:10 bread:50 | carniolan sausage bread | plate
Ričet | barley:60 kidney:60 sausage:30 water:250 | barley stew slovenia | bowl
Idrijski žlikrofi | flour:60 potato:60 bacon:10 | idrija dumplings | plate
`);
X('Bosnia and Herzegovina', 'Bosnian', EUR, `
Ćevapi u somunu | beef_mince:120 flour:80 onion:20 cream:20 | sarajevo cevapi | serving (10)
Bosanski lonac | beef:80 potato:80 cabbage:60 carrots:40 tomato:40 | bosnian pot | bowl
Japrak | rice:60 beef_mince:50 onion:15 | bosnian stuffed vine leaves | serving (6)
Tufahija | apple:150 walnuts:20 sugar:20 cream:20 | poached stuffed apple | serving
`);
X('Albania', 'Albanian', EUR, `
Fërgesë with liver | red_pepper:100 tomato:80 cottage:60 liver:50 | tirana fergese | portion
Qofte të fërguara | beef_mince:120 breadcrumbs:10 mint:2 oil:12 | albanian meatballs | serving (4)
Speca të mbushura | green_pepper:150 rice:60 tomato:40 onion:20 | stuffed peppers albania | serving (2)
Baklava (Albanian) | phyllo:40 walnuts:25 butter:15 sugar:20 | albanian baklava | serving (2)
Sheqerpare | flour:30 butter:12 sugar:20 | syrup cookies | serving (3)
`);
X('North Macedonia', 'Macedonian', EUR, `
Tavče gravče with sausage | kidney:180 sausage:50 paprika:2 | beans with sausage macedonia | bowl
Ohrid trout | trout:180 olive_oil:8 | ohrid trout | portion
Selsko meso | pork_shoulder:120 mushrooms:50 cheddar:20 | village meat | bowl
Pastrmajlija with egg | flour:80 pork_loin:60 egg:50 | pastrmajlija egg | slice
`);
X('Montenegro', 'Montenegrin', EUR, `
Njeguški pršut plate | ham:50 feta:40 olives:20 bread:40 | prosciutto cheese plate | plate
Riblja čorba | fish:120 potato:60 tomato:40 water:250 | fish soup montenegro | bowl
Crni rižoto (Montenegrin) | rice_short:180 squid:100 olive_oil:10 | black risotto montenegro | plate
`);
X('Kosovo', 'Kosovar', EUR, `
Tavë prizreni | lamb:120 green_pepper:40 tomato:60 | prizren casserole | portion
Pasul (Kosovar) | kidney:200 onion:20 oil:10 | kosovo bean stew | bowl
`);
X('Moldova', 'Moldovan', EUR, `
Zeamă with chicken and noodles | chicken_meat:80 pasta:40 carrots:30 water:250 | moldovan zeama | bowl
Tochitură moldovenească | pork_shoulder:120 cornmeal:60 water:150 egg_fried:50 feta:20 | moldovan tochitura | plate
Plăcinte cu cartofi | flour:60 potato:60 oil:10 | potato placinte | piece
`);
X('Ukraine', 'Ukrainian', EUR, `
Chicken Kyiv | chicken_breast:150 butter:20 breadcrumbs:20 egg:15 oil:15 | kotleta po-kyivsky | portion
Deruny with sour cream and mushrooms | potato:150 egg:20 flour:15 oil:20 sour_cream:30 mushrooms:40 | deruny mushrooms | plate
Holubtsi with tomato sauce | cabbage_cooked:120 pork_mince:60 rice:30 tomato_canned:60 | ukrainian holubtsi | serving (3)
Kulish | millet:60 potato:60 pork_belly:20 water:250 | cossack millet soup | bowl
Banosh | cornmeal:80 sour_cream:40 feta:30 | hutsul banosh | bowl
Syrnyky with honey | cottage:120 flour:20 egg:20 oil:10 honey:15 | ukrainian syrnyky | serving (3)
Kyiv cake-style meringue cake | meringue:20 hazelnut:15 butter:15 sugar:15 | kyiv cake | slice
Uzvar | prunes:30 apple:30 raisins:15 water:250 | dried fruit drink | glass
`);
X('Belarus', 'Belarusian', EUR, `
Draniki with machanka | potato:150 egg:20 oil:20 pork_shoulder:50 sour_cream:30 | draniki machanka | plate
Zrazy | beef_mince:120 egg_boiled:30 onion:15 breadcrumbs:10 oil:10 | stuffed meat patties | serving (2)
Kletski soup | flour:40 potato:60 egg:10 water:250 | dumpling soup belarus | bowl
`);
X('Russia', 'Russian', EUR, `
Beef stroganoff | beef:150 mushrooms:50 sour_cream:40 onion:30 buckwheat:150 | beef stroganov | plate
Golubtsy | cabbage_cooked:120 beef_mince:60 rice:30 tomato_canned:60 | russian cabbage rolls | serving (3)
Solyanka | sausage:50 ham:30 pickles:30 olives:10 tomato_paste:15 water:250 | meat solyanka | bowl
Ukha | fish:120 potato:60 carrots:30 water:250 | fish soup russia | bowl
Okroshka | potato:60 cucumber:50 egg_boiled:30 ham:30 kefir:200 | cold soup | bowl
Shuba salad | herring:50 potato:60 beets:60 carrots:40 mayo:30 egg_boiled:20 | herring under fur coat | portion
Vinegret | beets:80 potato:60 carrots:40 pickles:30 peas:20 oil:10 | beet salad | portion
Kotlety with mashed potatoes | beef_mince:70 pork_mince:50 breadcrumbs:15 oil:10 mash:180 | russian cutlets mash | plate
Plov (Russian home-style) | rice:180 pork_shoulder:80 carrots:60 oil:15 | russian plov | plate
Grechka with mushrooms and onion | buckwheat:180 mushrooms:60 onion:30 oil:8 | buckwheat with mushrooms | plate
Blini with smoked salmon | flour:40 milk:80 egg:20 butter:8 smoked_salmon:30 | blini with salmon | serving (3)
Pelmeni with sour cream and dill | flour:60 pork_mince:40 beef_mince:40 sour_cream:30 dill:2 | siberian pelmeni | serving (12)
Vareniki with cherries | flour:60 cherries:80 sugar:10 sour_cream:20 | cherry vareniki | serving (8)
Kulich | flour:50 sugar:15 butter:12 egg:15 raisins:15 | easter bread | slice
Pashka | cottage:100 sugar:20 butter:15 raisins:10 | easter cheese dessert | portion
Ptichye moloko-style soufflé cake | milk:60 sugar:20 gelatine:3 dark_choc:15 | bird's milk cake | slice
Kissel | cherries:80 sugar:20 cornstarch:10 water:150 | berry kissel | glass
Mors | raspberries:80 cranberries:40 sugar:25 water:250 | berry mors | glass
`);
X('Lithuania', 'Lithuanian', EUR, `
Cepelinai with mushroom sauce | potato:200 mushrooms:50 sour_cream:30 | vegetarian cepelinai | serving (2)
Vėdarai | potato:150 pork_belly:30 onion:15 | potato sausage | serving (2)
Kugelis with bacon and sour cream | potato:200 bacon:25 egg:20 sour_cream:30 | kugelis plate | slice
`);
X('Latvia', 'Latvian', EUR, `
Pelmeņi (Latvian) | flour:60 pork_mince:60 sour_cream:20 | latvian pelmeni | serving (12)
Rasols | potato:80 carrots:30 egg_boiled:30 ham:30 pickles:20 mayo:25 | latvian potato salad | portion
Kartupeļu pankūkas | potato:150 egg:20 flour:15 oil:20 | potato pancakes latvia | serving (3)
Maizes zupa | rye_bread:80 raisins:15 sugar:15 water:200 cream:20 | bread soup dessert | bowl
`);
X('Estonia', 'Estonian', EUR, `
Mulgikapsad | sauerkraut:150 pork_shoulder:80 barley:30 | mulgi cabbage stew | bowl
Seljanka (Estonian) | sausage:50 pickles:30 tomato_paste:15 water:250 | estonian solyanka | bowl
Kotlet with potatoes (Estonian) | pork_mince:120 breadcrumbs:15 oil:10 potato:150 | estonian kotlet | plate
`);
X('Finland', 'Finnish', EUR, `
Karjalanpaisti | beef:80 pork_shoulder:70 onion:30 potato:150 | karelian stew | plate
Poronkäristys-style sautéed beef | beef:130 butter:10 mash:180 cranberries:20 | sauteed meat with mash | plate
Makaronilaatikko | pasta:150 beef_mince:70 milk:80 egg:20 | finnish macaroni casserole | portion
Kalakukko | rye_bread:100 fish:60 pork_belly:30 | fish pasty | slice
Hernekeitto | split_peas:100 ham:40 water:250 | finnish pea soup | bowl
Lihapullat with lingonberry | beef_mince:120 breadcrumbs:15 cream:30 potato:150 cranberries:20 | finnish meatballs | plate
Runebergintorttu | flour:20 almonds:15 butter:12 sugar:15 jam:8 | runeberg tart | piece
Leipäjuusto with cloudberry jam | cottage:80 jam:20 | finnish squeaky cheese | serving
`);
X('Sweden', 'Swedish', EUR, `
Köttbullar with gräddsås and lingon | beef_mince:70 pork_mince:50 breadcrumbs:15 cream:40 potato:150 cranberries:20 | swedish meatballs mash | plate
Jansson's temptation | potato:180 sardine:20 onion:30 cream:50 | janssons frestelse | portion
Gravlax with mustard sauce | smoked_salmon:80 mustard:10 sugar:5 dill:2 rye_bread:40 | gravad lax | plate
Sill with potatoes | herring:80 potato:150 sour_cream:20 dill:2 | pickled herring potatoes | plate
Raggmunk with lingon | potato:150 flour:20 egg:20 milk:40 bacon:20 cranberries:20 | raggmunk lingon | plate
Kroppkakor | potato:150 flour:30 pork_belly:30 onion:15 butter:10 | potato dumplings pork | serving (2)
Pölsa | beef:60 liver:30 barley:40 potato:100 | swedish hash | plate
Semla | flour:50 butter:10 almonds:15 cream:40 sugar:8 | cardamom cream bun | bun
Kladdkaka | dark_choc:25 butter:20 sugar:25 egg:20 flour:10 | sticky chocolate cake | slice
Prinsesstårta-style princess cake slice | sponge:40 cream:40 jam:10 sugar:10 | prinsesstarta | slice
`);
X('Norway', 'Norwegian', EUR, `
Kjøttkaker | beef_mince:120 breadcrumbs:15 gravy:60 potato:150 cabbage:40 | norwegian meat cakes | plate
Lapskaus | beef:80 potato:120 carrots:50 onion:30 water:150 | norwegian stew | bowl
Fiskekaker | fish:100 milk:20 flour:10 oil:10 | norwegian fish cakes | serving (3)
Fiskeboller i hvit saus | fish:120 milk:80 flour:10 butter:8 potato:120 | fish balls white sauce | plate
Raspeballer | potato:150 flour:40 pork_belly:30 | norwegian potato dumplings | serving (2)
Pinnekjøtt | lamb:180 potato:120 | christmas lamb ribs | plate
Brunost waffles | flour:40 milk:60 egg:20 butter:10 cheddar:15 | waffles with brown cheese | serving (2)
Krumkake | flour:15 butter:10 sugar:12 egg:10 cream:15 | norwegian cone cookie | serving (2)
`);
X('Denmark', 'Danish', EUR, `
Stegt flæsk med persillesovs | pork_belly:120 potato:150 milk:60 parsley:5 flour:8 | danish national dish | plate
Frikadeller with potatoes | pork_mince:120 onion:20 egg:15 potato:150 gravy:50 | danish meatballs dinner | plate
Hakkebøf | beef_patty:150 onion:40 potato:150 gravy:50 | danish beef patty | plate
Tarteletter | puff_pastry:40 chicken_meat:60 asparagus:30 milk:60 | danish tartlets | serving (2)
Rød pølse | sausage:80 roll:50 ketchup:10 mustard:5 onion:10 | danish hot dog | hot dog
Æblekage | apple:120 breadcrumbs:30 butter:10 sugar:15 cream:30 | danish apple trifle | bowl
Koldskål | buttermilk:200 egg:15 sugar:15 shortbread:15 | cold buttermilk soup | bowl
Hindbærsnitter | shortbread:30 jam:15 icing_sugar:10 | raspberry slices | piece
`);
X('Iceland', 'Icelandic', EUR, `
Lamb stew with rye bread (Icelandic) | lamb:120 potato:80 carrots:40 rye_bread:40 water:200 | kjotsupa rye | bowl
Fiskibollur | haddock:120 flour:15 egg:15 onion:15 oil:10 | icelandic fish balls | serving (4)
Pylsa | sausage:70 roll:50 onion:15 mustard:8 ketchup:8 | icelandic hot dog | hot dog
Skyr with blueberries and cream | greek_yogurt:170 blueberries:50 cream:20 sugar:8 | skyr cream berries | bowl
Kleinur with coffee | flour:40 sugar:10 oil:12 coffee:150 | kleinur coffee | serving
`);
X('Luxembourg', 'Luxembourgish', EUR, `
Gromperekichelcher with apple sauce | potato:150 onion:20 egg:15 oil:20 apple:60 | lux potato fritters apple | plate
Bouneschlupp with sausage | green_beans:120 potato:80 sausage:50 cream:20 water:200 | bean soup sausage | bowl
`);
X('Malta', 'Maltese', EUR, `
Stuffat, beef (Maltese) | beef:130 tomato_canned:80 potato:60 peas:30 | maltese beef stew | bowl
Ross il-forn | rice:150 beef_mince:60 egg:25 tomato_canned:60 | baked rice malta | portion
Lampuki pie | pie_crust:60 fish:80 spinach:30 olives:10 | maltese fish pie | slice
Ħobż biż-żejt with tuna | bread:80 tomato:40 tuna:40 olive_oil:10 capers:3 | maltese bread tuna | serving
Imqaret with ice cream | semolina:40 dates:30 oil:15 ice_cream:40 | date pastries ice cream | serving
`);
X('Andorra', 'Andorran', EUR, `
Escudella i carn d'olla | beef:50 chicken_meat:40 pork_shoulder:30 chickpeas:40 pasta:30 cabbage:40 water:250 | andorran stew | bowl
Canelons (Andorran) | pasta:80 beef_mince:60 milk:60 parmesan:15 | catalan cannelloni | serving (3)
`);
X('Monaco', 'Monégasque', EUR, `
Barbagiuan with pumpkin | flour:40 pumpkin:40 ricotta:20 oil:12 | pumpkin barbagiuan | serving (3)
Stocafi-style cod stew | salt_cod:100 tomato:80 olives:15 potato:80 olive_oil:12 | monaco cod stew | bowl
`);
X('San Marino', 'Sammarinese', EUR, `
Nidi di rondine | pasta:120 ham_slice:30 mozzarella:30 milk:40 | swallow's nest pasta | portion
Piada with squacquerone | flour:70 olive_oil:8 cottage:40 arugula:10 | piadina squacquerone | piece
`);
X('Liechtenstein', 'Liechtensteiner', EUR, `
Hafaläb | cornmeal:40 flour:30 water:100 bacon:20 | liechtenstein dumpling soup | bowl
Käsknöpfle with apple sauce | flour:80 egg:40 swiss:50 onion:20 apple:60 | kaesknoepfle apple | plate
`);
X('Holy See (Vatican City)', 'Vatican', EUR, `
Carciofi alla romana | artichoke:180 olive_oil:15 mint:2 garlic:3 | roman artichokes | portion
Cacio e pepe (Roman) | pasta:200 parmesan:30 sp_pepper:2 | roman cacio e pepe | plate
`);
X('Australia', 'Australian', OC, `
Barramundi with lemon myrtle-style herbs | fish:180 lemon:8 olive_oil:8 | barra fillet | portion
Lamb cutlets with mint sauce | lamb_chops:160 mint:5 vinegar:5 sugar:5 | lamb cutlets mint | plate
Dim sim | flour:40 pork_mince:40 cabbage:20 oil:10 | aussie dim sim | serving (2)
Potato cake (scallop) | potato:120 flour:20 oil:15 | aussie potato scallop | piece
Fish and chips (Australian) | fish:150 flour:25 oil:20 fries:150 | aussie fish n chips | plate
Chicken parmigiana with salad | chicken_breast:150 breadcrumbs:20 oil:15 marinara:50 mozzarella:40 lettuce:40 | chicken parmi salad | plate
Halal snack pack | fries:180 lamb:80 cheddar:20 bbq:15 mayo:15 | hsp | box
Sausage sizzle with onions | sausage:80 bread:30 onion:30 bbq:10 | bunnings sausage sizzle | serving
Prawns on the barbie | shrimp:150 olive_oil:8 garlic:3 lemon:5 | bbq prawns | plate
Vegetarian sausage roll (Australian) | puff_pastry:50 lentils:40 carrots:15 | veggie sausage roll aussie | roll
Pumpkin soup (Australian) | pumpkin:250 onion:20 cream:20 | aussie pumpkin soup | bowl
Lamington, jam and cream | sponge:50 dark_choc:10 coconut_meat:10 jam:10 cream:15 | jam lamington | piece
Neenish tart | pie_crust:30 cream:15 icing_sugar:15 cocoa_powder:2 | neenish | tart
Chocolate crackles | puffed_rice:15 cocoa_powder:5 icing_sugar:10 coconut_oil:10 coconut_meat:5 | aussie crackles | serving (2)
Weet-Bix with banana and honey | oats:35 milk:200 banana:60 honey:8 | weetbix banana | bowl
`);
X('New Zealand', 'New Zealander', OC, `
Boil-up (Māori) | pork_shoulder:100 potato:80 kale:80 flour:40 water:200 | maori boil up | bowl
Rewena bread | flour:70 potato:30 sugar:5 | maori potato bread | slice
Kiwi fish and chips | fish:150 flour:25 oil:20 fries:150 | nz fish n chips | plate
Steak and cheese pie | pie_crust:70 beef:70 cheddar:25 gravy:30 | nz steak cheese pie | pie
Seafood chowder, New Zealand | fish:60 mussels:40 potato:60 milk:120 cream:20 | nz chowder | bowl
Green-lipped mussels | mussels:200 butter:8 garlic:3 | nz mussels | plate
Lamb roast with kūmara | lamb_leg:150 sweet_potato:150 peas:50 gravy:40 | nz lamb roast | plate
Ginger crunch | flour:30 butter:15 sugar:15 sp_ginger:1 icing_sugar:10 | ginger slice | piece
Hokey pokey honeycomb | sugar:25 honey:5 | honeycomb | piece
`);
X('Fiji', 'Fijian', OC, `
Lovo feast plate | chicken_leg:120 pork_shoulder:60 taro:80 cassava_cooked:80 | fijian earth oven | plate
Fish in lolo | fish:150 coconut_milk:80 onion:15 | ika vakalolo | portion
Fijian chicken curry with roti | chicken_thigh:130 curry:5 potato:50 flour:70 oil:10 | fiji curry roti | plate
Cassava cake (Fijian) | cassava:100 coconut_milk:40 sugar:20 | fijian cassava cake | slice
`);
X('Samoa', 'Samoan', OC, `
Sapasui | rice_noodles:150 beef:60 soy:10 onion:20 | samoan chop suey | plate
Oka i'a | fish:120 coconut_milk:60 lime:10 cucumber:30 tomato:20 | samoan raw fish | bowl
Pisupo-style corned beef with taro | beef_brisket:80 taro:150 coconut_milk:30 | samoan corned beef taro | plate
Panikeke | flour:50 banana:40 sugar:10 oil:15 | samoan pancakes | serving (3)
`);
X('Tonga', 'Tongan', OC, `
Ota ika with taro | fish:120 coconut_milk:60 lime:10 taro:120 | tongan raw fish taro | plate
Lu pulu with yam | beef:80 spinach:100 coconut_milk:60 yam:120 | lu pulu yam | plate
Tongan chop suey | rice_noodles:150 chicken_meat:60 soy:10 cabbage:40 | tongan sipi | plate
`);
X('Papua New Guinea', 'Papua New Guinean', OC, `
Chicken pot (PNG) | chicken_thigh:150 coconut_milk:80 sweet_potato:80 spinach:40 | png chicken coconut | bowl
Kokoda (PNG) | fish:120 coconut_milk:60 lime:12 | png raw fish | bowl
Pork and sweet potato mumu | pork_shoulder:120 sweet_potato:150 spinach:50 | png mumu pork | plate
`);
X('Solomon Islands', 'Solomon Islander', OC, `
Fish and cassava in coconut (Solomon) | fish:120 cassava_cooked:120 coconut_milk:60 | solomon fish cassava | plate
Ulu chips (Solomon) | breadfruit:120 oil:15 | breadfruit chips solomon | bag
`);
X('Vanuatu', 'Ni-Vanuatu', OC, `
Lap lap with chicken | yam:150 chicken_thigh:80 coconut_milk:60 | chicken lap lap | portion
Vanuatu beef with rice | beef:120 rice:150 soy:8 | santo beef | plate
`);
X('Kiribati', 'I-Kiribati', OC, `
Kiribati fish curry | fish:150 coconut_milk:60 curry:4 rice:150 | kiribati curry | plate
Babai with coconut | taro:180 coconut_milk:40 | swamp taro kiribati | portion
`);
X('Marshall Islands', 'Marshallese', OC, `
Marshallese fish and rice soup | fish:100 rice:60 water:250 | marshallese fish soup | bowl
Coconut candy, Marshallese | coconut_meat:40 sugar:20 | marshallese coconut candy | piece
`);
X('Federated States of Micronesia', 'Micronesian', OC, `
Kosrae citrus fish | fish:150 lime:15 orange:30 | kosrae fish | portion
Pohnpei yam with coconut | yam:180 coconut_milk:30 | pohnpei yam | plate
`);
X('Palau', 'Palauan', OC, `
Palauan fish and taro | fish:150 taro:120 coconut_milk:30 | palau fish taro | plate
Palauan tapioca with coconut | tapioca:50 coconut_milk:50 sugar:10 | palau tapioca | bowl
`);
X('Nauru', 'Nauruan', OC, `
Nauru tuna with rice | tuna_steak:120 rice:180 soy:8 | nauru tuna rice | plate
Coconut fish soup (Nauru) | fish:100 coconut_milk:60 water:150 | nauru fish soup | bowl
`);
X('Tuvalu', 'Tuvaluan', OC, `
Tuvalu fish in coconut cream | fish:150 coconut_milk:70 | tuvalu fish coconut | portion
Tuvalu breadfruit chips | breadfruit:120 oil:15 | tuvalu chips | bag
`);

// ======================= ROUND 5: EUROPE, DEEPER =======================
X('France', 'French', EUR, `
Navarin d'agneau | lamb:150 potato:80 carrots:40 peas:30 stock:100 | spring lamb stew | bowl
Daube provençale (alcohol-free) | beef:150 carrots:40 olives:15 tomato:40 stock:100 | provencal beef daube | bowl
Petit salé aux lentilles | pork_belly:100 lentils:150 carrots:30 | salt pork with lentils | plate
Choucroute garnie | sauerkraut:150 sausage:80 pork_shoulder:60 potato:100 | alsace choucroute | plate
Baeckeoffe (alcohol-free) | pork_shoulder:60 lamb:50 beef:50 potato:120 onion:30 | alsace baeckeoffe | portion
Flammekueche aux champignons | flour:60 sour_cream:50 mushrooms:50 onion:30 | mushroom tarte flambee | piece
Potée auvergnate | pork_shoulder:80 cabbage:100 potato:80 carrots:40 sausage:30 | auvergne pot | bowl
Truffade | potato:200 swiss:60 garlic:3 | auvergne truffade | portion
Garbure | cabbage:80 kidney:60 potato:60 duck_meat:40 water:200 | bearn garbure | bowl
Axoa | veal:130 red_pepper:60 onion:30 green_chili:10 | basque axoa | portion
Piperade | red_pepper:120 tomato:100 onion:30 egg:50 olive_oil:10 | basque piperade | plate
Gratin de courgettes | zucchini:200 milk:60 swiss:25 egg:20 | zucchini gratin | portion
Tian provençal | zucchini:80 eggplant:80 tomato:80 olive_oil:15 | provencal tian | portion
Pan bagnat (Nice) | baguette:100 tuna:40 egg_boiled:30 tomato:40 olives:15 olive_oil:10 | nice pan bagnat | sandwich
Panisse | chickpea_flour:50 olive_oil:12 water:120 | marseille chickpea fries | serving
Galette des rois | puff_pastry:60 almonds:25 butter:12 sugar:12 egg:10 | king cake | slice
Bûche de Noël | sponge:50 dark_choc:20 cream:30 butter:10 | yule log | slice
Clafoutis aux abricots | apricot_dried:40 egg:30 milk:60 flour:15 sugar:15 | apricot clafoutis | portion
Tarte au citron meringuée | pie_crust:40 lemon:15 egg:25 sugar:25 meringue:10 | lemon meringue tart | slice
Riz au lait (French) | rice:50 milk:180 sugar:18 | french rice pudding | bowl
Œufs en meurette (alcohol-free) | egg_poached:100 bacon:20 mushrooms:30 stock:80 bread:30 | eggs in sauce | plate
Crêpes au sucre | flour:30 milk:60 egg:20 sugar:10 butter:5 | sugar crepes | serving (2)
Gaufre liégeoise au chocolat | flour:50 butter:15 sugar:15 dark_choc:15 | liege waffle chocolate | waffle
`);
X('Italy', 'Italian', EUR, `
Pasta alla Genovese | pasta:180 beef:60 onion:120 olive_oil:12 parmesan:10 | neapolitan genovese | plate
Pasta con le sarde | pasta:200 sardine:60 fennel_alt:0 raisins:10 pine_nuts:8 breadcrumbs:10 | sicilian sardine pasta | plate
Pasta alla Puttanesca | pasta:200 tomato_canned:100 olives:20 capers:5 olive_oil:10 | puttanesca | plate
Spaghetti al pomodoro e basilico | pasta:220 tomato_canned:120 basil:3 olive_oil:12 | spaghetti pomodoro | plate
Pasta e patate | pasta:100 potato:120 tomato:30 parmesan:15 olive_oil:10 | neapolitan pasta potatoes | bowl
Pasta e fagioli alla veneta | pasta:60 kidney:120 potato:40 olive_oil:10 water:150 | venetian pasta beans | bowl
Bigoli in salsa | pasta:200 sardine:40 onion:60 olive_oil:15 | venetian bigoli | plate
Pizzoccheri | buckwheat:0 pasta:150 cabbage:60 potato:60 swiss:40 butter:15 | valtellina pizzoccheri | plate
Casoncelli | pasta:150 beef_mince:40 breadcrumbs:10 butter:15 parmesan:10 | bergamo casoncelli | plate
Agnolotti del plin | pasta:150 beef_mince:40 pork_mince:20 butter:15 parmesan:10 | piedmont agnolotti | plate
Vincisgrassi | pasta:120 beef_mince:60 chicken_meat:30 milk:60 parmesan:15 | marche lasagna | portion
Culurgiones | pasta:120 potato:60 feta:20 mint:2 tomato_canned:60 | sardinian culurgiones | plate
Malloreddus alla campidanese | pasta:180 sausage:50 tomato_canned:80 parmesan:10 | sardinian gnocchetti | plate
Fregola con arselle | couscous:150 clams:100 tomato:40 olive_oil:10 | sardinian fregola clams | plate
Panelle | chickpea_flour:60 oil:15 water:120 | palermo chickpea fritters | serving
Arancine al burro | rice_short:100 ham:20 mozzarella:20 breadcrumbs:15 oil:15 | palermo arancine | piece
Sfincione | flour:80 tomato_canned:50 onion:30 sardine:10 parmesan:10 | palermo pizza | slice
Caponata di pesce spada-style | fish:120 eggplant:100 tomato:50 olives:10 capers:5 | swordfish caponata | portion
Peperoni ripieni | red_pepper:200 breadcrumbs:30 parmesan:15 olives:10 capers:3 olive_oil:10 | stuffed peppers italy | serving (2)
Zucchine alla scapece | zucchini:200 olive_oil:15 vinegar:8 mint:2 | marinated zucchini | portion
Friarielli e salsiccia | broccoli:150 sausage:100 olive_oil:10 | naples sausage greens | plate
Melanzane a funghetto | eggplant:200 tomato:60 olive_oil:15 garlic:3 | eggplant naples | portion
Fagioli all'uccelletto | kidney:200 tomato_canned:80 olive_oil:12 sage_alt:0 | tuscan beans tomato | bowl
Acquacotta | onion:60 tomato:80 bread:50 egg_poached:50 olive_oil:10 water:200 | tuscan acquacotta | bowl
Cecina | chickpea_flour:60 olive_oil:15 water:90 | tuscan chickpea flatbread | slice
Torta pasqualina | phyllo:50 spinach:100 ricotta:60 egg:40 | ligurian easter pie | slice
Erbazzone | flour:60 spinach:100 parmesan:20 bacon:10 | reggio greens pie | slice
Crescentine | flour:60 lard:8 | modena crescentine | serving (3)
Tigelle with prosciutto | flour:60 ham:30 | tigelle | serving (3)
Passatelli in brodo | breadcrumbs:40 parmesan:25 egg:30 stock:300 | passatelli soup | bowl
Cappelletti in brodo | pasta:100 pork_mince:30 parmesan:10 stock:300 | cappelletti soup | bowl
Pane carasau with olive oil | flour:50 olive_oil:10 | sardinian flatbread | serving
Seadas | flour:40 feta:40 oil:15 honey:20 | sardinian cheese pastry | piece
Pastiera napoletana | pie_crust:50 ricotta:50 bulgur:30 sugar:20 egg:15 | neapolitan easter cake | slice
Struffoli | flour:40 egg:15 honey:25 oil:15 | honey balls | serving
Panna cotta ai frutti di bosco | cream:90 sugar:15 gelatine:2 raspberries:40 blueberries:20 | berry panna cotta | pot
Semifreddo al torrone | cream:60 egg:20 sugar:20 almonds:15 | nougat semifreddo | slice
Gelato al pistacchio | milk:80 cream:30 sugar:20 pistachio:15 | pistachio gelato | scoop (2)
`);
X('Spain', 'Spanish', EUR, `
Migas extremeñas | bread:100 chorizo:30 pork_belly:20 olive_oil:15 garlic:4 | shepherd's migas | plate
Gachas manchegas | flour:40 olive_oil:15 pork_belly:20 paprika:2 water:150 | la mancha gachas | bowl
Cachopo | veal:150 ham:30 swiss:30 breadcrumbs:20 egg:15 oil:20 | asturian cachopo | portion
Merluza a la sidra (alcohol-free) | fish:170 apple:30 olive_oil:10 | asturian hake | portion
Bacalao al pil pil | salt_cod:150 olive_oil:30 garlic:5 | basque cod pil pil | portion
Marmitako | tuna_steak:120 potato:120 red_pepper:40 tomato:40 water:150 | basque tuna stew | bowl
Kokotxas-style hake in green sauce | fish:170 parsley:10 olive_oil:15 clams:40 | merluza en salsa verde | portion
Piquillos rellenos de bacalao | red_pepper:120 salt_cod:60 milk:40 flour:8 | stuffed piquillo peppers | serving (3)
Txangurro-style stuffed crab | crab:150 tomato:40 onion:20 breadcrumbs:10 | basque crab | portion
Pintxo de tortilla | potato:60 egg:30 onion:10 olive_oil:6 baguette:20 | tortilla pintxo | piece
Gilda | olives:15 sardine:10 green_chili:10 | basque gilda | skewer (2)
Montadito de lomo | baguette:50 pork_loin:50 olive_oil:5 | pork montadito | piece
Flamenquín | pork_loin:100 ham:30 breadcrumbs:20 egg:15 oil:20 | cordoba flamenquin | portion
Salmorejo cordobés with egg and ham | tomato:250 bread:40 olive_oil:20 egg_boiled:25 ham:15 | cordoba salmorejo | bowl
Berenjenas con miel | eggplant:150 flour:20 oil:20 molasses:15 | fried eggplant honey | portion
Pescaíto frito | sardine:80 squid:60 fish:50 flour:20 oil:20 | andalusian fried fish | plate
Rabo de toro | oxtail:200 carrots:40 tomato:40 stock:100 | oxtail stew cordoba | portion
Huevos a la flamenca | egg:100 tomato_canned:100 peas:30 chorizo:20 ham:15 | flamenco eggs | plate
Patatas a lo pobre | potato:200 green_pepper:40 onion:40 olive_oil:20 | poor man's potatoes | portion
Ensaladilla rusa (Spanish) | potato:120 carrots:30 peas:20 tuna:30 egg_boiled:20 mayo:30 | spanish russian salad | portion
Caldereta de mariscos | fish:100 shrimp:60 tomato:60 water:200 | menorca seafood stew | bowl
Sobrassada on toast | bread:60 sausage:40 honey:8 | mallorca sobrasada | serving
Ensaïmada mallorquina | flour:50 sugar:15 lard:15 egg:10 | mallorca ensaimada | piece
Papas arrugadas con mojo | potato:200 salt:2 red_pepper:20 olive_oil:15 garlic:3 | canarian wrinkled potatoes | portion
Gofio escaldado | cornmeal:50 stock:150 onion:15 | canarian gofio | bowl
Ropa vieja canaria | chickpeas:120 beef:60 chicken_meat:40 potato:60 | canarian ropa vieja | plate
Arroz a banda | rice_short:180 fish:60 shrimp:40 olive_oil:15 saffron:0.1 | alicante rice | plate
Arroz con costra | rice_short:150 sausage:50 chicken_meat:40 chickpeas:30 egg:40 | elche crust rice | plate
Olla gitana | chickpeas:120 pumpkin:80 green_beans:50 pear:40 olive_oil:10 | gypsy stew murcia | bowl
Michirones | fava:180 chorizo:30 ham:15 | murcia broad beans | bowl
Pan de Calatrava | bread:50 milk:120 egg:30 sugar:25 | murcia bread pudding | slice
Torta de aceite | flour:40 olive_oil:15 sugar:10 sesame:3 | olive oil biscuit | piece
Polvorones | flour:25 almonds:10 lard:12 sugar:12 | christmas polvorones | serving (2)
Turrón de Jijona | almonds:30 honey:15 sugar:8 | soft almond nougat | piece
Buñuelos de viento | flour:25 egg:20 milk:40 oil:12 sugar:10 | spanish puffs | serving (4)
`);
X('Germany', 'German', EUR, `
Spätzle with lentils (Linsen mit Spätzle) | lentils:150 flour:60 egg:30 sausage:40 | swabian lentils | plate
Zwiebelkuchen | flour:50 onion:120 sour_cream:40 egg:25 bacon:15 | onion tart | slice
Saumagen-style pork and potato roll | pork_mince:100 potato:80 carrots:20 | palatinate saumagen | slice
Pfälzer Leberknödel | liver:60 bread:40 egg:15 sauerkraut:100 mash:150 | liver dumplings | plate
Rinderroulade with red cabbage | beef:150 bacon:15 pickles:15 cabbage:100 potato:150 | rouladen dinner | plate
Kohlrouladen | cabbage_cooked:120 beef_mince:70 pork_mince:30 gravy:50 potato:120 | german cabbage rolls | plate
Senfeier | egg_boiled:100 milk:80 mustard:15 flour:8 potato:150 | mustard eggs | plate
Arme Ritter | bread:70 milk:60 egg:30 sugar:10 butter:10 | german french toast | serving (2)
Dampfnudeln with vanilla sauce | flour:60 butter:10 sugar:10 milk:100 | steamed dumplings | serving (2)
Reibekuchen with apple sauce | potato:150 egg:20 flour:10 oil:20 apple:60 | rhineland potato pancakes | plate
Halve Hahn | rye_bread:60 gouda:50 butter:8 onion:10 mustard:5 | cologne cheese roll | serving
Matjes with potatoes | herring:100 potato:150 sour_cream:30 onion:15 apple:20 | matjes hering | plate
Fischbrötchen | roll:60 herring:60 onion:10 | fish roll | sandwich
Bremer Knipp-style oat sausage | oats:40 pork_mince:60 | knipp | portion
Thüringer Rostbratwurst | sausage:120 roll:60 mustard:10 | thuringian bratwurst | serving
Schupfnudeln with sauerkraut | potato:150 flour:40 egg:10 sauerkraut:100 butter:10 | finger noodles | plate
Bratkartoffeln mit Spiegelei | potato:200 bacon:20 onion:30 egg_fried:50 oil:10 | fried potatoes egg | plate
Grüne Soße with eggs and potatoes | egg_boiled:100 sour_cream:60 parsley:15 potato:150 | frankfurt green sauce | plate
Handkäse mit Musik | cottage:80 onion:30 vinegar:8 olive_oil:8 bread:40 | handkase | plate
Leipziger Allerlei | peas:60 carrots:60 asparagus:60 mushrooms:40 butter:10 | leipzig mixed vegetables | portion
Quarkkeulchen | cottage:100 potato:60 flour:20 egg:15 raisins:10 oil:10 | saxon quark pancakes | serving (3)
Eierschecke | flour:30 cottage:60 egg:30 sugar:20 butter:10 | dresden cheesecake | slice
Frankfurter Kranz | sponge:50 butter:20 sugar:15 hazelnut:10 jam:10 | frankfurt crown cake | slice
Rote Grütze with vanilla sauce | raspberries:60 cherries:60 sugar:20 cornstarch:8 milk:80 | red berry pudding | bowl
Rhabarberkuchen | flour:35 butter:12 sugar:20 rhubarb:80 egg:10 | rhubarb cake | slice
Mohnkuchen | flour:35 sugar:20 butter:12 milk:30 | poppy seed cake | slice
Spaghettieis | ice_cream:120 strawberries:40 sugar:5 | spaghetti ice cream | cup
`);
X('United Kingdom', 'British', EUR, `
Lancashire hotpot with pickled red cabbage | lamb:120 potato:150 onion:40 cabbage:40 vinegar:5 | hotpot with red cabbage | plate
Liver and onions with mash | liver:120 onion:60 gravy:50 mash:180 | liver and onions | plate
Gammon, egg and chips | ham:150 egg_fried:50 fries:150 peas:50 | gammon egg chips | plate
Steak and chips (pub) | beef_sirloin:200 fries:150 peas:50 mushrooms:40 tomato:40 | pub steak | plate
Ham, egg and chips | ham_slice:80 egg_fried:100 fries:150 | ham egg chips | plate
Chicken tikka masala (British curry house) | chicken_breast:130 tomato:80 cream:30 oil:12 rice:150 | ctm curry house | plate
Chicken korma (British curry house) | chicken_breast:130 cream:40 coconut_milk:30 sugar:5 rice:150 | korma curry house | plate
Pie, mash and liquor | puff_pastry:60 beef_mince:80 mash:180 parsley:5 stock:80 | london pie and mash | plate
Fish supper, Scottish | fish:150 flour:25 oil:20 fries:150 | scottish fish supper | plate
Mince and tatties | beef_mince:120 carrots:30 onion:20 gravy:40 potato:180 | scottish mince tatties | plate
Arbroath smokie with butter | haddock:150 butter:10 | arbroath smokie | portion
Lorne sausage roll | roll:60 beef_mince:60 pork_mince:20 | square sausage roll | roll
Tattie scones | potato:100 flour:25 butter:8 | potato scones | serving (2)
Clootie dumpling | flour:40 raisins:20 sugar:15 suet_alt:0 butter:10 milk:20 | scottish dumpling pudding | slice
Cranachan (alcohol-free) | oats:20 cream:60 raspberries:60 honey:10 | scottish cranachan | glass
Cornish cream tea | flour:50 butter:12 milk:20 jam:20 cream:30 black_tea:250 | cream tea | serving
Pork pie with piccalilli | pie_crust:60 pork_shoulder:50 cauliflower:20 vinegar:5 | pork pie piccalilli | portion
Yorkshire pudding wrap | yorkshire:60 beef:80 gravy:40 potato_roast:60 | roast in a yorkshire | wrap
Vegetarian full English | egg_fried:100 veggie_patty:60 baked_beans:100 tomato:50 mushrooms:50 bread:30 | vegetarian english breakfast | plate
Bara brith with butter | flour:40 raisins:25 brown_sugar:15 black_tea:20 egg:10 butter:10 | welsh bara brith butter | slice
Welsh lamb cawl with cheese and bread | lamb:80 potato:80 leeks:50 cheddar:25 bread:40 water:200 | cawl with caerphilly | bowl
Laverbread with cockles and bacon | laver:15 oats:20 clams:40 bacon:30 | welsh breakfast | plate
Belfast bap with bacon | roll:80 bacon:40 | belfast bap | sandwich
Champ with sausages (Northern Irish) | potato:200 spring_onion:20 milk:30 butter:10 sausage:80 | champ and sausages | plate
Victoria plum crumble | plum:120 flour:25 butter:15 sugar:18 | plum crumble | portion
Chocolate sponge with chocolate custard | flour:30 sugar:20 butter:15 egg:15 cocoa_powder:5 milk:100 | school pudding | portion
Arctic roll | sponge:30 ice_cream:60 jam:10 | arctic roll | slice
Custard cream-style biscuits | flour:20 butter:8 sugar:10 icing_sugar:5 | custard creams | serving (2)
`);
X('Poland', 'Polish', EUR, `
Gołąbki w sosie pomidorowym | cabbage_cooked:120 pork_mince:60 rice:30 tomato_canned:80 | cabbage rolls tomato sauce | serving (2)
Zrazy wołowe | beef:150 pickles:15 bacon:10 onion:15 buckwheat:150 | polish beef rolls | plate
Kotlet mielony | pork_mince:120 breadcrumbs:15 egg:15 oil:12 potato:150 | polish minced cutlet | plate
Placki po węgiersku | potato:150 egg:20 flour:15 oil:20 beef:60 paprika:2 | potato pancakes goulash | plate
Krokiety z kapustą i grzybami | flour:40 milk:80 egg:20 sauerkraut:60 mushrooms:30 breadcrumbs:15 oil:15 | polish croquettes | serving (2)
Pyzy | potato:180 flour:20 pork_mince:40 | stuffed potato dumplings | serving (4)
Kluski śląskie | potato:180 cornstarch:30 butter:10 | silesian dumplings | plate
Rolada śląska | beef:150 pickles:15 bacon:10 cabbage:100 | silesian roulade | plate
Flaki | tripe:150 carrots:30 stock:200 | polish tripe soup | bowl
Krupnik | barley:50 potato:60 carrots:30 chicken_meat:40 water:250 | barley soup | bowl
Ogórkowa | pickles:80 potato:80 carrots:30 sour_cream:20 water:250 | pickle soup | bowl
Kapuśniak (Polish) | sauerkraut:120 potato:60 pork_shoulder:40 water:250 | polish sauerkraut soup | bowl
Chłodnik litewski | beets:100 kefir:200 cucumber:40 egg_boiled:25 dill:2 | polish cold beet soup | bowl
Racuchy | flour:50 milk:60 egg:15 apple:50 oil:15 sugar:8 | apple pancakes | serving (4)
Leniwe pierogi | cottage:120 flour:40 egg:20 butter:10 sugar:8 | lazy dumplings | plate
Kremówka | puff_pastry:40 milk:80 egg:15 sugar:15 | cream cake | piece
Faworki | flour:40 egg:15 sour_cream:10 oil:15 icing_sugar:8 | angel wings | serving (4)
Mazurek | flour:30 butter:15 sugar:15 dark_choc:15 almonds:10 | easter mazurek | slice
`);
X('Netherlands', 'Dutch', EUR, `
Hutspot met klapstuk | potato:180 carrots:80 onion:40 beef:100 | hutspot with beef | plate
Andijviestamppot | potato:200 lettuce:80 bacon:30 | endive mash | plate
Snert with rye bread | split_peas:100 sausage:40 rye_bread:40 water:250 | dutch pea soup rye | bowl
Bruine bonen met spek | kidney:180 bacon:30 onion:20 apple:40 | brown beans bacon | plate
Kapsalon | fries:150 chicken_meat:80 gouda:40 lettuce:30 | rotterdam kapsalon | box
Broodje kroket | roll:60 beef:30 flour:12 butter:8 breadcrumbs:12 oil:10 mustard:5 | croquette roll | sandwich
Uitsmijter ham kaas | bread:60 egg_fried:100 ham_slice:30 gouda:25 | dutch ham cheese eggs | plate
Tompouce | puff_pastry:40 milk:60 egg:10 sugar:15 icing_sugar:10 | dutch cream slice | piece
Vla with fruit | milk:150 sugar:15 cornstarch:10 strawberries:40 | dutch custard | bowl
Ontbijtkoek with butter | flour:30 rye_bread:10 sugar:20 butter:8 | spiced cake butter | slice
`);
X('Belgium', 'Belgian', EUR, `
Fish in green herb sauce, Flemish | fish:150 spinach:50 parsley:10 butter:10 | fish in green herb sauce | portion
Chicons au jambon gratinés | celery:150 ham_slice:40 milk:80 swiss:25 potato:120 | belgian endives ham gratin | plate
Chicken with prunes, Flemish | chicken_thigh:160 prunes:20 onion:20 | flemish chicken prunes | plate
Américain préparé | beef_mince_raw:100 mayo:15 capers:3 baguette:60 | belgian filet americain | sandwich
Mitraillette | baguette:120 fries:120 sausage:60 mayo:20 | belgian mitraillette | sandwich
Speculoos cheesecake | shortbread:40 cream_cheese:60 sugar:15 | speculoos cheesecake | slice
Riz au lait belge | rice:50 milk:180 sugar:18 | belgian rice pudding | bowl
`);
X('Portugal', 'Portuguese', EUR, `
Caldeirada de peixe | fish:120 potato:100 tomato:50 red_pepper:30 olive_oil:12 | portuguese fish stew | bowl
Arroz de tamboril-style monkfish rice | fish:130 rice:150 tomato:40 water:150 | monkfish rice | bowl
Amêijoas à Bulhão Pato | clams:200 olive_oil:15 garlic:5 coriander:5 lemon:5 | clams bulhao pato | plate
Carne assada | beef:160 potato:120 onion:30 | portuguese roast beef | plate
Rojões à moda do Minho | pork_shoulder:150 potato:100 | minho pork | plate
Alheira com ovo | sausage:100 egg_fried:50 fries:120 | alheira egg chips | plate
Migas alentejanas | bread:100 pork_belly:40 olive_oil:15 garlic:4 | alentejo migas | plate
Sopa de grão | chickpeas:120 spinach:40 potato:40 water:200 | chickpea soup portugal | bowl
Bolinhos de bacalhau with rice | salt_cod:60 potato:80 egg:15 oil:15 rice:120 tomato:20 | cod cakes with rice | plate
Pão com chouriço | flour:70 chorizo:30 | chorizo bread | piece
Bola de Berlim | flour:50 sugar:12 oil:15 milk:40 egg:10 | portuguese berliner | doughnut
Toucinho do céu | almonds:25 sugar:30 egg:30 | almond egg cake | slice
Pastel de feijão | beans_alt:0 kidney:40 almonds:15 sugar:20 egg:15 pie_crust:20 | bean tart torres vedras | tart
Serradura (Portuguese) | cream:60 condensed:30 shortbread:20 | portuguese sawdust pudding | cup
`);
X('Greece', 'Greek', EUR, `
Briam with feta | potato:100 zucchini:100 eggplant:60 tomato:60 olive_oil:20 feta:30 | briam feta | portion
Spanakorizo | rice:120 spinach:150 onion:20 olive_oil:15 lemon:8 | spinach rice | plate
Prasorizo | rice:120 leeks:100 olive_oil:15 lemon:8 | leek rice | plate
Arakas latheros | peas:200 potato:50 tomato:40 olive_oil:15 | peas in oil | portion
Bamies | okra:200 tomato:80 olive_oil:15 | greek okra | portion
Yemista with rice | tomato:150 red_pepper:100 rice:60 onion:20 olive_oil:15 | yemista | serving (2)
Soutzoukakia | beef_mince:120 tomato_canned:80 rice:150 | smyrna meatballs | plate
Bifteki with fries | beef_mince:150 onion:20 fries:120 | greek bifteki | plate
Kotopoulo lemonato | chicken_leg:200 potato:120 lemon:15 olive_oil:12 | lemon chicken potatoes | plate
Lamb fricassee | lamb:150 lettuce:80 egg:20 lemon:10 | arni fricassee | bowl
Kakavia | fish:150 potato:80 onion:30 olive_oil:12 water:200 | greek fish soup | bowl
Bakaliaros skordalia | salt_cod:100 flour:20 oil:20 potato:80 garlic:5 | fried cod garlic dip | plate
Kolokithokeftedes with tzatziki | zucchini:150 feta:30 flour:20 egg:15 oil:15 yogurt:50 | zucchini balls tzatziki | serving (3)
Lagana | flour:80 sesame:5 olive_oil:5 | clean monday bread | slice
Tsoureki | flour:50 sugar:12 butter:10 egg:15 | greek easter bread | slice
Halvas simigdalenios | semolina:40 sugar:30 oil:15 almonds:5 | semolina halva | portion
Rizogalo | rice:50 milk:180 sugar:18 sp_cinnamon:0.5 | greek rice pudding | bowl
`);
X('Sweden', 'Swedish', EUR, `
Ärtsoppa (vegetarian) | split_peas:100 onion:20 water:250 mustard:5 | vegetarian pea soup | bowl
Pytt i panna with beets | potato:180 beef:60 onion:30 egg_fried:50 beets:30 | swedish hash beets | plate
Kåldolmar | cabbage_cooked:120 beef_mince:70 rice:30 cranberries:15 | swedish cabbage rolls | serving (3)
Isterband with dill potatoes | sausage:100 potato:150 dill:2 milk:40 | isterband | plate
Laxpudding | salmon:80 potato:120 egg:30 milk:60 | salmon potato pudding | portion
Stekt strömming | herring:120 flour:15 butter:10 mash:150 cranberries:15 | fried herring | plate
Smörgåstårta | bread:60 shrimp:40 egg_boiled:20 mayo:25 cream_cheese:20 cucumber:20 | sandwich cake | slice
Toast Skagen | bread:40 shrimp:60 mayo:20 sour_cream:10 dill:2 | shrimp toast | piece
Våfflor with jam and cream | flour:40 milk:60 egg:20 butter:10 jam:20 cream:20 | swedish waffles | serving (2)
Chokladbollar | oats:25 butter:12 sugar:12 cocoa_powder:4 coconut_meat:4 | chocolate balls | serving (2)
Lussekatter | flour:45 butter:12 sugar:10 milk:20 saffron:0.1 raisins:4 | saffron buns | bun
Ostkaka | cottage:100 egg:20 sugar:15 almonds:10 jam:15 | swedish cheesecake | portion
`);
X('Norway', 'Norwegian', EUR, `
Torsk with potatoes and butter | cod:180 potato:150 butter:15 | norwegian cod dinner | plate
Plukkfisk | cod:120 potato:120 milk:60 butter:10 | flaked fish stew | bowl
Kålruletter | cabbage_cooked:120 pork_mince:60 beef_mince:40 milk:40 | norwegian cabbage rolls | serving (3)
Sodd | lamb:100 beef_mince:40 carrots:40 potato:60 water:200 | trondheim sodd | bowl
Svele | flour:40 buttermilk:60 egg:15 sugar:10 butter:8 | norwegian pancake | serving (2)
Lefse with butter and cinnamon sugar | potato:60 flour:30 butter:15 sugar:8 sp_cinnamon:0.5 | lefse sweet | piece
Riskrem | rice:40 milk:100 cream:50 sugar:15 raspberries:40 | rice cream | bowl
Kvæfjordkake | flour:30 butter:15 sugar:20 egg:20 meringue:10 almonds:8 cream:20 | world's best cake | slice
`);
X('Denmark', 'Danish', EUR, `
Biksemad | potato:150 beef:70 onion:30 egg_fried:50 beets:20 | danish hash | plate
Æggekage | egg:120 milk:30 bacon:30 tomato:40 rye_bread:40 | danish omelette | plate
Fiskefrikadeller with remoulade | fish:120 flour:15 egg:15 oil:12 mayo:20 | danish fish cakes | serving (3)
Flæskesteg | pork_roast:150 potato:120 cabbage:80 gravy:50 | roast pork crackling | plate
Brunede kartofler | potato:150 sugar:15 butter:10 | caramelized potatoes | portion
Rugbrød with leverpostej | rye_bread:50 liver:30 butter:5 pickles:10 | rye with liver pate | piece
Rødgrød med fløde | raspberries:60 cherries:60 sugar:20 cornstarch:8 cream:30 | red berry pudding cream | bowl
Brunsviger | flour:50 butter:20 brown_sugar:25 | funen cake | slice
Kanelsnegl | flour:45 butter:15 sugar:12 sp_cinnamon:1 | danish cinnamon snail | piece
`);
X('Finland', 'Finnish', EUR, `
Kesäkeitto | carrots:60 peas:40 potato:60 cauliflower:40 milk:150 butter:10 | summer vegetable soup | bowl
Silakkapihvit | herring:120 flour:15 butter:10 mash:150 | fried baltic herring | plate
Lohilaatikko | salmon:80 potato:150 egg:30 milk:80 | salmon potato bake | portion
Pyttipannu (Finnish) | potato:180 sausage:60 onion:30 egg_fried:50 | finnish hash | plate
Mustikkakeitto | blueberries:100 sugar:15 cornstarch:8 water:100 | blueberry soup | bowl
Korvapuusti with coffee | flour:45 butter:15 sugar:12 sp_cardamom:0.5 coffee:150 | pulla and coffee | serving
Pulla | flour:50 butter:12 sugar:12 milk:20 sp_cardamom:0.5 | finnish cardamom bread | slice
`);
X('Ireland', 'Irish', EUR, `
Irish breakfast roll | baguette:100 sausage:50 bacon:30 egg_fried:50 | breakfast roll | sandwich
Chicken fillet roll | baguette:100 chicken_fried:100 lettuce:20 mayo:15 | chicken fillet roll | sandwich
Garlic chips (Irish chipper) | fries:180 garlic:5 mayo:30 | garlic chips | portion
Battered sausage and chips | sausage:80 flour:20 oil:15 fries:150 | battered sausage | plate
Irish vegetable soup with brown bread | potato:60 carrots:50 leeks:40 onion:20 wholemeal:50 butter:8 water:200 | irish veg soup | bowl
Brown bread ice cream | ice_cream:100 wholemeal:15 brown_sugar:8 | irish brown bread ice cream | scoop (2)
`);
X('Austria', 'Austrian', EUR, `
Backhendl | chicken_leg:200 breadcrumbs:20 egg:15 oil:20 potato:120 | fried chicken vienna | plate
Krautfleckerl with bacon | pasta:150 cabbage:100 bacon:20 | cabbage pasta bacon | plate
Erdäpfelgulasch | potato:200 sausage:50 paprika:3 onion:30 | potato goulash vienna | bowl
Frittatensuppe | flour:20 egg:15 milk:30 stock:300 | pancake strip soup | bowl
Leberknödelsuppe | liver:40 bread:30 egg:10 stock:300 | liver dumpling soup | bowl
Topfenknödel | cottage:80 breadcrumbs:20 butter:10 sugar:10 plum:40 | quark dumplings | serving (2)
Salzburger Nockerl | egg:60 sugar:20 flour:5 | salzburg souffle | portion
Esterházy torte | almonds:25 egg_white:30 sugar:20 butter:15 | esterhazy cake | slice
`);
X('Switzerland', 'Swiss', EUR, `
Berner Platte | ham:50 sausage:50 pork_belly:30 sauerkraut:100 potato:100 kidney:40 | bern platter | plate
Cholera (Valais pie) | puff_pastry:60 potato:60 apple:40 swiss:40 leeks:30 | valais cholera pie | slice
Papet vaudois | leeks:150 potato:150 sausage:80 cream:20 | vaud leek potatoes | plate
Gschwellti with cheese | potato:250 swiss:50 butter:10 | jacket potatoes cheese | plate
Zuger Kirschtorte (alcohol-free) | sponge:40 almonds:15 butter:15 sugar:15 | zug cake | slice
Meringues with double cream | meringue:15 cream:50 | gruyere meringue | serving
`);
X('Hungary', 'Hungarian', EUR, `
Lecsó with rice | red_pepper:150 tomato:100 onion:30 oil:10 rice:150 | lecso rice | plate
Bableves | kidney:120 pork_shoulder:40 carrots:30 sour_cream:20 water:250 | hungarian bean soup | bowl
Tökfőzelék | butternut:200 sour_cream:30 dill:3 flour:8 | dill squash stew | bowl
Krumplis tészta | pasta:150 potato:100 onion:30 oil:10 paprika:2 | potato pasta | plate
Lángos with garlic only | flour:80 oil:20 garlic:4 | plain langos | piece
Somlói galuska (Hungarian) | sponge:60 dark_choc:15 cream:30 walnuts:10 raisins:10 | somloi trifle | portion
Rigó Jancsi | sponge:30 dark_choc:25 cream:40 | chocolate cream cube | piece
Bejgli | flour:40 butter:15 walnuts:20 sugar:15 | walnut roll | slice
`);
X('Czechia', 'Czech', EUR, `
Smažený řízek with potato salad | pork_loin:150 breadcrumbs:20 egg:15 oil:15 potato:150 mayo:20 | czech schnitzel potato salad | plate
Španělský ptáček | beef:140 sausage:20 egg_boiled:20 pickles:10 rice:150 | spanish birds czech | plate
Rajská omáčka | tomato_canned:150 beef:100 sugar:10 flour:60 | tomato sauce with dumplings | plate
Bramboračka | potato:150 mushrooms:30 carrots:30 water:250 | czech potato soup mushrooms | bowl
Utopenci | sausage:100 onion:30 vinegar:15 | pickled sausages | portion
Nakládaný hermelín | cottage:80 onion:15 oil:15 bread:40 | marinated cheese | portion
Ovocné knedlíky with plums | flour:60 cottage:30 plum:80 butter:10 sugar:10 | plum dumplings | serving (3)
`);
X('Romania', 'Romanian', EUR, `
Ciorbă de fasole cu afumătură | kidney:120 pork_belly:30 tomato:40 water:250 | bean soup smoked | bowl
Mâncare de cartofi | potato:200 tomato:60 onion:30 oil:10 | romanian potato stew | bowl
Varză călită | cabbage:200 tomato_paste:15 oil:12 | braised cabbage | portion
Iahnie de fasole | kidney:200 onion:30 tomato_paste:15 oil:10 | romanian bean stew | bowl
Pilaf cu ciuperci | rice:150 mushrooms:80 onion:20 oil:10 | mushroom pilaf romania | plate
Ardei umpluți | green_pepper:150 pork_mince:60 rice:30 tomato_canned:80 sour_cream:20 | romanian stuffed peppers | serving (2)
Gogoși | flour:50 sugar:10 oil:15 milk:30 | romanian doughnuts | serving (2)
Pasca | pie_crust:50 cottage:60 egg:20 sugar:15 raisins:10 | romanian easter cake | slice
`);
X('Ukraine', 'Ukrainian', EUR, `
Borscht with pampushky | beets:120 cabbage:60 potato:60 beef:50 sour_cream:20 flour:50 garlic:3 | borshch and garlic buns | meal
Zelenyi borshch | spinach:100 potato:80 egg_boiled:30 sour_cream:20 water:250 | green sorrel borscht | bowl
Kruchenyky | beef:130 mushrooms:30 onion:20 sour_cream:20 | ukrainian beef rolls | serving (2)
Mlyntsi with cottage cheese | flour:40 milk:80 egg:30 cottage:60 sugar:8 | ukrainian crepes cheese | serving (2)
Kutia | wheat_alt:0 bulgur:80 honey:20 walnuts:15 raisins:10 | christmas kutia | bowl
Pyrizhky with cabbage | flour:50 cabbage:60 oil:12 | cabbage pirozhki | serving (2)
`);
X('Russia', 'Russian', EUR, `
Shchi (sour) with sour cream | sauerkraut:120 potato:60 carrots:30 beef:60 sour_cream:20 water:250 | kislye shchi | bowl
Rassolnik | pickles:60 barley:30 potato:60 beef:50 water:250 | pickle barley soup | bowl
Kurnik | flour:70 butter:20 chicken_meat:60 rice:30 egg_boiled:20 | festive chicken pie | slice
Kotleta pozharskaya | chicken_mince:120 bread:20 butter:10 breadcrumbs:15 oil:10 | pozharsky cutlet | portion
Pirog with cabbage | flour:60 butter:15 cabbage:80 egg_boiled:15 | cabbage pie | slice
Vatrushka | flour:50 cottage:50 sugar:10 egg:10 | cheese bun | bun
Sirniki with smetana and jam | cottage:120 flour:20 egg:20 oil:10 sour_cream:30 jam:15 | syrniki breakfast | plate
Ponchiki | flour:50 sugar:10 oil:15 icing_sugar:8 | russian doughnuts | serving (3)
`);
X('Serbia', 'Serbian', EUR, `
Pljeskavica with kajmak and lepinja | beef_mince:120 pork_mince:30 cream:20 flour:80 onion:20 | pljeskavica full | serving
Đuveč | rice:80 red_pepper:60 eggplant:60 tomato:60 zucchini:50 oil:15 | serbian djuvec | portion
Proja with kajmak | cornmeal:60 feta:25 egg:20 cream:20 | proja kajmak | slice
Vasina torta | walnuts:30 sugar:20 egg:20 dark_choc:10 | vasa's cake | slice
`);
X('Croatia', 'Croatian', EUR, `
Pašticada with gnocchi (Dalmatian) | beef:150 prunes:15 tomato_paste:10 gnocchi:150 | dalmatian pasticada gnocchi | plate
Soparnik | flour:60 spinach:100 olive_oil:15 onion:20 | poljica soparnik | slice
Purica s mlincima | turkey:150 flour:50 | turkey with mlinci | plate
Ćevapi with ajvar | beef_mince:120 red_pepper:40 roll:60 | croatian cevapi ajvar | plate
Kremšnita | puff_pastry:40 milk:80 egg:15 sugar:15 cream:20 | samobor cream slice | piece
Paprenjak | flour:25 honey:12 walnuts:8 sp_pepper:0.3 | pepper biscuit | serving (2)
`);
X('Slovenia', 'Slovenian', EUR, `
Prekmurska gibanica (Slovenian) | phyllo:40 cottage:40 apple:30 walnuts:15 sugar:15 butter:10 | slovenian gibanica | slice
Bograč | beef:80 pork_shoulder:60 potato:80 paprika:3 water:150 | slovenian bograc | bowl
Štruklji with tarragon | flour:50 cottage:60 butter:10 sp_tarragon:0.5 | tarragon struklji | portion
`);
X('Lithuania', 'Lithuanian', EUR, `
Šaltibarščiai with potatoes | beets:100 kefir:200 cucumber:40 egg_boiled:25 potato:120 | pink soup with potatoes | meal
Kibinai with lamb | flour:60 butter:15 lamb_mince:50 onion:15 | karaim kibinai | piece
Bulviniai blynai | potato:150 egg:20 flour:15 oil:20 sour_cream:30 | lithuanian potato pancakes | serving (3)
`);
X('Estonia', 'Estonian', EUR, `
Kartulisalat (Estonian) | potato:120 egg_boiled:30 pickles:20 ham:30 sour_cream:25 mayo:15 | estonian potato salad | portion
Mannavaht | semolina:30 cranberries:60 sugar:20 water:150 | whipped semolina pudding | bowl
Rukkileib with sprats | rye_bread:50 sardine:40 butter:5 onion:10 | estonian rye sprats | piece
`);
X('Latvia', 'Latvian', EUR, `
Sklandrausis (Latvian) | rye_bread:30 potato:40 carrots:40 sugar:10 butter:8 | latvian sklandrausis | piece
Skābeņu zupa with egg | spinach:120 potato:60 egg_boiled:30 sour_cream:20 water:200 | latvian sorrel soup | bowl
Karbonāde with potatoes | pork_loin:150 breadcrumbs:20 egg:15 oil:15 potato:150 | latvian pork chop | plate
`);
X('Iceland', 'Icelandic', EUR, `
Plokkfiskur with rye bread | haddock:150 potato:120 milk:60 butter:10 rye_bread:40 | fish stew and rye | plate
Hangikjöt with potatoes | lamb:120 potato:150 peas:40 milk:40 | smoked lamb icelandic | plate
Rúgbrauð with butter | rye_bread:60 butter:10 | icelandic rye bread | slice
`);
X('Albania', 'Albanian', EUR, `
Tavë dheu | liver:60 cottage:40 tomato:50 green_pepper:30 | tirana clay pot | portion
Jani me mish | lamb:100 kidney:100 tomato:40 onion:20 | meat and bean stew albania | bowl
`);
X('North Macedonia', 'Macedonian', EUR, `
Turli tava | potato:80 eggplant:60 okra:40 red_pepper:40 tomato:60 pork_shoulder:60 | macedonian mixed bake | portion
Pita zelnik | phyllo:60 spinach:80 feta:30 oil:10 | macedonian zelnik | slice
`);
X('Bosnia and Herzegovina', 'Bosnian', EUR, `
Begova čorba with okra | chicken_meat:80 okra:40 carrots:30 sour_cream:20 water:250 | bosnian bey soup | bowl
Sogan dolma | onion:150 beef_mince:60 rice:30 | stuffed onions | serving (4)
Hurmašice | flour:30 butter:15 sugar:25 | date-shaped syrup cookies | serving (3)
`);
X('Montenegro', 'Montenegrin', EUR, `
Jagnjetina ispod sača | lamb:150 potato:120 | lamb under the bell montenegro | plate
Cicvara | cornmeal:40 cream:40 feta:30 butter:10 | montenegrin cheese polenta | bowl
`);
X('Moldova', 'Moldovan', EUR, `
Mămăliguță with brânză and smântână | cornmeal:90 water:200 feta:40 sour_cream:30 | moldovan mamaliga plate | plate
Plăcintă cu varză | flour:60 cabbage:80 oil:10 | cabbage placinta | piece
`);
X('Cyprus', 'Cypriot', EUR, `
Kleftiko (Cypriot) | lamb:180 potato:100 oregano:1 lemon:8 | cypriot kleftiko | plate
Louvi with greens | kidney:150 spinach:80 olive_oil:12 lemon:8 | black eyed peas greens | bowl
Halloumi pitta | pita:70 halloumi:60 tomato:30 cucumber:30 | cypriot halloumi pitta | sandwich
`);
X('Malta', 'Maltese', EUR, `
Bragioli | beef:140 bacon:15 egg_boiled:20 breadcrumbs:10 tomato_canned:60 | maltese beef olives | portion
Kusksu | pasta:60 fava:80 peas:40 egg_poached:50 cottage:30 water:200 | maltese bean soup | bowl
Pastizzi (Maltese ricotta) | puff_pastry:60 ricotta:50 | maltese cheesecakes | serving (2)
`);
X('Luxembourg', 'Luxembourgish', EUR, `
Rieslingspaschtéit (alcohol-free) | puff_pastry:60 pork_mince:60 veal:30 egg:10 | luxembourg meat pie | slice
Kachkéis on bread | cottage:60 butter:10 bread:60 mustard:5 | luxembourg cooked cheese | serving
`);

// ======================= ROUND 6: THE COUNTRIES WITH THE FEWEST DISHES =======================
X('Holy See (Vatican City)', 'Vatican', EUR, `
Spaghetti alla gricia (Roman) | pasta:200 bacon:35 parmesan:20 sp_pepper:1 | roman gricia | plate
Saltimbocca alla romana with spinach | veal:130 ham_slice:20 butter:10 spinach:100 | saltimbocca spinach | plate
Fettuccine Alfredo (Roman original) | pasta:200 butter:25 parmesan:30 | fettuccine burro e parmigiano | plate
Abbacchio alla scottadito | lamb_chops:180 olive_oil:5 lemon:5 | roman lamb chops | plate
Pollo alla romana | chicken_thigh:160 red_pepper:80 tomato:60 olive_oil:10 | roman chicken peppers | portion
Trippa alla romana | tripe:150 tomato_canned:80 parmesan:15 mint:2 | roman tripe | portion
Maritozzi con la panna | flour:50 sugar:10 butter:10 cream:40 | roman cream buns | bun
Puntarelle-style chicory salad | lettuce:120 olive_oil:12 vinegar:5 sardine:5 garlic:2 | roman chicory salad | bowl
`);
X('Tonga', 'Tongan', OC, `
Lu sipi | lamb:100 spinach:100 coconut_milk:60 onion:15 | lamb in taro leaves | portion
Lu moa | chicken_meat:100 spinach:100 coconut_milk:60 onion:15 | chicken in taro leaves | portion
Feke | squid:150 coconut_milk:60 onion:15 | tongan octopus | portion
Kapisi pulu | beef_brisket:80 cabbage:150 coconut_milk:40 | corned beef cabbage tonga | portion
Manioke with coconut cream and fish | cassava_cooked:180 coconut_milk:50 fish:80 | tongan cassava fish | plate
Keke 'isite | flour:50 sugar:10 oil:15 banana:30 | tongan doughnuts | serving (3)
Vai siaine | banana:100 coconut_milk:80 sugar:10 | tongan banana drink | glass
`);
X('Réunion', 'Réunionese', TE, `
Cari poulet with rice and grains | chicken_thigh:150 tomato:60 turmeric:1 rice:150 lentils:60 | cari poulet grains | plate
Rougail saucisse with lentilles de Cilaos | sausage:100 tomato:100 onion:30 rice:150 lentils:60 | rougail saucisse cilaos | plate
Civet de zourites-style octopus curry | squid:150 tomato:50 onion:20 oil:10 rice:150 | civet zourite | plate
Cari de légumes (Réunion) | potato:80 carrots:50 green_beans:50 tomato:40 turmeric:1 rice:150 | reunion vegetable cari | plate
Samoussas réunionnais | flour:40 potato:40 peas:10 oil:15 | reunion samosas | serving (3)
Bouchons | flour:40 pork_mince:50 soy:5 | reunion steamed dumplings | serving (5)
Gâteau patate (Réunion) | sweet_potato:100 sugar:20 butter:10 egg:15 coconut_meat:10 | sweet potato cake reunion | slice
Achards de légumes (Réunion) | cabbage:60 carrots_raw:40 green_beans:30 turmeric:1 oil:10 vinegar:5 | reunion achards | portion
`);
X('São Tomé and Príncipe', 'Santomean', AF, `
Calulu de peixe (São Tomé) | fish:150 okra:60 spinach:40 palm_oil:15 | sao tome fish calulu | bowl
Feijoada santomense | kidney:150 pork_shoulder:40 sausage:30 rice:150 | sao tome feijoada | plate
Peixe grelhado com banana | fish:170 plantain:150 | grilled fish with banana | plate
Djogo | fish:80 spinach:80 palm_oil:15 green_plantain:60 | sao tome djogo | bowl
Angu de banana | green_plantain:200 palm_oil:10 | mashed plantain sao tome | portion
Mousse de chocolate de São Tomé | dark_choc:40 cream:50 egg:20 sugar:10 | sao tome chocolate mousse | pot
`);
X('Brunei', 'Bruneian', AS, `
Kelupis | sticky_rice:100 coconut_milk:20 | brunei sticky rice parcel | serving (2)
Udang sambal serai | shrimp:150 lemongrass:5 chili:5 oil:10 | prawn lemongrass sambal | portion
Daging masak lada hitam | beef:150 onion:30 sp_pepper:2 oil:10 | black pepper beef brunei | portion
Kuih mor | flour:30 butter:12 sugar:10 | brunei butter cookies | serving (3)
Kuih penyaram | rice_flour:40 brown_sugar:20 oil:15 | brunei saucer cakes | serving (2)
Pais ikan | fish:150 coconut_meat:20 chili:3 turmeric:1 | fish in banana leaf brunei | portion
`);
X('Monaco', 'Monégasque', EUR, `
Fougasse monégasque with anise | flour:50 sugar:10 butter:10 almonds:5 sp_anise:0.5 | monaco fougasse | slice
Tourte de blettes | pie_crust:60 spinach:80 raisins:10 parmesan:10 sugar:10 | swiss chard pie monaco | slice
Socca with salad | chickpea_flour:60 olive_oil:15 water:90 lettuce:40 | socca salad monaco | plate
Pissaladière monégasque | flour:60 onion:100 olives:15 sardine:10 olive_oil:10 | monaco onion tart | slice
Salade niçoise monégasque | tuna:60 egg_boiled:50 tomato:60 olives:15 lettuce:40 olive_oil:10 | monaco nicoise | bowl
`);
X('Kosovo', 'Kosovar', EUR, `
Tavë kosi (Kosovar) | lamb:120 yogurt:120 egg:30 rice:20 | kosovo baked lamb yogurt | portion
Fli with honey | flour:60 cream:30 butter:15 honey:15 | flija with honey | slice
Pite me kungull | phyllo:60 pumpkin:80 sugar:10 oil:10 | pumpkin pie kosovo | slice
Japrak (Kosovar) | rice:60 beef_mince:50 onion:15 | kosovo stuffed vine leaves | serving (6)
Qebapa | beef_mince:120 onion:20 | kosovo kebab | serving (10)
Bakllava (Kosovar) | phyllo:40 walnuts:25 butter:15 sugar:20 | kosovo baklava | serving (2)
`);
X('Macau', 'Macanese', TE, `
Tacho | pork_belly:60 sausage:40 chicken_meat:50 cabbage:100 | macanese tacho | bowl
Capela | beef_mince:80 pork_mince:40 breadcrumbs:15 olives:10 cheddar:15 | macanese meatloaf | slice
Diabo | beef:60 chicken_meat:50 sausage:30 potato:60 mustard:5 | devil's stew macau | bowl
Bacalhau with potatoes (Macanese) | salt_cod:100 potato:120 olive_oil:15 olives:10 | macanese cod | plate
Duck rice, Macanese | duck_meat:100 rice:180 | macanese duck rice | plate
Batatada | sweet_potato:60 coconut_milk:40 sugar:20 egg:20 | macanese potato cake | slice
`);
X('North Korea', 'North Korean', AS, `
Kimchi jjigae (North Korean) | kimchi:120 pork_belly:40 tofu:60 water:250 | north korean kimchi stew | bowl
Mandu guk (Pyongyang) | flour:40 pork_mince:40 tofu:20 stock:300 | dumpling soup pyongyang | bowl
Rice cake and bean paste | rice_short:120 kidney:40 sugar:10 | north korean rice cake | serving
Potato noodles (Ryanggang) | potato:150 cornstarch:30 stock:150 | ryanggang potato noodles | bowl
Kimchi pancake (North Korean) | flour:50 kimchi:80 oil:12 | north korean kimchijeon | pancake
Hamhung naengmyeon | rice_noodles:150 fish:40 chili_powder:3 cucumber:30 | hamhung cold noodles | bowl
`);
X('Andorra', 'Andorran', EUR, `
Trinxat with bacon | potato:150 cabbage_cooked:100 bacon:30 olive_oil:8 | andorran trinxat bacon | portion
Civet de senglar-style pork stew (alcohol-free) | pork_shoulder:150 onion:30 dark_choc:5 stock:100 | andorran civet | portion
Mushroom rice, Andorran | rice_short:150 mushrooms:80 olive_oil:10 | mushroom rice andorra | plate
Coca de llardons | flour:50 pork_belly:20 sugar:15 pine_nuts:5 | crackling coca | slice
Crema andorrana | milk:120 egg:25 sugar:20 cornstarch:5 | andorran custard | ramekin
`);
X('Antigua and Barbuda', 'Antiguan', NA, `
Antiguan ducana and saltfish | sweet_potato:120 coconut_meat:30 flour:20 sugar:10 salt_cod:60 | ducana saltfish plate | plate
Seasoned rice (Antigua) | rice:180 chicken_meat:60 peas:30 carrots:20 | antiguan seasoned rice | plate
Goat water (Antigua) | goat:120 tomato:40 flour:10 water:250 | antiguan goat water | bowl
Johnny cakes with saltfish | flour:60 oil:15 salt_cod:60 onion:15 | antigua johnny cakes saltfish | plate
Pineapple tart, Antiguan | pie_crust:40 pineapple:50 sugar:15 | antigua pineapple tart | tart
`);
X('Comoros', 'Comorian', AF, `
Pilao comorien with chicken | rice:220 chicken_thigh:100 onion:30 oil:12 cardamom:1 | comorian chicken pilao | plate
Ntrovi ya mfi | fish:150 green_plantain:150 coconut_milk:60 | fish with plantain coconut | plate
Ambrevades au coco | kidney:150 coconut_milk:60 | pigeon peas coconut | bowl
Mkatra ya ndrovi | flour:60 banana:40 coconut_milk:20 | banana bread comoros | slice
Achards comoriens | papaya:80 carrots_raw:30 vinegar:10 chili:2 | comorian pickle | portion
`);
X('Cook Islands', 'Cook Islander', TE, `
Rukau with chicken | spinach:150 coconut_milk:60 chicken_meat:60 | rukau chicken | portion
Ika mata with taro | fish:120 coconut_milk:60 lime:10 taro:120 | ika mata taro plate | plate
Mitiore | coconut_meat:60 onion:15 shrimp:20 | fermented coconut relish | portion
Cook Islands donut | flour:50 sugar:10 oil:15 | rarotonga donut | serving (2)
Banana poke | banana:120 tapioca:20 coconut_milk:40 sugar:10 | banana poke cook islands | portion
`);
X('Liechtenstein', 'Liechtensteiner', EUR, `
Ribel with apple sauce | cornmeal:80 milk:150 butter:12 apple:60 | ribel apple | bowl
Cold cut plate, Liechtenstein | ham_slice:50 swiss:40 bread:50 pickles:15 | liechtenstein cold plate | plate
Rösti with egg and cheese | potato:200 butter:15 egg_fried:50 swiss:20 | rosti egg cheese | plate
Birnbrot | flour:40 pear:40 figs:20 raisins:15 sugar:10 | pear bread | slice
`);
X('Martinique', 'Martinican', TE, `
Colombo de cabri (Martinique) | goat:160 curry:5 potato:60 rice:180 | martinique goat colombo | plate
Blaff de poisson | fish:170 lime:15 onion:20 water:200 | fish blaff | bowl
Court-bouillon (Martinique) | fish:160 tomato:60 onion:20 oil:10 rice:150 | martinique court bouillon | plate
Matété de crabe | crab:120 rice:150 tomato:30 onion:15 | crab rice | plate
Christophine gratinée | chayote:200 milk:60 cheddar:25 butter:8 | stuffed chayote | portion
Blanc-manger coco (Martinique) | coconut_milk:100 milk:40 sugar:20 gelatine:2 | martinique coconut pudding | portion
`);
X('San Marino', 'Sammarinese', EUR, `
Strozzapreti al ragù | pasta:200 beef_mince:60 tomato_canned:80 | san marino strozzapreti | plate
Roast chicken, Sammarinese | chicken_leg:200 olive_oil:10 garlic:3 | sammarinese roast chicken | portion
Piada with sausage and greens | flour:70 olive_oil:8 sausage:60 spinach:40 | piadina sausage greens | piece
Cacciatello | milk:100 egg:30 sugar:20 | san marino custard | portion
`);
X('Turkmenistan', 'Turkmen', AS, `
Dograma with lamb | bread:60 lamb:100 tomato:40 onion:20 stock:200 | turkmen dograma lamb | bowl
Unash | egg_noodles:120 kidney:50 pumpkin:50 water:250 | turkmen noodle bean soup | bowl
Shashlyk (Turkmen) | lamb:150 onion:30 | turkmen shashlik | serving (2)
Fitchi | flour:80 lamb_mince:70 onion:20 | turkmen meat pie | slice
Chorba (Turkmen) | lamb:80 potato:60 tomato:40 water:250 | turkmen chorba | bowl
`);
X('Burundi', 'Burundian', AF, `
Beans with cassava leaves | kidney:150 spinach:80 palm_oil:10 | burundi beans greens | bowl
Fried plantain with beans | plantain_fried:150 kidney:100 | burundi plantain beans | plate
Rice with fish (Lake Tanganyika) | rice:180 fish:120 tomato:40 onion:20 oil:8 | tanganyika fish rice | plate
Sweet potato with peanut sauce | sweet_potato:200 peanut_butter:25 | burundi sweet potato peanut | plate
Ugali with sukuma (Burundi) | cassava_cooked:200 kale:100 oil:8 | burundi ugali greens | plate
`);
X('Cabo Verde', 'Cape Verdean', AF, `
Canja de galinha (Cabo Verde) | chicken_meat:80 rice:40 water:300 | cape verde chicken soup | bowl
Atum grelhado | tuna_steak:180 olive_oil:8 potato:120 | grilled tuna cabo verde | plate
Morreia frita | fish:150 flour:15 oil:15 | fried moray eel cabo verde | portion
Doce de papaia | papaya:150 sugar:30 | papaya sweet | portion
Pudim de queijo | cottage:60 egg:30 sugar:25 milk:40 | cheese pudding cabo verde | slice
`);
X('Niue', 'Niuean', TE, `
Nane pia with banana | tapioca:40 coconut_milk:40 banana:60 sugar:10 | niue arrowroot banana | bowl
Fish in coconut (Niue) | fish:150 coconut_milk:70 | niue fish coconut | portion
Taro with coconut cream (Niue) | taro:200 coconut_milk:50 | niue taro | plate
Pitako with banana | breadfruit:120 banana:60 coconut_milk:30 | niue breadfruit pudding | portion
`);
X('Palestine', 'Palestinian', AS, `
Mujaddara (Palestinian) | lentils:150 rice:100 onion:60 olive_oil:15 | palestinian mujaddara | plate
Sumaghiyyeh | beef:100 chickpeas:60 tahini:15 lemon:8 | gaza sumac stew | bowl
Fatteh ghazawiyeh | bread:50 chickpeas:100 tomato:60 tahini:15 | gaza fatteh | bowl
Mussakhan rolls (Palestinian) | chicken_meat:80 onion:40 olive_oil:15 flour_tortilla:50 | palestinian musakhan rolls | serving (3)
Waraq dawali | rice:60 tomato:40 olive_oil:15 lemon:5 | palestinian stuffed grape leaves | serving (6)
Shakshuka (Palestinian) | egg:100 tomato:120 onion:20 olive_oil:10 | palestinian shakshuka | plate
Ka'ak bi simsim with za'atar and egg | flour:70 sesame:8 egg_boiled:50 sp_thyme:2 | jerusalem kaak breakfast | serving
Hareeseh | semolina:50 sugar:25 butter:12 coconut_meat:8 | palestinian semolina cake | piece
`);
X('Saint Lucia', 'Saint Lucian', NA, `
Saint Lucian lambi curry | clams:150 curry:5 coconut_milk:40 rice:150 | st lucia conch curry | plate
Callaloo soup (Saint Lucian) | spinach:120 okra:40 coconut_milk:60 crab:30 water:150 | st lucia callaloo | bowl
Saltfish accra with bread | salt_cod:40 flour:40 oil:15 bread:60 | st lucia breakfast accra | plate
Bakes with cocoa tea (St Lucia) | flour:70 oil:15 cocoa_powder:10 milk:150 sugar:12 | st lucia bakes cocoa | serving
Saint Lucian banana bread | flour:35 banana:45 sugar:15 butter:10 egg:10 | st lucia banana bread | slice
`);
X('Aruba', 'Aruban', TE, `
Keshi yena with chicken | gouda:60 chicken_meat:80 olives:10 raisins:8 tomato:30 | aruba keshi yena | portion
Stoba di cabrito | goat:150 tomato:40 onion:20 potato:60 | aruban goat stew | bowl
Pisca hasa | fish:170 oil:10 green_plantain:100 | aruban fried fish | plate
Funchi with fish (Aruba) | cornmeal:80 water:180 butter:8 fish:100 | funchi and fish | plate
Ayaca | masa:80 chicken_meat:40 olives:5 raisins:5 | aruban christmas tamal | parcel
Bolo di cashupete | flour:30 cashews:20 sugar:20 butter:15 egg:15 | cashew cake aruba | slice
`);
X('Guinea-Bissau', 'Bissau-Guinean', AF, `
Jollof (Bissau) | rice:220 chicken_thigh:80 tomato_paste:20 oil:15 | bissau jollof | plate
Peixe grelhado com arroz | fish:170 rice:180 onion:20 lime:5 | bissau grilled fish rice | plate
Mafé (Bissau) | peanut_butter:40 chicken_thigh:100 sweet_potato:50 rice:150 | bissau mafe | plate
Cashew fruit juice-style drink | mango:80 sugar:15 water:200 | caju-style juice | glass
`);
X('Kiribati', 'I-Kiribati', OC, `
Kiribati fried fish with rice | fish:150 oil:12 rice:180 | i-kiribati fish rice | plate
Coconut crab with coconut cream (Kiribati) | crab:150 coconut_milk:40 | kiribati coconut crab | portion
Breadfruit chips (Kiribati) | breadfruit:120 oil:15 | kiribati chips | bag
Kamaimai porridge | rice:60 coconut_milk:40 sugar:15 water:150 | coconut syrup porridge | bowl
`);
X('Luxembourg', 'Luxembourgish', EUR, `
Bouneschlupp with bacon | green_beans:120 potato:80 bacon:20 cream:20 water:200 | bean soup bacon | bowl
Sausages with mustard and potatoes, Luxembourg | sausage:120 mustard:10 potato:150 | luxembourg sausage potatoes | plate
Paschtéit | puff_pastry:60 pork_mince:60 egg:10 | luxembourg meat pastry | slice
Quetschentaart with cream | pie_crust:50 plum:100 sugar:15 cream:20 | plum tart cream | slice
Bouchée à la reine (Luxembourg) | puff_pastry:50 chicken_meat:70 mushrooms:30 milk:60 | lux vol au vent | plate
`);
X('New Caledonia', 'New Caledonian', TE, `
Bougna with fish | yam:120 sweet_potato:80 fish:100 coconut_milk:60 | fish bougna | portion
Beef stew with rice, New Caledonian | beef:130 tomato:40 onion:20 rice:150 | caledonian beef stew | plate
Salade de papaye verte | papaya:150 lime:10 chili:2 onion:10 | green papaya salad caledonia | bowl
Crevettes à la vanille | shrimp:150 cream:30 butter:10 | caledonian vanilla prawns | portion
`);
X('Oman', 'Omani', AS, `
Kabsa (Omani) | rice:220 chicken_thigh:130 tomato:40 onion:30 oil:12 | omani kabsa | plate
Mushaltat | flour:70 butter:20 honey:15 | omani layered pastry | slice
Omani lentil soup | red_lentils:80 onion:20 cumin:1 lemon:5 water:250 | shorbat adas omani | bowl
Qabooli laham | rice:200 lamb:120 chickpeas:30 raisins:10 | omani qabooli | plate
Khubz rakhal with honey | flour:40 honey:15 | omani thin bread honey | serving
`);
X('Uruguay', 'Uruguayan', SA, `
Asado de tira | ribs:200 | uruguayan short ribs | portion
Milanesa a la napolitana (Uruguayan) | beef:150 breadcrumbs:20 egg:15 oil:15 marinara:40 mozzarella:30 | uruguayan milanesa | portion
Torta frita with mate | flour:60 oil:15 green_tea:200 | torta frita and mate | serving
Ñoquis (Uruguayan, 29th) | gnocchi:220 marinara:80 parmesan:10 | uruguayan gnocchi | plate
Capelettis a la Caruso | pasta:180 ham_slice:20 cream:40 mushrooms:30 parmesan:10 | caruso sauce pasta | plate
Pascualina con huevo | pie_crust:70 spinach:120 egg:40 ricotta:20 | uruguayan pascualina | slice
Fainá (Uruguayan) | chickpea_flour:60 olive_oil:12 water:90 | uruguayan faina | slice
Choripán (Uruguayan) | sausage:100 baguette:80 | uruguay chorizo bread | sandwich
Pancho | sausage:60 roll:50 mustard:5 ketchup:10 | uruguayan hot dog | hot dog
Bizcochos with dulce de leche | croissant:50 condensed:20 | uruguayan pastries dulce | pastry
Postre chajá | sponge:50 meringue:10 peach:40 cream:30 condensed:10 | chaja dessert | slice
Arroz con leche (Uruguayan) | rice:50 milk:180 sugar:18 sp_cinnamon:0.5 | uruguayan rice pudding | bowl
`);
X('Belarus', 'Belarusian', EUR, `
Babka with sour cream | potato:200 egg:20 bacon:20 sour_cream:30 | belarus potato babka | slice
Kalduny with mushrooms | flour:50 potato:80 mushrooms:40 sour_cream:20 | mushroom kalduny | serving (3)
Mokanka | cottage:60 sour_cream:30 milk:50 bread:40 | belarus cheese dip | bowl
Halubtsy (Belarusian) | cabbage_cooked:120 pork_mince:60 rice:30 | belarus cabbage rolls | serving (3)
Syrniki with sour cream (Belarus) | cottage:120 flour:20 egg:20 oil:10 sour_cream:30 | belarus syrniki | serving (3)
`);
X('Curaçao', 'Curaçaoan', TE, `
Keshi yena (Curaçao) | gouda:60 chicken_meat:80 olives:10 raisins:8 | curacao keshi yena | portion
Kabritu stoba | goat:150 tomato:40 onion:20 | curacao goat stew | bowl
Sòpi di pisca | fish:120 potato:60 water:250 | curacao fish soup | bowl
Pastechi with meat | flour:50 oil:15 beef_mince:40 | curacao pastechi | piece
Arepa di pampuna | pumpkin:80 flour:30 sugar:10 oil:12 | pumpkin pancakes curacao | serving (3)
`);
X('Eritrea', 'Eritrean', AF, `
Zigni beef with injera | beef:130 onion:50 butter:12 chili_powder:4 flour:120 | eritrean zigni injera | plate
Hamli | spinach:150 onion:20 oil:10 | eritrean greens | portion
Fata (Eritrean) | bread:60 fava:120 yogurt:40 chili_powder:2 | eritrean fata | bowl
Kitcha with tea | flour:80 black_tea:200 sugar:10 | kitcha and shai | serving
Honey bread, Eritrean | flour:70 honey:15 | eritrean honey bread | slice
`);
X('French Polynesia', 'Tahitian', TE, `
Poulet fafa | chicken_thigh:150 spinach:100 coconut_milk:60 | tahitian chicken taro leaves | bowl
Chao men (Tahiti) | egg_noodles:150 chicken_meat:50 shrimp:30 cabbage:40 soy:10 | tahitian chow mein | plate
Ma'a tahiti plate | pork_shoulder:80 breadfruit:100 fish:60 coconut_milk:30 | tahitian feast plate | plate
Firi firi with coffee | flour:50 coconut_milk:25 sugar:10 oil:15 coffee:150 | tahiti breakfast | serving
`);
X('Grenada', 'Grenadian', NA, `
Grenadian callaloo with dumplings | spinach:120 coconut_milk:50 flour:50 | callaloo dumplings grenada | plate
Saltfish souse | salt_cod:80 cucumber:40 lime:10 onion:15 | grenada saltfish souse | portion
Grenadian bakes and buljol | flour:70 oil:15 salt_cod:60 tomato:30 | bakes and buljol | plate
Nutmeg-spiced rice pudding | rice:50 milk:180 sugar:18 sp_nutmeg:0.5 | grenada rice pudding | bowl
`);
X('Guadeloupe', 'Guadeloupean', TE, `
Bokit au poulet | flour:70 oil:15 chicken_meat:60 lettuce:15 | chicken bokit | sandwich
Dombré aux crevettes | flour:60 shrimp:80 tomato:40 | guadeloupe dombre prawns | plate
Fricassée de chatrou-style octopus | squid:150 tomato:40 onion:20 rice:150 | guadeloupe octopus | plate
Gratin de christophine | chayote:200 milk:60 cheddar:25 | guadeloupe chayote gratin | portion
Tourment d'amour | pie_crust:40 coconut_meat:25 sugar:20 egg:10 | les saintes tart | tart
`);
X('Kuwait', 'Kuwaiti', AS, `
Jireesh with chicken | bulgur:80 chicken_meat:60 yogurt:40 | kuwaiti jireesh chicken | bowl
Gabout (Kuwaiti) | flour:60 lamb:80 tomato:40 | kuwaiti stuffed dumplings | bowl
Kuwaiti chicken biryani | rice:200 chicken_thigh:120 yogurt:30 oil:12 | kuwaiti biryani | plate
Zubaidi with rice | fish:170 rice:180 | kuwaiti pomfret | plate
Gers ogaily (Kuwaiti) | flour:35 sugar:20 egg:20 sp_cardamom:0.5 | kuwaiti saffron cake | slice
`);
X('Madagascar', 'Malagasy', AF, `
Lasopy | beef:80 carrots:40 potato:60 leeks:30 water:250 | malagasy soup | bowl
Hen'omby ritra | beef:150 onion:30 garlic:3 rice:150 | malagasy simmered beef | plate
Trondro gasy | fish:150 tomato:50 onion:20 rice:150 | malagasy fish | plate
Tsaramaso | kidney:150 tomato:40 pork_shoulder:40 rice:150 | malagasy beans | plate
Sakay | chili:20 garlic:5 ginger:5 oil:10 | malagasy chili paste | teaspoon
`);
X('Mongolia', 'Mongolian', AS, `
Bansh (Mongolian) | flour:50 lamb_mince:50 onion:15 | mongolian small dumplings | serving (8)
Tsuivan with beef | egg_noodles:180 beef:80 carrots:30 cabbage:40 oil:10 | beef tsuivan | plate
Budaatai huurga | rice:180 beef:80 carrots:30 onion:20 oil:10 | mongolian fried rice | plate
Mutton soup, Mongolian | lamb:100 potato:60 carrots:30 water:250 | mongolian mutton soup | bowl
Aaruul | yogurt:60 | dried curd | serving
`);
X('North Macedonia', 'Macedonian', EUR, `
Komplet lepinja | flour:80 egg:50 feta:30 cream:20 | komplet lepinja | piece
Polneti piperki | red_pepper:150 rice:60 beef_mince:50 tomato:40 | macedonian stuffed peppers | serving (2)
Shopska (Macedonian) | tomato:100 cucumber:80 red_pepper:40 feta:30 | macedonian shopska | bowl
Kifli (Macedonian) | flour:50 butter:10 milk:20 | macedonian crescents | serving (2)
`);
X('Saint Vincent and the Grenadines', 'Vincentian', NA, `
Buljol (Vincentian) | salt_cod:80 tomato:40 onion:20 oil:8 | vincy buljol | portion
Pelau (Vincentian) | rice:200 chicken_thigh:100 kidney:50 coconut_milk:30 | vincy pelau | plate
Fried jackfish | fish:170 flour:15 oil:15 | vincy fried jackfish | portion
Arrowroot porridge | tapioca:30 milk:200 sugar:15 | vincy arrowroot porridge | bowl
`);
X('Slovenia', 'Slovenian', EUR, `
Jota with sausage | sauerkraut:80 kidney:80 potato:60 sausage:40 water:250 | jota slovenian sausage | bowl
Ajdovi žganci with sauerkraut | buckwheat:180 butter:10 sauerkraut:80 | buckwheat spoonbread cabbage | plate
Kremšnita (Bled) | puff_pastry:40 milk:80 egg:15 sugar:15 cream:20 | bled cream cake | piece
Matevž with sausage | kidney:120 potato:100 sausage:60 | bean potato mash sausage | plate
Obara | chicken_meat:80 pork_shoulder:40 potato:60 carrots:30 water:200 | slovenian stew | bowl
`);
X('Tuvalu', 'Tuvaluan', OC, `
Palusami with fish (Tuvalu) | spinach:120 coconut_milk:70 fish:60 | tuvalu palusami fish | portion
Fried breadfruit with fish | breadfruit:150 oil:12 fish:100 | tuvalu breadfruit fish | plate
Coconut toddy porridge | rice:60 coconut_milk:40 sugar:10 water:150 | tuvalu porridge | bowl
`);
X('Angola', 'Angolan', AF, `
Funje com feijão | cassava_cooked:200 kidney:120 palm_oil:10 | funje and beans | plate
Moamba de peixe com funje | fish:150 palm_oil:20 okra:40 cassava_cooked:150 | fish moamba funje | plate
Kitaba | peanuts:40 chili:2 | angolan peanut paste | portion
Chicken stew, Angolan | chicken_thigh:150 tomato:40 onion:20 rice:150 | angolan chicken stew | plate
Bolo de ginguba | flour:30 peanuts:25 sugar:20 butter:12 egg:15 | peanut cake angola | slice
`);
X('Armenia', 'Armenian', AS, `
Ghapama with rice and fruit | pumpkin:200 rice:60 dates:15 raisins:15 butter:10 | armenian ghapama | portion
Tolma with cabbage | cabbage_cooked:120 beef_mince:60 rice:30 | cabbage tolma | serving (3)
Ishli kufta | bulgur:60 beef_mince:70 walnuts:10 oil:15 | stuffed kufta | serving (3)
Lahmajun (Armenian) | flour:70 beef_mince:50 tomato:30 onion:15 | armenian lahmajun | piece
Zhingyalov hats with greens | flour:60 spinach:80 parsley:10 oil:8 | karabakh herb bread | piece
Nazook | flour:30 butter:15 sugar:15 | armenian nazook | serving (2)
`);
X('Bhutan', 'Bhutanese', AS, `
Ema datshi with red rice | chili:100 cheddar:40 brown_rice:150 | ema datshi rice | plate
Shakam paa | beef:100 radish:60 chili:10 | dried beef with radish | portion
Momo (Bhutanese cheese) | flour:60 cheddar:40 cabbage:30 | bhutanese cheese momo | serving (6)
Hoentay | buckwheat:0 flour:60 spinach:40 cheddar:30 | buckwheat dumplings bhutan | serving (4)
Puta | soba:180 butter:10 | buckwheat noodles bhutan | plate
`);
X('El Salvador', 'Salvadoran', NA, `
Pupusas de chicharrón | masa:120 pork_shoulder:50 | pork pupusas | serving (2)
Sopa de res (Salvadoran) | beef:100 corn:50 yam:50 cabbage:40 water:250 | salvadoran beef soup | bowl
Pollo encebollado | chicken_thigh:150 onion:60 tomato:30 rice:150 | onion chicken salvador | plate
Tamales pisques | masa:100 kidney:40 | bean tamales salvador | serving (2)
Pan con pavo | roll:90 turkey:90 tomato:30 cucumber:20 | salvadoran turkey sandwich | sandwich
Atol shuco | cornmeal:40 kidney:20 water:250 | black corn atole | cup
Semita | flour:50 sugar:15 butter:12 jam:20 | salvadoran semita | slice
`);
X('Honduras', 'Honduran', NA, `
Sopa de caracol with rice | clams:100 coconut_milk:100 yam:50 rice:120 | honduran conch soup rice | bowl
Pastelitos hondureños de carne | masa:60 beef_mince:40 rice:15 oil:15 | honduran meat pastelitos | serving (3)
Tapado olanchano | beef:80 green_plantain:80 cassava_cooked:60 coconut_milk:60 | olancho tapado | bowl
Plátanos fritos con frijoles y crema | plantain_fried:120 refried:60 sour_cream:20 | honduran plantain beans | plate
Rosquillas en miel | cornmeal:40 feta:20 brown_sugar:20 | honduran rosquillas honey | serving (4)
Horchata hondureña | rice:30 milk:100 sugar:20 sp_cinnamon:0.5 water:150 | honduran horchata | glass
`);
X('Mozambique', 'Mozambican', AF, `
Caril de amendoim with chicken | chicken_thigh:140 peanut_butter:35 tomato:40 rice:150 | peanut curry mozambique | plate
Badjia | cowpeas:100 oil:15 onion:10 | mozambique bean fritters | serving (4)
Prego (Mozambican) | roll:80 beef_sirloin:90 garlic:3 chili:2 | mozambican prego | sandwich
Bolo de mandioca | cassava:100 coconut_milk:40 sugar:20 egg:15 | cassava cake mozambique | slice
`);
X('Palau', 'Palauan', OC, `
Palauan chicken with taro | chicken_thigh:150 taro:120 coconut_milk:40 | palau chicken taro | plate
Kesoes | taro:150 coconut_milk:40 sugar:10 | palauan taro pudding | portion
Palauan fish soup with coconut | fish:120 coconut_milk:50 water:200 | palau coconut fish soup | bowl
`);
X('Panama', 'Panamanian', NA, `
Sancocho de gallina (Panamanian) | chicken_thigh:120 yam:100 corn:40 coriander:5 water:250 | panama hen sancocho | bowl
Ceviche panameño | fish:120 lime:20 onion:20 chili:3 | panamanian ceviche | cup
Arroz con pollo y ensalada de papa | rice:180 chicken_thigh:80 potato:80 mayo:15 beets:20 | panama sunday plate | plate
Tortilla de maíz con huevo | masa:80 oil:10 egg_fried:50 | panama tortilla egg | plate
Pescado frito con patacones | fish:170 oil:15 green_plantain:150 | panama fried fish patacones | plate
Bienmesabe panameño | rice:40 milk:150 sugar:20 | panama sweet rice | bowl
`);
X('Qatar', 'Qatari', AS, `
Thareed (Qatari) | bread:60 lamb:80 zucchini:40 tomato:40 water:200 | qatari thareed | bowl
Madrouba (Qatari) | rice:100 chicken_meat:60 butter:10 water:150 | qatari madrouba | bowl
Saloona (Qatari) | lamb:100 potato:60 tomato:50 zucchini:40 | qatari saloona | bowl
Luqaimat (Qatari) | flour:40 oil:15 molasses:20 | qatari luqaimat | serving (5)
`);
X('Rwanda', 'Rwandan', AF, `
Akabenzi | pork_belly:150 chili:3 | rwandan pork | portion
Ibirayi | potato:200 oil:12 | rwandan fried potatoes | portion
Imboga with rice | spinach:120 kidney:60 tomato:30 rice:150 | rwandan vegetables rice | plate
Ugali with beans (Rwanda) | cornmeal:110 water:220 kidney:120 | rwandan ugali beans | plate
Mandazi (Rwandan) | flour:60 sugar:10 oil:15 | rwandan mandazi | serving (2)
`);
X('Saint Kitts and Nevis', 'Kittitian', NA, `
Saltfish with spicy plantains and coconut dumplings | salt_cod:70 plantain_fried:100 flour:50 coconut_meat:15 | kittitian national dish | plate
Conch stew (St Kitts) | clams:150 tomato:40 onion:20 | kittitian conch stew | bowl
Johnny cakes (St Kitts) | flour:60 oil:15 | kittitian johnny cakes | serving (2)
Sweet potato pudding, Kittitian | sweet_potato:120 coconut_milk:40 sugar:15 | kittitian sweet potato pudding | slice
`);
X('Slovakia', 'Slovak', EUR, `
Halušky s kapustou | potato:150 flour:50 sauerkraut:80 bacon:15 | sauerkraut halusky | plate
Zemiakové placky | potato:150 flour:20 egg:20 oil:20 garlic:3 | slovak potato pancakes | serving (3)
Kapustnica with mushrooms (Christmas) | sauerkraut:120 sausage:40 mushrooms:30 prunes:10 water:250 | christmas cabbage soup | bowl
Parené buchty | flour:60 sugar:10 jam:20 butter:10 | steamed buns slovakia | serving (2)
Šišky | flour:50 sugar:10 oil:15 jam:15 | slovak doughnuts | serving (2)
`);
X('Suriname', 'Surinamese', SA, `
Pom (with chicken) | taro:150 chicken_thigh:100 oj:10 | surinamese pom chicken | portion
Roti kip | flour:80 oil:10 chicken_thigh:100 potato:60 green_beans:40 curry:3 | surinamese roti chicken | plate
Bami goreng (Surinamese) | egg_noodles:180 chicken_meat:60 cabbage:40 soy:12 | surinamese bami | plate
Nasi goreng (Surinamese) | rice:220 chicken_meat:60 soy:12 oil:10 egg_fried:50 | surinamese nasi | plate
Saoto soep | chicken_meat:70 rice_noodles:40 bean_sprouts:30 potato:40 stock:250 | surinamese saoto | bowl
Bojo | cassava:100 coconut_meat:30 sugar:25 raisins:10 | cassava coconut cake | slice
`);
X('The Bahamas', 'Bahamian', NA, `
Chicken souse with johnnycake | chicken_meat:120 potato:60 lime:15 flour:50 butter:8 water:200 | bahamian souse breakfast | bowl
Steamed conch | clams:150 tomato:40 onion:20 green_pepper:20 | bahamian steamed conch | portion
Bahamian macaroni and cheese | pasta:150 cheddar:50 egg:20 evaporated:40 | bahamian baked mac | slice
Grilled snapper, Bahamian | fish:180 lime:8 butter:8 | bahamian grilled snapper | portion
Benny cake | sesame:30 sugar:25 | bahamian sesame candy | piece
`);
X('Albania', 'Albanian', EUR, `
Tavë me presh | leeks:150 rice:40 olive_oil:12 | leek casserole albania | portion
Pispili | cornmeal:60 spinach:80 feta:30 oil:10 | albanian cornbread greens | slice
Trahana (Albanian) | flour:30 yogurt:40 water:200 butter:8 | albanian trahana soup | bowl
Kabuni | rice:60 lamb:40 raisins:15 sugar:15 butter:10 | albanian sweet rice | bowl
`);
X('Benin', 'Beninese', AF, `
Amiwo with chicken (Beninese) | cornmeal:100 tomato_paste:20 chicken_thigh:100 oil:15 | benin red corn paste chicken | plate
Sauce d'arachide béninoise | peanut_butter:35 fish:60 tomato:40 rice:150 | benin peanut sauce | plate
Gboma with akassa | spinach:120 palm_oil:15 fish:60 cornmeal:80 water:150 | gboma akassa | plate
Atchomon | flour:50 sugar:10 oil:15 | benin crunchy doughnuts | handful
`);
X('Nicaragua', 'Nicaraguan', NA, `
Gallo pinto with eggs and cheese | rice:150 kidney:100 oil:10 egg_fried:50 feta:30 | nica breakfast | plate
Carne asada nicaragüense | beef:150 rice:120 kidney:60 cabbage:40 | nica carne asada plate | plate
Sopa de queso | cornmeal:40 feta:40 milk:80 water:150 | nicaraguan cheese soup | bowl
Tres leches (Nicaraguan) | sponge:60 milk:40 condensed:30 evaporated:30 | nica tres leches | slice
Buñuelos de yuca | cassava:100 feta:20 egg:10 oil:15 sugar:10 | nica yuca bunuelos | serving (3)
`);
X('Solomon Islands', 'Solomon Islander', OC, `
Solomon chicken curry | chicken_thigh:140 coconut_milk:60 curry:4 rice:150 | solomon chicken curry | plate
Roasted kumara with coconut | sweet_potato:200 coconut_milk:40 | solomon kumara | plate
Tuna and rice (Solomon) | tuna:100 rice:180 | solomon tuna rice | plate
`);
X('Timor-Leste', 'Timorese', AS, `
Tukir with chicken | chicken_thigh:150 cassava_cooked:80 lemongrass:3 | timorese tukir chicken | plate
Budu | tomato:100 lime:10 chili:3 | timorese tomato relish | portion
Feijoada timorense | kidney:150 pork_shoulder:40 rice:150 | timor feijoada | plate
Batar da'an (vegan) | corn:120 pumpkin:100 kidney:60 | timorese corn stew vegan | bowl
`);
X('Montenegro', 'Montenegrin', EUR, `
Kačamak with kajmak | cornmeal:60 potato:60 cream:25 feta:20 | montenegrin kacamak kajmak | bowl
Popeci | veal:130 ham:20 swiss:20 breadcrumbs:20 oil:15 | montenegrin popeci | portion
Brav u mlijeku | lamb:150 milk:120 potato:80 | lamb in milk | bowl
Priganice with cheese | flour:60 oil:15 feta:30 | priganice cheese | serving (4)
`);
X('Seychelles', 'Seychellois', AF, `
Kari bourzwa | fish:150 coconut_milk:60 curry:4 rice:150 | seychelles red snapper curry | plate
Papaya chutney, Seychellois | papaya:120 lime:10 chili:2 onion:10 | seychelles papaya salad | portion
Grilled fish with creole sauce | fish:170 tomato:50 onion:20 oil:8 | seychelles grilled fish | portion
Nougat coco | coconut_meat:40 sugar:25 | seychelles coconut nougat | piece
`);
X('Uganda', 'Ugandan', AF, `
Luwombo with beef | beef:150 peanut_butter:20 tomato:40 green_plantain:150 | beef luwombo | plate
Kalo | millet:150 water:150 | millet bread uganda | portion
Ugandan fish stew (tilapia) | fish:170 tomato:60 onion:20 oil:10 cornmeal:100 water:200 | tilapia stew posho | plate
Roasted groundnuts, Ugandan | peanuts:40 | roasted g-nuts uganda | handful
Kabalagala | banana:80 flour:40 oil:15 | ugandan banana pancakes | serving (4)
`);
X('Western Sahara', 'Sahrawi', TE, `
Sahrawi lentils with bread | lentils:180 onion:20 tomato:30 oil:8 flour:60 | sahrawi lentil plate | plate
Sahrawi rice with lamb | rice:200 lamb:100 onion:30 oil:12 | sahrawi lamb rice | plate
Zrig (Sahrawi) | yogurt:200 sugar:15 water:100 | sahrawi milk drink | glass
`);
X('Bulgaria', 'Bulgarian', EUR, `
Kyufte | beef_mince:70 pork_mince:50 onion:20 | bulgarian meatballs | serving (2)
Tarator with walnuts | yogurt:150 cucumber:80 walnuts:15 dill:2 water:60 | bulgarian tarator walnuts | bowl
Sirene po shopski | feta:80 tomato:60 egg:50 red_pepper:30 butter:10 | shopska baked cheese | portion
Yaitsa po panagyurski | egg_poached:100 yogurt:100 feta:20 butter:10 | panagyurishte eggs | plate
Bob chorba | kidney:150 carrots:30 onion:20 mint:2 water:250 | bulgarian bean soup | bowl
Kozunak | flour:50 sugar:15 butter:12 egg:15 raisins:10 | bulgarian easter bread | slice
`);
X('Cambodia', 'Cambodian', AS, `
Prahok ktis | pork_mince:80 coconut_milk:80 fish_sauce:5 cucumber:40 | prahok dip | portion
Cha kroeung sach ko | beef:130 lemongrass:5 green_beans:40 oil:10 | lemongrass beef stir fry | plate
Nom pang pate | baguette:80 ham_slice:30 pickles:20 cucumber:20 | khmer baguette | sandwich
Ansam chek | sticky_rice:100 banana:60 coconut_milk:20 | banana sticky rice cake | parcel
Bobor | rice:60 chicken_meat:50 ginger:3 water:300 | khmer rice porridge | bowl
`);
X('Cyprus', 'Cypriot', EUR, `
Koupepia (Cypriot) | rice:50 beef_mince:60 tomato:40 | cypriot stuffed vine leaves | serving (6)
Halloumi and lountza sandwich | pita:70 halloumi:50 ham_slice:40 tomato:20 | halloumi lountza | sandwich
Tavas | lamb:150 potato:80 onion:30 tomato:40 | cypriot tavas | portion
Gemista (Cypriot) | tomato:150 zucchini:80 rice:50 beef_mince:40 | cypriot stuffed vegetables | serving (2)
Loukoumades (Cypriot) | flour:40 oil:15 honey:20 | cypriot honey balls | serving (5)
`);
X('Jordan', 'Jordanian', AS, `
Mansaf with jameed | lamb:150 rice:200 yogurt:120 almonds:10 | jordanian mansaf jameed | plate
Shrak bread with labneh | flour:60 yogurt:60 olive_oil:8 | shrak labneh | serving
Kubbeh bil laban (Jordanian) | bulgur:50 beef_mince:60 yogurt:150 | jordanian kubbeh yogurt | bowl
Hummus and falafel plate (Amman) | chickpeas:150 tahini:20 olive_oil:10 pita:60 | amman breakfast | plate
Muhallabia (Jordanian) | milk:150 sugar:15 cornstarch:12 pistachio:5 | jordanian milk pudding | cup
`);
X('Laos', 'Lao', AS, `
Tam mak hoong with sticky rice | papaya:150 tomato:30 lime:10 fish_sauce:8 sticky_rice:120 | lao papaya salad rice | plate
Ping gai | chicken_leg:200 lemongrass:3 garlic:3 | lao grilled chicken | portion
Khao piak khao | rice:60 chicken_meat:60 ginger:3 water:300 | lao rice porridge | bowl
Jeow bong | chili:20 garlic:5 brown_sugar:5 | lao chili paste | tablespoon
Lao baguette with pâté | baguette:80 liver:30 cucumber:20 carrots_raw:20 | khao jee pate | sandwich
`);

// ======================= ROUND 7: BREAKFASTS AND SNACKS, COUNTRY BY COUNTRY =======================
X('Portugal', 'Portuguese', EUR, `
Galão with torrada | coffee:60 milk:150 bread:80 butter:12 | portuguese breakfast | serving
Pão com manteiga e queijo | roll:60 butter:8 gouda:25 | bread butter cheese | serving
Pastel de nata with bica | puff_pastry:30 milk:40 egg:15 sugar:12 coffee:40 | nata and espresso | serving
Tremoços | fava:80 salt:1 | lupin beans snack | bowl
`);
X('Ireland', 'Irish', EUR, `
Porridge with brown sugar and cream | oats:50 water:200 brown_sugar:10 cream:20 | irish porridge cream | bowl
Boxty with egg | potato:120 flour:25 milk:30 butter:10 egg_fried:50 | boxty breakfast | plate
Scones with butter and jam (Irish) | flour:50 butter:15 milk:20 jam:20 | irish scones | scone
`);
X('Belgium', 'Belgian', EUR, `
Pistolet with ham and cheese | roll:60 ham_slice:30 gouda:20 butter:5 | belgian breakfast roll | roll
Cramique | flour:50 raisins:15 butter:10 sugar:8 | raisin brioche | slice
Couque suisse | flour:40 butter:12 milk:30 egg:10 sugar:10 dark_choc:8 | belgian pastry | pastry
`);
X('Switzerland', 'Swiss', EUR, `
Gipfeli with coffee | croissant:60 coffee:150 milk:30 | swiss croissant | serving
Swiss breakfast plate | bread:60 butter:10 jam:15 swiss:30 | swiss zmorge | plate
Ovomaltine-style malted milk | milk:250 cocoa_powder:8 sugar:10 oats:5 | malt drink | glass
`);
X('Austria', 'Austrian', EUR, `
Wiener Frühstück | roll:60 butter:10 jam:20 egg_boiled:50 coffee:150 | viennese breakfast | serving
Topfengolatsche | puff_pastry:50 cottage:40 sugar:10 | quark pastry | pastry
Kipferl | flour:40 butter:12 sugar:6 | austrian crescent | piece
`);
X('Hungary', 'Hungarian', EUR, `
Zsíros kenyér-style bread with lard and onion | bread:60 lard:15 onion:15 paprika:1 | bread with lard | serving
Tojásrántotta | egg:120 onion:20 green_pepper:20 lard:8 | hungarian scrambled eggs | plate
Túrós batyu | puff_pastry:50 cottage:50 sugar:10 raisins:5 | quark pastry hungary | pastry
Pogácsa with cheese | flour:50 butter:15 cheddar:20 | hungarian scones | serving (3)
`);
X('Czechia', 'Czech', EUR, `
Rohlík s máslem a šunkou | roll:60 butter:8 ham_slice:30 | czech roll with ham | serving
Vajíčková pomazánka on bread | egg_boiled:60 butter:10 mustard:3 bread:50 | egg spread czech | serving
Bábovka | flour:40 sugar:20 butter:15 egg:15 cocoa_powder:3 | czech marble cake | slice
`);
X('Romania', 'Romanian', EUR, `
Mămăliguță cu ou și brânză | cornmeal:60 water:150 egg_fried:50 feta:30 | polenta with egg and cheese | plate
Covrigi with tea | flour:70 sesame:5 black_tea:200 | pretzel and tea | serving
Pâine cu zacuscă | bread:60 eggplant:40 red_pepper:30 oil:8 | zacusca breakfast | serving
`);
X('Ukraine', 'Ukrainian', EUR, `
Buterbrod with salo | rye_bread:50 pork_belly:25 garlic:2 | salo sandwich | piece
Ukrainian breakfast eggs with sausage | egg_fried:100 sausage:60 bread:40 | ukrainian breakfast | plate
Kasha manna (Ukrainian) | semolina:40 milk:200 sugar:10 butter:5 | semolina porridge ukraine | bowl
Pampushky with honey | flour:60 oil:10 honey:15 | sweet pampushky | serving (2)
`);
X('Georgia', 'Georgian', AS, `
Khachapuri penovani | puff_pastry:70 mozzarella:40 feta:20 | puff pastry khachapuri | piece
Chvishtari | cornmeal:60 feta:40 egg:10 butter:8 | cheese corn cake | piece
Matsoni with honey | yogurt:200 honey:15 | georgian yogurt honey | bowl
`);
X('Armenia', 'Armenian', AS, `
Armenian breakfast plate | bread:60 feta:40 tomato:50 cucumber:50 parsley:5 | armenian breakfast | plate
Ponchik | flour:50 sugar:10 oil:15 milk:40 | armenian custard doughnut | doughnut
Sujukh | walnuts:20 raisins:20 | walnut grape sweet | piece
`);
X('Azerbaijan', 'Azerbaijani', AS, `
Azerbaijani breakfast with tea | bread:60 feta:40 butter:10 honey:15 black_tea:200 | azeri breakfast | serving
Kuku with herbs and bread | egg:100 spinach:40 parsley:10 oil:8 bread:40 | azeri kuku breakfast | plate
Badambura | flour:30 butter:12 almonds:15 sugar:15 | almond pastry azerbaijan | piece
`);
X('Uzbekistan', 'Uzbek', AS, `
Uzbek non with green tea | flour:80 green_tea:250 | non and choy | serving
Somsa (Uzbek tandir) | flour:60 lamb_mince:50 onion:20 butter:8 | tandir somsa | piece
Uzbek dried fruit and nuts | raisins:20 apricot_dried:20 walnuts:15 | quruq meva | handful
`);
X('Kazakhstan', 'Kazakh', AS, `
Kazakh breakfast with baursak and kaymak | flour:50 oil:12 cream:20 jam:15 black_tea:150 milk:50 | kazakh dastarkhan breakfast | serving
Irimshik | cottage:40 sugar:5 | sweet curd snack | serving
`);
X('Saudi Arabia', 'Saudi', AS, `
Saudi breakfast plate | fava:120 egg_fried:50 flour:60 feta:30 olives:15 | saudi ful and eggs | plate
Tamees with cheese | flour:70 feta:30 honey:10 | tamees bread | serving
Dates with Arabic coffee | dates:40 coffee:100 sp_cardamom:0.5 | gahwa and dates | serving
`);
X('United Arab Emirates', 'Emirati', AS, `
Regag with cheese and egg | flour:40 egg:50 feta:20 | emirati regag | serving
Khameer with date syrup | flour:60 sugar:10 milk:30 molasses:15 | khameer dibs | piece
`);
X('Jordan', 'Jordanian', AS, `
Jordanian breakfast spread | hummus:60 fava:60 falafel_alt:0 chickpeas:40 oil:10 pita:70 | jordanian falafel breakfast | plate
Zaatar manaeesh (Jordanian) | flour:80 olive_oil:15 sp_thyme:3 sesame:3 | jordanian manakish | piece
`);
X('Syria', 'Syrian', AS, `
Syrian fatteh breakfast | chickpeas:120 pita:40 yogurt:80 tahini:10 | syrian breakfast fatteh | bowl
Ka'ak Halabi | flour:50 sesame:5 sp_anise:0.5 | aleppo biscuit rings | serving (3)
`);
X('Iraq', 'Iraqi', AS, `
Kahi with geymar and date syrup | flour:60 butter:20 cream:30 molasses:15 | iraqi breakfast kahi | serving
Iraqi eggs and tomato | egg:100 tomato:100 oil:10 bread:50 | iraqi breakfast eggs | plate
`);
X('Yemen', 'Yemeni', AS, `
Fatoot | bread:60 egg:100 butter:10 tomato:30 | yemeni egg bread scramble | plate
Malawah with honey | flour:80 butter:20 honey:15 | malawah breakfast | piece
`);
X('Bangladesh', 'Bangladeshi', AS, `
Paratha with egg (Bangladeshi) | flour:80 ghee:12 egg:50 | dim porota | plate
Khichuri with fried egg and pickle | rice:80 lentils:50 egg_fried:50 oil:10 | breakfast khichuri | plate
Jhal muri | rice:40 peanuts:15 onion:15 chili:2 mustard:3 | spicy puffed rice | bowl
Singara and tea | flour:50 potato:60 oil:15 black_tea:150 milk:40 sugar:8 | shingara cha | serving
`);
X('Sri Lanka', 'Sri Lankan', AS, `
Coconut roti with lunu miris | flour:60 coconut_meat:30 onion:15 chili:3 | pol roti sambol | serving (2)
Pittu with coconut milk | rice_flour:80 coconut_meat:20 coconut_milk:60 | pittu | plate
Milk toffee, Sri Lankan | condensed:40 sugar:15 cashews:8 | sri lankan milk toffee | serving (3)
Murukku (Sri Lankan) | rice_flour:30 chickpea_flour:10 oil:12 | sri lankan murukku | handful
`);
X('Nepal', 'Nepali', AS, `
Sel roti with achar | rice_flour:60 sugar:15 oil:15 potato:40 | sel roti breakfast | serving
Nepali tea with biscuits | black_tea:150 milk:80 sugar:10 shortbread:20 | chiya and biscuits | serving
Chana chatpate | chickpeas:80 rice:30 onion:15 lemon:5 chili:2 | nepali street snack | bowl
`);
X('Myanmar', 'Burmese', AS, `
Nan pyar with pe pyot | flour:70 kidney:80 oil:8 | naan with boiled peas | plate
Burmese milk tea with samosa | black_tea:150 condensed:30 flour:40 potato:40 oil:12 | lahpet yay and samusa | serving
Mont lin ma yar | rice_flour:40 egg:20 spring_onion:5 oil:8 | husband and wife snack | serving (6)
`);
X('Cambodia', 'Cambodian', AS, `
Bai sach chrouk with egg | pork_loin:100 rice:180 egg_fried:50 | khmer breakfast egg | plate
Num kong | rice_flour:40 sugar:10 oil:12 | khmer ring doughnut | piece
Grilled corn with scallion oil | corn:150 spring_onion:10 oil:8 | pot ang | cob
`);
X('Laos', 'Lao', AS, `
Khao piak sen breakfast bowl | rice_noodles:150 chicken_meat:60 stock:300 | lao breakfast noodles | bowl
Khao niao with jeow and egg | sticky_rice:120 egg_fried:50 tomato:30 chili:3 | lao sticky rice breakfast | plate
Khao tom (Lao banana sticky rice) | sticky_rice:100 banana:60 coconut_milk:20 | lao banana rice cake | parcel
`);
X('Malaysia', 'Malaysian', AS, `
Nasi lemak bungkus (small) | rice:130 coconut_milk:30 peanuts:10 egg_boiled:25 cucumber:15 chili:3 | wrapped nasi lemak | packet
Roti canai with curry and teh tarik | flour:80 ghee:12 lentils:80 black_tea:150 condensed:25 | mamak breakfast | serving
Half-boiled eggs with soy | egg:100 soy:5 sp_pepper:0.5 | telur separuh masak | serving (2)
Curry puff | flour:50 potato:50 chicken_meat:20 oil:15 curry:2 | karipap | serving (2)
Pisang goreng (Malaysian) | banana:120 flour:25 oil:15 | malaysian fried banana | serving (2)
`);
X('Singapore', 'Singaporean', AS, `
Prata kosong with sugar | flour:70 ghee:10 sugar:10 | plain prata sugar | piece
Soft-boiled eggs and kopi | egg:100 soy:5 coffee:150 condensed:20 | kopi and eggs | serving
Curry puff (Singapore) | flour:50 potato:50 chicken_meat:20 oil:15 curry:2 | singapore curry puff | serving (2)
`);
X('Taiwan', 'Taiwanese', AS, `
Dan bing with soy milk | flour:50 egg:50 oil:10 soy_milk:250 | taiwanese breakfast set | serving
Turnip cake (Taiwanese) | rice_flour:60 radish:80 oil:10 | lo bo gao taiwan | serving (2)
Pepper bun | flour:60 pork_mince:40 spring_onion:10 sp_pepper:1 | hu jiao bing | bun
Sweet potato balls | sweet_potato:60 tapioca:30 oil:12 | qq balls | serving
`);
X('Mongolia', 'Mongolian', AS, `
Suutei tsai with boortsog | green_tea:150 milk:100 flour:40 oil:10 | mongolian breakfast | serving
Khuushuur (small) | flour:40 lamb_mince:40 oil:12 | mini khuushuur | serving (2)
`);
X('Senegal', 'Senegalese', AF, `
Café Touba with tapalapa bread | coffee:150 sugar:12 baguette:80 | senegal breakfast | serving
Bouillie de mil (Senegal) | millet:50 milk:150 sugar:12 | senegal millet porridge | bowl
Beignets (Senegal) | flour:60 sugar:10 oil:15 | senegalese beignets | serving (3)
`);
X("Côte d'Ivoire", 'Ivorian', AF, `
Garba breakfast | cassava_cooked:150 fish:80 oil:15 onion:15 | ivorian garba morning | plate
Alloco with egg (Ivorian) | plantain_fried:150 egg_boiled:50 | alloco oeuf | plate
Gâteau de banane | banana:100 flour:40 sugar:10 oil:12 | ivorian banana fritters | serving (3)
`);
X('Cameroon', 'Cameroonian', AF, `
Beignets-haricots with bouillie | flour:60 oil:15 sugar:5 kidney:100 cornmeal:40 water:150 | cameroon breakfast bhb | plate
Bread with omelette spaghetti | baguette:80 egg:100 pasta:60 oil:10 | omelette spaghetti sandwich | sandwich
Puff-puff with groundnuts | flour:60 sugar:10 oil:15 peanuts:20 | cameroon puff puff peanuts | serving
`);
X('Tanzania', 'Tanzanian', AF, `
Chai and maandazi (Tanzanian) | black_tea:150 milk:100 sugar:10 flour:60 coconut_milk:20 oil:15 | chai na maandazi | serving
Uji wa ulezi | millet:40 water:250 sugar:10 lemon:3 | finger millet porridge | bowl
Mihogo ya kukaanga | cassava:150 oil:15 lemon:5 chili:1 | fried cassava tanzania | portion
`);
X('Uganda', 'Ugandan', AF, `
Katogo for breakfast | green_plantain:180 kidney:80 tomato:40 oil:8 | breakfast katogo | bowl
Uganda tea with chapati | black_tea:150 milk:100 sugar:10 flour:70 oil:10 | chai and chapati | serving
Roasted cassava | cassava:150 | ugandan roast cassava | portion
`);
X('Zimbabwe', 'Zimbabwean', AF, `
Bread with peanut butter and tea (Zimbabwe) | bread:80 peanut_butter:25 black_tea:200 milk:30 sugar:10 | zimbabwe breakfast | serving
Bota with peanut butter | cornmeal:50 water:200 peanut_butter:25 | peanut butter porridge | bowl
Mandazi (Zimbabwe) | flour:60 sugar:10 oil:15 | zimbabwe mandazi | serving (2)
`);
X('Zambia', 'Zambian', AF, `
Sweet potatoes and tea (Zambia) | sweet_potato:200 black_tea:200 milk:30 sugar:10 | zambian breakfast | serving
Samp porridge | corn:80 milk:150 sugar:10 | zambian samp porridge | bowl
Vitumbuwa with tea | flour:60 sugar:10 oil:15 black_tea:150 | zambian fritters tea | serving
`);
X('Mozambique', 'Mozambican', AF, `
Pão with butter and coffee | roll:70 butter:10 coffee:150 milk:40 | mozambique breakfast | serving
Badjia with pão | cowpeas:100 oil:15 roll:60 | badjia sandwich | sandwich
Chamuças | flour:40 beef_mince:40 onion:10 oil:15 | mozambican samosas | serving (3)
`);
X('Angola', 'Angolan', AF, `
Papa de milho (Angola) | cornmeal:50 milk:150 sugar:12 | angolan corn porridge | bowl
Pão com chouriço (Angola) | roll:70 chorizo:30 | angolan sausage bread | sandwich
Mikate (Angola) | flour:60 sugar:10 oil:15 | angolan doughnuts | serving (3)
`);
X('Sudan', 'Sudanese', AF, `
Sudanese ful breakfast with bread | fava:200 oil:10 feta:20 bread:60 | sudanese breakfast ful | plate
Zalabia | flour:50 sugar:10 oil:15 | sudanese doughnuts | serving (3)
Tea with milk and ginger (Sudan) | black_tea:150 milk:100 ginger:3 sugar:12 | shai bi laban zanjabil | cup
`);
X('Somalia', 'Somali', AF, `
Anjero with suqaar | flour:70 water:80 beef:80 onion:20 | somali breakfast | plate
Somali sweet bread | flour:50 sugar:12 butter:10 sp_cardamom:0.5 | somali bread | slice
Sambuus (Somali snack) | flour:40 beef_mince:40 onion:10 oil:15 | somali sambuus | serving (2)
`);
X('Tunisia', 'Tunisian', AF, `
Tunisian breakfast with harissa and olive oil | bread:80 olive_oil:15 olives:15 egg_boiled:50 | tunisian breakfast | plate
Bambalouni with coffee | flour:60 oil:15 sugar:10 coffee:100 | sidi bou said breakfast | serving
Fricassé (snack) | flour:60 oil:15 tuna:30 olives:8 egg_boiled:20 | tunisian fricasse snack | sandwich
`);
X('Algeria', 'Algerian', AF, `
Algerian breakfast with kesra and dates | semolina:80 olive_oil:12 dates:30 milk:150 | algerian breakfast | serving
Msemen with honey (Algerian) | flour:70 semolina:15 butter:10 honey:15 | algerian msemen | piece
Garantita street snack | chickpea_flour:80 water:150 oil:15 egg:20 | algerian karantika snack | slice
`);
X('Libya', 'Libyan', AF, `
Libyan breakfast with bsisa | barley:40 dates:20 olive_oil:10 milk:150 | libyan bsisa breakfast | bowl
Sfinz with egg | flour:60 oil:20 egg:50 | sfinz bel adam | piece
`);
X('Cuba', 'Cuban', NA, `
Tostada and café con leche (Cuban) | bread:70 butter:12 coffee:60 milk:150 sugar:10 | cuban breakfast | serving
Cuban egg and ham sandwich | roll:70 egg_fried:50 ham_slice:30 | cuban breakfast sandwich | sandwich
Mariquitas | green_plantain:100 oil:15 | cuban plantain chips | bag
`);
X('Dominican Republic', 'Dominican', NA, `
Mangú with salami and cheese | green_plantain:200 sausage:50 cheddar:30 onion:20 | dominican breakfast | plate
Avena caliente (Dominican) | oats:40 milk:200 sugar:15 sp_cinnamon:0.5 | dominican hot oatmeal | cup
Empanadas (Dominican snack) | flour:50 oil:15 beef_mince:40 | dominican snack empanada | serving (2)
`);
X('Haiti', 'Haitian', NA, `
Haitian spaghetti breakfast | pasta:180 sausage:40 tomato_paste:15 onion:20 oil:10 | espageti haitian | plate
Akasan | cornmeal:40 milk:200 sugar:15 sp_cinnamon:0.5 | haitian corn drink | cup
Pate kòde (snack) | flour:60 oil:15 salt_cod:30 | haitian pate | piece
`);
X('Puerto Rico', 'Puerto Rican', TE, `
Mallorca with ham and cheese | flour:50 butter:12 sugar:12 ham_slice:30 swiss:20 | mallorca sandwich | sandwich
Pan sobao and café | roll:70 butter:10 coffee:100 milk:100 | puerto rican breakfast | serving
Alcapurrias | green_plantain:100 taro:40 beef_mince:40 oil:15 | puerto rican fritters | serving (2)
`);
X('Guatemala', 'Guatemalan', NA, `
Huevos con frijoles y plátano | egg_fried:100 black_beans:80 plantain_fried:80 corn_tortilla:40 | guatemalan breakfast eggs | plate
Mosh | oats:40 milk:200 sugar:12 sp_cinnamon:0.5 | guatemalan oatmeal drink | cup
Tostada guatemalteca with guacamole | taco_shell:30 guacamole:40 feta:10 | guacamole tostada | serving (2)
`);
X('Honduras', 'Honduran', NA, `
Desayuno típico hondureño | egg_fried:100 refried:60 plantain_fried:80 sour_cream:20 avocado:30 | honduran breakfast | plate
Semita hondureña | flour:50 sugar:15 butter:10 | honduran sweet bread | slice
Tajadas de plátano | green_plantain:120 oil:15 cabbage:30 | plantain chips honduras | portion
`);
X('El Salvador', 'Salvadoran', NA, `
Desayuno típico salvadoreño | egg_scrambled:100 refried:60 plantain_fried:80 sour_cream:20 | salvadoran breakfast | plate
Quesadilla salvadoreña with coffee | flour:40 cheddar:30 sugar:20 butter:12 egg:15 coffee:150 | salvadoran cheese cake coffee | serving
Yuca frita (snack) | cassava:120 oil:15 | salvadoran yuca snack | portion
`);
X('Costa Rica', 'Costa Rican', NA, `
Gallo pinto with eggs and natilla | rice:150 black_beans:100 egg_fried:50 sour_cream:20 | costa rican breakfast | plate
Empanadas de chiverre-style squash empanada | flour:50 pumpkin:50 sugar:15 oil:12 | squash empanada | piece
Prestiños | flour:40 oil:15 sugar:15 | costa rican fritters | serving (2)
`);
X('Panama', 'Panamanian', NA, `
Hojaldre with fried egg | flour:60 oil:15 egg_fried:50 | panama breakfast hojaldra | plate
Carimañola breakfast | cassava:100 beef_mince:40 oil:15 | panama carimanola breakfast | serving (2)
Patacón chips | green_plantain:120 oil:15 | panama plantain chips | bag
`);
X('Venezuela', 'Venezuelan', SA, `
Arepa with eggs perico | masa:90 egg:80 tomato:30 onion:15 oil:8 | arepa perico | arepa
Empanada de carne (breakfast) | masa:60 beef_mince:40 oil:15 | venezuelan breakfast empanada | serving (2)
Cachito de jamón with café | flour:60 butter:12 ham_slice:30 coffee:100 milk:60 | cachito coffee | serving
`);
X('Ecuador', 'Ecuadorian', SA, `
Bolón mixto with coffee | green_plantain:180 cheddar:30 pork_belly:20 coffee:150 | bolon breakfast | serving
Tigrillo with fried egg | green_plantain:150 egg_fried:50 feta:30 | tigrillo breakfast | plate
Humitas with coffee | corn:150 feta:20 butter:8 coffee:150 | ecuador humitas breakfast | serving
`);
X('Bolivia', 'Bolivian', SA, `
Salteña breakfast with coffee | flour:60 butter:10 beef:40 potato:20 coffee:150 | bolivian salteña breakfast | serving
Api con buñuelo | corn:30 sugar:20 water:250 flour:40 oil:15 | api with bunuelo | serving
Cuñapé with coffee | tapioca:40 cheddar:30 coffee:150 milk:40 | cunape breakfast | serving
`);
X('Chile', 'Chilean', SA, `
Marraqueta with avocado | roll:80 avocado:60 | chilean avocado bread | serving
Huevos revueltos con tomate (Chilean) | egg:100 tomato:60 oil:8 roll:50 | chilean scrambled eggs | plate
Sopaipilla with pebre (snack) | flour:40 pumpkin:30 oil:15 tomato:30 onion:10 | sopaipilla pebre | serving (2)
`);
X('Paraguay', 'Paraguayan', SA, `
Cocido paraguayo with chipa | green_tea:200 milk:80 sugar:15 tapioca:30 cheddar:20 | paraguayan breakfast | serving
Mbeju breakfast | tapioca:50 cheddar:30 milk:20 butter:8 | mbeju morning | piece
`);
X('Fiji', 'Fijian', OC, `
Fijian breakfast with roti and tea | flour:70 oil:10 black_tea:200 milk:30 sugar:10 | fiji roti breakfast | serving
Topoi | flour:40 coconut_milk:40 sugar:10 | fijian dumplings in coconut | bowl
Cassava chips (Fijian) | cassava:120 oil:15 | fiji cassava chips | bag
`);
X('Samoa', 'Samoan', OC, `
Samoan breakfast with koko and pancakes | cocoa_powder:12 sugar:15 water:200 flour:50 banana:30 oil:12 | samoan breakfast | serving
Pani popo for breakfast | flour:50 sugar:15 butter:10 coconut_milk:50 | coconut buns breakfast | bun
`);
X('Papua New Guinea', 'Papua New Guinean', OC, `
Scones and tea (PNG) | flour:50 butter:10 milk:20 black_tea:200 sugar:10 | png scones tea | serving
Roasted kaukau breakfast | sweet_potato:200 | png roast sweet potato | portion
Peanuts (PNG market) | peanuts:40 | png peanuts | handful
`);

// ======================= ROUND 8: MIXED PLATES PEOPLE LOG EVERY DAY =======================
L('Worldwide mixed plates', 'Mixed plate', WW, `
Chicken, rice and broccoli | chicken_breast:150 rice:180 broccoli:100 olive_oil:5 | meal prep chicken rice broccoli | plate
Chicken, rice and salad | chicken_breast:140 rice:180 lettuce:50 tomato:40 cucumber:40 olive_oil:8 | chicken rice salad plate | plate
Chicken, sweet potato and green beans | chicken_breast:150 sweet_potato:180 green_beans:80 olive_oil:5 | meal prep chicken sweet potato | plate
Chicken, potatoes and vegetables | chicken_thigh:150 potato_roast:180 carrots:60 peas:40 | chicken dinner plate | plate
Chicken, rice and beans | chicken_meat:120 rice:150 black_beans:100 salsa:30 | chicken rice beans plate | plate
Chicken, pasta and vegetables | chicken_breast:120 pasta:180 zucchini:60 red_pepper:40 olive_oil:8 | chicken pasta veg | plate
Chicken, quinoa and roasted vegetables | chicken_breast:130 quinoa:150 zucchini:60 red_pepper:50 olive_oil:8 | chicken quinoa bowl | plate
Chicken, fries and coleslaw | chicken_fried:180 fries:150 cabbage:60 mayo:15 | chicken and chips plate | plate
Chicken wings, fries and coleslaw | wing:180 fries:150 cabbage:60 mayo:15 | wings combo | plate
Fried chicken, jollof rice and plantain | chicken_fried:150 rice:180 tomato_paste:15 oil:10 plantain_fried:100 | party plate | plate
Grilled chicken, jollof rice and coleslaw | chicken_leg:180 rice:180 tomato_paste:15 oil:10 cabbage:60 mayo:15 | nigerian restaurant plate | plate
Rice, stew and chicken | rice:200 tomato_canned:80 red_pepper:30 oil:15 chicken_thigh:120 | white rice and stew with chicken | plate
Rice, stew and beef | rice:200 tomato_canned:80 red_pepper:30 oil:15 beef:100 | white rice and stew with beef | plate
Rice, stew and fried fish | rice:200 tomato_canned:80 red_pepper:30 oil:15 fish:120 | rice stew fish | plate
Rice, beans and plantain | rice:150 cowpeas:120 palm_oil:10 plantain_fried:100 | rice beans dodo | plate
Rice, stew, egg and plantain | rice:200 tomato_canned:80 oil:15 egg_boiled:50 plantain_fried:80 | rice stew egg dodo | plate
Beans, plantain and egg | cowpeas:150 palm_oil:10 plantain_fried:100 egg_boiled:50 | beans dodo egg | plate
Yam, egg sauce and fish | yam:200 egg:80 tomato:50 oil:12 fish:80 | yam egg fish | plate
Fried yam, plantain and egg | yam:150 oil:20 plantain_fried:100 egg_fried:50 | dundun dodo egg | plate
Steak, mashed potatoes and vegetables | beef_sirloin:180 mash:180 broccoli:60 carrots:50 | steak mash veg | plate
Steak, rice and salad | beef_sirloin:160 rice:150 lettuce:50 tomato:40 olive_oil:8 | steak rice salad | plate
Salmon, rice and asparagus | salmon:150 rice:180 asparagus:80 lemon:5 | salmon rice asparagus | plate
Salmon, potatoes and green salad | salmon:150 potato:180 lettuce:50 olive_oil:8 | salmon potato salad plate | plate
Fish, chips and peas | fish:150 flour:25 oil:20 fries:150 peas:80 | fish chips peas | plate
Grilled fish, rice and vegetables | fish:160 rice:180 broccoli:60 carrots:40 | grilled fish plate | plate
Grilled fish, plantain and salad | fish:160 plantain_fried:120 lettuce:40 tomato:40 | fish plantain salad | plate
Tilapia, banku and pepper | fish:200 cornmeal:90 cassava:60 water:150 chili:5 tomato:30 | tilapia banku | plate
Shrimp, rice and vegetables | shrimp:130 rice:180 broccoli:60 snow_peas:40 soy:8 oil:8 | shrimp rice plate | plate
Turkey, mashed potatoes and gravy | turkey:140 mash:180 gravy:60 green_beans:60 | turkey dinner plate | plate
Pork chop, mash and apple sauce | pork_tenderloin:160 mash:180 apple:60 | pork chop dinner plate | plate
Lamb, rice and yogurt sauce | lamb:140 rice:180 yogurt:60 cucumber:30 | lamb rice yogurt | plate
Kebab plate with rice and salad | lamb_mince:140 rice:180 lettuce:40 tomato:40 yogurt:40 | kebab platter | plate
Chicken shawarma plate | chicken_thigh:140 rice:150 lettuce:40 tomato:40 tahini:20 pita:30 | shawarma platter | plate
Falafel plate with hummus and salad | chickpeas:100 oil:15 hummus:60 lettuce:40 tomato:40 pita:60 | falafel platter | plate
Mixed grill plate | chicken_breast:80 lamb_chops:80 sausage:50 fries:120 tomato:40 | mixed grill | plate
Burger, fries and salad | beef_patty:120 burger_bun:60 cheddar:20 fries:120 lettuce:40 | burger meal salad | plate
Chicken nuggets and fries | chicken_breast:100 breadcrumbs:20 oil:15 fries:120 ketchup:15 | nugget meal | plate
Hot dog and fries | sausage:60 roll:50 fries:120 ketchup:15 | hot dog meal | plate
Pizza slice and salad | flour:70 marinara:30 mozzarella:35 lettuce:50 tomato:40 olive_oil:8 | pizza salad combo | plate
Pasta bolognese and garlic bread | pasta:200 beef_mince:90 tomato_canned:90 baguette:40 butter:8 | spaghetti garlic bread | plate
Lasagna and salad | pasta:120 beef_mince:90 marinara:90 mozzarella:40 lettuce:50 olive_oil:8 | lasagna salad | plate
Curry, rice and naan | chicken_thigh:140 curry:6 coconut_milk:60 rice:150 naan:60 | curry rice naan | plate
Dal, rice and vegetables | lentils:150 rice:180 cauliflower:60 peas:40 oil:8 | dal plate | plate
Thali (vegetarian) | lentils:100 rice:150 potato:60 cauliflower:50 yogurt:60 flour:40 ghee:8 | veg thali | plate
Thali (chicken) | chicken_thigh:100 lentils:80 rice:150 yogurt:60 flour:40 ghee:8 | non veg thali | plate
Teriyaki chicken, rice and edamame | chicken_thigh:130 teriyaki:25 rice:180 edamame:60 | teriyaki plate | plate
Bento box (salmon) | salmon:100 rice_short:150 egg:30 spinach:40 pickles:15 | salmon bento | box
Bento box (chicken katsu) | chicken_breast:110 breadcrumbs:15 oil:12 rice_short:150 cabbage:40 | katsu bento | box
Korean BBQ plate | beef:140 rice_short:180 kimchi:50 lettuce:30 | korean bbq rice plate | plate
Sweet and sour chicken with egg fried rice | chicken_breast:120 flour:15 oil:15 sweet_sour:40 rice:180 egg:30 | chinese takeaway plate | plate
Beef and broccoli with rice | flank:130 broccoli:100 oyster_sauce:15 rice:180 oil:10 | beef broccoli plate | plate
Pad thai with chicken and spring rolls | rice_noodles:180 chicken_breast:80 peanuts:15 egg:30 flour:30 cabbage:30 oil:15 | pad thai combo | plate
Pho and spring rolls | rice_noodles:170 beef:70 stock:300 shrimp:30 lettuce:20 | pho combo | meal
Burrito bowl with steak | rice:150 black_beans:80 beef:100 corn_canned:30 salsa:40 guacamole:30 | steak burrito bowl | bowl
Tacos with rice and beans | corn_tortilla:60 beef_mince:90 rice:120 refried:80 salsa:30 | taco plate | plate
Enchiladas with rice and beans | corn_tortilla:90 chicken_meat:80 salsa:60 cheddar:25 rice:120 refried:80 | enchilada plate | plate
Rice, beans and fried egg (Latin) | rice:150 black_beans:100 egg_fried:50 avocado:40 | arroz con huevo y frijoles | plate
Rice, beans and steak (Latin) | rice:150 kidney:100 beef:100 plantain_fried:60 | latin plate steak | plate
Jerk chicken, rice and peas and plantain | chicken_leg:180 rice:150 kidney:50 coconut_milk:25 plantain_fried:80 | jamaican plate | plate
Curry goat, rice and peas | goat:150 curry:5 rice:150 kidney:50 coconut_milk:25 | curry goat plate | plate
Oxtail, rice and peas and cabbage | oxtail:180 rice:150 kidney:50 coconut_milk:25 cabbage_cooked:60 | oxtail plate | plate
Couscous with chicken and vegetables | couscous:180 chicken_thigh:100 carrots:40 zucchini:40 chickpeas:30 | couscous plate | plate
Injera with mixed wats | flour:120 lentils:80 split_peas:60 kale:60 beef:60 oil:15 | ethiopian combo | platter
Ugali, sukuma and beef stew | cornmeal:110 water:220 kale:100 beef:100 tomato:40 | kenyan plate | plate
Pap, wors and chakalaka | cornmeal:100 water:200 sausage:100 baked_beans:60 carrots:30 | braai plate | plate
Fufu, egusi and goat | cassava_cooked:250 melon_seed:25 palm_oil:15 spinach:60 goat:100 | fufu egusi goat | plate
Pounded yam, egusi and assorted meat | yam:250 melon_seed:25 palm_oil:15 spinach:60 beef:60 tripe:40 | pounded yam egusi assorted | plate
Amala, ewedu, gbegiri and beef | cassava_cooked:250 spinach:60 cowpeas:60 palm_oil:10 beef:80 | abula with meat | plate
Eba and okra soup with fish | cassava_cooked:250 okra:100 palm_oil:12 fish:80 | eba okra fish | plate
Breakfast plate with eggs, sausage and toast | egg_scrambled:100 sausage:60 bread:60 butter:8 | eggs sausage toast | plate
Breakfast plate with eggs, bacon and pancakes | egg_fried:100 bacon:30 pancake:100 maple:20 | american breakfast plate | plate
Breakfast plate with eggs, avocado and toast | egg_poached:100 avocado:60 bread:60 tomato:40 | brunch plate | plate
Yogurt, granola and fruit plate | greek_yogurt:170 granola:40 banana:60 blueberries:40 | yogurt fruit plate | bowl
Salad with grilled chicken and quinoa | chicken_breast:110 quinoa:100 lettuce:60 tomato:40 cucumber:40 olive_oil:10 | chicken quinoa salad | bowl
Grain bowl with tofu and vegetables | tofu:120 brown_rice:150 kale:40 carrots:30 sweet_potato:60 tahini:15 | tofu grain bowl | bowl
Vegan plate with beans, rice and plantain | kidney:150 rice:150 ripe_plantain:100 oil:10 tomato:40 | vegan rice beans plantain | plate
Vegan chickpea curry with rice | chickpeas:150 coconut_milk:60 tomato:60 curry:5 rice:150 | vegan chickpea curry plate | plate
Vegetarian lasagna and salad | pasta:120 spinach:50 ricotta:50 marinara:90 mozzarella:40 lettuce:50 | veggie lasagna salad | plate
Soup and sandwich combo | tomato_canned:200 cream:20 bread:70 cheddar:30 butter:8 | tomato soup grilled cheese | meal
Sushi platter | rice_short:200 salmon_raw:50 tuna_raw:40 cucumber:30 avocado:30 laver:5 | mixed sushi | platter (12 pieces)
Tapas plate | potato:80 oil:12 chorizo:30 shrimp:50 baguette:40 olives:15 | mixed tapas | plate
Mezze platter | hummus:60 eggplant:60 tahini:10 olives:20 feta:30 pita:60 | mezze | platter
Charcuterie and cheese board | ham:40 cheddar:30 swiss:20 crackers:20 grapes:40 | cheese board | board
`);

// ======================= ROUND 9: MORE REAL DISHES FOR THE LOWEST-COVERED COUNTRIES =======================
X('Greenland', 'Greenlandic', TE, `
Greenlandic fish soup | cod:120 potato:80 onion:20 cream:20 water:250 | greenland fish soup | bowl
Fried Greenland halibut with potatoes | fish:160 flour:10 butter:10 potato:150 | greenlandic halibut | plate
Musk ox stew | beef:150 onion:30 carrots:40 potato:80 stock:150 | moskusokse gryde | bowl
Dried cod with butter | salt_cod:60 butter:10 | dried fish greenland | portion
Kaffemik cake | flour:40 sugar:25 butter:20 egg:15 cardamom:1 | greenland coffee cake | slice
Greenlandic rye bread with smoked salmon | rye_bread:50 smoked_salmon:40 butter:5 | greenland open sandwich salmon | piece
`);
X('Bermuda', 'Bermudian', TE, `
Bermuda fish sandwich | fish:120 flour:15 oil:12 bread:80 cabbage:20 mayo:15 | fish sandwich on raisin bread | sandwich
Bermuda codfish breakfast | salt_cod:90 potato:150 egg_boiled:50 banana:80 avocado:40 tomato:30 | sunday codfish breakfast | plate
Bermuda shark hash | fish:100 onion:20 oil:10 | shark hash | portion
Bermuda mussel pie | mussels:100 potato:60 onion:20 pie_crust:60 | mussel pie | slice
Bermuda fish cakes | salt_cod:60 potato:80 flour:10 oil:12 | codfish cakes bermuda | 2 cakes
`);
X('Guam', 'Chamorro', TE, `
Shrimp kelaguen | shrimp:120 lemon:20 coconut_meat:20 onion:15 chili:3 | kelaguen uhang | portion
Chicken estufao | chicken_thigh:150 vinegar:15 soy:15 garlic:5 onion:20 | chamorro chicken stew | bowl
Kadon manok | chicken_thigh:150 coconut_milk:60 onion:20 | chamorro chicken coconut stew | bowl
Chamorro BBQ ribs with red rice | ribs:180 soy:15 vinegar:10 rice:150 | guam bbq ribs | plate
Lumpia (Chamorro) | pork_mince:40 cabbage:30 carrots:15 flour:20 oil:10 | guam lumpia | 3 rolls
Empanada (Chamorro) | rice_flour:50 chicken_meat:30 oil:10 | chamorro empanada | piece
`);
X('Nauru', 'Nauruan', OC, `
Nauru fish and coconut cream | fish:150 coconut_milk:60 onion:15 | coconut cream fish nauru | portion
Fried breadfruit with tuna | breadfruit_cooked:150 oil:10 tuna:60 | nauru breadfruit tuna | plate
`);
X('Tajikistan', 'Tajik', AS, `
Shurbo | lamb:100 potato:80 carrots:40 onion:20 water:300 | tajik lamb soup | bowl
Mantu (Tajik) | flour:60 lamb_mince:60 onion:20 | tajik steamed dumplings | 4 dumplings
Kabobi tika | lamb:150 onion:20 | tajik lamb skewers | 2 skewers
Chakka with non | yogurt:150 dill:2 garlic:2 flour:50 | strained yogurt with bread | serving
Sholgir oshi | lamb:80 rice:60 turnip:80 carrots:30 oil:10 | turnip pilaf soup | bowl
Halvoi tar | flour:40 sugar:30 butter:20 | tajik flour halva | portion
`);
X('Eswatini', 'Swazi', AF, `
Umncweba | beef:40 | swazi biltong | portion
Sishwala with beef stew | cornmeal:100 water:200 beef:100 tomato:40 onion:20 | swazi porridge with beef | plate
Tinkhobe tembhila | corn:150 | boiled maize kernels | bowl
Emasi emabele | sorghum:60 water:150 yogurt:150 | sorghum porridge with sour milk | bowl
Siphuphe setindlubu | peanuts:60 water:60 salt:1 | ground nut mash | portion
Swazi pumpkin and maize | pumpkin:150 cornmeal:40 water:80 sugar:5 | sidvudvu sweet | bowl
`);
X('Lesotho', 'Basotho', AF, `
Lesotho beef stew with papa | beef:120 onion:20 tomato:40 cornmeal:100 water:200 | basotho beef stew | plate
Lesotho chakalaka | baked_beans:80 carrots:40 red_pepper:30 onion:20 oil:10 | basotho chakalaka | portion
Leqebekoane | flour:80 sugar:5 water:40 | basotho steamed bread | slice
Lesotho cabbage with potatoes | cabbage:150 potato:100 onion:20 oil:10 | basotho cabbage | portion
Mafi with papa | cornmeal:90 water:180 yogurt:150 | sour milk and papa | bowl
`);
X('Marshall Islands', 'Marshallese', OC, `
Marshallese fried fish with rice | fish:150 oil:15 rice:150 | fried reef fish rice | plate
Chicken and coconut rice (Marshallese) | chicken_thigh:120 rice:150 coconut_milk:40 | marshall islands chicken rice | plate
Marshallese donuts | flour:60 sugar:15 oil:15 | marshall islands doughnuts | 2 donuts
Taro with coconut cream (Marshallese) | taro:200 coconut_milk:50 | marshallese taro | portion
`);
X('Sierra Leone', 'Sierra Leonean', AF, `
Potato leaf stew with rice | spinach:120 palm_oil:20 fish:50 beef:50 rice:180 | sierra leone potato leaves | plate
Krain krain with rice | spinach:120 palm_oil:15 fish:60 rice:180 | jute leaf sauce sierra leone | plate
Sierra Leone jollof rice | rice:200 tomato_paste:20 oil:15 chicken_thigh:100 | salone jollof | plate
Fried plantain and beans (Salone) | plantain_fried:120 cowpeas:120 palm_oil:10 | salone beans plantain | plate
Benny cake | sesame:30 sugar:25 | sesame candy sierra leone | piece
Rice bread (Salone) | rice_flour:60 banana:40 sugar:15 oil:10 | salone rice bread | slice
`);
X('Vanuatu', 'Ni-Vanuatu', OC, `
Simboro | cassava:120 coconut_milk:50 cabbage:30 | vanuatu wrapped cassava | 2 rolls
Vanuatu beef steak with chips | beef_sirloin:180 fries:150 | santo beef and chips | plate
Coconut crab (Vanuatu) | crab:150 coconut_milk:40 | vanuatu coconut crab | portion
Poulet fish with island cabbage | fish:150 coconut_milk:40 spinach:80 | vanuatu fish cabbage | plate
Taro and coconut lap lap | taro:200 coconut_milk:60 | vanuatu taro lap lap | portion
`);
X('Chad', 'Chadian', AF, `
Daraba | okra:100 eggplant:60 tomato:50 peanut_butter:20 | chadian okra stew | bowl
Jarret de boeuf | shank:150 onion:20 tomato:40 | chadian beef stew | bowl
Chadian lamb with millet boule | lamb:120 millet:80 water:200 tomato:40 | boule with lamb sauce | plate
Bouillie de mil | millet:50 water:250 sugar:15 | millet porridge chad | bowl
Karkanji | roselle:5 water:250 sugar:20 | chadian hibiscus drink | glass
Chadian beignets | flour:60 sugar:10 oil:15 | chad fritters | 4 pieces
`);
X('Guinea', 'Guinean', AF, `
Poulet yassa guinéen | chicken_thigh:150 onion:80 lemon:15 oil:15 rice:150 | guinea yassa | plate
Sauce arachide guinéenne | peanut_butter:30 beef:80 tomato:40 rice:180 | guinean peanut sauce with rice | plate
Kansiyé with rice | beef:100 peanut_butter:25 tomato:40 rice:180 | kansiye plate | plate
Fried fish with attiéké (Guinea) | fish:150 oil:15 cassava_cooked:150 onion:20 | guinea attieke fish | plate
Gnamakoudji | ginger:10 water:250 sugar:20 lemon:5 | guinean ginger drink | glass
`);
X('Guyana', 'Guyanese', SA, `
Guyanese chicken curry with roti | chicken_thigh:150 curry:6 potato:60 flour:70 oil:12 | guyana curry and roti | plate
Chow mein (Guyanese) | chow_mein_noodles:180 chicken_meat:60 cabbage:40 carrots:20 soy:10 oil:10 | guyanese chow mein | plate
Guyanese fried rice | rice:200 chicken_meat:50 egg:30 peas:20 soy:10 oil:10 | guyana fried rice | plate
Cheese roll (Guyanese) | puff_pastry:50 cheddar:25 | guyanese cheese roll | roll
Guyanese black-eye cook-up | rice:150 cowpeas:80 coconut_milk:40 beef:40 | cook up with black eye peas | plate
Salara | flour:60 sugar:20 butter:10 coconut_meat:25 | guyanese coconut roll | slice
Plait bread | flour:70 butter:8 sugar:5 milk:20 | guyanese plait bread | slice
`);
X('Kyrgyzstan', 'Kyrgyz', AS, `
Lagman (Kyrgyz) | egg_noodles:150 beef:80 red_pepper:30 onion:20 tomato:30 oil:10 | kyrgyz laghman | bowl
Manty (Kyrgyz) | flour:60 lamb_mince:60 onion:20 | kyrgyz steamed manti | 4 dumplings
Kyrgyz chak-chak | flour:40 egg:15 honey:20 oil:10 | chak chak | portion
Ayran with boorsok | yogurt:200 water:50 flour:40 oil:10 | ayran and boorsok | serving
Gulchetai | flour:60 beef:60 onion:20 water:250 | kyrgyz noodle soup with meat | bowl
`);
X('Malawi', 'Malawian', AF, `
Nsima with beef stew | cornmeal:100 water:200 beef:100 tomato:40 onion:20 | malawi nsima beef | plate
Nsima with chicken and greens | cornmeal:100 water:200 chicken_stewed:120 kale:80 | malawi nsima chicken | plate
Kalongonda | kidney:150 onion:15 tomato:30 | malawi mucuna beans stew | portion
Nthochi bread | flour:60 banana:60 sugar:15 butter:10 egg:15 | malawi banana bread | slice
Chiwaya fried usipa with nsima | fish:80 oil:12 cornmeal:100 water:200 | usipa and nsima | plate
Thobwa | millet:30 cornmeal:20 water:250 sugar:10 | malawi sweet fermented drink | glass
`);
X('Mauritania', 'Mauritanian', AF, `
Lamb and couscous (Mauritania) | lamb:120 couscous:150 carrots:40 onion:20 | mauritanian couscous lamb | plate
Mauritanian fish and rice | fish:150 rice:180 tomato_paste:15 oil:15 | ceebu jen mauritania | plate
Mauritanian mint tea | green_tea:200 sugar:15 mint:2 | ataya | glass
Mauritanian dates with milk | dates:50 milk:200 | dates and milk | serving
`);
X('Niger', 'Nigerien', AF, `
Kilishi with onion and tomato | beef:50 peanuts:10 onion:15 tomato:30 | niger kilishi plate | portion
Brochettes nigériennes | beef:150 onion:20 | niamey brochettes | 3 skewers
Tuwo shinkafa with miyan taushe | rice:150 pumpkin:100 peanut_butter:20 spinach:40 beef:60 | niger rice tuwo pumpkin soup | plate
Djerma rice with sauce | rice:180 tomato:60 peanut_butter:15 beef:60 | niger riz sauce | plate
Hura | millet:40 yogurt:200 sugar:10 | niger millet and milk | bowl
Waina (Niger) | rice_flour:60 sugar:5 oil:10 | rice cakes niger | 3 pieces
`);
X('Qatar', 'Qatari', AS, `
Qatari chicken machboos with salad | chicken_thigh:150 rice:180 tomato:40 cucumber:40 | qatari machboos plate | plate
Lamb mandi (Qatari) | lamb:150 rice:180 onion:20 | qatari mandi lamb | plate
Qatari harees with ghee | bulgur:80 chicken_meat:60 ghee:10 | harees ghee | bowl
Qatari ful medames | fava:150 olive_oil:10 lemon:5 cumin:1 | qatari ful | bowl
Qatari karak tea | black_tea:150 evaporated:50 sugar:15 cardamom:1 | karak chai | cup
`);
X('Togo', 'Togolese', AF, `
Akoumé with okra sauce | cornmeal:110 water:220 okra:80 fish:60 palm_oil:10 | togo akume okra | plate
Ayimolou | rice:120 cowpeas:80 oil:10 | togolese rice and beans | plate
Togolese peanut soup with chicken | peanut_butter:40 chicken_thigh:120 tomato:50 | togo groundnut soup | bowl
Gboma dessi with fufu | spinach:120 palm_oil:15 fish:50 cassava_cooked:250 | togo spinach sauce fufu | plate
Koliko | yam:180 oil:15 | togolese yam fries | portion
Fried tilapia with akassa | fish:180 oil:15 cornmeal:80 water:160 | togo fried fish akassa | plate
`);
X('Kazakhstan', 'Kazakh', AS, `
Kazakh lagman | egg_noodles:150 beef:80 red_pepper:30 onion:20 tomato:30 oil:10 | kazakh laghman | bowl
Sorpa | lamb:100 onion:20 water:300 | kazakh meat broth | bowl
Kazakh shashlik | lamb:150 onion:20 | kazakh shashlyk | 2 skewers
Chak-chak (Kazakh) | flour:40 egg:15 honey:20 oil:10 | kazakh chak chak | portion
Kazakh plov with carrots | rice:150 lamb:80 carrots:60 oil:15 | kazakh carrot pilaf | plate
`);
X('Bahrain', 'Bahraini', AS, `
Bahraini chicken machboos with daqoos | chicken_thigh:150 rice:180 tomato:60 garlic:3 | machboos dajaj daqoos | plate
Bahraini samboosa | flour:30 beef_mince:30 onion:10 oil:10 | bahrain samosa | 3 pieces
Bahraini halwa | sugar:30 cornstarch:15 ghee:10 saffron:0 cardamom:1 | halwa bahraini | portion
Bahraini khanfaroosh | rice_flour:40 sugar:20 egg:20 oil:10 | khanfaroosh bahrain | 3 pieces
Bahraini ful with bread | fava:150 olive_oil:10 bread:60 | bahraini foul breakfast | plate
`);
X('Djibouti', 'Djiboutian', AF, `
Skoudehkaris | rice:150 lamb:100 tomato:50 onion:20 cardamom:1 | djibouti lamb rice | plate
Djiboutian lahoh with ghee and honey | flour:70 ghee:8 honey:15 | djibouti laxoox breakfast | 2 pieces
Djiboutian fah-fah | goat:100 potato:60 carrots:30 water:300 chili:3 | djibouti goat soup | bowl
Sambusa (Djibouti) | flour:30 beef_mince:30 onion:10 oil:10 | djiboutian samosa | 3 pieces
Djiboutian grilled fish with rice | fish:160 rice:150 lime:5 | djibouti fish rice | plate
`);
X('Gabon', 'Gabonese', AF, `
Gabonese chicken with peanut sauce | chicken_thigh:150 peanut_butter:30 tomato:40 rice:150 | poulet sauce arachide gabon | plate
Gabonese fish in banana leaf | fish:160 onion:20 tomato:30 chili:3 | poisson en papillote gabon | portion
Bâton de manioc with fish | cassava_cooked:200 fish:100 | gabon cassava stick fish | plate
Gabonese beignets | flour:60 sugar:10 oil:15 | gabon fritters | 4 pieces
Gabonese spinach with palm nut | spinach:150 palm_oil:15 fish:40 | gabon greens | portion
`);
X('South Sudan', 'South Sudanese', AF, `
Kisra with beef stew | sorghum:80 water:100 beef:100 tomato:40 onion:20 | south sudan kisra beef | plate
Mullah with asida | okra:80 beef:60 onion:20 sorghum:80 water:200 | south sudan mulah | plate
South Sudanese peanut stew | peanut_butter:40 spinach:80 onion:20 | sudanese groundnut greens | bowl
Fried fish with kisra (South Sudan) | fish:150 oil:15 sorghum:80 water:100 | south sudan fish kisra | plate
Shaiyah | beef:150 onion:20 oil:10 | south sudan grilled meat | portion
`);
X('The Gambia', 'Gambian', AF, `
Benachin (Gambian) | rice:200 tomato_paste:20 oil:15 fish:100 carrots:30 cabbage:30 | gambian jollof | plate
Domoda with rice | peanut_butter:40 beef:100 tomato:40 pumpkin:50 rice:180 | gambian peanut stew | plate
Superkanja | okra:120 palm_oil:15 fish:80 rice:180 | gambian okra soup | plate
Chura gerteh | rice:60 peanut_butter:20 milk:80 sugar:10 | gambian rice peanut porridge | bowl
Gambian tapalapa with beans | bread:80 cowpeas:80 oil:10 | tapalapa and beans | serving
Gambian fish cakes | fish:80 flour:15 onion:10 oil:12 | gambia fish balls | 3 cakes
`);
X('Timor-Leste', 'Timorese', AS, `
Ikan sabuko | fish:160 tamarind:10 garlic:3 chili:3 | timorese mackerel | portion
Tukir with goat | goat:150 lemongrass:5 garlic:3 | timor tukir goat | portion
Timorese corn soup | corn:120 pumpkin:60 kale:40 water:250 | batar da'an soup | bowl
Sasoun | chicken_thigh:100 papaya:60 garlic:3 | timorese chicken papaya soup | bowl
Timorese fried bananas | banana:120 flour:20 oil:12 | timor banana fritters | 3 pieces
`);

// ======================= ROUND 10: MORE REAL DISHES, NEXT-LOWEST COUNTRIES =======================
X('Bermuda', 'Bermudian', TE, `
Hoppin' John (Bermudian) | rice:150 cowpeas:80 bacon:15 onion:15 | bermuda peas and rice | plate
Bermuda pawpaw casserole | papaya:150 beef_mince:60 cheddar:25 onion:15 | pawpaw montespan | portion
Bermuda codfish and potato breakfast with egg | salt_cod:80 potato:150 egg_boiled:50 olive_oil:10 | bermudian sunday breakfast egg | plate
`);
X('Cook Islands', 'Cook Islands', OC, `
Cook Islands chop suey | rice_noodles:120 chicken_meat:60 cabbage:40 carrots:20 soy:10 oil:10 | rarotonga chop suey | plate
Cook Islands raw fish with taro and rukau | fish:100 coconut_milk:40 lime:10 taro:150 spinach:60 | island plate rarotonga | plate
Cook Islands chicken and taro in coconut | chicken_thigh:120 taro:150 coconut_milk:60 | rarotonga chicken taro | plate
Banana and coconut porridge (Rarotonga) | banana:120 coconut_milk:60 tapioca:15 | cook islands banana porridge | bowl
`);
X('Dominica', 'Dominican (Dominica)', NA, `
Dominica stew chicken with rice and peas | chicken_thigh:150 brown_sugar:5 rice:150 kidney:50 coconut_milk:25 | dominica stew chicken | plate
Dominica fish broth | fish:120 potato:60 carrots:30 water:300 lime:5 | dominica fish water | bowl
Dominica coconut dumplings | flour:60 coconut_meat:20 water:30 | dominica dumplings | 3 dumplings
Dominica bake and fish | flour:70 oil:12 fish:80 | bake and fish dominica | serving
Dominica provisions with saltfish | taro:100 green_plantain:100 yam:80 salt_cod:60 oil:10 | ground provisions saltfish | plate
`);
X('Federated States of Micronesia', 'Micronesian', OC, `
Chuukese fish with rice | fish:150 rice:150 soy:5 | chuuk fish and rice | plate
Pohnpeian breadfruit with coconut cream | breadfruit_cooked:200 coconut_milk:50 | pohnpei breadfruit | portion
Micronesian chicken and rice soup | chicken_meat:80 rice:60 water:300 onion:15 | fsm chicken rice soup | bowl
Yap taro with fish | taro:200 fish:100 coconut_milk:30 | yapese taro fish | plate
`);
X('French Polynesia', 'Tahitian', OC, `
Poisson cru with rice | tuna_raw:120 lime:15 coconut_milk:50 cucumber:30 tomato:30 rice:150 | tahiti raw fish plate | plate
Chevrettes au coco | shrimp:130 coconut_milk:60 garlic:3 rice:150 | tahitian shrimp coconut | plate
Pua roti | pork_roast:150 soy:10 | tahitian roast pork | portion
Casse-croûte tahitien | baguette:120 tuna:50 butter:10 | tahiti sandwich | sandwich
Mahi mahi à la vanille | fish:160 cream:40 butter:10 rice:150 | vanilla fish tahiti | plate
`);
X('Republic of the Congo', 'Congolese', AF, `
Poulet à la moambé (Brazzaville) | chicken_thigh:150 palm_oil:20 tomato:40 rice:150 | brazzaville moambe | plate
Poisson salé with saka saka | salt_cod:60 spinach:150 palm_oil:15 cassava_cooked:150 | brazzaville salted fish cassava leaves | plate
Maboké de poisson | fish:160 onion:20 tomato:30 chili:3 | brazzaville fish in leaves | portion
Fumbwa with chikwangue | spinach:120 peanut_butter:30 palm_oil:10 cassava_cooked:200 | brazzaville fumbwa | plate
Beignets with bouillie | flour:60 sugar:10 oil:15 cornmeal:30 water:200 | brazzaville breakfast | serving
`);
X('Central African Republic', 'Central African', AF, `
Gozo with ngunza | cassava_cooked:250 spinach:120 palm_oil:15 | car cassava with cassava leaves | plate
Kanda ti nyama | beef_mince:120 peanut_butter:20 onion:20 | car meatballs peanut | portion
Central African chicken in peanut sauce | chicken_thigh:150 peanut_butter:35 tomato:40 rice:150 | car poulet sauce arachide | plate
Makara | flour:60 sugar:10 oil:15 | car fritters | 4 pieces
Central African fish with okra | fish:130 okra:100 palm_oil:10 cassava_cooked:150 | car fish okra | plate
`);
X('Equatorial Guinea', 'Equatoguinean', AF, `
Succotash guineano | corn:100 cowpeas:80 tomato:40 onion:20 oil:10 | equatorial guinea succotash | bowl
Pescado con salsa de cacahuete | fish:150 peanut_butter:30 tomato:40 rice:150 | equatoguinean fish peanut | plate
Pollo con salsa de cacahuete (Guinea Ecuatorial) | chicken_thigh:150 peanut_butter:30 tomato:40 rice:150 | malabo chicken peanut | plate
Plátano frito con pescado | plantain_fried:120 fish:120 | malabo plantain and fish | plate
Malabo pepper soup | fish:120 chili:5 onion:20 water:300 | equatoguinean pepper soup | bowl
`);
X('Guinea-Bissau', 'Bissau-Guinean', AF, `
Caldo de peixe | fish:150 palm_oil:15 tomato:40 onion:20 rice:150 | bissau fish stew | plate
Frango de churrasco (Bissau) | chicken_leg:180 lime:10 rice:150 | bissau grilled chicken | plate
Bissau oyster stew | clams:120 onion:20 lime:5 rice:150 | ostras bissau | plate
Bissau rice and beans | rice:150 cowpeas:100 palm_oil:10 | bissau feijao com arroz | plate
`);
X('New Caledonia', 'New Caledonian', TE, `
Bougna with chicken | chicken_thigh:150 yam:100 sweet_potato:80 taro:60 coconut_milk:60 | kanak chicken bougna | portion
Cerf en civet | beef:150 onion:20 tomato:30 rice:150 | new caledonia deer stew | plate
Bami (New Caledonia) | egg_noodles:150 chicken_meat:60 cabbage:40 soy:10 oil:10 | noumea bami | plate
Salade de poulpe | squid:120 tomato:40 onion:15 lime:10 olive_oil:10 | new caledonia octopus salad | portion
`);
X('Niue', 'Niuean', OC, `
Niue chop suey | rice_noodles:120 chicken_meat:60 cabbage:40 soy:10 oil:10 | niuean chop suey | plate
Niue fish and chips | fish:150 flour:20 oil:15 fries:150 | niue fish chips | plate
Niue taro chips | taro:120 oil:15 | niue taro crisps | bag
Niue pawpaw with coconut cream | papaya:150 coconut_milk:40 | niuean pawpaw | bowl
`);
X('Solomon Islands', 'Solomon Islander', OC, `
Solomon fish soup | fish:120 kale:50 coconut_milk:50 water:200 | solomons fish soup | bowl
Solomon pork and taro | pork_shoulder:120 taro:180 coconut_milk:40 | solomon islands pork taro | plate
Fried fish with kumara (Honiara) | fish:150 oil:12 sweet_potato:150 | honiara fish kumara | plate
Solomon cassava cake | cassava:120 coconut_milk:40 sugar:20 | solomons cassava cake | slice
`);
X('Curaçao', 'Curaçaoan', TE, `
Guiambo | okra:120 fish:60 pork_shoulder:40 water:200 | curacao okra soup | bowl
Karni stoba | beef:150 tomato:40 onion:20 potato:60 | curacao beef stew | bowl
Bitterballen (Curaçao) | beef_mince:40 flour:15 breadcrumbs:15 oil:12 | curacao bitterballen | 5 pieces
Sopi di galina | chicken_meat:100 potato:60 carrots:30 water:300 | curacao chicken soup | bowl
Johnny cake (Curaçao) | flour:60 butter:8 sugar:5 oil:10 | yaniqueque curacao | piece
`);
X('Democratic Republic of the Congo', 'Congolese (DRC)', AF, `
Fufu with beans (Kinshasa) | cassava_cooked:200 kidney:120 palm_oil:10 | kinshasa fufu madesu | plate
Grilled tilapia with chikwangue | fish:200 cassava_cooked:150 chili:3 | kinshasa grilled fish kwanga | plate
Matembele | spinach:150 palm_oil:12 onion:15 | sweet potato leaves congo | portion
Makayabu with rice | salt_cod:70 tomato:50 palm_oil:12 rice:150 | congolese salted fish rice | plate
Poulet mayo | chicken_leg:180 oil:12 fries:120 mayo:20 | kinshasa chicken fries | plate
`);
X('Kiribati', 'I-Kiribati', OC, `
Kiribati fish soup | fish:120 onion:15 water:300 lime:5 | i-kiribati fish soup | bowl
Kiribati rice and tuna | rice:180 tuna:80 | kiribati tuna rice | plate
Kiribati coconut crab soup | crab:100 coconut_milk:50 water:200 | kiribati crab soup | bowl
`);
X('Kuwait', 'Kuwaiti', AS, `
Kuwaiti machboos dyay | chicken_thigh:150 rice:180 tomato:40 onion:20 | kuwaiti chicken machboos | plate
Kuwaiti mutabbaq zubaidi | fish:160 rice:180 onion:20 | kuwaiti pomfret rice | plate
Kuwaiti harees | bulgur:80 chicken_meat:60 ghee:10 | kuwait harees | bowl
Kuwaiti gers ogaily | flour:40 sugar:25 egg:20 cardamom:1 | kuwaiti saffron cake | slice
Kuwaiti balaleet with egg | rice_noodles:80 sugar:15 egg:50 | kuwait balaleet | bowl
`);
X('Liberia', 'Liberian', AF, `
Liberian cassava leaf with rice | spinach:150 palm_oil:20 beef:60 fish:40 rice:180 | liberia cassava leaf | plate
Liberian jollof with chicken | rice:200 tomato_paste:20 oil:15 chicken_thigh:100 | liberia jollof chicken | plate
Liberian fried fish with plantain | fish:150 oil:15 plantain_fried:100 | liberia fish plantain | plate
Liberian kala | flour:60 sugar:10 oil:15 | liberian donut | 3 pieces
`);
X('Maldives', 'Maldivian', AS, `
Mas riha with rice | tuna:120 coconut_milk:60 curry:5 rice:180 | maldivian fish curry rice | plate
Roshi with mas huni | flour:70 oil:8 tuna:50 coconut_meat:30 onion:10 lime:5 | maldivian breakfast | serving
Gulha | flour:30 tuna:30 coconut_meat:15 oil:12 | maldivian fish balls | 5 pieces
Kulhi boakibaa | rice_flour:50 tuna:40 coconut_meat:20 oil:8 | maldivian fish cake | slice
Garudhiya with rice and lime | tuna:100 water:300 rice:150 lime:5 | maldives fish soup rice | plate
`);
X('Palau', 'Palauan', OC, `
Palauan chicken adobo with rice | chicken_thigh:150 soy:15 vinegar:15 garlic:5 rice:150 | palau adobo | plate
Palauan fried fish with tapioca | fish:150 oil:12 cassava_cooked:150 | palau fish tapioca | plate
Palauan coconut crab | crab:150 coconut_milk:40 | palau coconut crab | portion
`);
X('Saint Kitts and Nevis', 'Kittitian', NA, `
Stewed saltfish with spicy plantains and johnnycakes | salt_cod:80 tomato:40 onion:20 oil:10 plantain_fried:80 flour:50 | st kitts national dish | plate
Kittitian goat water | goat:120 tomato:40 flour:10 water:300 | st kitts goat water | bowl
Kittitian conkies | cornmeal:50 coconut_meat:20 sugar:20 pumpkin:30 | conkie | piece
Kittitian rice and peas with chicken | rice:150 kidney:50 coconut_milk:25 chicken_thigh:120 | st kitts rice peas chicken | plate
`);
X('San Marino', 'Sammarinese', EUR, `
Piadina with prosciutto and squacquerone | flour:80 lard:10 ham:40 ricotta:40 | san marino piadina | piece
Cappelletti in brodo | flour:50 egg:20 pork_mince:30 parmesan:10 stock:250 | san marino cappelletti | bowl
Nidi di rondine | pasta:120 ham:30 mozzarella:30 marinara:60 | swallow's nests pasta | portion
Torta Titano | flour:30 sugar:20 hazelnut:15 dark_choc:15 butter:15 | san marino cake | slice
`);
X('Seychelles', 'Seychellois', AF, `
Kari koko zourit | squid:150 coconut_milk:60 curry:4 rice:150 | octopus coconut curry seychelles | plate
Seychelles grilled fish with rice | fish:160 lime:5 chili:3 rice:150 | seychelles grilled fish | plate
Ladob | ripe_plantain:120 coconut_milk:80 sugar:15 cinnamon:1 | seychelles banana dessert | bowl
Seychelles lentil curry | lentils:150 coconut_milk:40 curry:4 rice:150 | seychelles dal | plate
Shark chutney | fish:80 lime:10 onion:15 oil:8 | seychelles satini reken | portion
`);
X('Suriname', 'Surinamese', SA, `
Pom with chicken and rice | taro:120 chicken_thigh:100 oj:20 rice:120 | surinamese pom plate | plate
Roti kip (Surinamese) | flour:80 oil:10 chicken_thigh:120 potato:60 green_beans:40 curry:4 | surinamese chicken roti | plate
Bami (Surinamese) | egg_noodles:150 chicken_meat:60 cabbage:30 soy:10 oil:10 | surinamese bami | plate
Saoto soup | chicken_meat:80 bean_sprouts:30 potato:40 egg_boiled:25 water:300 | saoto | bowl
Broodje pom | roll:70 taro:60 chicken_meat:40 | pom sandwich | sandwich
Bara (Surinamese) | flour:40 split_peas:20 oil:12 | surinamese bara | 2 pieces
`);
X('Tuvalu', 'Tuvaluan', OC, `
Tuvalu fried fish with rice | fish:150 oil:12 rice:150 | tuvalu fish rice | plate
Tuvalu pulaka chips | taro:120 oil:15 | tuvalu taro chips | bag
Tuvalu chicken in coconut | chicken_thigh:150 coconut_milk:60 | tuvalu coconut chicken | portion
`);
X('Western Sahara', 'Sahrawi', TE, `
Sahrawi tea with bread | green_tea:200 sugar:15 mint:2 bread:60 | atay sahrawi | serving
Sahrawi lentil stew | lentils:150 tomato:40 onion:20 oil:10 | sahrawi lentils | bowl
Sahrawi rice with fish | rice:180 fish:120 tomato:40 oil:10 | sahrawi fish rice | plate
`);

// ======================= ROUND 11: MORE REAL DISHES, COUNTRIES WITH 14-16 =======================
X('Andorra', 'Andorran', EUR, `
Escudella i carn d'olla | pork_shoulder:60 chicken_meat:50 potato:60 cabbage:50 chickpeas:40 pasta:30 water:300 | andorran meat and vegetable stew | bowl
Trinxat with bacon | potato:150 cabbage:120 bacon:30 olive_oil:10 | andorra trinxat | portion
Truites de carreroles | egg:100 mushrooms:60 olive_oil:8 | andorran mushroom omelette | omelette
Andorran river trout | trout:180 ham:20 olive_oil:8 | truita a l'andorrana | portion
`);
X('Aruba', 'Aruban', TE, `
Keshi yena (Aruban) | gouda:80 chicken_meat:80 tomato:30 onion:15 raisins:10 | aruba stuffed cheese | portion
Pan bati with fish | flour:70 milk:40 fish:120 oil:12 | aruba pancake with fish | plate
Aruban fish soup | fish:120 potato:60 tomato:40 water:300 | sopi di pisca aruba | bowl
Pastechi (Aruban) | flour:40 beef_mince:30 gouda:15 oil:12 | aruba pastechi | piece
`);
X('Barbados', 'Bajan', NA, `
Cou-cou and flying fish | cornmeal:90 okra:60 water:180 fish:120 tomato:30 onion:15 | bajan national dish | plate
Bajan macaroni pie | pasta:120 cheddar:40 egg:25 evaporated:40 | barbados macaroni pie | slice
Bajan fish cakes | salt_cod:50 flour:30 oil:12 | barbados fish cakes | 3 cakes
Pudding and souse | sweet_potato:150 pork_shoulder:100 cucumber:30 lime:10 | bajan pudding souse | plate
Bajan cutter with flying fish | roll:80 fish:80 oil:10 | barbados fish cutter | sandwich
`);
X('Brunei', 'Bruneian', AS, `
Ambuyat with cacah | tapioca:80 water:250 fish:60 chili:3 | brunei sago with dip | bowl
Nasi katok | rice:180 chicken_fried:100 chili:5 | brunei nasi katok | pack
Kelupis | sticky_rice:100 coconut_milk:20 | brunei glutinous rice parcel | 2 pieces
Beef rendang (Brunei) | beef:150 coconut_milk:60 chili:5 rice:150 | brunei rendang rice | plate
`);
X('Burkina Faso', 'Burkinabé', AF, `
Tô with sauce gombo | millet:90 water:200 okra:80 beef:60 | burkina to with okra | plate
Riz gras (Burkina) | rice:180 tomato_paste:15 oil:15 beef:80 | burkinabe fatty rice | plate
Poulet bicyclette | chicken_leg:200 onion:20 | burkina grilled chicken | portion
Babenda | spinach:120 cowpeas:60 peanuts:20 | burkina greens and beans | bowl
Zoom-koom | millet:30 ginger:5 water:250 sugar:15 | burkina millet drink | glass
`);
X('Estonia', 'Estonian', EUR, `
Verivorst with lingonberry | sausage:120 potato:100 cranberries:20 | estonian blood sausage | plate
Sült | pork_shoulder:100 gelatine:5 | estonian meat jelly | portion
Kama with kefir (Estonian) | barley:40 kefir:200 sugar:10 | estonian kama | bowl
Mulgikapsad | sauerkraut:150 pork_belly:80 barley:20 | estonian sauerkraut pork | portion
Estonian pancakes with jam | flour:60 egg:30 milk:120 jam:20 | pannkoogid | 2 pancakes
`);
X('Guadeloupe', 'Guadeloupean', TE, `
Colombo de poulet | chicken_thigh:150 curry:5 potato:60 rice:150 | guadeloupe chicken colombo | plate
Accras de morue | salt_cod:40 flour:40 oil:15 | guadeloupe cod fritters | 5 fritters
Bokit au thon | flour:70 oil:15 tuna:50 | guadeloupe bokit tuna | sandwich
Court-bouillon de poisson | fish:160 tomato:50 onion:20 lime:5 rice:150 | guadeloupe fish court-bouillon | plate
`);
X('Hong Kong', 'Hong Kong', AS, `
Wonton noodle soup | egg_noodles:120 shrimp:50 pork_mince:30 flour:20 stock:300 | hong kong wonton mein | bowl
Char siu rice | pork_roast:120 hoisin:15 rice:200 | bbq pork rice | plate
Pineapple bun with butter | flour:60 sugar:15 butter:15 | bolo bao | bun
Hong Kong egg tart | flour:30 butter:15 egg:25 sugar:12 milk:20 | dan tat | tart
Hong Kong milk tea | black_tea:200 evaporated:40 sugar:10 | hk milk tea | cup
Macaroni soup with ham and egg | pasta:70 ham:30 egg_fried:50 stock:250 | hong kong breakfast macaroni | bowl
`);
X('Liechtenstein', 'Liechtenstein', EUR, `
Käsknöpfle with onions | flour:80 egg:30 swiss:40 onion:30 butter:10 | liechtenstein cheese dumplings | plate
Riebel with coffee | cornmeal:80 milk:150 butter:10 coffee:200 | liechtenstein riebel | serving
Hafalaab | flour:60 cornmeal:20 ham:50 water:250 | liechtenstein dumpling soup | bowl
`);
X('Macau', 'Macanese', AS, `
Minchi | beef_mince:100 potato:80 soy:10 egg_fried:50 rice:150 | macanese minchi | plate
Pork chop bun | pork_tenderloin:100 roll:70 | macau pork chop bun | bun
African chicken (Macanese) | chicken_leg:200 peanut_butter:20 coconut_milk:30 chili:3 | galinha africana | portion
Portuguese egg tart (Macau) | puff_pastry:30 egg:25 cream:20 sugar:12 | macau egg tart | tart
Serradura | cream:80 condensed:30 crackers:20 | macau sawdust pudding | cup
`);
X('Mauritius', 'Mauritian', AF, `
Mauritian chicken curry with rice | chicken_thigh:150 curry:6 potato:60 tomato:40 rice:150 | carri poulet | plate
Mauritian fried noodles | egg_noodles:150 chicken_meat:50 cabbage:30 soy:10 oil:10 | mine frite | plate
Octopus vindaye | squid:120 mustard:10 vinegar:10 turmeric:2 oil:10 | mauritian vindaye ourite | portion
Mauritian boulettes in broth | fish:50 flour:20 stock:250 | boulette soup | bowl
Alouda (Mauritian) | milk:250 tapioca:15 sugar:20 | mauritian alouda | glass
`);
X('Monaco', 'Monégasque', EUR, `
Barbagiuan | flour:40 spinach:40 ricotta:25 oil:12 | monaco fried ravioli | 3 pieces
Socca | chickpea_flour:60 olive_oil:10 water:100 | monaco chickpea pancake | portion
Stocafi | salt_cod:120 tomato:80 olives:20 olive_oil:10 | monaco stockfish stew | bowl
Pan bagnat | baguette:120 tuna:50 egg_boiled:30 tomato:40 olives:10 olive_oil:10 | nice sandwich monaco | sandwich
Fougasse monégasque | flour:60 butter:15 sugar:15 | monaco fougasse | piece
`);
X('Réunion', 'Réunionese', TE, `
Rougail saucisse with rice | sausage:120 tomato:80 onion:20 rice:150 cowpeas:60 | reunion rougail saucisse | plate
Cari poulet with rice | chicken_thigh:150 turmeric:2 tomato:40 rice:150 | reunion chicken cari | plate
Samoussas (Réunion) | flour:30 chicken_mince:30 oil:12 | reunion samosas | 3 pieces
Bouchons | pork_mince:60 flour:30 | reunion steamed dumplings | 4 pieces
Gâteau patate (Réunion) | sweet_potato:100 sugar:20 butter:10 flour:15 | reunion sweet potato cake | slice
`);
X('Saint Lucia', 'Saint Lucian', NA, `
Green fig and saltfish (Saint Lucia) | green_plantain:200 salt_cod:80 onion:20 oil:10 | st lucia national dish | plate
Bouyon (Saint Lucia) | beef:80 kidney:40 yam:60 flour:20 water:300 | st lucia bouyon | bowl
Saint Lucian accra | salt_cod:40 flour:40 oil:15 | st lucia fish fritters | 5 fritters
Bakes and cocoa tea (Saint Lucia) | flour:70 oil:12 cocoa_powder:10 milk:150 sugar:10 | st lucia breakfast | serving
`);
X('São Tomé and Príncipe', 'Santomean', AF, `
Calulu de galinha | chicken_thigh:150 palm_oil:15 okra:60 spinach:60 | sao tome chicken calulu | bowl
Peixe grelhado com banana | fish:160 green_plantain:150 | sao tome grilled fish plantain | plate
Feijão com bacalhau | kidney:150 salt_cod:60 palm_oil:10 | sao tome beans and cod | plate
`);
X('Turkmenistan', 'Turkmen', AS, `
Dograma (Turkmen) | bread:80 lamb:80 tomato:40 onion:20 stock:250 | turkmen bread soup | bowl
Ishlekli | flour:80 lamb_mince:80 onion:20 | turkmen meat pie | slice
Manty (Turkmen) | flour:60 lamb_mince:60 onion:20 | turkmen dumplings | 4 dumplings
Turkmen shashlik | lamb:150 onion:20 | turkmen kebab | 2 skewers
`);
X('Afghanistan', 'Afghan', AS, `
Kabuli pulao | rice:180 lamb:100 carrots:40 raisins:15 oil:15 | afghan national rice | plate
Mantu (Afghan) | flour:60 beef_mince:60 yogurt:40 lentils:20 | afghan dumplings | plate
Ashak | flour:60 leeks:40 yogurt:40 beef_mince:30 | afghan leek dumplings | plate
Bolani | flour:70 potato:60 spring_onion:10 oil:12 | afghan stuffed flatbread | piece
Shorwa (Afghan) | lamb:80 potato:60 chickpeas:30 water:300 | afghan soup | bowl
Chapli kebab with naan | beef_mince:120 onion:20 tomato:20 naan:80 | afghan chapli kebab | plate
`);
X('Antigua and Barbuda', 'Antiguan', NA, `
Fungee and pepperpot | cornmeal:90 okra:40 water:180 beef:60 spinach:60 pumpkin:40 | antigua national dish | plate
Ducana with saltfish | sweet_potato:120 coconut_meat:20 flour:20 sugar:10 salt_cod:60 | antiguan ducana | plate
Antiguan chop-up | eggplant:120 spinach:60 okra:40 butter:5 | antigua chop up | portion
`);
X('Belize', 'Belizean', NA, `
Rice and beans with stew chicken (Belize) | rice:150 kidney:60 coconut_milk:25 chicken_thigh:120 | belize sunday dinner | plate
Garnaches | corn_tortilla:40 refried:40 cabbage:20 cotija:10 oil:8 | belize garnaches | 3 pieces
Belizean panades | masa:50 fish:40 oil:12 | belize panades | 3 pieces
Hudut (Belize) | fish:150 coconut_milk:80 green_plantain:150 | garifuna fish coconut plantain | bowl
Boil up | fish:80 egg_boiled:50 cassava:80 sweet_potato:80 green_plantain:80 tomato:30 | belize boil up | plate
`);
X('Bhutan', 'Bhutanese', AS, `
Phaksha paa | pork_belly:120 radish:60 chili:10 | bhutanese pork with radish | portion
Jasha maru | chicken_thigh:150 tomato:40 onion:20 chili:5 | bhutanese chicken stew | bowl
Kewa datshi with red rice | potato:150 cheddar:40 chili:5 rice:150 | bhutan potato cheese red rice | plate
Momos (Bhutanese) | flour:50 cheddar:20 cabbage:30 | bhutanese cheese momos | 5 momos
`);
X('Botswana', 'Botswanan', AF, `
Seswaa with pap | beef:150 cornmeal:100 water:200 | botswana national dish | plate
Bogobe jwa lerotse | sorghum:80 pumpkin:80 water:200 | botswana sorghum with melon | bowl
Magwinya | flour:70 sugar:10 oil:15 | botswana fat cakes | 2 pieces
Morogo with pap | spinach:120 cornmeal:90 water:180 oil:5 | botswana morogo | plate
`);
X('Comoros', 'Comorian', AF, `
Langouste à la vanille | crab:150 butter:10 cream:20 rice:150 | comoros lobster vanilla | plate
Pilao (Comorian) | rice:180 beef:80 onion:20 cardamom:1 | comoros pilau | plate
Mataba | spinach:150 coconut_milk:60 | comorian cassava leaves coconut | bowl
`);
X('Grenada', 'Grenadian', NA, `
Oil down (Grenadian) | breadfruit:150 salt_cod:40 chicken_meat:40 coconut_milk:80 spinach:40 flour:20 | grenada national dish | bowl
Grenadian lambi | clams:120 tomato:40 onion:20 rice:150 | grenada conch stew | plate
Grenadian roti | flour:80 oil:10 chicken_thigh:100 potato:60 curry:4 | grenada roti | roti
`);
X('Iraq', 'Iraqi', AS, `
Masgouf | fish:220 tomato:40 onion:20 | iraqi grilled carp | portion
Quzi | lamb:150 rice:180 almonds:10 raisins:10 | iraqi lamb rice | plate
Dolma (Iraqi) | rice:80 lamb_mince:50 onion:40 tomato:40 eggplant:60 | iraqi dolma | plate
Kubba halab | rice_flour:40 potato:30 beef_mince:40 oil:12 | iraqi rice kubba | 2 pieces
Tashreeb | bread:80 chickpeas:60 lamb:60 stock:200 | iraqi bread stew | bowl
Kahi with geymar | flour:60 butter:15 cream:30 honey:15 | iraqi breakfast pastry | serving
`);
X('Latvia', 'Latvian', EUR, `
Grey peas with bacon (Latvian) | split_peas:150 bacon:30 onion:20 | latvian peleki zirni | bowl
Latvian potato pancakes | potato:150 egg:20 flour:15 oil:12 sour_cream:30 | latvian kartupelu pankukas | 3 pancakes
Rasols | potato:80 beets:40 pickles:30 ham:40 mayo:20 egg_boiled:25 | latvian potato salad | portion
Latvian pīrāgi | flour:50 bacon:25 onion:10 | bacon buns | 2 buns
Latvian cold beet soup | beets:100 kefir:200 cucumber:40 egg_boiled:25 dill:2 | aukstā zupa | bowl
`);
X('Libya', 'Libyan', AF, `
Bazeen | barley:100 lamb:80 tomato_paste:15 potato:50 egg_boiled:25 | libyan national dish | plate
Sharba libiya | lamb:60 pasta:40 tomato_paste:15 chickpeas:30 water:300 | libyan soup | bowl
Usban | rice:60 lamb_mince:40 liver:30 | libyan stuffed sausage | portion
Mbakbaka | pasta:150 lamb:80 tomato_paste:20 chickpeas:30 | libyan pasta | plate
Libyan couscous with lamb | couscous:180 lamb:100 pumpkin:50 chickpeas:30 | kuskusi | plate
`);
X('Lithuania', 'Lithuanian', EUR, `
Cepelinai | potato:250 pork_mince:60 sour_cream:30 bacon:15 | lithuanian zeppelins | 2 dumplings
Šaltibarščiai | beets:100 kefir:200 cucumber:40 egg_boiled:25 dill:2 potato:100 | lithuanian cold beet soup | bowl
Kugelis | potato:200 bacon:30 egg:25 milk:30 | lithuanian potato pudding | slice
Kibinai (Lithuanian) | flour:60 lamb_mince:40 onion:10 butter:10 | lithuanian kibinai | piece
Lithuanian potato pancakes | potato:150 egg:20 flour:15 oil:12 sour_cream:30 | bulviniai blynai | 3 pancakes
`);
X('Luxembourg', 'Luxembourgish', EUR, `
Judd mat Gaardebounen | pork_shoulder:150 fava:120 potato:100 | luxembourg smoked pork broad beans | plate
Gromperekichelcher | potato:150 onion:20 egg:20 flour:15 oil:15 | luxembourg potato fritters | 3 fritters
Kniddelen | flour:80 egg:30 milk:40 bacon:20 butter:10 | luxembourg dumplings | plate
Paschtéit (Luxembourg meat pie) | puff_pastry:60 pork_mince:60 | luxembourg pate pie | slice
`);
X('Mali', 'Malian', AF, `
Tigadèguèna | peanut_butter:40 beef:100 tomato:40 rice:180 | malian peanut stew | plate
Malian riz au gras | rice:180 beef:80 tomato_paste:15 oil:15 | mali fat rice | plate
Fakoye with rice | spinach:100 lamb:80 oil:10 rice:180 | malian fakoye | plate
Malian tô with sauce | millet:90 water:200 okra:80 beef:60 | mali to | plate
`);
X('Martinique', 'Martiniquais', TE, `
Colombo de cabri | goat:150 curry:5 potato:60 rice:150 | martinique goat colombo | plate
Accras de morue (Martinique) | salt_cod:40 flour:40 oil:15 | martinique cod fritters | 5 fritters
Chiquetaille de morue | salt_cod:80 onion:20 lime:10 olive_oil:8 | martinique shredded cod | portion
Féroce d'avocat | avocado:100 salt_cod:40 cassava:30 chili:2 | martinique feroce | portion
`);
X('Moldova', 'Moldovan', EUR, `
Mămăligă with brânză and smântână | cornmeal:100 water:250 feta:50 sour_cream:40 | moldovan polenta with cheese | plate
Sarmale (Moldovan) | cabbage:100 pork_mince:60 rice:30 sour_cream:30 | moldovan cabbage rolls | 4 rolls
Plăcintă cu cartofi | flour:60 potato:60 oil:10 | moldovan potato pie | piece
Moldovan chicken zeamă | chicken_meat:80 pasta:30 carrots:20 water:300 | moldovan chicken soup | bowl
`);
X('Mongolia', 'Mongolian', AS, `
Buuz (Mongolian) | flour:60 beef_mince:70 onion:15 | mongolian steamed dumplings | 4 buuz
Khuushuur (Mongolian) | flour:60 beef_mince:60 oil:12 | mongolian fried pies | 2 pieces
Tsuivan (Mongolian) | flour:80 beef:80 carrots:30 cabbage:30 oil:10 | mongolian noodle stir fry | plate
Mongolian milk tea | black_tea:150 milk:100 | suutei tsai | cup
Guriltai shul | flour:40 beef:60 potato:40 water:300 | mongolian noodle soup | bowl
`);
X('Namibia', 'Namibian', AF, `
Kapana with pap | beef:150 chili:3 cornmeal:90 water:180 | namibia street meat | plate
Oshifima with stew | millet:90 water:180 beef:80 tomato:30 | namibian oshifima | plate
Namibian potjie | beef:120 potato:80 carrots:40 onion:20 | namibia potjiekos | bowl
Vetkoek with mince (Namibian) | flour:70 oil:15 beef_mince:60 | namibia vetkoek | piece
`);
X('Bosnia and Herzegovina', 'Bosnian', EUR, `
Ćevapi with somun | beef_mince:150 bread:80 onion:20 | bosnian cevapi | 10 cevapi
Bosnian pot (bosanski lonac) | beef:100 potato:80 cabbage:60 carrots:30 tomato:30 | bosanski lonac | bowl
Sarma (Bosnian) | cabbage:100 beef_mince:60 rice:30 | bosnian cabbage rolls | 4 rolls
Japrak | cabbage:80 beef_mince:50 rice:25 | bosnian stuffed leaves | 4 rolls
Tufahije | apple:150 walnuts:15 sugar:25 cream:20 | bosnian stuffed apple | 1 apple
`);
X('Cabo Verde', 'Cape Verdean', AF, `
Cachupa rica | hominy:120 kidney:60 sausage:40 pork_shoulder:50 cabbage:30 | cape verde cachupa rich | bowl
Cachupa refogada with egg | hominy:150 kidney:60 egg_fried:50 oil:10 | cape verde fried cachupa breakfast | plate
Pastel de atum | flour:40 tuna:30 oil:12 | cape verde tuna pastry | 2 pieces
Buzio | clams:120 tomato:40 onion:20 | cape verde conch stew | bowl
`);
X('Kosovo', 'Kosovar', EUR, `
Flija | flour:70 cream:40 butter:15 | kosovo layered pancake | slice
Pite me mish | phyllo:60 beef_mince:50 onion:15 oil:10 | kosovo meat pie | slice
Tavë Prizreni | lamb:120 tomato:50 green_pepper:40 | prizren lamb casserole | portion
Kosovo stuffed peppers | green_pepper:150 beef_mince:60 rice:30 | speca të mbushura | 2 peppers
`);
X('Montenegro', 'Montenegrin', EUR, `
Kačamak (Montenegrin) | cornmeal:60 potato:80 cheddar:30 butter:10 | montenegro kacamak | plate
Crni rižoto | rice:150 squid:100 olive_oil:10 | montenegro black risotto | plate
Ćevapi (Montenegrin) | beef_mince:150 onion:20 bread:60 | montenegro cevapi | plate
Montenegrin lamb in milk | lamb:150 milk:120 potato:80 | jagnjetina u mlijeku | plate
`);
X('Oman', 'Omani', AS, `
Shuwa (Omani) | lamb:150 rice:150 | omani slow-cooked lamb | plate
Mashuai | fish:180 rice:150 lime:5 | omani kingfish with rice | plate
Omani halwa | sugar:30 cornstarch:15 ghee:10 cardamom:1 | omani halwa | portion
Majboos dajaj (Omani) | chicken_thigh:150 rice:180 tomato:40 | omani chicken majboos | plate
`);
X('Slovakia', 'Slovak', EUR, `
Bryndzové halušky with bacon | potato:150 flour:40 feta:60 bacon:20 | slovak national dish | plate
Kapustnica (Slovak) | sauerkraut:150 sausage:50 mushrooms:20 potato:40 | slovak sauerkraut soup | bowl
Pirohy with bryndza | flour:70 potato:50 feta:30 butter:10 | slovak pierogi | plate
Segedínsky guláš | pork_shoulder:120 sauerkraut:100 sour_cream:30 | slovak szeged goulash | bowl
Lokše with poppy | potato:100 flour:40 sugar:10 | slovak potato pancakes | 2 pieces
`);
X('Yemen', 'Yemeni', AS, `
Saltah | lamb:60 potato:60 fenugreek:5 tomato:40 water:200 | yemeni national stew | bowl
Mandi (Yemeni lamb) | lamb:150 rice:180 onion:20 | yemen lamb mandi | plate
Fahsa | lamb:120 fenugreek:5 tomato:30 | yemeni shredded lamb stew | bowl
Shafut | yogurt:150 flour:40 cucumber:30 | yemeni yogurt bread salad | bowl
Bint al sahn | flour:60 butter:20 egg:15 honey:20 | yemeni honey cake | slice
Malawah with honey | flour:70 ghee:15 honey:15 | yemeni flatbread breakfast | piece
`);

// ======================= ROUND 12: MORE REAL DISHES, COUNTRIES WITH 15-19 =======================
X('Azerbaijan', 'Azerbaijani', AS, `
Shah plov | rice:150 lamb:100 raisins:15 butter:15 apricot_dried:15 | azerbaijani shah plov | plate
Dushbara | flour:40 lamb_mince:40 onion:10 stock:250 | azeri dumpling soup | bowl
Qutab with greens | flour:60 spinach:60 butter:8 | azeri herb flatbread | 2 pieces
Lyulya kebab | lamb_mince:150 onion:20 | azerbaijani lula kebab | 2 skewers
Piti | lamb:120 chickpeas:40 potato:60 water:250 | azerbaijani lamb pot soup | bowl
Dolma (Azerbaijani) | rice:40 lamb_mince:60 onion:20 | azerbaijani vine leaf dolma | 8 pieces
`);
X('Belarus', 'Belarusian', EUR, `
Draniki with sour cream | potato:200 onion:20 egg:20 flour:10 oil:15 sour_cream:40 | belarusian potato pancakes | 3 pancakes
Machanka with bliny | pork_shoulder:100 sour_cream:40 flour:60 milk:80 egg:20 | belarusian pork gravy pancakes | plate
Belarusian potato babka | potato:200 bacon:30 onion:20 egg:20 | belarusian potato babka | portion
Kalduny with meat | flour:60 potato:100 pork_mince:50 | belarusian stuffed potato dumplings | 4 pieces
Belarusian cold borscht (khaladnik) | beets:100 kefir:200 cucumber:40 egg_boiled:25 dill:2 | holodnik | bowl
`);
X('Benin', 'Beninese', AF, `
Amiwo with chicken | cornmeal:90 tomato_paste:15 oil:10 chicken_thigh:120 | benin red maize with chicken | plate
Pâte noire with gboma | cornmeal:100 water:200 spinach:100 palm_oil:12 fish:50 | benin pate with greens | plate
Aloko (Benin) | ripe_plantain:150 oil:15 | benin fried plantain | portion
Benin peanut stew with chicken | peanut_butter:40 chicken_thigh:100 tomato:40 | benin groundnut sauce | bowl
Wagasi with tomato sauce | ricotta:100 oil:10 tomato:50 | benin fulani cheese | portion
`);
X('Malta', 'Maltese', EUR, `
Pastizzi with ricotta | puff_pastry:60 ricotta:40 | maltese ricotta pastry | 2 pieces
Pastizzi with peas | puff_pastry:60 peas:40 curry:1 | maltese pea pastry | 2 pieces
Ftira biż-żejt | bread:100 tomato:40 tuna:40 olives:10 capers:5 olive_oil:10 | maltese tuna sandwich | sandwich
Timpana (Maltese) | pasta:120 beef_mince:60 marinara:60 pie_crust:50 egg:20 | maltese baked macaroni pie | slice
Bigilla with galletti | fava:120 garlic:3 olive_oil:10 crackers:20 | maltese bean dip | portion
Lampuki pie | fish:100 spinach:50 olives:10 pie_crust:60 | maltese fish pie | slice
`);
X('North Korea', 'North Korean', AS, `
Pyongyang onban | rice:180 chicken_meat:60 mushrooms:30 stock:200 | pyongyang hot rice | bowl
Kimchi (North Korean, white) | cabbage:150 radish:30 garlic:3 | baek kimchi | portion
Okssu guksu | rice_noodles:150 cabbage:40 stock:250 | north korean corn noodles | bowl
Dubu bap, North Korean | tofu:120 rice:80 chili:3 soy:8 | north korean injogogi bap | portion
`);
X('Slovenia', 'Slovenian', EUR, `
Kranjska klobasa with mustard and bread | sausage:120 mustard:10 bread:50 | carniolan sausage | plate
Idrijski žlikrofi | flour:60 potato:80 bacon:15 | slovenian potato dumplings | plate
Jota | sauerkraut:100 kidney:80 potato:60 pork_belly:30 | slovenian bean sauerkraut stew | bowl
Štruklji with cottage cheese | flour:60 cottage:80 egg:15 butter:10 | slovenian rolled dumplings | 2 slices
Prekmurska gibanica | phyllo:50 cottage:40 apple:30 walnuts:15 sugar:15 butter:10 | slovenian layer cake | slice
Ričet | barley:50 kidney:40 ham:40 carrots:20 water:250 | slovenian barley stew | bowl
`);
X('Syria', 'Syrian', AS, `
Kibbeh bil sanieh | bulgur:60 beef_mince:80 pine_nuts:8 onion:15 oil:10 | syrian baked kibbeh | slice
Shakriyeh | lamb:120 yogurt:200 rice:150 | syrian lamb in yogurt | plate
Muhammara with bread | red_pepper:60 walnuts:20 breadcrumbs:10 olive_oil:10 pita:60 | syrian pepper walnut dip | portion
Fatteh (Syrian) | chickpeas:120 pita:50 yogurt:100 tahini:10 pine_nuts:5 | fatteh hummus | bowl
Yalanji | rice:60 tomato:30 parsley:10 olive_oil:10 | syrian vegetarian stuffed vine leaves | 8 pieces
Kebab halabi | lamb_mince:150 tomato:40 onion:15 pita:60 | aleppo kebab | plate
`);
X('The Bahamas', 'Bahamian', NA, `
Conch salad | clams:120 tomato:40 onion:20 lime:15 green_pepper:20 | bahamian conch salad | bowl
Steamed fish with johnnycake | fish:160 tomato:40 onion:20 flour:60 butter:10 | bahamian steamed fish | plate
Bahamian souse | chicken_meat:120 potato:60 lime:15 water:250 | chicken souse | bowl
Bahamian macaroni and cheese | pasta:120 cheddar:50 egg:20 evaporated:40 | bahamas baked mac | slice
Fried snapper with peas and rice | fish:180 oil:15 rice:150 cowpeas:50 | bahamian fried fish plate | plate
`);
X('United Arab Emirates', 'Emirati', AS, `
Machboos laham (Emirati) | lamb:150 rice:180 tomato:40 onion:20 | emirati lamb machboos | plate
Harees (Emirati) | bulgur:80 chicken_meat:60 ghee:10 | emirati harees | bowl
Thareed (Emirati) | bread:80 lamb:80 potato:60 pumpkin:40 stock:200 | emirati thareed | bowl
Luqaimat | flour:50 sugar:10 oil:15 dates:15 | emirati sweet dumplings | 6 pieces
Chebab with date syrup | flour:60 egg:20 milk:60 dates:15 | emirati pancakes | 2 pancakes
Emirati shawarma wrap | chicken_thigh:100 pita:70 garlic:5 fries:30 | dubai shawarma | wrap
`);
X('Zambia', 'Zambian', AF, `
Nshima with ifisashi | cornmeal:100 water:200 spinach:100 peanut_butter:30 | zambian greens in peanut | plate
Nshima with kapenta | cornmeal:100 water:200 fish:60 tomato:40 oil:10 | zambian kapenta | plate
Nshima with beef stew (Zambian) | cornmeal:100 water:200 beef:100 tomato:40 onion:20 | zambian beef stew | plate
Chikanda | peanuts:40 water:50 chili:2 | african polony | slice
Vitumbuwa | flour:60 sugar:10 oil:15 | zambian fritters | 3 pieces
`);
X('Burundi', 'Burundian', AF, `
Beans and plantain (Burundi) | kidney:150 green_plantain:150 palm_oil:10 | burundi beans plantain | plate
Ndagala with ugali (Burundi) | fish:60 oil:10 cornmeal:100 water:200 | burundi small fish | plate
Boko boko harees | bulgur:80 chicken_meat:60 | burundi wheat and chicken | bowl
Burundian goat brochettes | goat:150 onion:20 | burundi brochettes | 3 skewers
`);
X('Cyprus', 'Cypriot', EUR, `
Halloumi with watermelon (Cypriot) | halloumi:60 watermelon:200 | cyprus summer plate | plate
Souvlakia with pitta (Cypriot) | pork_shoulder:120 pita:70 tomato:30 cucumber:30 | cypriot souvlaki | pitta
Kleftiko (Cypriot) | lamb_shoulder:200 potato:150 | cypriot slow-cooked lamb | plate
Sheftalia | pork_mince:120 onion:20 parsley:5 | cypriot sausage | 3 sheftalia
Louvi with silverbeet | cowpeas:150 spinach:80 olive_oil:15 lemon:5 | cypriot black-eyed peas | plate
Afelia | pork_shoulder:150 coriander_seed:3 potato:100 | cypriot pork coriander | plate
`);
X('Myanmar', 'Burmese', AS, `
Mohinga with fritters | rice_noodles:150 fish:60 chickpea_flour:20 stock:300 lemongrass:5 | burmese fish noodle soup | bowl
Ohn no khao swe | egg_noodles:150 chicken_meat:60 coconut_milk:80 chickpea_flour:10 | burmese coconut noodles | bowl
Lahpet thoke | cabbage:60 tomato:30 peanuts:15 sesame:5 oil:10 | tea leaf salad | plate
Shan tofu salad | chickpea_flour:60 water:150 chili:3 peanuts:10 | burmese chickpea tofu | plate
Burmese chicken curry with rice | chicken_thigh:150 onion:40 oil:15 turmeric:2 rice:150 | sibyan | plate
`);
X('North Macedonia', 'Macedonian', EUR, `
Tavče gravče with bread | kidney:150 onion:20 red_pepper:20 oil:10 bread:50 | macedonian baked beans | plate
Ajvar with bread and cheese | red_pepper:80 eggplant:30 oil:10 bread:60 feta:30 | macedonian pepper relish | plate
Pastrmajlija (Macedonian) | flour:100 pork_shoulder:80 egg:25 | macedonian meat pie | slice
Selsko meso | pork_shoulder:120 mushrooms:40 onion:20 | macedonian village meat | portion
Turli tava | eggplant:60 zucchini:60 okra:40 potato:60 lamb:80 | macedonian vegetable bake | plate
`);
X('Paraguay', 'Paraguayan', SA, `
Sopa paraguaya | cornmeal:60 cheddar:40 egg:30 milk:60 onion:20 butter:10 | paraguayan corn bread | slice
Chipa | tapioca:50 cheddar:30 egg:15 butter:10 | paraguayan cheese bread | 3 pieces
Mbejú | tapioca:60 cheddar:30 milk:30 | paraguayan starch pancake | piece
Vori vori | chicken_meat:80 cornmeal:40 cheddar:20 water:300 | paraguayan dumpling soup | bowl
Bife koygua | beef_sirloin:150 egg_fried:50 onion:30 tomato:30 | paraguayan steak with egg | plate
Chipa guasu | corn:150 cheddar:40 egg:30 milk:40 | paraguayan corn cake | slice
`);
X('Rwanda', 'Rwandan', AF, `
Isombe with rice | spinach:150 peanut_butter:30 palm_oil:10 rice:150 | rwandan cassava leaves | plate
Brochettes with fries (Rwanda) | goat:150 fries:120 | rwanda brochette chips | plate
Rwandan beans with sweet potato | kidney:150 sweet_potato:150 onion:15 oil:10 | ibishyimbo | plate
Matoke (Rwanda) | green_plantain:250 tomato:40 onion:20 oil:10 | rwandan plantain stew | bowl
`);
X('Uzbekistan', 'Uzbek', AS, `
Uzbek plov (osh) | rice:150 lamb:100 carrots:60 chickpeas:30 oil:15 | uzbek national plov | plate
Samsa (Uzbek) | flour:60 lamb_mince:50 onion:20 butter:10 | uzbek tandoor samsa | piece
Lagman (Uzbek) | egg_noodles:150 lamb:80 red_pepper:30 tomato:30 | uzbek laghman | bowl
Shashlik (Uzbek) | lamb:150 onion:20 | uzbek kebab | 2 skewers
Shurpa (Uzbek) | lamb:100 potato:80 carrots:40 chickpeas:30 water:300 | uzbek shorva | bowl
Non with tea (Uzbek breakfast) | bread:100 black_tea:200 | uzbek bread and tea | serving
`);
X('Costa Rica', 'Costa Rican', NA, `
Casado with chicken | rice:150 black_beans:100 chicken_thigh:100 plantain_fried:60 cabbage:30 | costa rica casado | plate
Gallo pinto with eggs | rice:120 black_beans:80 egg_scrambled:80 | costa rican breakfast | plate
Olla de carne | beef:100 cassava:60 potato:60 corn:40 carrots:30 water:300 | costa rican beef soup | bowl
Arroz con pollo (Costa Rican) | rice:180 chicken_meat:80 peas:20 carrots:20 | tico rice and chicken | plate
Chifrijo | rice:100 black_beans:80 pork_belly:60 tomato:30 avocado:30 | costa rican bar bowl | bowl
`);
X('Eritrea', 'Eritrean', AF, `
Zigni with injera (Eritrean) | beef:120 tomato:40 onion:30 oil:10 flour:120 | eritrean spicy beef | plate
Shiro with injera (Eritrean) | chickpea_flour:40 onion:20 oil:10 water:150 flour:120 | eritrean shiro | plate
Ful (Eritrean breakfast) | fava:150 onion:20 tomato:30 oil:10 bread:60 | eritrean ful | plate
Hilbet with bread | lentils:80 fenugreek:3 bread:60 | eritrean lentil dip | portion
`);
X('Iceland', 'Icelandic', EUR, `
Kjötsúpa with lamb | lamb:100 potato:80 swede:60 carrots:40 water:300 | icelandic lamb soup | bowl
Plokkfiskur with rye bread | fish:120 potato:100 milk:50 butter:10 rye_bread:40 | icelandic fish stew | plate
Skyr with blueberries | greek_yogurt:200 blueberries:60 | icelandic skyr | bowl
Icelandic hot dog (pylsur) | sausage:60 roll:50 onion:15 ketchup:10 mustard:10 | pylsa | hot dog
Kleinur (Icelandic) | flour:50 sugar:10 oil:12 | icelandic twisted doughnuts | 3 pieces
Grilled lamb with potatoes (Icelandic) | lamb_chops:150 potato:150 | icelandic lamb dinner | plate
`);
X('Madagascar', 'Malagasy', AF, `
Romazava | beef:100 spinach:100 tomato:40 water:250 rice:150 | malagasy national dish | plate
Ravitoto with pork | spinach:150 pork_shoulder:80 coconut_milk:30 rice:150 | malagasy cassava leaves pork | plate
Akoho sy voanio | chicken_thigh:150 coconut_milk:60 tomato:30 rice:150 | malagasy coconut chicken | plate
Mofo gasy | rice_flour:50 coconut_milk:30 sugar:10 | malagasy rice cakes | 3 pieces
Koba | peanuts:30 banana:40 rice_flour:30 sugar:10 | malagasy peanut cake | slice
`);
X('Palestine', 'Palestinian', AS, `
Musakhan | chicken_leg:180 onion:80 olive_oil:20 bread:80 | palestinian sumac chicken | plate
Maqluba (Palestinian) | rice:150 chicken_meat:80 eggplant:60 cauliflower:60 oil:15 | palestinian upside down rice | plate
Mansaf (Palestinian) | lamb:150 yogurt:100 rice:150 | palestinian mansaf | plate
Knafeh nabulsieh | flour:30 mozzarella:50 sugar:25 butter:15 pistachio:5 | nablus knafeh | slice
Za'atar manakish with olive oil | flour:80 olive_oil:15 sesame:5 | palestinian manakish | piece
`);
X('Serbia', 'Serbian', EUR, `
Ćevapi with kajmak | beef_mince:150 cream_cheese:30 onion:20 bread:60 | serbian cevapi | plate
Pljeskavica | beef_mince:150 bread:80 onion:20 cream_cheese:20 | serbian burger | piece
Sarma (Serbian) | sauerkraut:100 pork_mince:60 rice:30 | serbian cabbage rolls | 4 rolls
Pasulj | kidney:150 sausage:40 onion:20 paprika:2 | serbian bean stew | bowl
Gibanica | phyllo:60 feta:50 egg:30 butter:10 | serbian cheese pie | slice
Karađorđeva šnicla | pork_tenderloin:120 cream_cheese:30 breadcrumbs:20 oil:15 | serbian rolled schnitzel | portion
`);
X('Tonga', 'Tongan', OC, `
'Ota 'ika (Tongan) | fish:120 coconut_milk:50 lime:15 tomato:30 cucumber:30 | tongan raw fish | bowl
Lu pulu | spinach:100 beef:80 coconut_milk:60 onion:15 | tongan corned beef in taro leaves | portion
Tongan root crops with fish | taro:150 yam:100 fish:100 | tongan feast plate | plate
Faikakai topai | flour:60 coconut_milk:40 sugar:20 | tongan dumplings in caramel | bowl
`);
X('Samoa', 'Samoan', OC, `
Oka i'a | fish:120 coconut_milk:50 lime:15 cucumber:30 | samoan raw fish | bowl
Palusami (Samoan) | spinach:100 coconut_milk:80 onion:15 | samoan taro leaves in coconut | portion
Sapasui | rice_noodles:120 chicken_meat:60 soy:10 cabbage:30 | samoan chop suey | plate
Panikeke | flour:60 banana:40 sugar:10 oil:15 | samoan pancake balls | 4 pieces
`);
X('Fiji', 'Fijian', OC, `
Kokoda | fish:120 coconut_milk:50 lime:15 tomato:30 onion:15 | fijian raw fish | bowl
Fijian chicken curry with roti | chicken_thigh:150 curry:6 potato:60 flour:70 oil:10 | fiji curry roti | plate
Rourou | spinach:150 coconut_milk:60 | fijian taro leaves | portion
Fijian lovo plate | pork_shoulder:80 chicken_meat:80 taro:120 cassava:80 | fiji earth oven feast | plate
`);
X('Papua New Guinea', 'Papua New Guinean', OC, `
Mumu | pork_shoulder:100 sweet_potato:120 kale:50 green_plantain:80 | png earth oven feast | plate
Kaukau with coconut greens | sweet_potato:200 spinach:60 coconut_milk:40 | png sweet potato greens | plate
Chicken pot (PNG) | chicken_thigh:120 coconut_milk:60 sweet_potato:80 kale:40 | png chicken coconut pot | bowl
Sago pancake | tapioca:80 coconut_meat:20 | png sago | piece
`);
X('Saint Vincent and the Grenadines', 'Vincentian', NA, `
Roasted breadfruit and fried jackfish | breadfruit_cooked:200 fish:120 oil:12 | vincy national dish | plate
Callaloo soup (Vincentian) | spinach:120 okra:40 coconut_milk:40 water:200 | vincy callaloo soup | bowl
Vincentian pelau | rice:150 chicken_thigh:100 cowpeas:50 coconut_milk:30 | vincy pelau | plate
Buljol with bake (Vincentian) | salt_cod:60 tomato:40 onion:15 flour:60 oil:10 | vincy saltfish breakfast | plate
`);

// ===== Round 13: breakfasts, desserts and snacks from every region =====
X('Japan', 'Japanese', AS, `
Tamagoyaki breakfast set | egg:120 rice_short:150 sugar:5 soy:5 oil:5 | japanese rolled omelette breakfast | plate
Dorayaki | flour:50 egg:30 sugar:20 honey:5 milk:15 | red bean pancake | piece
Onigiri with tuna mayo | rice_short:120 tuna:30 mayo:10 | rice ball tuna | piece
Castella cake | flour:40 egg:50 sugar:40 honey:10 | japanese honey sponge | slice
`);
X('South Korea', 'Korean', AS, `
Gyeran-ppang | flour:40 egg:50 milk:20 sugar:10 butter:5 | korean egg bread | piece
Hotteok | flour:60 brown_sugar:15 peanuts:10 cinnamon:1 oil:10 | korean sweet pancake | piece
Korean egg toast | bread:60 egg:50 cabbage:30 ham_slice:20 sugar:5 butter:5 | street toast | piece
`);
X('China', 'Chinese', AS, `
Jianbing | flour:60 egg:50 spring_onion:5 hoisin:10 oil:5 | chinese breakfast crepe | piece
Egg tart (Chinese) | pie_crust:40 egg:30 milk:30 sugar:12 | dan tat | piece
Sesame balls | rice_flour:50 sugar:15 sesame:8 oil:10 | jian dui | 3 pieces
Congee with century egg | rice:60 water:400 egg:50 spring_onion:5 | rice porridge breakfast | bowl
`);
X('Vietnam', 'Vietnamese', AS, `
Banh mi op la | baguette:80 egg:100 butter:5 soy:5 | vietnamese egg breakfast | plate
Che ba mau | red_lentils:40 coconut_milk:60 sugar:20 tapioca:15 | three colour dessert | glass
Vietnamese coffee with condensed milk | coffee:150 condensed:30 | ca phe sua | glass
`);
X('Thailand', 'Thai', AS, `
Mango sticky rice | sticky_rice:120 mango:120 coconut_milk:50 sugar:15 | khao niao mamuang | plate
Khanom krok | rice_flour:40 coconut_milk:60 sugar:10 | coconut pancakes | 6 pieces
Jok (Thai rice porridge) | rice:60 water:400 pork_mince:50 egg:50 ginger:3 | thai congee | bowl
`);
X('India', 'Indian', AS, `
Poha | rice:120 peanuts:15 onion:20 oil:10 turmeric:1 lemon:5 | flattened rice breakfast | plate
Upma | semolina:70 onion:20 oil:10 peas:20 water:150 | rava upma | plate
Gulab jamun | flour:20 condensed:25 ghee:10 sugar:30 | milk dumplings in syrup | 2 pieces
Masala omelette | egg:120 onion:20 tomato:20 chili:3 oil:8 | indian omelette | plate
Kheer | rice:30 milk:200 sugar:20 cardamom:1 almonds:5 | rice pudding | bowl
`);
X('Pakistan', 'Pakistani', AS, `
Halwa puri breakfast | semolina:40 sugar:25 ghee:15 flour:60 oil:15 chickpeas:80 | halwa puri | plate
Anda paratha | flour:70 egg:50 ghee:10 onion:10 | egg paratha | piece
`);
X('Sri Lanka', 'Sri Lankan', AS, `
Kiribath | rice:120 coconut_milk:80 | milk rice | portion
Watalappan | coconut_milk:80 egg:50 brown_sugar:30 cardamom:1 | coconut custard | bowl
`);
X('Indonesia', 'Indonesian', AS, `
Bubur ayam | rice:60 water:400 chicken_meat:60 soy:5 peanuts:10 | chicken rice porridge | bowl
Martabak manis | flour:70 sugar:20 egg:25 butter:10 peanuts:15 dark_choc:15 | sweet thick pancake | slice
Pisang goreng | banana:120 flour:30 oil:12 sugar:5 | fried banana | 3 pieces
`);
X('Philippines', 'Filipino', AS, `
Tapsilog | beef_sirloin:100 rice:150 egg_fried:50 garlic:5 oil:8 | beef tapa breakfast | plate
Leche flan | egg:50 condensed:60 evaporated:40 sugar:15 | filipino caramel custard | slice
Turon | banana:100 phyllo:20 brown_sugar:15 oil:12 | banana spring roll | 2 pieces
Champorado | sticky_rice:50 cocoa_powder:10 sugar:20 water:250 evaporated:30 | chocolate rice porridge | bowl
`);
X('Malaysia', 'Malaysian', AS, `
Roti canai with dhal | flour:80 ghee:10 lentils:100 oil:5 | flatbread with lentil curry | plate
Kuih dadar | flour:40 egg:25 coconut_meat:40 brown_sugar:15 coconut_milk:30 | coconut pandan crepe | 2 pieces
`);
X('Türkiye', 'Turkish', AS, `
Turkish breakfast plate | bread:80 feta:40 olives:20 tomato:60 cucumber:50 egg_boiled:50 honey:10 | kahvalti | plate
Simit with cheese | bread:100 sesame:10 feta:30 | sesame bread ring with cheese | piece
Sutlac | rice:30 milk:200 sugar:25 cornstarch:5 | turkish rice pudding | bowl
`);
X('Lebanon', 'Lebanese', AS, `
Manakish za'atar | flour:90 olive_oil:15 sesame:5 | lebanese za'atar flatbread | piece
Knefeh breakfast | semolina:40 mozzarella:50 butter:10 sugar:20 bread:40 | sweet cheese pastry | portion
`);
X('Egypt', 'Egyptian', AF, `
Feteer meshaltet with honey | flour:80 butter:20 honey:15 | layered pastry with honey | portion
Basbousa | semolina:50 sugar:30 yogurt:20 butter:10 coconut_meat:10 | semolina cake | slice
Om ali | puff_pastry:40 milk:150 sugar:15 raisins:10 almonds:8 | egyptian bread pudding | bowl
`);
X('Morocco', 'Moroccan', AF, `
Msemen with honey | flour:70 semolina:20 butter:15 honey:15 | moroccan square pancake | piece
Baghrir | semolina:60 flour:20 butter:10 honey:15 | thousand-hole pancake | 2 pieces
`);
X('Ethiopia', 'Ethiopian', AF, `
Chechebsa | flour:80 butter:15 sugar:5 | kita fir-fir breakfast | plate
Genfo | barley:150 butter:15 | ethiopian barley porridge | bowl
`);
X('Kenya', 'Kenyan', AF, `
Mandazi | flour:60 sugar:10 coconut_milk:20 oil:12 cardamom:1 | swahili doughnut | 2 pieces
Uji (millet porridge) | millet:150 sugar:10 lemon:5 water:100 | kenyan porridge | bowl
`);
X('Ghana', 'Ghanaian', AF, `
Hausa koko with koose | millet:150 sugar:10 cowpeas:60 oil:12 onion:10 | millet porridge with bean fritters | bowl
Bofrot | flour:60 sugar:12 oil:12 egg:10 | ghanaian doughnut | 2 pieces
`);
X('Nigeria', 'Nigerian', AF, `
Akamu with akara | cornmeal:40 water:250 sugar:10 milk:30 cowpeas:60 oil:12 | pap and bean cakes | bowl
Chin chin | flour:50 sugar:10 butter:8 egg:10 oil:10 | crunchy fried snack | handful
`);
X('South Africa', 'South African', AF, `
Koeksister | flour:50 sugar:30 butter:5 oil:12 | syrup-soaked plaited doughnut | piece
Malva pudding | flour:30 sugar:25 butter:10 jam:10 milk:30 cream:20 | south african sponge pudding | portion
Mieliepap with milk and sugar | cornmeal:60 water:250 milk:80 sugar:10 | maize porridge breakfast | bowl
`);
X('Tanzania', 'Tanzanian', AF, `
Vitumbua | rice_flour:60 coconut_milk:50 sugar:10 oil:8 cardamom:1 | rice and coconut pancakes | 4 pieces
`);
X('Senegal', 'Senegalese', AF, `
Thiakry | millet:120 yogurt:120 sugar:15 raisins:10 | millet and yogurt pudding | bowl
`);
X('France', 'French', EUR, `
Pain perdu | bread:80 egg:50 milk:60 sugar:10 butter:10 | french toast (french) | 2 slices
Croque madame | bread:80 ham_slice:40 swiss:30 egg_fried:50 butter:8 | ham cheese toastie with egg | piece
Crème brûlée | cream:100 egg:30 sugar:20 | burnt cream | ramekin
Clafoutis | cherries:100 egg:50 milk:60 flour:20 sugar:20 | cherry batter pudding | slice
`);
X('Italy', 'Italian', EUR, `
Cornetto with cappuccino | croissant:60 milk:150 coffee:30 | italian breakfast | portion
Panna cotta | cream:100 milk:30 sugar:15 gelatine:2 | italian set cream | ramekin
Cannoli | flour:30 ricotta:50 sugar:15 dark_choc:5 oil:8 | sicilian pastry | piece
Affogato | ice_cream:80 coffee:30 | ice cream with espresso | glass
`);
X('Spain', 'Spanish', EUR, `
Churros with chocolate | flour:60 water:60 oil:15 sugar:10 dark_choc:30 milk:80 | churros con chocolate | portion
Pan con tomate breakfast | bread:80 tomato:60 olive_oil:10 ham_slice:20 | tostada con tomate | 2 slices
Crema catalana | milk:150 egg:30 sugar:20 cornstarch:5 cinnamon:1 | catalan custard | ramekin
`);
X('Portugal', 'Portuguese', EUR, `
Pastel de nata | puff_pastry:30 egg:20 milk:30 sugar:12 cream:10 | portuguese custard tart | piece
Arroz doce | rice:40 milk:200 sugar:25 egg:15 cinnamon:1 | portuguese rice pudding | bowl
`);
X('Germany', 'German', EUR, `
Bircher muesli | oats:60 milk:100 apple:60 yogurt:50 honey:8 | swiss overnight oats | bowl
Apfelstrudel | phyllo:30 apple:120 sugar:15 raisins:10 butter:10 cinnamon:1 | apple strudel | slice
German breakfast rolls | roll:80 butter:10 ham_slice:30 gouda:25 jam:15 | brötchen breakfast | plate
`);
X('Austria', 'Austrian', EUR, `
Kaiserschmarrn | flour:60 egg:60 milk:80 sugar:15 butter:10 raisins:10 | shredded pancake | plate
Sachertorte | sponge:70 dark_choc:20 jam:15 | chocolate cake with apricot | slice
`);
X('Netherlands', 'Dutch', EUR, `
Hagelslag on bread | bread:60 butter:8 dark_choc:15 | chocolate sprinkles on bread | 2 slices
Poffertjes | flour:50 milk:60 egg:15 butter:10 icing_sugar:10 | mini dutch pancakes | portion
Stroopwafel | flour:30 butter:8 brown_sugar:12 molasses:10 | caramel syrup waffle | piece
`);
X('Belgium', 'Belgian', EUR, `
Liège waffle | flour:60 butter:20 sugar:20 egg:15 milk:20 | belgian sugar waffle | piece
`);
X('United Kingdom', 'British', EUR, `
Full English breakfast | bacon:50 sausage:60 egg_fried:50 baked_beans:80 tomato:60 mushrooms:40 bread:40 | fry-up | plate
Sticky toffee pudding | sponge:80 dates:20 brown_sugar:20 butter:10 cream:20 | toffee date pudding | portion
Scones with jam and cream | flour:60 butter:15 milk:20 sugar:8 jam:20 cream:20 | cream tea | 2 pieces
Porridge with honey (British) | oats:50 milk:200 honey:10 | oat porridge | bowl
`);
X('Ireland', 'Irish', EUR, `
Full Irish breakfast | bacon:50 sausage:60 egg_fried:50 baked_beans:80 tomato:50 bread:50 | irish fry | plate
Soda bread with butter | flour:80 buttermilk:50 butter:10 | irish soda bread | 2 slices
`);
X('Sweden', 'Swedish', EUR, `
Kanelbulle | flour:50 butter:12 sugar:10 milk:20 cinnamon:2 | cinnamon bun | piece
Swedish pancakes with lingonberry | flour:50 egg:40 milk:120 butter:8 jam:20 | pannkakor | 3 pancakes
`);
X('Denmark', 'Danish', EUR, `
Danish pastry | puff_pastry:60 sugar:10 jam:15 | wienerbrød | piece
Risalamande | rice:30 milk:120 cream:50 almonds:10 sugar:10 cherries:30 | danish rice dessert | bowl
`);
X('Poland', 'Polish', EUR, `
Paczki | flour:50 egg:15 sugar:10 butter:8 jam:15 oil:12 | polish doughnut | piece
Twarozek breakfast | cottage:120 radish_alt:0 cucumber:40 bread:60 sour_cream:20 | farmer cheese with veg | plate
`);
X('Russia', 'Russian', EUR, `
Syrniki | cottage:120 flour:20 egg:25 sugar:10 oil:10 sour_cream:20 | cottage cheese pancakes | 3 pieces
Blini with sour cream | flour:50 egg:30 milk:100 butter:8 sour_cream:30 | russian crepes | 3 pieces
Kasha with butter | buckwheat:180 butter:10 milk:50 | buckwheat porridge | bowl
`);
X('Greece', 'Greek', EUR, `
Greek yogurt with honey and walnuts | greek_yogurt:170 honey:15 walnuts:15 | yogurt with honey | bowl
Loukoumades | flour:50 honey:20 oil:12 cinnamon:1 walnuts:5 | greek honey doughnuts | portion
Bougatsa | phyllo:50 semolina:20 milk:80 sugar:15 butter:10 | custard filo pie | slice
`);
X('United States', 'American', NA, `
Pancake stack with maple syrup | flour:80 egg:30 milk:120 butter:10 maple:30 | american pancakes | 3 pancakes
Eggs Benedict | english_muffin:60 egg_poached:100 ham_slice:40 butter:20 egg:10 | eggs benny | plate
Breakfast burrito | flour_tortilla:70 egg_scrambled:100 bacon:20 cheddar:20 salsa:20 | burrito breakfast | piece
Biscuits and gravy | flour:70 butter:20 buttermilk:40 sausage:50 milk:80 | southern breakfast | plate
Apple pie | pie_crust:60 apple:100 sugar:20 butter:8 cinnamon:1 | american apple pie | slice
Chocolate chip cookies | flour:30 butter:15 sugar:15 egg:8 dark_choc:12 | cookies | 2 cookies
Avocado toast with egg | bread:60 avocado:70 egg_poached:50 olive_oil:5 | avo toast | 2 slices
Overnight oats | oats:50 milk:120 greek_yogurt:50 chia:10 honey:10 blueberries:40 | overnight oats jar | jar
`);
X('Canada', 'Canadian', NA, `
Butter tart | pie_crust:35 butter:10 brown_sugar:20 egg:10 raisins:8 | canadian butter tart | piece
Nanaimo bar | shortbread:25 coconut_meat:8 butter:10 icing_sugar:15 dark_choc:10 | no-bake layered bar | bar
Peameal bacon breakfast sandwich | roll:70 pork_loin:60 egg_fried:50 cheddar:15 | canadian bacon sandwich | piece
`);
X('Mexico', 'Mexican', NA, `
Huevos rancheros | corn_tortilla:60 egg_fried:100 salsa:50 refried:60 | ranch-style eggs | plate
Chilaquiles | corn_tortilla:80 salsa:80 egg_fried:50 sour_cream:20 cheddar:15 oil:10 | tortilla chips in salsa breakfast | plate
Conchas | flour:60 sugar:15 butter:12 egg:10 | mexican sweet bread | piece
Arroz con leche (Mexican) | rice:40 milk:200 sugar:25 cinnamon:1 | mexican rice pudding | bowl
`);
X('Cuba', 'Cuban', NA, `
Tostada cubana with café con leche | baguette:70 butter:10 milk:150 coffee:30 sugar:10 | cuban buttered toast breakfast | portion
Flan cubano | egg:50 condensed:60 evaporated:40 sugar:15 | cuban flan | slice
`);
X('Jamaica', 'Jamaican', NA, `
Cornmeal porridge (Jamaican) | cornmeal:50 milk:150 condensed:20 cinnamon:1 water:100 | jamaican porridge | bowl
Jamaican gizzada | pie_crust:30 coconut_meat:30 brown_sugar:15 | coconut tart | piece
`);
X('Trinidad and Tobago', 'Trinidadian', NA, `
Sada roti with tomato choka | flour:90 oil:8 tomato:120 onion:15 garlic:3 | trini breakfast roti | plate
`);
X('Brazil', 'Brazilian', SA, `
Pão de queijo | tapioca:40 egg:15 milk:20 parmesan:20 oil:5 | cheese bread | 3 pieces
Brigadeiro | condensed:40 cocoa_powder:5 butter:5 | chocolate fudge balls | 2 pieces
Açaí bowl | blueberries:100 banana:80 granola:30 honey:10 | acai bowl | bowl
Tapioca crepe with cheese | tapioca:60 mozzarella:30 | brazilian tapioca | piece
`);
X('Argentina', 'Argentine', SA, `
Medialunas | croissant:60 sugar:5 | argentine croissants | 2 pieces
Alfajores | flour:30 cornstarch:20 butter:15 sugar:10 condensed:20 coconut_meat:5 | dulce de leche sandwich cookies | piece
`);
X('Colombia', 'Colombian', SA, `
Calentado | rice:120 kidney:80 egg_fried:50 chorizo:30 arepa_alt:0 | colombian breakfast leftovers | plate
Buñuelos (Colombian) | cornstarch:30 feta:30 egg:15 oil:12 | cheese fritters | 3 pieces
`);
X('Peru', 'Peruvian', SA, `
Picarones | sweet_potato:60 flour:40 oil:15 molasses:15 | sweet potato doughnuts | 3 pieces
Mazamorra morada | cornstarch:20 sugar:25 pineapple:40 apple:30 cinnamon:1 water:150 | purple corn pudding | bowl
`);
X('Chile', 'Chilean', SA, `
Sopaipillas | flour:60 pumpkin:40 oil:15 | pumpkin fritters | 3 pieces
`);
X('Venezuela', 'Venezuelan', SA, `
Cachapa | corn:120 cornmeal:20 sugar:5 butter:10 mozzarella:30 | sweet corn pancake with cheese | piece
`);
X('Australia', 'Australian', OC, `
Lamington | sponge:50 dark_choc:10 coconut_meat:10 | chocolate coconut cake | piece
Anzac biscuits | oats:20 flour:15 coconut_meat:8 butter:10 brown_sugar:10 molasses:5 | oat golden syrup biscuits | 2 biscuits
Smashed avo on toast | bread:70 avocado:80 feta:20 lemon:5 olive_oil:5 | aussie avocado toast | plate
Pavlova | egg_white:60 sugar:50 cream:40 strawberries:50 kiwi:30 | meringue cake with fruit | slice
`);
X('New Zealand', 'New Zealander', OC, `
Afghan biscuits | flour:25 butter:15 sugar:10 cocoa_powder:5 cornflakes:10 dark_choc:5 | nz chocolate cornflake biscuits | 2 biscuits
Hokey pokey ice cream | ice_cream:100 sugar:10 | honeycomb ice cream | scoop
`);
X('United States', 'American', NA, `
Loco moco (Hawaiian) | rice:150 beef_patty:100 egg_fried:50 gravy:50 | hawaiian rice burger bowl | bowl
Malasadas (Hawaiian) | flour:50 sugar:12 egg:15 milk:15 oil:12 | portuguese-hawaiian doughnut | piece
`);

// ---- World-dish check (Nov 2026): dishes named on Wikipedia's lists of national dishes, street foods and
// breakfast foods that weren't in the database yet. One serving each, built from measured records.
X('Belgium', 'Belgian', EUR, `
Carbonade flamande | beef:180 onion:60 brown_sugar:8 mustard:5 bread:20 butter:8 stock:80 | carbonnade flamande; flemish beef stew; stoofvlees | bowl
`);
X('Germany', 'German', EUR, `
Eisbein | pork_hock:250 sauerkraut:120 split_peas:100 | pickled pork knuckle with sauerkraut | plate
`);
X('France', 'French', EUR, `
Galette-saucisse | buckwheat_flour:50 water:80 sausage:100 butter:5 | breton sausage galette | piece
Palmier | puff_pastry:30 sugar:8 | elephant ear pastry; palmiers | 2 pieces
`);
X('Spain', 'Spanish', EUR, `
Polbo á feira | octopus:150 potato:100 olive_oil:12 paprika:2 | pulpo a la gallega; galician octopus | plate
`);
X('Portugal', 'Portuguese', EUR, `
Portuguese sweet bread | flour:60 sugar:12 egg:15 milk:20 butter:8 | pão doce; massa sovada | slice
`);
X('Italy', 'Italian', EUR, `
Rustico leccese | puff_pastry:60 mozzarella:25 marinara:20 | rustico | piece
Sardenara | flour:80 water:40 olive_oil:10 tomato_canned:50 sardine:20 olives:8 garlic:2 | ligurian tomato focaccia; pizza all'andrea | slice
Mozzarella in carrozza | bread:60 mozzarella:40 egg:30 flour:10 oil:15 | carrozza; fried mozzarella sandwich | piece
Scaccia ragusana | flour:80 water:35 olive_oil:10 tomato_canned:40 ricotta:30 | scaccia; sicilian stuffed flatbread | slice
Panelle | chickpea_flour:40 water:120 oil:12 | sicilian chickpea fritters | serving (4)
`);
X('United Kingdom', 'British', EUR, `
Rumbledethumps | potato:150 cabbage_cooked:80 onion:20 butter:10 cheddar:25 | scottish potato and cabbage bake | portion
Dundee cake | flour:25 butter:18 sugar:18 egg:15 sultanas:15 currants:10 almonds:6 orange:5 | scottish fruit cake | slice
Tatws pum munud | potato:200 bacon:40 onion:30 carrots:40 stock:80 | welsh five-minute potatoes | bowl
Griddle scone | flour:50 buttermilk:40 butter:5 | soda farl; drop scone | piece
Rhubarb crumble with custard | rhubarb:120 sugar:20 flour:25 butter:12 oats:10 milk:80 egg:10 | rhubarb crumble | bowl
`);
X('Finland', 'Finnish', EUR, `
Karelian pie | rye_flour:20 water:10 rice:40 milk:20 butter:6 egg_boiled:15 | karjalanpiirakka; karelian pasty | piece
Joulutorttu | puff_pastry:35 prunes:15 sugar:3 | finnish christmas tart; joulutortut | piece
Mustamakkara | blood_sausage:150 cranberries:20 sugar:5 | tampere black sausage with lingonberry | serving
`);
X('Netherlands', 'Dutch', EUR, `
Soused herring | herring_pickled:100 onion:20 | hollandse nieuwe; maatjes; zure haring | serving
`);
X('Sweden', 'Swedish', EUR, `
Smörgåstårta | bread:80 mayo:20 cream_cheese:30 shrimp:30 smoked_salmon:25 egg_boiled:20 cucumber:20 | swedish sandwich cake | slice
Ostkaka | cottage:80 egg:25 cream:20 sugar:12 flour:8 almonds:5 jam:15 | swedish cheesecake | slice
Kebab pizza | flour:110 water:45 marinara:40 mozzarella:50 lamb_mince:60 iceberg:15 mayo:15 garlic:2 | swedish kebab pizza | pizza
`);
X('Latvia', 'Latvian', EUR, `
Layered rye bread dessert | rye_bread:40 cream:40 cranberries:30 sugar:8 cinnamon:1 | rupjmaizes kārtojums; layered rye bread | glass
Jāņi cheese | cottage:50 egg:8 butter:3 sp_caraway:1 | jāņu siers; latvian caraway cheese | slice
`);
X('Ukraine', 'Ukrainian', EUR, `
Bublik | flour:60 water:25 sugar:3 egg:5 | bubliki; ukrainian bagel ring | piece
`);
X('Poland', 'Polish', EUR, `
Obwarzanek krakowski | flour:70 water:30 sesame:3 | krakow bagel; obwarzanki | piece
Zapiekanka | baguette:120 mushrooms:50 mozzarella:40 ketchup:20 butter:5 | polish toasted baguette | piece
`);
X('Russia', 'Russian', EUR, `
Chebureki | flour:70 water:25 oil:20 lamb_mince:60 onion:15 | chiburekki; çiğ börek | piece
Peremech | flour:50 water:20 lamb_mince:50 onion:10 oil:12 | belyash; tatar fried meat bun | piece
`);
X('Romania', 'Romanian', EUR, `
Ghiveci | eggplant:60 zucchini:60 carrots:40 potato:60 red_pepper:40 tomato:60 onion:30 oil:15 | ghivetch; romanian vegetable stew | bowl
`);
X('Serbia', 'Serbian', EUR, `
Karađorđeva šnicla | pork_tenderloin:150 cream_cheese:40 breadcrumbs:20 egg:15 oil:15 flour:10 | karadjordjeva steak; karađorđeva steak | piece
Ražnjići | pork_loin:150 onion:30 | raznjici; serbian pork skewers | serving
`);
X('Slovenia', 'Slovenian', EUR, `
Kremšnita | puff_pastry:40 milk:80 sugar:15 egg:20 cornstarch:8 cream:30 | cremeschnitte; bled cream cake | slice
Idrijski žlikrofi | flour:70 egg:20 potato:80 bacon:15 onion:10 | idrija dumplings; zlikrofi | plate
`);
X('Croatia', 'Croatian', EUR, `
Sinjski arambaši | sauerkraut:100 beef_mince:60 pork_mince:40 bacon:15 onion:15 | sinj sauerkraut rolls | serving (2)
Soparnik | flour:60 water:25 olive_oil:10 spinach:120 onion:15 garlic:3 | poljički soparnik; chard pie | slice
Rapska torta | almonds:35 sugar:25 egg:15 flour:15 butter:8 | rab cake | slice
`);
X('Iraq', 'Iraqi', AS, `
Iraqi kebab | lamb_mince:150 onion:20 parsley:5 | kebab iraqi | serving (2)
`);
X('Türkiye', 'Turkish', AS, `
Kapuska | cabbage_cooked:200 beef_mince:50 tomato_paste:10 onion:20 rice:15 oil:10 | turkish cabbage stew | bowl
`);
X('Tunisia', 'Tunisian', AF, `
Brik à l'oeuf | phyllo:30 egg:50 tuna:30 capers:3 parsley:3 oil:12 | brik; bric; tunisian brik | piece
`);
X('Yemen', 'Yemeni', AS, `
Fatoot samneh | bread:60 ghee:15 egg:50 honey:10 | fatut; yemeni bread with ghee | plate
`);
X('India', 'Indian', AS, `
Aloo chaat | potato:150 oil:10 chutney:15 tamarind:5 onion:10 coriander:2 | aloo chat | plate
Bhel puri | puffed_rice:40 sev:15 potato:40 onion:20 tomato:20 chutney:20 coriander:2 | bhelpuri; bhel | plate
Dahi puri | flour:25 oil:8 potato:40 yogurt:60 chutney:15 sev:5 | dahi batata puri | serving (6)
Masala puri | flour:20 oil:6 peas:60 onion:15 tomato:20 chutney:10 sev:8 | karnataka masala puri | plate
Papri chaat | flour:25 oil:10 potato:40 chickpeas:30 yogurt:60 chutney:20 | papdi chaat | plate
Chinese bhel | egg_noodles:80 oil:12 cabbage:30 carrots:20 soy:5 ketchup:10 | mumbai chinese bhel | plate
Batata vada | potato:100 chickpea_flour:30 oil:15 | aloo bonda; potato vada; bonda | serving (2)
Punugulu | rice_flour:40 lentils:20 oil:12 onion:10 water:20 | andhra fritters | serving (6)
Sabudana vada | sago:60 potato:60 peanuts:15 oil:15 | sago fritters | serving (3)
Kati roll | flour:60 water:20 oil:10 egg:50 chicken_breast:80 onion:20 | kathi roll; kolkata roll | roll
Tahri | rice:200 potato:50 peas:40 cauliflower:40 oil:10 turmeric:1 | tehri; tahiri | plate
Jowar bhakri | sorghum:60 water:30 | bhakri | piece
`);
X('Nepal', 'Nepali', AS, `
Dhido | buckwheat_flour:80 water:200 ghee:5 | dhindo; nepali flour porridge | plate
`);
X('South Korea', 'Korean', AS, `
Jajangmyeon | egg_noodles:200 pork_belly:50 onion:40 zucchini:30 potato:30 oil:12 miso:30 sugar:5 cornstarch:5 | jjajangmyeon; black bean noodles | bowl
Patbingsu | water:200 condensed:30 sweet_bean_paste:40 rice_cake:15 milk:50 | bingsu; korean shaved ice | bowl
Gyeranppang | flour:40 egg:50 milk:25 sugar:10 butter:5 | korean egg bread | piece
Gukhwappang | flour:25 egg:10 milk:15 sweet_bean_paste:20 | chrysanthemum bread; ttongppang; gyeongju bread | serving (3)
Dak-kkochi | chicken_thigh:120 spring_onion:20 soy:8 sugar:8 garlic:2 | korean chicken skewers | serving (2)
`);
X('Japan', 'Japanese', AS, `
Korokke | potato:100 beef_mince:25 onion:15 flour:8 egg:10 breadcrumbs:15 oil:15 | japanese croquette; croquettes | serving (2)
Yaki-imo | sweet_potato:200 | japanese roasted sweet potato; yakiimo | piece
Japanese fried rice | rice_short:250 egg:50 pork_shoulder:40 spring_onion:15 soy:10 oil:12 garlic:3 | chahan; yakimeshi | plate
`);
X('China', 'Chinese', AS, `
Seitan (homemade) | seitan:100 veg_broth:150 soy:10 | wheat gluten; mian jin; wheat meat | serving
Tanghulu | strawberries:100 sugar:30 | bingtanghulu; candied fruit skewer | skewer
Kaolengmian | egg_noodles:120 egg:50 onion:10 sausage:20 hoisin:15 | grilled cold noodles | serving
Mala xiang guo | potato:80 lotus_root:60 broccoli:50 tofu:60 shrimp:50 oil:25 chili:5 | malaxiangguo; dry spicy pot | bowl
Malatang | rice_noodles:100 tofu:50 fish_balls:50 pak_choi:60 mushrooms:30 stock:250 oil:10 chili:3 | mala tang; spicy numbing soup | bowl
Roujiamo | flour:70 water:25 pork_belly:80 | rou jia mo; chinese hamburger | piece
Shengjian mantou | flour:70 water:25 pork_mince:50 oil:8 sesame:2 | shengjian bao; pan-fried soup buns | serving (4)
Ox-tongue pastry | flour:40 butter:10 sugar:10 | niu she bing; hangzhou ox tongue biscuit | piece
Turnip cake | turnip:150 rice_flour:40 bacon:10 dried_shrimp:5 oil:8 | lo bak go; radish cake | serving
Fish ball noodle soup | egg_noodles:150 fish_balls:80 stock:200 pak_choi:30 | fish ball noodles | bowl
`);
X('Taiwan', 'Taiwanese', AS, `
Minced pork rice | rice:200 pork_belly:80 soy:10 sugar:5 egg_boiled:25 | lu rou fan; braised pork rice | bowl
Danbing | flour:40 egg:50 water:30 oil:8 spring_onion:5 | dan bing; taiwanese egg crepe | piece
`);
X('Singapore', 'Singaporean', AS, `
Chai tow kway | turnip:120 rice_flour:35 egg:50 oil:15 soy:5 | fried carrot cake; chai tow kueh | plate
Soon kueh | rice_flour:40 water:30 jicama:60 dried_shrimp:5 oil:8 | steamed jicama dumplings | serving (3)
Vegetarian bee hoon | rice_noodles:150 cabbage:40 carrots:20 oil:12 soy:8 | vegetarian fried vermicelli | plate
Roti john | baguette:100 egg:50 beef_mince:40 onion:15 oil:10 | roti john | piece
Pandan chiffon cake | flour:25 egg:30 sugar:20 coconut_milk:20 oil:8 | pandan cake | slice
`);
X('Malaysia', 'Malaysian', AS, `
Mamak rojak | potato:60 egg_boiled:25 tofu_fried:40 shrimp:30 cucumber:20 flour:20 oil:12 peanut_butter:20 sweet_sour:20 | rojak indian; pasembur; rojak mamak | plate
`);
X('Thailand', 'Thai', AS, `
Kai yang | chicken_leg:200 garlic:5 fish_sauce:8 sugar:5 | gai yang; thai grilled chicken | plate
Khanom Tokyo | flour:30 egg:15 milk:20 sugar:8 sausage:20 | thai tokyo pancake | serving (2)
`);
X('Cambodia', 'Cambodian', AS, `
Num banhchok | rice_noodles:150 fish:60 coconut_milk:40 lemongrass:5 cucumber:20 bean_sprouts:20 | nom banh chok; khmer noodles | bowl
Samlar kako | pork_shoulder:60 papaya:60 pumpkin:60 eggplant:50 green_beans:40 fish_sauce:8 lemongrass:5 water:200 | samlor korkor; khmer stirring soup | bowl
Roasted cockles | clams:150 lime:5 | grilled cockles | plate
`);
X('Vietnam', 'Vietnamese', AS, `
Bánh canh | rice_noodles:150 pork_shoulder:50 shrimp:40 stock:300 | banh canh; thick noodle soup | bowl
Bánh hỏi | rice_noodles:150 pork_roast:80 spring_onion:5 peanuts:10 oil:5 | banh hoi; woven rice vermicelli | plate
`);
X('Indonesia', 'Indonesian', AS, `
Asinan | cabbage:50 bean_sprouts:40 cucumber:40 tofu:40 peanuts:20 vinegar:10 sugar:10 chili:3 | asinan betawi; pickled vegetable salad | bowl
Batagor | fish:60 tapioca:20 tofu:50 oil:15 peanut_butter:25 | bakso tahu goreng; fried fish dumplings | plate
Kerak telor | sticky_rice:100 egg:50 coconut_meat:15 dried_shrimp:5 oil:8 | betawi omelette | piece
Mie ayam | egg_noodles:150 chicken_thigh:70 soy:10 pak_choi:30 oil:8 | bakmi ayam; chicken noodles | bowl
Pempek | fish:70 tapioca:40 egg:15 oil:10 vinegar:20 brown_sugar:10 | empek-empek; palembang fish cake | serving
Siomay | fish:60 tapioca:20 tofu:50 cabbage:40 potato:40 egg_boiled:25 peanut_butter:25 | siomay bandung | plate
Tahu goreng | tofu_fried:150 bean_sprouts:30 cucumber:30 peanut_butter:20 soy:8 | fried tofu with peanut sauce | plate
Tahu sumedang | tofu_fried:150 | sumedang fried tofu | serving (5)
Tauge goreng | bean_sprouts:100 rice_noodles:60 tofu:40 oil:10 | fried bean sprouts | plate
Pecel lele | catfish:150 oil:20 cabbage:30 cucumber:30 chili:10 tomato:20 rice:150 | fried catfish with sambal | plate
Bubur kacang hijau | mung_beans:150 coconut_milk:50 brown_sugar:20 water:100 | mung bean porridge | bowl
`);
X('Philippines', 'Filipino', AS, `
Camote cue | sweet_potato:150 brown_sugar:20 oil:10 | caramelised sweet potato skewers | skewer
Maruya | banana:100 flour:30 egg:10 milk:15 sugar:10 oil:15 | banana fritters | serving (2)
Ginanggang | banana:120 butter:8 sugar:8 | grilled saba banana | skewer
Kwek-kwek | egg_boiled:100 flour:20 oil:12 | tokneneng; orange battered eggs | serving
Silog | rice:200 oil:8 garlic:5 egg_fried:50 | sinangag at itlog; garlic rice and egg | plate
`);
X('Myanmar', 'Burmese', AS, `
Mee shay | rice_noodles:150 pork_mince:60 soy:8 oil:8 bean_sprouts:20 | meeshay; mandalay rice noodles | bowl
`);
X('Liberia', 'Liberian', AF, `
Dumboy | cassava_cooked:250 | liberian cassava dough | portion
`);
X('Ghana', 'Ghanaian', AF, `
Kyinkyinga | beef:120 peanuts:10 onion:15 green_pepper:15 | ghanaian beef kebabs | serving (2)
`);
X('Kenya', 'Kenyan', AF, `
Mugoyo | sweet_potato:150 kidney:100 | sweet potato and bean mash | plate
`);
X('Marshall Islands', 'Marshallese', OC, `
Barramundi cod (Marshallese) | fish:150 lime:5 coconut_milk:30 | marshall islands fish | plate
`);
X('New Zealand', 'New Zealander', OC, `
Bacon and egg pie | puff_pastry:60 bacon:40 egg:60 peas:10 | nz bacon and egg pie | slice
`);
X('Guatemala', 'Guatemalan', NA, `
Rellenitos de plátano | ripe_plantain:120 refried:40 sugar:8 oil:12 cinnamon:1 | rellenitos | serving (2)
`);
X('Mexico', 'Mexican', NA, `
Panuchos | corn_tortilla:60 refried:30 chicken_meat:50 onion:15 avocado:15 | panucho; yucatan panuchos | serving (2)
`);
X('Venezuela', 'Venezuelan', SA, `
Pepito | baguette:100 beef_sirloin:100 mozzarella:20 onion:20 ketchup:10 mayo:10 | venezuelan steak sandwich | sandwich
`);
X('Argentina', 'Argentine', SA, `
Pebete | roll:60 ham_slice:30 swiss:20 tomato:20 | argentine soft sandwich | sandwich
`);
X('United States', 'American', NA, `
Danger dog | sausage:60 bacon:15 roll:50 onion:20 green_pepper:15 mayo:10 ketchup:10 | bacon-wrapped hot dog | piece
Korean taco | corn_tortilla:50 beef_sirloin:70 kimchi:20 soy:5 sugar:3 | korean bbq taco | serving (2)
Dutch baby pancake | flour:30 egg:50 milk:60 butter:10 | german pancake; dutch baby | serving
Egg in the basket | bread:30 egg:50 butter:5 | egg in a hole; eggy in the basket | piece
Creamed eggs on toast | bread:60 egg_boiled:100 milk:100 flour:10 butter:10 | eggs goldenrod | plate
Chocolate gravy | milk:100 sugar:20 cocoa_powder:8 flour:8 butter:8 | appalachian chocolate gravy | serving
Eggs Sardou | egg_poached:100 artichoke:60 spinach:60 butter:20 egg:10 lemon:3 | new orleans eggs sardou | plate
Goetta | pork_mince:50 oats:25 water:60 onion:8 | cincinnati pork and oat sausage | slice
Grillades | beef:150 tomato:60 onion:20 green_pepper:20 flour:8 oil:8 stock:60 | grillades and grits | serving
Bear claw | puff_pastry:60 almonds:15 sugar:10 | almond bear claw pastry | piece
Bialy | flour:70 water:30 onion:10 | bialys | piece
Anadama bread | flour:30 cornmeal:8 molasses:6 water:20 butter:2 | new england cornmeal molasses bread | slice
Apple dumpling | apple:150 pie_crust:50 brown_sugar:15 butter:8 cinnamon:1 | baked apple dumpling | piece
Texas toast | bread:60 butter:8 garlic:2 | thick garlic toast | slice
Breakfast strata | bread:60 egg:60 milk:80 cheddar:25 ham_slice:20 | strata; savoury bread pudding | slice
Shirred eggs | egg:100 cream:15 butter:5 | baked eggs; oeufs en cocotte; shirred egg | serving
Tomato omelette | egg:100 tomato:60 onion:10 oil:8 | tomato egg omelet | plate
Matzah brei | crackers:30 egg:100 butter:10 | matzo brei; fried matzo | plate
Boudin | pork_shoulder:60 rice:60 liver:15 onion:10 | cajun boudin | link
Kringle | puff_pastry:50 walnuts:10 sugar:10 icing_sugar:8 | danish kringle | slice
`);
X('Canada', 'Canadian', NA, `
Touton | flour:60 water:25 oil:10 molasses:15 | newfoundland fried dough | piece
`);

// ---- Gaps found by checking 700 regional names against the app (December 2026) ----
Object.assign(K, {
  gari: 'Flour, gari (cassava flour)', barley_flour: 'Barley flour or meal', snail: 'Snail, cooked', tiger_nut: 'Tiger nut, tuber, raw',
  baobab_leaves: 'Baobab, leaves, fresh, boiled* (without salt), drained', moringa: 'Moringa (drumstick), leaves, fresh, boiled* (without salt), drained',
  bambara: 'Bambara groundnut, soaked, boiled in different water* (without salt), drained', african_breadfruit: 'Seeds, breadfruit seeds, boiled',
  cassava_leaves: 'Cassava, leaves, fresh, boiled* (without salt), drained', jute: 'Jute mallow (bush-okra), leaves, fresh, boiled* (without salt), drained',
  amaranth_leaves: 'Amaranth leaves, cooked, boiled, drained, without salt', sorrel_leaves: 'Hibiscus cannabinus, leaves, fresh, boiled* (without salt), drained',
  millet_flour: 'Pearl millet, flour (bran removed)', sorghum_flour: 'Sorghum flour, whole-grain', fish_dried: 'Fish, whole, dried',
  camel: 'Camel meat, stewed* (as part of a recipe)', flaxseed: 'Seeds, flaxseed', eel: 'Fish, eel, mixed species, cooked, dry heat',
  corned_beef: 'Beef, cured, corned beef, canned', sweet_potato_leaves: 'Sweet potato leaves, cooked, steamed, without salt',
});
X('Ghana', 'Ghanaian', AF, `
Mpotompoto | yam:200 palm_oil:12 tomato:40 onion:20 fish_dried:10 water:120 | mpoto mpoto; yam pottage; ghanaian yam porridge | bowl
Gari soakings | gari:60 water:200 milk:40 sugar:15 peanuts:20 | soakings; soaked gari with milk | bowl
Gari foto | gari:80 egg:50 tomato:60 onion:25 palm_oil:15 water:60 | gari jollof; gari pinnon | plate
Yoo ke gari | gari:50 cowpeas:180 palm_oil:20 plantain_fried:80 water:30 | gobe; gob3; red red with gari; beans and gari; yo ke gari | plate
Abolo | rice_flour:40 cornmeal:20 sugar:10 water:80 | ablo; ewe steamed corn and rice cake | serving (2)
Yakeyake | cassava_cooked:200 | yake yake; steamed cassava | portion
Chinchinga | beef_sirloin:120 peanuts:12 onion:15 oil:8 chili_powder:2 | ghana kebab; khebab; ghanaian suya | skewer
Angwa mo | rice:220 oil:15 onion:20 egg_fried:50 | angwamo; oiled rice; omo ngwa; braised rice | plate
Ebunuebunu | cocoyam_leaves:120 snail:80 fish:50 onion:20 water:150 | ebunu ebunu; green soup with snails | bowl
Tom brown | cornmeal:25 peanuts:10 cowpeas:15 sugar:10 water:220 | roasted corn porridge; tombrown; weanimix | bowl
Ayigbe biscuit | tapioca:30 coconut_meat:15 sugar:5 | cassava starch biscuit; agbozume biscuit | serving (3)
Tubaani | bambara:120 cowpeas:60 oil:8 chili:2 onion:10 | tubani; steamed bean cake; tubaani with pepper oil | serving (3)
Fante fante | fish:160 palm_oil:20 tomato:80 onion:30 chili:4 water:100 | fantefante; fresh fish palm oil stew | bowl
Kaklo | ripe_plantain:120 cornmeal:20 onion:15 oil:12 chili:2 | krakro; kaakro; plantain balls | serving (4)
Ofam | ripe_plantain:120 flour:15 palm_oil:12 onion:10 ginger:2 | baked plantain loaf; ofam cake | slice
Agbeli kaklo | cassava_cooked:120 coconut_meat:20 onion:10 oil:12 | cassava balls with coconut | serving (4)
Domedo | pork_shoulder:150 onion:20 oil:8 chili:3 ginger:3 | ghanaian grilled pork; domedor | portion
Garden egg stew | eggplant:180 palm_oil:20 tomato:60 onion:25 egg_boiled:50 fish:40 | ntroba froe; garden eggs stew; nyaadowa | portion
Corned beef stew (Ghanaian) | corned_beef:90 tomato:100 onion:30 oil:15 chili:3 | ghana corned beef stew; corned beef gravy | portion
Ice kenkey | cornmeal:50 water:200 milk:40 sugar:20 | iced kenkey; mashed kenkey with milk; kenkey smoothie | cup
Tilapia light soup | fish:160 tomato:80 onion:30 chili:4 ginger:3 water:200 | fish light soup; nkrakra | bowl
Poloo | flour:35 coconut_meat:25 sugar:15 oil:8 | coconut chips ghana; polo snack | serving (4)
Rock buns | flour:50 butter:15 sugar:15 egg:10 milk:10 | rock cakes; ghana rock buns | bun
Chibom | egg_fried:100 onion:20 tomato:30 bread:80 | egg and bread; ghana street omelette with bread | plate
Kontomire and boiled plantain | cocoyam_leaves:150 plantain:220 palm_oil:20 egg_boiled:50 onion:20 | palava sauce with plantain; kontomire ampesi | plate
Fried yam with shito | yam:200 oil:20 dried_shrimp:5 fish_dried:5 chili:3 | yam chips and shito; yele kakro and pepper | plate
Fried yam and turkey tail | yam:180 turkey:100 oil:22 chili:3 | yam and chofi; chofi | plate
Atadwe milk | tiger_nut:50 water:200 sugar:10 | tiger nut milk; tigernut drink; atadwe | glass
`);
X('Nigeria', 'Nigerian', AF, `
Adalu | cowpeas:150 corn:80 palm_oil:12 onion:20 dried_shrimp:3 | beans and corn; beans and corn porridge | plate
Native rice | rice:220 palm_oil:18 fish_dried:12 dried_shrimp:4 onion:25 spinach:20 | palm oil rice; iwuk edesi; local rice with palm oil; concoction rice | plate
Miyan yakuwa | sorrel_leaves:120 beef:50 peanuts:15 palm_oil:12 onion:15 water:120 | sorrel leaf soup; yakuwa soup | bowl
Miyan karkashi | jute:120 beef:50 palm_oil:8 onion:15 water:140 | karkashi soup; draw soup hausa | bowl
Sinasir | rice_flour:60 water:70 sugar:4 oil:8 | senasir; hausa rice pancake | serving (2)
Balangu | beef_sirloin:150 onion:15 oil:6 chili_powder:2 | balango; hausa grilled meat | portion
Tsire | beef_sirloin:120 peanuts:15 oil:6 chili_powder:3 | tsire suya; skewered suya | portion
Zogale | moringa:120 peanuts:20 oil:8 onion:20 tomato:30 | kwadon zogale; moringa salad; dambun zogale | portion
Brabisko | millet:220 baobab_leaves:80 beef:50 tomato:30 oil:8 | biski; kanuri millet couscous | plate
Miyan wake | cowpeas:150 palm_oil:12 onion:20 beef:40 water:120 | beans soup hausa | bowl
Achicha | cocoyam:180 cowpeas:60 palm_oil:20 onion:20 | achicha ede; dried cocoyam pottage | plate
Ojojo | yam:150 onion:20 oil:15 chili:3 | water yam fritters; ojojo isu ewura | serving (4)
Kokoro | cornmeal:35 oil:8 sugar:3 | corn sticks; nigerian corn snack | handful
Aadun | cornmeal:35 palm_oil:12 chili:1 | adun; corn and palm oil snack | piece
Donkwa | peanuts:25 cornmeal:20 sugar:8 ginger:1 | tanfiri; dankwa; peanut corn balls | serving (3)
Alkaki | flour:45 butter:8 honey:15 oil:8 | hausa wheat doughnut | serving (2)
Yamarita | yam:170 egg:25 flour:10 oil:15 | egg coated fried yam; yam fries in egg | plate
Afia efere | goat:130 yam:40 ginger:2 onion:15 chili:2 water:220 | white soup efik; afia efere ebot | bowl
Marugbo | spinach:80 fish:70 palm_oil:12 dried_shrimp:3 yam:30 water:120 | ilaje black soup; ondo marugbo | bowl
Efo elegusi | spinach:130 melon_seed:25 palm_oil:20 beef:60 onion:15 tomato:30 | spinach and egusi; egusi with spinach | bowl
Gari and groundnut | gari:60 water:200 sugar:12 peanuts:30 | soaked garri; garri and groundnut; garri soaking; cassava flakes with water | bowl
Pap and akara | cornmeal:30 water:220 sugar:10 cowpeas:100 oil:15 onion:15 | ogi and akara; akamu and akara; koko and akara | plate
Pap and moi moi | cornmeal:30 water:220 sugar:10 cowpeas:120 oil:12 onion:15 egg_boiled:20 | ogi and moin moin; akamu and moi moi | plate
Stick meat | beef_sirloin:70 onion:15 green_pepper:15 oil:5 | nigerian beef kebab; party stick meat | serving (2)
Turkey stew (Nigerian) | turkey:120 tomato:100 red_pepper:40 onion:30 oil:20 | nigerian turkey stew; peppered turkey stew | portion
Buka stew | beef:90 tripe:40 palm_oil:25 tomato:80 red_pepper:40 onion:30 | obe ata; amala joint stew; designer red stew | portion
Garden egg sauce | eggplant:160 palm_oil:18 onion:25 tomato:30 fish_dried:10 chili:3 | garden egg stew nigeria; ose anyara | portion
Peppered snail | snail:120 red_pepper:40 onion:20 oil:10 chili:3 | spicy snail; congo meat; igbin | portion
Yam and garden egg sauce | yam:220 eggplant:120 palm_oil:18 onion:20 fish_dried:8 | yam with garden egg; ji na anyara | plate
Lafun and ewedu | cassava_cooked:220 jute:100 beef:50 palm_oil:8 | lafun with ewedu; white amala | plate
Moringa egusi soup | moringa:80 melon_seed:30 palm_oil:20 beef:60 onion:15 water:80 | egusi with moringa | bowl
Tuwo masara and miyan kubewa | cornmeal:70 water:210 okra:120 beef:50 palm_oil:10 | tuwo masara with okra soup | plate
Bread and beans | bread:100 cowpeas:180 palm_oil:12 onion:15 | bread and ewa agoyin; agege bread and beans | plate
Fried plantain and beans | plantain_fried:120 cowpeas:180 palm_oil:12 onion:20 | dodo and beans; beans and plantain; ewa and dodo | plate
Indomie and egg | egg_noodles:220 egg_fried:50 oil:8 onion:15 carrots:15 | noodles and egg; indomie with fried egg | plate
`);
X("Côte d'Ivoire", 'Ivorian', AF, `
Biokosseu | jute:120 beef:50 dried_shrimp:4 palm_oil:12 onion:15 water:120 | sauce kplala | bowl
Sauce feuilles and rice | sweet_potato_leaves:140 rice:200 beef:60 palm_oil:18 onion:20 | sauce feuille riz; leaf sauce with rice | plate
Akpessi | plantain:200 eggplant:80 fish:80 palm_oil:12 onion:20 | akpessi banane | plate
`);
X('Senegal', 'Senegalese', AF, `
Thiebou guinar | rice:220 chicken_thigh:110 onion:40 carrots:40 cabbage_cooked:40 oil:16 | thieb ganar; chicken thieboudienne; rice with chicken senegal; ceebu ganaar | plate
Mbakhal | rice:200 peanut_butter:25 fish_dried:12 onion:20 oil:8 | mbaxal; mbaxalu saloum; peanut rice | bowl
Sombi | rice_short:120 coconut_milk:80 milk:60 sugar:15 | coconut rice pudding senegal | bowl
Firire | fish:180 oil:15 onion:40 lemon:10 | firir; fried fish with onion sauce senegal | plate
Pain au thon (Senegal) | baguette:100 tuna:60 onion:25 tomato:25 mayo:10 | dakar tuna sandwich | sandwich
Laax (Senegal) | millet:120 yogurt:120 peanut_butter:15 sugar:12 | laakh with peanut; lakhou bissap | bowl
`);
X('The Gambia', 'Gambian', AF, `
Ebbeh | cassava_cooked:180 fish:60 shrimp:30 palm_oil:12 lime:5 water:120 | ebeh; cassava and seafood porridge | bowl
Nyambeh nyebbe | cassava_cooked:160 cowpeas:120 palm_oil:15 onion:20 | nyambeh nyebeh; cassava with beans | plate
Chewi kati | peanut_butter:30 jute:80 fish:50 rice:180 | leaf and groundnut sauce with rice | plate
`);
X('Sierra Leone', 'Sierra Leonean', AF, `
Crain crain | jute:150 beef:60 fish:40 palm_oil:20 onion:15 water:60 | krain krain; crain crain stew; crain-crain | bowl
Binch akara | cowpeas:120 rice_flour:15 oil:15 onion:10 | bean akara sierra leone | serving (4)
Sierra Leone cassava leaf with rice | cassava_leaves:150 rice:200 beef:50 fish:40 palm_oil:22 peanut_butter:12 | cassava leaves and rice; plassas and rice | plate
Granat soup | peanut_butter:35 chicken_thigh:100 tomato:50 onion:25 water:130 | groundnut stew sierra leone; granat stew | bowl
Fufu and bitters | cassava_cooked:220 spinach:100 beef:50 fish:30 palm_oil:15 | fufu and soup sierra leone; fufu and sawa sawa | plate
`);
X('Liberia', 'Liberian', AF, `
Gbegba | okra:130 fish:60 palm_oil:12 rice:200 onion:15 | slippery okra soup with rice | plate
GB and soup | cassava_cooked:220 beef:60 fish:40 tomato:40 chili:4 water:200 | geebee; gb liberia; fufu and pepper soup liberia | bowl
Liberian potato greens with rice | sweet_potato_leaves:150 rice:200 chicken_thigh:60 oil:18 onion:20 | potato greens and rice | plate
`);
X('Guinea', 'Guinean', AF, `
Konsho | fonio:60 peanut_butter:25 okra:40 water:160 | fonio with groundnut sauce | plate
Riz feuille de patate | rice:220 sweet_potato_leaves:120 beef:50 palm_oil:18 onion:15 | rice with sweet potato leaves guinea; bourakhè | plate
Riz soupe (Guinea) | rice:220 beef:90 tomato:50 carrots:30 onion:20 water:150 | riz soupou | plate
`);
X('Mali', 'Malian', AF, `
Fakohoy | jute:120 beef:80 dates:10 palm_oil:15 onion:20 rice:180 | fakoye; fakou hoye; timbuktu jute stew | plate
Widjila | flour:70 beef:80 tomato:60 onion:20 oil:10 water:80 | widjila bread stew; timbuktu steamed bread | plate
Taguella | semolina:80 water:60 goat:70 tomato:40 onion:20 | tagella; tuareg sand bread with sauce | plate
Labadja | rice:200 beef:80 butter:12 onion:20 | alabadja; malian rice with meat and butter | plate
`);
X('Niger', 'Nigerien', AF, `
Djerma stew | peanut_butter:35 chicken_thigh:110 tomato:60 carrots:30 onion:25 water:90 | djerma stewed chicken; djerma chicken | bowl
Kopto | moringa:130 peanuts:25 onion:25 oil:6 | kopto salad; moringa with peanuts niger | portion
Fura da nono | millet_flour:40 yogurt:150 sugar:10 ginger:1 water:40 | fura and yogurt; fula drink | bowl
`);
X('Mauritania', 'Mauritanian', AF, `
Maru we-llham | rice:220 lamb:90 onion:20 carrots:30 oil:10 | maru wa llham; rice and meat mauritania | plate
Chubbagin | rice:220 fish:120 tomato:50 carrots:30 cabbage_cooked:30 oil:14 | chubbagin lelle et raabie; mauritanian fish rice | plate
Zrig | milk:150 water:60 sugar:15 | zrik; sweet milk drink mauritania | glass
`);
X('Guinea-Bissau', 'Bissau-Guinean', AF, `
Caldo branco (Guinea-Bissau) | fish:140 yam:60 onion:25 lemon:8 chili:2 water:180 | white fish broth bissau | bowl
Cafriela de frango | chicken_thigh:150 onion:50 lemon:15 butter:8 chili:3 | cafriela; bissau grilled lemon chicken | portion
Pitche patche | rice:120 fish:60 shrimp:30 onion:20 palm_oil:8 water:150 | pitche-patche; soupy rice bissau | bowl
Abala (Guinea-Bissau) | cornmeal:60 banana:40 sugar:6 water:60 | steamed corn and banana parcel | piece
`);
X('Chad', 'Chadian', AF, `
La bouille | millet_flour:25 peanut_butter:12 sugar:12 milk:40 water:180 | bouille au riz; chadian peanut porridge | bowl
Boule and molokhia | millet_flour:70 water:180 jute:100 beef:50 oil:8 | aiysh with moulah; boule tchadienne | plate
Moulah charmout | beef:70 okra:80 tomato:40 onion:20 oil:10 water:80 | charmout sauce; dried meat okra sauce | bowl
Chadian grilled fish with rice | fish:150 rice:200 onion:20 lemon:8 oil:10 | poisson braisé tchad | plate
`);
X('Central African Republic', 'Central African', AF, `
Yabanda | cocoyam_leaves:130 beef:60 peanut_butter:20 onion:15 water:80 | cocoyam leaf stew central africa | bowl
`);
X('Cameroon', 'Cameroonian', AF, `
Kondre | green_plantain:220 goat:110 tomato:50 onion:25 palm_oil:12 water:80 | kondré; plantain and goat stew; condre | plate
Njama njama and fufu corn | kale:140 cornmeal:70 water:210 oil:12 onion:20 | njama njama; huckleberry leaves with fufu corn; khati khati side | plate
Water fufu and eru | cassava_cooked:220 spinach:140 palm_oil:25 beef:50 dried_shrimp:5 | water fufu; eru and water fufu | plate
Kwem | cassava_leaves:160 peanut_butter:25 coconut_milk:30 | kpwem; cassava leaves without salt cameroon | portion
Domba (Cameroon) | fish:150 peanut_butter:20 onion:20 chili:3 | fish in leaves cameroon; ndomba | portion
Nkui | cornmeal:70 water:260 okra:60 beef:40 | nkwi; gluey sauce with corn fufu | plate
Accra banana | banana:90 cassava_cooked:60 oil:12 | banana accra; akara banana | serving (4)
Ekwang | cocoyam:180 cocoyam_leaves:40 palm_oil:22 fish_dried:10 dried_shrimp:4 | ekpang; ekpang nkukwo; ekwang cameroon | plate
`);
X('Republic of the Congo', 'Congolese', AF, `
Fufu and pondu | cassava_cooked:220 cassava_leaves:140 palm_oil:20 fish:40 onion:15 | foufou and saka saka; fufu with cassava leaves | plate
Trois pièces | cassava_leaves:90 spinach:70 fish:60 palm_oil:15 | trois pieces congo; three leaf dish | plate
`);
X('Angola', 'Angolan', AF, `
Muzongue | fish:120 sweet_potato:80 cassava_cooked:60 palm_oil:10 tomato:40 onion:20 water:180 | caldo de peixe angola; angolan fish broth | bowl
Feijão de óleo de palma | kidney:180 palm_oil:18 onion:20 | feijao de oleo de palma; palm oil beans angola | bowl
Farofa angolana | gari:45 palm_oil:12 onion:20 | farofa de dendem; toasted cassava flour angola | portion
Kikuanga | cassava_cooked:200 | quicuanga; cassava stick; bobolo; miondo | portion
`);
X('Equatorial Guinea', 'Equatoguinean', AF, `
Akwadu | banana:120 coconut_meat:15 honey:10 butter:8 orange:20 | baked bananas with coconut | portion
`);
X('Rwanda', 'Rwandan', AF, `
Umutsima | cornmeal:60 cassava_cooked:120 water:120 | umutsima w'ibigori; cassava and corn paste | portion
Igikoma | sorghum_flour:25 millet_flour:10 sugar:10 water:220 | igikoma porridge; rwandan porridge | cup
Imvange | kidney:80 potato:80 cassava_cooked:60 plantain:60 spinach:50 palm_oil:12 | melange rwanda; rwandan buffet plate | plate
`);
X('Uganda', 'Ugandan', AF, `
Muchomo | goat:140 onion:15 lemon:5 oil:5 | muchomo goat; ugandan roast meat | portion
Gonja | ripe_plantain:160 | roasted sweet plantain; gonja plantain | piece
Matooke and groundnut sauce | green_plantain:230 peanut_butter:35 tomato:30 onion:15 water:60 | matoke and gnut sauce; matooke with binyebwa | plate
Chapati and beans (kikomando) | flour:70 oil:12 kidney:150 tomato:30 onion:15 | kikomando; chapati beans uganda | plate
`);
X('Tanzania', 'Tanzanian', AF, `
Ugali na samaki | cornmeal:90 water:230 fish:150 tomato:40 onion:20 oil:12 | ugali with fish; ugali samaki | plate
Ugali na maharage | cornmeal:90 water:230 kidney:150 coconut_milk:30 onion:20 | ugali and beans; ugali maharage | plate
Makande | corn:140 kidney:120 coconut_milk:30 onion:20 tomato:30 | tanzanian githeri; corn and beans stew | bowl
Kisamvu | cassava_leaves:170 coconut_milk:50 peanut_butter:15 onion:15 | kisamvu cha nazi; cassava leaves in coconut | portion
Mkate wa sinia | rice_flour:50 coconut_milk:40 sugar:15 egg:10 cardamom:1 | swahili rice bread; mkate wa sinia | slice
Katunkuma | eggplant:140 tomato:50 onion:20 oil:12 | bitter eggplant stew; ngogwe | portion
Wali na maharage | rice:220 kidney:140 coconut_milk:35 onion:15 | wali maharage; rice and beans swahili | plate
Maharage ya nazi | kidney:190 coconut_milk:60 onion:20 tomato:20 oil:6 | maharagwe; beans in coconut milk; maharagwe ya nazi | bowl
`);
X('Kenya', 'Kenyan', AF, `
Muthokoi | hominy:150 kidney:80 onion:20 tomato:30 oil:8 | hulled maize and beans; kamba muthokoi | bowl
Nduma | cocoyam:200 | ngwaci; boiled arrowroot kenya; boiled taro kenya | portion
Ugali and sukuma wiki | cornmeal:90 water:230 kale:140 tomato:40 onion:25 oil:12 | ugali sukuma; ugali with greens | plate
Ugali and beef stew | cornmeal:90 water:230 beef:110 tomato:50 onion:25 oil:10 | ugali nyama; ugali beef | plate
Kaimati | flour:45 sugar:18 oil:12 yogurt:10 | kaimati dumplings; swahili sweet dumplings | serving (5)
Mursik | milk:230 | fermented milk kenya; maziwa lala; mala milk | glass
`);
X('Somalia', 'Somali', AF, `
Cambuulo | mung:180 butter:12 sugar:8 | cambuulo iyo bun; somali adzuki beans; ambuulo | bowl
Bur saalid | flour:45 egg:10 sugar:6 oil:10 | somali fried bread | serving (3)
Bariis iyo hilib | rice:230 goat:110 onion:25 raisins:10 oil:12 | somali rice and meat; bariis with hilib ari | plate
Baasto iyo suugo | pasta:220 beef_mince:80 tomato:80 onion:20 oil:10 | somali pasta; suugo suqaar; baasto | plate
Hilib geel | camel:150 onion:25 oil:8 rice:180 | camel meat with rice; somali camel | plate
`);
X('Djibouti', 'Djiboutian', AF, `
Garoobey | oats:35 milk:200 sugar:8 cumin:1 | garoobey porridge; oat porridge djibouti | bowl
`);
X('Eritrea', 'Eritrean', AF, `
Shahan ful | fava:200 tomato:40 onion:20 olive_oil:10 yogurt:30 chili:3 | shihan ful; ful eritrean; ful with yogurt and bread | bowl
Kinche | bulgur:200 butter:12 | qinche; cracked wheat ethiopia | bowl
`);
X('Ethiopia', 'Ethiopian', AF, `
Bozena shiro | chickpea_flour:40 beef:50 onion:25 butter:10 water:150 | shiro with meat; bozena shuro | bowl
Beso | barley_flour:50 honey:15 butter:8 water:25 | besso; roasted barley balls | serving (3)
Telba | flaxseed:15 honey:12 water:220 | flaxseed drink ethiopia | glass
Beyaynetu | amaranth_leaves:60 lentils:70 split_peas:70 cabbage_cooked:60 oil:15 teff:120 | yetsom beyaynetu; ethiopian fasting platter; veggie combo ethiopian | plate
`);
X('South Sudan', 'South Sudanese', AF, `
Kombo | cassava_leaves:150 peanut_butter:30 onion:15 oil:6 | gwada; cassava leaves with peanut south sudan | portion
Walwal | sorghum_flour:70 water:190 yogurt:80 | wal wal; sorghum balls in milk | bowl
Combo and asida | sorghum_flour:70 water:190 amaranth_leaves:120 peanut_butter:25 | asida with greens south sudan | plate
`);
X('Sudan', 'Sudanese', AF, `
Agashe | beef_sirloin:130 peanuts:18 oil:6 chili_powder:3 | agashe skewers; sudanese suya | portion
Mullah robe | yogurt:120 beef_mince:40 onion:25 okra:20 oil:8 | mulah rob; yogurt stew sudan | bowl
Salata aswad | eggplant:170 peanut_butter:25 tomato:30 lemon:8 oil:8 | salatet aswad; sudanese eggplant salad | portion
`);
X('Eswatini', 'Swazi', AF, `
Umfino | spinach:140 cornmeal:50 water:130 butter:6 | imfino; wild greens and maize | plate
Emahewu | cornmeal:25 sugar:10 water:220 | mahewu; amahewu; maheu; fermented maize drink | glass
Sidvudvu | pumpkin:180 cornmeal:40 sugar:8 water:80 | pumpkin porridge eswatini; isijingi | bowl
Swazi beef and pap | cornmeal:80 water:220 beef:120 onion:20 tomato:30 | liphalishi with beef | plate
`);
X('Lesotho', 'Basotho', AF, `
Nyekoe | sorghum:60 cowpeas:140 water:80 butter:6 | sorghum and beans lesotho; nyekoe beans | bowl
Lipabi | cornmeal:45 sugar:10 | ground roasted maize; lipabi snack | handful
Papa and eggs | cornmeal:80 water:220 egg_fried:100 tomato:30 onion:15 | pap and eggs; papa le mahe | plate
`);
X('Botswana', 'Batswana', AF, `
Madila | yogurt:200 | sour milk botswana; amasi; soured milk; mabisi; hodzeko | cup
Mosutlhane | sorghum:70 cowpeas:80 beef:40 water:120 | hulled sorghum with meat; samp botswana | plate
Bogobe and seswaa | sorghum_flour:70 water:210 beef:120 | sorghum pap with pounded beef | plate
`);
X('Namibia', 'Namibian', AF, `
Ombidi | spinach:150 onion:20 oil:10 tomato:25 | evanda; wild spinach namibia; ombidi spinach | portion
Oshikundu | millet_flour:25 sorghum_flour:8 sugar:6 water:220 | ontaku; fermented millet drink | glass
Oshifima and kapana | millet_flour:75 water:200 beef_sirloin:120 tomato:40 onion:20 | mahangu pap with grilled beef | plate
Eedingu | beef:90 carrots:40 green_beans:40 onion:20 water:80 | dried meat stew namibia | bowl
`);
X('Zambia', 'Zambian', AF, `
Delele | okra:150 tomato:40 onion:20 water:60 | okra zambia; thendo; delele okra | portion
Nshima and kapenta | cornmeal:90 water:230 fish_dried:35 tomato:50 onion:25 oil:12 | nshima with dried fish; kapenta and nshima | plate
Nshima and beans | cornmeal:90 water:230 kidney:150 tomato:40 onion:20 oil:10 | nshima na nyemba | plate
Nshima and chicken | cornmeal:90 water:230 chicken_stewed:130 tomato:40 onion:20 | nshima na nkuku | plate
Chibwantu | cornmeal:25 sugar:8 water:220 | chibwantu drink; munkoyo drink | glass
`);
X('Malawi', 'Malawian', AF, `
Futali | sweet_potato:180 peanuts:25 | futari; mashed sweet potato and peanuts; mbatata futali | portion
Nsima and chambo | cornmeal:90 water:230 fish:150 tomato:40 onion:20 oil:10 | nsima with chambo; nsima ndi chambo | plate
Nsima and beans | cornmeal:90 water:230 kidney:150 tomato:40 onion:20 oil:8 | nsima ndi nyemba | plate
Mpunga wa nyama | rice:220 beef:100 tomato:40 onion:20 oil:10 | rice and beef malawi | plate
`);
X('Zimbabwe', 'Zimbabwean', AF, `
Mutakura | hominy:80 cowpeas:80 peanuts:25 bambara:50 | mutakura mix; samp beans and nuts zimbabwe | bowl
Derere | okra:150 tomato:30 onion:15 water:60 | derere okra; slimy okra zimbabwe | portion
Sadza and matemba | cornmeal:90 water:230 fish_dried:35 tomato:50 onion:25 oil:12 | matemba; sadza with dried kapenta | plate
Sadza, beef and greens | cornmeal:90 water:230 beef:100 kale:80 tomato:40 onion:20 oil:10 | sadza nenyama; sadza ne nyama nemuriwo | plate
Nyimo | bambara:200 | boiled bambara nuts; round nuts; nyimo beans | bowl
`);
X('Mozambique', 'Mozambican', AF, `
Matapa with rice | cassava_leaves:140 peanut_butter:25 coconut_milk:50 shrimp:50 rice:190 | matapa and rice; matapa com arroz | plate
Xima and caril | cornmeal:90 water:230 chicken_stewed:110 peanut_butter:20 coconut_milk:30 | xima with peanut curry | plate
`);
X('Madagascar', 'Malagasy', AF, `
Kabaro | kidney:150 coconut_milk:50 onion:20 ginger:3 rice:180 | cape peas in coconut; kabaro au coco | plate
Vary amin'anana with kitoza | rice:180 spinach:80 beef:60 water:180 ginger:2 | vary amin'anana kitoza; malagasy rice porridge with dried beef | bowl
Varanga | beef:130 butter:8 rice:200 | shredded roast beef malagasy; varanga beef | plate
`);
X('Seychelles', 'Seychellois', AF, `
Kat-kat banane | green_plantain:200 coconut_milk:80 fish:70 onion:15 | kat kat banane; bananas in coconut milk seychelles | bowl
Seychelles octopus curry with rice | octopus:120 coconut_milk:80 rice:200 onion:20 curry:4 | kari zourit; octopus curry seychelles | plate
`);
X('Comoros', 'Comorian', AF, `
Pilaou (Comoros) | rice:220 beef:100 onion:25 oil:12 cardamom:1 | pilaou; comorian pilau | plate
Roti ya houma pampa | salt_cod:80 bread:80 onion:20 tomato:30 oil:8 | cod and bread comoros; houma pampa | plate
Madaba | cassava_leaves:160 coconut_milk:70 onion:15 | cassava leaves comoros | portion
`);
X('South Africa', 'South African', AF, `
Umphokoqo | cornmeal:80 water:140 yogurt:200 | crumbly pap with amasi; umvubo; phutu and maas; amasi and pap | bowl
Dombolo | flour:75 sugar:5 water:45 | idombolo; ujeqe; steam bread; jeqe; dumplings south africa | piece
Isidudu | cornmeal:35 sugar:10 water:230 | soft pap; mealie meal porridge; soft porridge | bowl
Pampoenkoekies | pumpkin:100 flour:25 egg:15 sugar:10 oil:10 cinnamon:1 | pumpkin fritters south africa; pampoen koekies | serving (3)
Pap and wors | cornmeal:90 water:230 sausage:110 tomato:50 onion:25 | pap en wors; boerewors and pap | plate
Mogodu and dombolo | tripe:160 onion:20 flour:70 water:40 | mala mogodu; mogodu with steamed bread; tripe and dumplings | plate
Samp and beans | hominy:170 kidney:120 butter:8 onion:15 | umngqusho; samp beans | bowl
`);
X('Tunisia', 'Tunisian', AF, `
Slata mechouia | red_pepper:90 tomato:80 onion:20 garlic:4 olive_oil:12 egg_boiled:25 tuna:20 | salade mechouia; grilled pepper salad tunisia; mechouia salad | portion
Mosli | lamb:120 potato:140 green_pepper:40 olive_oil:15 onion:20 | koucha; tunisian roast lamb and potatoes | plate
Marqa hloua | lamb:110 prunes:30 raisins:15 sugar:8 olive_oil:8 onion:20 | sweet lamb stew tunisia; marqa | bowl
Tunisian brik with tuna and egg | phyllo:25 tuna:30 egg:50 oil:15 parsley:3 | brik a l'oeuf; brik au thon | piece
`);
X('Algeria', 'Algerian', AF, `
Tamina | semolina:45 honey:25 butter:20 | taminat; toasted semolina with honey | portion
`);
X('Libya', 'Libyan', AF, `
Bazin | barley_flour:70 water:120 lamb:90 tomato:60 potato:60 egg_boiled:25 olive_oil:12 | bazeen; barley dough with lamb | plate
Mubakbaka | pasta:200 lamb:80 tomato:80 onion:20 chickpeas:30 olive_oil:12 water:80 | mbakbaka; imbakbaka; libyan pasta stew | bowl
Osban | rice:90 lamb:60 liver:30 parsley:10 spinach:20 olive_oil:10 | usban; libyan stuffed sausage; osbana | portion
Couscous bosla | couscous:220 onion:80 chickpeas:50 lamb:80 butter:10 tomato:30 | couscous with onions libya; kusksi bil-bosla | plate
Magrood | semolina:35 dates:30 butter:10 honey:10 | makroud libya; date semolina cookies; maqrud | serving (2)
`);
X('Morocco', 'Moroccan', AF, `
Khobz | flour:75 water:45 olive_oil:3 | moroccan bread; khobz bread; round flatbread morocco | piece
Sardines chermoula | sardine:130 coriander:8 garlic:3 lemon:8 olive_oil:8 | sardines with chermoula; stuffed sardines morocco | portion
Kaab el ghazal | almonds:25 flour:20 sugar:12 butter:6 | gazelle horns; cornes de gazelle; kaab ghzal | serving (2)
`);
X('Egypt', 'Egyptian', AF, `
Torly | zucchini:60 potato:80 carrots:40 green_beans:40 tomato:60 beef:60 onion:20 oil:10 | turli; egyptian vegetable casserole | portion
Konafa with cream | phyllo:50 cream:35 sugar:25 butter:15 | kunafa; konafa bil ishta; knafeh with cream; konafa | slice
Colocasia stew | taro:160 beef:60 coriander:8 garlic:4 spinach:40 water:120 | kolkas; qolqas; egyptian taro stew | bowl
Kishk (Egyptian) | yogurt:140 flour:15 chicken_meat:40 onion:20 oil:8 | kishk; savoury yogurt pudding egypt | portion
`);
X('Haiti', 'Haitian', NA, `
Diri djon djon | rice:220 mushrooms:30 peas:30 oil:12 onion:15 | diri ak djon djon; black rice haiti; black mushroom rice | plate
Diri kole ak pwa | rice:200 kidney:80 oil:12 onion:15 coconut_milk:15 | diri kole; haitian rice and beans; diri ak pwa | plate
`);
X('Saint Lucia', 'Saint Lucian', NA, `
Green fig and saltfish | banana:180 salt_cod:90 onion:25 green_pepper:20 oil:10 | green banana and saltfish; fig and saltfish; fig banane | plate
`);
X('Barbados', 'Barbadian', NA, `
Fish cutter | roll:70 fish:90 lettuce:15 tomato:20 oil:8 | bajan fish cutter; salt bread and fish; cutters | sandwich
`);
X('Kyrgyzstan', 'Kyrgyz', AS, `
Kesme | egg_noodles:150 beef:60 potato:40 carrots:20 onion:20 water:180 | kesme soup; hand cut noodle soup kyrgyz | bowl
Paloo | rice:200 lamb:80 carrots:60 onion:20 oil:15 | osh; kyrgyz plov; paloo rice | plate
Besh barmak with onion sauce | egg_noodles:180 lamb:130 onion:40 water:80 | besh barmak; beshbarmak; five fingers | plate
`);
X('Tajikistan', 'Tajik', AS, `
Oshi burida | egg_noodles:140 chickpeas:40 yogurt:50 beef_mince:40 onion:20 water:160 | oshi buridah; tajik noodle soup | bowl
Fatir | flour:70 butter:20 water:30 | fatir bread; flaky tajik flatbread | piece
`);
X('Afghanistan', 'Afghan', AS, `
Borani banjan | eggplant:180 tomato:60 yogurt:60 oil:18 garlic:4 onion:15 | borani banjan; afghan eggplant with yogurt | portion
`);
X('Iraq', 'Iraqi', AS, `
Pacha | lamb:150 bread:60 chickpeas:40 water:200 | pache; iraqi sheep stew; kalle pache | bowl
`);
X('Maldives', 'Maldivian', AS, `
Huni roshi | flour:60 coconut_meat:25 oil:6 water:25 | coconut roti maldives; maldivian coconut flatbread | piece
Mas huni and roshi | tuna:70 coconut_meat:30 onion:25 lime:5 flour:55 oil:5 | mas huni with roshi; maldivian breakfast | plate
`);
X('Samoa', 'Samoan', OC, `
Fa'alifu fa'i | banana:200 coconut_milk:80 onion:15 | faalifu fai; fa'alifu; green bananas in coconut cream | portion
`);
X('Japan', 'Japanese', AS, `
Unagi don | rice_short:220 eel:110 teriyaki:25 | unadon; unaju; unagi; grilled eel on rice; eel bowl | bowl
`);
X('Denmark', 'Danish', EUR, `
Smørrebrød with roast beef | rye_bread:60 beef_sirloin:50 butter:8 pickles:15 onion:10 mayo:10 | smorrebrod; danish open sandwich; open faced sandwich | piece
Smørrebrød with egg and shrimp | rye_bread:60 egg_boiled:50 shrimp:40 mayo:12 butter:6 | open sandwich with shrimp; smorrebrod rejer | piece
`);

// Mixed plates of the world: several foods served together, each cooked record its own part, so the plate opens food by food.
X('Türkiye', 'Turkish', EUR, `
Turkish mixed grill | chicken_breast:80 lamb_mince:90 lamb_chops:70 beef_sirloin:70 bulgur:150 red_pepper_cooked:40 tomato_grilled:50 hummus:40 pita:50 garlic_sauce:20 | karisik izgara; turkish kebab platter; turkish grill plate | plate
`);
X('Lebanon', 'Lebanese', AS, `
Lebanese mixed grill | chicken_breast:90 lamb_mince:90 lamb_leg:70 hummus:50 lettuce:40 tomato:40 cucumber:30 pita:60 garlic_sauce:20 | mashawi; lebanese grill platter; lebanese kebab platter | plate
`);
X('Japan', 'Japanese', AS, `
Japanese bento | rice_short:160 salmon:70 veg_tempura:60 egg_boiled:25 spinach:40 pickles:15 | bento box; makunouchi bento; bento with tempura | box
`);
X('Italy', 'Italian', EUR, `
Seafood pasta | pasta:220 marinara:90 shrimp:50 mussels:40 clams:30 olive_oil:8 parmesan:10 garlic:3 | pasta ai frutti di mare; seafood spaghetti; italian seafood pasta | plate
Italian mixed grill | beef_sirloin:80 pork_tenderloin:70 sausage:60 chicken_thigh:70 potato:120 lettuce:40 olive_oil:8 | grigliata mista | plate
`);
X('Greece', 'Greek', EUR, `
Greek mixed grill | pork_tenderloin:80 chicken_thigh:80 lamb_chops:70 pita:60 tzatziki_dip:40 fries:100 tomato:50 | pikilia; greek meat platter; greek grill platter | plate
`);
X('Argentina', 'Argentine', SA, `
Parrillada | beef_sirloin:150 chicken_thigh:80 chorizo:50 blood_sausage:30 red_pepper_cooked:50 potato:120 | argentine mixed grill; parrillada mixta | plate
`);
X('Brazil', 'Brazilian', SA, `
Churrasco platter | beef_sirloin:120 sausage:50 chicken_thigh:70 rice:130 black_beans:90 tomato:40 | brazilian mixed grill; rodizio plate | plate
`);
X('Serbia', 'Serbian', EUR, `
Balkan mixed grill | beef_patty:90 pork_tenderloin:80 chicken_thigh:70 sausage:50 red_pepper_cooked:40 onion:30 bread:50 | mesano meso; mixed meat platter balkan | plate
`);
X('India', 'Indian', AS, `
Paneer thali | rice:150 lentils:110 paneer:60 chickpeas:80 naan:50 yogurt:50 cucumber:30 tomato:30 oil:12 curry:4 | punjabi thali; north indian thali | thali
Chicken thali | rice:150 lentils:110 chicken_thigh:100 naan:50 yogurt:50 cucumber:30 onion:20 oil:12 curry:4 | non veg thali; meat thali | thali
`);
X('Iran', 'Iranian', AS, `
Persian mixed kebab with rice | rice:250 lamb_mince:110 chicken_breast:100 tomato:70 butter:10 onion:20 | chelo kabab makhsoos; joojeh and koobideh | plate
`);
X('Egypt', 'Egyptian', AF, `
Egyptian mixed grill | lamb_mince:100 chicken_thigh:80 lamb_chops:70 rice:150 tomato:40 cucumber:30 tahini:20 pita:50 | mashweyat; egyptian kofta and kebab | plate
`);
X('Pakistan', 'Pakistani', AS, `
Pakistani mixed grill | chicken_leg:110 lamb_mince:90 lamb_chops:70 naan:80 yogurt:40 onion:30 cucumber:30 | pakistani bbq platter; tikka and seekh kebab platter | plate
`);
X('South Korea', 'Korean', AS, `
Korean home meal | rice_short:200 fish:80 kimchi:50 spinach:40 sprouts_cooked:40 egg_fried:50 laver:3 sesame_oil:4 | hansik; bapsang; banchan meal; korean set meal | tray
`);
X('China', 'Chinese', AS, `
Chinese rice plate with three dishes | rice:200 pork_shoulder:70 tofu:80 pak_choi:80 egg:50 oil:15 soy:10 | rice box; two meat one veg; chinese set meal | plate
`);
X('Philippines', 'Filipino', AS, `
Boodle fight plate | rice:250 fish:80 shrimp:60 pork_shoulder:60 eggplant:50 mango:60 tomato:40 | kamayan; filipino feast | plate
`);
X('Indonesia', 'Indonesian', AS, `
Nasi rames | rice:200 beef:60 egg_boiled:50 tempeh:40 green_beans:50 peanut_butter:15 chili:5 | rijsttafel; indonesian mixed rice; nasi campur plate | plate
`);
X('Sweden', 'Swedish', EUR, `
Smorgasbord plate | herring_pickled:50 smoked_salmon:50 beef_patty:60 potato:120 egg_boiled:50 rye_bread:30 cucumber:30 butter:5 | smörgåsbord; swedish buffet; julbord | plate
`);
X('Spain', 'Spanish', EUR, `
Seafood platter | shrimp:90 mussels:80 squid:70 fish:90 potato:120 olive_oil:10 garlic:3 | parrillada de marisco; mariscada; mixed seafood grill | plate
`);
X('Mexico', 'Mexican', NA, `
Mexican grill platter | beef_sirloin:90 chicken_thigh:80 chorizo:40 corn_tortilla:75 black_beans:80 guacamole:50 salsa:40 onion:20 | parrillada mexicana; mixed fajita platter | plate
`);
X('Germany', 'German', EUR, `
German grill plate | pork_tenderloin:90 sausage:80 beef_patty:80 fries:130 sauerkraut:70 | grillteller; german mixed grill | plate
`);
X('United Kingdom', 'British', EUR, `
British mixed grill | beef_sirloin:100 lamb_chops:80 sausage:60 bacon:25 egg_fried:50 tomato:60 mushrooms:50 fries:130 | pub mixed grill; english mixed grill | plate
`);
X('United States', 'American', NA, `
BBQ combo plate | ribs:120 chicken_leg:110 baked_beans:120 corn:80 cabbage:50 mayo:12 bread:30 | barbecue platter; bbq sampler; ribs and chicken combo | plate
Surf and turf | beef_sirloin:170 shrimp:100 potato:170 broccoli:80 butter:12 | steak and shrimp; steak and prawns | plate
`);
X('Australia', 'Australian', OC, `
Aussie barbecue plate | sausage:80 beef_sirloin:100 onion:30 bread:40 potato:100 mayo:15 lettuce:40 tomato:40 | barbie plate; sausage and steak bbq | plate
`);

// ---- Varieties people look for by name, from every region (Dec 2026) ----
// Baked goods list the water left after baking, so the weight is the baked weight. Where a measured
// record of the plain food exists (naan, paratha, cheesecake, lattes) the version starts from it.
Object.assign(K, {
  atta: 'Flour, wheat, wholemeal', pastrami: 'Beef, cured, pastrami', daikon: 'Radishes, oriental, raw', papaya_green: 'Papaya, unripe, green flesh, raw', frankfurter: 'Frankfurter, beef, heated',
  hot_dog_bun: 'Rolls, hamburger or hotdog, plain', lavash_bread: 'Bread, flat (pita or Lebanese), white, commercial', roti: 'Bread, chapati or roti, plain, commercially prepared', paratha: 'Bread, paratha', oreo: 'Cookies, chocolate sandwich, with creme filling, regular',
  caramel: 'Toppings, butterscotch or caramel', choc_syrup: 'Syrups, chocolate, fudge-type', flavor_syrup: 'Syrup, fruit flavored', corn_syrup: 'Syrups, corn, light',
  lobster: 'Crustaceans, lobster, northern, cooked, moist heat', surimi: 'Crustaceans, crab, alaska king, imitation, made from surimi', roe: 'Fish, roe, mixed species, raw',
  cheesecake: 'Cake, cheesecake, commercially prepared', garam: 'Garam masala', curry_leaves: 'Curry leaves, fresh', glass_noodles: 'Long rice noodles, made from mung beans, cooked',
  almond_paste: 'Nuts, almond paste', espresso: 'Beverages, coffee, brewed, espresso, restaurant-prepared', peanut_sauce: 'Sauce, peanut, made from peanut butter, water, soy sauce',
  egg_yolk: 'Egg, yolk, raw, fresh', filet: 'Beef, loin, tenderloin roast, boneless, separable lean and fat, trimmed to 0" fat, all grades, cooked, roasted',
  beet_juice: 'Beet juice', candied_fruit: 'Candied fruit', cookie_dough: 'Cookies, chocolate chip, refrigerated dough',
  white_choc: 'Candies, white chocolate', natto: 'Natto', injera_bread: 'Injera, Ethiopian bread', picanha_cut: 'Beef, loin, top sirloin cap steak, boneless, separable lean and fat, trimmed to 1/8" fat, all grades, cooked, grilled',
});
X('India', 'Indian', AS, `
Garlic naan | naan:90 butter:6 garlic:4 coriander:2 | garlic nan; naan garlic | naan
Butter naan | naan:90 butter:9 | buttered naan; butter nan | naan
Garlic butter naan | naan:90 butter:10 garlic:4 coriander:2 | garlic and butter naan; garlic butter nan | naan
Cheese naan | naan:90 mozzarella:35 butter:5 | cheesy naan; cheese stuffed naan | naan
Cheese garlic naan | naan:90 mozzarella:35 butter:6 garlic:4 | garlic cheese naan; cheesy garlic naan | naan
Keema naan | naan:90 lamb_mince:45 onion:8 garam:1 coriander:2 | qeema naan; minced lamb naan; keema nan | naan
Aloo naan | naan:90 potato:50 butter:5 green_chili:2 garam:1 | potato naan; potato stuffed naan | naan
Onion naan | naan:90 onion:25 butter:5 coriander:2 | pyaz naan | naan
Chilli naan | naan:90 green_chili:5 butter:5 coriander:2 | chili naan | naan
Chilli cheese naan | naan:90 mozzarella:35 green_chili:5 butter:4 | chili cheese naan | naan
Paneer naan | naan:90 paneer:40 butter:4 coriander:2 | paneer stuffed naan | naan
Coriander naan | naan:90 coriander:4 butter:5 | cilantro naan | naan
Chicken tikka naan | naan:90 chicken_thigh:45 onion:8 yogurt:8 garam:1 | chicken stuffed naan | naan
Mint naan | naan:90 mint:3 butter:5 | pudina naan | naan
Kulcha | flour:62 yogurt:18 water:12 oil:5 | plain kulcha; amritsari kulcha bread | kulcha
Onion kulcha | flour:60 yogurt:15 onion:30 water:8 butter:6 coriander:2 | pyaz kulcha; stuffed onion kulcha | kulcha
Aloo kulcha | flour:60 yogurt:15 potato:50 water:8 butter:6 coriander:2 | potato kulcha; amritsari kulcha | kulcha
Paneer kulcha | flour:60 yogurt:15 paneer:40 water:8 butter:6 | paneer stuffed kulcha | kulcha
Tandoori roti | atta:48 water:20 | tandoori chapati; plain tandoori roti | roti
Butter roti | roti:45 butter:5 | buttered roti; tandoori butter roti; butter chapati | roti
Missi roti | chickpea_flour:30 atta:25 onion:10 water:16 ghee:4 | besan roti; gram flour roti | roti
Rumali roti | flour:32 atta:12 water:18 oil:2 | roomali roti; handkerchief roti | roti
Bajra roti | millet_flour:50 water:32 ghee:4 | bajre ki roti; pearl millet roti | roti
Jowar roti | sorghum_flour:50 water:32 | jowar bhakri; sorghum roti | roti
Lachha paratha | paratha:100 ghee:6 | laccha paratha; layered paratha; lacha paratha | paratha
Plain paratha | paratha:90 | paratha; sada paratha; paratha plain | paratha
Gobi paratha | atta:55 cauliflower:60 water:22 ghee:10 green_chili:2 garam:1 | cauliflower paratha; gobhi paratha | paratha
Methi paratha | atta:55 fenugreek:18 water:28 ghee:9 | fenugreek paratha; methi thepla; thepla | paratha
Onion paratha | atta:55 onion:40 water:22 ghee:10 | pyaz paratha | paratha
Cheese paratha | atta:55 mozzarella:35 water:26 ghee:8 | cheese stuffed paratha | paratha
Keema paratha | atta:55 lamb_mince:50 onion:10 water:24 ghee:9 garam:1 | minced meat paratha | paratha
Bhatura | flour:48 yogurt:14 water:10 oil:13 | bhature; fried bhatura bread | piece
Jeera rice | rice:200 ghee:8 cumin:2 coriander:2 | cumin rice; zeera rice | bowl
Saffron rice | rice:200 butter:8 milk:10 saffron:0.1 | kesar rice; saffron basmati rice | bowl
Shahi paneer | paneer:100 cream:35 cashews:18 onion:40 tomato:50 ghee:10 garam:2 | shahi paneer curry | bowl
Chicken manchurian | chicken_thigh:130 cornstarch:14 oil:14 soy:10 ketchup:15 garlic:5 ginger:4 spring_onion:10 stock:40 | indo chinese chicken manchurian | bowl
Schezwan noodles | egg_noodles:200 cabbage:35 carrots:25 red_pepper:25 oil:12 sriracha:12 soy:8 garlic:5 | szechwan noodles; schezwan chow mein | plate
Chicken schezwan fried rice | rice:200 chicken_breast:60 egg:25 cabbage:20 carrots:15 oil:11 sriracha:10 soy:8 | schezwan fried rice | plate
Chicken samosa | flour:28 chicken_mince:32 onion:12 oil:11 water:10 garam:1 green_chili:1 | chicken samoosa; chicken sambusa | samosa
Onion dosa | rice_flour:45 lentils:25 onion:35 oil:7 water:35 | onion uttapam dosa; vengaya dosa | dosa
Rava dosa | semolina:32 rice_flour:22 yogurt:12 onion:14 oil:8 water:28 | sooji dosa; rawa dosa; semolina dosa | dosa
Paneer dosa | rice_flour:45 lentils:25 paneer:45 oil:8 water:35 | paneer masala dosa | dosa
Cheese dosa | rice_flour:45 lentils:25 cheddar:30 oil:7 water:35 | cheese masala dosa | dosa
Puri bhaji | flour:60 oil:20 water:18 potato:140 onion:25 tomato:25 | poori bhaji; poori masala; puri aloo | plate
Tamarind chutney | tamarind:25 sugar:25 dates:15 water:35 cumin:1 | imli chutney; sweet tamarind chutney | serving
Coconut chutney | coconut_meat:35 yogurt:10 green_chili:2 ginger:2 oil:2 curry_leaves:0.5 water:15 | nariyal chutney; idli chutney | serving
Mango kulfi | evaporated:55 condensed:18 mango:35 cream:10 | mango kulfi ice cream; aam kulfi | kulfi
Pistachio kulfi | evaporated:65 condensed:20 pistachio:8 cream:12 | pista kulfi | kulfi
Malai kulfi | evaporated:70 condensed:22 cream:18 cardamom:0.3 | cream kulfi | kulfi
Kaju katli | cashews:13 sugar:8 ghee:1 water:2 | kaju barfi; cashew barfi | piece
Mysore pak | chickpea_flour:7 sugar:10 ghee:11 | mysore pak sweet | piece
Salted lassi | yogurt:170 water:80 cumin:0.5 salt:1 | namkeen lassi; salt lassi | glass
Rose lassi | yogurt:170 milk:50 flavor_syrup:25 | rose yogurt drink | glass
Strawberry lassi | yogurt:150 strawberries:80 sugar:12 water:30 | strawberry yogurt lassi | glass
Kachumber salad | cucumber:60 tomato:60 onion:30 coriander:4 lemon:6 | kachumber; indian cucumber salad | bowl
Mutton biryani | rice:200 lamb:120 yogurt:20 onion:30 ghee:14 garam:2 | goat biryani; mutton dum biryani | plate
`);
X('Pakistan', 'Pakistani', AS, `
Roghni naan | naan:100 milk:4 sesame:3 butter:6 | rogni naan; sesame naan | naan
Kandahari naan | naan:120 sesame:2 butter:5 | afghan naan; long naan | naan
`);
X('Malaysia', 'Malaysian', AS, `
Roti prata, plain | flour:58 ghee:11 condensed:4 water:22 | prata; prata kosong; roti prata; roti kosong | piece
Roti prata, egg | flour:58 egg:45 ghee:11 condensed:4 water:18 | egg prata; roti telur | piece
Roti tisu | flour:55 ghee:14 condensed:20 sugar:8 water:14 | tissue prata | piece
`);
X('Armenia', 'Armenian', AS, `
Matnakash | flour:62 water:32 oil:2 | armenian bread; matnaqash | piece
`);
X('Yemen', 'Yemeni', AS, `
Malawach | flour:60 butter:22 water:22 | jachnun bread; yemeni flaky bread | piece
Lahoh | flour:50 cornmeal:8 water:50 oil:2 | lachuch; lahoh bread; lahuh; yemeni pancake | piece
`);
X('Iran', 'Iranian', AS, `
Barbari bread | flour:63 water:33 sesame:2 oil:1 | nan-e barbari; barbari; persian flatbread | piece
Sangak bread | atta:63 water:33 sesame:2 | nan-e sangak; sangak | piece
Taftoon bread | flour:60 yogurt:12 water:24 oil:2 | taftan; nan-e taftoon | piece
`);
X('Lebanon', 'Lebanese', AS, `
Saj bread | flour:42 water:22 | markook; shrak; khubz markouk; saj | piece
Manakish with zaatar | flour:60 water:28 olive_oil:14 sesame:4 thyme:3 | manakish zaatar; zaatar manousheh; za'atar flatbread | piece
Manakish with cheese | flour:60 water:28 mozzarella:35 feta:15 olive_oil:4 | manakish cheese; cheese manousheh; manakish jibneh | piece
Manakish with minced meat | flour:60 water:28 lamb_mince:40 onion:12 tomato:15 olive_oil:3 | lahm bi ajeen; meat manousheh | piece
Toum | garlic:8 oil:22 lemon:4 | lebanese garlic sauce; garlic whip | serving
`);
X('Italy', 'Italian', EUR, `
Rosemary focaccia | flour:62 water:32 olive_oil:9 rosemary:1 | focaccia with rosemary; rosemary bread | piece
Tomato focaccia | flour:62 water:30 olive_oil:9 tomato:25 oregano:0.5 | cherry tomato focaccia; focaccia barese | piece
Olive focaccia | flour:62 water:31 olive_oil:8 olives:14 | focaccia with olives | piece
Pumpkin risotto | rice_short:210 pumpkin:80 onion:20 butter:10 parmesan:12 stock:50 | butternut squash risotto; risotto alla zucca | plate
Beef carpaccio | filet:80 arugula:15 parmesan:12 olive_oil:10 lemon:5 capers:4 | carpaccio; carpaccio di manzo | plate
Chicken piccata | chicken_breast:150 flour:8 butter:12 lemon:12 capers:8 stock:40 olive_oil:6 | lemon caper chicken; piccata | portion
Creamy tomato pasta | pasta:220 marinara:90 cream:35 parmesan:10 olive_oil:6 garlic:3 | pink sauce pasta; rosa sauce pasta; rose pasta; penne in tomato cream sauce | plate
Caprese panini | bread:90 mozzarella:50 tomato:50 pesto:12 olive_oil:4 | mozzarella tomato panini; caprese sandwich pressed | panini
Meat lovers pizza | flour:58 marinara:22 mozzarella:32 pepperoni:12 sausage:14 ham:12 bacon:6 olive_oil:3 water:14 | meat feast pizza; meat lovers | slice
Mushroom pizza | flour:58 marinara:24 mozzarella:32 mushrooms:28 olive_oil:3 water:14 | pizza funghi; pizza with mushrooms | slice
Buffalo chicken pizza | flour:58 mozzarella:32 chicken_breast:32 sriracha:8 blue_cheese:8 butter:3 water:14 | buffalo pizza | slice
Seafood pizza | flour:58 marinara:24 mozzarella:26 shrimp:20 squid:12 mussels:10 olive_oil:3 water:14 | pizza frutti di mare | slice
Neapolitan pizza | flour:160 marinara:80 mozzarella:90 olive_oil:8 basil:2 water:65 | pizza napoletana; neapolitan margherita | pizza
Detroit style pizza | flour:68 marinara:25 mozzarella:45 cheddar:10 oil:5 water:22 | detroit pizza; square pan pizza | slice
Vegan pizza | flour:58 marinara:28 tofu:18 cashews:10 red_pepper:15 mushrooms:15 olives:5 olive_oil:3 water:14 | dairy free pizza | slice
Prosciutto and arugula pizza | flour:58 marinara:22 mozzarella:28 ham:18 arugula:8 olive_oil:3 water:14 | prosciutto rocket pizza; parma ham pizza | slice
Panettone | flour:38 butter:12 sugar:10 egg:14 raisins:14 candied_fruit:6 water:6 | pannetone; italian christmas bread | slice
Pistachio gelato | milk:70 cream:15 sugar:15 pistachio:14 egg_yolk:5 | pistachio ice cream | scoop
Coffee gelato | milk:72 cream:20 sugar:16 espresso:10 egg_yolk:5 | coffee ice cream; coffee gelato | scoop
`);
X('Germany', 'German', EUR, `
Stollen | flour:32 butter:14 sugar:8 raisins:16 almond_paste:8 candied_fruit:6 milk:8 icing_sugar:4 | christstollen; christmas stollen; dresden stollen | slice
Spaetzle | flour:70 egg:45 milk:45 butter:8 | spätzle; german egg noodles; plain spaetzle | portion
`);
X('France', 'French', EUR, `
Almond croissant | croissant:60 almond_paste:20 almonds:6 icing_sugar:4 | croissant aux amandes; croissant with almond | croissant
Beef bourguignon | beef:140 carrots:40 mushrooms:35 onion:35 bacon:12 stock:110 flour:6 butter:6 tomato_paste:8 | boeuf bourguignon; beef burgundy; beef bourguignon | bowl
Mussels in cream sauce | mussels:150 cream:40 onion:20 butter:8 garlic:4 parsley:4 stock:30 | moules a la creme; mussels in white sauce; creamy mussels | bowl
Lobster thermidor | lobster:150 cream:35 butter:12 milk:30 flour:5 swiss:15 mustard:3 egg_yolk:8 | lobster in cream and cheese | portion
Crepe with nutella | flour:28 milk:55 egg:20 butter:4 nutella:28 | nutella crepe; chocolate hazelnut crepe; crepe nutella | crepe
Crepe with nutella and banana | flour:28 milk:55 egg:20 butter:4 nutella:25 banana:50 | nutella banana crepe; banana nutella crepe | crepe
Crepe with lemon and sugar | flour:28 milk:55 egg:20 butter:5 sugar:10 lemon:6 | lemon sugar crepe; crepe au citron | crepe
Opera cake | almonds:14 egg:18 butter:16 sugar:20 dark_choc:14 cream:8 espresso:6 flour:4 | gateau opera; opera gateau | slice
Aioli | garlic:3 egg_yolk:4 olive_oil:21 lemon:2 | garlic mayonnaise; garlic mayo; alioli | serving
`);
X('Spain', 'Spanish', EUR, `
Basque cheesecake | cream_cheese:70 egg:28 sugar:25 cream:32 flour:3 | burnt basque cheesecake; burnt cheesecake; san sebastian cheesecake | slice
Grilled octopus | octopus:140 olive_oil:10 lemon:6 paprika:1 potato:60 | pulpo a la plancha; pulpo a la brasa | plate
`);
X('Poland', 'Polish', EUR, `
Golabki, pork and rice | cabbage_cooked:120 pork_mince:80 rice:50 marinara:80 onion:15 | golabki; polish cabbage rolls; stuffed cabbage rolls polish | plate
`);
X('Denmark', 'Danish', EUR, `
Smorrebrod with herring | rye_bread:55 butter:8 herring_pickled:50 onion:10 dill:1 | smorrebrod; danish open sandwich; herring open sandwich | piece
Smorrebrod with egg and shrimp | rye_bread:55 butter:8 egg_boiled:45 shrimp:35 mayo:12 dill:1 | shrimp open sandwich | piece
`);
X('Türkiye', 'Turkish', AS, `
Turkish pide with minced meat | flour:75 water:34 lamb_mince:60 onion:20 tomato:20 red_pepper:12 olive_oil:5 | kiymali pide; meat pide | piece
Turkish pide with cheese | flour:75 water:34 mozzarella:50 feta:20 egg:15 butter:5 | peynirli pide; kasarli pide; cheese pide | piece
`);
X('Egypt', 'Egyptian', AF, `
Umm ali | puff_pastry:55 milk:140 cream:25 sugar:20 raisins:8 pistachio:5 almonds:5 coconut_meat:5 | om ali; egyptian bread pudding; umali | bowl
`);
X('Japan', 'Japanese', AS, `
Spicy tuna roll | rice_short:140 tuna_raw:50 mayo:9 sriracha:5 laver:3 sesame:2 vinegar:9 | spicy tuna maki; spicy tuna sushi roll | roll
Philadelphia roll | rice_short:140 smoked_salmon:40 cream_cheese:28 cucumber:20 laver:3 vinegar:9 | philly roll; salmon cream cheese roll | roll
Dragon roll | rice_short:140 eel:35 shrimp:25 avocado:35 cucumber:15 laver:3 teriyaki:10 vinegar:9 | dragon maki; eel avocado roll | roll
Rainbow roll | rice_short:140 surimi:25 salmon_raw:22 tuna_raw:22 avocado:30 cucumber:15 laver:3 vinegar:9 | rainbow sushi roll | roll
Spicy salmon roll | rice_short:140 salmon_raw:50 mayo:9 sriracha:5 laver:3 vinegar:9 | spicy salmon maki | roll
Crunchy shrimp roll | rice_short:140 shrimp:45 flour:12 oil:8 avocado:20 mayo:8 laver:3 vinegar:9 | crunchy roll; shrimp crunch roll | roll
Volcano roll | rice_short:140 surimi:35 cream_cheese:18 mayo:16 sriracha:6 avocado:20 laver:3 vinegar:9 | lava roll; baked volcano roll | roll
Tuna mayo onigiri | rice_short:100 tuna:18 mayo:7 laver:1 | tuna mayo rice ball; tuna onigiri | onigiri
Shrimp tempura | shrimp:90 flour:28 egg:10 oil:15 water:18 | ebi tempura; tempura shrimp | portion
Yaki udon | pasta:220 cabbage:50 carrots:25 pork_loin:45 oil:9 soy:14 spring_onion:8 | stir fried udon; yakiudon | plate
Spicy ramen | egg_noodles:180 stock:300 pork_loin:50 egg_boiled:45 sriracha:10 miso:12 spring_onion:8 oil:6 bean_sprouts:20 | spicy miso ramen; hot ramen | bowl
Katsu sando | bread:80 pork_loin:80 breadcrumbs:14 egg:8 oil:12 cabbage:20 bbq:14 | pork katsu sandwich; tonkatsu sandwich; katsu sandwich | sandwich
Natto rice | rice_short:180 natto:45 soy:6 spring_onion:5 mustard:2 | natto rice; natto gohan; natto on rice | bowl
Japanese cheesecake | cream_cheese:28 egg:34 milk:16 sugar:16 butter:7 flour:9 | japanese cotton cheesecake; souffle cheesecake; jiggly cheesecake | slice
Strawberry daifuku | rice_flour:22 sugar:10 sweet_bean_paste:22 strawberries:15 water:16 | ichigo daifuku; strawberry mochi | piece
Daifuku mochi | rice_flour:22 sugar:10 sweet_bean_paste:28 water:16 | daifuku; red bean mochi; mochi with bean paste | piece
Red bean bun | flour:36 sweet_bean_paste:32 milk:14 butter:4 sugar:4 egg:5 | anpan; japanese red bean bread | bun
Seaweed salad | wakame:90 sesame_oil:4 vinegar:7 soy:5 sugar:4 sesame:2 | wakame salad; hiyashi wakame; japanese seaweed salad | bowl
Iced matcha latte | milk:200 water:40 sugar:10 | matcha iced latte; iced matcha; cold matcha latte | glass
`);
X('South Korea', 'Korean', AS, `
Samgyeopsal | pork_belly:120 lettuce:40 garlic:8 kimchi:40 sesame_oil:4 | korean grilled pork belly; korean pork bbq | portion
Beef bulgogi | beef_sirloin:140 soy:12 sugar:7 sesame_oil:5 onion:30 garlic:4 pear:10 | bulgogi beef; korean marinated beef | portion
Jjamppong | egg_noodles:200 stock:280 shrimp:35 squid:35 mussels:25 cabbage:40 onion:25 oil:8 chili_powder:4 | korean spicy seafood noodle soup; jjampong | bowl
Rose tteokbokki | rice_flour:75 water:85 cream:45 sriracha:14 sugar:6 fish_balls:40 onion:20 | rosé tteokbokki; creamy tteokbokki | bowl
Cheese tteokbokki | rice_flour:75 water:85 sriracha:22 sugar:8 mozzarella:35 fish_balls:40 stock:60 | tteokbokki with cheese | bowl
Korean corn cheese | corn:120 mozzarella:40 mayo:16 butter:6 sugar:3 | corn cheese | bowl
Korean corn dog, mozzarella | mozzarella:50 flour:34 breadcrumbs:12 egg:8 oil:14 sugar:5 water:14 | cheese corn dog; korean hot dog | piece
Dalgona coffee | milk:200 espresso:20 sugar:14 | whipped coffee; dalgona latte | glass
`);
X('China', 'Chinese', AS, `
Vegetable dumplings | flour:42 water:20 cabbage:35 mushrooms:20 carrots:15 tofu:20 sesame_oil:4 | veggie dumplings; vegetable gyoza; vegetable potstickers | portion
Chicken dumplings | flour:42 water:20 chicken_mince:55 cabbage:30 sesame_oil:4 ginger:2 | chicken gyoza; chicken potstickers | portion
Shrimp spring rolls | flour:30 shrimp:45 cabbage:30 carrots:12 oil:14 water:10 | prawn spring rolls; fried shrimp spring roll | portion
Garlic butter shrimp | shrimp:140 butter:16 garlic:8 lemon:6 parsley:3 | garlic butter prawns; garlic prawns; garlic shrimp | portion
Singapore noodles | rice_noodles:200 shrimp:40 pork_loin:35 egg:30 cabbage:25 red_pepper:20 oil:12 curry:3 soy:7 | singapore rice noodles; singapore style noodles; singapore mei fun | plate
Honey garlic chicken | chicken_thigh:150 honey:20 soy:12 garlic:6 oil:7 cornstarch:4 | honey garlic chicken thighs | portion
Crab rangoon | flour:26 cream_cheese:36 surimi:22 oil:15 water:9 spring_onion:3 | cream cheese wonton; crab puffs; cheese wontons | portion
`);
X('Thailand', 'Thai', AS, `
Glass noodle salad | glass_noodles:150 shrimp:45 pork_mince:35 tomato:25 onion:15 lime:12 fish_sauce:8 sugar:4 peanuts:6 | yum woon sen; thai glass noodle salad; vermicelli salad | plate
`);
X('Philippines', 'Filipino', AS, `
Dinuguan | pork_shoulder:120 blood_sausage:40 vinegar:20 onion:20 garlic:5 green_chili:4 stock:50 oil:6 | pork blood stew | bowl
Ube cake | flour:22 yam:22 sugar:22 egg:18 milk:10 butter:9 whipped:18 | purple yam cake; ube chiffon cake | slice
Ube ice cream | cream:22 condensed:16 milk:30 yam:22 sugar:4 | purple yam ice cream | scoop
`);
X('Myanmar', 'Burmese', AS, `
Laphet thoke | cabbage:60 tomato:40 peanuts:18 sesame:5 lentils:20 dried_shrimp:5 oil:8 lime:6 spinach_raw:15 | tea leaf salad; burmese tea leaf salad; lahpet thoke | bowl
`);
X('Sri Lanka', 'Sri Lankan', AS, `
Plain hoppers | rice_flour:32 coconut_milk:22 sugar:2 water:28 oil:1 | hoppers; appam; appa; plain hopper | hopper
Egg hopper | rice_flour:32 coconut_milk:22 sugar:2 water:26 egg:50 oil:1 | bittara appa; egg appam | hopper
`);
X('United Arab Emirates', 'Emirati', AS, `
Karak chai | black_tea:130 evaporated:50 sugar:10 cardamom:0.3 | karak tea; chai karak; dubai karak | cup
Dubai chocolate | dark_choc:14 condensed:2 pistachio:12 phyllo:7 butter:3 sugar:4 | pistachio kunafa chocolate; kunafa chocolate bar; dubai chocolate bar | piece
Dubai chocolate strawberries | strawberries:120 dark_choc:28 pistachio:16 phyllo:10 butter:4 | dubai strawberry cup; chocolate strawberries with pistachio | cup
`);
X('Puerto Rico', 'Puerto Rican', NA, `
Pastelillos, beef | flour:38 beef_mince:42 onion:8 olives:4 oil:13 water:12 tomato_paste:3 | pastelillos; pastelillos de carne; puerto rican beef turnovers | piece
Pastelillos, chicken | flour:38 chicken_meat:42 onion:8 oil:13 water:12 tomato_paste:3 | pastelillos de pollo | piece
`);
X('Jamaica', 'Jamaican', NA, `
Hard dough bread | flour:36 water:17 sugar:3 butter:2 | hardo bread; hard dough loaf; jamaican hard dough bread | slice
`);
X('Colombia', 'Colombian', SA, `
Arepa with cheese | masa:58 water:50 mozzarella:45 butter:6 | arepa con queso; arepa de queso; cheese arepa | arepa
`);
X('Brazil', 'Brazilian', SA, `
Picanha steak | picanha_cut:180 salt:1.5 oil:2 | picanha; brazilian picanha; grilled picanha; rump cap | portion
`);
X('Mexico', 'Mexican', NA, `
Mexican rice | rice:200 tomato_paste:12 onion:15 oil:9 stock:20 peas:15 carrots:12 | arroz rojo mexicano; mexican red rice | bowl
Cilantro lime rice | rice:200 coriander:6 lime:10 oil:5 | lime cilantro rice; coriander lime rice; burrito bowl rice | bowl
`);
X('South Africa', 'South African', AF, `
Pap and vleis | cornmeal:60 water:180 beef:120 marinara:60 onion:20 | pap en vleis; pap and meat | plate
`);
X('Ethiopia', 'Ethiopian', AF, `
Injera with beef stew | injera_bread:200 beef:100 onion:50 butter:12 tomato_paste:10 paprika:4 | injera with stew; injera with key wat; injera with sega wat | plate
`);
X('Australia', 'Australian', OC, `
Lamb burger | burger_bun:55 lamb_mince:110 lettuce:15 tomato:25 onion:10 greek_yogurt_full:15 mint:1 | grilled lamb burger | burger
`);
X('United States', 'American', NA, `
Creamy tomato pasta sauce | marinara:120 cream:30 parmesan:8 olive_oil:4 | tomato cream sauce | serving
Spicy chicken sandwich | burger_bun:58 chicken_fried:110 mayo:14 sriracha:8 pickles:15 lettuce:10 | spicy chicken burger; hot chicken sandwich; spicy crispy chicken sandwich | sandwich
Nashville hot chicken sandwich | burger_bun:58 chicken_fried:120 oil:9 sp_cayenne:2 pickles:20 mayo:12 cabbage:15 | nashville hot chicken | sandwich
Mushroom swiss burger | burger_bun:58 beef_patty:110 swiss:28 mushrooms:40 mayo:8 onion:10 | swiss mushroom burger | burger
Smash burger | burger_bun:55 beef_patty:115 cheddar:28 pickles:12 onion:12 mayo:10 ketchup:6 | smashed burger; double smash burger | burger
Lemon pepper wings | wing:150 butter:12 lemon:8 sp_pepper:2 | lemon pepper chicken wings | portion
Garlic parmesan wings | wing:150 butter:12 parmesan:12 garlic:6 | garlic parm wings; parmesan garlic wings | portion
Honey garlic wings | wing:150 honey:18 soy:8 garlic:5 butter:5 | honey garlic chicken wings | portion
Mango habanero wings | wing:150 mango:20 honey:10 chili:4 butter:5 | mango habanero chicken wings | portion
Loaded fries | fries:160 cheddar:35 bacon:18 sour_cream:22 spring_onion:6 | loaded french fries; cheese and bacon fries; dirty fries | portion
Curly fries | fries:130 paprika:1 salt:0.5 | seasoned curly fries; twister fries | portion
Filet mignon | filet:170 butter:8 | beef tenderloin steak; fillet steak; tenderloin steak | steak
Zucchini bread with walnuts | flour:20 zucchini:18 sugar:14 oil:9 egg:9 walnuts:8 | courgette bread with walnuts | slice
Cookies and cream ice cream | ice_cream:80 oreo:14 | oreo ice cream; cookies n cream ice cream | scoop
Cookie dough ice cream | ice_cream:78 cookie_dough:18 | chocolate chip cookie dough ice cream | scoop
Mango ice cream | ice_cream:60 mango:30 sugar:3 | mango gelato | scoop
Salted caramel ice cream | ice_cream:82 caramel:15 salt:0.2 | caramel ice cream; dulce de leche ice cream | scoop
Peanut butter ice cream | ice_cream:80 peanut_butter:14 | peanut butter cup ice cream | scoop
Coconut ice cream | coconut_milk:55 cream:12 sugar:15 coconut_meat:10 | coconut gelato | scoop
Birthday cake ice cream | ice_cream:80 sponge:14 icing_sugar:3 | cake batter ice cream | scoop
Blueberry cheesecake | cheesecake:100 blueberries:30 sugar:5 | cheesecake with blueberries; blueberry topped cheesecake | slice
Oreo cheesecake | cheesecake:100 oreo:18 whipped:8 | cookies and cream cheesecake | slice
Caramel cheesecake | cheesecake:105 caramel:18 | salted caramel cheesecake | slice
Mango cheesecake | cheesecake:100 mango:35 sugar:3 | cheesecake with mango | slice
Matcha cheesecake | cream_cheese:55 cream:22 sugar:18 egg:12 shortbread:18 | green tea cheesecake | slice
Oreo milkshake | ice_cream:140 milk:150 oreo:30 | cookies and cream milkshake; oreo shake; cookies and cream shake | glass
Banana milkshake | ice_cream:110 milk:160 banana:80 | banana shake | glass
Caramel milkshake | ice_cream:140 milk:150 caramel:25 | salted caramel milkshake; caramel shake | glass
Peanut butter milkshake | ice_cream:140 milk:150 peanut_butter:28 | peanut butter shake | glass
Peach iced tea | black_tea:260 peach:35 sugar:18 | iced peach tea; peach ice tea | glass
Strawberry lemonade | lemon:25 strawberries:50 sugar:24 water:210 | pink strawberry lemonade | glass
Vanilla latte | espresso:40 milk:210 flavor_syrup:20 | vanilla caffe latte; french vanilla latte | cup
Caramel latte | espresso:40 milk:210 caramel:20 | caramel caffe latte | cup
Hazelnut latte | espresso:40 milk:210 flavor_syrup:20 | hazelnut coffee latte | cup
Iced vanilla latte | espresso:40 milk:170 flavor_syrup:20 water:60 | iced french vanilla latte | glass
Iced caramel latte | espresso:40 milk:170 caramel:20 water:60 | iced caramel coffee | glass
Oat milk latte | espresso:40 oat_milk:220 | oat latte; latte with oat milk | cup
Almond milk latte | espresso:40 almond_milk:220 | almond latte; latte with almond milk | cup
Soy latte | espresso:40 soy_milk:220 | soy milk latte; latte with soy milk | cup
Iced oat milk latte | espresso:40 oat_milk:180 water:60 | iced oat latte; iced shaken oat latte | glass
Caramel macchiato | espresso:40 milk:210 flavor_syrup:14 caramel:12 | iced caramel macchiato | cup
White chocolate mocha | espresso:40 milk:210 white_choc:24 whipped:12 | white mocha; white chocolate latte | cup
Pumpkin spice latte | espresso:40 milk:200 pumpkin:15 sugar:20 whipped:14 cinnamon:0.5 | psl; pumpkin latte | cup
Cortado | espresso:45 milk:55 | gibraltar coffee; piccolo latte | cup
Iced americano | espresso:50 water:220 | iced long black | glass
Cold brew with milk | coffee:240 milk:40 | cold brew coffee with milk | glass
Vanilla sweet cream cold brew | coffee:240 cream:15 milk:20 flavor_syrup:16 | sweet cream cold brew | glass
`);
X('Taiwan', 'Taiwanese', AS, `
Brown sugar bubble tea | milk:220 tapioca:30 brown_sugar:28 | brown sugar boba; brown sugar milk tea; tiger sugar milk tea | glass
Taro bubble tea | black_tea:120 milk:90 taro:45 tapioca:30 sugar:18 | taro milk tea; taro boba | glass
Matcha bubble tea | green_tea:120 milk:120 tapioca:30 sugar:20 | matcha milk tea; matcha boba | glass
Mango bubble tea | green_tea:180 mango:60 tapioca:30 sugar:18 | mango boba; mango fruit tea with boba | glass
Strawberry bubble tea | milk:150 strawberries:70 tapioca:30 sugar:20 | strawberry boba; strawberry milk tea | glass
Thai bubble tea | black_tea:180 condensed:30 tapioca:30 sugar:8 | thai milk tea with boba; thai boba | glass
Honeydew bubble tea | green_tea:120 milk:80 cantaloupe:60 tapioca:30 sugar:16 | melon bubble tea; honeydew milk tea | glass
Lychee bubble tea | green_tea:190 lychee:50 tapioca:30 sugar:16 | lychee boba tea | glass
Milk tea without pearls | black_tea:220 milk:70 sugar:20 | milk tea; classic milk tea; taiwanese milk tea | glass
`);

X('United Kingdom', 'British', EUR, `
Fish finger sandwich | bread:80 cod:75 breadcrumbs:14 oil:9 mayo:14 lettuce:12 | fish finger butty; fish stick sandwich | sandwich
Caramelised onion tart | puff_pastry:55 onion:80 cream:25 egg:20 cheddar:10 butter:6 | onion tart; red onion tart | slice
`);
X('France', 'French', EUR, `
Duck confit | duck:170 salt:2 garlic:3 | confit de canard; duck leg confit; confit duck | portion
`);
X('Italy', 'Italian', EUR, `
Porchetta | pork_roast:120 pork_belly:35 garlic:4 rosemary:1 sp_fennel:1 olive_oil:4 | italian roast pork; porchetta di ariccia | portion
`);
X('China', 'Chinese', AS, `
Zha jiang mian | egg_noodles:220 pork_mince:70 miso:22 sugar:4 cucumber:40 oil:10 spring_onion:8 | zhajiangmian; fried sauce noodles; beijing noodles | bowl
Char siu bao | flour:42 pork_shoulder:30 water:20 sugar:7 hoisin:9 oil:3 | bbq pork bun; barbecue pork bun; char siu bun | bun
Salt and pepper squid | squid:150 garlic:6 green_chili:5 spring_onion:8 sp_pepper:1 salt:1.5 | salt and pepper calamari; salt pepper squid | portion
Stinky tofu | tofu_fried:130 cabbage:40 soy:8 sriracha:8 garlic:3 | chou doufu; fried stinky tofu | portion
Sweet chilli sauce | sugar:14 vinegar:6 water:9 chili:3 garlic:1 cornstarch:1 | sweet chili sauce; thai sweet chilli sauce | serving
`);
X('Japan', 'Japanese', AS, `
Tonjiru | pork_belly:30 daikon:50 carrots:25 potato:40 miso:16 tofu:30 stock:220 spring_onion:5 | butajiru; pork miso soup | bowl
Kushikatsu | pork_loin:60 breadcrumbs:20 egg:10 flour:10 oil:16 onion:20 worcestershire:10 | kushiage; japanese fried skewers | portion
Hiyashi chuka | egg_noodles:220 ham:35 egg:35 cucumber:45 tomato:35 soy:15 vinegar:12 sugar:7 sesame_oil:6 | cold ramen; japanese cold noodle salad | bowl
Oshiruko | sweet_bean_paste:110 water:110 rice_flour:22 | zenzai; sweet red bean soup; red bean soup with mochi | bowl
`);
X('South Korea', 'Korean', AS, `
Jokbal | pork_hock:160 soy:10 garlic:4 ginger:3 sugar:4 lettuce:20 | korean pig trotters; korean braised pork feet | portion
Yangnyeom chicken | chicken_thigh:140 flour:18 oil:16 sriracha:14 honey:14 garlic:5 ketchup:10 sesame:2 | korean sweet and spicy fried chicken; yangnyeom fried chicken; korean glazed chicken | portion
Kongguksu | pasta:210 soy_milk:300 cucumber:30 sesame:4 salt:1.5 | korean cold soy milk noodles; soy milk noodle soup | bowl
`);
X('Thailand', 'Thai', AS, `
Som tum with peanuts | papaya_green:130 tomato:30 green_beans:20 peanuts:12 lime:12 fish_sauce:8 sugar:6 green_chili:3 dried_shrimp:3 | som tum; som tam thai; papaya salad thai | plate
`);
X('Vietnam', 'Vietnamese', AS, `
Cha gio | flour:26 pork_mince:40 glass_noodles:25 carrots:12 mushrooms:10 oil:14 egg:6 water:8 | vietnamese fried spring rolls; nem ran; crispy vietnamese rolls | portion
Bo kho | beef:120 carrots:70 stock:180 lemongrass:5 tomato_paste:12 oil:6 onion:20 fish_sauce:6 | vietnamese beef stew | bowl
`);
X('Indonesia', 'Indonesian', AS, `
Sate ayam | chicken_thigh:120 peanut_sauce:50 soy:8 sugar:5 | chicken satay indonesian; ayam satay; satay ayam | portion
`);
X('Philippines', 'Filipino', AS, `
Crispy pata | pork_hock:180 oil:12 garlic:4 soy:8 vinegar:8 | crispy pork leg; crispy pork knuckle | portion
Pancit Malabon | rice_noodles:230 shrimp:50 squid:30 egg_boiled:30 oil:10 garlic:4 fish_sauce:6 stock:50 | malabon noodles | plate
Tocino | pork_shoulder:110 sugar:12 soy:4 garlic:3 oil:6 | pork tocino; filipino sweet cured pork | portion
Buko pandan | coconut_meat:60 cream:35 condensed:30 gelatine:2 water:60 tapioca:6 | buko pandan salad; young coconut dessert | bowl
`);
X('India', 'Indian', AS, `
Fish moilee | fish:130 coconut_milk:110 onion:30 tomato:25 oil:8 green_chili:3 ginger:4 curry_leaves:0.5 | fish molee; meen moilee; kerala fish stew | bowl
Akki roti | rice_flour:55 onion:20 carrots:12 coconut_meat:8 oil:7 water:42 green_chili:2 | karnataka rice roti; akki rotti | piece
`);
X('Bangladesh', 'Bangladeshi', AS, `
Hilsa curry | herring:130 mustard:10 oil:14 onion:20 green_chili:4 water:90 turmeric:1 | ilish curry; shorshe ilish; ilish macher jhol | bowl
`);
X('Iran', 'Iranian', AS, `
Shirazi salad | cucumber:80 tomato:80 onion:25 lime:8 olive_oil:6 mint:1 | salad shirazi; persian cucumber salad | bowl
`);
X('Azerbaijan', 'Azerbaijani', AS, `
Shah plov | rice:200 lamb:90 butter:16 apricot_dried:18 raisins:14 onion:20 lavash_bread:30 | azerbaijani plov; azerbaijan plov; crown plov | plate
`);
X('Lebanon', 'Lebanese', AS, `
Sfiha | flour:38 lamb_mince:32 water:18 onion:12 tomato:12 olive_oil:4 pine_nuts:2 | sfeeha; lebanese meat pies; lahm bi ajin baalbek | piece
`);
X('Ethiopia', 'Ethiopian', AF, `
Zilzil tibs | flank:140 onion:40 butter:14 green_pepper:20 rosemary:1 garlic:4 | zilzil; ethiopian beef strips | portion
`);
X('Algeria', 'Algerian', AF, `
Bouzellouf | lamb_shoulder:140 chickpeas:40 onion:25 vinegar:8 garlic:5 oil:6 paprika:2 stock:80 | bouzelouf; algerian lamb head stew | bowl
`);
X('United States', 'American', NA, `
Chopped cheese | roll:75 beef_mince:100 cheddar:30 onion:25 lettuce:15 tomato:25 mayo:14 ketchup:10 | chopped cheese sandwich; new york chopped cheese | sandwich
Pastrami sandwich | rye_bread:75 pastrami:100 mustard:10 pickles:20 | pastrami on rye bread; hot pastrami sandwich | sandwich
Chicago-style hot dog | hot_dog_bun:48 frankfurter:55 tomato:25 pickles:25 onion:12 mustard:8 green_chili:4 | chicago hot dog; chicago dog | hot dog
Fruit agua fresca | watermelon:120 water:140 sugar:12 lime:5 | agua fresca; watermelon agua fresca; agua de sandia | glass
`);
X('Canada', 'Canadian', NA, `
Beavertail pastry | flour:50 water:18 sugar:12 butter:6 oil:16 egg:8 cinnamon:1 | beavertail; beaver tail; fried dough pastry | piece
`);
X('Ecuador', 'Ecuadorian', SA, `
Fritada | pork_shoulder:140 onion:20 garlic:4 oil:6 hominy:80 plantain_fried:50 | fritada ecuatoriana; ecuadorian fried pork | plate
`);

X('India', 'Indian', AS, `
Makki di roti | cornmeal:50 water:36 ghee:5 | makki roti; makki ki roti; maize roti; corn roti | roti
`);
X('France', 'French', EUR, `
Macaron | almonds:5 icing_sugar:7 egg_white:4 butter:3 sugar:2 | french macaron; macarons; raspberry macaron; pistachio macaron | macaron
`);
X('South Korea', 'Korean', AS, `
Mandu with pork and tofu | flour:42 water:20 pork_mince:35 tofu:25 cabbage:20 glass_noodles:10 sesame_oil:4 | mandu; korean dumplings | portion
`);
X('United States', 'American', NA, `
Mint chocolate chip ice cream | ice_cream:82 dark_choc:10 | mint choc chip ice cream; mint chip ice cream | scoop
`);

console.log(`everyday dishes left to real measured records: ${preferred.length}`);
if (process.env.SHOW_PREFERRED) console.log(preferred.join('\n'));
// ---- write out ----
// ---- The places with the fewest dishes, January 2027: dishes people there cook, built from weighed ingredients. ----
X('Greenland', 'Greenlandic', TE, `
Greenlandic reindeer stew (shown with beef) | beef:150 potato:100 carrots:40 onion:30 cream:20 water:100 | tuttu; caribou stew greenland | bowl
Kalaallit kaagiat | flour:50 milk:25 butter:12 sugar:10 raisins:12 | greenlandic raisin cake; kalaallit kaagi | slice
Roast Greenland lamb with potatoes | lamb_leg:150 potato_roast:180 gravy:50 | south greenland lamb | plate
Snow crab with butter and bread (Greenland) | crab:150 butter:12 bread:50 lemon:10 | greenland snow crab | plate
Arctic char with potatoes (shown with trout) | trout:150 potato:160 butter:10 dill:2 | eqaluk; greenland arctic char | plate
Panertut | fish_dried:40 | greenland dried fish; dried halibut; dried cod | portion
Rhubarb compote (Greenland) | rhubarb:120 sugar:20 water:20 | south greenland rhubarb | bowl
`);
X('Nauru', 'Nauruan', OC, `
Coconut-crusted fish (Nauru) | fish:150 coconut_meat:25 egg:15 flour:10 oil:12 | nauru coconut crusted fish | portion
Corned beef and rice (Nauru) | corned_beef:90 rice:220 onion:20 oil:5 | nauru tinned beef rice | plate
Grilled tuna with lime (Nauru) | tuna_steak:170 lime:10 oil:5 | nauru grilled tuna | portion
Raw tuna with soy and lime (Nauru) | tuna_raw:120 soy:10 lime:10 onion:10 | nauru sashimi | portion
Chicken chow mein (Nauru) | chow_mein_noodles:40 chicken_meat:80 cabbage:60 carrots:30 soy:10 oil:8 | nauru chinese noodles | plate
Bananas in coconut cream (Nauru) | banana:150 coconut_milk:50 sugar:5 | nauru banana dessert | bowl
Roast pork with breadfruit (Nauru) | pork_roast:120 breadfruit_cooked:180 | nauru pork breadfruit | plate
`);
X('Bermuda', 'Bermudian', TE, `
Pan-fried rockfish (Bermuda) | fish:170 flour:10 butter:12 lemon:10 | bermuda rockfish; grouper bermuda | portion
Bermuda onion pie | pie_crust:45 onion:110 egg:35 milk:40 cheddar:15 | onion tart bermuda | slice
Bermuda sweet potato pudding | sweet_potato:140 sugar:20 butter:12 egg:15 milk:20 | guy fawkes sweet potato pudding | slice
Fish cake on a hot cross bun (Bermuda) | salt_cod:40 potato:60 oil:8 roll:60 raisins:8 mayo:10 | bermuda easter fishcake bun | sandwich
Bermuda baked macaroni and cheese | pasta:150 cheddar:45 milk:50 egg:20 butter:5 | bermudian mac and cheese | portion
Red bean soup (Bermuda) | kidney:120 chorizo:30 potato:50 cabbage:40 onion:20 water:200 | portuguese red bean soup bermuda | bowl
Grilled spiny lobster (Bermuda) | lobster:160 butter:15 lemon:10 | bermuda lobster | portion
`);
X('Macau', 'Macanese', TE, `
Lacassá | rice_noodles:150 shrimp:60 garlic:3 oil:6 stock:250 | lacassa; macanese vermicelli soup | bowl
Porco balichão tamarindo | pork_shoulder:110 tamarind:12 sugar:8 dried_shrimp:5 rice:150 | pork with tamarind and shrimp paste; macanese tamarind pork | plate
Bafassá | pork_roast:140 turmeric:2 onion:30 vinegar:8 oil:6 | bafassa; macanese turmeric pork | portion
Arroz gordo | rice:220 chicken_meat:60 chorizo:35 egg_boiled:25 tomato:40 olives:10 raisins:8 | macanese fat rice | plate
Bebinca de leite | milk:110 coconut_milk:40 egg_yolk:18 sugar:22 cornstarch:8 | macanese milk custard | portion
Macanese feijoada | kidney:130 pork_shoulder:70 chorizo:30 cabbage:50 tomato:30 water:80 | feijoada macau | bowl
Water crab congee (Macau) | rice:110 crab:80 ginger:3 water:280 | macau crab congee; sui hai juk | bowl
Steamed milk pudding (Macau) | milk:150 egg_white:35 sugar:15 | double skin milk macau; leite pudding | bowl
`);
X('Monaco', 'Monégasque', EUR, `
Petits farcis | zucchini:80 tomato:80 veal:50 beef_mince:30 breadcrumbs:10 egg:10 olive_oil:8 | stuffed vegetables riviera | plate
Fried courgette flowers (Monaco) | squash_flowers:50 flour:25 egg:15 water:25 oil:12 | beignets de fleurs de courgette | serving (4)
Soupe au pistou (Monaco) | pinto:60 zucchini:50 green_beans:40 potato:40 tomato:40 pasta:40 pesto:15 water:200 | pistou soup | bowl
Daube with gnocchi (Monaco) | pot_roast:130 gnocchi:150 carrots:30 tomato:40 onion:20 olive_oil:6 | daube nicoise sans vin | plate
Tapenade on toast (Monaco) | olives:30 capers:4 olive_oil:5 baguette:40 | tapenade toast | serving
Lemon tart (Menton style) | pie_crust:40 lemon:25 sugar:30 egg:25 butter:15 | tarte au citron riviera | slice
`);
X('Vanuatu', 'Ni-Vanuatu', OC, `
Bunia | taro:120 yam:80 sweet_potato:60 chicken_thigh:80 pork_shoulder:50 coconut_milk:50 | vanuatu earth oven feast | plate
Naura in coconut milk | shrimp:140 coconut_milk:70 garlic:3 onion:15 | vanuatu freshwater prawns | portion
Fish lap lap | yam:180 fish:80 coconut_milk:50 spinach:40 | laplap fish | portion
Roasted breadfruit with coconut (Vanuatu) | breadfruit_cooked:200 coconut_milk:40 | vanuatu roast breadfruit | portion
Yam in coconut cream (Vanuatu) | yam:200 coconut_milk:50 | vanuatu yam coconut | portion
Pumpkin and coconut soup (Vanuatu) | pumpkin:200 coconut_milk:50 onion:20 water:120 | vanuatu pumpkin soup | bowl
Chicken in coconut milk (Vanuatu) | chicken_thigh:150 coconut_milk:70 onion:20 garlic:3 rice:150 | vanuatu coconut chicken | plate
`);
X('Brunei', 'Bruneian', AS, `
Soto (Brunei) | rice_noodles:140 beef:60 bean_sprouts:30 spring_onion:5 oil:5 stock:280 | soto brunei; brunei noodle soup | bowl
Wajid Temburong | sticky_rice:70 brown_sugar:18 coconut_milk:20 | wajid; brunei sweet rice in leaves | piece
Kuih celurut | rice_flour:30 coconut_milk:35 brown_sugar:12 water:30 | selurut; celorot; brunei rice cones | serving (2)
Roti John (Brunei) | baguette:90 egg:60 beef_mince:60 onion:20 mayo:12 oil:10 | brunei roti john | sandwich
Kangkung belacan (Brunei) | spinach:180 chili:5 dried_shrimp:5 garlic:4 oil:10 | water spinach with shrimp paste (shown with spinach) | portion
Mee goreng (Brunei) | egg_noodles:220 shrimp:40 egg:30 cabbage:40 soy:12 chili:4 oil:12 | brunei fried noodles | plate
Bubur ayam (Brunei) | rice:120 chicken_meat:60 ginger:3 spring_onion:5 stock:280 | brunei chicken porridge | bowl
`);
X('Cook Islands', 'Cook Islander', TE, `
Umukai plate | pork_shoulder:90 chicken_thigh:70 taro:120 spinach:70 coconut_milk:40 | umu kai; cook islands earth oven | plate
Taro in coconut cream (Cook Islands) | taro:200 coconut_milk:50 | rarotonga taro | portion
Kumara in coconut (Cook Islands) | sweet_potato:200 coconut_milk:45 | rarotonga sweet potato | portion
Fried kuru | breadfruit_cooked:120 oil:14 salt:1 | fried breadfruit cook islands | portion
Fish burger (Rarotonga) | burger_bun:65 fish:110 flour:8 oil:8 lettuce:15 mayo:14 | rarotonga mahi mahi burger | burger
Coconut bun (Cook Islands) | flour:50 coconut_milk:30 sugar:10 butter:4 | rarotonga coconut buns | bun
Pawpaw with lime (Cook Islands) | papaya:200 lime:10 | rarotonga papaya | bowl
`);
X('Dominica', 'Dominican (Dominica)', NA, `
Sancoche (Dominica) | salt_cod:60 taro:100 green_plantain:80 coconut_milk:60 onion:15 water:120 | dominica saltfish in coconut | bowl
Pelau (Dominica) | rice:200 chicken_thigh:90 cowpeas:50 sugar:4 oil:6 carrots:20 | dominican pelau | plate
Kalinago cassava bread | cassava:130 coconut_meat:20 | kassav; dominica cassava bread | piece
River crayfish in garlic butter (Dominica) | shrimp:150 butter:14 garlic:5 lime:8 | ecrivisse dominica | portion
Curried goat with rice (Dominica) | goat:130 curry:4 onion:20 oil:6 rice:180 | dominica goat curry | plate
Paime (Dominica) | cornmeal:35 pumpkin:50 coconut_meat:20 sugar:12 water:30 | payme; cornmeal in banana leaf | piece
`);
X('Guam', 'Chamorro', TE, `
Tinaktak | beef_mince:110 coconut_milk:70 green_beans:60 tomato:40 onion:15 | tinaktak chamorro beef in coconut | portion
Chalakiles | rice:110 chicken_meat:70 onion:20 tomato_paste:5 oil:6 water:250 | chamorro toasted rice chicken soup | bowl
Gollai hågun suni | spinach:160 coconut_milk:70 onion:15 lemon:8 turmeric:1 | taro leaves in coconut guam | portion
Beef kelaguen | beef_sirloin:120 lemon:20 onion:20 coconut_meat:15 chili:3 | kelaguen katne | portion
Escabeche (Chamorro) | fish:130 eggplant:50 cabbage:40 green_pepper:20 vinegar:15 oil:10 turmeric:1 | eskabeche guam | plate
Latiya | sponge:60 evaporated:60 egg_yolk:10 sugar:12 cornstarch:5 cinnamon:1 | chamorro custard cake | slice
Potu | rice_flour:35 coconut_milk:20 sugar:10 water:30 | chamorro steamed rice cake | serving (2)
Champulado | sticky_rice:130 cocoa_powder:8 sugar:15 milk:60 water:40 | chamorro chocolate rice | bowl
`);
X('Luxembourg', 'Luxembourgish', EUR, `
Stäerzelen | buckwheat_flour:60 water:110 bacon:20 cream:25 butter:5 | sterzelen; buckwheat dumplings luxembourg | portion
Ierzenzopp | split_peas:200 potato:50 leeks:20 carrots:20 sausage:30 water:120 | luxembourg pea soup | bowl
Träipen with potatoes and apple sauce | blood_sausage:100 potato:180 apple:70 butter:6 | traipen; luxembourg black pudding | plate
Feierstengszalot | beef:120 egg_boiled:30 pickles:20 onion:15 oil:10 mustard:5 vinegar:6 | luxembourg cold beef salad | portion
Gromperenzopp | potato:160 leeks:30 carrots:20 cream:15 water:180 | luxembourg potato soup | bowl
Verwurelter | flour:40 egg:12 milk:10 butter:8 sugar:8 oil:8 | luxembourg carnival doughnuts | serving (2)
Äppelklatzen | pie_crust:60 apple:120 sugar:8 cinnamon:1 | luxembourg baked apple dumpling | piece
Grillwurscht in a roll (Luxembourg) | sausage:100 roll:55 mustard:10 | letzebuerger grillwurscht; mettwurscht roll | sandwich
Boxemännchen | flour:50 milk:22 butter:10 sugar:7 egg:8 raisins:3 | luxembourg st nicholas brioche man | piece
`);
X('Marshall Islands', 'Marshallese', OC, `
Raw tuna with lime and soy (Marshallese) | tuna_raw:120 lime:12 soy:10 onion:10 | marshallese sashimi | portion
Jaibo | flour:60 water:180 coconut_milk:40 sugar:10 | marshallese flour dumplings in coconut | bowl
Pumpkin in coconut milk (Marshallese) | pumpkin:200 coconut_milk:60 | marshall islands pumpkin | bowl
Giant clam with coconut (shown with clams) | clams:120 coconut_milk:50 lime:8 | marshallese clam | portion
Barbecue chicken with rice (Marshallese) | chicken_leg:160 soy:12 sugar:6 rice:200 | majuro bbq chicken | plate
Roast breadfruit (Marshallese) | breadfruit_cooked:220 | kwanjin; marshallese roasted breadfruit | portion
Corned beef and rice (Marshallese) | corned_beef:90 rice:220 onion:20 | marshall islands tinned beef | plate
`);
X('Martinique', 'Martinican', TE, `
Ti-nain morue | green_plantain:180 salt_cod:80 cucumber:60 avocado:50 oil:10 onion:15 | ti nain lan mori; green banana and cod | plate
Trempage | bread:120 salt_cod:80 tomato:60 avocado:50 banana:60 oil:10 chili:2 | trempage martinique | plate
Poulet boucané with sauce chien | chicken_leg:190 oil:10 lime:10 onion:15 parsley:4 garlic:3 chili:2 | smoked chicken martinique | portion
Fricassée de chatrou | octopus:150 tomato:60 onion:25 oil:10 lime:8 rice:180 | martinique octopus stew | plate
Gratin de bananes jaunes | plantain:180 milk:60 swiss:25 butter:8 flour:5 | yellow plantain gratin | portion
Soupe z'habitants | pumpkin:70 taro:60 cabbage:50 carrots:30 green_beans:30 leeks:20 water:220 | soupe zabitan; martinique vegetable soup | bowl
Dombrés with prawns | flour:60 water:40 shrimp:90 tomato:40 onion:20 oil:8 | dombres aux crevettes; ouassous dombre | plate
Mont-blanc coco | sponge:60 milk:40 condensed:15 coconut_meat:12 cornstarch:4 | martinique coconut cake | slice
`);
X('Saint Lucia', 'Saint Lucian', NA, `
Roasted breadfruit with saltfish (Saint Lucia) | breadfruit_cooked:200 salt_cod:70 onion:20 red_pepper:20 oil:10 | lucian breadfruit saltfish | plate
Tablette | coconut_meat:25 sugar:25 | tablet; coconut sugar cake saint lucia | piece
Paime (Saint Lucia) | cornmeal:35 pumpkin:50 coconut_meat:20 sugar:12 water:30 | penmi; lucian cornmeal parcels | piece
Stew chicken with macaroni pie (Saint Lucia) | chicken_thigh:130 gravy:30 pasta:120 cheddar:30 milk:30 egg:15 | lucian stew chicken | plate
Pumpkin soup (Saint Lucia) | pumpkin:200 coconut_milk:30 onion:20 carrots:20 water:130 | lucian pumpkin soup | bowl
Cassava bread (Saint Lucia) | cassava:130 coconut_meat:20 sugar:8 | lucian cassava bread; farine bread | piece
Creole fish with rice (Saint Lucia) | fish:150 tomato:60 onion:20 green_pepper:20 oil:10 rice:180 | lucian creole fish | plate
`);
X('San Marino', 'Sammarinese', EUR, `
Fagioli con le cotiche | pinto:180 pork_hock:60 tomato:40 onion:15 olive_oil:6 water:80 | san marino beans with pork rind | bowl
Passatelli in brodo | breadcrumbs:35 parmesan:25 egg:40 stock:250 | passatelli san marino | bowl
Roast rabbit with fennel (San Marino) | rabbit:160 olive_oil:10 garlic:4 sp_fennel:1 potato_roast:120 | coniglio al finocchio; coniglio in porchetta | plate
Verretta | dark_choc:25 hazelnut:15 shortbread:20 | san marino hazelnut praline wafer cake | slice
Ciambella (San Marino) | flour:35 sugar:15 egg:15 butter:12 milk:10 | ciambella romagnola; ciambellone | slice
Polenta with sausage ragù (San Marino) | cornmeal:60 water:200 italian_sausage:80 tomato_canned:80 olive_oil:5 | polenta e salsiccia | plate
Tagliatelle al ragù (San Marino) | pasta:200 beef_mince:60 pork_mince:25 tomato_canned:80 carrots:10 parmesan:8 | tagliatelle ragu sammarinese | plate
`);
X('Federated States of Micronesia', 'Micronesian', OC, `
Kon | breadfruit_cooked:220 coconut_milk:30 | chuuk pounded breadfruit; kkon | portion
Raw tuna with lime and soy (Micronesia) | tuna_raw:120 lime:12 soy:10 chili:2 | micronesian sashimi | portion
Crab in coconut milk (Kosrae) | crab:150 coconut_milk:60 onion:15 | kosrae mangrove crab | portion
Yam in coconut milk (Pohnpei) | yam:200 coconut_milk:50 | pohnpei yam | portion
Grilled reef fish with taro (Yap) | fish:150 taro:180 lime:8 | yap fish and taro | plate
Barbecue chicken with rice (Micronesia) | chicken_leg:160 soy:12 sugar:6 rice:200 | chuuk bbq chicken | plate
Banana fritters (Micronesia) | banana:80 flour:25 sugar:6 water:15 oil:8 | micronesian fried banana | serving (3)
Corned beef with cabbage and rice (Micronesia) | corned_beef:80 cabbage:80 onion:15 rice:200 | fsm corned beef cabbage | plate
`);
X('Lebanon', 'Lebanese', AS, `
Kibbeh nayyeh | beef_mince_raw:90 bulgur:40 onion:12 mint:3 olive_oil:10 | kibbeh nayeh; kibbe naye; raw kibbeh; kibbeh nayye | portion
`);

const LATER = new Set(NEW.slice(LATER_FROM).map((r) => r.name));
// Sauces for seafood boils, counted apart from the seafood. Measured by the spoon, like the spice pastes.
for (const [name, aliases, spec] of [
  ['Garlic butter sauce', ['garlic butter', 'garlic butter dip', 'lemon garlic butter sauce'], 'butter:80 garlic:12 lemon:5 parsley:3'],
  ['Cajun butter sauce', ['cajun butter', 'cajun garlic butter', 'seafood boil sauce', 'boil sauce'], 'butter:78 garlic:10 lemon:4 sp_paprika:3 sp_garlic:1.5 sp_onion:1.5 sp_cayenne:1 sp_oregano:1'],
  ['Spicy garlic butter sauce', ['spicy garlic sauce', 'spicy garlic butter', 'hot garlic butter sauce'], 'butter:74 garlic:14 chili:6 lemon:4 sp_cayenne:2'],
  ['Garlic chilli oil sauce', ['garlic oil sauce', 'spicy garlic oil', 'seafood boil oil sauce'], 'olive_oil:78 garlic:14 chili:6 sp_paprika:2'],
]) {
  const ingredients = spec.split(' ').map((t) => { const [k, g] = t.split(':'); if (!K[k]) throw new Error(`${name}: unknown key ${k}`); return [K[k], Number(g)]; });
  NEW.push({ name, cuisine: 'Spice blend', aliases, yield: 100, ingredients, portions: PASTE_PORTIONS });
}
RECIPES.push(...NEW);
const total = Object.keys(coverage).length;
const out = Object.fromEntries(Object.entries(coverage).map(([c, v]) => [c, { demonym: v.demonym, region: v.region, dishes: [...new Set(v.dishes)] }]));
writeFileSync(new URL('../src/data/countryDishes.ts', import.meta.url), `// Generated by scripts/recipes-countries.mjs: every country and territory with its dishes.\nexport const COUNTRY_DISHES: Record<string, { demonym: string; region: string; dishes: string[] }> = ${JSON.stringify(out)};\n`);
console.error(`recipes-countries: ${NEW.length} new dishes, ${total} countries/territories/lists; ${missingRefs.length} references not found${missingRefs.length ? `: ${missingRefs.join('; ')}` : ''}`);

export { RECIPES, K, LATER, coverage };
