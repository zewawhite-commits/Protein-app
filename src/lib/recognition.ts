/**
 * AI food recognition with Claude vision.
 *
 * Claude only *identifies* what is in the photo (names, cuisine, raw/cooked, a rough
 * portion guess) and suggests database search terms. It never supplies nutrient values:
 * every number the app shows comes from a database record the user confirms
 * (see nutrition.ts). This module is shared by the browser and api/recognize.ts.
 */
import type Anthropic from '@anthropic-ai/sdk';

export const RECOGNITION_MODEL = 'claude-opus-5-5';

export interface RecognizedItem {
  /** Specific English name, e.g. "Chicken jollof rice". */
  name: string;
  /** Name in the dish's own language/region, or "" if same as name. */
  localName: string;
  /** Cuisine or region, e.g. "Nigerian", "Japanese", "" if generic. */
  cuisine: string;
  /** 1–4 queries phrased like food-composition database entries, most specific first. */
  searchQueries: string[];
  state: 'raw' | 'cooked' | 'dry' | 'na';
  /** Counted pieces and the weight of one, when the food comes in pieces. Used to work the weight out, then dropped. */
  pieces?: number;
  gramsEach?: number;
  /** Rough visual portion estimate in grams (0 = cannot tell). An AI guess — never used without the user confirming. */
  estimatedGrams: number;
  confidence: 'high' | 'medium' | 'low';
  /** How it was cooked, as far as the photo shows ('none' = not applicable, e.g. fruit, bread, drinks). */
  method: CookingMethod;
  /** Portion size compared with a typical adult serving of this food. */
  size: 'small' | 'medium' | 'large';
  /** Likely range for the weight (grams). 0/0 when estimatedGrams is 0. */
  gramsLow: number;
  gramsHigh: number;
  /** Extras the photo can't show (oil, butter, sugar, dressing, sauce), with grams for a little / usual / a lot. */
  hidden: HiddenExtra[];
  /** What this food usually has per 100 g. Only used to notice a database record that can't be this food; never shown or logged. */
  kcalCheck?: number;
  /** For combined dishes: the likely ingredients, so the user can log them one by one. Empty for single foods. */
  ingredients: RecognizedIngredient[];
}

export interface HiddenExtra {
  name: string;
  searchQueries: string[];
  little: number;
  usual: number;
  lot: number;
}

export interface RecognizedIngredient {
  name: string;
  searchQueries: string[];
  state: 'raw' | 'cooked' | 'dry' | 'na';
  /** false for things you usually can't see in the photo (cooking oil, stock, ground seeds). */
  visible: boolean;
  /** Percent of the dish's weight. 0 when unknown, or when it's offered as a hidden extra instead. */
  share?: number;
}

export const COOKING_METHODS = ['fried', 'deep-fried', 'grilled', 'roasted', 'baked', 'boiled', 'steamed', 'stewed', 'stir-fried', 'smoked', 'raw', 'none'] as const;
export type CookingMethod = (typeof COOKING_METHODS)[number];

/** Words to add to a database search for each method (the tables name methods this way). */
export const METHOD_WORDS: Record<CookingMethod, string> = {
  fried: 'fried', 'deep-fried': 'fried', grilled: 'grilled', roasted: 'roasted', baked: 'baked', boiled: 'boiled',
  steamed: 'steamed', stewed: 'stewed', 'stir-fried': 'stir-fried', smoked: 'smoked', raw: 'raw', none: '',
};

/** Same key the app and server use for "what the AI called it". */
export const pickKey = (aiName: string) => aiName.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export interface RecognitionResult {
  isFood: boolean;
  /** Whether the photo is good enough to estimate portions: poor = too dark, blurred, cropped, or at an angle that hides depth. */
  photoQuality: 'good' | 'fair' | 'poor';
  items: RecognizedItem[];
  /** Short note for the user, e.g. "Sauce may hide extra oil". */
  note: string;
}

const SCHEMA = {
  type: 'object',
  properties: {
    isFood: { type: 'boolean' },
    scale: { type: 'string' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          localName: { type: 'string' },
          cuisine: { type: 'string' },
          searchQueries: { type: 'array', items: { type: 'string' } },
          state: { type: 'string', enum: ['raw', 'cooked', 'dry', 'na'] },
          pieces: { type: 'number' },
          gramsEach: { type: 'number' },
          estimatedGrams: { type: 'number' },
          kcalCheck: { type: 'number' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
          method: { type: 'string', enum: [...COOKING_METHODS] },
          size: { type: 'string', enum: ['small', 'medium', 'large'] },
          gramsLow: { type: 'number' },
          gramsHigh: { type: 'number' },
          hidden: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                searchQueries: { type: 'array', items: { type: 'string' } },
                little: { type: 'number' },
                usual: { type: 'number' },
                lot: { type: 'number' },
              },
              required: ['name', 'searchQueries', 'little', 'usual', 'lot'],
              additionalProperties: false,
            },
          },
          ingredients: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                searchQueries: { type: 'array', items: { type: 'string' } },
                state: { type: 'string', enum: ['raw', 'cooked', 'dry', 'na'] },
                visible: { type: 'boolean' },
                share: { type: 'number' },
              },
              required: ['name', 'searchQueries', 'state', 'visible', 'share'],
              additionalProperties: false,
            },
          },
        },
        required: ['name', 'localName', 'cuisine', 'searchQueries', 'state', 'pieces', 'gramsEach', 'estimatedGrams', 'kcalCheck', 'confidence', 'method', 'size', 'gramsLow', 'gramsHigh', 'hidden', 'ingredients'],
        additionalProperties: false,
      },
    },
    photoQuality: { type: 'string', enum: ['good', 'fair', 'poor'] },
    note: { type: 'string' },
  },
  required: ['isFood', 'scale', 'items', 'photoQuality', 'note'],
  additionalProperties: false,
} as const;

/** Goes up whenever the instructions change, so a saved answer from the old ones isn't shown again. */
export const SCAN_VERSION = 3;

const SYSTEM = `You identify foods in photos for a nutrition-tracking app used worldwide.
- Alcoholic drinks aren't logged in this app: leave them out of the list.

For each distinct food you can see, return one item. If a plate has separable parts (e.g. rice, grilled chicken, fried plantain), list them separately. If the food is a combined dish whose parts can't be weighed apart (a curry, soup, stew, sandwich, sushi roll), return the dish as one item.

Recognise dishes from any cuisine in the world — African, Asian, European, the Americas, Middle Eastern, Pacific — as well as packaged products, drinks, snacks, fruit and street food. Be complete: before answering, scan the whole photo and list EVERYTHING that will be eaten or drunk, not only the main protein — the carbohydrate (rice, bread, pasta, potatoes, swallow), vegetables and salad, sauces, dips, dressings and gravy, toppings (cheese, nuts, seeds, avocado), visible oil or butter, side dishes, fruit, desserts and drinks. Small items count. Then prefer the most specific dish name you are confident in, and lower "confidence" when unsure rather than guessing. Use the specific dish name in English in "name" and the local name in "localName" (e.g. name "Spicy rice with tomato and chicken", localName "Jollof rice").

"searchQueries" are used to look the food up in food-composition databases (USDA, UK CoFID) and a packaged-product database. Give 2–4 short queries, most specific first, then more generic fallbacks that such databases are likely to contain, e.g. ["jollof rice", "rice tomato sauce", "rice white cooked"] or ["chicken thigh roasted", "chicken roasted"]. For a branded packaged product, include the brand and product name. When a dish has regional versions and you can tell which one it is (e.g. Nigerian vs Ghanaian jollof, Senegalese thieboudienne, Nigerian fried rice, palm-oil "native" jollof), put that version first, e.g. ["jollof rice ghanaian", "jollof rice", …].

"state": cooked if visibly cooked, raw if raw, dry for dry uncooked grains/pasta, na otherwise.
"method": how it was cooked — fried (shallow/pan), deep-fried, grilled, roasted, baked, boiled, steamed, stewed (in sauce/soup), stir-fried, smoked, raw — or none when it doesn't apply (bread, fruit, drinks, packaged foods). Look for the visual cues: browning and oil sheen (fried), char lines (grilled), a dry browned surface (roasted/baked), a pale moist surface (boiled/steamed), sitting in sauce (stewed). Fried and grilled versions of the same food differ a lot in calories, so put the method in the most specific searchQuery too (e.g. "plantain fried", "chicken thigh grilled").

Portions — estimate carefully, step by step, before giving numbers:
1. Find the scale. Plates differ a lot: many dinner plates are 21–24 cm, large ones 26–28 cm, side plates 15–19 cm, cereal bowls 15–16 cm. Never assume a plate is 26 cm. Work its size out from foods and objects of known size in the same photo: blueberry 1–1.5 cm, raspberry 2 cm, grape or cherry tomato 2.5 cm, broccoli floret 3–5 cm, egg 5.5 cm, baby spinach leaf 4–6 cm, slice of sandwich bread 10–12 cm, fork 19 cm, hand 18 cm, drinks can 6.6 cm wide. Only when there is nothing to compare with, assume 23 cm. Write it in "scale" in under 15 words ("plate about 21 cm, judged from the blueberries").
2. When pieces can be counted, count them one by one into "pieces" and put the weight of one at that size in "gramsEach"; "estimatedGrams" is then pieces × gramsEach. Weighed examples: watermelon cube 7–12 g, pineapple chunk 8–12 g, cantaloupe piece 5–9 g, honeydew cube 8–10 g (large 18 g), cherry or grape tomato 10 g, raspberry 4 g, blueberry 1.5 g, strawberry half 7 g, whole 12 g, broccoli floret 5 g small, 9 g medium, 13 g large, cauliflower floret 6–10 g, brussels sprout 5–10 g, roasted sweet potato cube 4–8 g, roasted potato wedge 9 g, baby potato half 15 g, carrot slice 6 g, green bean 2 g, asparagus spear 5 g, cooked bacon rasher 8–11 g, diced chicken cube 3–6 g, almond 1.2 g, olive 4 g. Use 0 for both when the food doesn't come in pieces (rice, soup, leaves, one steak).
3. Otherwise judge the area it covers and its height, then use its density: cooked rice ~0.8–0.9 g/ml, stews and soups ~1 g/ml. Seen from above, a thin or square pizza slice is about 0.8 g for each cm² (a 7 × 8 cm piece is 45 g), thick-crust pizza about 1.3, scrambled egg or rice in one layer about 1. Leaves are very light: half a plate of loose leaves is only 20–30 g, and a big salad bowl full of them 55–65 g.
4. Look again at the whole plate. Food spread in one layer with gaps weighs less than it looks; food piled over the whole plate or in a deep bowl weighs more than it looks: when meat, grains or beans show between or under leaves in a bowl, more of it is usually hidden below, often as much again. Count those hidden pieces too. Correct both ways.
"estimatedGrams": your best estimate of the edible weight shown (0 if you cannot judge) — without bones, shells or skin you can see is not eaten; for bone-in chicken or fish estimate the meat only. "gramsLow"/"gramsHigh": a realistic range around it — narrow when there's a clear scale reference, wider when there isn't. Blended drinks (smoothies, shakes): list the visible or likely ingredients as separate items with "confidence": "low", never one generic "smoothie". Chicken and fish: name the part or the fish and the cooking method in "name" (e.g. "fried chicken drumstick", "grilled tilapia"). "size": small, medium or large compared with a typical adult serving of that food. The user can weigh the food; this is a starting point.
"hidden": for every item, 0–3 extras that change calories a lot but a photo can't show reliably and that are NOT already counted in the item itself: cooking oil or palm oil (for fried, stewed, stir-fried or sautéed food), butter or ghee, sugar or syrup in drinks, coffee and tea, dressing on salads, mayonnaise or sauce in sandwiches and wraps. Give grams for a little / usual / a lot for this portion (e.g. oil for a plate of fried rice: 5 / 15 / 30). Use [] when nothing hidden is likely (plain fruit, water, grilled meat with no sauce, packaged products whose label covers it). Don't repeat something already listed as its own item.
"photoQuality": good when the food is clear and a scale reference is visible; fair when estimates are rough (no reference, partial view); poor when it's too dark, blurred, cropped, or the angle hides the food — then say in "note" how to retake it (e.g. "Take it from a 45° angle with the whole plate in view").

For a combined dish (soup, stew, curry, rice dish, salad, sandwich…), also list its likely main ingredients in "ingredients" (3–8 items), each with database-style "searchQueries" and its state as it is in the dish. Include ingredients that are usually present but hard to see, such as cooking oil, palm oil, stock fish, crayfish or ground melon seeds, and mark those "visible": false. "share": the percent of the dish's weight that ingredient makes up; the shares of one dish add up to 100. Give 0 to anything you listed in "hidden", because it isn't counted yet. For single foods, return "ingredients": [].

"kcalCheck": the energy this food usually has per 100 g as served (kcal), e.g. cooked rice 130, grilled chicken breast 165, dry granola 470. The app uses it only to notice a database record that can't be this food; people never see it. 0 if you don't know. Don't give any other nutrient values. If the photo contains no food (or only a menu, a person, etc.), set isFood to false and items to [] and explain briefly in "note".`;

/** Run recognition with an Anthropic client (server-side key, or the user's own key in the browser). */
export async function recognizeWithClient(client: Anthropic, imageBase64: string | null, mediaType: string, description?: string, opts: { menu?: boolean; leftovers?: string[] } = {}): Promise<RecognitionResult> {
  const response = await client.beta.messages.create({
    model: RECOGNITION_MODEL,
    max_tokens: 8000,
    // If the model declines, the API retries on a fallback model it picks for the refusal category.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: {
      // Medium effort: a careful look at the plate in a few seconds. ('high' was noticeably slower
      // for little gain; nutrition numbers always come from the food database either way.)
      effort: 'medium',
      format: { type: 'json_schema', schema: SCHEMA as unknown as Record<string, unknown> },
    },
    // The instructions are the same for every scan: cached, so repeat scans pay about 1/20 for them.
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
    messages: [
      {
        role: 'user',
        content: imageBase64
          ? [
              mediaType === 'application/pdf'
                ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: imageBase64 } }
                : { type: 'image', source: { type: 'base64', media_type: mediaType as 'image/jpeg', data: imageBase64 } },
              { type: 'text', text: opts.leftovers?.length
                ? `This is a photo taken AFTER eating: it shows what is LEFT on the plate. Before eating the plate had:\n${opts.leftovers.map((l, i) => `${i + 1}. ${l}`).join('\n')}\nReturn exactly one item per food above, in the same order and with the same name, where estimatedGrams (with a range) is how much of it is LEFT in this photo — 0 if it is all gone. Do not add new foods. If the photo doesn't show a plate or leftovers, set isFood to false and explain in "note".`
                : opts.menu
                ? 'This is a photo of a restaurant, café or takeaway menu, not a plate. List up to 12 main dishes from it as items, as each would be served: use the dish name as written (English in "name", the menu’s own wording in "localName" if different), a typical restaurant portion in estimatedGrams with a range, the cooking method, ingredients for combined dishes, and hidden extras at restaurant levels (restaurants usually use more oil, butter and salt than home cooking). Skip drinks and sides unless the menu is only drinks. photoQuality = how readable the menu is. If it isn’t a menu or food, set isFood to false and explain in "note".'
                : 'Identify every food and drink in this photo — the whole plate, not just the main item.' },
            ]
          : opts.menu
            ? [{ type: 'text', text: `This is the text of a restaurant, café or takeaway menu (opened from its QR code or link). List up to 12 main dishes from it as items, as each would be served: use the dish name as written (English in "name", the menu’s own wording in "localName" if different), a typical restaurant portion in estimatedGrams with a range, the cooking method, ingredients for combined dishes, and hidden extras at restaurant levels (restaurants usually use more oil, butter and salt than home cooking). Skip drinks and sides unless the menu is only drinks. Use photoQuality "good" if the menu text is clear, else "fair". If it isn’t a menu, set isFood to false and explain in "note".\n\nMenu:\n${(description ?? '').slice(0, 14000)}` }]
          : [{ type: 'text', text: `There is no photo. The person described what they ate: "${description ?? ''}". Identify each food from the description (treat it as if you had seen it). Use any amounts they give for estimatedGrams (convert cups, pieces, slices to grams); otherwise estimate a typical portion. Use photoQuality "fair" (there is no photo) and give a range. Only list foods they actually said. Never add sauces, oils, butter, milk, cream, sugar, toppings, sides or a cooking method they did not say, and never turn a plain food into a recipe ("I made chicken" is chicken, not chicken in white sauce). If a food is vague ("chicken", "rice", "fish", "pasta", "a smoothie"), keep it plain with method "none", confidence "low", no hidden extras, and say in note what to ask (which part, how it was cooked, which type, what went in).` }],
      },
    ],
  });

  if (response.stop_reason === 'refusal') throw new Error('The photo could not be analysed. Try another photo or search manually.');
  const text = response.content.find((b) => b.type === 'text');
  // An answer that was cut off or broke its format is thrown away, never half used: part of a plate would log too few calories.
  if (response.stop_reason !== 'end_turn' || !text || text.type !== 'text') throw new Error('The scan didn’t finish. Please try again.');
  let raw: RawResult;
  try { raw = JSON.parse(text.text) as RawResult; } catch { throw new Error('The scan didn’t finish. Please try again.'); }
  return sanitize(raw);
}

/** Defensive cleanup of the model output before it reaches the UI. */
type RawItem = Omit<RecognizedItem, 'method' | 'size' | 'gramsLow' | 'gramsHigh' | 'hidden'> & Partial<Pick<RecognizedItem, 'method' | 'size' | 'gramsLow' | 'gramsHigh' | 'hidden'>>;
type RawResult = Omit<RecognitionResult, 'photoQuality' | 'items'> & { photoQuality?: string; items: RawItem[] };

export function sanitize(raw: RawResult): RecognitionResult {
  const items = (raw.items ?? []).slice(0, 14).map((i) => ({
    ...i,
    name: shortName(String(i.name ?? '')),
    localName: String(i.localName ?? '').slice(0, 80),
    cuisine: String(i.cuisine ?? '').slice(0, 40),
    searchQueries: (i.searchQueries ?? []).map((q) => String(q).slice(0, 60)).filter(Boolean).slice(0, 4),
    kcalCheck: Number.isFinite(i.kcalCheck) && i.kcalCheck! > 0 && i.kcalCheck! <= 902 ? Math.round(i.kcalCheck!) : undefined,
    pieces: undefined, gramsEach: undefined,
    estimatedGrams: weight(i),
    method: i.method && (COOKING_METHODS as readonly string[]).includes(i.method) ? i.method : ('none' as CookingMethod),
    size: i.size && (['small', 'medium', 'large'] as const).includes(i.size) ? i.size : ('medium' as const),
    ...range(i),
    hidden: (Array.isArray(i.hidden) ? i.hidden : []).slice(0, 3).map((h) => {
      const g = (v: unknown) => (Number.isFinite(v) ? Math.max(0, Math.min(200, Math.round(v as number))) : 0);
      const little = g(h?.little), usual = Math.max(little, g(h?.usual)), lot = Math.max(usual, g(h?.lot));
      return { name: String(h?.name ?? '').slice(0, 40), searchQueries: (h?.searchQueries ?? []).map((q) => String(q).slice(0, 60)).filter(Boolean).slice(0, 3), little, usual, lot };
    }).filter((h) => h.name && h.usual > 0),
    ingredients: (i.ingredients ?? []).slice(0, 10).map((g) => ({
      name: String(g.name ?? '').slice(0, 60),
      searchQueries: (g.searchQueries ?? []).map((q) => String(q).slice(0, 60)).filter(Boolean).slice(0, 3),
      state: (['raw', 'cooked', 'dry', 'na'] as const).includes(g.state) ? g.state : 'na',
      visible: g.visible !== false,
      share: Number.isFinite(g.share) ? Math.max(0, Math.min(100, Math.round(g.share!))) : 0,
    })).filter((g) => g.name),
  }));
  const photoQuality: RecognitionResult['photoQuality'] = raw.photoQuality === 'good' || raw.photoQuality === 'poor' ? raw.photoQuality : 'fair';
  return { isFood: !!raw.isFood, photoQuality, items, note: String(raw.note ?? '').slice(0, 200) };
}

/** Never cut in the middle of a word. */
const shortName = (n: string) => (n.length <= 80 ? n : n.slice(0, 81).replace(/[\s,]+\S*$/, ''));

/** Counted pieces decide the weight: the count and the weight of one are seen, their product is only arithmetic. */
function weight(i: Partial<RawItem>): number {
  const n = i.pieces ?? 0, each = i.gramsEach ?? 0;
  const g = Number.isFinite(n) && Number.isFinite(each) && n >= 2 && n <= 200 && each > 0 ? n * each : i.estimatedGrams;
  return Number.isFinite(g) ? Math.max(0, Math.min(2000, Math.round(g!))) : 0;
}

/** A sane weight range around the estimate (low ≤ estimate ≤ high). */
function range(i: Partial<RawItem>): { gramsLow: number; gramsHigh: number } {
  const g = weight(i);
  if (!g) return { gramsLow: 0, gramsHigh: 0 };
  const lo = Number.isFinite(i.gramsLow) ? Math.round(i.gramsLow!) : Math.round(g * 0.75);
  const hi = Number.isFinite(i.gramsHigh) ? Math.round(i.gramsHigh!) : Math.round(g * 1.3);
  return { gramsLow: Math.max(1, Math.min(lo, g)), gramsHigh: Math.min(3000, Math.max(hi, g)) };
}
