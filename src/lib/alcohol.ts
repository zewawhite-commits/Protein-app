/**
 * Nutivili has no alcohol at all: alcoholic drinks are removed from the food database and filtered out
 * here too, so a rebuilt database can't bring them back. Drinks made to imitate alcohol (non-alcoholic
 * beer and wine, malt drinks, mocktails, cocktail and sour mixes), kombucha, vanilla extract and anything
 * with alcohol in it are removed as well. Vinegars, ginger ale, root beer, fruit cocktail, shrimp cocktail
 * and dishes cooked without alcohol ("Coq au vin, alcohol-free") stay: they contain none.
 */
const ALWAYS = /\b(beer|wine),? (non-?alcoholic|alcohol[- ]free)|\b(non-?alcoholic|alcohol[- ]free|dealcoholi[sz]ed|zero[- ]proof) (beers?|wines?|sparkling|malt|ciders?|cocktails?|spirits?|gin|rum)|\bmalt (beverages?|drinks?)\b|\bkombucha|\bmocktails?\b|\bvirgin (mojito|pi[nñ]a colada|colada|margarita|daiquiri|mary)|\b(sour|cocktail|margarita|daiquiri|mojito) mix\b|\bvanilla extract(?!, imitation, no alcohol)|\bkvass\b|\bmirin\b|(?<!no )\bmarsala\b|v\/v alcohol|imitation, alcohol\b|\bpi[nñ]a colada, non|\bcider\b(?! vinegar|, vinegar)/i;
const DRINK = /\b(alcoholic beverages?|beers?|lager|stout|wines?|vodka|gin|rum|whiske?y|whisky|scotch|bourbon|brandy|tequila|liqueurs?|cocktails?|margarita|martini|mojito|daiquiri|sangria|champagne|prosecco|hard cider|sake|soju|shandy|palm wine|burukutu|pito|ogogoro|sherry|vermouth|mead|schnapps|cognac|pina colada|mai tai|jagerbomb|kamikaze|bloody mary|screwdriver|manhattan|old fashioned|gimlet|negroni|spritz|black russian|white russian|tom collins|singapore sling|rob roy|rusty nail|greyhound|fuzzy navel|seabreeze|glug|gin fizz|seven and seven|moscow mule|tequila sunrise|brandy alexander|whiskey sour|eggnog, alcoholic|gelatin shot, alcoholic|alcoholic (coffee drink|malt)|malt beer|malt liquor|rum ball|rum baba|truffles, rum|creme de menthe|cider, apple \(alcohol)\b/i;
const ALCOHOL_FREE = /scotch bonnets?|non-?alcoholic|no alcohol|(beer|rum|wine)-free|scotch eggs?\b|(prawn|fish|chicken|tofu|crab|seafood) cocktail|(salmon|sake) (nigiri|sashimi)|alcohol[- ]free|vinegar|ginger (ale|beer)|root beer|fruit cocktail|juice cocktail|vegetable juice cocktail|tomato juice cocktail|shrimp cocktail|cocktail (meatballs?|sausages?|franks|onions?|shrimp|prawns?|sticks?)|cocktail sauce|sauce, cocktail|beerwurst|beer salami|beer yeast|scotch (eggs|broth|pancakes|fillet|roast)|manhattan clam|manhattan style|manhattan, canned|old fashioned (molasses|windmill|vegetable)|brandy snaps|ginger (ale|beer)|chapman/i;
/**
 * Drinks sold by brand alone ("Heineken", "Smirnoff Ice"): the name never says beer or vodka. Anything carrying one of
 * these names goes, sauces and 0.0 versions too. Brands that are also ordinary words (Corona, Malibu, Campari tomatoes)
 * only count in their drink names.
 */
const BRANDS = /(?<!\p{L})(heineken|guinn?ess|budweiser|budvar|bud l(ight|ite)|coors|miller (lite|high life)|corona (extra|light|cero|familiar)|modelo especial|stella artois|carlsberg|tuborg|amstel|moretti|san miguel (pale|pilsen|light|especial|fresca)|tsingtao|hoegaarden|kronenbourg|desperados|cruzcampo|estrella (damm|galicia)|leffe|duvel|erdinger|paulaner|krombacher|strongbow|bulmers|magners|somersby|smirnoff|absolut vodka|grey goose|bacardi|captain morgan|havana club|malibu (rum|original|cola|pineapple|liqueur)|hennessy|courvoisier|r[eé]my martin|johnn(ie|y) walker|jack daniel['’]?s?|jim beam|jameson irish|chivas regal|glenfiddich|glenlivet|j[aä]germeister|bailey['’]?s|kahl[uú]a|cointreau|disaronno|grand marnier|aperol|campari (soda|milano|bitter|spritz)|limoncello|white claw|(hard|vodka) (seltzer|lemonade|iced tea)|twisted tea|four loko|mo[eë]t|dom p[eé]rignon|veuve clicquot|jose cuervo|casamigos|don julio|bombay sapphire|tanqueray|southern comfort|0[.,]0 ?% beer)(?!\p{L})/iu;
/** The same drinks in other languages, for products from around the world. */
const OTHER_WORDS = /(?<!\p{L})(пиво|вино|водка|ликёр|ликер|коньяк|виски|шампанское|bi[eè]re|bier|cerveza|cerveja|birra|vino (tinto|blanco|rosado|rosso|bianco)|vinho|vin (rouge|blanc|ros[eé]|mousseux)|(rot|wei(ß|ss)|gl[uü]h)wein|rhum|aguardente|cacha[cç]a|sidra|alkohol\w*|alcool\w*|álcool)(?!\p{L})|啤酒|葡萄酒|威士忌|ビール|ワイン|焼酎|맥주|소주|와인|막걸리/iu;
const CATEGORIES = new Set(['Beer', 'Wine', 'Liquor and cocktails', 'Alcoholic beverages (UK)']);

export function isAlcoholic(name: string, category?: string): boolean {
  if (category && CATEGORIES.has(category)) return true;
  if (BRANDS.test(name) || (OTHER_WORDS.test(name) && !/merluza a la sidra|vinegar|vinaigre|vinagre|aceto|essig|уксус|醋/i.test(name))) return true;
  if (ALWAYS.test(name) && !/vinegar/i.test(name)) return true;
  return DRINK.test(name) && !ALCOHOL_FREE.test(name);
}

/** Product database categories for alcoholic drinks and drinks that imitate them. "Non-alcoholic beverages" (juice, water, cola) are fine. */
export const alcoholTags = (tags: string[] | undefined): boolean => (tags ?? []).some((t) => /(?<!non-)alcoholic-beverages|beers|wines|spirits|ciders|liqueurs|cocktails|kombuchas|mocktails|imitating-alcohol/.test(t) && !/ginger-beers|root-beers|vinegar/.test(t));
