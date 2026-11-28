/**
 * Plant protein finder: groups the plant foods in the database (vegan by their name and ingredients)
 * and ranks them by protein, so vegans, vegetarians and anyone eating more plants can see where
 * protein comes from, per 100 g and per normal serving.
 */
import { fitsDiet } from './goals';
import { isAlcoholic } from './alcohol';
import type { Food } from './types';

export const PLANT_GROUPS = [
  { id: 'beans', label: 'Beans & lentils', re: /\b(beans?|lentils?|dh?al|cowpeas?|black-eyed|mung|fava|broad beans?|gandules|pigeon peas?|moong|masoor|toor|urad)\b/i },
  { id: 'chickpeas', label: 'Chickpeas', re: /\b(chickpeas?|garbanzos?|hummus|chana|besan|gram flour)\b/i },
  { id: 'soy', label: 'Soybeans & edamame', re: /\b(soybeans?|soya beans?|edamame|natto|soy nuts?)\b/i },
  { id: 'tofu', label: 'Tofu & tempeh', re: /\b(tofu|tempeh|bean curd|yuba)\b/i },
  { id: 'seitan', label: 'Seitan', re: /\b(seitan|wheat gluten)\b/i },
  { id: 'nuts', label: 'Nuts & seeds', re: /\b(nuts?|almonds?|peanuts?|groundnuts?|cashews?|walnuts?|pistachios?|hazelnuts?|pecans?|seeds?|tahini|peanut butter|almond butter|egusi|melon seeds?)\b/i },
  { id: 'peas', label: 'Peas', re: /\b(green peas|split peas|peas, |peas$|pea protein)\b/i },
  { id: 'grains', label: 'Quinoa & protein grains', re: /\b(quinoa|amaranth|buckwheat|teff|fonio|oats?|millet|spelt|kamut|wheat germ)\b/i },
  { id: 'milks', label: 'Plant milks & yogurts', re: /\b(soy|soya|oat|almond|rice|pea|coconut|cashew|hemp)\s+(milk|yogh?urt|drink|beverage)\b|\bcheese substitute\b|\bvegan cheese\b/i },
  { id: 'alts', label: 'Meat alternatives', re: /\b(veggie burger|vegetarian (sausage|burger|mince|nuggets)|vegan (sausage|burger|mince|nuggets)|meatless|meat substitute|textured vegetable protein|tvp|plant-based (burger|sausage|mince)|mycoprotein|quorn)\b/i },
] as const;
export type PlantGroupId = (typeof PLANT_GROUPS)[number]['id'];

/** Not protein foods even though the name matches (sauces, oils, drinks, sweets). */
const NOT_PROTEIN = /\b(sauce|oil|vinegar|candy|candies|chocolate|syrup|cake|cookie|biscuit|pie|ice cream|margarine|chips?, |jelly|jam|liqueur|sprouts? and)\b/i;

/** A normal serving to show: a piece, cup or serving, or 100 g. */
export function servingOf(food: Food): { label: string; grams: number } {
  const ok = (food.portions ?? []).filter((p) => p.grams >= 15 && p.grams <= 400 && !/inch|nlea|pat\b|\bdash|pinch|tsp|teaspoon/i.test(p.label));
  const score = (l: string) => (/serving|portion|bowl|plate|piece|medium|block|slice/i.test(l) ? 0 : /cup|tbsp|tablespoon|handful|oz/i.test(l) ? 1 : 2);
  return ok.sort((a, b) => score(a.label) - score(b.label))[0] ?? { label: '100 g', grams: 100 };
}

export interface PlantPick { food: Food; group: PlantGroupId | 'dishes'; per100: number; serving: { label: string; grams: number }; perServing: number }

/** Plant foods grouped and ranked by protein per 100 g. Dishes = vegan world dishes with at least 6 g protein per 100 g. */
export function plantProtein(foods: Food[]): PlantPick[] {
  const out: PlantPick[] = [];
  const seen = new Set<string>();
  for (const f of foods) {
    const p = f.per100.protein ?? 0;
    if (p < 3 || isAlcoholic(f.name) || NOT_PROTEIN.test(f.name) || !fitsDiet(f, 'vegan')) continue;
    const key = f.name.toLowerCase().split(/[,(]/)[0].trim() + '|' + Math.round(p);
    if (seen.has(key)) continue;
    let group: PlantPick['group'] | null = null;
    if (f.source === 'recipe') group = p >= 6 ? 'dishes' : null;
    else group = PLANT_GROUPS.find((g) => g.re.test(f.name))?.id ?? null;
    if (!group) continue;
    seen.add(key);
    const serving = servingOf(f);
    out.push({ food: f, group, per100: p, serving, perServing: (p * serving.grams) / 100 });
  }
  return out.sort((a, b) => b.per100 - a.per100);
}
