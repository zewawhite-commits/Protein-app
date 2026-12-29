/**
 * The conversation behind voice logging, on the phone and free: a spoken sentence becomes foods from
 * Nutivili's database, and anything that wasn't said (how many, which cut, how it was cooked) becomes one
 * short question at a time. Nothing is assumed: a food without an amount has no amount until the person
 * gives one, and a food we can't find stays on the list, marked, until they say what it was.
 */
import { asRecognition, boneInQuery, detailQuery, detailQuestion, gramsFor, lastAmount, naturalServings, parseAmount, parseSaid, questionFor, soupProteinQuestion, type SaidFood } from './describe';
import { allFoods, boneInFood, isCurated, matchIsConfident, searchFoods, splitName } from './foods';
import { everydayName, withoutParts, type PlateItem } from './plates';
import { dishForWithout } from './without';
import { matchItems } from './recognize-client';
import { isNigerian } from './tastes';
import type { CustomFood, Food, LogEntry } from './types';
import { measuresFor } from './units';

export interface VoiceLine {
  key: string;
  said: SaidFood;
  /** What was heard for this line, so correcting one word doesn't lose the other answers. */
  heard: string;
  food: Food | null;
  /** Other foods it could be, best first. */
  options: Food[];
  grams: number | null;
  /** The serving it's counted in (an egg, a wrap, grams) and how many. */
  serving: { name: string; per: number } | null;
  count: number | null;
  /** The match may not be what was said: ask before using it. */
  unsure?: boolean;
  /** Said to be in the dish, and already part of its recipe ("palm oil"). */
  includes?: string[];
  asked: { detail?: boolean; soup?: boolean; swallow?: boolean; amount?: boolean };
}
export interface VoiceCtx { custom: CustomFood[]; picks?: Record<string, string>; entries: LogEntry[]; /** Foods already looked up, so trying several hearings stays quick. */ cache?: Map<string, { options: Food[]; unsure: boolean }>; /** They listed West African food as one they enjoy, so a bare "stew" or "soup" means theirs. */ westAfrican?: boolean }

export const shortName = (f: Food) => splitName(f.name).title.split(',')[0].replace(/\b(NFS|NS)\b\s*/g, '').trim();
/** The food's name for the list, with how it was cooked when that's what was said ("White bread, toasted"). */
export function showName(f: Food, said = ''): string {
  const { title } = splitName(f.name);
  const how = ['toasted', 'fried', 'grilled', 'roasted', 'boiled', 'steamed', 'smoked', 'baked', 'scrambled', 'poached'].find((w) => f.name.toLowerCase().includes(w) && !title.toLowerCase().includes(w) && said.toLowerCase().includes(w.replace(/ed$/, '')));
  return how ? `${title}, ${how}` : title;
}
let made = 0;
const newKey = () => `v${Date.now()}-${++made}`;

// ---- Finding the food ------------------------------------------------------

const words = (t: string) => t.toLowerCase().replace(/[^a-z\u00e0-\u024f ]+/g, ' ').split(/\s+/).filter((w) => w.length > 2).map((w) => w.replace(/(ies)$/, 'y').replace(/([^s])s$/, '$1'));
/** Words that describe a dish without adding a food to it. */
const PLAIN = new Set(words('nigerian ghanaian ghana kenyan ugandan tanzanian ethiopian senegalese ivorian cameroon cameroonian congolese liberian sierra leone gambian south african american jamaican caribbean indian chinese thai italian mexican english british style party traditional homemade classic plain simple cooked boiled hot fresh whole soup stew sauce dish and the with nfs'));
const same = (a: string, b: string) => a === b || (a.length > 3 && b.length > 3 && (a.startsWith(b) || b.startsWith(a)) && Math.abs(a.length - b.length) <= 2);

/**
 * How far a record goes beyond what was said. "Ewedu soup with eba" adds eba nobody mentioned, so it must
 * never be picked for "ewedu"; "Roti john" isn't "roti".
 */
export function addsMore(said: string, f: Food): number {
  if (f.source === 'custom') return 0;
  const asked = words(said), name = f.name.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[*†]/g, '');
  const extra = (t: string) => words(t).filter((w) => !PLAIN.has(w) && !asked.some((a) => same(a, w))).length;
  const dish = f.source === 'recipe';
  const [main, ...rest] = name.split(/\bwith\b|\band\b|&|\+/);
  let n = 0;
  if (rest.length && !/\bcooked with|made with(out)?\b|with(out)? (added |unsalted )?(salt|water|oil|vitamin|skin)/.test(name)) n += rest.some((r) => extra(r) > 0) ? 10 : 0;
  const parts = main.split(',').map((x) => x.trim());
  n += extra(dish ? parts.join(' ') : parts[0]) * (dish ? 4 : 2);
  if (dish && parts[0].split(' ').length > asked.length + 2) n += 1;
  if (/\braw\b|\bdry\b|\bflour\b|\bpowder\b|\bdried\b|\buncooked\b/.test(name) && !/\braw\b|\bdry|\bdried|\bflour|\bpowder/.test(said) && /bean|lentil|pea\b|peas|rice|pasta|meat|beef|chicken|fish|goat|lamb|pork|yam|cassava|flour|powder|noodle/.test(name)) n += 5;
  if (/\bfrozen|canned|fast food|restaurant|school lunch|babyfood|low sodium|reduced\b/.test(name)) n += 1;
  return n;
}

const SEARCH = (t: string) => t.replace(/\b(skin on|skinless|bone in)\b/g, ' ').replace(/\b(fried|grilled|boiled|roasted|baked)\b(.*)\s\1\b/g, '$1$2').replace(/\b(big|large|small|medium|nice|hot|warm|cold|homemade|home made|fresh|tasty)\b(?= \w)/g, ' ').replace(/\s+/g, ' ').trim();

const WHICH: Record<string, string[]> = {
  pepper: ['peppers sweet red raw', 'hot pepper sauce', 'black pepper'], sauce: ['=Sauce, tomato, commercial', '=Gravy, NFS', 'hot pepper sauce'], meat: ['beef nfs', 'goat meat', 'chicken ns as to part and cooking method ns as to skin eaten'],
  soup: ['chicken noodle soup', 'tomato soup', 'lentil soup'], stew: ['=Stew, beef', '=Stew, chicken', '=Stew, vegetable'], swallow: ['eba', 'pounded yam', 'amala'], juice: ['orange juice', 'apple juice', 'mango nectar'], drink: ['cola', 'water tap', 'orange juice'], 'soft drink': ['cola', 'sprite', 'fanta'], soda: ['cola', 'sprite', 'fanta'],
};

const WHICH_WEST_AFRICAN: Record<string, string[]> = { pepper: ['hot pepper sauce', 'shito', 'peppers sweet red raw'], sauce: ['nigerian stew', 'tomato sauce', 'hot pepper sauce'], soup: ['egusi soup', 'okro soup', 'light soup'] };
/** Said on its own, this is the plain record, not one country's version. */
const USUAL: Record<string, string> = { 'fried rice': '=Rice, fried, NFS', 'beef stew': '=Stew, beef', 'chicken stew': '=Stew, chicken', 'fish stew': '=Stew, fish', 'lamb stew': '=Stew, lamb', 'vegetable stew': '=Stew, vegetable' };
/** "=Stew, beef" is the record with exactly that name; anything else is searched for. */
const findOne = (q: string, ctx: VoiceCtx): Food | undefined => (q[0] === '=' ? allFoods().find((f) => f.name === q.slice(1)) : undefined) ?? searchFoods(q.replace(/^=/, ''), { custom: ctx.custom })[0];

/** The foods this could be, best first; `unsure` when even the best one may not be what was said. */
export function foodsFor(said: SaidFood, ctx: VoiceCtx): { options: Food[]; unsure: boolean } {
  const id = JSON.stringify([said.text, said.qty, said.unit, said.size]);
  const known = ctx.cache?.get(id);
  if (known) return known;
  const found = lookUp(said, ctx);
  ctx.cache?.set(id, found);
  return found;
}
/** Drinks Nutivili doesn't carry: say so, never swap in a food that only shares the word. */
const NOT_CARRIED = /^(malt|maltina|malta|amstel malta|malt drinks?|supermalt|beer|wine|palm wine|stout)$/;
function lookUp(said: SaidFood, ctx: VoiceCtx): { options: Food[]; unsure: boolean } {
  const text = SEARCH(said.text);
  if (!text || (NOT_CARRIED.test(text) && !ctx.custom.some((c) => c.name.toLowerCase().includes(text)))) return { options: [], unsure: false };
  // "Pepper", "meat", "soup": a kind of food, not one food. Offer the likely ones and ask.
  const which = ctx.westAfrican ? (text === 'stew' ? undefined : WHICH_WEST_AFRICAN[text] ?? WHICH[text]) : WHICH[text];
  if (which) {
    const list = which.map((q) => findOne(q, ctx)).filter((f, i, a): f is Food => !!f && a.findIndex((x) => x?.id === f.id) === i);
    return { options: list, unsure: true };
  }
  const first = matchItems(asRecognition([{ ...said, text }]), ctx.custom, ctx.picks)[0];
  // Everything that changes the numbers was said ("grilled chicken thigh, skinless"): go straight to that record.
  const kind = /\b(chicken|fish|tilapia|catfish|mackerel|croaker|salmon|cod)\b/.test(text) && !detailQuestion(said.text) && !isCurated(text) && !first?.learned ? (/\bchicken\b/.test(text) ? 'chicken' : 'fish') : null;
  const exact = kind && /\b(breast|thigh|drumstick|leg|wing|tilapia|catfish|mackerel|croaker|salmon|cod)s?\b/.test(text) && text.split(' ').length <= 4 ? detailQuery(kind, said.text, '').map((q) => searchFoods(q, { custom: ctx.custom })[0]).find(Boolean) : undefined;
  const found = searchFoods(text, { custom: ctx.custom, limit: 60 });
  let all = [...(exact ? [exact] : []), ...(isCurated(text) && !first?.learned ? found : []), ...(first?.candidates ?? []), ...found];
  all = all.filter((f, i) => all.findIndex((x) => x.id === f.id) === i);
  if (!all.length) return { options: [], unsure: false };
  if (!exact && !first?.learned && !isCurated(text)) all = all.map((f, i) => ({ f, s: addsMore(text, f) + Math.min(i, 30) * 0.12 })).sort((a, b) => a.s - b.s).map((x) => x.f);
  // "3 chicken wings": among equally plain records, the one that knows how much one wing weighs.
  const best = all[0], limit = addsMore(text, best);
  const fits = said.qty != null && !isCurated(text) && !first?.learned ? all.slice(0, 12).find((f) => addsMore(text, f) <= limit && gramsFor(f, said.qty, said.unit, said.size)) : undefined;
  const usual = !ctx.westAfrican && !first?.learned && USUAL[text] ? findOne(USUAL[text], ctx) : undefined;
  const top = usual ?? fits ?? best;
  const options = [top, ...all.filter((f) => f !== top)].slice(0, 6);
  return { options, unsure: !usual && !first?.learned && !exact && (!matchIsConfident(text, top) || (!isCurated(text) && addsMore(text, top) >= 8)) };
}

// ---- Amounts ---------------------------------------------------------------

/** Food tables' long serving names, said simply: "medium or regular slice" → "medium slice", "piece/slice, any size" → "piece". */
export const tidy = (name: string): string => name.replace(/,.*$/, '').replace(/\s*\((?!typical)[^)]*\).*$/, '').replace(/\bmedium or regular\b/, 'medium').replace(/\b(small|large) or [\w/ ]+? (slice|piece)/, '$1 $2').replace(/^small\/regular$/, 'regular').replace(/^(\w+)\/\w+$/, '$1').trim();
/** "2 × 1 medium wrap" → 2 of "medium wrap", 250 g each. Weights are counted in grams. */
function servingOf(g: { grams: number; how: string }): { serving: { name: string; per: number }; count: number } {
  const m = /^([\d.]+) × (?:1 )?(.+)$/.exec(g.how);
  const n = Number(m?.[1]);
  if (!m || !(n > 0)) return { serving: { name: 'g', per: 1 }, count: g.grams };
  const held = Number(/\((\d+)\)$/.exec(m[2])?.[1]);
  return { serving: { name: held ? 'item' : tidy(m[2]), per: g.grams / n }, count: n };
}
export const withAmount = (l: VoiceLine, g: { grams: number; how: string } | null): VoiceLine => (g && g.grams > 0 ? { ...l, grams: g.grams, ...servingOf(g) } : { ...l, grams: null, serving: null, count: null });
export function setCount(l: VoiceLine, count: number, serving = l.serving): VoiceLine {
  if (!serving) return l;
  const c = Math.max(0, Math.round(count * 100) / 100);
  return { ...l, serving, count: c, grams: c > 0 ? Math.round(c * serving.per) : null };
}
/** One tap of − or +: ten grams, half a cup-sized thing below one, else one. */
export const step = (l: VoiceLine, up: boolean): VoiceLine => {
  const c = l.count ?? 0;
  if (l.serving?.name === 'g') return setCount(l, Math.max(10, c + (up ? 10 : -10)));
  return setCount(l, up ? (c < 1 ? c + 0.5 : c + 1) : c > 1 ? Math.max(0.5, c - 1) : 0.5);
};
const MASS = new Set(['g', 'cup', 'oz']);
/** "2 medium wraps · 500 g", "250 g". */
export function amountText(l: Pick<VoiceLine, 'grams' | 'serving' | 'count'>): string {
  if (!l.grams) return '';
  if (!l.serving || l.serving.name === 'g') return `${Math.round(l.grams)} g`;
  const n = l.count ?? 1, name = l.serving.name;
  if (/^(small|medium|large|regular|whole)$/.test(name)) return `${n} ${name} · ${Math.round(l.grams)} g`;
  if (name === 'item') return `${n} · ${Math.round(l.grams)} g`;
  const many = n > 1 && !MASS.has(name) ? name.replace(/^([^(,]*?)(\w+)(?=\s*(?:\(|,|$))/, (_, a: string, w: string) => a + (/(s|sh|ch|x)$/.test(w) ? `${w}es` : /^(tbsp|tsp|oz|ml)$/.test(w) ? w : `${w}s`)) : n > 1 && name === 'cup' ? 'cups' : name;
  return `${n} ${many} · ${Math.round(l.grams)} g`;
}

const lineFor = (said: SaidFood, ctx: VoiceCtx): VoiceLine => {
  const found = foodsFor(said, ctx), unsure = found.unsure;
  const better = unsure ? undefined : dishForWithout(said.text, found.options[0], said.without);
  const options = better && better !== found.options[0] ? [better, ...found.options.filter((f) => f.id !== better.id)].slice(0, 6) : found.options;
  const food = options[0] ?? null;
  const base: VoiceLine = { key: newKey(), said, heard: JSON.stringify(said), food, options, grams: null, serving: null, count: null, unsure, asked: {} };
  return food && !unsure && said.qty != null ? withAmount(base, gramsFor(food, said.qty, said.unit, said.size)) : base;
};
/** Another food for this line, keeping the amount that was said. */
export function useFood(l: VoiceLine, food: Food): VoiceLine {
  const next: VoiceLine = { ...l, food, unsure: false, options: [food, ...l.options.filter((o) => o.id !== food.id)].slice(0, 6) };
  if (l.said.qty != null) { const g = gramsFor(food, l.said.qty, l.said.unit, l.said.size); if (g) return withAmount(next, g); }
  return l.serving?.name === 'g' && l.grams ? next : withAmount(next, null);
}

/** A sentence as lines. What was said to be *in* a dish joins that dish when its recipe already has it. */
export function understand(text: string, ctx: VoiceCtx, before: VoiceLine[] = []): VoiceLine[] {
  const said = parseSaid(text);
  const lines = [...before, ...said.filter((s) => !s.inDish).map((s) => lineFor(s, ctx))];
  for (const s of said.filter((x) => x.inDish)) {
    const what = words(s.text);
    const has = (l: VoiceLine) => !!l.food && what.every((w) => words(l.food!.sourceNote ?? '').some((x) => same(x, w)));
    const dish = lines.filter(has).filter((l) => s.inDish === 'meal' || s.inDish === 'pan' || new RegExp(`\\b${s.inDish}\\b`).test(`${l.said.text} ${l.food!.name}`.toLowerCase()));
    const inside = dish.length ? dish : lines.filter(has);
    if (inside.length && s.qty == null) for (const l of inside) { const i = lines.indexOf(l); lines[i] = { ...l, includes: [...new Set([...(l.includes ?? []), s.text])] }; }
    else lines.push(lineFor(s, ctx));
  }
  return lines;
}

/** "Chicken pasta without cheese": what's left of that dish, or null when nothing was left out (or it never had any). */
export const partsSaid = (l: Pick<VoiceLine, 'food' | 'grams' | 'said' | 'unsure'>): PlateItem[] | null =>
  (l.food && l.grams && !l.unsure && l.said.without?.length ? withoutParts(l.food, l.grams, l.said.without) : null);
/** What that dish is called in the diary: "Chicken pasta, no cheese". */
export const saidName = (l: Pick<VoiceLine, 'food' | 'said'>): string => `${l.food!.source === 'recipe' ? shortName(l.food!) : everydayName(l.food!)}, no ${l.said.without!.join(' or ')}`;

/** The sentence was corrected: read it again, keeping what was already answered for foods that didn't change. */
export function reread(text: string, ctx: VoiceCtx, old: VoiceLine[]): VoiceLine[] {
  const left = [...old];
  return understand(text, ctx).map((l) => { const i = left.findIndex((o) => o.heard === l.heard); return i < 0 ? l : left.splice(i, 1)[0]; });
}

/** Of the ways the phone thinks a sentence was said, the one with the most foods we know (helps with accents). */
export function bestHeard(options: string[], ctx: VoiceCtx): string {
  const list = [...new Set(options.map((o) => o.trim()).filter(Boolean))].slice(0, 4);
  if (list.length < 2) return list[0] ?? '';
  const score = (t: string) => { const p = parseSaid(t).filter((s) => !s.inDish); return p.length ? p.reduce((a, s) => { const m = foodsFor(s, ctx); return a + (m.options.length ? (m.unsure ? 0.4 : 1) : 0); }, 0) / p.length : 0; };
  let best = list[0], top = score(best) + 0.05; // the phone's own first choice wins a tie
  for (const t of list.slice(1)) { const s = score(t); if (s > top) { best = t; top = s; } }
  return best;
}

// ---- Asking ----------------------------------------------------------------

export interface Chip { label: string; /** What tapping it says. */ answer?: string; food?: Food; amount?: { grams: number; how: string }; drop?: boolean }
export type AskKind = 'missing' | 'unsure' | 'detail' | 'amount' | 'soup' | 'swallow';
export interface Ask { key: string; kind: AskKind; text: string; /** Read aloud when it differs. */ spoken?: string; chips: Chip[]; /** Groups to pick one from each ("thigh" + "grilled"). */ groups?: string[][]; hint: string; unit?: string | null }

const NO = /^(no|nope|none|nothing|not really|just the soup|on its own|no meat|nah)\b/i;
const UNKNOWN = /\b(don'?t know|do not know|not sure|no idea|can'?t remember|unsure|dunno)\b/i;
const MEAT = /\b(beef|meat|goat|chicken|fish|turkey|shaki|ponmo|kpomo|cow|crayfish|snail|assorted|tilapia|catfish|mackerel|prawns?|shrimps?|crab|eggs?|pork|lamb|tofu)\b/;
const SWALLOW = /\b(eba|garri|gari|pounded yam|poundo|iyan|amala|lafun|fufu|akpu|semo|semovita|tuwo|starch|wheat|swallow|banku|kenkey|rice|yam|plantain|agidi|eko|ugali|omo tuo|bread)\b/;
const DETAIL_CHIPS: Record<string, string[]> = { rice: ['White', 'Brown', 'Basmati', 'Fried', 'Coconut'], egg: ['Boiled', 'Fried', 'Scrambled', 'Poached'], pasta: ['Plain', 'Bolognese', 'Carbonara'], smoothie: [] };
const methodSaid = (t: string) => /\b(fried|grilled|roast(ed)?|baked|boiled|stewed|smoked|steamed|barbecued|bbq|suya|peppered)\b/.test(t);

/** The next thing worth asking, or null when the meal is ready to check and log. */
export function nextAsk(lines: VoiceLine[], ctx: VoiceCtx): Ask | null {
  const missing = lines.find((l) => !l.food);
  if (missing) return { key: missing.key, kind: 'missing', text: `I couldn’t find “${missing.said.text}”. What was it?`, chips: [{ label: 'Leave it out', drop: true }], hint: 'Say or type another name' };
  const unsure = lines.find((l) => l.unsure);
  if (unsure) return { key: unsure.key, kind: 'unsure', text: `Which one is “${unsure.said.text}”?`, chips: [...unsure.options.slice(0, 3).map((f) => ({ label: splitName(f.name).title, food: f })), { label: 'Leave it out', drop: true }], hint: 'Or say another name' };
  // "Rice and stew" is white rice with stew: don't ask which rice when something was said with it.
  const withStew = lines.some((x) => /\b(stew|sauce|ayamase|curry|beans)\b/.test(x.said.text));
  for (const l of lines) {
    if (l.asked.detail) continue;
    const d = detailQuestion(l.said.text);
    if (!d || (withStew && d.kind === 'rice')) continue;
    const t = l.said.text;
    if (d.kind === 'chicken') {
      const part = !/\b(breast|thigh|drumstick|leg|wing)s?\b/.test(t), how = !methodSaid(t);
      if (!part && !how) continue;
      return { key: l.key, kind: 'detail', text: part && how ? 'Which part of the chicken, and how was it cooked?' : part ? 'Which part of the chicken?' : 'How was the chicken cooked?', groups: [...(part ? [['Breast', 'Thigh', 'Drumstick', 'Wing']] : []), ...(how ? [['Grilled', 'Fried', 'Roasted', 'Boiled']] : [])], chips: [{ label: 'Not sure', answer: 'not sure' }], hint: 'e.g. fried thigh, no skin' };
    }
    if (d.kind === 'fish') {
      const kind = !/\b(tilapia|catfish|mackerel|titus|croaker|salmon|cod|tuna|sardines?|herring|stockfish|panla|bonga|snapper|hake|whiting|trout|haddock)\b/.test(t), how = !methodSaid(t);
      return { key: l.key, kind: 'detail', text: kind && how ? 'Which fish, and how was it cooked?' : kind ? 'Which fish was it?' : 'How was the fish cooked?', groups: [...(kind ? [['Salmon', 'Cod', 'Tilapia', 'Mackerel', 'Tuna']] : []), ...(how ? [['Fried', 'Grilled', 'Smoked', 'Boiled']] : [])], chips: [{ label: 'Not sure', answer: 'not sure' }], hint: 'e.g. grilled salmon' };
    }
    return { key: l.key, kind: 'detail', text: d.kind === 'rice' ? 'Which rice was it?' : d.kind === 'egg' ? 'How were the eggs cooked?' : d.kind === 'pasta' ? 'Was it plain, or a pasta dish?' : 'What went in the smoothie?', chips: DETAIL_CHIPS[d.kind].map((c) => ({ label: c, answer: c.toLowerCase() })), hint: d.kind === 'smoothie' ? 'e.g. banana, milk and oats' : 'Or say it in your own words' };
  }
  const l = lines.find((x) => x.grams == null);
  if (l) return amountAsk(l, ctx);
  // A soup or stew on its own: most of the protein and calories come from what's eaten with it. Asked once.
  const soups = lines.filter((x) => x.food && soupProteinQuestion(x.food, ''));
  if (soups.length && !soups.some((x) => x.asked.soup) && !lines.some((x) => MEAT.test(x.said.text))) return { key: soups[0].key, kind: 'soup', text: `Any meat or fish in the ${soups.length > 1 ? 'soup' : shortName(soups[0].food!).toLowerCase()}?`, chips: [{ label: 'No', answer: 'no' }], hint: 'e.g. 2 pieces of beef' };
  if (soups.length && !soups.some((x) => x.asked.swallow) && !lines.some((x) => SWALLOW.test(x.said.text) || (x.food && SWALLOW.test(x.food.name.toLowerCase())))) return { key: soups[0].key, kind: 'swallow', text: ctx.westAfrican || isNigerian(soups[0].said.text) ? 'Did you have anything with it, like eba, fufu or rice?' : 'Did you have anything with it, like rice or bread?', chips: [{ label: 'No', answer: 'no' }], hint: ctx.westAfrican || isNigerian(soups[0].said.text) ? 'e.g. 1 wrap of eba' : 'e.g. 2 slices of bread' };
  return null;
}

const SIZED = /\b(small|medium|large|regular)\b/;
/** "How much stew did you have?", with this food's own servings to tap. */
function amountAsk(l: VoiceLine, ctx: VoiceCtx): Ask {
  const food = l.food!, name = l.said.text.replace(/\b(skin on|skinless|bone in)\b/g, '').trim() || shortName(food).toLowerCase();
  const { unit } = questionFor(food, name);
  const usual = lastAmount(ctx.entries, food);
  const near = l.said.unit ? naturalServings(food).filter((s) => s.name.includes(l.said.unit!)) : [];
  const own = near.length ? near : naturalServings(food).filter((s) => !/\b(package|surface inch|yield|oz|drops?)\b/.test(s.name));
  // No servings of its own: the usual ones for this kind of food, marked "typical".
  const list = (own.length ? own : measuresFor(food).filter((m) => !/^(1 )?(g|oz|kg|ml|100 g)\b/i.test(m.label) && m.grams > 0).map((m) => ({ name: `${m.label.replace(/^1 /, '').replace(/\s*\(typical\)/, '')} (typical)`, per: m.grams }))).slice(0, 4).sort((a, b) => (SIZED.test(a.name) && SIZED.test(b.name) ? a.per - b.per : 0));
  const chips: Chip[] = list.map((s) => ({ label: `1 ${tidy(s.name)}`, amount: { grams: Math.round(s.per), how: `1 × 1 ${s.name}` } }));
  if (usual) chips.unshift({ label: `Same as last time (${Math.round(usual)} g)`, amount: { grams: Math.round(usual), how: `${Math.round(usual)} g` } });
  if (l.said.inDish) chips.push({ label: 'Leave it out', drop: true });
  const unitSaid = l.said.unit && l.said.qty == null ? `How many ${l.said.unit}${/(s|sh|ch)$/.test(l.said.unit) ? 'es' : 's'} of ${name}?` : null;
  // They said "2 pieces" but we don't know what a piece of this weighs.
  const unknownUnit = l.said.qty != null ? `How much ${name} is ${l.said.qty} ${l.said.unit ?? ''}${l.said.unit && l.said.qty > 1 ? 's' : ''}?`.replace(' ?', '?') : null;
  const drink = /How much .* did you drink|How many (?!eggs went)/.exec(questionFor(food, name).many);
  const text = unitSaid ?? unknownUnit ?? (l.said.inDish ? `How much ${name} was in it?` : drink ? questionFor(food, name).many.replace(/: a glass.*$/, '?') : `How much ${name} did you have?`);
  return { key: l.key, kind: 'amount', text, chips, hint: list.length ? `e.g. 2 ${list[0].name.split(/[ ,]/).pop()}s, or 150 g` : 'e.g. 150 g', unit: l.said.unit ?? unit };
}

export interface Answered { lines: VoiceLine[]; /** Nothing usable was in the answer: what to say instead of moving on. */ again?: string }

/** Put an answer (said, typed or tapped) into the meal. */
export function answer(lines: VoiceLine[], ask: Ask, given: string | Chip, ctx: VoiceCtx): Answered {
  const line = lines.find((l) => l.key === ask.key);
  if (!line) return { lines };
  const put = (next: VoiceLine): Answered => ({ lines: lines.map((l) => (l.key === line.key ? next : l)) });
  if (typeof given !== 'string') {
    if (given.drop) return { lines: lines.filter((l) => l.key !== line.key) };
    if (given.food) return put(useFood(line, given.food));
    if (given.amount) return put(withAmount(line, given.amount));
  }
  const text = (typeof given === 'string' ? given : given.answer ?? given.label).trim();
  if (!text) return { lines };
  if (/^(leave it out|skip( it)?|remove it|forget it|delete it)\b/i.test(text)) return { lines: lines.filter((l) => l.key !== line.key) };
  switch (ask.kind) {
    case 'missing':
    case 'unsure': {
      const pick = ask.kind === 'unsure' ? (/\b(one|first|1)\b/i.test(text) ? line.options[0] : /\b(two|second|2)\b/i.test(text) ? line.options[1] : /\b(three|third|3)\b/i.test(text) ? line.options[2] : undefined) : undefined;
      if (pick) return put(useFood(line, pick));
      const [s] = parseSaid(text);
      if (!s) return { lines, again: ask.text };
      const said: SaidFood = { ...line.said, text: s.text, ...(s.qty != null && { qty: s.qty, unit: s.unit, size: s.size }) };
      const next = lineFor(said, ctx);
      return next.food ? put({ ...next, key: line.key }) : { ...put({ ...line, said }), again: `I couldn’t find “${s.text}” either. Try a simpler name, or search for it.` };
    }
    case 'detail': {
      const d = detailQuestion(line.said.text)!;
      const done = { ...line.asked, detail: true };
      if (d.kind === 'smoothie') return { lines: understand(`${line.said.text} with ${text}`, ctx, lines.filter((l) => l.key !== line.key)) };
      const both = `${line.said.text} ${text}`.toLowerCase();
      const chicken = d.kind === 'chicken', part = /\b(breast|thigh|drumstick|leg|wing)s?\b/.exec(both)?.[1];
      let food: Food | undefined;
      // The cut or the cooking wasn't given: the record measured for exactly that, never a cut we chose.
      if (chicken && !part) food = searchFoods('chicken ns as to part and cooking method ns as to skin eaten', { custom: [] })[0];
      else if (chicken && !methodSaid(both)) food = searchFoods(`chicken ${part} ns as to cooking method skin ${/skinless|no skin|without/.test(both) ? 'not eaten' : 'eaten'}`, { custom: [] })[0];
      else if (d.kind === 'fish' && UNKNOWN.test(text)) food = searchFoods(`fish ns as to type ${/fried/.test(both) ? 'fried' : /steam|boil/.test(both) ? 'steamed' : 'baked or broiled'}`, { custom: [] })[0];
      else {
        const known = d.kind === 'rice' ? /\b(brown|jollof|fried|coconut|basmati|jasmine|ofada|white|plain|boiled)\b/ : d.kind === 'egg' ? /\b(boiled|fried|scrambled|poached|omelett?e)\b/ : null;
        if (known && !known.test(both.replace(/^\s*(eggs?|rice)\b/, ''))) { const s = lineFor({ ...line.said, text }, ctx); if (!s.food || s.unsure) return { lines, again: ask.text }; food = s.food; }
        else food = detailQuery(d.kind, line.said.text, text).map((q) => searchFoods(q, { custom: ctx.custom })[0]).find(Boolean);
      }
      if (!food) return { lines, again: ask.text };
      const a = parseAmount(text);
      const next = { ...useFood({ ...line, said: a.qty != null && line.said.qty == null ? { ...line.said, ...a } : line.said }, food), asked: done };
      return put({ ...next, said: { ...next.said, text: UNKNOWN.test(text) || d.kind === 'pasta' ? line.said.text : `${text.toLowerCase().replace(/[.,!?]/g, ' ').replace(/\s+/g, ' ').trim()} ${line.said.text}`.trim() } });
    }
    case 'amount': {
      if (UNKNOWN.test(text)) return { lines, again: 'No problem. Pick the closest size.' };
      const a = parseAmount(text);
      if (/\b(same as (last|usual)|the usual|my usual|last time)\b/i.test(text)) { const u = lastAmount(ctx.entries, line.food!); if (u) return put(withAmount(line, { grams: Math.round(u), how: `${Math.round(u)} g` })); }
      // "300 grams with the bones": the measured bone-in record, so bones aren't counted as food.
      const bone = /\b(with (the )?bones?|bone[- ]in|bones? included)\b/i.test(text) ? boneInFood(line.food!, boneInQuery(line.food!.name)) : null;
      const g = a.qty != null ? gramsFor(bone ?? line.food!, a.qty, a.unit ?? (a.size ? null : ask.unit ?? null), a.size) : null;
      if (!g) return { lines, again: a.qty != null && a.unit ? `I don’t know the weight of one ${a.unit} of that. Pick a size, or say it in grams.` : 'I didn’t catch how much. Pick a size, or say a number.' };
      return put(withAmount({ ...line, ...(bone && { food: bone, options: [bone, ...line.options].slice(0, 6) }) }, g));
    }
    case 'soup':
    case 'swallow': {
      const marked = lines.map((l) => (l.key === line.key ? { ...l, asked: { ...l.asked, [ask.kind]: true } } : l));
      if (NO.test(text)) return { lines: marked };
      const more = understand(text.replace(/^(yes|yeah|yep|yea)[,.]?\s*/i, ''), ctx, marked);
      return more.length > marked.length ? { lines: more } : { lines, again: ask.text };
    }
  }
}

/** A new result from speech recognition joined to what came before. Some Android phones repeat the whole sentence in every part. */
export function joinHeard(parts: string[]): string {
  return parts.map((p) => p.trim()).filter(Boolean).reduce((all, p) => (p.toLowerCase().startsWith(all.toLowerCase()) ? p : all.toLowerCase().endsWith(p.toLowerCase()) ? all : `${all} ${p}`), '').trim();
}

/** The language to listen in: English as spoken where the person lives, when their phone is set to English. */
export function listenLang(device: string | undefined, country: string | undefined): string {
  const d = device || 'en-GB';
  if (!/^en\b/i.test(d)) return d;
  const by: Record<string, string> = { nigeria: 'en-NG', ghana: 'en-GH', kenya: 'en-KE', tanzania: 'en-TZ', 'south africa': 'en-ZA', india: 'en-IN', australia: 'en-AU', canada: 'en-CA', ireland: 'en-IE', philippines: 'en-PH', singapore: 'en-SG', 'new zealand': 'en-NZ', 'united kingdom': 'en-GB', 'united states': 'en-US' };
  return by[country?.trim().toLowerCase() ?? ''] ?? d;
}
