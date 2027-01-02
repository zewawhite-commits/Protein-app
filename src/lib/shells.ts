/**
 * Shellfish and corn on the cob are often weighed with the part nobody eats. Food records are for the edible part, so a
 * weight taken with shells is multiplied by the share that is meat, and only where a published table gives that share.
 */
import type { Food } from './types';

export type ShellId = 'meat' | 'shell' | 'whole';
export interface ShellChoice { id: ShellId; label: string; /** Share of the weight that is eaten; null: no published figure. */ share: number | null }
export interface ShellInfo { choices: ShellChoice[]; /** A weight on its own could mean either, so ask. */ ask: boolean; from: string }

const two = (share: number | null, ask: boolean, from: string, shell = 'With shells', meat = 'Meat only'): ShellInfo => ({ choices: [{ id: 'meat', label: meat, share: 1 }, { id: 'shell', label: shell, share }], ask, from });
const NOT_PLAIN = /weighed with|canned|imitation|surimi|salad|cake|fried|breaded|stuff|soup|gumbo|bisque|sauce|cocktail|dried|soft shell|casino|rice|noodle|baby corn|cut off cob|cream|pudding/i;
const KINDS: [RegExp, ShellInfo][] = [
  [/alaska king/i, two(0.4, true, 'Japan’s food tables: boiled king crab is 60% shell')],
  [/crab, queen/i, two(0.45, true, 'Japan’s food tables: boiled snow crab is 55% shell')],
  [/\bcrab\b/i, two(0.44, true, 'UK food tables: cooked crab weighed with shell')],
  [/\blobster\b/i, two(0.36, true, 'UK food tables: boiled lobster weighed with shell')],
  [/\b(crayfish|crawfish)\b/i, two(0.15, true, 'US aquaculture extension: tail meat is about 15% of whole crawfish', 'Whole')],
  [/\bclams?\b/i, two(0.25, true, 'Japan’s food tables: boiled hard clam is 75% shell')],
  [/\bmussels?\b/i, two(null, true, '')],
  [/\b(shrimps?|prawns?)\b/i, { choices: [{ id: 'meat', label: 'Peeled', share: 1 }, { id: 'shell', label: 'Shells on', share: 0.83 }, { id: 'whole', label: 'Heads and shells', share: 0.54 }], ask: false, from: 'USDA: tail and shell are 17% of cooked shrimp. UK food tables: whole king prawns' }],
  [/^(corn, (fresh|sweet).*(cooked|boiled)|sweetcorn.*on.the.cob)/i, two(0.55, false, 'USDA: the cob is 45% of boiled corn on the cob', 'With the cob', 'Corn only')],
];

/** What can be weighed with this food that isn't eaten, or null for everything else. */
export function shellInfo(food: Pick<Food, 'name' | 'source'> | null | undefined): ShellInfo | null {
  if (!food || food.source === 'recipe' || food.source === 'custom' || NOT_PLAIN.test(food.name)) return null;
  return KINDS.find(([re]) => re.test(food.name))?.[1] ?? null;
}

const WEIGHT = /^(g|gram|kg|kilo|kilogram|oz|ounce|lb|pound)$/;
/** "500 g crab legs": with or without shells? Not when it was said ("crab meat", "in shell") or counted ("2 legs"). */
export function askShells(food: Food | null | undefined, said: { text: string; unit: string | null; shell?: ShellId }): boolean {
  if (said.shell || !WEIGHT.test(said.unit ?? '') || /\b(meat|flesh|peeled|shelled|picked)\b/i.test(said.text)) return false;
  return !!shellInfo(food)?.ask;
}
/** The part that's eaten, in grams; null when nobody has published the share. */
export function edibleGrams(food: Food | null | undefined, grams: number, shell: ShellId | undefined): number | null {
  if (!shell || shell === 'meat') return grams;
  const info = shellInfo(food), c = info?.choices.find((x) => x.id === shell) ?? info?.choices.find((x) => x.id === 'shell');
  return !info ? grams : c?.share == null ? null : Math.round(grams * c.share);
}
