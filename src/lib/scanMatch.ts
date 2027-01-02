/**
 * Picks the database record that really is the food a photo (or a voice) named. Search is built for people
 * browsing, who like to see "Sweet potato balls" under "sweet potato"; a scan needs the plain food that was on
 * the plate, in the state it was in, without extras nobody saw. Checked against 5,000 plates weighed on a scale.
 */
import { isCurated, searchFoods, searchPool } from './foods';
import { addsMore, same, words } from './nameFit';
import { resolve } from './searchOrder';
import { SIMPLE_GROUPS } from './foodKind';
import type { CookingMethod } from './recognition';
import type { CustomFood, Food } from './types';

// ---- Photo scans -----------------------------------------------------------

/** Everyday foods whose plain record has a table name a search doesn't reach first. */
const ALSO: Record<string, string> = {
  'boiled egg': 'Boiled eggs',
  'egg white': 'Egg, white, cooked, no added fat', 'bell pepper': 'Peppers, sweet, red, raw', 'sweet potato': 'Sweet potato, baked, no added fat', granola: 'Cereal, granola',
  'white bean': 'Beans, white, mature seeds, cooked, boiled, without salt', 'green bean': 'Beans, snap, green, cooked, boiled, drained, without salt', mayonnaise: 'Mayonnaise, regular', bulgur: 'Bulgur, no added fat',
  fish: 'Fish, white, mixed species, NFS', 'mixed fish': 'Fish, white, mixed species, NFS', 'beef stew': 'Stew, beef', oatmeal: 'Oatmeal, NFS', falafel: 'Falafel, home-prepared', 'corn on the cob': 'Corn, fresh, cooked, no added fat', 'caesar salad': 'Caesar salad, with romaine, no dressing',
  bacon: 'Pork, cured, bacon, pre-sliced, cooked, pan-fried', 'cooking oil': 'Vegetable oil, NFS',
  vinaigrette: 'Salad dressing, home recipe, vinegar and oil', 'vinaigrette dressing': 'Salad dressing, home recipe, vinegar and oil', 'salad dressing vinaigrette': 'Salad dressing, home recipe, vinegar and oil',
  'salad dressing': 'Salad dressing, NFS, for salads', dressing: 'Salad dressing, NFS, for salads', 'caesar dressing': 'Salad dressing, caesar dressing, regular', 'mixed green salad': 'Mixed salad greens, raw', 'mixed salad green': 'Mixed salad greens, raw', 'mixed green': 'Mixed salad greens, raw',
  'roasted potatoes': 'Potato, roasted, NFS', 'roasted baby potatoes': 'Potato, roasted, NFS', 'roasted potato': 'Potato, roasted, NFS', 'mixed vegetable': 'Vegetables, stew type, cooked, no added fat', 
  'roasted potato and sweet potato': 'Potato, roasted, NFS', 'cheese pizza square': 'Pizza, cheese, from restaurant or fast food, NS as to type of crust', 'cheese pizza': 'Pizza, cheese, from restaurant or fast food, NS as to type of crust',
  'breaded chicken cutlet': 'Chicken breast tenders, breaded, cooked, microwaved', 'baked breaded chicken cutlet': 'Chicken breast tenders, breaded, cooked, microwaved',
  // Eggs scrambled into a tomato and pepper base: an egg dish, not a sauce.
  'egg sauce': 'Egg omelet or scrambled egg, with tomatoes, fat added', 'nigerian egg sauce': 'Egg omelet or scrambled egg, with tomatoes, fat added', 'egg stew': 'Egg omelet or scrambled egg, with tomatoes, fat added', 'nigerian egg stew': 'Egg omelet or scrambled egg, with tomatoes, fat added', 'tomato egg sauce': 'Egg omelet or scrambled egg, with tomatoes, fat added', 'tomato egg stew': 'Egg omelet or scrambled egg, with tomatoes, fat added', 'egg and tomato sauce': 'Egg omelet or scrambled egg, with tomatoes, fat added', 'fried egg sauce': 'Egg omelet or scrambled egg, with tomatoes, fat added', 'scrambled egg and tomato': 'Egg omelet or scrambled egg, with tomatoes, fat added', 'scrambled egg with tomato and pepper': 'Egg omelet or scrambled egg, with tomatoes, fat added',
  'hash brown': 'Potatoes, hash brown, refrigerated, prepared, pan-fried in canola oil',
  // Potatoes cut up and fried in a pan. French fries are deep-fried, another record.
  ...Object.fromEntries(['home fries', 'pan-fried potatoes', 'pan-fried potato', 'pan fried potatoes', 'pan fried potato', 'skillet potatoes', 'breakfast potatoes'].map((n) => [n, 'Potato, home fries, NFS'])),
  ...Object.fromEntries(['ham and pineapple pizza', 'pizza with ham and pineapple'].map((n) => [n, 'Hawaiian pizza'])),
  ...Object.fromEntries(['zucchini and yellow squash', 'yellow squash and zucchini'].map((n) => [n, 'Summer squash, yellow or green, fresh, cooked, fat added, NS as to fat type'])),
  'pickled cucumber': 'Pickles, NFS', 'pickled onion': 'Onions, pickled, drained', 'pickled red onion': 'Onions, pickled, drained',
  // Vegetables fried in a little oil: the plain kind, not a red, Chinese or pickled one nobody saw.
  ...Object.fromEntries(['stir-fried broccoli', 'sautéed broccoli'].map((n) => [n, 'Broccoli, fresh, cooked, fat added, NS as to fat type'])),
  ...Object.fromEntries(['stir-fried cabbage', 'sautéed cabbage', 'fried cabbage'].map((n) => [n, 'Cabbage, green, cooked with oil'])),
  ...Object.fromEntries(['stir-fried green beans', 'sautéed green beans'].map((n) => [n, 'Green beans, fresh, cooked, fat added, NS as to fat type'])),
};
const key = (s: string) => words(s.replace(/\([^)]*\)/g, ' ')).join(' ');
let plain: Map<string, string> | null = null;
const found = new Map<string, Food | undefined>();
let builtOn: unknown;
/** The plain record for an everyday food, by its everyday name. Looked up only when asked for, then remembered. */
function everyday(name: string): Food | undefined {
  plain ??= new Map([...SIMPLE_GROUPS.flatMap((g) => g.foods).map((e): [string, string] => [key(e.split('=')[0]), e]), ...Object.entries(ALSO).map(([n, rec]): [string, string] => [key(n), `${n}=${rec}`])]);
  // More foods arrive a moment after the first ones: look again then.
  const pool = searchPool();
  if (pool !== builtOn) { builtOn = pool; found.clear(); }
  const k = key(name), entry = plain.get(k);
  if (!entry) return undefined;
  if (!found.has(k)) { const r = resolve(entry); found.set(k, r && !r.near ? r.food : undefined); }
  return found.get(k);
}

const VERSION = /\b(pickled|salted|light|lite|diet|low[- ]?fat|reduced[- ]?fat|fat[- ]free|nonfat|low[- ]calorie|sugar[- ]free|imitation|substitute|meatless|lard|dripping|school|babyfood|infant|dehydrated|powder|flour|concentrate|as ingredient|for use on|creamed|stuffed|breaded|battered|candied|canned in syrup|in syrup|unprepared|gluten[- ]free|whole wheat|from pre-cooked|takeaway|duchesse|country fried)\b/g;
/** Something made from the food rather than the food: only when it was named. */
const MADE = /\b(dressing|sauce|soup|juice|gravy|dip|spread|sandwich|burger|pie|cake|pudding|bread|chips|crisps|crackers?|snacks?|cereal|bars?|candy|candies|ice cream|syrup|jam|oil|paste|roll|wrap|salad|casserole|balls?|eel|roe|skin only|separable fat|no cheese|gelatin|baby food|separable lean|instant|flavou?red)\b/g;
const DRY = /\b(raw|dry|uncooked)\b/i;
const HOW = /\b(pan[- ]seared|deep[- ]fried|stir[- ]fried|pan[- ]fried|fried|grilled|broiled|roasted|baked|boiled|steamed|stewed|smoked|braised)\b/gi;
const LIKE: Record<CookingMethod, string[]> = {
  fried: ['fried', 'pan-fried'], 'deep-fried': ['fried', 'deep-fried'], 'stir-fried': ['stir-fried', 'fried'], grilled: ['grilled', 'broiled', 'roasted'], roasted: ['roasted', 'baked', 'broiled'], baked: ['baked', 'roasted'],
  boiled: ['boiled', 'steamed'], steamed: ['steamed', 'boiled'], stewed: ['stewed', 'braised', 'boiled'], smoked: ['smoked'], raw: [], none: [],
};

/** Words for how a food was cut, not which food it is. */
const CUT = /\b(pieces?|cubes?|chunks?|slices?|sliced|diced|chopped|florets?|strips?|shredded|fillets?|halves|bites?|portions?|assorted|fresh|style|seasoned)\b/gi;
/** The food itself: the words before "with", a comma or a bracket, without how it was cut. */
export const mainFood = (said: string): string => {
  const m = said.replace(/-style\b/gi, '').split(/\s+(?:with|topped with|served with|in|on)\s+|[(,]/i)[0];
  return m.replace(CUT, ' ').replace(/\s+/g, ' ').trim() || said;
};
/** Sauces and dressings are only ever matched to a sauce or dressing, never to a dish that comes with one. */
export const fitsExtra = (extra: string, f: Food): boolean => {
  const first = f.name.toLowerCase().split(/\bwith\b/)[0];
  return !/\b(dressing|vinaigrette|mayo|mayonnaise|sauce|gravy|dip)\b/i.test(extra) || /\b(dressing|vinaigrette|mayonnaise|sauce|gravy|dip|oil|ketchup|salsa|aioli|pesto|hummus)\b/.test(first);
};

export interface Seen { name: string; state: 'raw' | 'cooked' | 'dry' | 'na'; method?: CookingMethod; /** What this food usually has per 100 g: only used to notice a record that can't be it, never shown. */ kcalCheck?: number }

/** The food that gives a dish its protein: a record without it is another dish ("egg sauce" isn't barbecue sauce, or garden egg sauce). */
const HEART = [/\beggs?\b|\bomelett?e?s?\b|\bshakshuka\b/, /\bchicken\b|\bhen\b|\bnuggets?\b/, /\bturkey\b/, /\bshrimps?\b|\bprawns?\b/, /\btofu\b|\bbean curd\b/];
const noGardenEgg = (s: string) => s.replace(/\bgarden[- ]eggs?\b|\begg ?plants?\b|\begg (?:noodles?|rolls?|pasta)\b/g, ' ');

/** How badly a record fits what was seen (0 = exactly it). */
export function misfit(seen: Seen, f: Food): number {
  const said = seen.name.toLowerCase(), name = f.name.toLowerCase();
  let n = addsMore(said, f);
  // The food itself has to be named, not just a word next to it ("Salad dressing, for sandwiches" isn't a sandwich).
  // "Mixed salad with croutons" is a salad, "chicken breast pieces" is chicken breast.
  const head = words(mainFood(said)).pop();
  if (head && f.source !== 'custom' && !words(name.split(',').slice(0, 3).join(' ')).some((w) => same(w, head))) n += 4;
  const saidMain = noGardenEgg(mainFood(said)), plainName = noGardenEgg(name);
  if (f.source !== 'custom') for (const h of HEART) if (h.test(saidMain) && !h.test(plainName)) n += 5;
  for (const w of name.match(VERSION) ?? []) if (!said.includes(w)) n += 4;
  for (const w of name.match(MADE) ?? []) if (!said.includes(w.replace(/s$/, ''))) n += 5;
  if (f.source !== 'custom') {
    const dry = f.state === 'raw' || f.state === 'dry' || DRY.test(name);
    // Tofu is sold ready to eat: its plain record is called raw.
    if (seen.state === 'cooked' && dry && !/^tofu\b/.test(name)) n += 8;
    if ((seen.state === 'raw' || seen.state === 'dry') && f.state === 'cooked') n += 6;
  }
  if (/\b(meatless|imitation|plant-based)\b/.test(name) && !/\b(meatless|imitation|vegan|vegetarian|plant)\b/.test(said)) n += 6;
  // Pickling adds a lot of salt: a pickled food needs a pickled record.
  if (/\bpickle[ds]?\b/.test(said) && !/\bpickle[ds]?\b|\bgherkin|\bkimchi\b|\bsauerkraut\b/.test(name)) n += 6;
  // A crumb coating that was seen has to be in the record, and a brand only when it was named ("DIGIORNO Pizza").
  if (/\bbreaded\b/.test(said) && !/\b(breaded|coated|crumbed|battered|nuggets?|tenders?|cutlet|schnitzel|katsu)\b/.test(name)) n += 5;
  if (f.source !== 'custom') for (const w of f.name.match(/\b[A-Z][A-Z']{3,}\b/g) ?? []) if (!said.includes(w.toLowerCase())) n += 4;
  const how = (name.match(HOW) ?? []).map((w) => w.toLowerCase());
  if (seen.method && LIKE[seen.method].length) { if (how.some((w) => LIKE[seen.method!].includes(w))) n -= 2; else if (how.length) n += 4; }
  // A table can list "fried" among other ways and still mean no fat was used.
  if (seen.method && /fried/.test(seen.method) && /\bno added fat\b/.test(name)) n += 3;
  // Wings and drumsticks are eaten with the skin and coating unless someone says otherwise.
  if (/\b(wings?|drumsticks?)\b/.test(said) && !/skinless|no skin|without skin/.test(said) && /meat only|not eaten/.test(name)) n += 3;
  const k = f.per100.kcal;
  if (k == null) n += 6;
  else if (seen.kcalCheck && seen.kcalCheck > 0) n += 14 * Math.max(0, Math.abs(Math.log((k + 8) / (seen.kcalCheck + 8))) - 0.12);
  return n;
}

/** A record so far from what this food normally has that it's probably the wrong one. */
export const farOff = (seen: Seen, f: Food | undefined): boolean => !!f && f.source !== 'custom' && !!seen.kcalCheck && f.per100.kcal != null && Math.abs(f.per100.kcal - seen.kcalCheck) > 25 && Math.abs(Math.log((f.per100.kcal + 8) / (seen.kcalCheck + 8))) > 0.4;

/** Extras the record already includes: fried plantain "cooked with oil", or a dish whose recipe has the oil in it. Adding them again counts them twice. */
export const alreadyIn = (extra: string, f: Food | undefined): boolean => {
  if (!f) return false;
  const name = f.name.toLowerCase();
  if (/\b(oil|butter|ghee|fat|lard|margarine)\b/i.test(extra)) return (f.source === 'recipe' && !f.id.startsWith('mix:')) || (/\b(fried|with (?:[a-z ]+ )?(?:oil|butter|margarine|fat)|fat added|hash brown|french fries|chips)\b/.test(name) && !/\bno added fat\b|\bwithout (?:added )?(?:fat|oil)\b/.test(name));
  if (/\b(dressing|mayonnaise|mayo)\b/i.test(extra)) return /\b(with|and) [a-z ]*(dressing|mayonnaise)|coleslaw|potato salad/.test(name) && !/no dressing/.test(name);
  return /\bsugar|syrup\b/i.test(extra) && /\b(sweetened|with sugar|soft drink|cola|lemonade)\b/.test(name) && !/unsweetened|without sugar/.test(name);
};

/** Best records first, from everything the queries find. */
export function rankForScan(seen: Seen, queries: string[], custom: CustomFood[], max: number): Food[] {
  const at = new Map<string, { f: Food; s: number }>();
  const add = (f: Food, s: number) => { const x = at.get(f.id); if (!x || s < x.s) at.set(f.id, { f, s }); };
  // Everyday names already mapped by hand to the right record ("bacon", "french fries") are used here too.
  const aka = /\(([^)]+)\)/.exec(seen.name)?.[1]; // "diced potatoes (home fries)"
  const usual = everyday(seen.name) ?? (aka ? everyday(aka) : undefined) ?? everyday(mainFood(seen.name)) ?? everyday(mainFood(seen.name).replace(/\bsaut[ée]ed\b/gi, ' ').trim()) ?? (isCurated(seen.name) ? searchFoods(seen.name, { limit: 1 })[0] : undefined);
  if (usual) add(usual, misfit(seen, usual) - addsMore(seen.name, usual) - 3);
  // Each search takes a moment on a phone: stop once there's a record that really is this food, with others to choose from.
  for (const [qi, q] of [...new Set([...queries, mainFood(seen.name)])].entries()) {
    searchFoods(q, { custom, limit: 40 }).forEach((f, i) => add(f, misfit(seen, f) + Math.min(i, 30) * 0.12 + qi * 0.8));
    if (at.size >= max && [...at.values()].some((x) => x.s <= 1.5)) break;
  }
  // Nothing under the full name: the kind of food it is ("chicken apple sausage" → sausage), never a word before it.
  const w = mainFood(seen.name).toLowerCase().split(/\s+/);
  if (!at.size && w.length > 1) searchFoods(w[w.length - 1], { custom, limit: 20 }).forEach((f, i) => add(f, misfit({ ...seen, name: w[w.length - 1] }, f) + i * 0.12));
  return [...at.values()].sort((a, b) => a.s - b.s).slice(0, max).map((x) => x.f);
}
