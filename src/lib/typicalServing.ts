import type { Food, Portion } from './types.js';

/**
 * A typical serving for shop products whose record has no serving of its own (about half of them).
 *
 * Nothing here is made up: each size is the middle (median) serving printed on the labels of the same
 * kind of product, worked out in December 2026 from 20,000 products in the food database that do state one
 * (a bare "100 g" isn't counted: that's the reference amount, not a serving).
 * Kinds whose labels disagree too much (ready meals, sauces in general, "groceries") are left out, so those
 * products keep grams only. It is always shown as an estimate, never as the label's own serving.
 *
 * Product names come in many languages, so each rule covers English, French, Spanish, German, Italian,
 * Portuguese and Dutch. The first rule that fits wins, so the more particular ones come first.
 */
export const SERVING_RULES: { kind: string; grams: number; is: RegExp; not?: RegExp }[] = [
  { kind: 'protein bar', grams: 50, is: /\b(protein|proteinas?|eiweiss) ?(bars?|riegel)\b|\bbarres? (proteinees?|protein)|\bbarritas? (de )?protein/ },
  { kind: 'cereal bar', grams: 35, is: /\b(cereal|granola|muesli|fruit|nut|snack|oat) bars?\b|\bbarres? (de |aux |chocolatee? )?(cereales?|fruits)|\bbarritas?\b|\bmusliriegel\b|\bbarrette\b/ },
  { kind: 'protein powder', grams: 30, is: /\bwhey\b|\bprotein powder|\bproteine? en poudre|\bprotein isolate|\bcasein\b|\beiweisspulver\b/, not: /\bbars?\b|drink|shake\b/ },
  { kind: 'spread', grams: 32, is: /\b(peanut|almond|cashew) butter\b|\bbeurre de cacahuetes?|\berdnussbutter|\bmantequilla de cacahuete|\bpindakaas\b|\bpate a tartiner|\bhazelnut spread|\bnutella\b|\bcrema (spalmabile|de cacahuete)/ },
  { kind: 'jam', grams: 20, is: /\b(jam|marmalade|confitures?|mermeladas?|marmellata|konfiture|fruchtaufstrich|gelee de|geleia|compota de)\b/, not: /doughnut|donut|biscuit|cookie|cake|gateau|tart|croissant|roly/ },
  { kind: 'honey', grams: 28, is: /^(\w+ ){0,3}(honey|miel|honig|miele|mel)\b|\b(honey|miel de|honig)$/, not: /pomelo|dressing|nougat|senf|epices|mustard|moutarde|roasted|nuts|cereal|bbq|ham|oats|yog|yaourt|chicken|cookies?|bread|pain|biscuit|bonbon|candy/ },
  { kind: 'ice cream', grams: 80, is: /\b(ice cream|gelato|sorbet|sorbets|glaces?|helados?|creme glacee|eiscreme|sorvete|sorbetto|frozen yogh?urt)\b/, not: /nata montada|cone|marrons?|sandwich|sucre|candy|cereal|lolly|cookie dough bites/ },
  { kind: 'crisps', grams: 28, is: /\b(crisps|potato chips|tortilla chips|corn chips|kettle chips|chips|doritos|pringles|lays|patatas fritas|patatine|kartoffelchips|batatas? frita)\b/, not: /chocolat|cookie|choc|frozen|oven|\bfish\b|surgele|four|banana bread|mint|baking|muffin|granola/ },
  { kind: 'popcorn', grams: 28, is: /\bpop ?corn\b/ },
  { kind: 'crackers', grams: 28, is: /\b(crackers?|pretzels?|crispbread|breadsticks?|grissini|gressins?|knackebrot|rice cakes?|galettes? de riz|corn cakes?)\b/ },
  { kind: 'croissant or pastry', grams: 65, is: /\b(croissants?|pains? au chocolat|pains? aux raisins|chaussons? aux pommes|pains? au lait|viennoiseries?|danish pastry|chocolatine)\b/ },
  { kind: 'doughnut', grams: 70, is: /\b(donuts?|doughnuts?|beignets?|berliner|ciambelle?)\b/, not: /legumes|crevette|poisson|calamar/ },
  { kind: 'cake', grams: 60, is: /\b(cakes?|brownies?|muffins?|cupcakes?|gateaux? (au|aux|de|moelleux)|moelleux|madeleines?|bizcochos?|magdalenas?|kuchen|bolo de|brioches?|panettone)\b/, not: /cheese|crab|fish|mix|rice|english|preparation|pan ?cakes?|burger/ },
  { kind: 'biscuits', grams: 30, is: /\b(biscuits?|cookies?|sables?|galletas?|keks|kekse|butterkeks|biscotti|bolachas?|speculoos|speculaas|shortbread|digestives?|oreo|wafers?|gaufrettes?|koekjes?|palets? bretons?|petits? beurres?)\b/, not: /ice cream|cereal|dough|spread|glace/ },
  { kind: 'chocolate', grams: 33, is: /\b(chocolates?|chocolats?|schokolade|cioccolato|chocolade|truffes|pralines?)\b/, not: /topping|danette|cake|gateau|milk drink|drink|cereal|sauce|syrup|powder|poudre|yaourt|yogh?urt|lait au|mousse|dessert|creme|pudding|hot chocolate|soja|soya|almond milk|baking|shake|muesli|granola|flakes|spread|boisson|leche|oats|bar protein/ },
  { kind: 'sweets', grams: 30, is: /\b(candy|candies|gummy|gummies|gummi|haribo|bonbons?|caramelos?|caramelle|jelly beans|marshmallows?|licorice|liquorice|reglisse|lollipops?|fruchtgummi|nougat|turron|toffees?|fudge)\b/, not: /cereal|sauce|syrup|yog/ },
  { kind: 'yogurt', grams: 150, is: /\b(yogh?urts?|yaourts?|joghurt|jogurt|iogurtes?|skyr|fromage blanc|quark|petits? suisses?|kefir)\b/, not: /raisins|covered|coated|dressing|bar|pretzel|cereal|sauce|enrobe/ },
  { kind: 'cheese', grams: 28, is: /\b(cheese|cheddar|mozzarella|gouda|emmental|comte|brie|camembert|parmesan|parmigiano|feta|roquefort|gruyere|raclette|edam|provolone|pecorino|manchego|queso|formaggio|kase|kaas|fromages? (de|a|rape|fondu|frais)|chevre|reblochon|halloumi)\b/, not: /mousse de thon|olives? farcite|cake|pizza|macaroni|mac |sauce|cracker|puffs|sandwich|ravioli|tortellini|burger|dip|pasta|lasagn|quiche|bread|pain|chips|crisps|snack|salad|salade|tarte|croque|curls|flavou?r|ham and|jambon|soup|popcorn|cannelloni|gnocchi/ },
  { kind: 'soft drink', grams: 330, is: /\b(cola|coca|pepsi|fanta|sprite|soda|lemonade|limonade|energy drink|red bull|iced tea|ice tea|eistee|the glace|tonic|schweppes|ginger ale|sparkling water|orangina|limonada|refresco)\b/, not: /baking|bicarbonat|bread|candy|gumm|bonbon|crackers?|cookies?|powder|syrup|sirop/ },
  { kind: 'juice', grams: 240, is: /\b(juices?|jus d|jus de|jus multi\w*|zumo|succo|saft|sap|suco|sumo|nectar|smoothies?|orangensaft|apfelsaft)\b/, not: /lemon juice|lime juice|jus de citron|in juice|in (its|their|pineapple|own)|au jus|jus de (viande|veau|roti|cuisson)|zumo de limon|concentrate/ },
  { kind: 'milk or plant drink', grams: 240, is: /^(\w+ ){0,3}milk$|\b(whole|skimmed|semi skimmed|low ?fat|fat free|reduced fat|oat|almond|soy|soya|rice|lactose free) milk\b|\blait (demi|entier|ecreme|uht|frais|d amande|de soja|d avoine)\b|\bleche (entera|desnatada|semi\w*)\b|\b(h ?|voll|hafer|mandel|soja)milch\b|\bboissons? (au |a l |a la |aux )?(soja|avoine|amandes?|riz)\b|\b(oat|soy|almond) drink\b|\blatte (intero|parzialmente|scremato)\b/, not: /chocolate bar|powder|poudre|condensed|butter|cookies|biscuit|cereal|coconut/ },
  { kind: 'muesli or granola', grams: 43, is: /\b(muesli|musli|granola|cruesli)\b/, not: /bars?\b|riegel|yog/ },
  { kind: 'oats', grams: 45, is: /^(\w+ ){0,3}(oats|oatmeal|porridge|haferflocken|havermout)\b|\bflocons d avoine|\bcopos de avena|\baveia em flocos/, not: /bars?\b|cookies?|biscuit|bread|milk|drink/ },
  { kind: 'breakfast cereal', grams: 35, is: /\b(cereals?|corn ?flakes|cheerios|weetabix|frosties|bran flakes|rice krispies|cereales|cerealien|petales de)\b/, not: /bars?\b|bread|pain|barres?|baby|infant|milk|drink/ },
  { kind: 'dry pasta', grams: 75, is: /\b(spaghetti|penne|fusilli|farfalle|rigatoni|linguine|tagliatelle|macaroni|coquillettes|maccheroni|rotini|vermicelli|capellini|fettuccine|conchiglie|lasagne sheets|pates (completes|alimentaires))\b/, not: /sauce|cheese|bolognes|carbonara|salad|salade|with|au |aux|a la|al |mit |con |in |ready|chicken|pesto|soup|basilico|jambon|kit|dinner/ },
  { kind: 'nuts', grams: 30, is: /\b(almonds?|cashews?|peanuts?|walnuts?|pistachios?|hazelnuts?|pecans?|macadamias?|brazil nuts?|mixed nuts|amandes?|noix( de \w+)?|noisettes?|cacahuetes?|pistaches?|almendras?|nueces|avellanas?|anacardos?|mandeln|walnusse|haselnusse|erdnusse|cashewkerne|noci|mandorle|trail mix|studentenfutter)\b/, not: /butter|beurre|milk|lait|drink|boisson|chocolat|cookie|biscuit|cake|cereal|granola|muesli|bar\b|barre|oil|huile|flour|farine|sauce|coco|muscade|jambon|yog|brittle|ice|saint jacques|tarte|galette|tuiles|croissant|bread|pain|spread|puree|veau|candy|m m/ },
  { kind: 'oil', grams: 15, is: /\b(olive|sunflower|rapeseed|canola|vegetable|coconut|sesame|avocado|corn|peanut|grapeseed|truffle) oil\b|\bhuiles? (d olives?|de \w+|vegetale)|\baceite de (oliva|girasol|coco)|\bolio (extra|d oliva|di)|\bolivenol\b|\bsonnenblumenol\b|\brapsol\b|\bazeite\b/, not: /\bin (olive|sunflower|vegetable)|a l huile|en aceite|tuna|thon|sardine|anchois|tomat|artichok|crackers?|chips|dressing|mayonnaise|supplement|capsule|with|spread|a la|gressins|gresdins|maquereaux/ },
  { kind: 'butter or spread', grams: 14, is: /^(\w+ ){0,2}(butter|beurre( doux| demi sel| moule)?|margarine|mantequilla|burro)$/, not: /peanut|almond|cashew|shea|cocoa|cookie|body|au beurre/ },
  { kind: 'ketchup or mustard', grams: 17, is: /\b(ketchup|catsup|mustard|moutarde|mostaza|senf|senape)\b/, not: /chips|crisps|pretzel|poulet|lapin|salad/ },
  { kind: 'mayonnaise', grams: 15, is: /\b(mayonnaise|mayonesa|maionese|mayo)\b/, not: /tuna|thon|chicken|salad|oeuf|sandwich/ },
  { kind: 'salad dressing', grams: 30, is: /\b(dressing|vinaigrette|salatsauce)\b/, not: /kit|salad with|veau|poireaux|mix/ },
  { kind: 'pasta sauce', grams: 125, is: /\b(pasta sauce|marinara|sauce (bolognaise|tomate|napolitaine)|bolognese sauce|sugo|tomatensauce|salsa de tomate)\b/ },
  { kind: 'soup', grams: 245, is: /\b(soups?|soupes?|veloutes?|sopas?|suppe|zuppa|minestrone|gazpacho|broth|bouillon de)\b/, not: /mix|dry|instant|deshydrat|powder|cube|noodles?|paste|sachet/ },
  { kind: 'sliced bread', grams: 45, is: /\b(bread|toast|toasts|pain( complet| de mie| aux cereales| de campagne| integral)|brot|toastbrot|vollkornbrot|pane|brood|pan (de molde|integral|blanco)|pao de forma)\b/, not: /crumbs|garlic|ginger|epices|perdu|pudding|sticks?|french toast|banana|foie|mix|crunch|sauce|brochet|flour|machine|cinnamon toast/ },
  { kind: 'buns, rolls and wraps', grams: 60, is: /\b(buns?|rolls?|bagels?|wraps?|tortillas?|pitas?|naans?|english muffins?|baguettes?|brotchen|broodjes?)\b/, not: /sushi|spring|egg roll|cinnamon|sausage|chicken|beef|poulet|thon|jambon|espanola|patata|chips|cheese|swiss|california|toilet|pizza|cabbage|tootsie|fruit/ },
  { kind: 'canned fish', grams: 105, is: /\b(tuna|thon|atun|thunfisch|tonno|sardines?|sardinas|maquereaux?|mackerel|salmon|saumon|lachs)\b/, not: /salad|salade|sandwich|pizza|pasta|pates|rillettes|quiche|sushi|lasagn|tarte|mayo|spread|gratin|soup|wrap|baguette/ },
  { kind: 'cooked ham and deli meat', grams: 56, is: /\b(ham|turkey breast|deli|salami|prosciutto|chorizo|jambons?|saucissons?|jamon|schinken|mortadell?a|pepperoni|bresaola|bacon)\b/, not: /sabor|patatas|sandwich|pizza|cheese|salad|salade|soup|quiche|croque|pasta|pates|burger|crisps|chips|flavou?r|cordon|croissant|gratin|tarte|bites|omelette|endives|chicken|ranch/ },
  { kind: 'sausages', grams: 75, is: /\b(sausages?|saucisses?|salchichas?|bratwurst|wurstchen|frankfurters?|hot dogs?|merguez|chipolatas?|wieners?|knacks?)\b/, not: /roll|pizza|sandwich|lentil|biscuit|soup|breakfast|buns?|gravy|choucroute/ },
  { kind: 'pizza', grams: 155, is: /\bpizzas?\b/, not: /shredded|scaldatelli|bruschetta|sauce|dough|crust|snack|rolls?|bites|cheese blend|pate a|chips|flavou?r|seasoning|bagels?/ },
  { kind: 'canned beans and pulses', grams: 130, is: /\b(baked beans|black beans|kidney beans|pinto beans|cannellini|chick ?peas|garbanzo|refried beans|butter beans|haricots (blancs|rouges)|pois chiches|garbanzos|alubias|kichererbsen|kidneybohnen|ceci|fagioli)\b/, not: /dry|dried|soup|chips|salad|pasta|flour|snack|puffs|roasted|dace/ },
  { kind: 'rice (dry)', grams: 50, is: /^(\w+ ){0,3}(rice|riz( long| basmati| rond| thai| complet)?|arroz( \w+)?|reis|riso)$|\b(basmati|jasmine|long grain) rice\b/, not: /with|con|avec|mit|and|curry|chicken|beef|poulet|pollo|beans|salad|morcilla|proteine|chip|cakes?|pudding|noodle|fried|cooked|ready|lait|milk|vinegar|steamed|microwave|crackers?/ },
  { kind: 'hummus or dip', grams: 30, is: /\b(hummus|houmous|hommus|guacamole|tzatziki|dip)\b|^(\w+ ){0,3}salsa( (roja|verde|picante|mild|medium|hot))?$/, not: /chips|pizza|chicken|kit|sticks|la mia/ },
  { kind: 'pickles and olives', grams: 28, is: /\b(olives?|pickles?|gherkins?|cornichons?|aceitunas|oliven|gewurzgurken|jalapenos?)\b/, not: /bruschetta|schiacciat|schacciat|omega|farcite|salami|oil|huile|bread|pain|pizza|chips|focaccia|cheese|crackers?|pate|tapenade/ },
  { kind: 'syrup', grams: 30, is: /\b(syrups?|sirops?|sirup|siropes?|jarabe)\b/, not: /in (light|heavy|syrup)|au sirop|cough|en almibar|peach|poire/ },
];

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/œ/gi, 'oe').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Which rule fits this product: by its name first, then by its category. */
export function servingKind(name: string, category = ''): (typeof SERVING_RULES)[number] | null {
  const n = plain(name.split(', ')[0]) || plain(name), c = plain(category);
  return SERVING_RULES.find((r) => r.is.test(n) && !r.not?.test(n))
    ?? (c && !/^(packaged product|food|groceries|snacks|undefined|meals)$/.test(c) ? SERVING_RULES.find((r) => r.is.test(c) && !r.not?.test(c) && !r.not?.test(n)) : undefined) ?? null;
}

/** "(typical)" marks it as an estimate everywhere in the app. Null when the kind isn't known or labels disagree. */
export function typicalServing(f: Pick<Food, 'name' | 'category'>): Portion | null {
  const k = servingKind(f.name, f.category);
  return k && { label: '1 usual serving (typical)', grams: k.grams };
}
