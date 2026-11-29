/**
 * Plant protein coach: affordable, easy-to-find plant (and, for vegetarians, dairy/egg) protein foods for
 * the person's region, and a simple way to close today's protein gap with them. Numbers come from the
 * food database; prices aren't guessed — the lists favour foods that are cheap staples in that region.
 */
import { fitsDiet } from './goals';
import { servingOf } from './plantProtein';
import type { Diet, Food } from './types';

/** Everyday, low-cost protein staples by region (searched in the database). */
const STAPLES: Record<string, string[]> = {
  'West Africa': ['cowpeas boiled', 'moi moi', 'akara', 'groundnuts roasted', 'beans porridge', 'soy milk', 'tofu', 'melon seeds egusi', 'kuli kuli', 'bambara groundnut'],
  'East Africa': ['beans boiled', 'githeri', 'lentils boiled', 'groundnuts roasted', 'green grams mung beans', 'chickpeas boiled', 'soy milk', 'peas boiled'],
  'Southern Africa': ['beans boiled', 'peanut butter', 'lentils boiled', 'samp and beans', 'soy mince', 'chickpeas boiled', 'peas boiled'],
  'North Africa & Middle East': ['chickpeas boiled', 'lentils boiled', 'fava beans ful', 'hummus', 'falafel', 'tahini', 'bulgur', 'peanuts'],
  'South Asia': ['dal lentils', 'chana chickpeas boiled', 'rajma kidney beans', 'moong dal', 'soya chunks', 'peanuts roasted', 'besan chickpea flour', 'tofu'],
  'East Asia': ['tofu firm', 'edamame', 'soy milk', 'tempeh', 'mung beans', 'peanuts', 'seitan', 'natto'],
  'Southeast Asia': ['tempeh', 'tofu firm', 'mung beans', 'peanuts', 'soy milk', 'edamame', 'chickpeas boiled'],
  Europe: ['lentils boiled', 'chickpeas boiled', 'kidney beans boiled', 'baked beans', 'oats', 'peanut butter', 'tofu firm', 'split peas', 'soy milk'],
  'North America & Caribbean': ['black beans boiled', 'kidney beans boiled', 'peanut butter', 'lentils boiled', 'chickpeas boiled', 'pigeon peas gandules', 'oats', 'tofu firm', 'soy milk'],
  'South America': ['black beans boiled', 'lentils boiled', 'peanuts', 'quinoa cooked', 'chickpeas boiled', 'kidney beans boiled', 'soy milk'],
  Oceania: ['baked beans', 'lentils boiled', 'chickpeas boiled', 'peanut butter', 'tofu firm', 'oats', 'soy milk'],
};
/** Vegetarians (not vegans) can also use these cheap staples. */
const VEGETARIAN_EXTRA = ['eggs boiled', 'milk', 'yogurt plain', 'cottage cheese', 'paneer'];

const COUNTRY_REGION: [RegExp, string][] = [
  [/nigeria|ghana|senegal|ivory|côte|benin|togo|sierra|liberia|guinea|gambia|mali|burkina|niger|cameroon|cabo|mauritania|chad/i, 'West Africa'],
  [/kenya|tanzania|uganda|rwanda|burundi|ethiopia|eritrea|somalia|djibouti|south sudan|sudan|madagascar|malawi|mozambique|zambia|comoros|seychelles|mauritius/i, 'East Africa'],
  [/south africa|zimbabwe|botswana|namibia|lesotho|eswatini|angola/i, 'Southern Africa'],
  [/egypt|morocco|algeria|tunisia|libya|lebanon|syria|jordan|palestine|israel|iraq|iran|saudi|yemen|oman|qatar|kuwait|bahrain|emirates|türkiye|turkey/i, 'North Africa & Middle East'],
  [/india|pakistan|bangladesh|sri lanka|nepal|bhutan|maldives|afghanistan/i, 'South Asia'],
  [/china|japan|korea|taiwan|hong kong|macau|mongolia/i, 'East Asia'],
  [/thailand|vietnam|philippines|indonesia|malaysia|singapore|myanmar|cambodia|laos|brunei|timor/i, 'Southeast Asia'],
  [/brazil|argentina|colombia|peru|chile|venezuela|ecuador|bolivia|paraguay|uruguay|guyana|suriname/i, 'South America'],
  [/united states|america|canada|mexico|jamaica|trinidad|haiti|dominican|cuba|puerto|barbados|bahamas|guatemala|honduras|salvador|nicaragua|costa rica|panama|belize|grenada|lucia|vincent|kitts|antigua|dominica/i, 'North America & Caribbean'],
  [/australia|new zealand|fiji|samoa|tonga|papua|vanuatu|solomon|kiribati/i, 'Oceania'],
];
export const regionFor = (country?: string) => COUNTRY_REGION.find(([re]) => re.test(country ?? ''))?.[1] ?? 'Europe';

export interface CoachPick { food: Food; serving: { label: string; grams: number }; protein: number; kcal: number | null }

/** Cheap protein foods for the person's region and diet, best protein per serving first. */
export function stapleProteins(country: string | undefined, diet: Diet | undefined, search: (q: string) => Food[]): CoachPick[] {
  const level = diet === 'vegan' || diet === 'plant-based' ? 'vegan' : 'vegetarian';
  const terms = [...STAPLES[regionFor(country)], ...(level === 'vegetarian' ? VEGETARIAN_EXTRA : [])];
  const seen = new Set<string>();
  const out: CoachPick[] = [];
  for (const t of terms) {
    const f = search(t).find((x) => (x.per100.protein ?? 0) >= 3 && fitsDiet(x, diet && diet !== 'all' && diet !== 'flexitarian' ? diet : level) && !seen.has(x.name.split(',')[0].toLowerCase()));
    if (!f) continue;
    seen.add(f.name.split(',')[0].toLowerCase());
    const serving = servingOf(f);
    out.push({ food: f, serving, protein: (f.per100.protein * serving.grams) / 100, kcal: f.per100.kcal != null ? (f.per100.kcal * serving.grams) / 100 : null });
  }
  return out.sort((a, b) => b.protein - a.protein);
}

/** A few servings from different foods that together close the gap (at most 4, varied). */
export function closeGap(gap: number, picks: CoachPick[]): CoachPick[] {
  if (gap <= 0) return [];
  const chosen: CoachPick[] = [];
  let left = gap;
  for (const p of picks) {
    if (left <= 0 || chosen.length >= 4) break;
    chosen.push(p); left -= p.protein;
  }
  return chosen;
}
