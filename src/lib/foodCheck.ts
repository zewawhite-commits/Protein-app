import type { Food } from './types.js';

type Values = Pick<Food, 'per100' | 'portions'>;

/**
 * Numbers no food can have per 100 g: more calories than pure fat (about 900), or more than 100 g of
 * protein, carbs and fat together (with room for rounding, for how fibre is counted, and for UK tables, which list plain sugar as 105 g of carbs). Such records
 * are left out of online search results; the record itself isn't deleted.
 */
export function impossible({ per100: p }: Pick<Food, 'per100'>): boolean {
  const macros = [p.protein, p.carbs, p.fat];
  if ((p.kcal ?? 0) > 905) return true;
  if ([...macros, p.fiber].some((v) => v != null && (v < 0 || v > 106))) return true;
  return macros.reduce<number>((t, v) => t + (v ?? 0), 0) > 110;
}

/**
 * Calories above pure fat, on a record whose protein, carbs and fat are fine (nearly always an oil whose
 * label rounded a small serving up: 130 kcal for 14 g). The calories are worked out from the record's own
 * protein, carbs and fat instead, and the food says so. The same goes for 0 calories on a food that has
 * protein or fat. With only carbs, 0 can be right (sweeteners, fibre), so the food just says to check.
 * Anything else is returned as it is.
 */
export const mended = <T extends Pick<Food, 'per100' | 'checkNote'>>(f: T): T => partsFit(energyFits(f));

function energyFits<T extends Pick<Food, 'per100' | 'checkNote'>>(f: T): T {
  const { kcal, protein: p, carbs: c, fat: a } = f.per100;
  if (kcal === 0) {
    const [pr, cb, ft] = [p ?? 0, c ?? 0, a ?? 0];
    const real = Math.round(4 * pr + 4 * cb + 9 * ft);
    if (real <= 20 || Math.min(pr, cb, ft) < 0 || pr + cb + ft > 106) return f;
    if (4 * pr + 9 * ft <= 10) return { ...f, checkNote: f.checkNote ?? 'The record says 0 kcal but lists carbs. That’s right for sweeteners and fibre. For anything else, check the pack.' };
    return {
      ...f, per100: { ...f.per100, kcal: Math.min(900, real) },
      checkNote: f.checkNote ?? 'The record says 0 kcal, which can’t be right with this much protein or fat. We use the calories from its protein, carbs and fat instead.',
    };
  }
  if (kcal == null || kcal <= 905 || p == null || c == null || a == null || Math.min(p, c, a) < 0 || p + c + a > 106) return f;
  return {
    ...f, per100: { ...f.per100, kcal: Math.min(900, Math.round(4 * p + 4 * c + 9 * a)) },
    checkNote: f.checkNote ?? `The label says ${Math.round(kcal)} kcal per 100 g, more than any food can have. We use the calories from its protein, carbs and fat instead.`,
  };
}

/** A part can't be bigger than what it's part of. Room for labels that round each line on its own. */
const PARTS: [part: keyof Food['per100'], whole: keyof Food['per100'], part: string, whole: string][] = [
  ['sugar', 'carbs', 'sugar', 'carbs'], ['starch', 'carbs', 'starch', 'carbs'], ['addedSugar', 'sugar', 'added sugar', 'sugar'],
  ['satFat', 'fat', 'saturated fat', 'fat'], ['monoFat', 'fat', 'monounsaturated fat', 'fat'], ['polyFat', 'fat', 'polyunsaturated fat', 'fat'], ['transFat', 'fat', 'trans fat', 'fat'], ['omega3', 'fat', 'omega-3', 'fat'], ['omega6', 'fat', 'omega-6', 'fat'],
];
/** mg per 100 g of the purest thing that holds them: table salt for sodium, chalk for calcium, and the pure mineral for the rest. */
const MOST: [keyof Food['per100'], number, string][] = [['sodium', 40_000, 'sodium'], ['calcium', 41_000, 'calcium'], ['potassium', 60_000, 'potassium'], ['iron', 100_000, 'iron'], ['magnesium', 61_000, 'magnesium'], ['zinc', 100_000, 'zinc'], ['vitC', 100_000, 'vitamin C'], ['cholesterol', 100_000, 'cholesterol']];

/** A nutrient that can't be right (more sugar than carbs, more sodium than salt has) is left out, not shown, and the food says so. */
function partsFit<T extends Pick<Food, 'per100' | 'checkNote'>>(f: T): T {
  const p = { ...f.per100 }, why: string[] = [];
  const drop = (k: keyof Food['per100'], reason: string) => { (p as Record<string, number | null | undefined>)[k] = null; why.push(reason); };
  for (const [a, b, an, bn] of PARTS) { const x = p[a], y = p[b]; // Added sugar is often worked out apart from the label, so a little more than all the sugar means all of it is added.
    if (a === 'addedSugar' && x != null && y != null && x > y && x <= y * 1.1 + 1.5) { p.addedSugar = y; continue; }
    if (x != null && y != null && x > y * 1.1 + 1.5) drop(a, `more ${an} than ${bn}`); }
  for (const [k, most, n] of MOST) if ((p[k] ?? 0) > most) drop(k, `more ${n} than any food can have`);
  if (!why.length) return p.addedSugar !== f.per100.addedSugar ? { ...f, per100: p } : f;
  return { ...f, per100: p, checkNote: f.checkNote ?? `The record lists ${why.join(' and ')}, so we left that out. Please check the pack.` };
}

/** Possible, but the calories don't fit the protein, carbs and fat (often kJ typed as kcal). Worth checking the pack. */
export function doubtful({ per100: p }: Pick<Food, 'per100'>): boolean {
  if (p.kcal == null || p.carbs == null || p.fat == null || p.protein == null) return false;
  const from = 4 * p.protein + 4 * p.carbs + 9 * p.fat;
  // Fibre and sweeteners lower the real figure: only clear mismatches count. Too high has fewer honest reasons (fibre
  // listed apart from carbs), so it is caught sooner: a boxed macaroni gives its cooked calories, 564, for a dry 402.
  return p.kcal > 1.25 * (from + 2 * (p.fiber ?? 0)) + 40 || p.kcal < 0.5 * from - 60;
}

/** Serving sizes that can't be one serving (under half a gram, over 1.5 kg) are dropped rather than offered. */
export const saneServings = ({ portions }: Pick<Values, 'portions'>): Food['portions'] => (portions ?? []).filter((x) => x.grams >= 0.5 && x.grams <= 1500);

/** The food's own name, without the brand our lists add after it, in plain letters. */
const bare = (f: Pick<Food, 'name' | 'brand'>) => {
  const n = f.brand && f.name.toLowerCase().endsWith(`, ${f.brand.toLowerCase()}`) ? f.name.slice(0, -f.brand.length - 2) : f.name;
  return n.normalize('NFKD').replace(/\p{M}/gu, '').replace(/œ/gi, 'oe').toLowerCase().replace(/['’,.\-]+/g, ' ').replace(/\s+/g, ' ').trim();
};
const any = (words: string) => `(?:(?:${words}) )*`;
/**
 * Plain foods whose calories are known everywhere, by their whole name only ("olive oil", never "tuna in olive oil"),
 * and the widest range per 100 g a real one can have. A record outside it is nearly always one spoonful or one glass
 * saved as if it were 100 g: about 1 in 20 plain cooking oils in the product database says 130 kcal instead of 880.
 */
const KNOWN: { what: string; low: number; high: number; is: RegExp }[] = [
  { what: 'Oil', low: 700, high: 905, is: new RegExp(`^${any('extra|virgin|pure|organic|refined|cold|pressed|100%|light|toasted|natural')}(?:olive|sunflower|canola|rapeseed|vegetable|coconut|corn|sesame|peanut|avocado|grapeseed|soybean|walnut|flaxseed|mustard|palm|rice bran|safflower) oil(?: extra virgin)?$|^huile (?:d ?|de )(?:olive|tournesol|colza|coco|sesame|noix|arachide)(?: (?:de|vierge|extra|bio|olive))*$|^aceite de (?:oliva|girasol|coco)(?: (?:virgen|extra|suave|ecologico))*$|^olio (?:extra ?vergine )?(?:di |d ?)(?:semi di )?(?:oliva|girasole)(?: (?:extra|vergine|extravergine|biologico))*$|^(?:natives )?(?:olivenol|sonnenblumenol|rapsol|kokosol)(?: nativ extra)?$`) },
  { what: 'Butter', low: 450, high: 905, is: new RegExp(`^${any('salted|unsalted|organic|sweet|cream|irish|slightly|grass|fed')}butter$|^beurre(?: (?:doux|demi|sel|de|baratte))*$|^mantequilla(?: (?:sin|con) sal)?$`) },
  { what: 'Milk', low: 25, high: 115, is: new RegExp(`^${any('whole|skimmed|semi|organic|fresh|fat|free|reduced|low|2%|1%|skim|lactose')}milk$|^lait(?: (?:entier|ecreme|demi|frais|uht))*$|^leche(?: (?:entera|desnatada|semidesnatada))?$|^latte (?:intero|parzialmente scremato|scremato)$|^(?:voll|h |fettarme (?:h )?)milch$`) },
  { what: 'Honey', low: 250, high: 360, is: new RegExp(`^${any('organic|raw|pure|natural|clover|wildflower|manuka|acacia')}honey$|^miel(?: (?:de|d|fleurs|flores|acacia|liquide|abeja|toutes))*$|^miele(?: (?:di acacia|millefiori))?$|^(?:bluten|wald|akazien)?honig$`) },
  { what: 'Sugar', low: 330, high: 410, is: new RegExp(`^${any('white|cane|granulated|caster|icing|organic|raw|golden|light|dark|brown|powdered')}sugar$|^sucre(?: (?:de|canne|en|poudre|glace|blanc|roux))*$|^azucar(?: (?:blanco|blanca|moreno|de|cana))*$|^zucchero(?: di canna)?$|^zucker$`) },
  { what: 'Nuts', low: 450, high: 760, is: new RegExp(`^${any('roasted|raw|organic|natural|whole|salted|unsalted|dry|lightly|sliced')}(?:almonds|walnuts|cashews|peanuts|pecans|hazelnuts|pistachios|macadamias|brazil nuts|pine nuts|walnut halves|pecan halves)$|^(?:amandes|noix de cajou|noisettes|cacahuetes|pistaches|almendras|nueces|avellanas|anacardos|pistachos|mandorle|nocciole|pistacchi|mandeln|walnusse|cashewkerne|haselnusse|erdnusse)$`) },
  { what: 'Peanut butter', low: 480, high: 700, is: new RegExp(`^${any('smooth|crunchy|creamy|organic|natural')}peanut butter(?: (?:crunchy|smooth))?$`) },
  { what: 'Mayonnaise', low: 200, high: 800, is: new RegExp(`^${any('real|organic|classic')}(?:mayonnaise|mayo)$`) },
  { what: 'Cheddar', low: 230, high: 480, is: new RegExp(`^${any('mild|medium|mature|extra|sharp|shredded|sliced|vintage')}cheddar(?: cheese)?$`) },
  { what: 'Flour', low: 280, high: 420, is: new RegExp(`^${any('all|purpose|plain|self|raising|wholemeal|whole|wheat|bread|strong|white|organic')}flour$|^farine(?: (?:de|ble|t45|t55|complete))*$|^harina(?: de trigo)?$`) },
  { what: 'Rice', low: 85, high: 410, is: /^(?:(?:organic|cooked|steamed) )*(?:basmati|white|brown|jasmine|long grain|arborio) rice$|^riz(?: (?:basmati|long|complet|blanc|rond))*$|^arroz(?: (?:basmati|blanco|integral|redondo|largo))?$|^riso(?: (?:basmati|arborio|carnaroli|integrale))?$/ },
  { what: 'Pasta', low: 100, high: 410, is: new RegExp(`^${any('whole|wheat|organic|gluten|free')}(?:spaghetti|penne|fusilli|macaroni|penne rigate|linguine|farfalle|pasta|coquillettes|tagliatelle|rigatoni)$`) },
  { what: 'Chicken breast', low: 75, high: 240, is: /^(?:(?:boneless|skinless|fresh|grilled|roasted) )*chicken breasts?$/ },
  { what: 'Eggs', low: 100, high: 215, is: new RegExp(`^${any('large|medium|free|range|cage|grade|a|extra')}eggs$`) },
  { what: 'Water', low: 0, high: 5, is: new RegExp(`^${any('natural|still|sparkling|mineral|spring|purified|drinking|alkaline')}water$|^eau(?: (?:minerale|de|source|gazeuse|naturelle))*$|^agua(?: (?:mineral|natural|con|sin|gas))*$|^acqua(?: (?:minerale|naturale|frizzante))*$|^(?:naturliches )?mineralwasser$`) },
  { what: 'Salt', low: 0, high: 5, is: new RegExp(`^${any('iodized|sea|table|himalayan|pink|fine|kosher')}salt$|^sel(?: (?:de|mer|fin|gros))*$`) },
  { what: 'A sugar-free cola', low: 0, high: 10, is: /^(?:coke zero|diet coke|diet pepsi|pepsi max|diet cola|(?:coca cola|coke|pepsi|sprite|fanta) zero(?: sugar)?)$/ },
];
/** Dry, crunchy things in English packs. Every real one has over 300 kcal per 100 g: 113 is one biscuit saved as if it were 100 g. */
const DRY = /\b(biscuits?|cookies?|crackers?|rusks?|wafers?|potato chips|potato crisps|crisps|tortilla chips|chipsy|pretzels?|popcorn|granola|muesli|corn ?flakes)\b/;
/** …unless the word is only a flavour, a dough or a side: "cookies and cream ice cream", "biscuits and gravy". */
const NOT_DRY = /\b(ice|cream|creamer|milk|drinks?|shakes?|yog\w*|yaourt|skyr|pudding|dough|gravy|sauce|dip|soup|spread|batter|cake|cheesecake|mousse|dessert|smoothie|coffee|latte|tea|kefir|quark|overnight|porridge|apple|apples|fruit|vegetable|kale|frozen|oven|fish|prawn|shrimp|syrup|water|konjac)\b/;
/** Things that really are about 0 kcal: water, tea, coffee, sweeteners, salt, spices, vinegar, supplements. */
const NEAR_ZERO = /\b(water|wasser|mineralwasser|agua|acqua|aguas?|eaux?|perrier|sparkling|seltzer|club soda|soda|cola|tonic|teas?|the|thes|tees?|chai|yerba\w*|mate|infusions?|infusiones|tisanes?|rooibos|coffee|cafe|caffe|kaffee|espresso|lungo|ristretto|nespresso|zero|diet|light|lite|sugar ?free|sans sucres?|sin azucar|no sugar|salt|sel|sal|sale|salz|zout|sweeteners?|stevia|sucralose|erythritol|edulcorants?|edulcorante|sussstoff|vinegar|vinaigre|vinagre|aceto|essig|sauce|mustard|moutarde|spray|gum|chewing|spices?|seasoning|epices?|herbs?|herbes|pepper|poivre|cinnamon|cannelle|paprika|turmeric|cumin|oregano|basil|thyme|bay leaf|parsley|garlic powder|vanilla|extract|baking|bicarbonate|brine|yeast|creatine|vitamins?|minerals?|magnesium|zinc|omega|probiotic\w*|supplements?|capsules?|tablets?|comprimes|gouttes|electrolytes?|hydration|energy|pre ?workout|bcaa|drops|ice|glacons|pickles?|konjac|shirataki)\b/;

/** Why these numbers can't be trusted, in the person's words, or null when nothing is wrong. Only for product records. */
export function suspect(f: Pick<Food, 'name' | 'brand' | 'per100' | 'source'>): string | null {
  if (f.source !== 'off' && f.source !== 'usda-branded') return null;
  const { kcal, protein, carbs, fat } = f.per100;
  if (kcal == null) return null;
  const name = bare(f), kind = KNOWN.find((k) => k.is.test(name));
  if (kind && (kcal < kind.low || kcal > kind.high)) return `${kind.what} normally has ${kind.low ? `${kind.low} to ${Math.min(kind.high, 900)}` : `under ${kind.high}`} kcal per 100 g. This record says ${Math.round(kcal)}. Please check the pack.`;
  if (DRY.test(name) && !NOT_DRY.test(name) && !/activia|danone|yoplait|m[uü]ller/i.test(f.brand ?? '') && kcal < 240 && (protein ?? 0) + (carbs ?? 0) + (fat ?? 0) < 60) return `Dry snacks like this normally have over 300 kcal per 100 g. This record says ${Math.round(kcal)}, which may be for one piece or one serving. Please check the pack.`;
  if (doubtful(f)) return 'The calories on this record don’t fit its protein, carbs and fat. Please check the pack.';
  // US labels count fibre inside carbs, so it can never be the bigger number there.
  if (f.source === 'usda-branded' && carbs != null && (f.per100.fiber ?? 0) > carbs * 1.1 + 1.5) return 'This record lists more fibre than carbs, which can’t be right on a US label. Please check the pack.';
  if (kcal === 0 && !protein && !carbs && !fat && !kind && !NEAR_ZERO.test(name)) return 'This record says 0 for everything. That’s right for things like spices. For anything else, please check the pack.';
  return null;
}
