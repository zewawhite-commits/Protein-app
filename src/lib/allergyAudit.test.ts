/** Every dish in the app, checked against a second, separately written word list: nothing with the allergen in its ingredients may slip through. */
import { beforeAll, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { allFoods, loadAllFoods, recipeText } from './foods';
import { foodAllergens } from './allergens';
import { fitsDiet } from './goals';
import type { Food } from './types';

let D: { f: Food; text: string }[] = [];
beforeAll(async () => {
  vi.stubGlobal('fetch', async (u: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(`public/data/${String(u).split('/').pop()!.split('?')[0]}`, 'utf8')) }));
  await loadAllFoods();
  // Ingredients only: "(vegan version of Prawn makhani)" names another dish, and plant milks and nut butters aren't dairy.
  D = allFoods().filter((f) => f.source === 'recipe').map((f) => ({ f, text: recipeText(f.sourceNote).replace(/\([^)]*version of[^)]*\)/gi, '').replace(/yogurt, coconut milk|(nuts?|beverages?), coconut (milk|cream)[^;]*|\b(coconut|soy|soya|oat|almond|rice|cashew) (milk|cream|yogh?urt)[^;,]*|(peanut|almond|cashew|cocoa|shea|nut|sesame) butter|yogurt, coconut milk|milk,? (soy|coconut|almond|oat)[^;]*|\bvegan [^;,]*|\bplant[- ]based [^;,]*|butter ?beans?|butternut/gi, '') }));
}, 30000);
const W: [string, RegExp][] = [
  ['Dairy', /\b(milk|cheese|butter|cream(?!ed corn|-style| of tartar| style)|yogh?urt|ghee|paneer|whey|mozzarella|cheddar|parmesan|feta|ricotta|mascarpone|buttermilk|kefir|labneh|halloumi|brie|gouda)\b/i],
  ['Eggs', /\b(eggs?|mayonnaise|meringue|aioli)\b/i], ['Peanuts', /\b(peanuts?|groundnuts?)\b/i], ['Tree nuts', /\b(almonds?|cashews?|walnuts?|pistachios?|hazelnuts?|pecans?|macadamias?|marzipan|praline)\b/i],
  ['Fish', /\b(salmon|tuna|cod|haddock|anchov(y|ies)|sardines?|mackerel|tilapia|fish sauce|stockfish|trout|herring|worcestershire|snapper|hake|dashi|bonito)\b/i],
  ['Shellfish', /\b(shrimps?|prawns?|crab|lobster|crayfish|mussels?|clams?|oysters?|squid|octopus|scallops?|calamari)\b/i],
  ['Gluten', /\b(wheat|bread|pasta|spaghetti|couscous|barley|rye|semolina|bulgur|seitan|breadcrumbs?|naan|pita|udon|soy sauce made from soy and wheat|macaroni|baguette)\b/i],
  // Refined soybean oil has no soy protein left and isn't a listed allergen, so only the bean itself counts.
  ['Soy', /\b(soy sauce|(?<!vegetable, )soybeans?(?! oil)|tofu|tempeh|edamame|miso)\b/i], ['Sesame', /\b(sesame|tahini)\b/i], ['Pork', /\b(pork|bacon|ham|chorizo|prosciutto|pancetta|lard|salami)\b/i], ['Beef', /\b(beef|veal|oxtail)\b/i],
];
it('checks more than 12,000 dishes', () => expect(D.length).toBeGreaterThan(12000));
it.each(W)('%s is never missed', (a, re) => { expect(D.filter(({ f, text }) => re.test(text) && !foodAllergens(f, [a]).length).slice(0, 15).map(({ f, text }) => `${f.name} {${text.match(re)![0]}: ${text.slice(Math.max(0, text.search(re) - 25), text.search(re) + 40)}}`)).toEqual([]); });
it('no meat, fish or stock in anything called vegan or vegetarian', () => {
  const meat = /\b(chicken|beef|pork|lamb|goat|turkey|duck|bacon|ham|veal|salmon|tuna|cod|shrimps?|prawns?|crab|anchov(y|ies)|fish sauce|gelatine?|lard|stockfish|crayfish)\b/i;
  expect(D.filter(({ f, text }) => (fitsDiet(f, 'vegan') || fitsDiet(f, 'vegetarian')) && meat.test(text)).slice(0, 10).map(({ f, text }) => `${f.name} {${text.slice(Math.max(0, text.search(meat) - 25), text.search(meat) + 40)}}`)).toEqual([]);
  expect(D.filter(({ f, text }) => fitsDiet(f, 'vegan') && /\b(eggs?|milk|cheese|butter|honey|yogh?urt|ghee|paneer)\b/i.test(text)).slice(0, 10).map(({ f, text }) => `${f.name} {${text.match(/.{0,25}\b(eggs?|milk|cheese|butter|honey|yogh?urt|ghee|paneer)\b.{0,25}/i)![0]}}`)).toEqual([]);
});
