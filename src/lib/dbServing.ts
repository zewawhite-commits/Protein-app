import type { Food } from './types.js';
import { densityOf, groupOf, isLiquidKind, unitOptions, type EntryMeasure, type FoodGroup } from './units.js';
import { usualServing } from './usualServing.js';

/**
 * The serving a food's own record gives, which is what every search result shows and what Quick add logs:
 * 100 g; 100 ml for a drink; the label's serving for a product; and for food that comes in ones or by the spoon,
 * the record's measured egg, slice, medium apple or tablespoon.
 *
 * A size we only estimate (a bowl, a plate, "1 usual serving") is never used here: it is offered under Customise.
 */
export interface DbServing { /** "100 g", "1 slice (28 g)" */ text: string; grams: number; qty: number; /** The unit's name in unitOptions. */ unit: 'g' | 'ml' | 'item'; label: string }

const ONES = new Set<FoodGroup>(['eggs', 'bread', 'fruit', 'desserts', 'snacks', 'mixed', 'vegetables', 'tubers']);
const VAGUE = /\b(cup|bowl|plate|serving|portion|container|package|can|bottle|glass|handful|ladle|oz|spoon|chopped|sliced|diced|mashed|pieces|individual|any size|slab|recipe|quantity)\b/i;
const SPOON = /^1 (tbsp|tablespoon|tsp|teaspoon)\b/i;
const g1 = (g: number) => (g < 10 ? Math.round(g * 10) / 10 : Math.round(g));
const item = (label: string, grams: number): DbServing => {
  const l = label.replace(/\btablespoons?\b/i, 'tbsp').replace(/\bteaspoons?\b/i, 'tsp').replace(/^0\.5 /, '½ ').replace(/ \([^)]*(?:dia|long|"|inch)[^)]*\)/i, '').replace(/ \((?:average weight|1 NLEA serving)\)| or regular| or thick| or thin/gi, '').replace(/^1 medium slice/i, '1 slice').replace(/,.*$/, '').trim();
  return { text: /\d ?(g|ml)\b/i.test(l) ? l : `${l} (${g1(grams)} g)`, grams, qty: 1, unit: 'item', label };
};
const HUNDRED: DbServing = { text: '100 g', grams: 100, qty: 100, unit: 'g', label: 'g' };

export function dbServing(f: Food): DbServing {
  const all = (f.portions ?? []).filter((p) => p.grams > 0), shop = f.source === 'off' || f.source === 'usda-branded';
  const d = densityOf(f), ml = d && isLiquidKind(d.kind) ? { text: '100 ml', grams: Math.round(d.gPerMl * 1000) / 10, qty: 100, unit: 'ml' as const, label: 'ml' } : null;
  if (shop) {
    const own = all.find((p) => p.grams >= 1 && p.grams <= 600 && !/^100 ?(g|ml)$/i.test(p.label) && !/typical/i.test(p.label));
    return own ? item(own.label, own.grams) : ml ?? HUNDRED;
  }
  // Something the person made or typed in keeps the serving they gave it.
  if (f.source === 'custom') { const one = usualServing(f); return /^100 g$/i.test(one.label) || /typical/.test(one.label) ? HUNDRED : item(one.label, one.grams); }
  // Our own dishes are recorded per 100 g; their plates and bowls are estimates.
  if (f.source === 'recipe') return HUNDRED;
  const one = usualServing(f), rich = (f.per100.fat ?? 0) > 60 || /^(oil|butter|sugars?|honey|syrups?|spices?|salt|jams?|mustard|ketchup|catsup|mayonnaise|vinegar|soy sauce|sauce)\b/i.test(f.name);
  if (rich) { const s = all.filter((p) => SPOON.test(p.label) && !/typical/i.test(p.label)); const p = (/^(spices?|salt|sugars?)\b/i.test(f.name) ? s.find((x) => /tsp|teaspoon/i.test(x.label)) : undefined) ?? s.find((x) => /tbsp|tablespoon/i.test(x.label)) ?? s[0]; if (p) return item(p.label, p.grams); }
  if (ONES.has(groupOf(f)) && !/typical/.test(one.label) && /^(1|½|0\.5) /.test(one.label) && !VAGUE.test(one.label)) return item(one.label, one.grams);
  return ml ?? HUNDRED;
}

/** The same serving as an amount and a unit of the portion editor. */
export function servingUnit(f: Food, s = dbServing(f), units = unitOptions(f)) {
  const g = units.find((u) => u.key === 'g') ?? units[0];
  if (s.unit === 'item') { const u = units.filter((o) => o.kind === 'household' && !o.part && Math.abs(o.grams - s.grams) < 0.6).sort((a, b) => Number(b.key === s.label) - Number(a.key === s.label) || Number(!!a.alias) - Number(!!b.alias))[0]; return u ? { unit: u, amount: '1' } : { unit: g, amount: String(g1(s.grams)) }; }
  const u = units.find((o) => o.key === s.unit) ?? g;
  return { unit: u, amount: String(u === g ? g1(s.grams) : s.qty) };
}

/** What a diary entry keeps beside the grams when the original serving is logged. */
export function servingMeasure(f: Food, s = dbServing(f)): EntryMeasure | undefined {
  const { unit, amount } = servingUnit(f, s);
  return unit.key === 'g' ? undefined : { qty: Number(amount), unit: unit.label, key: unit.key, each: unit.grams };
}

const PINCH = /^(all-?spice|anise|baking (powder|soda)|bicarbonate|basil|bay lea|bouillon|stock cube|caraway|cardamom|cayenne|celery seed|chervil|chil(l)?i powder|cinnamon|cloves?|cocoa|coriander (leaf|seed)|cream of tartar|cumin|curry powder|dill|fennel seed|fenugreek|five spice|garam masala|garlic powder|gelatine|ginger, ground|mace|marjoram|mustard powder|nutmeg|onion powder|oregano|paprika|parsley, dried|pepper, (black|white|cayenne|ground)|black pepper|white pepper|poppy seed|rosemary|saffron|sage|salt|savory|sesame seed|spices?|sugars?|sumac|tarragon|thyme|turmeric|vanilla|vinegar|yeast)\b|^(ground|dried) (cinnamon|ginger|cumin|coriander|nutmeg|turmeric|cloves|thyme|oregano|basil|mint|sage|parsley|allspice|cardamom|pepper|cayenne)\b|\b(powder|granules|instant, dry)\b|,.*\b(not reconstituted|dry mix)\b/i;
/** Eaten by the pinch or the spoon, so 100 g of it is never what somebody had. */
export const spooned = (f: Pick<Food, 'name' | 'category' | 'source' | 'per100'>): boolean => {
  if (f.source === 'recipe' || /\b(cooked|boiled|steamed|salads?|soup|ice creams?|ravioli|pasta|made (up|with)|reconstituted|prepared (with|from))\b/i.test(f.name) && !/not reconstituted|oil|margarine|spread/i.test(f.name)) return false;
  const g = groupOf(f);
  return ['oils', 'spreads', 'protein_powder', 'sauces'].includes(g) || (g !== 'nuts' && (f.per100.fat ?? 0) > 60 && !/\bnuts?\b/i.test(f.name)) || /\b(herbs?|spices)\b/i.test(f.category ?? '') || PINCH.test(f.name);
};
