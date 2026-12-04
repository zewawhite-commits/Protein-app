/**
 * Nutivili Universal Search: reads what someone typed or said and works out what they want.
 * It never makes up food or numbers: it only picks the words to search the existing food and
 * recipe databases with, the filters to apply, and an action to offer (always confirmed first).
 */
import { parseSaid } from './describe.js';
import type { Meal } from './types.js';

export type SearchAction =
  | { kind: 'log'; text: string }
  | { kind: 'grocery'; item: string }
  | { kind: 'totals'; when: 'today' | 'yesterday' }
  | { kind: 'diary'; when: 'today' | 'yesterday'; meal?: Meal }
  | { kind: 'nav'; to: string; label: string }
  | { kind: 'have'; items: string[] }
  | { kind: 'pantry' }
  | { kind: 'ingredientsFor'; dish: string };

export interface RecipeWants { type?: 'Breakfast' | 'Mains' | 'Snacks & street food' | 'Desserts' | 'Soups & stews' | 'Salads & sides' | 'Drinks'; highProtein?: boolean; minProtein?: number; lowCal?: boolean; maxKcal?: number }

export interface ParsedSearch {
  /** Words to search the databases with (may be empty when only filters or an action apply). */
  query: string;
  action?: SearchAction;
  /** "100g boiled rice", "two boiled eggs": the amount asked for. */
  amount?: { qty: number | null; unit: string | null };
  recipe?: RecipeWants;
  /** "my chicken recipes": only the person's own foods and recipes. */
  mine?: boolean;
}

const NAV: [RegExp, string, string][] = [
  [/^(?:my )?(?:progress|weight|charts?|trends?|stats)$/, '/insights', 'Progress'],
  [/^(?:a |my |the )?meal ?plan(?:s|ner)?$/, '/coach?view=plan', 'Meal planner'],
  [/^(?:my |the )?(?:grocery|shopping)(?: list)?s?$/, '/grocery', 'Grocery lists'],
  [/^(?:my |the )?pantry$/, '/grocery?pantry=1', 'Pantry'],
  [/^(?:my )?(?:food )?diary$/, '/history', 'Food diary'],
  [/^(?:my )?reports?$/, '/insights?tab=reports', 'Reports'],
  [/^(?:my )?(?:workouts?|exercises?|training)$/, '/train', 'Workouts'],
  [/^(?:my )?settings$/, '/settings', 'Settings'],
  [/^(?:the )?coach$|^nutivili ai$/, '/coach', 'Coach'],
  [/^(?:my )?(?:period|cycle)(?: tracker)?$/, '/wellness/cycle', 'Period tracker'],
  [/^(?:my )?saved meals?$/, '/add?tab=saved', 'Saved meals'],
  [/^(?:my )?(?:saved |own )?foods$/, '/add?tab=myfoods', 'My foods'],
  [/^(?:my )?favou?rites?$/, '/add?tab=favs', 'Favourites'],
  [/^(?:my )?recipes$/, '/recipes?tab=mine', 'My recipes'],
];

const TYPE_WORDS: [RegExp, RecipeWants['type']][] = [
  [/\bbreakfasts?\b/, 'Breakfast'], [/\b(?:lunch(?:es)?|dinners?|suppers?|mains?)\b/, 'Mains'], [/\bsnacks?\b/, 'Snacks & street food'],
  [/\bdesserts?\b/, 'Desserts'], [/\b(?:soups?|stews?)\b/, 'Soups & stews'], [/\bsalads?\b/, 'Salads & sides'],
];

const clean = (s: string) => s.toLowerCase().replace(/[?!.]+$/g, '').replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export function parseSearch(raw: string): ParsedSearch {
  const q = clean(raw);
  if (!q) return { query: '' };

  // Grocery: "add tomatoes to my grocery list", "put milk on the shopping list".
  let m = /^(?:please )?(?:add|put)\s+(.+?)\s+(?:to|on|in(?:to)?)\s+(?:my |the )?(?:grocery|shopping)(?: list)?$/.exec(q);
  if (m) return { query: m[1], action: { kind: 'grocery', item: m[1] } };

  // Totals: "how much protein today", "show my protein intake", "calories left".
  if (/\b(?:how much|how many|what'?s|show|total)\b.*\b(?:protein|calories|kcal|carbs|fat|macros)\b(?!\s+(?:in|of)\b)|\b(?:protein|calories|macros)\s+(?:intake|today|left|so far|eaten)\b/.test(q) && !/\b(?:in|of)\s+\w/.test(q.replace(/\b(?:intake|today|left|so far|eaten)\b/g, '')))
    return { query: '', action: { kind: 'totals', when: /yesterday/.test(q) ? 'yesterday' : 'today' } };

  // Diary: "open yesterday's diary", "my breakfast yesterday", "what did I eat today".
  m = /^(?:open |show )?(?:my )?(yesterday|today)(?:'s)? (?:diary|food|meals|log)$|^(?:open |show )?(?:my )?(?:diary|food) (?:for )?(yesterday|today)$|^what did i eat (yesterday|today)$/.exec(q);
  if (m) return { query: '', action: { kind: 'diary', when: (m[1] ?? m[2] ?? m[3]) as 'today' | 'yesterday' } };
  m = /^(?:show |open )?(?:my )?(breakfast|lunch|dinner|snacks?) (?:yesterday|today)$|^(?:show |open )?(?:yesterday|today)(?:'s)? (breakfast|lunch|dinner|snacks?)$/.exec(q);
  if (m) { const meal = (m[1] ?? m[2]).replace(/s$/, '') as Meal; return { query: '', action: { kind: 'diary', when: /yesterday/.test(q) ? 'yesterday' : 'today', meal: MEALS.includes(meal) ? meal : undefined } }; }

  // Pantry meals: "find meals using ingredients in my pantry", "what can I cook with what I have".
  if (/\bpantry\b|\bwhat i have( at home)?\b/.test(q) && /\b(?:meals?|recipes?|cook|make|eat)\b/.test(q)) return { query: '', action: { kind: 'pantry' } };
  // "I have rice and eggs", "recipes with chicken and spinach", "what can I make with beans".
  m = /^i(?:'ve| have) (?:got )?(.+)$|^(?:meals?|recipes?|dishes|what can i (?:make|cook|eat)) (?:with|using|from) (.+)$/.exec(q);
  if (m) { const items = (m[1] ?? m[2]).split(/,|\band\b|&|\bplus\b/).map((x) => x.replace(/^(?:some|a|an|the)\s+/, '').trim()).filter(Boolean); return { query: items.join(' '), action: { kind: 'have', items } }; }

  // "ingredients for chicken soup".
  m = /^(?:the )?ingredients? (?:for|in|of|to make) (?:a |an |the )?(.+)$/.exec(q);
  if (m) return { query: m[1], action: { kind: 'ingredientsFor', dish: m[1] } };

  // Places in the app: "show my progress", "create a meal plan", "open grocery list".
  const place = q.replace(/^(?:open|show|go to|take me to|create|make|start|view)\s+/, '');
  for (const [re, to, label] of NAV) if (re.test(place)) return { query: '', action: { kind: 'nav', to, label } };

  // Logging: "log two boiled eggs", "I ate jollof rice", "add 100g rice to lunch".
  m = /^(?:please )?(?:log|track|record|i (?:just )?(?:ate|had)|add)\s+(.+?)(?:\s+(?:to|for|in(?:to)?) (?:my )?(?:diary|breakfast|lunch|dinner|snacks?|today))?$/.exec(q);
  if (m) { const said = parseSaid(m[1])[0]; return { query: said?.text ?? m[1], action: { kind: 'log', text: m[1] }, ...(said?.qty != null && { amount: { qty: said.qty, unit: said.unit } }) }; }

  // Questions about one food: "how many calories in suya", "nutrition of egusi", "is garri healthy".
  let text = q.replace(/^(?:how many (?:calories|kcal)|how much (?:protein|fat|carbs?)|calories|protein|nutrition(?: facts)?|macros)\s+(?:is |are )?(?:in|of|for)\s+(?:a |an |the |one )?/, '').replace(/^is (.+) healthy$/, '$1');

  // Own items: "my chicken recipes", "my saved foods with rice".
  let mine = false;
  m = /^(?:show |find )?my (?:saved |own )?(.*?)\s*(?:recipes?|foods?|meals?)$/.exec(text);
  if (m) { mine = true; text = m[1]; }

  // Recipe wishes: "high protein breakfast", "low calorie lunch", "500 calorie dinner", "40g protein".
  const recipe: RecipeWants = {};
  for (const [re, t] of TYPE_WORDS) if (re.test(text)) { recipe.type = t; text = text.replace(re, ' '); break; }
  if (/\bhigh[- ]?protein\b/.test(text)) { recipe.highProtein = true; text = text.replace(/\bhigh[- ]?protein\b/, ' '); }
  if (/\blow[- ]?(?:cal(?:orie)?s?|kcal)\b/.test(text)) { recipe.lowCal = true; text = text.replace(/\blow[- ]?(?:cal(?:orie)?s?|kcal)\b/, ' '); }
  m = /\b(?:under |below |less than |max )?(\d{2,4})\s*[- ]?(?:kcal|cal(?:orie)?s?)\b/.exec(text);
  if (m) { recipe.maxKcal = Number(m[1]); text = text.replace(m[0], ' '); }
  m = /\b(?:at least |over |min )?(\d{1,3})\s*g?\s*(?:of )?protein\b/.exec(text);
  if (m) { recipe.minProtein = Number(m[1]); text = text.replace(m[0], ' '); }
  text = text.replace(/\b(?:find|show|search|me|a|an|some|recipes?|ideas?|options?|meals?|dishes|for|with|healthy|good|nigerian food)\b/g, (w) => (/^(?:nigerian food)$/.test(w) ? 'nigerian' : ' ')).replace(/\s+/g, ' ').trim();
  const hasRecipe = Object.keys(recipe).length > 0;

  // "100g boiled rice", "two boiled eggs": keep the amount, search the food words.
  const said = !hasRecipe && !mine ? parseSaid(text)[0] : undefined;
  const amount = said?.qty != null ? { qty: said.qty, unit: said.unit } : undefined;
  return { query: amount && said ? said.text : text, ...(amount && { amount }), ...(hasRecipe && { recipe }), ...(mine && { mine }) };
}

/** Search history kept on this device: newest first, with how often each was searched. */
export interface SearchMemory { q: string; at: number; n: number }
const KEY = 'nutivili-search-history';
export function searchHistory(): SearchMemory[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
function writeHistory(list: SearchMemory[]) { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 30))); } catch { /* full */ } }
export function rememberSearch(q: string) {
  const t = q.trim();
  if (t.length < 2) return;
  const list = searchHistory();
  const old = list.find((x) => x.q.toLowerCase() === t.toLowerCase());
  writeHistory([{ q: t, at: Date.now(), n: (old?.n ?? 0) + 1 }, ...list.filter((x) => x !== old)]);
}
export function forgetSearch(q: string) { writeHistory(searchHistory().filter((x) => x.q !== q)); }
export function clearSearchHistory() { writeHistory([]); }
