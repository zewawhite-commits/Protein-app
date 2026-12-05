/**
 * Nutivili has no alcohol at all: alcoholic drinks are removed from the food database and filtered out
 * here too, so a rebuilt database can't bring them back. Drinks made to imitate alcohol (non-alcoholic
 * beer and wine, malt drinks, mocktails, cocktail and sour mixes), kombucha, vanilla extract and anything
 * with alcohol in it are removed as well. Vinegars, ginger ale, root beer, fruit cocktail, shrimp cocktail
 * and dishes cooked without alcohol ("Coq au vin, alcohol-free") stay: they contain none.
 */
const ALWAYS = /\b(beer|wine),? (non-?alcoholic|alcohol[- ]free)|\b(non-?alcoholic|alcohol[- ]free|dealcoholi[sz]ed|zero[- ]proof) (beers?|wines?|sparkling|malt|ciders?|cocktails?|spirits?|gin|rum)|\bmalt (beverages?|drinks?)\b|\bkombucha|\bmocktails?\b|\bvirgin (mojito|pi[nñ]a colada|colada|margarita|daiquiri|mary)|\b(sour|cocktail|margarita|daiquiri|mojito) mix\b|\bvanilla extract(?!, imitation, no alcohol)|\bkvass\b|\bmirin\b|(?<!no )\bmarsala\b|v\/v alcohol|imitation, alcohol\b|\bcider\b(?! vinegar|, vinegar)/i;
const DRINK = /\b(alcoholic beverages?|beers?|lager|stout|wines?|vodka|gin|rum|whiske?y|whisky|scotch|bourbon|brandy|tequila|liqueurs?|cocktails?|margarita|martini|mojito|daiquiri|sangria|champagne|prosecco|hard cider|sake|soju|shandy|palm wine|burukutu|pito|ogogoro|sherry|vermouth|mead|schnapps|cognac|pina colada|mai tai|jagerbomb|kamikaze|bloody mary|screwdriver|manhattan|old fashioned|gimlet|negroni|spritz|black russian|white russian|tom collins|singapore sling|rob roy|rusty nail|greyhound|fuzzy navel|seabreeze|glug|gin fizz|seven and seven|moscow mule|tequila sunrise|brandy alexander|whiskey sour|eggnog, alcoholic|gelatin shot, alcoholic|alcoholic (coffee drink|malt)|malt beer|malt liquor|rum ball|rum baba|truffles, rum|creme de menthe|cider, apple \(alcohol)\b/i;
const ALCOHOL_FREE = /non-?alcoholic|no alcohol|(beer|rum|wine)-free|scotch eggs?\b|prawn cocktail|(salmon|sake) (nigiri|sashimi)|alcohol[- ]free|vinegar|ginger (ale|beer)|root beer|fruit cocktail|juice cocktail|vegetable juice cocktail|tomato juice cocktail|shrimp cocktail|cocktail (meatballs?|sausages?|franks|onions?|shrimp|prawns?|sticks?)|cocktail sauce|sauce, cocktail|beerwurst|beer salami|beer yeast|scotch (eggs|broth|pancakes|fillet|roast)|manhattan clam|manhattan style|manhattan, canned|old fashioned (molasses|windmill|vegetable)|brandy snaps|ginger (ale|beer)|chapman/i;
const CATEGORIES = new Set(['Beer', 'Wine', 'Liquor and cocktails', 'Alcoholic beverages (UK)']);

export function isAlcoholic(name: string, category?: string): boolean {
  if (category && CATEGORIES.has(category)) return true;
  if (ALWAYS.test(name) && !/vinegar/i.test(name)) return true;
  return DRINK.test(name) && !ALCOHOL_FREE.test(name);
}
