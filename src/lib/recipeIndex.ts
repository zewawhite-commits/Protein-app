/**
 * The recipe library: every measured dish in the food database (12,000+, worldwide) plus the hand-written
 * recipes with step-by-step methods. Ingredients and amounts come from each dish's measured recipe; the
 * nutrition is the same record the diary logs.
 */
import { realNames } from './recordTags';
import { COUNTRY_DISHES } from '@/data/countryDishes';
import type { Food } from './types';

export type MealType = 'Breakfast' | 'Mains' | 'Soups & stews' | 'Snacks & street food' | 'Desserts' | 'Drinks' | 'Salads & sides';
export const MEAL_TYPES: MealType[] = ['Breakfast', 'Mains', 'Soups & stews', 'Salads & sides', 'Snacks & street food', 'Desserts', 'Drinks'];
export const REGIONS = ['Africa', 'Asia', 'Middle East', 'Europe', 'North America & Caribbean', 'South America', 'Oceania'] as const;
export type Region = (typeof REGIONS)[number];

const MIDDLE_EAST = /Lebanon|Syria|Jordan|Palestine|Israel|Iraq|Iran|Saudi|Yemen|Oman|Qatar|Kuwait|Bahrain|United Arab|Türkiye|Turkey|Egypt/;
const DISH_PLACE = new Map<string, { country: string; region: Region }>();
for (const [country, v] of Object.entries(COUNTRY_DISHES)) {
  const region: Region | null = MIDDLE_EAST.test(country) ? 'Middle East' : v.region === 'Territories' ? null : (REGIONS as readonly string[]).includes(v.region) ? (v.region as Region) : null;
  for (const d of v.dishes) if (!DISH_PLACE.has(d.toLowerCase())) DISH_PLACE.set(d.toLowerCase(), { country, region: region ?? 'North America & Caribbean' });
}

/** The country a dish belongs to, or null when it's eaten everywhere ("Worldwide …" lists) or not placed. */
export function dishPlace(name: string): { country: string; region: Region } | null {
  const p = DISH_PLACE.get(name.split(' (')[0].toLowerCase());
  return p && !/^Worldwide/.test(p.country) ? p : null;
}

const TYPE_RULES: [MealType, RegExp][] = [
  ['Drinks', /\b(juice|tea|coffee|latte|smoothie|shake|milkshake|drink|lemonade|lassi|chai|cocoa|horchata|kunu|zobo|sobolo|water)\b/i],
  ['Desserts', /\b(cake|pudding|ice cream|gelato|sorbet|pie, sweet|tart|cookie|biscuit|brownie|baklava|halwa|halva|kheer|flan|custard|cheesecake|doughnut|donut|churros?|mochi|dessert|sweet|candy|toffee|fudge|crumble|cobbler|trifle|mousse|tiramisu|cannoli|ladoo|jalebi|gulab)\b/i],
  ['Breakfast', /\b(breakfast|porridge|oatmeal|oats|pancakes?|waffles?|omelett?e|scrambled|fried eggs?|eggs benedict|french toast|granola|cereal|muesli|toast|bagel|croissant|congee|pap|ogi|akamu|shakshuka|menemen|frittata|crepes?|muffin|chilaquiles|huevos)\b/i],
  ['Soups & stews', /\b(soup|stew|broth|chowder|curry|chili|gumbo|pottage|ragout|tagine|goulash|bisque|ramen|pho|laksa|dal|dhal)\b/i],
  ['Salads & sides', /\b(salad|slaw|side|chips|fries|plantain, fried|dodo|coleslaw|hummus|dip|sauce)\b/i],
  ['Snacks & street food', /\b(snack|fritters?|puff ?puff|samosa|spring rolls?|empanadas?|pastry|pasty|meat pie|kebab|skewers?|suya|nuggets|wings|popcorn|crisps|nachos|tacos?|sandwich|wrap|burger|hot dog|roll)\b/i],
];
export const mealTypeOf = (name: string): MealType => TYPE_RULES.find(([, re]) => re.test(name))?.[0] ?? 'Mains';

/** Cuisine collections people look for (a recipe can be in more than one: Nigerian is also African). */
export const CUISINES: [string, RegExp][] = [
  ['British & Irish', /^(United Kingdom|England|Scotland|Wales|Ireland|Northern Ireland)$/],
  ['European', /^(France|Germany|Austria|Switzerland|Belgium|Netherlands|Luxembourg|Poland|Czech|Slovakia|Hungary|Romania|Bulgaria|Russia|Ukraine|Belarus|Sweden|Norway|Denmark|Finland|Iceland|Estonia|Latvia|Lithuania|Serbia|Croatia|Slovenia|Bosnia|Montenegro|North Macedonia|Albania|Moldova|Liechtenstein|Monaco|Andorra|San Marino|Georgia|Armenia|Azerbaijan)/],
  ['Mediterranean', /^(Italy|Spain|Portugal|Greece|Cyprus|Malta|Croatia|Türkiye|Turkey|Lebanon|Morocco|Tunisia|Israel)/],
  ['American', /^(United States|Canada)/],
  ['Latin American', /^(Mexico|Guatemala|Honduras|El Salvador|Nicaragua|Costa Rica|Panama|Belize|Brazil|Argentina|Colombia|Peru|Chile|Venezuela|Ecuador|Bolivia|Paraguay|Uruguay)/],
  ['Caribbean', /^(Jamaica|Trinidad|Haiti|Dominican|Cuba|Puerto Rico|Barbados|Bahamas|Grenada|Saint|St |Antigua|Dominica|Guyana|Suriname|Aruba|Cura|Bermuda|Cayman)/],
  ['Middle Eastern', MIDDLE_EAST],
  ['South Asian', /^(India|Pakistan|Bangladesh|Sri Lanka|Nepal|Bhutan|Maldives|Afghanistan)/],
  ['East Asian', /^(China|Japan|South Korea|North Korea|Korea|Taiwan|Hong Kong|Macau|Mongolia)/],
  ['Southeast Asian', /^(Thailand|Vietnam|Philippines|Indonesia|Malaysia|Singapore|Myanmar|Cambodia|Laos|Brunei|Timor)/],
  ['Nigerian', /^Nigeria$/],
  ['Ghanaian', /^Ghana$/],
  ['African', /^(Nigeria|Ghana|Senegal|Ivory|Côte|Benin|Togo|Sierra|Liberia|Guinea|Gambia|Mali|Burkina|Niger|Cameroon|Cabo|Mauritania|Chad|Kenya|Tanzania|Uganda|Rwanda|Burundi|Ethiopia|Eritrea|Somalia|Djibouti|South Sudan|Sudan|Madagascar|Malawi|Mozambique|Zambia|Comoros|Seychelles|Mauritius|South Africa|Zimbabwe|Botswana|Namibia|Lesotho|Eswatini|Angola|Congo|DR Congo|Gabon|Central African|Equatorial|São Tomé|Algeria|Morocco|Tunisia|Libya|Egypt)/],
  ['Oceania', /^(Australia|New Zealand|Fiji|Samoa|Tonga|Papua|Vanuatu|Solomon|Kiribati|Nauru|Tuvalu|Palau|Marshall|Micronesia)/],
];
const STYLE: [RegExp, string[]][] = [
  [/^(Indian|South Asian|Anglo-Indian|Pakistani|Bangladeshi|Sri Lankan)/, ['South Asian']],
  [/^(Thai|Vietnamese|Filipino|Indonesian|Malaysian|Burmese|Cambodian)/, ['Southeast Asian']],
  [/^(Chinese|Japanese|Korean|East Asian|Taiwanese)/, ['East Asian']],
  [/^(Nigerian)/, ['Nigerian', 'African']], [/^(Ghanaian)/, ['Ghanaian', 'African']], [/(West|East|North|South(ern)?) African|^Cameroonian|^Ethiopian|^Kenyan|^African/, ['African']],
  [/^(Italian|Greek|Spanish|Portuguese|Turkish)/, ['Mediterranean']], [/^(French|German|Russian|Polish|European)/, ['European']],
  [/^(British|English|Scottish|Irish)/, ['British & Irish']], [/^(American|North American|Italian-American|Canadian)/, ['American']],
  [/^(Mexican|Brazilian|Latin American|Peruvian|Argentine|Colombian)/, ['Latin American']], [/^Caribbean|^Jamaican/, ['Caribbean']],
  [/^(Middle Eastern|Iranian|Lebanese|Gulf|Persian)/, ['Middle Eastern']],
];
/** Cuisines for a recipe: by its country, or by its style ("Thai standard recipe") when it has no country. */
export const cuisinesOf = (country?: string, style = '') => {
  if (country) return CUISINES.filter(([, re]) => re.test(country)).map(([c]) => c);
  return [...new Set(STYLE.filter(([re]) => re.test(style)).flatMap(([, c]) => c))];
};

export interface IndexedRecipe { food: Food; name: string; country?: string; region?: Region; cuisine: string; type: MealType; ingredients: { grams: number; name: string }[]; yieldGrams?: number }

/** "West African standard recipe (…), per 420 g cooked: 187.5 g Rice, white [USDA 1]; 100 g Chicken…" */
export function parseNote(note = ''): { cuisine: string; yieldGrams?: number; ingredients: { grams: number; name: string }[] } {
  const m = /^(.*?) standard recipe.*?per ([\d.]+) g[^:]*:(.*)$/s.exec(note);
  if (!m) return { cuisine: '', ingredients: [] };
  const ingredients = realNames(m[3]).split(';').map((s) => /([\d.]+)\s*g\s+(.+)/.exec(s.trim())).filter(Boolean).map((x) => ({ grams: Number(x![1]), name: x![2].replace(/\s*\[[^\]]*\]\s*$/, '').trim() }));
  return { cuisine: m[1].trim(), yieldGrams: Number(m[2]), ingredients };
}

export function buildIndex(foods: Food[]): IndexedRecipe[] {
  const out: IndexedRecipe[] = [];
  for (const f of foods) {
    if (f.source !== 'recipe') continue;
    const name = f.name.split(' (')[0];
    const p = parseNote(f.sourceNote);
    if (!p.ingredients.length) continue;
    const base = (/version of ([^)]+)\)/.exec(f.sourceNote ?? '')?.[1] ?? name.replace(/^(Vegan|Vegetarian) /, '').replace(/, served with .*$/, '')).toLowerCase();
    const place = DISH_PLACE.get(name.toLowerCase()) ?? DISH_PLACE.get(base);
    out.push({ food: f, name, country: place?.country, region: place?.region, cuisine: p.cuisine, type: mealTypeOf(name), ingredients: p.ingredients, yieldGrams: p.yieldGrams });
  }
  // Mix regions so the list opens with dishes from all over the world, not one region first.
  const byRegion = new Map<string, IndexedRecipe[]>();
  for (const r of out) { const k = r.region ?? 'Worldwide'; byRegion.set(k, [...(byRegion.get(k) ?? []), r]); }
  // Within a region, a stable shuffle so one country doesn't fill the first screen.
  const h = (s: string) => { let x = 0; for (const ch of s) x = (x * 31 + ch.charCodeAt(0)) | 0; return x; };
  const lists = [...byRegion.values()].map((l) => l.sort((a, b) => h(a.name) - h(b.name)));
  const mixed: IndexedRecipe[] = [];
  for (let i = 0; mixed.length < out.length; i++) for (const l of lists) if (l[i]) mixed.push(l[i]);
  return mixed;
}
