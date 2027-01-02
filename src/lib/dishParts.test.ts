import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { MORE_PLATES } from '@/data/plates';
import { DISH_PLATES } from '@/data/dishPlates';
import { PART_NAMES } from '@/data/partNames';
import { foodAllergens } from './allergens';
import { dishProfile } from './dishParts';
import { foodById, loadAllFoods } from './foods';
import { partFood } from './plates';
import { unitOptions } from './units';
import type { Food } from './types';

let dishes: Food[] = [];
beforeAll(async () => {
  globalThis.fetch = (async (u: string) => new Response(readFileSync(`public/data/${String(u).split('/').pop()}`))) as never;
  dishes = (await loadAllFoods()).filter((f) => f.source === 'recipe');
});
const byName = (n: string) => dishes.find((f) => f.name === n)!;
const parts = (n: string) => dishProfile(byName(n).id)?.parts.map((p) => `${p.name} ${p.grams}`);

describe('dish parts', () => {
  it('every plate offered on the start screen opens as two or more parts', () => {
    for (const id of MORE_PLATES) expect(dishProfile(id)?.parts.length ?? 0, id).toBeGreaterThan(1);
  });
  it('opens dishes from every part of the world as their stored parts', () => {
    expect(parts('Rice and stew with fish')).toEqual(['Rice 300', 'Nigerian stew 120', 'Fish (catfish) 120']);
    expect(parts('Pounded yam and egusi soup')).toEqual(['Pounded yam 250', 'Egusi soup 250']);
    expect(parts('Rice and peas with jerk chicken')).toEqual(['Rice and peas 300', 'Jerk chicken 180']);
    expect(parts('Steak with potatoes')).toEqual(['Beef steak 200', 'Baked potato 200', 'Green beans 60', 'Oil and seasoning 10']);
    expect(parts('Eru soup with rice')).toEqual(['Eru soup 250', 'Rice 180']);
    expect(parts('Prawn jalfrezi with chapati')?.[1]).toBe('Chapati 60');
    expect(parts('Kimchi fried rice')).toEqual(expect.arrayContaining(['Rice 280', 'Kimchi 80', 'Fried egg 50']));
  });
  it('keeps a dish cooked into one thing whole, with the staples it is served with as sides', () => {
    const egusi = dishProfile('recipe:r001')!;
    expect(egusi.parts.map((p) => p.name)).toEqual(['Egusi soup']);
    expect(egusi.sides.map((p) => p.name)).toEqual(expect.arrayContaining(['Pounded yam', 'Eba']));
    for (const n of ['Moi moi', 'Akara', 'Suya']) expect(dishProfile(byName(n).id)?.parts.length ?? 1, n).toBe(1);
  });
  it('every plate adds up to the dish it came from, and every part is a real food with its own measure', () => {
    let plates = 0; const off: string[] = [], bad: string[] = [];
    for (const f of dishes) {
      const p = dishProfile(f.id);
      if (!p) continue;
      if (new Set([...p.parts, ...p.sides].map((x) => x.foodId)).size !== p.parts.length + p.sides.length) bad.push(`${f.name}: twice`);
      let kcal = 0, protein = 0, grams = 0;
      for (const x of p.parts) {
        const food = partFood(x.foodId);
        if (!food || !(x.grams > 0) || !unitOptions(food).some((o) => o.key === x.unit)) { bad.push(`${f.name}: ${x.name} ${x.unit}`); continue; }
        kcal += ((food.per100.kcal ?? 0) * x.grams) / 100; protein += (food.per100.protein * x.grams) / 100; grams += x.grams;
      }
      if (p.parts.length < 2) continue;
      plates++;
      // A dish served with a staple weighs its cooked weight here, its raw ingredients there: compare the whole serving.
      // Plates made of other dishes are listed by the grams on the plate, so they're compared at that weight.
      const g = f.id in DISH_PLATES ? grams : f.portions.find((x) => /medium/.test(x.label))?.grams ?? f.portions[0]?.grams ?? grams;
      const want = ((f.per100.kcal ?? 0) * g) / 100, wantP = (f.per100.protein * g) / 100;
      if (Math.abs(kcal - want) > Math.max(12, want * 0.04) || Math.abs(protein - wantP) > Math.max(1.5, wantP * 0.05)) off.push(`${f.name}: ${Math.round(kcal)} vs ${Math.round(want)} kcal, ${protein.toFixed(1)} vs ${wantP.toFixed(1)} g`);
    }
    expect(bad).toEqual([]);
    expect(off).toEqual([]);
    expect(plates).toBeGreaterThan(4000);
  });
  it('an everyday name never hides an allergen its record shows', () => {
    const avoid = ['Fish', 'Shellfish', 'Eggs', 'Gluten', 'Wheat', 'Soy', 'Milk', 'Peanuts', 'Tree nuts', 'Sesame'];
    const hidden: string[] = [];
    for (const [key, name] of Object.entries(PART_NAMES)) {
      const f = foodById(`usda:${key}`) ?? foodById(`cofid:${key}`) ?? foodById(`afcd:${key}`) ?? foodById(`recipe:${key}`);
      if (!f) { hidden.push(`${key} ${name}: no record`); continue; }
      const short = foodAllergens({ ...f, name }, avoid);
      for (const a of foodAllergens(f, avoid)) if (!short.includes(a)) hidden.push(`${name} hides ${a} (${f.name})`);
    }
    expect(hidden).toEqual([]);
  });
});
