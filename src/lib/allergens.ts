/**
 * Allergy and avoid-list checks by food name (and recipe ingredients). Used when logging
 * and searching, and on the server to check what the AI suggests.
 *
 * Name matching can't see inside a product the way a full ingredients list does, so the
 * app treats a match as "may contain" and always tells people to check labels. It errs
 * towards warning: e.g. suya is flagged for peanuts because the spice mix (yaji) usually
 * contains groundnut.
 */
import { realNames } from './recordTags.js';

type Rule = { words: string[]; except?: string[] };

const RULES: Record<string, Rule> = {
  Peanuts: { words: ['peanut', 'groundnut', 'kuli kuli', 'kuli-kuli', 'satay', 'suya', 'yaji', 'arachis', 'monkey nut', 'gado gado', 'gado-gado', 'kare-kare', 'maafe', 'mafe', 'domoda', 'nkatenkwan'] },
  'Tree nuts': {
    words: ['almond', 'cashew', 'walnut', 'pecan', 'hazelnut', 'pistachio', 'macadamia', 'brazil nut', 'pine nut', 'praline', 'marzipan', 'nutella', 'nut', 'mixed nuts', 'nut butter', 'baklava', 'pesto', 'badam', 'kaju', 'akhrot', 'pista'],
    except: ['nuts, coconut', 'peanut', 'groundnut', 'coconut', 'doughnut', 'donut', 'nutmeg', 'butternut', 'water chestnut', 'tiger nut', 'nutrition', 'nutritional'],
  },
  Dairy: {
    words: ['milk', 'cheese', 'butter', 'cream', 'yogurt', 'yoghurt', 'whey', 'casein', 'ghee', 'paneer', 'custard', 'kefir', 'lactose', 'ice cream', 'curd', 'mozzarella', 'cheddar', 'parmesan', 'feta', 'ricotta', 'mascarpone', 'latte', 'cappuccino', 'milkshake', 'labneh', 'wara', 'nono', 'kindirmo', 'wagashi', 'dahi', 'lassi', 'raita', 'kheer', 'payesh', 'kulfi', 'rasmalai', 'rasgulla', 'sandesh', 'malai', 'khoya', 'khoa', 'doodh', 'queso', 'creme fraiche', 'crème fraîche', 'buttermilk', 'fromage frais', 'quark', 'skyr', 'ayran', 'doogh', 'burrata', 'camembert', 'brie', 'gouda', 'gruyere', 'gruyère', 'halloumi', 'haloumi', 'provolone', 'pecorino', 'edam', 'emmental', 'stilton', 'roquefort', 'gorgonzola', 'dulce de leche', 'cotija', 'mawa', 'gelato', 'milk powder', 'caseinate', 'sodium caseinate', 'lactalbumin', 'bechamel', 'béchamel', 'filmjolk', 'ryazhenka', 'smetana'],
    except: ['sesame butter', 'almond butter', 'cashew butter', 'sunflower butter', 'seed butter', 'nutmeg butter', 'coconut milk', 'almond milk', 'soy milk', 'soya milk', 'oat milk', 'rice milk', 'cashew milk', 'peanut butter', 'nut butter', 'butter beans', 'butter bean', 'cocoa butter', 'shea butter', 'butternut', 'dairy-free', 'dairy free', 'non-dairy', 'cream crackers', 'cream of tartar', 'bean curd', 'soy curd', 'milk thistle', 'groundnut butter', 'apple butter', 'butterfish', 'vegan buttermilk'],
  },
  Eggs: { words: ['egg', 'omelet', 'omelette', 'mayonnaise', 'mayo', 'meringue', 'frittata', 'quiche', 'eggnog', 'custard', 'shakshuka', 'scotch egg', 'aioli', 'anda', 'huevo', 'tamago', 'mayonesa', 'aïoli', 'hollandaise', 'bearnaise', 'béarnaise', 'carbonara', 'pavlova', 'albumen', 'egg white', 'ovalbumin'], except: ['eggplant', 'egg-free', 'egg free', 'eggless'] },
  Fish: {
    words: ['fish', 'salmon', 'tuna', 'cod', 'sardine', 'mackerel', 'tilapia', 'catfish', 'anchovy', 'anchovies', 'herring', 'trout', 'haddock', 'pollock', 'hake', 'stockfish', 'stock fish', 'panla', 'bonga', 'sushi', 'sashimi', 'fish sauce', 'swordfish', 'snapper', 'sea bass', 'halibut', 'eel', 'caviar', 'roe', 'bonito', 'dashi', 'worcestershire', 'nam pla', 'patis', 'garum', 'surimi', 'bottarga', 'ikan bilis', 'katsuobushi', 'ilish', 'hilsa', 'rohu', 'pomfret', 'shutki', 'machh', 'maach', 'taramasalata', 'gefilte', 'kipper', 'pilchard', 'sprat', 'whitebait', 'carp', 'barramundi', 'mahi mahi', 'ngapi'],
    except: ['shellfish', 'crayfish', 'cuttlefish', 'jellyfish', 'starfish', 'fish-free'],
  },
  Shellfish: { words: [] }, // filled below: crustaceans + molluscs
  Crustaceans: { words: ['shrimp', 'prawn', 'crab', 'lobster', 'crayfish', 'crawfish', 'langoustine', 'langostino', 'scampi', 'krill', 'gambas', 'camaron', 'camarones', 'camarão', 'ebi', 'kani', 'belacan', 'belachan', 'blachan', 'terasi', 'trassi', 'kapi', 'bagoong', 'xo sauce', 'chingri', 'jhinga', 'jinga', 'ngapi', 'shellfish', 'seafood', 'paella', 'bouillabaisse', 'cioppino'] },
  Molluscs: { words: ['oyster', 'mussel', 'clam', 'scallop', 'squid', 'calamari', 'octopus', 'cuttlefish', 'periwinkle', 'cockle', 'whelk', 'snail', 'escargot', 'abalone', 'conch', 'igbin', 'isam', 'shellfish', 'seafood', 'paella', 'bouillabaisse', 'cioppino'] },
  Gluten: {
    words: ['wheat', 'bread', 'barley', 'rye', 'pasta', 'spaghetti', 'macaroni', 'noodle', 'couscous', 'semolina', 'seitan', 'bulgur', 'cracker', 'biscuit', 'cake', 'pastry', 'pizza', 'bun', 'bagel', 'croissant', 'chin chin', 'puff puff', 'puff-puff', 'meat pie', 'doughnut', 'donut', 'pancake', 'waffle', 'beer', 'soy sauce', 'malt', 'flour', 'dumpling', 'tortilla', 'pita', 'chapati', 'roti', 'naan', 'samosa', 'spelt', 'farro', 'breadcrumb', 'crouton', 'cookie', 'muffin', 'brownie', 'cereal', 'shawarma', 'burger', 'sandwich', 'wrap', 'semovita', 'udon', 'ramen', 'atta', 'maida', 'suji', 'sooji', 'durum', 'paratha', 'puri', 'freekeh', 'kamut', 'triticale'],
    except: ['gluten-free', 'gluten free', 'rice noodle', 'rice noodles', 'glass noodle', 'buckwheat', 'corn tortilla', 'tortilla, corn', 'cassava flour', 'flour, gari', 'flour, rice', 'flour, gram', 'flour, chickpea', 'flour, arrowroot', 'flour, gluten free', 'flour, almond', 'rice flour', 'corn flour', 'maize flour', 'plantain flour', 'yam flour', 'almond flour', 'coconut flour', 'chickpea flour', 'gram flour', 'tapioca flour', 'sorghum flour', 'millet flour', 'teff flour', 'breadfruit', 'rice cake', 'corn bread', 'cornbread'],
  },
  Soy: { words: ['soy', 'soya', 'tofu', 'tempeh', 'edamame', 'miso', 'natto', 'soy sauce', 'teriyaki', 'tamari', 'beske', 'awara', 'shoyu', 'doenjang', 'yuba', 'okara', 'soybean', 'soybeans', 'soyabean', 'soyabeans', 'soya bean', 'soya beans', 'soy bean', 'soy beans', 'soy protein', 'soy lecithin', 'tvp', 'textured vegetable protein', 'koya', 'tauchu', 'tauco', 'gochujang', 'ssamjang', 'hoisin'], except: ['soy-free', 'soy free', 'soybean oil', 'soyabean oil', 'oil, soybean', 'vegetable, soybean', 'oil, soya', 'soya oil', 'soy oil'] },
  Sesame: { words: ['sesame', 'tahini', 'hummus', 'houmous', 'halva', 'halwa', 'benne', 'beniseed', 'gomasio', 'za\'atar', 'zaatar', 'gingelly', 'tahina', 'sesame oil', 'simsim', 'furikake', 'dukkah'] },
  Pork: { words: ['pork', 'bacon', 'ham', 'salami', 'pepperoni', 'chorizo', 'prosciutto', 'lard', 'pancetta', 'gammon', 'pig', 'char siu', 'carnitas', 'kielbasa', 'bratwurst', 'bockwurst', 'knockwurst', 'liverwurst', 'braunschweiger', 'mortadella', 'andouille', 'black pudding', 'blood sausage'], except: ['hamburger', 'hamachi', 'pork-free'] },
  Beef: { words: ['beef', 'steak', 'veal', 'brisket', 'kilishi', 'ponmo', 'cow', 'oxtail', 'corned beef', 'bresaola', 'pastrami', 'suya'], except: ['cowpea', 'cowpeas', 'beef-free'] },
  Alcohol: { words: ['beer', 'wine', 'vodka', 'whisky', 'whiskey', 'rum', 'gin', 'liqueur', 'alcohol', 'alcoholic', 'cider', 'sake', 'champagne', 'brandy', 'tequila', 'cocktail', 'lager', 'stout', 'ale', 'prosecco', 'mead', 'burukutu', 'pito'], except: ['ginger ale', 'root beer', 'ginger beer', 'non-alcoholic', 'alcohol-free', 'alcohol free', '0%', 'ginger', 'rum raisin', 'wine vinegar', 'vinegar'] },
};
RULES.Shellfish.words = [...new Set([...RULES.Crustaceans.words, ...RULES.Molluscs.words])];
// Wheat on its own: the gluten words without barley, rye, malt and beer.
RULES.Wheat = { words: RULES.Gluten.words.filter((w) => !['barley', 'rye', 'malt', 'beer'].includes(w)), except: RULES.Gluten.except };

/** Diet preferences that imply avoid-list items. */
const FROM_PREFS: Record<string, string[]> = {
  'Gluten-free': ['Gluten'], 'Dairy-free': ['Dairy'], Halal: ['Pork', 'Alcohol'], Kosher: ['Pork', 'Shellfish'],
};

/** The common allergens to list on an imported recipe (Shellfish covers both kinds; Wheat sits inside Gluten). */
export const ALLERGEN_NAMES = Object.keys(RULES).filter((k) => !['Crustaceans', 'Molluscs', 'Wheat'].includes(k));
/** Everything a person can pick on their avoid list. */
export const AVOID_CHOICES = ['Peanuts', 'Tree nuts', 'Dairy', 'Eggs', 'Fish', 'Shellfish', 'Crustaceans', 'Molluscs', 'Wheat', 'Gluten', 'Soy', 'Sesame', 'Pork', 'Beef'];

/** Everything this person avoids: their avoid list plus what their diet preferences imply. */
export function avoidSet(p: { avoid?: string[]; dietPrefs?: string[] } | null | undefined): string[] {
  const out = new Set<string>();
  // Known allergens plus anything the person typed themselves (e.g. "Mango", "Okra").
  for (const a of p?.avoid ?? []) if (a.trim()) out.add(a.trim());
  for (const d of p?.dietPrefs ?? []) for (const a of FROM_PREFS[d] ?? []) out.add(a);
  return [...out];
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const cache = new Map<string, { hit: RegExp; skip: RegExp | null }>();
function compiled(name: string) {
  let c = cache.get(name);
  if (!c) {
    // Something typed in (not one of the built-in allergens): match that word and simple plurals.
    const r = RULES[name] ?? { words: [name.toLowerCase().replace(/(es|s)$/, '')] };
    // Whole words, with simple plurals (egg/eggs, nut/nuts, noodle/noodles).
    c = {
      hit: new RegExp(`(^|[^a-z])(${r.words.map(esc).join('|')})(e?s)?(?![a-z])`, 'i'),
      skip: r.except?.length ? new RegExp(`(${r.except.map(esc).join('|')})`, 'gi') : null,
    };
    cache.set(name, c);
  }
  return c;
}

/** The patterns behind one avoid-list item, for the recipe search on the server. */
export const allergenPattern = (name: string): { hit: string; skip: string | null } => { const c = compiled(name); return { hit: c.hit.source, skip: c.skip?.source ?? null }; };

/** Which of the given avoid-list items a piece of text (a food or dish name) may contain. */
export function allergensIn(text: string, avoid: string[]): string[] {
  if (!text || !avoid.length) return [];
  const out: string[] = [];
  for (const a of avoid) {
    if (!a.trim()) continue;
    const { hit, skip } = compiled(a);
    const t = skip ? text.replace(skip, ' ') : text;
    if (hit.test(t)) out.push(a);
  }
  return out;
}

/** Open Food Facts allergen tags → the avoid-list names they mean. */
const TAGS: Record<string, string[]> = {
  peanuts: ['Peanuts'], nuts: ['Tree nuts'], milk: ['Dairy'], eggs: ['Eggs'], fish: ['Fish'],
  crustaceans: ['Crustaceans', 'Shellfish'], molluscs: ['Molluscs', 'Shellfish'], gluten: ['Gluten', 'Wheat'],
  soybeans: ['Soy'], 'sesame-seeds': ['Sesame'],
};
/** Which avoid-list items a set of pack allergen tags covers. */
export function tagAllergens(tags: string[] | undefined, avoid: string[]): string[] {
  if (!tags?.length || !avoid.length) return [];
  return [...new Set(tags.flatMap((t) => TAGS[t] ?? []).filter((a) => avoid.includes(a)))];
}

type Checked = { name: string; source?: string; sourceNote?: string; recipe?: { ingredients?: { name?: string }[] }; label?: { ingredients?: string; allergens?: string[]; traces?: string[] } };

/** "May contain" (cross-contact) warnings on the pack that hit the avoid list, beyond what the food contains. */
export function foodTraces(food: Checked, avoid: string[]): string[] {
  const has = foodAllergens(food, avoid);
  return tagAllergens(food.label?.traces, avoid).filter((a) => !has.includes(a));
}

/** Allergens in a food: its name, the ingredients of a recipe or custom dish, and the pack's ingredients and allergen list. */
export function foodAllergens(food: Checked, avoid: string[]): string[] {
  if (!avoid.length) return [];
  // Standard recipes list their ingredients in the source note ("…: 100 g Melon seed…; 20 g Shrimp, dried…").
  const note = food.source === 'recipe' && food.sourceNote ? realNames(food.sourceNote).replace(/\([^)]*(version of|served with) [^)]*\)/, '').replace(/\[[^\]]*\]/g, '').split(/[;:]/) : [];
  // Pack ingredients: split on commas so "may contain" statements inside them are read as separate items too.
  const pack = food.label?.ingredients ? food.label.ingredients.split(/[,;()[\]]/) : [];
  const parts = [food.name, ...(food.recipe?.ingredients ?? []).map((i) => i.name ?? ''), ...note, ...pack];
  return [...new Set([...parts.flatMap((p) => allergensIn(p, avoid)), ...tagAllergens(food.label?.allergens, avoid)])];
}

/** Allergens found across several names (e.g. every ingredient of an AI recipe). */
export function allergensInAll(texts: string[], avoid: string[]): string[] {
  return [...new Set(texts.flatMap((t) => allergensIn(t, avoid)))];
}

/**
 * Ingredients that might hide an allergen but don't name one (stock, curry paste, "sauce",
 * seasoning cubes…). With an avoid list, these are flagged to check rather than assumed safe.
 */
const UNSURE = /(^|[^a-z])(stock|broth|bouillon|cubes?|maggi|knorr|seasoning|paste|sauce|dressing|gravy|marinade|flavou?ring|spice mix|stuffing|batter|crumbs?|glaze|filling)(?![a-z])/i;
// Single-ingredient items that only sound vague.
const PLAIN = /(tomato (paste|pur[eé]e|sauce)|(ginger[- ]?)?garlic paste|ginger paste|apple ?sauce|ice cubes?|stock ?fish)/gi;
export function unsureIngredients(texts: string[], avoid: string[]): string[] {
  if (!avoid.length) return [];
  return [...new Set(texts.filter((t) => t && UNSURE.test(t.replace(PLAIN, ' ')) && !allergensIn(t, avoid).length).map((t) => t.trim()))];
}
