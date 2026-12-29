import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { allFoods, loadAllFoods } from './foods';
import { fitsDiet, fitsPrefs } from './goals';
import type { Food } from './types';

let foods: Food[];
beforeAll(async () => {
  globalThis.fetch = (async (u: string) => new Response(readFileSync(`public/data/${String(u).split('/').pop()}`))) as never;
  await loadAllFoods();
  foods = allFoods();
});
const starts = (name: string) => { const f = foods.find((x) => x.name.startsWith(name)); if (!f) throw new Error(`no ${name}`); return f; };

describe('vegan and vegetarian labels', () => {
  it.each(['Cow skin, boiled', 'Hamburger, on white bun', 'Whopper (Burger King)', 'Brains', 'Ostrich, ground, raw', 'Bison, ground', 'Steak tartare', 'Cricket, fresh', 'Tongue', 'Kangaroo, steak', 'Haggis', 'Spam', 'Meatball sandwich'])('%s is never vegetarian or pescatarian', (n) => {
    const f = starts(n);
    expect([fitsDiet(f, 'vegan'), fitsDiet(f, 'vegetarian'), fitsDiet(f, 'pescatarian')]).toEqual([false, false, false]);
  });
  it.each(['Caviar', 'Bass, sea', 'Halibut, flesh only', 'Sushi roll, eel', 'Barramundi', 'Abalone', 'Ceviche', 'Carp, fillet'])('%s is fish: pescatarian only', (n) => {
    const f = starts(n);
    expect([fitsDiet(f, 'vegan'), fitsDiet(f, 'vegetarian'), fitsDiet(f, 'pescatarian')]).toEqual([false, false, true]);
  });
  it.each(['Gelato, vanilla', 'Queso Fresco', 'Omelette, plain', 'Tiramisu', 'Pancakes, chocolate', 'Cake or cupcake, carrot', 'Croissant', 'Pudding, chocolate, NFS', 'Cookie, chocolate chip'])('%s is vegetarian, not vegan', (n) => {
    const f = starts(n);
    expect([fitsDiet(f, 'vegan'), fitsDiet(f, 'vegetarian')]).toEqual([false, true]);
  });
  it.each(['Rice, white', 'Beans, black turtle', 'Roll, white, hamburger bun', 'Pickle relish, hamburger', 'Sushi roll, vegetable', 'Potatoes, baked, flesh and skin', 'Hearts of palm', 'Meatballs, meatless', 'Almond milk, unsweetened', 'Cocoa powder', 'Peanut butter', 'CRACKER BARREL, steak fries', 'Steak sauce', 'Rice cake', 'Pancake syrup', 'Potatoes, white, flesh and skin', 'Bread, whole'])('%s stays vegan', (n) => {
    expect(fitsDiet(starts(n), 'vegan')).toBe(true);
  });
  it('cow skin is left out for people who avoid beef, and spam for people who avoid pork', () => {
    expect(fitsPrefs(starts('Cow skin, boiled'), { avoid: ['Beef'] })).toBe(false);
    expect(fitsPrefs(starts('Spam'), { dietPrefs: ['Halal'] })).toBe(false);
  });
  it('no vegetarian dish has meat or fish among its ingredients', () => {
    const re = /\b(steaks?|hamburgers?|meatballs?|poultry|chitterlings?|sweetbreads?|bison|ostrich|emu|kangaroo|crocodile|camel|drippings?|suet|eels?|caviar|roe|abalone|snapper|whiting|mullet|halibut|fillet|frog|brains?|tongue|crickets?|termites?|caterpillars?|worms?|buffalo|spam|trotters?|marrow|feet|foot|tripe|liver|beef|pork|chicken|lamb|goat|fish|shrimp)\b/i;
    // The original dish's name, other names and plant versions aren't ingredients.
    const inside = (f: Food) => (f.sourceNote ?? '').replace(/\([^)]*(version of|served with) [^)]*\)/, '').split(';').map((x) => x.replace(/^.*?: (?=[\d.]+ g )/, '')).filter((x) => /[\d.]+ g /.test(x));
    const bad = foods.filter((f) => f.source === 'recipe' && fitsDiet(f, 'vegetarian')).flatMap((f) => inside(f).filter((x) => re.test(x) && !/meatless|vegetarian|vegan|veggie|goat.*(cheese|milk)|(cheese|milk).*goat|buffalo.*milk|vegetable|bean|marrow, |hamburger|plant/i.test(x)).map((x) => `${f.name}: ${x.trim()}`));
    expect(bad).toEqual([]);
  });
});
