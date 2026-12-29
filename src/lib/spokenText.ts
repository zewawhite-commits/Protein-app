/**
 * Tidies a spoken sentence before foods are read from it: numbers said in words become figures
 * ("one and a half", "two hundred and fifty"), vague amounts are marked as unknown rather than given
 * a number, and dish names phones often mishear are put right.
 */

/** Phrases speech recognition tends to write for African dishes. Only spellings that aren't a food or everyday phrase of their own. */
const HEARD: [RegExp, string][] = [
  [/\b(a mala|a mahler|a marla|amalah|armala|amalla)\b/g, 'amala'],
  [/\b(e ?way ?do|eway ?du|ewe ?do|ewe ?du|a way do|ewedo|we do soup)\b/g, 'ewedu'],
  [/\b(begiri|beggiri|be giri|gbe giri|gebegiri|bay giri|g ?b ?giri|beg iri|gbegeri)\b/g, 'gbegiri'],
  [/\b(a goosey|egg ?goosey|e ?goosey|a goosy|agusi|e gusi|egg ?usi|egoosi)\b/g, 'egusi'],
  [/\b(og bono|or bono|ok bono|ogbolo|og bonnie)\b/g, 'ogbono'],
  [/\b(jol of|jolof|jollof|jolla ?f|jello f|jell ?of|jell off|jaw ?loff?|jail of|jollov|jolly of)\b/g, 'jollof'],
  [/\b(moy moy|moin ?moin|moyn ?moyn|moye moye|moi ?moi|my moy)\b/g, 'moi moi'],
  [/\b(foo ?foo|fu fu|foufou|fou fou)\b/g, 'fufu'],
  [/\b(ban ku|bang ku|bankoo)\b/g, 'banku'], [/\b(ken key|kenke|kenkay|ken kay)\b/g, 'kenkey'],
  [/\b(wa ?che|waache|wah ?chay|wat chay|watchay|waachi|wachey)\b/g, 'waakye'], [/\b(she ?toe|shi ?toe|shitto|sheeto|shi to)\b/g, 'shito'],
  [/\b(kelly ?welly|kele wele|kelli ?welli|kelewelle)\b/g, 'kelewele'], [/\b(u gali|you gali|oo ?gali|hugali)\b/g, 'ugali'],
  [/\b(in gera|in jera|njera|enjera)\b/g, 'injera'], [/\b(door ?o wh?att?|doro wh?att?|dorowat)\b/g, 'doro wat'],
  [/\bpound(?:ed)? (?:young|jam|yum|yams)\b/g, 'pounded yam'], [/\b(eff?o ri ?ro|a foe riro|efo rero)\b/g, 'efo riro'],
  [/\b(a kara|akarra)\b/g, 'akara'], [/\b(nyama|yama|nyma) (?:choma|chomer|chom a)\b/g, 'nyama choma'], [/\b(garry|garri|gary)\b/g, 'gari'],
];
export const heardRight = (text: string): string => HEARD.reduce((t, [re, to]) => t.replace(re, to), text.toLowerCase().replace(/[’‘]/g, "'"));

/** The same corrections for showing on screen, leaving the rest as it was said. */
export const heardShown = (text: string): string => { const t = HEARD.reduce((s, [re, to]) => s.replace(new RegExp(re.source, 'gi'), to), text.trim()); return t.charAt(0).toUpperCase() + t.slice(1); };

const ONES: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const O = Object.keys(ONES).join('|'), T = Object.keys(TENS).join('|');
const small = `(?:(?:${T})(?:[ -](?:one|two|three|four|five|six|seven|eight|nine))?|${O})`;
const under100 = (s: string) => s.split(/[ -]/).reduce((a, w) => a + (TENS[w] ?? ONES[w] ?? 0), 0);
const round = (n: number) => String(Math.round(n * 1000) / 1000);
const PART: Record<string, number> = { half: 0.5, quarter: 0.25, 'three quarters': 0.75, 'three quarter': 0.75, third: 0.333, 'two thirds': 0.667 };
const FRAC: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 0.333, '⅔': 0.667 };

/** Numbers said in words as figures. "a cup" is left alone: only real numbers change. */
export function numbers(text: string): string {
  let t = text;
  t = t.replace(/(\d+)?\s*([½¼¾⅓⅔])/g, (_, n: string | undefined, f: string) => ` ${round(Number(n ?? 0) + FRAC[f])} `);
  t = t.replace(/\b(\d+) (\d)\/(\d)\b/g, (_, n, a, b) => round(Number(n) + Number(a) / Number(b))).replace(/\b(\d)\/(\d)\b/g, (_, a, b) => round(Number(a) / Number(b)));
  // "two hundred and fifty", "a hundred", "3 hundred"
  t = t.replace(new RegExp(`\\b(a|${O}|\\d+) hundred(?:(?: and)? (${small}|\\d{1,2})\\b)?`, 'g'), (_, h: string, r?: string) => round((h === 'a' ? 1 : ONES[h] ?? Number(h)) * 100 + (r ? (/^\d/.test(r) ? Number(r) : under100(r)) : 0)));
  t = t.replace(new RegExp(`\\b(a|${O}|\\d+) thousand\\b`, 'g'), (_, h: string) => round((h === 'a' ? 1 : ONES[h] ?? Number(h)) * 1000));
  t = t.replace(new RegExp(`\\b(${small}) point (${O}|\\d+)\\b`, 'g'), (_, a: string, b: string) => `${under100(a)}.${ONES[b] ?? b}`);
  t = t.replace(/\bhalf (?:of )?a dozen\b/g, '6').replace(new RegExp(`\\b(${O}|\\d+) dozen\\b`, 'g'), (_, n: string) => round((ONES[n] ?? Number(n)) * 12)).replace(/\b(?:a|one) dozen\b(?: of)?/g, '12');
  // "one and a half cups", "2 and half", "one and three quarters"
  t = t.replace(new RegExp(`\\b(${small}|\\d+(?:\\.\\d+)?) and (?:a |one )?(half|quarter|three quarters?|third)\\b(?: (?:of )?an?\\b)?`, 'g'), (_, n: string, p: string) => round((/^\d/.test(n) ? Number(n) : under100(n)) + PART[p]));
  t = t.replace(new RegExp(`\\ba (${'cup|bowl|plate|glass|spoon|slice|wrap|tablespoon|teaspoon|bottle|can'}) and (?:a )?half\\b`, 'g'), '1.5 $1');
  t = t.replace(/\b(three quarters?|two thirds)\b(?: of)?(?: an?\b)?/g, (_, p: string) => round(PART[p]));
  t = t.replace(/\b(?:a |one )?(half|quarter)(?: of)?(?: an?\b| the\b)/g, (_, p: string) => round(PART[p])).replace(/\b(?:a |one )(half|quarter)\b(?: of)?/g, (_, p: string) => round(PART[p])).replace(/\bhalf (?=(?:cup|bowl|plate|glass|slice|wrap|portion|bottle|can|tin|spoon)s?\b)/g, '0.5 ');
  t = t.replace(/\b(?:a )?couple(?: of)?\b/g, '2');
  t = t.replace(new RegExp(`\\b(?:${T})(?:[ -](?:one|two|three|four|five|six|seven|eight|nine))?\\b|\\b(?:eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)\\b`, 'g'), (m) => round(under100(m)));
  return t.replace(/\s+/g, ' ').trim();
}

/** Amounts that say "some" without saying how much. They become an open question, never a number. */
export const VAGUE = /\b(?:just )?(?:a few|several|a little(?: bit)?(?: of)?|a (?:small |tiny |wee )?bit of|bits? of|lots of|a lot of|plenty(?: of)?|loads of|a small amount of|a touch of|a dash of|a sprinkle of|a drizzle of|a splash of|a number of|many|some(?: of(?: the)?)?)\s+(?!(?:small|medium|large|big) (?:plate|bowl|portion|wrap|cup|slice|piece))/g;
/** Stands in the sentence where a vague amount was, so the next food still starts there. */
export const OPEN = '~';

/** Dishes whose name has "and" or "with" in it: one food, not two. */
const ONE_DISH = ['macaroni and cheese', 'mac and cheese', "mac 'n' cheese", 'peanut butter and jelly', 'peanut butter and jam', 'ham and cheese', 'cheese and onion', 'cheese and tomato', 'cookies and cream', 'sweet and sour', 'salt and vinegar', 'salt and pepper', 'rice and peas', 'half and half', 'bubble and squeak', 'steak and kidney', 'hot and sour', 'surf and turf', 'bangers and mash', 'biscuits and gravy', 'fruit and nut', 'cream and sugar'];
export const keepDishes = (t: string): string => ONE_DISH.reduce((s, d) => s.replaceAll(d, d.replace(/ (and|'n') /, '_$1_')), t).replace(/\bbeans on toast\b/g, 'beans_on_toast');
export const openDishes = (t: string): string => t.replace(/_/g, ' ');

const MEAL_WORDS: [RegExp, 'breakfast' | 'brunch' | 'lunch' | 'dinner' | 'snack'][] = [[/\bbreakfast\b/, 'breakfast'], [/\bbrunch\b/, 'brunch'], [/\blunch\b/, 'lunch'], [/\b(dinner|supper)\b/, 'dinner'], [/\b(?:for|as) (?:a|my) snack\b/, 'snack']];
/** The meal, only when the person named it ("for breakfast I had…"). */
export const mealSaid = (text: string) => { const t = text.toLowerCase(); const hit = MEAL_WORDS.filter(([re]) => re.test(t)); return hit.length === 1 ? hit[0][1] : null; };
