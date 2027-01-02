/**
 * Reads what people type or say ("2 boiled eggs and a cup of rice, 3 chicken wings") into foods
 * and amounts, on the phone, with no AI. Used for Describe and voice logging.
 *
 * Amounts are only worked out from things we know: grams/oz/ml, or the food's own serving
 * sizes from the database (1 wing, 1 slice, 1 cup). When a count is given but the food has no
 * matching serving ("3 pieces" of something with no piece size), the amount is left for the
 * person to fill in rather than guessed.
 */
import type { Food } from './types';
import { measuresFor } from './units';
import { usualServing } from './usualServing';
import type { RecognitionResult } from './recognition';
import type { ShellId } from './shells';
import { OPEN, VAGUE, heardRight, keepDishes, numbers, openDishes } from './spokenText';

export interface SaidFood { text: string; qty: number | null; unit: string | null; size?: Size | null; /** Set when it is an ingredient of a blended drink (smoothie) or of a mixed meal people put together themselves (seafood boil). */ partOf?: string; /** Said to be weighed with or without its shell. */ shell?: ShellId; /** Left out of it ("pasta without cheese"). */ without?: string[]; /** Said about a dish, not as a food of its own ("the soup had palm oil"). */ inDish?: string }
export type Size = 'small' | 'medium' | 'large';

/** "big", "normal" → the size words our servings use. */
const SIZE_WORD = '(small|little|medium|normal|regular|average|big|large)';
export const toSize = (w?: string | null): Size | null => (!w ? null : /small|little/.test(w) ? 'small' : /big|large/.test(w) ? 'large' : 'medium');

const WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, half: 0.5, quarter: 0.25, couple: 2 };
const UNIT = '(g|grams?|gram|kg|kilos?|kilograms?|oz|ounces?|lbs?|pounds?|ml|millilit(?:re|er)s?|l|lit(?:re|er)s?|cups?|tbsps?|tablespoons?|tsps?|teaspoons?|slices?|pieces?|pcs|wings?|drumsticks?|thighs?|legs?|breasts?|bowls?|plates?|servings?|portions?|scoops?|glass(?:es)?|cans?|bottles?|handfuls?|pots?|bars?|bags?|packs?|packets?|biscuits?|cookies?|crackers?|muffins?|cooking spoons?|serving spoons?|stew spoons?|milk tins?|tins?|spoons?|wraps?|balls?|fillets?|eggs?|sticks?|skewers?|ladles?|wraps?|handfuls?|rashers?|strips?|squares?|tubs?|cartons?|mugs?|pats?)';
const LEAD = new RegExp(`^(?:about|around|roughly|like|maybe|some)?\\s*(\\d+(?:[.,]\\d+)?|${Object.keys(WORDS).join('|')})?\\s*(?:x\\s*)?(?:${SIZE_WORD}\\s+(?=${UNIT.replace('(', '(?:')}\\b))?${UNIT}?\\b\\s*(?:of\\s+)?(.*)$`, 'i');

/** Split a sentence into foods with their amounts. */
const FILLER = /\b(hey|hi|hello|um+|uh+|erm|okay|ok|so|well|like|just|basically|actually|please|nutivili|for (breakfast|lunch|dinner|supper|a snack|my \w+)|this (morning|afternoon|evening)|today|tonight|earlier|i (have |just |also )?(had|ate|eaten|eat|drank|drunk|drink|consumed|took)|^(just |then )?(had|ate|eaten|drank|having|eating)\b|i'?ve (had|eaten)|(can you |please )?(log|add|record)( that)?( i had)?|i want to log|some of)\b/g;
const NUM_WORD = `\\d+(?:[.,]\\d+)?|${Object.keys(WORDS).join('|')}`;
// A quantity that starts a new food, even without "and": "two boiled eggs a cup of rice" → two items.
const NEW_ITEM = new RegExp(`\\s(?=(?:${NUM_WORD})\\s+(?!of\\b)[a-z])`, 'g');

/** Drinks made of what's in them: logged as their ingredients, never as a generic drink plus extras. */
const BLENDED = /^(.*?)\b(smoothie|protein shake|milkshake|milk shake|shake|parfait)s?\b\s+(?:made )?(?:with|of|containing|using)\s+(.+)$/;
/** Ingredients that often run together when spoken ("banana milk and peanut butter"). */
const BLEND_ITEMS = ['peanut butter', 'protein powder', 'greek yogurt', 'yogurt', 'yoghurt', 'oats', 'banana', 'bananas', 'milk', 'almond milk', 'honey', 'strawberries', 'strawberry', 'blueberries', 'berries', 'mango', 'pineapple', 'spinach', 'dates', 'apple', 'avocado', 'chia seeds', 'flax seeds', 'ice', 'water', 'cocoa', 'whey', 'kale', 'ginger', 'orange juice', 'coconut milk', 'coconut water', 'cinnamon'];

/** "I made / cooked / prepared …" says nothing about the food; "I fried …" says how it was cooked. */
const MADE = /\bi (?:just |also )?(?:made|cooked|prepared|fixed|whipped up|put together)(?: myself| some| me)?\b/g;
const DID = /\bi (?:just |also )?(fried|grilled|roasted|baked|boiled|steamed|stewed|scrambled|poached)\b/g;

/** "The soup had palm oil", "fried in butter": something in a dish, kept apart from the foods eaten. */
const HAD = /[\s,;]*\b(?:and |but )?(?:the|my|that|it|there was)\s?(soup|stew|sauce|rice|beans|chicken|fish|beef|meat|eggs?|food|meal|salad|porridge|oatmeal|tea|coffee|plantain|yam)?\s?(?:also )?(?:had|has|contained|contains|included|came with|(?:was|were) (?:made|cooked|fried|prepared|done) (?:with|in))\s+([^;]+)/;
const FRIED_IN = /\b(fried|deep fried|cooked|roasted|scrambled|sauteed) (?:in|with) (?:some |a little |a bit of )?((?:palm|olive|vegetable|groundnut|coconut|sunflower|peanut|red|canola)? ?(?:oil|butter|margarine|ghee|lard))\b/g;

/** Meals with no fixed recipe: what was listed is the meal, so the standard dish is never counted on top of it. */
const BOIL = /^(?:(?:my|a|an|the|own|homemade|home made|restaurant|takeaway|cajun|spicy|southern|louisiana|garlic butter|mixed|small|large|big) )*(?:(?:seafood|shrimp|prawn|crab|crawfish|crayfish|lobster|cajun|low ?country|frogmore) )+(?:boil|boil bag)$|^(?:low ?country|frogmore) (?:boil|stew)$/;
const OWN_BOWL = /^(?:(?:my|a|the|own|homemade|mixed|big|large|small) )*(?:(?:burrito|poke|buddha|grain|power|protein|rice|noodle|salad|smoothie|breakfast|lunch|mixed) bowl|hot ?pot|stir[- ]?fry|mixed grill|platter|mezze|grazing board|charcuterie board)$/;
export const isBoil = (text: string): boolean => BOIL.test(text.trim().toLowerCase());
function ownMix(foods: SaidFood[]): SaidFood[] {
  const at = foods.findIndex((f) => !f.inDish && !f.without && (f.qty == null || f.qty === 1) && (isBoil(f.text) || OWN_BOWL.test(f.text)));
  if (at < 0) return foods;
  const rest = foods.slice(at + 1).filter((f) => !f.inDish);
  if (isBoil(foods[at].text) ? !rest.length : rest.filter((f) => f.qty != null).length < 3) return foods;
  const name = foods[at].text.replace(/^(?:(?:my|a|an|the|own) )+/, '');
  return foods.flatMap((f, i) => (i === at ? [] : [i > at || f.inDish ? { ...f, partOf: name, inDish: undefined } : f]));
}
const SHELLED = '(?:shrimps?|prawns?|crabs?|legs?|claws?|clusters?|lobsters?|tails?|crawfish|crayfish|mussels?|clams?)';
const SHELL_WORDS: [RegExp, string][] = [
  [new RegExp(`\\b(${SHELLED})(?: meat)?,? \\(?(?:weighed )?(?:without|no|out of)(?: the| their| its)? shells?\\)?`, 'g'), ' $1 shelloff '],
  [new RegExp(`\\b(${SHELLED}),? \\(?(?:(?:still |weighed )?(?:in|with|including)(?: the| their| its)? shells?(?: on)?|shells?[- ]on|unpeeled)\\)?`, 'g'), ' $1 shellon '],
  [new RegExp(`\\b(?:shell[- ]on|unpeeled|in[- ]shell) (?=(?:[a-z]+ ){0,2}${SHELLED}\\b)`, 'g'), ' shellon '],
  [new RegExp(`\\b(?:peeled|shelled) (?=(?:[a-z]+ ){0,2}${SHELLED}\\b)`, 'g'), ' shelloff '],
  [new RegExp(`\\b(?:head[- ]on|with heads?(?: and shells?)?) (?=(?:[a-z]+ )?(?:shrimps?|prawns?)\\b)`, 'g'), ' headon '],
  [/\b(shrimps?|prawns?),? (?:with|in)(?: the| their)? heads?(?: and shells?)?(?: on)?\b/g, ' $1 headon '],
];

export function parseSaid(raw: string): SaidFood[] {
  const text = numbers(heardRight(raw).replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/(\d),(\d)/g, '$1.$2'));
  const blend = BLENDED.exec(text.replace(/[!?]|\.(?!\d)/g, ' ').trim());
  if (blend) {
    const drink = blend[2].replace('milk shake', 'milkshake');
    // Split runs of known ingredients: "banana milk" → banana, milk ("almond milk" stays one).
    const names = [...BLEND_ITEMS].sort((a, b) => b.length - a.length).join('|');
    const list = blend[3].replace(new RegExp(`\\b(${names})\\b(?=\\s+(?:${names})\\b)`, 'g'), '$1,');
    return parseSaid(list).map((f) => ({ ...f, partOf: drink }));
  }
  const inside: SaidFood[] = [];
  let t = ` ${text} `.replace(/[!?]|\.(?!\d)/g, ' ; ');
  // "A seafood boil containing…", "my bowl: …" list what's in it, the same as "with".
  t = t.replace(/\b(boil|bowl|hot ?pot|stir[- ]?fry|grill|platter|mezze|board)\s*(?::|-(?=\s)|,? (?:containing|contains|contained|that (?:had|has|contained)|which (?:had|has)|had|has|including|consisting of|made (?:up )?(?:of|with)|made from))\s+/g, '$1 with ');
  for (const [re, to] of SHELL_WORDS) t = t.replace(re, to);
  // "two eggs, no wait, three eggs": the correction replaces what came just before it.
  t = t.replace(/(?:^|[,;]|\band\b)(?:(?!,|;|\band\b).)*?[\s,]+(?:no wait|no sorry|sorry i mean|i mean|make that|scratch that)[\s,]+/g, ' , ');
  t = t.replace(HAD, (_, dish: string | undefined, what: string) => { inside.push(...parseSaid(what).map((f) => ({ ...f, inDish: dish ?? 'meal' }))); return ' '; });
  t = t.replace(FRIED_IN, (_, how: string, oil: string) => { inside.push({ text: oil.trim(), qty: null, unit: null, inDish: 'pan' }); return how; });
  // Skin changes the numbers of chicken; other "no …" / "without …" means it wasn't there, so it isn't added.
  t = t.replace(/\b(?:with(?: the| its)? skin|skin on)\b/g, 'skin on').replace(/\b(?:without|no)(?: the| any)? skin\b/g, 'skinless');
  t = t.replace(/\bwith (?:the )?bones?\b/g, 'bone in');
  const left: { what: string[]; before: string }[] = [];
  t = t.replace(/\b(?:without|with no|but no|and no|no|minus|hold) (?:any |added |the )?([a-z ]+?)(?=\s*(?:,|;|\band\b|\bwith\b|$))/g, (_, what: string, at: number) => { left.push({ what: what.split(/\bor\b/).map((x) => x.trim()).filter(Boolean), before: t.slice(0, at) }); return ' '; });
  const clean = keepDishes(t.replace(MADE, ' ').replace(DID, ' $1').replace(FILLER, ' ').replace(/\s+/g, ' ').trim().replace(FILLER, ' ').replace(VAGUE, ` ${OPEN} `)).replace(/\s+/g, ' ').trim();
  const foods = clean
    .split(/,|;|&|\band then\b|\bthen\b|\band\b|\b(?:along |together |served |topped )?with\b|\bplus\b|\balso\b|\bfollowed by\b|\balongside\b|\bon the side\b|\bas well as\b|\n/)
    .flatMap((p) => p.trim().replace(/^(?:the|my)\s+/, '').split(NEW_ITEM).flatMap((x) => x.split(new RegExp(`\\s(?=${OPEN})`))).map((x) => x.trim()).filter(Boolean)
      // "a" / "an" only start a new item after a word that ends a food, not "half a cup".
      .reduce<string[]>((acc, part) => { const prev = acc[acc.length - 1]; if (prev && /^(a|an)\s/.test(part) && /\b(half|quarter|about|around|roughly)$/.test(prev)) acc[acc.length - 1] = `${prev} ${part}`; else if (prev === OPEN) acc[acc.length - 1] = `${OPEN} ${part}`; else acc.push(part); return acc; }, []))
    .map((p) => p.trim())
    .filter((p) => p.replace(OPEN, '').trim().length > 1)
    .map((p0): SaidFood => {
      const open = p0.startsWith(OPEN);
      const p = openDishes(open ? p0.slice(1).trim() : p0);
      const m = LEAD.exec(p);
      if (!m) return { text: p, qty: null, unit: null };
      const [, n, sizeWord, unit, rest] = m;
      const qty = n == null || open ? null : WORDS[n] ?? Number(n.replace(',', '.'));
      // "2 eggs": the unit word is the food itself.
      const foodText = (rest || (unit ?? '')).trim();
      const u = unit && rest ? sing(unit) : null;
      // "3 egg whites": the egg is part of the food's name, not what it's counted in.
      const part = u === 'egg' ? /^(white|yolk)s?$/.exec(foodText)?.[1] : undefined;
      if (part) return { text: `egg ${part}`, qty: Number.isFinite(qty as number) ? qty : null, unit: null };
      const size = u ? toSize(sizeWord) : null;
      // "a bowl" is one; "cups of rice" and "slices of toast" don't say how many.
      const one = size && !/s$/.test(unit ?? '') ? 1 : null;
      // "large fries", "a small banana": the size of the food itself.
      const own = !u && /^(small|little|medium|regular|large|big) (?!rare\b|well\b|mac\b|gem\b|one\b|ones\b)([a-z].*)$/.exec(foodText);
      if (own && !open) return { text: own[2], qty: Number.isFinite(qty as number) ? qty : 1, unit: null, size: toSize(own[1]) };
      return { text: foodText || p, qty: Number.isFinite(qty as number) ? qty : open ? null : one, unit: u, ...(size && { size }) };
    })
    .map((f): SaidFood => {
      const shell: ShellId | undefined = /\bheadon\b/.test(f.text) ? 'whole' : /\bshellon\b/.test(f.text) ? 'shell' : /\bshelloff\b/.test(f.text) ? 'meat' : undefined;
      const text = shell ? f.text.replace(/\b(headon|shellon|shelloff)\b/g, ' ').replace(/\s+/g, ' ').trim() : f.text;
      // "2 crab legs", "1 lobster tail": counted by that piece, not by the whole animal.
      const piece = !f.unit && f.qty != null ? /\b(?:crab|lobster) (leg|claw|tail)s?$/.exec(text)?.[1] : undefined;
      return { ...f, text, ...(piece && { unit: piece }), ...(shell && { shell }) };
    })
    .filter((x) => x.text.length > 1 && !NOT_FOOD.test(x.text));
  // It belongs to the last food named before it, or to the only one there is.
  for (const l of left) {
    const said = foods.filter((f) => l.before.includes(f.text.split(' ').pop()!));
    const f = said[said.length - 1] ?? (foods.length === 1 ? foods[0] : undefined);
    if (f) f.without = [...(f.without ?? []), ...l.what];
  }
  return ownMix([...foods, ...inside]);
}
/** What's left when a phrase had no food in it. */
const NOT_FOOD = /^(?:it|them|that|this|my|the|and|too|as well|was|were|had|today|yesterday|now|there|food|meal|something|nothing|everything|stuff|on top|in it|really|very|nice|good|delicious|home|work|the side|me|one|yes|yeah|thanks|thank you|log|add|i|we)$/;

/** "pieces" → "piece", "glasses" → "glass", "cups" → "cup". */
const sing = (u: string) => (/(ss|sh|ch|x)es$/.test(u) ? u.slice(0, -2) : /ss$/.test(u) ? u : u.replace(/s$/, ''));

/** Words for the same serving: a drink's "glass" is its cup if it has no glass size; packet = pack. */
const SAME_AS: Record<string, string[]> = { stick: ['skewer'], skewer: ['stick'], glass: ['cup', '8 fl oz'], packet: ['small single serving bag', 'pack', 'package'], pack: ['small single serving bag', 'packet', 'package'], pot: ['container', 'carton'], biscuit: ['cookie', 'cracker'], cookie: ['biscuit'], cracker: ['biscuit'], bag: ['small single serving bag', 'single serving bag'], bowl: ['medium bowl', 'medium portion'] };

/** Other words for a measure: a rasher or strip of bacon is a slice, a tub or carton of yogurt its pot, a mug a cup. */
const SPOKEN: Record<string, string> = { rasher: 'slice', strip: 'slice', tub: 'pot', carton: 'pot', mug: 'cup' };

/** Eaten in cut pieces: "two pieces" is never two whole ones. */
const CUT_UP = /\b(plantain|dodo|yam|cassava|cocoyam|watermelon|pineapple|papaya|pawpaw|mango|cake|bread|pizza|pie|cheese)\b/;
const PIECE = /^(piece|pc|wing|drumstick|thigh|leg|breast|egg|ball|fillet|wrap|slice|scoop|can|bottle|glass|bowl|plate|handful|serving|portion|spoon|pot|bar|bag|pack|biscuit|cookie|cracker|muffin)/;

/** Grams for "qty unit" of this food, or null when we'd have to guess. */
export function gramsFor(food: Pick<Food, 'portions' | 'name'>, qty: number | null, unit: string | null, size?: Size | null): { grams: number; how: string } | null {
  const n = qty ?? 1;
  const u = SPOKEN[unit ?? ''] ?? unit ?? '';
  // "a small plate", "two big wraps", "medium": that size of the food's own serving.
  if (size) {
    const sized = (food.portions ?? []).filter((p) => new RegExp(`\\b${size}\\b`).test(p.label.toLowerCase()));
    const p = (u && sized.find((x) => x.label.toLowerCase().includes(u))) || (!u || u === 'portion' || u === 'serving' ? sized[0] : undefined);
    if (p) return { grams: Math.round(p.grams * n), how: `${n} × ${p.label}` };
    // Only one bowl, plate or glass on the record: a small or large one is never the same as a regular one.
    // The steps are the ones our own small/medium/large servings use (175/250/350 g, 200/300/400 g).
    if (size !== 'medium' && /^(bowl|plate|glass)$/.test(u)) {
      const portion = sized.find((x) => /\bportion\b/.test(x.label.toLowerCase()));
      if (portion && u !== 'glass') return { grams: Math.round(portion.grams * n), how: `${n} × ${portion.label}` };
      const one = gramsFor(food, 1, u);
      return one && { grams: Math.round((one.grams * (size === 'small' ? 0.7 : 1.35) * n) / 5) * 5, how: `${n} × 1 ${size} ${u} (typical)` };
    }
  }
  const direct: Record<string, number> = { g: 1, gram: 1, kg: 1000, kilo: 1000, kilogram: 1000, oz: 28.35, ounce: 28.35, lb: 453.6, pound: 453.6, ml: 1, millilitre: 1, milliliter: 1, l: 1000, litre: 1000, liter: 1000 };
  if (direct[u] != null) return { grams: Math.round(n * direct[u]), how: `${n} ${u}` };
  const portions = food.portions ?? [];
  // "one" cheese is a slice, not a cracker-size slice; "one" chocolate is a bar, not a miniature.
  const MINI = /piece\/slice|slice\/chunk|section|\bbaby\b|\bnew potato\b|any size|miniature|\bmini\b|fun size|cracker-size|cocktail|bite size|snack size|^1 (fry|chip|shoestring|crisp)\b|cubic inch/;
  // What's in brackets describes the serving, it isn't the serving: "1 half pizza (4 slices)" is not a slice.
  const bare = (l: string) => l.toLowerCase().replace(/\s*\([^)]*\)/g, '');
  const find = (re: RegExp) => portions.find((p) => re.test(bare(p.label)) && !MINI.test(p.label.toLowerCase())) ?? portions.find((p) => re.test(bare(p.label)));
  const holds = u && !portions.some((p) => new RegExp(`\\b${u}`).test(bare(p.label))) ? portions.map((p) => ({ p, n: Number(new RegExp(`\\((\\d+) ${u}(?:e?s)?\\)`).exec(p.label.toLowerCase())?.[1]) })).find((x) => x.n > 0) : undefined;
  if (holds) return { grams: Math.round((holds.p.grams / holds.n) * n), how: `${n} × 1 ${u}` };
  let p;
  if (/^cup/.test(u)) p = find(/\bcup\b/);
  else if (/^(tbsp|tablespoon|tsp|teaspoon)/.test(u)) {
    // Spoons and cups are fixed volumes: three teaspoons to a tablespoon, sixteen tablespoons to a cup.
    const big = /^t(bsp|able)/.test(u);
    const one = (re: RegExp, size: number) => { const x = find(re); return x ? x.grams / (Number(/^(\d+(?:\.\d+)?)\s/.exec(x.label)?.[1]) || 1) / size : null; };
    const own = big ? one(/tbsp|tablespoon/, 3) ?? one(/tsp|teaspoon/, 1) ?? one(/^[\d.]+ cup(?!s? (?:pieces|sliced|chopped))/, 48) : one(/tsp|teaspoon/, 1) ?? one(/tbsp|tablespoon/, 3) ?? one(/^[\d.]+ cup(?!s? (?:pieces|sliced|chopped))/, 48);
    // Soups, stews and sauces pour like water: 15 ml in a tablespoon is about 15 g.
    const tsp = own ?? (/\b(stew|soup|sauce|gravy|curry|dal|broth)\b/i.test(food.name) ? 5 : null);
    return tsp ? { grams: Math.round(tsp * (big ? 3 : 1) * n) || 1, how: `${n} × 1 ${big ? 'tablespoon' : 'teaspoon'}` } : null;
  }
  // West African household measures: cooking/serving/stew spoon, milk tin.
  else if (/^(cooking|serving|stew) spoon$|^spoon$/.test(u)) p = find(/cooking spoon/) ?? (u === 'spoon' ? find(/\bspoon\b/) : undefined);
  else if (/tin$/.test(u)) p = find(/\btin\b/);
  // A named unit ("2 slices", "a stick") only uses that unit's own size: never another serving (a slice isn't a wrap).
  else if (/^(piece|pc)/.test(u)) p = find(/\bpiece\b/) ?? find(CUT_UP.test(food.name.toLowerCase()) ? /\bslice\b/ : /\b(medium|whole|1 (?!cup|tbsp|tsp|oz|plate|bowl|wrap|ladle)\w+)\b/);
  else if (PIECE.test(u) || /^(stick|skewer|ladle|claw|tail)/.test(u)) p = (u === 'slice' ? find(/\b(medium|regular)\b.*\bslice/) : undefined) ?? find(new RegExp(`\\b${u}`)) ?? SAME_AS[u]?.map((x) => find(new RegExp(`\\b${x}`))).find(Boolean);
  // A named piece comes in its medium size ("2" thighs → 2 medium thighs); plain sizes keep the record's own order (eggs: large).
  // Servings that say how many they hold ("1 serving (2)" of boiled eggs): count items, not servings.
  else if (!u && qty != null && portions.some((x) => /\(\d+\)/.test(x.label))) p = portions.find((x) => /\(\d+\)/.test(x.label) && !/small|large/i.test(x.label)) ?? portions.find((x) => /\(\d+\)/.test(x.label));
  else if (!u && qty != null) p = find(new RegExp(`^1 ${food.name.toLowerCase().split(/[ ,]/).map((w) => w.replace(/[^a-z]/g, '')).filter(Boolean).pop()?.replace(/s$/, '') || '-'}s?$`)) ?? (/^eggs?\b/i.test(food.name) ? find(/^1 large\b/) : undefined) ?? find(/^1 (medium|regular)\b(?!.*\b(slice|cup)\b)/) ?? find(/^1 small\/regular\b/) ?? portions.find((x) => /\b(piece|medium|whole|large|fruit)\b/.test(x.label.toLowerCase()) && !/^1 (cup|tbsp|tsp|oz)\b/.test(x.label.toLowerCase()) && !MINI.test(x.label.toLowerCase())) ?? find(/^1 (?!cup|tbsp|tsp|tablespoon|teaspoon|oz|fl|linear|cubic|slice|inch)\w+/);
  else if (!u) p = find(/serving|medium|piece/) ?? portions.find((x) => x.grams >= 25 && x.grams <= 400);
  // A drink's can, bottle or glass, or a bowl of cereal: the usual size of that measure for this kind of food.
  if (!p && u && /^(can|bottle|glass|cup|bowl)$/.test(u) && 'source' in food) p = measuresFor(food as Food).find((m) => new RegExp(`^1 (medium )?${u}\\b`, 'i').test(m.label));
  // "2 slices of pizza" with no word for the slice in the record: its medium piece. A pat of butter is 5 g on every table.
  if (!p && u === 'slice' && /pizza/i.test(food.name)) p = find(/piece, medium/) ?? find(/piece, large|piece, nfs/);
  if (!p && u === 'pat' && /^(butter|margarine)/i.test(food.name)) p = { label: '1 pat', grams: 5 };
  // "A smoothie", "a latte" with no size: one usual glass, not the shop's largest (864 g).
  if (p && !u && !size && 'source' in food) { const one = usualServing(food as Food); if (p.grams > one.grams * 2.2 && /smoothie|shake/i.test(food.name)) p = one; }
  if (!p) return null;
  // "2 tbsp = 32 g" means one tablespoon is 16 g; "0.5 fillet = 178 g" means a fillet is 356 g.
  const held = !u && qty != null ? Number(/\((\d+)\)/.exec(p.label)?.[1]) || 1 : 1;
  const per = p.grams / (Number(/^(\d+(?:\.\d+)?)\s/.exec(p.label)?.[1]) || 1) / held;
  const label = /^1\s/.test(p.label) || !/^\d/.test(p.label) ? p.label : `1 ${singular(p.label.replace(/^[\d.]+\s/, ''))}`;
  return { grams: Math.round(per * n), how: `${n} × ${label}` };
}

/** "tbsp" stays; "pieces" → "piece", "chips" → "chip" (first word only). */
const singular = (label: string) => label.replace(/^(\w+?)(es|s)\b/, (w, stem: string, end: string) => (/(tbsp|tsp|oz|fl)$/.test(w) ? w : end === 'es' && /(ch|sh|x|ss)$/.test(stem) ? stem : stem + (end === 'es' ? 'e' : '')));

/** The said foods in the shape the scan results screen uses (amounts filled in later). */
export function asRecognition(said: SaidFood[]): RecognitionResult {
  return {
    isFood: said.length > 0, photoQuality: 'fair', note: '',
    items: said.map((s) => ({
      name: s.text, localName: '', cuisine: '', searchQueries: [s.text], state: 'na', estimatedGrams: 0, confidence: 'medium',
      method: 'none', size: 'medium', gramsLow: 0, gramsHigh: 0, hidden: [], ingredients: [],
    })),
  };
}

/** An answer like "three", "2 pieces", "150 grams" or "a cup" → number and unit. */
export function parseAmount(answer: string): { qty: number | null; unit: string | null; size?: Size } {
  const t = numbers(heardRight(answer)).replace(/(\d),(\d)/g, '$1.$2');
  const size = toSize(new RegExp(`\\b${SIZE_WORD}\\b`).exec(t)?.[1]);
  const m = new RegExp(`(?:^|\\s)(\\d+(?:[.,]\\d+)?|(?:${Object.keys(WORDS).join('|')})\\b)\\s*(?:${SIZE_WORD}\\s+)?(?:${UNIT}\\b)?`, 'i').exec(t);
  const unitOnly = new RegExp(`\\b${UNIT}\\b`).exec(t)?.[1];
  // "medium", "a big one", "small plate": one of that size.
  if (!m) return { qty: size ? 1 : null, unit: unitOnly ? sing(unitOnly) : null, ...(size && { size }) };
  const qty = WORDS[m[1]] ?? Number(m[1].replace(',', '.'));
  return { qty: Number.isFinite(qty) ? qty : null, unit: m[3] ? sing(m[3]) : null, ...(size && { size }) };
}

/**
 * The amount this person logged last time for this food (their own number, not a guess), so we
 * don't ask again what we already know. Planned meals don't count.
 */
export function lastAmount(entries: { foodId: string; food: { name: string }; grams: number; loggedAt: number; planned?: boolean }[], food: { id?: string; name: string }): number | null {
  let best: { grams: number; loggedAt: number } | null = null;
  for (const e of entries) {
    if (e.planned || !(e.grams > 0)) continue;
    if ((food.id && e.foodId === food.id) || e.food.name === food.name) if (!best || e.loggedAt > best.loggedAt) best = e;
  }
  return best ? best.grams : null;
}

/** How often this food was eaten in the 30 days up to `today`, and the last day it was eaten (planned food doesn't count). */
export function foodHistory(entries: { foodId: string; food: { name: string }; date: string; planned?: boolean }[], food: { id?: string; name: string }, today: string): { times: number; last: string | null } {
  const from = new Date(`${today}T12:00:00`); from.setDate(from.getDate() - 29);
  const start = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(from.getDate()).padStart(2, '0')}`;
  let times = 0; let last: string | null = null;
  for (const e of entries) {
    if (e.planned || e.date > today) continue;
    if (!((food.id && e.foodId === food.id) || e.food.name === food.name)) continue;
    if (e.date >= start) times++;
    if (!last || e.date > last) last = e.date;
  }
  return { times, last };
}

/**
 * The question to ask when no amount was said, in the way this food is really served
 * (West African measures from docs/portions.md): soups by portion or ladle, swallows by the wrap,
 * rice and porridge by the plate or cooking spoon, moi moi / akara / puff puff counted.
 * `unit` is what a bare number in the answer counts.
 */
/** "muffin" → "muffins", "boiled egg" → "boiled eggs"; names already plural or uncountable stay. */
export function pluralOf(name: string): string {
  return name.replace(/(\w+)$/, (w) => (/(s|puff|chin|moi|akara|sushi|rice|bread|meat|fish|tofu)$/.test(w) ? w : /(ch|sh|x)$/.test(w) ? `${w}es` : /[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`));
}

export function questionFor(food: Pick<Food, 'portions'>, name: string): { q: string; many: string; unit: string | null } {
  const labels = (food.portions ?? []).map((p) => p.label.toLowerCase());
  const has = (re: RegExp) => labels.some((l) => re.test(l));
  const sized = (noun: string) => has(new RegExp(`^1 (small|medium|large) ${noun}`));
  // Things people count by name: "two moi moi", "five akara", "three puff puff".
  if (has(/^1 (piece \(ball\)|wrap \(milk-tin size\))/)) {
    const unit = has(/^1 wrap/) ? 'wrap' : 'piece';
    const many = `How many ${name}?`; return { q: many, many, unit };
  }
  if (sized('portion')) {
    const many = `How much ${name} did you have: a small, medium or large portion?`;
    const by = has(/ladle/) ? 'ladle' : has(/cooking spoon/) ? 'cooking spoon' : null;
    return { q: by ? `${many} Or say how many ${by}s.` : many, many, unit: by };
  }
  if (sized('wrap')) { const many = `How many wraps of ${name}?`; return { q: `${many} You can add small, medium or large.`, many, unit: 'wrap' }; }
  if (sized('plate')) {
    const many = `How much ${name}: a small, medium or large plate?`;
    return { q: `${many} Or say how many cooking spoons.`, many, unit: 'plate' };
  }
  if (sized('bowl')) { const many = `How much ${name}: a small, medium or large bowl?`; return { q: many, many, unit: 'bowl' }; }
  // Dishes made from eggs: by how many eggs went in.
  if (has(/^1 egg$/) && !/\beggs?\b/.test(name)) { const many = `How many eggs went into your ${name}?`; return { q: many, many, unit: null }; }
  // Counted things: burgers, tacos, dumplings, sandwiches.
  if (has(/^1 (item|hamburger|burger|cheeseburger|sandwich|taco|dumpling|wrap sandwich|spring roll|kebab)\b/)) { const many = `How many ${pluralOf(name)}?`; return { q: many, many, unit: null }; }
  // Drinks: by the glass or cup, or ml.
  if (DRINK.test(name) && has(/\b(glass|cup|fl oz|can|bottle)\b/)) {
    const many = `How much ${name} did you drink: a glass, a cup, or how many ml?`;
    return { q: many, many, unit: has(/\bglass\b/) ? 'glass' : has(/\bcup\b/) ? 'cup' : has(/\bcan\b/) ? 'can' : has(/\bbottle\b/) ? 'bottle' : null };
  }
  // Spreads, oils, sugar, sauces: by the spoon.
  if (SPOONED.test(name) && has(/\b(tbsp|tablespoon|tsp|teaspoon)\b/)) {
    const many = `How many spoons of ${name}: teaspoons or tablespoons?`;
    return { q: many, many, unit: has(/\b(tbsp|tablespoon)\b/) ? 'tablespoon' : 'teaspoon' };
  }
  // Sliced foods (cake, bread, pizza...): by the slice.
  if (has(/^1 (\w+ )*slices?\b/) && SLICED.test(name)) {
    const many = `How many slices of ${name}?`;
    return { q: many, many, unit: 'slice' };
  }
  // Packaged things: pots, bars, bags, packs; baked goods by the piece.
  const packWord = ['pot', 'container', 'bar', 'bag', 'pack', 'biscuit', 'muffin', 'cookie', 'cracker'].find((w) => has(new RegExp(`^1 (small |medium |large |super |individual )?${w}\\b`)))?.replace('container', 'pot');
  if (packWord) { const many = new RegExp(`\\b${packWord}s?$`).test(name) ? `How many ${pluralOf(name)}?` : `How many ${packWord === 'bag' ? 'bags' : packWord + 's'} of ${name}?`; return { q: many, many, unit: packWord }; }
  // Fruit, eggs, potatoes...: counted, in their size.
  if (has(/^1 (small|medium|large|extra large)$/)) {
    const many = `How many ${pluralOf(name)}?`;
    return { q: `${many} You can say small, medium or large.`, many, unit: null };
  }
  // Counted by name: "1 banana", "1 fruit", "1 medium thigh" → "How many bananas?", "How many chicken thighs?"
  const word = name.split(/\s+/).pop()!.replace(/s$/, '');
  if (word.length > 2 && has(new RegExp(`^1 (small |medium |large )?(${word}|fruit|whole)s?$`))) {
    const plural = name.replace(/(\w+)$/, (w) => (/s$/.test(w) ? w : /(ch|sh|x)$/.test(w) ? `${w}es` : `${w}s`));
    const many = `How many ${plural}?`;
    return { q: has(/^1 (small|medium|large) /) ? `${many} You can say small, medium or large.` : many, many, unit: null };
  }
  const unitP = labels.find((l) => /\b(piece|wing|drumstick|thigh|leg|slice|egg|ball|fillet|wrap|stick|plate|bowl)\b/.test(l));
  const unit = unitP ? /\b(piece|wing|drumstick|thigh|leg|slice|egg|ball|fillet|wrap|stick|plate|bowl)\b/.exec(unitP)![1] : null;
  if (unit) {
    const many = /(wing|drumstick|thigh|leg|egg|ball|fillet)/.test(unit) && name.includes(unit) ? `How many ${name}?` : `How many ${unit === 'piece' ? 'pieces' : `${unit}s`} of ${name}?`;
    return { q: many, many, unit };
  }
  // Anything else: give this food's own servings as examples, never ones it doesn't have.
  const examples = (food.portions ?? []).map((p) => spokenServing(p.label)).filter((x): x is string => !!x).slice(0, 2);
  const many = `How much ${name}?`;
  return { q: `${many} ${examples.length ? `For example ${examples.join(' or ')}, or grams.` : 'Say how many grams.'}`, many, unit: null };
}

const DRINK = /\b(juice|milk|carbonated|soda|fizzy|tea|coffee|cola|coke|soda|drink|water|beer|wine|malt|smoothie|lemonade|zobo|kunu|fanta|sprite|pepsi|yoghurt drink|yogurt drink|shake)\b/;
const SPOONED = /\b(butter|margarine|oil|honey|sugar|jam|marmalade|syrup|mayonnaise|mayo|ketchup|sauce|spread|nutella|peanut butter|salad cream|cream cheese|milo|bournvita|ovaltine|cocoa)\b/;
const SLICED = /\b(cake|bread|toast|pizza|loaf|cheesecake|gateau|pie|ham|cheese|watermelon|pineapple|pawpaw|papaya)\b/;

/** A serving label read naturally ("1 cup, chopped" → "1 cup", "0.5 fillet" → "half a fillet"), or null if odd. */
function spokenServing(label: string): string | null {
  const l = label.toLowerCase().replace(/\s*\(.*?\)/g, '').replace(/,.*$/, '').trim();
  if (/guideline|cubic|nlea|yield|any size|unit|container\b.*oz|miniature|cocktail|^1 (fry|shoestring|chip|straight cut|crisp)\b/.test(l) || !l) return null;
  return l.replace(/^0\.5 /, 'half a ').replace(/^0\.25 /, 'a quarter ');
}

/**
 * This food's servings in the order people use them (slices, wraps, ladles, glasses before cups
 * and ounces), each with the weight of ONE ("2 tbsp = 32 g" → tablespoon, 16 g). Odd ones are left out.
 */
export function naturalServings(food: Pick<Food, 'portions'>): { name: string; per: number }[] {
  const seen = new Set<string>();
  return (food.portions ?? [])
    .map((p) => {
      const n = Number(/^(\d+(?:\.\d+)?)\s/.exec(p.label)?.[1]) || 1;
      const name = spokenServing(p.label.replace(/^[\d.]+\s+/, '1 '))?.replace(/^1 /, '');
      return name && p.grams > 0 ? { name: n === 1 ? name : singular(name), per: p.grams / n, rank: NATURAL.findIndex((re) => re.test(name)) } : null;
    })
    .filter((x): x is { name: string; per: number; rank: number } => !!x && !seen.has(x.name) && !!seen.add(x.name))
    .sort((a, b) => (a.rank < 0 ? 99 : a.rank) - (b.rank < 0 ? 99 : b.rank))
    .map(({ name, per }) => ({ name, per }));
}
const NATURAL = [/^medium/, /^(small|large)/, /\b(slice|wrap|ladle|portion|plate|glass|pot|bar|bag|pack|piece|stick|biscuit|muffin|egg|fruit|wing|drumstick|thigh|fillet|breast)\b/, /cooking spoon/, /\b(tbsp|tablespoon|tsp|teaspoon)\b/, /\bcup\b/, /\boz\b/];

// ---------------------------------------------------------------------------
// Asking how meat and fish were cooked — only when it wasn't said and it changes the numbers.

const PARTS = /\b(breast|thigh|drumstick|leg|wing)s?\b/;
const METHODS: [RegExp, string][] = [
  [/\b(fried|deep[- ]fried|fry)\b/, 'fried'], [/\b(grilled|grill|barbecued|bbq|suya|charcoal)\b/, 'grilled'],
  [/\b(roast|roasted|baked|oven)\b/, 'roasted'], [/\b(boiled|stewed|stew|peppered|pepper soup|cooked in soup|in soup|steamed|poached)\b/, 'stewed'],
  [/\b(smoked)\b/, 'smoked'], [/\b(dried|dry)\b/, 'dried'],
];
const FISH = /\b(tilapia|catfish|mackerel|titus|croaker|salmon|cod|tuna|sardines?|herring|stockfish|panla|bonga|snapper|hake|whiting|trout|haddock|sole|mullet|bass)\b/;
const CHICKEN_ONLY = /^(?:(?:fried|grilled|roast(?:ed)?|baked|boiled|stewed|peppered|barbecued|bbq|chicken|pieces?|of|the|some|with|skin|without|skinless|and|breasts?|thighs?|drumsticks?|legs?|wings?)\s*)+$/;
const FISH_ONLY = new RegExp(`^(?:(?:fried|grilled|roast(?:ed)?|baked|boiled|stewed|smoked|dried|steamed|fish|pieces?|of|the|some|whole|${FISH.source.slice(3, -3)})\\s*)+$`);

const methodOf = (t: string) => METHODS.find(([re]) => re.test(t))?.[1] ?? null;
const skinOf = (t: string): boolean | null => (/\b(no skin|without (the )?skin|skinless|skin off|removed the skin|didn'?t eat the skin)\b/.test(t) ? false : /\b(with (the )?skin|skin on|ate the skin|skin eaten|yes)\b/.test(t) ? true : null);

export type DetailKind = 'chicken' | 'fish' | 'rice' | 'egg' | 'pasta' | 'smoothie';
const RICE_ONLY = /^(?:(?:some|the|plain|a|bowl|plate|cup|of|cooked|boiled|white)\s*)*rice$/;
const EGG_ONLY = /^(?:(?:some|the|a|an|two|three|of)\s*)*eggs?$/;
const PASTA_ONLY = /^(?:(?:some|the|a|bowl|plate|of)\s*)*(pasta|spaghetti|noodles|macaroni)$/;
const SMOOTHIE_ONLY = /^(?:(?:a|some|the|my|glass|cup|of)\s*)*(smoothie|shake|protein shake)$/;

/** A question to ask before the amount, when a food was said without what changes its numbers. */
export function detailQuestion(said: string): { kind: DetailKind; q: string } | null {
  const t = said.toLowerCase().trim();
  if (RICE_ONLY.test(t)) return { kind: 'rice', q: 'Which rice: white, brown, basmati, fried or coconut rice?' };
  if (EGG_ONLY.test(t)) return { kind: 'egg', q: 'How were the eggs cooked: boiled, fried, scrambled or poached?' };
  if (PASTA_ONLY.test(t)) return { kind: 'pasta', q: `Was it plain ${PASTA_ONLY.exec(t)![1]}, or a dish? Say for example “plain”, “bolognese” or “with tomato sauce”.` };
  if (SMOOTHIE_ONLY.test(t)) return { kind: 'smoothie', q: 'What went in it? For example “banana, milk and oats”.' };
  if (/\bchicken\b/.test(t) && CHICKEN_ONLY.test(t)) {
    const need = [!PARTS.test(t) && 'which part (breast, thigh, drumstick or wing)', !methodOf(t) && 'how it was cooked (fried, grilled, roasted or boiled)', skinOf(t) === null && 'did you eat the skin'].filter(Boolean) as string[];
    return need.length >= 2 || (need.length === 1 && !need[0].startsWith('did')) ? { kind: 'chicken', q: `For the chicken: ${need.join(', ')}?` } : null;
  }
  if (/\b(fish|tilapia|catfish|mackerel|titus|croaker|salmon|cod|sardines?|herring|bonga|snapper|hake|whiting|trout)\b/.test(t) && FISH_ONLY.test(t)) {
    const need = [!FISH.test(t) && 'which fish (for example tilapia, catfish, mackerel or croaker)', !methodOf(t) && 'was it fried, grilled, smoked or boiled'].filter(Boolean) as string[];
    return need.length ? { kind: 'fish', q: `For the fish: ${need.join(', and ')}?` } : null;
  }
  return null;
}

/** The search to run once the person answered the detail question. */
export function detailQuery(kind: DetailKind, said: string, answer: string): string[] {
  const t = `${said} ${answer}`.toLowerCase();
  const a = answer.toLowerCase().replace(/[.!?,]/g, ' ').trim();
  if (kind === 'rice') { const type = /\b(brown|jollof|fried|coconut|basmati|jasmine|ofada|white)\b/.exec(a)?.[1] ?? 'white'; return type === 'jollof' || type === 'fried' || type === 'coconut' || type === 'ofada' ? [`${type} rice`] : [`rice ${type} cooked`, `${type} rice cooked`, 'rice white cooked']; }
  if (kind === 'egg') { const m = /\b(boiled|fried|scrambled|poached|omelette)\b/.exec(a)?.[1] ?? 'boiled'; return m === 'omelette' ? ['omelette'] : [`egg ${m}`, `egg whole ${m}`, `${m} egg`]; }
  if (kind === 'pasta') { const base = /(pasta|spaghetti|noodles|macaroni)/.exec(said.toLowerCase())?.[1] ?? 'pasta'; return /\bplain\b/.test(a) || !a ? [`${base} cooked`, `${base} plain cooked`] : [`${base} ${a}`, a]; }
  if (kind === 'smoothie') return [];
  if (kind === 'chicken') {
    const part = PARTS.exec(t)?.[1] ?? 'breast';
    const part2 = part === 'leg' ? 'drumstick' : part;
    const m = methodOf(t) ?? 'roasted';
    const skin = skinOf(answer.toLowerCase()) ?? skinOf(said.toLowerCase());
    const sk = skin === null ? '' : skin ? ' skin eaten' : ' skin not eaten';
    const how = m === 'fried' ? (skin === false ? ' fried coated prepared skinless' : ' fried coated skin coating eaten') : m === 'grilled' ? ` grilled without sauce${sk}` : m === 'stewed' ? ` stewed${sk}` : ` baked broiled or roasted${sk}`;
    return [`chicken ${part2}${how}`, `chicken ${part2} ${m === 'roasted' ? 'roasted' : m}`, `chicken ${m === 'roasted' ? 'roasted' : m}`];
  }
  const species = (FISH.exec(t)?.[1] ?? 'fish').replace(/^titus$/, 'mackerel').replace(/^(stockfish|panla)$/, 'cod dried salted').replace(/s$/, '');
  const m = methodOf(t);
  const how = m === 'stewed' ? 'boiled' : m ?? '';
  return [`${species} ${how}`.trim(), `fish ${species} ${how}`.trim(), how ? `fish ${how}` : `fish ${species}`];
}

/** For a soup with no meat or fish said: ask once, since the protein mostly comes from them. */
export const soupProteinQuestion = (food: Pick<Food, 'portions'>, name: string): string | null =>
  (food.portions ?? []).some((p) => /^1 medium portion/.test(p.label) && p.grams >= 180) ? `Any meat or fish in the ${name}? Say for example “2 pieces of beef”, or “no”.` : null;

/** Same food, weighed with its bones: the measured bone-in record for it, when the tables have one. */
export function boneInQuery(name: string): string[] | null {
  const n = name.toLowerCase();
  if (/with bone|weighed with/.test(n)) return null;
  const chicken = /\bchicken\b/.test(n);
  const fish = FISH.exec(n)?.[1] ?? (/\bfish\b/.test(n) ? 'fish' : null);
  if (!chicken && !fish && !/\b(lamb|mutton|pork|turkey|beef)\b/.test(n)) return null;
  const animal = chicken ? 'chicken' : fish ?? /\b(lamb|mutton|pork|turkey|beef)\b/.exec(n)![1];
  const part = chicken ? (/\bwing/.test(n) ? 'wing quarter' : /\b(thigh|leg)/.test(n) ? 'leg quarter' : /\bdrumstick/.test(n) ? 'drumsticks' : /\bbreast/.test(n) ? 'breast' : '') : '';
  const m = methodOf(n);
  const how = m === 'fried' ? (chicken ? 'deep-fried' : 'fried') : m === 'grilled' ? 'grilled' : m === 'stewed' ? (chicken ? 'casseroled' : 'steamed') : m === 'roasted' ? 'roasted' : '';
  const q = (...w: string[]) => `${animal} ${w.join(' ')} with bone`.replace(/\s+/g, ' ').trim();
  return [...new Set([q(part, how), q(how), q(part), q()])];
}
