/**
 * "Lasagne without cheese": something can only be taken out of a dish whose ingredients are known. When the
 * record that was matched is one whole measured food, a dish of the same name with its ingredients is used.
 */
import { searchFoods } from './foods';
import { ingredientParts, withoutParts } from './plates';
import type { Food } from './types';

const words = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z]+/).filter((w) => w.length > 2 && w !== 'and' && w !== 'with').map((w) => w.replace(/([^s])s$/, '$1'));

export function dishForWithout(said: string, food: Food | undefined, without: string[] | undefined): Food | undefined {
  if (!food || !without?.length || withoutParts(food, 100, without)) return food;
  const asked = words(said);
  if (!asked.length) return food;
  const same = searchFoods(said, { limit: 60 }).filter((f) => f.source === 'recipe' && asked.every((w) => words([f.name, ...(f.aliases ?? [])].join(' ')).includes(w)) && withoutParts(f, 100, without));
  // The plainest name first: "Lasagne" before "Lasagne with spinach".
  return same.sort((a, b) => words(a.name).length - words(b.name).length)[0] ?? food;
}

/** What happened to what they left out, said plainly. Never quietly counted. */
export function withoutNote(food: Food, grams: number, without: string[]): string {
  const what = without.join(' or ');
  if (withoutParts(food, grams, without)) return `Without ${what}: taken out`;
  return ingredientParts(food, grams) ? `No ${what} in our recipe for it` : `Counted whole, so ${what} is not taken out. Pick another version to change it`;
}
