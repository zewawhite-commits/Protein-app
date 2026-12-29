/**
 * What the app may suggest without being asked. Nigerian dishes are never recommended by default: they show
 * when someone searches for them, opens that cuisine, or lists West African or Nigerian food as one they enjoy.
 * (Search, voice, scanning and logging are not affected: whatever was eaten can always be found.)
 */
const NIGERIAN = /\b(nigerian?|naija|yoruba|igbo|hausa|jollof|egusi|ogbono|banga|afang|edikang|oha|ofada|ayamase|ewedu|gbegiri|amala|eba|garri|pounded yam|iyan|semovita|semo|tuwo|fura|suya|kilishi|moi ?moi|moin|akara|ogi|akamu|pap and|efo riro|asaro|yam (?:porridge|pottage)|beans porridge|ewa|dodo|gizdodo|asun|nkwobi|abacha|okpa|puff ?puff|chin ?chin|buka|kuli kuli|ofe|pepper soup|peppersoup|ponmo|boli)\b/i;
export const isNigerian = (name: string, country?: string, cuisine?: string): boolean => /^Nigeria/i.test(country ?? '') || /\bNigerian\b/i.test(cuisine ?? '') || NIGERIAN.test(name);
export const wantsNigerian = (cuisines?: string[]): boolean => !!cuisines?.some((c) => /nigerian|west african/i.test(c));
/** May this be recommended to this person? */
export const mayOffer = (name: string, cuisines?: string[], country?: string, cuisine?: string): boolean => wantsNigerian(cuisines) || !isNigerian(name, country, cuisine);
/** Same rule for the AI features. */
export const AI_TASTE = 'Never suggest or recommend Nigerian dishes unless the person asks for them or lists Nigerian or West African food among the cuisines they enjoy (their country alone is not a reason). If they mention or eat one, help with it normally.';
