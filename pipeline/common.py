"""
Shared rules for the Nutivili food pipeline: text normalising, regions and cuisines,
the alcohol filter, food forms and the 2-word visual tag.

Used by etl_worldwide.py (import), colab_global_images.py (pictures) and main.py (search),
so search, tagging and pictures always agree.
"""
from __future__ import annotations

import re
import unicodedata

REGIONS = ('Africa', 'Asia', 'Europe', 'North America', 'Latin America', 'Middle East', 'Oceania', 'Global')
MEALS = ('breakfast', 'lunch', 'dinner', 'starter', 'snack', 'dessert', 'drink', 'any')
FORMS = ('raw_ingredient', 'single_cooked', 'regional_dish', 'mixed_dish', 'restaurant', 'packaged', 'drink')


# Letters of the world's other alphabets (Greek to Korean). Keep in step with searchKey in api/_lib/foodDb.ts.
OTHER_ALPHABETS = '\u0370-\u1dff\u3005-\u3007\u3021-\u3029\u3031-\u3035\u3040-\u30fa\u30fc-\u9fff\ua000-\ua71f\ua800-\ud7ff\uf900-\ufaff'


def normalize(text: str | None) -> str:
    """Lower-case, accents removed, '&' as 'and', punctuation as spaces. Used for search_name and queries."""
    if not text:
        return ''
    t = re.sub('[\u0300-\u036f]', '', unicodedata.normalize('NFKD', str(text)))
    t = unicodedata.normalize('NFC', t).lower()
    t = t.replace('&', ' and ').replace("'", '')
    t = re.sub(f'[^a-z0-9%.{OTHER_ALPHABETS}]+', ' ', t)
    t = re.sub(r'(?<![0-9])\.|\.(?![0-9])', ' ', t)  # keep decimal points, drop full stops
    return re.sub(r'\s+', ' ', t).strip()


# ---------------------------------------------------------------- words

_INVARIANT = {
    'hummus', 'couscous', 'molasses', 'grits', 'oats', 'fries', 'greens', 'swiss', 'asparagus', 'citrus',
    'octopus', 'bus', 'gas', 'chips', 'nachos', 'beans', 'peas', 'lentils', 'noodles', 'brussels', 'series',
    'species', 'jus', 'bitters', 'leaves', 'ribs', 'wings', 'sprouts', 'quinoa', 'pasta', 'grass', 'glass',
    'mass', 'bass', 'christmas', 'pancreas', 'atlas', 'cress', 'watercress', 'moss', 'floss', 'kiss', 'dress', 'press', 'cheese', 'mousse',
}
_IES_KEEP = {'cookies', 'brownies', 'smoothies', 'veggies', 'pies', 'goodies', 'calories', 'zombies', 'lies', 'ties'}


def singular(word: str) -> str:
    """'tomatoes' -> 'tomato', 'cookies' -> 'cookie', 'berries' -> 'berry'. Plural-only food words stay as they are."""
    w = word
    if len(w) < 4 or w in _INVARIANT:
        return w
    if w in _IES_KEEP:
        return w[:-1]
    if w.endswith('ies'):
        return w[:-3] + 'y'
    if w.endswith('oes'):
        return w[:-2]
    if w.endswith(('ches', 'shes', 'xes', 'zzes', 'sses')):
        return w[:-2]
    if w.endswith('ves') and w not in {'olives', 'chives', 'cloves', 'endives', 'leaves'}:
        return w[:-3] + 'f'  # halves -> half, loaves -> loaf
    if w.endswith('s') and not w.endswith(('ss', 'us', 'is')):
        return w[:-1]
    return w


# ---------------------------------------------------------------- regions and cuisines

# Cuisine -> (region, dish and ingredient words that point to it). Matched on normalised text, whole words.
CUISINES: dict[str, tuple[str, tuple[str, ...]]] = {
    'Nigerian': ('Africa', ('nigerian', 'naija', 'yoruba', 'igbo', 'hausa', 'jollof', 'egusi', 'ogbono', 'suya', 'moi moi', 'moin moin', 'akara', 'pounded yam', 'eba', 'garri', 'gari', 'efo riro', 'ofada', 'chin chin', 'puff puff', 'ewedu', 'gbegiri', 'amala', 'banga', 'edikang', 'afang', 'oha soup', 'nsala', 'okpa', 'abacha', 'ugba', 'tuwo', 'miyan', 'kilishi', 'dodo', 'agege', 'zobo', 'kunu', 'boli', 'fura', 'semovita', 'yamarita', 'ayamase')),
    'Ghanaian': ('Africa', ('ghanaian', 'ghana', 'kenkey', 'waakye', 'banku', 'kelewele', 'red red', 'shito', 'fufu', 'light soup', 'groundnut soup', 'kontomire', 'tatale', 'sobolo')),
    'Senegalese': ('Africa', ('senegalese', 'thieboudienne', 'ceebu jen', 'yassa', 'mafe', 'thiakry', 'bissap')),
    'Ethiopian': ('Africa', ('ethiopian', 'eritrean', 'injera', 'doro wat', 'wat', 'misir', 'shiro', 'tibs', 'kitfo', 'berbere', 'teff', 'gomen', 'firfir')),
    'East African': ('Africa', ('kenyan', 'ugandan', 'tanzanian', 'swahili', 'zambian', 'zimbabwean', 'ugali', 'sukuma', 'nyama choma', 'githeri', 'mandazi', 'irio', 'pilau', 'chapati', 'matoke', 'rolex', 'mukimo', 'mutura', 'kachumbari', 'nshima', 'sadza')),
    'North African': ('Africa', ('moroccan', 'egyptian', 'tunisian', 'algerian', 'libyan', 'tagine', 'tajine', 'couscous', 'harira', 'pastilla', 'bastilla', 'zaalouk', 'chermoula', 'harissa', 'merguez', 'brik', 'koshari', 'kushari', 'ful medames', 'molokhia', 'mulukhiyah', 'taameya', 'msemen', 'baghrir')),
    'Southern African': ('Africa', ('south african', 'bobotie', 'bunny chow', 'chakalaka', 'pap', 'boerewors', 'biltong', 'malva', 'koeksister', 'vetkoek', 'potjiekos', 'umngqusho', 'peri peri', 'piri piri')),
    'Indian': ('Asia', ('indian', 'punjabi', 'bengali', 'gujarati', 'kerala', 'goan', 'pakistani', 'sri lankan', 'nepali', 'bangladeshi', 'tikka', 'masala', 'biryani', 'dal', 'dhal', 'daal', 'paneer', 'naan', 'roti', 'samosa', 'korma', 'vindaloo', 'tandoori', 'chana', 'aloo', 'palak', 'raita', 'lassi', 'idli', 'dosa', 'pakora', 'bhaji', 'gulab jamun', 'kheer', 'chai', 'paratha', 'rogan josh', 'saag', 'jalfrezi', 'keema', 'khichdi', 'upma', 'poha', 'dhokla', 'halwa', 'jalebi', 'chutney', 'curry')),
    'Chinese': ('Asia', ('chinese', 'cantonese', 'hunan', 'taiwanese', 'kung pao', 'mapo', 'chow mein', 'lo mein', 'wonton', 'bao', 'char siu', 'congee', 'dim sum', 'sweet and sour', 'szechuan', 'sichuan', 'hoisin', 'egg foo young', 'chop suey', 'peking', 'dan dan', 'xiaolongbao', 'jiaozi', 'zongzi', 'mooncake', 'bok choy')),
    'Japanese': ('Asia', ('japanese', 'sushi', 'sashimi', 'ramen', 'teriyaki', 'miso', 'tempura', 'udon', 'soba', 'katsu', 'onigiri', 'yakitori', 'gyoza', 'matcha', 'okonomiyaki', 'donburi', 'tonkatsu', 'mochi', 'edamame', 'takoyaki', 'dashi')),
    'Korean': ('Asia', ('korean', 'kimchi', 'bibimbap', 'bulgogi', 'gochujang', 'japchae', 'tteokbokki', 'galbi', 'kimbap', 'gimbap', 'bossam', 'samgyeopsal', 'sundubu', 'jjigae', 'banchan')),
    'Thai': ('Asia', ('thai', 'pad thai', 'tom yum', 'tom kha', 'green curry', 'red curry', 'massaman', 'panang', 'larb', 'som tam', 'pad see ew', 'khao', 'mango sticky rice')),
    'Vietnamese': ('Asia', ('vietnamese', 'pho', 'banh mi', 'bun cha', 'goi cuon', 'bun bo', 'com tam', 'nuoc cham', 'banh xeo')),
    'Southeast Asian': ('Asia', ('filipino', 'indonesian', 'malaysian', 'singaporean', 'burmese', 'cambodian', 'laotian', 'rendang', 'nasi goreng', 'nasi lemak', 'gado gado', 'satay', 'sate', 'laksa', 'mee goreng', 'sambal', 'adobo', 'sinigang', 'lumpia', 'pancit', 'lechon', 'kare kare', 'sisig', 'halo halo', 'tempeh', 'indomie', 'char kway teow', 'roti canai', 'beef rendang')),
    'Middle Eastern': ('Middle East', ('lebanese', 'syrian', 'israeli', 'palestinian', 'jordanian', 'iraqi', 'saudi', 'emirati', 'yemeni', 'arabic', 'arabian', 'hummus', 'falafel', 'shawarma', 'tabbouleh', 'tabouli', 'fattoush', 'baba ganoush', 'shakshuka', 'shakshouka', 'zaatar', 'tahini', 'labneh', 'kofta', 'kofte', 'kefta', 'dolma', 'baklava', 'mujaddara', 'mansaf', 'kibbeh', 'maqluba', 'manakish', 'knafeh', 'kunafa', 'halloumi', 'fatteh', 'musakhan', 'kabsa', 'mandi', 'machboos', 'harees', 'luqaimat')),
    'Persian and Turkish': ('Middle East', ('persian', 'iranian', 'turkish', 'afghan', 'tahdig', 'ghormeh', 'fesenjan', 'kebab', 'kabob', 'kebap', 'borek', 'burek', 'lahmacun', 'pide', 'menemen', 'doner', 'iskender', 'ayran', 'simit', 'gozleme', 'kuku', 'ash reshteh', 'joojeh', 'chelo')),
    'Italian': ('Europe', ('italian', 'sicilian', 'tuscan', 'spaghetti', 'lasagna', 'lasagne', 'risotto', 'carbonara', 'bolognese', 'pesto', 'gnocchi', 'bruschetta', 'tiramisu', 'minestrone', 'focaccia', 'panna cotta', 'cannoli', 'ravioli', 'frittata', 'parmigiana', 'arancini', 'osso buco', 'alfredo', 'penne', 'fettuccine', 'linguine', 'tortellini', 'ciabatta', 'gelato', 'biscotti', 'polenta', 'caprese', 'marinara', 'calzone', 'piccata', 'cacciatore', 'saltimbocca', 'prosciutto')),
    'French': ('Europe', ('french', 'provencal', 'quiche', 'ratatouille', 'crepe', 'coq au vin', 'bouillabaisse', 'croissant', 'souffle', 'gratin', 'cassoulet', 'croque', 'madeleine', 'tarte tatin', 'nicoise', 'brioche', 'eclair', 'macaron', 'profiterole', 'baguette', 'beignet', 'clafoutis', 'vichyssoise', 'bourguignon')),
    'Spanish and Portuguese': ('Europe', ('spanish', 'portuguese', 'catalan', 'paella', 'tapas', 'gazpacho', 'tortilla espanola', 'spanish omelette', 'churro', 'patatas bravas', 'chorizo', 'croquetas', 'bacalhau', 'pastel de nata', 'caldo verde', 'pisto', 'fabada', 'salmorejo')),
    'Greek': ('Europe', ('greek', 'moussaka', 'souvlaki', 'gyro', 'tzatziki', 'spanakopita', 'greek salad', 'pastitsio', 'dolmades', 'avgolemono', 'loukoumades', 'tiropita', 'horiatiki', 'stifado')),
    'Central and Eastern European': ('Europe', ('german', 'austrian', 'polish', 'russian', 'ukrainian', 'hungarian', 'czech', 'slovak', 'romanian', 'bulgarian', 'serbian', 'croatian', 'bavarian', 'schnitzel', 'sauerkraut', 'bratwurst', 'spaetzle', 'strudel', 'pretzel', 'pierogi', 'pierogies', 'borscht', 'goulash', 'blini', 'stroganoff', 'pelmeni', 'kielbasa', 'paprikash', 'halusky', 'kolache', 'syrniki', 'golabki', 'bigos', 'knodel', 'rouladen', 'sauerbraten', 'kartoffelsalat')),
    'British and Irish': ('Europe', ('british', 'english', 'irish', 'scottish', 'welsh', 'shepherds pie', 'cottage pie', 'fish and chips', 'bangers', 'scone', 'crumpet', 'yorkshire pudding', 'trifle', 'toad in the hole', 'full english', 'black pudding', 'bubble and squeak', 'colcannon', 'soda bread', 'eton mess', 'sticky toffee', 'ploughmans', 'cornish pasty', 'welsh rarebit', 'haggis', 'shortbread', 'flapjack', 'kedgeree')),
    'Nordic': ('Europe', ('swedish', 'norwegian', 'danish', 'finnish', 'icelandic', 'scandinavian', 'smorrebrod', 'gravlax', 'kanelbulle', 'lefse', 'kottbullar', 'aebleskiver', 'rugbrod', 'janssons')),
    'North American': ('North America', ('american', 'canadian', 'southern style', 'tex mex', 'texan', 'burger', 'cheeseburger', 'hamburger', 'mac and cheese', 'macaroni and cheese', 'meatloaf', 'barbecue', 'bbq', 'buffalo', 'cornbread', 'pot roast', 'clam chowder', 'gumbo', 'jambalaya', 'biscuits and gravy', 'sloppy joe', 'grits', 'hush puppies', 'smores', 'pulled pork', 'brisket', 'cobb salad', 'philly cheesesteak', 'lobster roll', 'poutine', 'butter tart', 'nanaimo', 'cajun', 'creole', 'etouffee', 'po boy', 'chicken fried steak', 'hot dog', 'corn dog', 'pancakes', 'tater tot', 'casserole', 'pumpkin pie', 'pecan pie', 'key lime', 'banana bread', 'chili con carne', 'cheesecake')),
    'Mexican': ('Latin America', ('mexican', 'taco', 'burrito', 'enchilada', 'quesadilla', 'guacamole', 'tamale', 'tamales', 'mole', 'pozole', 'chilaquiles', 'fajita', 'elote', 'tostada', 'horchata', 'carnitas', 'pico de gallo', 'nachos', 'huevos rancheros', 'birria', 'sopapilla', 'menudo', 'tlayuda', 'agua fresca', 'tres leches', 'flautas', 'chimichanga', 'salsa verde', 'barbacoa', 'cochinita')),
    'South American': ('Latin America', ('brazilian', 'peruvian', 'argentinian', 'argentine', 'colombian', 'venezuelan', 'chilean', 'ecuadorian', 'bolivian', 'uruguayan', 'feijoada', 'pao de queijo', 'brigadeiro', 'moqueca', 'coxinha', 'acai', 'ceviche', 'lomo saltado', 'aji de gallina', 'causa', 'empanada', 'chimichurri', 'asado', 'dulce de leche', 'alfajor', 'arepa', 'bandeja paisa', 'pupusa', 'sancocho', 'picanha', 'farofa', 'locro', 'humita', 'anticucho', 'chupe', 'milanesa', 'tequenos')),
    'Caribbean': ('Latin America', ('caribbean', 'jamaican', 'cuban', 'puerto rican', 'dominican', 'trinidadian', 'haitian', 'bajan', 'jerk', 'ackee', 'saltfish', 'callaloo', 'rice and peas', 'mofongo', 'arroz con pollo', 'tostones', 'ropa vieja', 'cubano', 'pastelillo', 'doubles', 'roti and curry', 'pelau', 'oxtail stew', 'sofrito', 'arroz con gandules', 'plantain', 'plantains', 'maduros', 'pernil', 'johnny cake', 'festival dumpling', 'escovitch', 'sorrel drink')),
    'Australian and Pacific': ('Oceania', ('australian', 'aussie', 'hawaiian', 'samoan', 'tongan', 'fijian', 'maori', 'lamington', 'pavlova', 'anzac', 'vegemite', 'meat pie', 'damper', 'tim tam', 'hangi', 'hokey pokey', 'poke', 'poi', 'kokoda', 'laulau', 'lu pulu', 'ika mata', 'kalua', 'loco moco', 'spam musubi', 'fairy bread', 'sausage sizzle', 'chiko roll', 'kumara')),
}

_CUISINE_RX = [(c, r, re.compile(r'\b(?:' + '|'.join(re.escape(k) for k in sorted(words, key=len, reverse=True)) + r')\b'))
               for c, (r, words) in CUISINES.items()]
# Words so widely used that they say nothing about the region on their own.
_NATIONALITIES = {'south african', 'sri lankan', 'southern style', 'tex mex', 'puerto rican'}
_WEAK = {'curry', 'casserole', 'pancakes', 'barbecue', 'bbq', 'buffalo', 'chutney', 'cheesecake', 'plantain', 'plantains', 'kebab', 'kabob'}


def detect_cuisine(text: str) -> tuple[str | None, str | None]:
    """(cuisine, region) from the earliest dish word or nationality in a name, or (None, None).
    Words used everywhere ('curry', 'casserole', 'plantain') don't decide a region on their own."""
    t = normalize(text)
    if not t:
        return None, None
    best: tuple[int, str, str] | None = None
    for cuisine, region, rx in _CUISINE_RX:
        for m in rx.finditer(t):
            if m.group(0) in _WEAK:
                continue
            if best is None or m.start() < best[0]:
                best = (m.start(), cuisine, region)
            break
    return (best[1], best[2]) if best else (None, None)


def dish_phrase(text: str) -> str | None:
    """The longest multi-word dish name inside a title ('shrimp pad see ew' -> 'pad see ew'), if any."""
    t = normalize(text)
    found = [m.group(0) for _, _, rx in _CUISINE_RX for m in rx.finditer(t) if ' ' in m.group(0)]
    found = [f for f in found if f not in _NATIONALITIES]
    return max(found, key=len) if found else None


# Open Food Facts country tags (en:nigeria) -> region.
_COUNTRIES = {
    'Africa': 'algeria angola benin botswana burkina-faso burundi cameroon cape-verde central-african-republic chad comoros '
              'democratic-republic-of-the-congo republic-of-the-congo cote-d-ivoire ivory-coast djibouti egypt equatorial-guinea eritrea '
              'eswatini ethiopia gabon gambia ghana guinea guinea-bissau kenya lesotho liberia libya madagascar malawi mali mauritania '
              'mauritius morocco mozambique namibia niger nigeria reunion rwanda senegal seychelles sierra-leone somalia south-africa '
              'south-sudan sudan tanzania togo tunisia uganda zambia zimbabwe mayotte',
    'Asia': 'afghanistan bangladesh bhutan brunei cambodia china hong-kong india indonesia japan kazakhstan kyrgyzstan laos macau '
            'malaysia maldives mongolia myanmar nepal north-korea pakistan philippines singapore south-korea sri-lanka taiwan '
            'tajikistan thailand timor-leste turkmenistan uzbekistan vietnam',
    'Middle East': 'bahrain iran iraq israel jordan kuwait lebanon oman palestine qatar saudi-arabia syria turkey '
                   'united-arab-emirates yemen cyprus',
    'Europe': 'albania andorra armenia austria azerbaijan belarus belgium bosnia-and-herzegovina bulgaria croatia czech-republic czechia '
              'denmark estonia finland france georgia germany greece hungary iceland ireland italy kosovo latvia liechtenstein '
              'lithuania luxembourg malta moldova monaco montenegro netherlands north-macedonia norway poland portugal romania russia '
              'san-marino serbia slovakia slovenia spain sweden switzerland ukraine united-kingdom guernsey jersey isle-of-man gibraltar',
    'North America': 'united-states canada greenland bermuda saint-pierre-and-miquelon',
    'Latin America': 'mexico guatemala belize honduras el-salvador nicaragua costa-rica panama cuba haiti dominican-republic '
                     'jamaica puerto-rico trinidad-and-tobago barbados bahamas grenada saint-lucia guadeloupe martinique '
                     'french-guiana colombia venezuela ecuador peru bolivia brazil paraguay uruguay argentina chile guyana suriname',
    'Oceania': 'australia new-zealand fiji papua-new-guinea samoa tonga vanuatu solomon-islands new-caledonia french-polynesia kiribati '
               'micronesia marshall-islands palau nauru tuvalu',
}
COUNTRY_REGION = {c: region for region, names in _COUNTRIES.items() for c in names.split()}


def region_from_countries(tags: str | None) -> str:
    """'en:nigeria,en:ghana' -> 'Africa'. Products sold across regions (or with no country) are 'Global'."""
    if not tags:
        return 'Global'
    regions = {COUNTRY_REGION.get(t.strip().split(':', 1)[-1]) for t in tags.split(',') if t.strip()}
    regions.discard(None)
    return regions.pop() if len(regions) == 1 else 'Global'


# ---------------------------------------------------------------- alcohol (never imported)

_ALCOHOL = re.compile(
    r'\b(beers?|lager|stout|ipa|ales?|wines?|champagne|prosecco|cava|sake|soju|vodka|whiske?y|bourbon|scotch|rum|gin|tequila|mezcal|'
    r'brandy|cognac|liqueurs?|schnapps|vermouth|sherry|port wine|cider|mead|absinthe|amaretto|kahlua|baileys|grand marnier|'
    r'cointreau|triple sec|marsala|madeira|mirin|cooking wine|cocktails?|mocktails?|margaritas?|mojitos?|sangria|daiquiris?|'
    r'martinis?|pina colada|eggnog|malt beverages?|malt drinks?|kombucha|kvass|palm wine|ogogoro|burukutu|pito|alcohol|alcoholic|'
    r'liquor|spirits|bitters|shandy|radler|hard seltzer|spiked|boozy|tipsy|drunken|rum extract|brandy extract|vanilla extract)\b')
# Plain sodas and vinegars only: they contain no alcohol, they just share a word with alcoholic drinks.
# Everything else that names an alcoholic drink is dropped, including non-alcoholic beer and wine,
# "virgin" cocktails and mocktails, and extracts made with alcohol.
_NOT_ALCOHOL = re.compile(
    r'\b(root beer|ginger beer|ginger ale|birch beer|cream soda|wine vinegar|rice wine vinegar|sherry vinegar|cider vinegar|'
    r'apple cider vinegar|malt vinegar|vinegar|alcohol free vanilla|sugar alcohols?)\b')


def is_alcoholic_text(text: str | None) -> bool:
    """True when a name or ingredient line names an alcohol, or a drink made to imitate one
    (non-alcoholic beer or wine, mocktails, 'virgin' cocktails). Root beer, ginger ale and vinegars are fine."""
    t = normalize(text)
    if not t:
        return False
    t = _NOT_ALCOHOL.sub(' ', t)
    return bool(_ALCOHOL.search(t))


ALCOHOL_OFF_CATEGORIES = (
    'en:alcoholic-beverages', 'en:beers', 'en:wines', 'en:spirits', 'en:liqueurs', 'en:ciders', 'en:cocktails',
    'en:sparkling-wines', 'en:fortified-wines', 'en:meads', 'en:sakes', 'en:hard-seltzers', 'en:aperitif',
    'en:non-alcoholic-beverages-imitating-alcohol', 'en:non-alcoholic-beers', 'en:non-alcoholic-wines', 'en:alcohol-free-beers',
    'en:alcohol-free-wines', 'en:kombuchas', 'en:mocktails',
)


# ---------------------------------------------------------------- food form

COOK_WORDS = ('cooked', 'boiled', 'hard boiled', 'soft boiled', 'baked', 'roasted', 'grilled', 'fried', 'deep fried', 'pan fried',
              'stir fried', 'steamed', 'broiled', 'braised', 'stewed', 'scrambled', 'poached', 'microwaved', 'toasted', 'smoked',
              'sauteed', 'barbecued', 'mashed', 'simmered', 'blanched', 'rotisserie')
_COOK_RX = re.compile(r'\b(' + '|'.join(COOK_WORDS) + r')\b')
_RESTAURANT_RX = re.compile(r'\b(restaurant|fast food|fast foods|mcdonald|burger king|kfc|wendy|subway|pizza hut|domino|taco bell|'
                            r'chick fil a|popeyes|starbucks|dunkin|chipotle|panda express|arby|sonic|dairy queen|little caesars|papa john|denny|applebee)\b')
_DRINK_RX = re.compile(r'\b(beverage|beverages|drink|drinks|juice|juices|smoothie|smoothies|soda|sodas|soft drink|tea|teas|coffee|coffees|'
                       r'latte|cappuccino|espresso|lemonade|milkshake|shake|lassi|horchata|kombucha|water|waters|cocoa|hot chocolate|'
                       r'nectar|squash|cordial|energy drink|sports drink|iced tea|chai|zobo|kunu|bissap|sobolo|agua fresca)\b')


def cooking_method(text: str) -> str | None:
    m = _COOK_RX.search(normalize(text))
    return m.group(1) if m else None


def is_restaurant(text: str) -> bool:
    return bool(_RESTAURANT_RX.search(normalize(text)))


def is_drink(text: str) -> bool:
    return bool(_DRINK_RX.search(normalize(text)))


# ---------------------------------------------------------------- visual tag

_TAG_STOP = set((
    'a an the and or of with in on for to from by at as style recipe recipes easy quick best simple homemade home made basic classic '
    'ultimate perfect favorite favourite famous traditional authentic healthy healthier delicious yummy tasty super really very my mom '
    'moms mommas grandma grandmas grannys nanas aunt aunties uncle grandmother mothers dad dads sisters brothers family our your '
    'old fashioned fashioned new world worlds no bake low fat lowfat fat free sugar free gluten free vegan vegetarian keto paleo '
    'whole30 light lite skinny diet ww weight watchers instant pot crockpot crock pot slow cooker air fryer oven stovetop microwave '
    'one pan pot sheet minute minutes hour day days ii iii iv 1 2 3 4 5 6 7 8 9 10 version copycat restaurant original real true '
    'fresh raw organic natural plain regular large small medium mini big jumbo extra double triple special deluxe supreme loaded '
    'kids party holiday christmas thanksgiving easter summer winter fall autumn spring sunday weeknight dinner lunch breakfast brunch '
    'snack dessert appetizer side dish main course meal meals amazing awesome incredible fabulous wonderful heavenly divine '
    'everyday excellent great good nice lovely fancy gourmet rich creamy crispy crunchy chewy fluffy moist tender juicy spicy hot '
    'single mild sweet savory savoury zesty tangy cheesy hearty rustic country southern northern western eastern inspired fusion '
    'flavour flavor flavoured flavored taste tasting leftover leftovers make ahead freezer friendly budget cheap dollar 5 ingredient ingredients'
).split())
# Words that describe what the food looks like and are worth keeping as the tag's first word.
_LOOK_WORDS = set((
    'chicken beef pork lamb goat mutton turkey duck fish salmon tuna shrimp prawn crab lobster tofu tempeh egg bean beans lentil chickpea '
    'rice potato sweet yam cassava plantain banana apple mango orange lemon lime strawberry blueberry raspberry cherry peach pear '
    'pineapple coconut avocado tomato onion garlic pepper spinach kale broccoli carrot corn pumpkin squash zucchini mushroom cabbage '
    'cheese chocolate vanilla caramel peanut almond walnut pecan oat oatmeal honey cinnamon ginger matcha coffee tea milk yogurt cream '
    'butter bread pasta noodle noodles spaghetti macaroni pizza burger taco burrito curry soup stew salad sandwich wrap pie cake cookie '
    'muffin pancake waffle smoothie juice shake fried grilled roasted boiled baked steamed scrambled poached mashed stuffed glazed '
    'green red black white brown blue pink yellow purple jollof egusi ogbono suya pepper vegetable veggie fruit berry nut seed'
).split())
_GROUP_HEADS = {'beverage', 'beverages', 'snack', 'snacks', 'cereal', 'cereals', 'soup', 'soups', 'babyfood', 'babyfoods', 'fast food',
                'fast foods', 'restaurant', 'candies', 'candy', 'nuts', 'nut', 'seeds', 'seed', 'spices', 'spice', 'fish', 'crustaceans',
                'crustacean', 'mollusks', 'mollusk', 'sauce', 'sauces', 'salad dressing', 'leavening agents', 'sweeteners', 'game meat',
                'infant formula', 'alcoholic beverage', 'frozen novelties', 'desserts', 'dessert', 'toppings', 'pie fillings', 'syrups',
                'cookies', 'crackers', 'muffins', 'rolls', 'pie', 'pies', 'cake', 'cakes', 'bread', 'pasta', 'noodles', 'puddings', 'gravy',
                'cheese', 'yogurt', 'oil', 'margarine', 'juice', 'bagels', 'tortillas', 'cereal bar', 'snacks bar', 'vegetarian fillets'}
# For these groups the group noun is part of the picture: "Soup, chicken noodle" -> "chicken soup".
_GROUP_NOUN = {'soup': 'soup', 'soups': 'soup', 'sauce': 'sauce', 'sauces': 'sauce', 'cookies': 'cookie', 'crackers': 'cracker',
               'muffins': 'muffin', 'pie': 'pie', 'pies': 'pie', 'cake': 'cake', 'cakes': 'cake', 'bread': 'bread', 'juice': 'juice',
               'cheese': 'cheese', 'yogurt': 'yogurt', 'oil': 'oil', 'puddings': 'pudding', 'gravy': 'gravy', 'pasta': 'pasta',
               'noodles': 'noodles', 'bagels': 'bagel', 'tortillas': 'tortilla', 'rolls': 'roll', 'infant formula': 'formula'}
_NATIONALITY_WORDS = {'chinese', 'mexican', 'italian', 'japanese', 'thai', 'indian', 'korean', 'greek', 'french', 'spanish', 'latino',
                      'family style', 'vietnamese', 'american'}
_DISH_WORDS = {w for _, words in CUISINES.values() for w in words if ' ' not in w}
_PARTS = ('breast', 'thigh', 'wing', 'drumstick', 'leg', 'fillet', 'filet', 'steak', 'mince', 'ground', 'chop', 'loin', 'rib', 'ribs',
          'liver', 'tenderloin', 'sirloin', 'shoulder', 'belly', 'bacon', 'sausage', 'white', 'yolk', 'juice', 'oil', 'flour', 'butter')
_METHODS = ('boiled', 'fried', 'grilled', 'roasted', 'baked', 'steamed', 'scrambled', 'poached', 'mashed', 'dried', 'smoked',
            'stewed', 'toasted', 'canned', 'pickled')


def _tokens(text: str) -> list[str]:
    return [w for w in normalize(text).split() if w not in _TAG_STOP and not w.isdigit() and not re.fullmatch(r'[0-9.%]+', w)]


def visual_tag(name: str, *, category: str | None = None, table_style: bool | None = None) -> str:
    """
    A clean 1-2 word picture tag: 'boiled egg', 'apple raw', 'chicken breast', 'jollof rice', 'chicken biryani', 'beef burger'.

    Food-table names ("Apples, raw, with skin") are read head-first; dish names ("Easy Chicken Biryani")
    are read from the end, keeping the most visual word in front of the main noun.
    """
    raw = (name or '').strip()
    if table_style is None:
        table_style = ',' in raw
    if table_style:
        segs = [s for s in (normalize(x) for x in re.split(r'[,;]', raw)) if s]
        if not segs:
            return ''
        # Group names that USDA puts first ("Beverages, coffee, brewed"): tag what follows instead.
        first = segs[0]
        if len(segs) > 1 and (first in _GROUP_HEADS or first.startswith(('cereals ready', 'cereal ready', 'fast food', 'restaurant'))):
            rest_segs = [x for x in segs[1:] if x not in _NATIONALITY_WORDS]
            if rest_segs:
                noun = _GROUP_NOUN.get(first)
                if noun:
                    lead = [singular(w) for w in rest_segs[0].split() if w not in _TAG_STOP and w != noun]
                    return f'{lead[0]} {noun}' if lead else noun
                return visual_tag(', '.join(rest_segs), table_style=len(rest_segs) > 1)
        head_tokens = [singular(w) for w in segs[0].split() if w not in _TAG_STOP] or [singular(segs[0].split()[-1])]
        head = ' '.join(head_tokens[-2:])
        rest = ' '.join(segs[1:])
        if 'hard boiled' in rest or 'hard-boiled' in raw.lower():
            return f'boiled {head_tokens[-1]}'
        rest_words = rest.split()
        if head_tokens[-1] != 'egg':
            rest_words = [w for w in rest_words if w not in ('white', 'yolk')] + (['white'] if 'white' in rest_words else [])
        for p in ('ground', 'mince', 'minced'):
            if p in rest_words:
                return f'ground {head_tokens[-1]}'
        for p in _PARTS:
            if p in rest_words and p not in head.split() and not (p == 'white' and head_tokens[-1] != 'egg'):
                return f'{head_tokens[-1]} {singular(p)}'
        for m in _METHODS:
            if m in rest_words:
                return f'{m} {head_tokens[-1]}'
        if 'raw' in rest_words and len(head_tokens) == 1:
            return f'{head} raw'
        if len(head_tokens) == 1 and len(segs) > 1:
            second = [w for w in segs[1].split() if w not in _TAG_STOP]
            if len(second) == 1 and second[0] not in ('raw', 'cooked', 'all', 'regular', 'commercial', 'prepared', 'unprepared'):
                return f'{singular(second[0])} {head}'
        return head
    plain = re.sub(r'\([^)]*\)|\[[^\]]*\]', ' ', raw)
    before_with = re.split(r'\b(?:with|w/|served|topped)\b', normalize(plain), maxsplit=1)[0] or normalize(plain)
    phrase = dish_phrase(before_with)
    if phrase:
        return phrase
    text = re.split(r'\b(?:in|on|and)\b', before_with, maxsplit=1)[0] or before_with
    toks = [singular(w) for w in _tokens(text)]
    if not toks and category:
        return visual_tag(category, table_style=False)
    if not toks:
        toks = [singular(w) for w in normalize(raw).split()[-2:]]
    if not toks:
        return ''
    head = toks[-1]
    if len(toks) > 1 and (toks[-2] in _DISH_WORDS or toks[-2] in _LOOK_WORDS):
        return f'{toks[-2]} {head}'
    for w in reversed(toks[:-1]):
        if w in _LOOK_WORDS or w.rstrip('s') in _LOOK_WORDS:
            return f'{w} {head}'
    return f'{toks[-2]} {head}' if len(toks) > 1 else head


# ---------------------------------------------------------------- barcodes

def norm_barcode(code: str | None) -> str | None:
    """Digits only; UPC-A (12) becomes EAN-13 so the same product from two sources matches. None if unusable."""
    if not code:
        return None
    d = re.sub(r'\D', '', str(code))
    if len(d) == 12:
        d = '0' + d
    if len(d) == 14 and d.startswith('0'):
        d = d[1:]
    return d if 6 <= len(d) <= 14 else None


# ---------------------------------------------------------------- numbers

def num(v) -> float | None:
    if v is None:
        return None
    s = str(v).strip().replace(',', '.')
    if not s:
        return None
    try:
        x = float(s)
    except ValueError:
        return None
    return x if x == x and x >= 0 else None  # drops NaN and negatives


def macros_ok(kcal, protein, carbs, fat, fiber=None) -> bool:
    """All four main values present, in range, and calories roughly matching the macros (catches unit mix-ups)."""
    if None in (kcal, protein, carbs, fat):
        return False
    if not (0 <= kcal <= 950 and 0 <= protein <= 100 and 0 <= carbs <= 100 and 0 <= fat <= 100):
        return False
    if fiber is not None and not 0 <= fiber <= 100:
        return False
    if protein + carbs + fat > 105:
        return False
    atwater = 4 * protein + 4 * carbs + 9 * fat
    # Generous: fibre, polyols, organic acids and rounding all move real labels away from 4-4-9.
    return abs(atwater - kcal) <= max(40.0, 0.35 * max(atwater, kcal))


# ---------------------------------------------------------------- recipe steps: time and heat

_HEAT = [  # (pattern, heat). The last match in a step wins: "bring to a boil, then simmer" ends on low.
    (r'\bmedium[- ]high\b', 'medium-high'), (r'\bmedium[- ]low\b', 'medium-low'),
    (r'\bmedium (?:heat|flame)\b', 'medium'), (r'(?<!medium[- ])\bhigh (?:heat|flame)\b|\bover high\b|\bon high\b', 'high'),
    (r'(?<!medium[- ])\blow (?:heat|flame)\b|\bover low\b|\bon low\b', 'low'),
    (r'\b(?:rolling )?boil(?:ing)?\b|\bsear\b|\bstir[- ]fry\b|\bwok\b', 'high'),
    (r'\bsimmer(?:ing)?\b|\bgently\b.*\bheat\b|\bwarm through\b|\bmelt\b', 'low'),
    (r'\bfry\b|\bsaut[eé]\b|\bbrown\b', 'medium'),
]
_TIME = re.compile(r'(\d+(?:[.,]\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:[.,]\d+)?))?\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)\b', re.I)
_OVEN = re.compile(r'(\d{3})\s*°?\s*(?:degrees\s*)?([FC])\b', re.I)


def step_details(text: str) -> dict:
    """{'text', 'minutes'?, 'heat'?, 'oven_c'?} read from a recipe step. Nothing is guessed: a value is only set when the
    step says it (a time like '10-12 minutes' keeps its upper end; heat from words like 'medium-high heat' or 'simmer')."""
    out: dict = {'text': text}
    t = text.lower()
    total = 0.0
    for m in _TIME.finditer(t):
        n = float((m.group(2) or m.group(1)).replace(',', '.'))
        u = m.group(3)
        total += n / 60 if u.startswith('sec') else n * 60 if u.startswith(('hour', 'hr')) else n
    if total:
        out['minutes'] = round(total, 1) if total < 1 else int(round(total))
    best = None
    for rx, heat in _HEAT:
        for m in re.finditer(rx, t):
            if best is None or m.start() > best[0]:
                best = (m.start(), heat)
    oven = _OVEN.search(text)
    if oven:
        deg = int(oven.group(1))
        c = deg if oven.group(2).upper() == 'C' else round((deg - 32) * 5 / 9)
        if 60 <= c <= 300:
            out['oven_c'] = int(round(c / 5) * 5)
    elif best and not re.search(r'\b(oven|bake|roast)\b', t):
        out['heat'] = best[1]
    return out
