import { aiAllowed } from './aiOk';
import { aiHeaders } from './premium';
import type { LabelRead } from './label';
import type { WebFood } from './webFood';
/**
 * Browser side of photo recognition, plus matching AI suggestions to database records.
 * Nutrient values always come from the matched database record, never from the AI.
 */
import { METHOD_WORDS, pickKey, type CookingMethod, type HiddenExtra, type RecognitionResult, type RecognizedIngredient, type RecognizedItem } from './recognition';
import { foodById, searchFoods } from './foods';
import { alreadyIn, farOff, fitsExtra, mainFood, misfit, rankForScan, type Seen } from './scanMatch';
import { recipePer100 } from './recipeMath';
import { same, words } from './nameFit';
import type { CustomFood, Food } from './types';

/** Server recognition requires Premium and the user has no personal key. */
export class SignInRequiredError extends Error {}

export class PremiumRequiredError extends Error {
  constructor(message = 'Photo recognition is a Premium feature.') {
    super(message);
  }
}

/** Monthly photo-scan allowance used up. */
export class ScanLimitError extends Error {}

/** The connection dropped or took too long: trying again can work (unlike scanning not being switched on). */
export class ConnectionLostError extends Error {
  constructor() { super('The connection dropped before that finished. Try again.'); this.name = 'ConnectionLostError'; }
}

export class RecognitionUnavailableError extends Error {
  constructor() {
    super('Photo recognition is not set up yet.');
  }
}

async function toBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

/**
 * Recognition always goes through the app's server (/api/recognize), which holds the
 * Anthropic key. No AI key ever lives in the browser or on the phone.
 */
/** Recognise foods from a typed description ("2 eggs and a slice of toast"). */
export async function recognizeText(text: string, premiumToken?: string): Promise<RecognitionResult> {
  return send({ text }, premiumToken);
}

export async function recognizePhoto(photo: Blob, premiumToken?: string): Promise<RecognitionResult> {
  return send({ image: await toBase64(photo), mediaType: photo.type || 'image/jpeg' }, premiumToken);
}

/** What's left on the plate after eating: grams left of each food, in the same order (uses one AI scan). */
export async function recognizeLeftovers(photo: Blob, before: { name: string; grams: number }[]): Promise<number[]> {
  const r = await send({ image: await toBase64(photo), mediaType: photo.type || 'image/jpeg', leftovers: before.map((b) => `${b.name}, about ${Math.round(b.grams)} g`) });
  if (!r.isFood) throw new Error(r.note || 'Couldn’t see the leftovers. Try another photo.');
  return before.map((b, i) => {
    const hit = r.items.find((x) => x.name.toLowerCase() === b.name.toLowerCase()) ?? r.items[i];
    return Math.max(0, Math.min(b.grams, hit?.estimatedGrams ?? 0));
  });
}

/** A follow-up about a scanned meal ("no oil", "2 eggs not 3"): the corrected list of foods. */
export async function recognizeFollowUp(items: { name: string; grams: number }[], text: string): Promise<RecognitionResult> {
  return send({ followup: { items: items.map((i) => `${i.name}, about ${Math.round(i.grams)} g`), text } });
}

/** Read a nutrition label from a photo (uses one AI scan). */
export async function readLabelPhoto(photo: Blob): Promise<LabelRead> {
  return (await send({ image: await toBase64(photo), mediaType: photo.type || 'image/jpeg', label: true })) as unknown as LabelRead;
}

/** Read a restaurant menu: its dishes come back like recognised foods, with restaurant-size portions. */
export async function recognizeMenu(photo: Blob, premiumToken?: string): Promise<RecognitionResult> {
  return send({ image: await toBase64(photo), mediaType: photo.type || 'image/jpeg', menu: true }, premiumToken);
}

/** A menu behind a QR code or web link (Plus). */
export async function recognizeMenuUrl(url: string): Promise<RecognitionResult> {
  return send({ menuUrl: url });
}

/** A food none of our sources have, looked up on the web. Null when no page has its nutrition. */
export async function searchWebFood(name: string, country?: string): Promise<WebFood | null> {
  return ((await send({ web: name, country })) as unknown as { food: WebFood | null }).food;
}

async function send(payload: { web?: string; country?: string; image?: string; mediaType?: string; text?: string; label?: boolean; menu?: boolean; menuUrl?: string; leftovers?: string[]; followup?: { items: string[]; text: string } }, premiumToken?: string): Promise<RecognitionResult> {
  void premiumToken;
  // Looking a food up by its name sends nothing about the person.
  if (!payload.web) await aiAllowed();
  let res: Response;
  try {
    res = await fetch('/api/recognize', {
      method: 'POST',
      headers: await aiHeaders(),
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(90_000),
    });
  } catch {
    throw new ConnectionLostError();
  }
  const isJson = res.headers.get('content-type')?.includes('application/json');
  if (!isJson && res.status >= 500 && res.status !== 501) throw new ConnectionLostError();
  if (!isJson || res.status === 404 || res.status === 501) throw new RecognitionUnavailableError();
  const data = (await res.json()) as RecognitionResult & { error?: string };
  if (res.ok) return data;
  if (res.status === 401) throw new SignInRequiredError(data.error);
  if (res.status === 402) throw new PremiumRequiredError(data.error);
  if (res.status === 429) throw new ScanLimitError(data.error);
  throw new Error(data.error || `Recognition failed (${res.status}).`);
}

export interface MatchedIngredient {
  ingredient: RecognizedIngredient;
  candidates: Food[];
}

export interface MatchedItem {
  item: RecognizedItem;
  candidates: Food[];
  /** The first candidate is what this person (or most people) chose for this name before. */
  learned?: 'mine' | 'popular';
  ingredients: MatchedIngredient[];
  /** Extras the photo can't show, each matched to a database food (oil, butter, sugar…). */
  hidden: { extra: HiddenExtra; food: Food }[];
}

/**
 * How sure we are about the AMOUNT (separate from what the food is): from the photo quality
 * and how wide the AI's weight range is.
 */
export function portionConfidence(item: RecognizedItem, quality: 'good' | 'fair' | 'poor'): 'good' | 'rough' | 'unsure' {
  if (!item.estimatedGrams || quality === 'poor') return 'unsure';
  const spread = item.gramsHigh > item.gramsLow ? (item.gramsHigh - item.gramsLow) / item.estimatedGrams : 0.6;
  if (quality === 'good' && spread <= 0.45) return 'good';
  return spread > 0.9 ? 'unsure' : 'rough';
}

/** Look each recognised item (and its ingredients) up in the local databases. Prefers records in the same raw/cooked state. */
export { pickKey };

/** Closest cooking methods to try when the database has no record for the exact one (e.g. no grilled plantain). */
const METHOD_FALLBACK: Record<CookingMethod, string[]> = {
  fried: ['cooked with oil', 'fat added'], 'deep-fried': ['fried', 'cooked with oil'], 'stir-fried': ['fried', 'cooked with oil'],
  grilled: ['roasted', 'baked', 'broiled', 'no added fat'], roasted: ['baked', 'grilled', 'no added fat'], baked: ['roasted', 'no added fat'],
  smoked: ['grilled', 'roasted', 'dried'], boiled: ['no added fat'], steamed: ['boiled', 'no added fat'], stewed: ['boiled', 'braised'],
  raw: [], none: [],
};
const ANY_METHOD = /\b(deep[- ]fried|stir[- ]fried|pan[- ]fried|pan[- ]seared|saut[ée]ed|fried|grilled|roasted|baked|boiled|steamed|stewed|smoked|braised|broiled)\b/gi;
const hasMethod = (q: string) => new RegExp(ANY_METHOD.source, 'i').test(q);

/**
 * Search queries for an item. With a cooking method, the first query names the method,
 * or the closest one the database actually has; queries for a different method are dropped
 * so the wrong preparation (e.g. plantain chips for grilled plantain) doesn't come first.
 */
export function itemQueries(item: RecognizedItem): string[] {
  const base = [...item.searchQueries, item.localName, item.name].filter(Boolean);
  const word = METHOD_WORDS[item.method] ?? '';
  if (!word || item.method === 'raw') return base;
  const head = (base[0] ?? '').toLowerCase().replace(ANY_METHOD, ' ').replace(/\s+/g, ' ').trim();
  const plain = mainFood(item.name).replace(ANY_METHOD, ' ').replace(/\s+/g, ' ').trim();
  const rest = [...new Set([...base.filter((q) => !hasMethod(q)), head, plain])].filter(Boolean);
  for (const w of [word, ...METHOD_FALLBACK[item.method]]) {
    const q = `${head} ${w}`;
    if (searchFoods(q, { limit: 3 }).some((f) => f.name.toLowerCase().includes(w))) return [q, ...rest];
  }
  return rest;
}

/** Candidates for one item; a food people chose for this name before (learned) goes first. */
export function matchItem(item: RecognizedItem, custom: CustomFood[], learned: Record<string, string> = {}, mine: Record<string, string> = learned): MatchedItem {
  const seen: Seen = { name: item.name, state: item.state, method: item.method, kcalCheck: item.kcalCheck };
  let candidates = rankForScan(seen, itemQueries(item), custom, 5);
  const ingredients = (item.ingredients ?? []).map((ingredient) => ({
    ingredient,
    candidates: rankForScan({ name: ingredient.name, state: ingredient.state }, [...ingredient.searchQueries, ingredient.name].filter(Boolean), custom, 3),
  }));
  const mix = blend(item, ingredients);
  if (mix) candidates = (needsMix(seen, candidates[0], ingredients) && !farOff(seen, mix) ? [mix, ...candidates] : [...candidates.slice(0, 1), mix, ...candidates.slice(1)]).slice(0, 5);
  const known = learned[pickKey(item.name)] ?? (item.localName ? learned[pickKey(item.localName)] : undefined);
  const food = known ? (custom.find((c) => c.id === known) ?? foodById(known)) : undefined;
  if (food) candidates = [food, ...candidates.filter((c) => c.id !== food.id)].slice(0, 5);
  return {
    item,
    candidates,
    learned: food ? (mine[pickKey(item.name)] === food.id || (item.localName && mine[pickKey(item.localName)] === food.id) ? 'mine' : 'popular') : undefined,
    ingredients,
    hidden: (item.hidden ?? []).filter((extra) => !alreadyIn(extra.name, candidates[0])).flatMap((extra) => {
      const food = rankForScan({ name: extra.name, state: 'na' }, [...extra.searchQueries, extra.name].filter(Boolean), custom, 5).find((f) => fitsExtra(extra.name, f));
      return food ? [{ extra, food }] : [];
    }),
  };
}

/** A mixed dish worked out from the real records of what's in it, when the scan said how much of it each one is. */
export function blend(item: RecognizedItem, ingredients: MatchedIngredient[]): Food | null {
  const named = ingredients.filter((g) => (g.ingredient.share ?? 0) > 0);
  const all = named.reduce((a, g) => a + g.ingredient.share!, 0);
  const have = named.filter((g) => g.candidates[0]), got = have.reduce((a, g) => a + g.ingredient.share!, 0);
  // Most of the dish has to be accounted for, or the numbers would be about something else.
  if (have.length < 2 || all < 60 || got / all < 0.9) return null;
  const parts = have.map((g) => ({ foodId: g.candidates[0].id, name: g.candidates[0].name, grams: Math.round((1000 * g.ingredient.share!) / got) / 10, per100: g.candidates[0].per100 }));
  return {
    id: `mix:${pickKey(item.name).replace(/\s+/g, '-').slice(0, 60)}`, name: item.name, category: 'Mixed dishes', state: item.state === 'raw' ? 'raw' : 'cooked', source: 'recipe', portions: [],
    per100: recipePer100(parts, parts.reduce((a, x) => a + x.grams, 0)),
    sourceNote: `Estimated from what the photo shows, per 100 g: ${parts.map((x) => `${Math.round(x.grams)} g ${x.name}`).join('; ')}`,
  };
}
/** No record really is this dish: it's the wrong food, or it leaves out a main part that was named. */
function needsMix(seen: Seen, f: Food | undefined, ingredients: MatchedIngredient[]): boolean {
  if (!f || misfit(seen, f) >= 6 || farOff(seen, f)) return true;
  const said = words(seen.name), has = words(`${f.name} ${f.source === 'recipe' ? f.sourceNote ?? '' : ''}`);
  return ingredients.some((g) => (g.ingredient.share ?? 0) >= 15 && words(g.ingredient.name).some((w) => said.some((x) => same(x, w))) && !words(g.ingredient.name).some((w) => has.some((x) => same(x, w))));
}

export function matchItems(result: RecognitionResult & { popular?: Record<string, string> }, custom: CustomFood[], mine: Record<string, string> = {}): MatchedItem[] {
  // Your own past choices win over what most people picked.
  const learned = { ...(result.popular ?? {}), ...mine };
  return result.items.map((item) => matchItem(item, custom, learned, mine));
}

/** Fire-and-forget: tell the server which record the person chose (anonymous, for review). */
export function sendFeedback(items: { aiName: string; localName?: string; cuisine?: string; chosenFoodId: string; chosenName: string; rank: number; kind: 'item' | 'ingredient' }[]) {
  if (!items.length) return;
  // Signed-in only (the server ignores anonymous corrections), so it can't be spammed.
  void aiHeaders().then((headers) => fetch('/api/feedback', { method: 'POST', headers, body: JSON.stringify({ items }), keepalive: true })).catch(() => {});
}
