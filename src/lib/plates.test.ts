import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { MEATS, MORE_PLATES, PLATES, PROTEINS, SIDES } from '@/data/plates';
import { copyPlan } from './diary';
import { foodById, loadAllFoods } from './foods';
import { sumEntries } from './nutrition';
import { addOnce, amountText, chooseMeat, diaryBlocks, meatChoices, meatKind, meatPart, nudge, partItem, planBlocks, plateFor, plateTotals, resize, type PlateItem } from './plates';
import { foodAllergens } from './allergens';
import { fitsDiet } from './goals';
import type { LogEntry } from './types';
import { unitOptions } from './units';

beforeAll(async () => {
  globalThis.fetch = (async (u: string) => new Response(readFileSync(`public/data/${String(u).split('/').pop()}`))) as never;
  await loadAllFoods();
});
const waakye = plateFor('recipe:r013')!;
const build = (p = waakye): PlateItem[] => p.parts.map((x) => partItem(x, foodById(x.foodId)!, 1, true));
const entry = (id: string, plate?: string): LogEntry => ({ id, date: '2026-12-01', meal: 'lunch', foodId: id, food: { name: id, per100: { protein: 1, kcal: 1 } }, grams: 10, loggedAt: 1, ...(plate && { plate: { id: plate, name: 'P', unit: '1 tbsp' } }) }) as unknown as LogEntry;

describe('plate profiles', () => {
  it('every part, side and protein is a real food record with calories and its own measure', () => {
    const all = [...PLATES.flatMap((p) => [...p.parts, ...p.sides]), ...PROTEINS, ...SIDES, ...MEATS.flatMap((m) => m.ways.map((w) => w.part))];
    for (const x of all) {
      const f = foodById(x.foodId);
      expect(f, `${x.name} ${x.foodId}`).toBeTruthy();
      expect(f!.per100.kcal, x.name).toBeGreaterThan(0);
      expect(unitOptions(f!).some((o) => o.key === x.unit), `${x.name}: ${x.unit}`).toBe(true);
    }
    for (const p of PLATES) expect(foodById(p.dish), p.name).toBeTruthy();
  });
  it('shows amounts people can read', () => {
    for (const p of PLATES) for (const x of [...p.parts, ...p.sides, ...MEATS.flatMap((m) => m.ways.map((w) => w.part))]) expect(amountText(partItem(x, foodById(x.foodId)!)), `${p.name}: ${x.name}`).not.toMatch(/\d\.\d|\/| or /);
  });
  it('never lists a food twice on one plate', () => {
    for (const p of PLATES) { const ids = [...p.parts, ...p.sides].map((x) => x.foodId); expect(new Set(ids).size).toBe(ids.length); }
  });
  it('the short everyday name never hides an allergen the full record shows', () => {
    const avoid = ['Fish', 'Shellfish', 'Eggs', 'Gluten', 'Wheat', 'Soy', 'Dairy', 'Pork', 'Beef', 'Peanuts', 'Tree nuts', 'Sesame'];
    const hidden: string[] = [];
    for (const x of [...PROTEINS, ...SIDES, ...MEATS.flatMap((m) => m.ways.map((w) => w.part)), ...PLATES.flatMap((p) => [...p.parts, ...p.sides])]) {
      const f = foodById(x.foodId)!;
      const short = foodAllergens({ ...f, name: x.name }, avoid);
      hidden.push(...foodAllergens(f, avoid).filter((a) => !short.includes(a)).map((a) => `${x.name} hides ${a}`));
    }
    expect([...new Set(hidden)]).toEqual([]);
  });
  it('names match the record they point at', () => {
    const names = [...PROTEINS, ...SIDES, ...MEATS.flatMap((m) => m.ways.map((w) => w.part)), ...PLATES.flatMap((p) => [...p.parts, ...p.sides])].map((x) => `${x.name} = ${foodById(x.foodId)!.name}`);
    expect([...new Set(names)]).toMatchInlineSnapshot(`
      [
        "Boiled egg = Egg, whole, cooked, hard-boiled",
        "Fried egg = Egg, whole, cooked, fried",
        "Grilled tilapia = Fish, tilapia, grilled",
        "Fried fish (catfish) = Fish, catfish, fried",
        "Chicken thigh, roasted = Chicken thigh, baked, broiled, or roasted, skin eaten, from raw",
        "Fried chicken drumstick = Chicken drumstick, fried, coated, skin / coating eaten, from raw",
        "Stewed beef = Beef, chuck for stew, separable lean and fat, all grades, cooked, braised",
        "Tofu = Tofu, firm, prepared with calcium sulfate and magnesium chloride (nigari)",
        "Black-eyed beans = Cowpeas, common (blackeyes, crowder, southern), mature seeds, cooked, boiled, without salt",
        "Salad = Lettuce, salad with assorted vegetables including tomatoes and/or carrots, no dressing",
        "Rice = Rice, white, cooked, no added fat",
        "Fries = Potato, french fries, NFS",
        "Cabbage = Cabbage, green, cooked with oil",
        "Mashed potatoes = Mashed potatoes",
        "Avocado = Avocado, raw",
        "Spaghetti = Pasta, cooked, enriched, without added salt",
        "Fried plantain = Plantain, cooked with oil",
        "Grilled chicken thigh = Chicken thigh, grilled without sauce, skin eaten",
        "Stewed chicken thigh = Chicken thigh, stewed, skin eaten",
        "Roast chicken thigh = Chicken thigh, baked, broiled, or roasted, skin eaten, from raw",
        "Grilled beef steak = Beef, chuck eye steak, boneless, separable lean and fat, trimmed to 0" fat, all grades, cooked, grilled",
        "Roast beef = Beef, roast",
        "Minced beef = Beef, ground",
        "Fried tilapia = Fish, tilapia, fried",
        "Steamed tilapia = Fish, tilapia, steamed",
        "Grilled salmon = Fish, salmon, grilled",
        "Grilled goat = Goat meat, moderately fat, ca. 10% fat, grilled* (without salt or fat)",
        "Stewed goat = Goat meat, moderately fat, ca. 10% fat, stewed* (as part of a recipe)",
        "Lamb chop = Lamb, chop",
        "Stewed lamb = Lamb, stewing, stewed, lean and fat",
        "Roast lamb = Lamb, leg, whole, roasted, lean and fat",
        "Grilled prawns (shrimp) = Shrimp, grilled",
        "Fried prawns (shrimp) = Shrimp, fried",
        "Pork chop = Pork, chop, lean and fat eaten",
        "Roast pork = Pork, roast",
        "Pulled pork (carnitas) = Pork, carnitas",
        "Fried tofu = Tofu, fried",
        "Shrimp, peeled = Crustaceans, shrimp, cooked",
        "Crab meat = Crab",
        "Corn on the cob = Corn, fresh, cooked, no added fat",
        "Boiled potatoes = Potato, boiled, from fresh, peel not eaten, no added fat",
        "Smoked pork and beef sausage = Sausage, Polish, pork and beef, smoked",
        "Garlic butter sauce = Garlic butter sauce",
        "Snow crab meat = Crustaceans, crab, queen, cooked, moist heat",
        "King crab meat = Crustaceans, crab, alaska king, cooked, moist heat",
        "Lobster tail = Lobster",
        "Crawfish tail meat = Crayfish, cooked",
        "Mussels = Mussels",
        "Clams = Clams, steamed or boiled",
        "Squid = Squid or calamari, fried, no added fat",
        "Scallops = Scallops, steamed or boiled",
        "Broccoli = Broccoli, fresh, cooked, no added fat",
        "Mushrooms = Mushrooms, fresh, cooked, no added fat",
        "Okra = Okra, fresh, cooked, no added fat",
        "Onions = Onions, cooked, boiled, drained, without salt",
        "Sweet potato = Sweet potato, boiled, no added fat",
        "Cajun butter sauce = Cajun butter sauce",
        "Lemon butter sauce = Lemon-butter sauce",
        "Spicy garlic butter sauce = Spicy garlic butter sauce",
        "Garlic chilli oil sauce = Garlic chilli oil sauce",
        "Seafood seasoning = Seafood seasoning",
        "Chicken shish = Chicken, broilers or fryers, breast, meat only, cooked, roasted",
        "Adana kebab (minced lamb) = Lamb, ground, cooked, broiled",
        "Lamb chops = Lamb, loin chops, roasted, lean",
        "Grilled beef = Beef, top sirloin, steak, separable lean and fat, trimmed to 0" fat, all grades, cooked, broiled",
        "Bulgur = Bulgur, cooked",
        "Red peppers = Peppers, sweet, red, cooked, boiled, drained, without salt",
        "Grilled tomato = Tomatoes, standard, grilled, flesh and seeds only",
        "Hummus = Hummus, home prepared",
        "Pita bread (wheat) = Bread, pita, white, enriched",
        "Garlic sauce = Garlic sauce",
        "Cucumber = Cucumber, raw",
        "Yogurt = Yogurt, plain, whole milk",
        "Onions = Onions, raw",
        "Kofta (minced lamb) = Lamb, ground, cooked, broiled",
        "Lamb pieces = Lamb, leg joint, roasted, lean",
        "Lettuce = Lettuce, cos or romaine, raw",
        "Tomatoes = Tomatoes, red, ripe, raw, year round average",
        "Cucumber = Cucumber, with peel, raw",
        "Black beans = Beans, black, mature seeds, cooked, boiled, without salt",
        "Salsa = Salsa, NFS",
        "Guacamole = Guacamole, NFS",
        "Sweetcorn = Corn, fresh, cooked, no added fat",
        "Grated cheese = Cheese, Mexican blend",
        "Sour cream = Sour cream, regular",
        "Corn tortillas = Tortilla, corn",
        "Rice and peas = Rice and peas",
        "Coleslaw = Coleslaw",
        "Macaroni and cheese = Macaroni or noodles with cheese",
        "Gravy = Gravy, NFS",
        "Waakye = Waakye",
        "Gari = Cassava, grated, from fermented white cassava, toasted without oil (white gari)",
        "Shito = Shito",
        "Cow skin (wele) = Cow skin, boiled, no salt",
        "Tomato stew = Nigerian stew",
        "Fish (tilapia) = Fish, tilapia, cooked, dry heat",
        "Rice pilaf = Rice pilaf",
        "Hummus = Hummus, plain",
        "Pickles = Pickles, NFS",
        "Pita bread (wheat) = Bread, pita",
        "Tabbouleh (bulgur wheat) = Tabbouleh",
        "Fattoush = Fattoush",
        "Tahini (sesame) = Tahini",
        "Dal = Dal",
        "Aloo gobi = Aloo gobi",
        "Chapati (wheat) = Bread, chapati or roti, plain, commercially prepared",
        "Raita (yogurt) = Raita, homemade",
        "Palak paneer = Palak paneer",
        "Chana masala = Chana masala",
        "Naan (wheat) = Bread, naan",
        "Papadum = Papadums, takeaway",
        "Chutney = Chutney",
        "Roast potatoes = Roast potatoes",
        "Carrots = Carrots, fresh, cooked, no added fat",
        "Yorkshire pudding (wheat, egg, milk) = Yorkshire pudding, made with whole milk",
        "Peas = Peas, green, cooked, boiled, drained, without salt",
        "Chicken thigh, grilled with sauce = Chicken thigh, grilled with sauce, skin not eaten",
        "Miso soup = Miso soup",
        "Stir-fried vegetables = Vegetables, stir-fried, takeaway",
        "Tamagoyaki (rolled omelette) = Tamagoyaki",
        "Pickled vegetables = Vegetables, pickled",
        "Bulgogi = Bulgogi",
        "Kimchi = Kimchi",
        "Bean sprouts = Bean sprouts, cooked",
        "Spinach = Spinach, fresh, cooked with oil",
        "Gallo pinto = Gallo pinto",
        "Tzatziki = Tzatziki",
        "Feta = Cheese, Feta",
        "Olives = Olives, black",
        "Couscous (wheat) = Couscous, cooked",
        "Vegetable tagine = Vegetable tagine",
        "Chickpeas = Chickpeas, NFS",
        "Injera (can contain wheat) = Injera, Ethiopian bread",
        "Doro wat (chicken and egg) = Doro wat",
        "Misir wat = Misir wat",
        "Gomen (greens) = Gomen",
        "Kachumbari (tomato and onion salad) = Kachumbari",
        "Ugali = Ugali",
        "Sukuma wiki (greens) = Sukuma wiki",
        "Moros y cristianos (rice and beans) = Moros y cristianos",
        "Ropa vieja (beef) = Ropa vieja",
        "Boiled cassava (yuca) = Cassava, boiled in unsalted water",
        "Feijoada (black beans and pork) = Feijoada",
        "Collard greens = Collards, fresh, cooked with oil",
        "Farofa (toasted cassava flour) = Farofa angolana",
        "Orange = Orange, raw",
        "Pork sausage = Pork sausage, link/patty, cooked, pan-fried",
        "Bacon = Pork, cured, bacon, cooked, baked",
        "Baked beans = Baked beans",
        "White toast (wheat) = Bread, white, toasted",
        "Fried mushrooms = Mushrooms, white, fried in corn oil",
        "Black pudding = Black pudding, dry-fried",
        "Cornbread = Cornbread",
        "Corn on the cob = Corn on the cob with butter",
        "Pap (maize) = Ugali",
        "Chakalaka = Chakalaka",
        "Sticky rice = Rice, white, cooked, glutinous",
        "Som tam (papaya salad) = Som tam",
        "Peanut sauce = Peanut sauce",
        "Rice cooked in oil = Rice, white, cooked, made with oil",
        "Kielbasa sausage = Kielbasa, fully cooked, grilled",
        "German potato salad = Potato salad, German style",
        "Sauerkraut = Sauerkraut",
        "Macaroni salad (wheat, egg) = Macaroni or pasta salad, made with mayonnaise",
        "Falafel = Falafel",
        "Banku = Banku",
        "Okro stew = Okro stew, Ghanaian",
        "Kenkey = Maize dough, fermented (kenkey), from whole white maize with salt added, cooked",
        "Red red (bean stew) = Red red",
        "Jollof rice = Jollof rice, Ghanaian style",
      ]
    `);
  });
});

describe('plate maths', () => {
  it('totals are the sum of the parts, the same as the diary', () => {
    const items = build();
    const { totals } = plateTotals(items);
    expect(totals.kcal).toBe(items.reduce((t, i) => t + Math.round((i.food.per100.kcal! * i.grams) / 100), 0));
    expect(totals).toEqual(sumEntries(items.map((i) => ({ food: i.food, foodId: i.food.id, grams: i.grams }) as unknown as LogEntry)));
  });
  it('a nutrient no part has is unknown, not zero', () => {
    const f = foodById('recipe:r013')!;
    const bare = { ...f, per100: { protein: 1, kcal: null, carbs: null, fat: null } } as unknown as typeof f;
    expect(plateTotals([{ food: bare, grams: 100 }]).known.kcal).toBeNull();
  });
  it('size changes scale the usual parts but leave changed and added ones alone, and regular restores exactly', () => {
    const items = build();
    items[3] = { ...items[3], grams: 45, touched: true };
    const egg = partItem(PROTEINS[0], foodById(PROTEINS[0].foodId)!);
    const large = resize([...items, egg], waakye.sizes!.large);
    expect(large.map((i) => i.grams)[0]).toBe(400);
    expect(large[3].grams).toBe(45);
    expect(large[4].grams).toBe(50);
    expect(resize(large, waakye.sizes!.regular).map((i) => i.grams)).toEqual([...items, egg].map((i) => i.grams));
  });
  it('adding the same food again never doubles it', () => {
    const items = build();
    expect(addOnce(items, [items[0]])).toHaveLength(items.length);
  });
  it('steps in the food’s own measure and never reaches zero', () => {
    const egg = partItem(PROTEINS[0], foodById(PROTEINS[0].foodId)!);
    expect(amountText(egg)).toBe('1 egg');
    const two = { ...egg, grams: nudge(egg, 1) };
    expect([two.grams, amountText(two)]).toEqual([100, '2 eggs']);
    expect(nudge(egg, -1)).toBe(50);
    const shito = build()[3];
    expect(amountText(shito)).toBe('1 tbsp');
    expect(nudge(shito, 1)).toBe(22.5);
  });
});

describe('plates in the diary', () => {
  it('gathers the parts of a plate, leaving other foods and lone parts as they are', () => {
    const b = diaryBlocks([entry('a', 'p'), entry('x'), entry('b', 'p'), entry('c', 'solo')]);
    expect(b.map((x) => (x.kind === 'plate' ? x.entries.map((e) => e.id).join('+') : x.entry.id))).toEqual(['a+b', 'x', 'c']);
  });
  it('a planned plate is one block until a part is answered on its own', () => {
    const p = (id: string, x: Partial<LogEntry> = {}) => ({ ...entry(id, 'p'), planned: true, ...x });
    expect(planBlocks([p('a'), p('b')])).toHaveLength(1);
    expect(planBlocks([p('a'), p('b', { planned: undefined })]).map((b) => b.kind)).toEqual(['food', 'food']);
  });
  it('a copy is its own plate, with its parts still together', () => {
    const c = copyPlan([entry('a', 'p'), entry('b', 'p'), entry('x')], '2026-12-02', '2026-12-04');
    expect(c[0].plate!.id).not.toBe('p');
    expect(c[0].plate!.id).toBe(c[1].plate!.id);
    expect(c[0].plate!.unit).toBe('1 tbsp');
    expect(c[2].plate).toBeUndefined();
  });
});

it('sausages by their own names are meat, and pork where they usually are', () => {
  for (const n of ['Kielbasa, fully cooked, grilled', 'Bratwurst', 'Mortadella', 'Gyro sandwich']) expect(fitsDiet({ name: n }, 'vegetarian'), n).toBe(false);
  expect(fitsDiet({ name: 'Falafel gyro' }, 'vegetarian')).toBe(true);
  expect(foodAllergens(foodById('usda:173877')!, ['Pork'])).toEqual(['Pork']);
  expect(foodAllergens(foodById('cofid:19-114')!, ['Pork'])).toEqual(['Pork']);
});
it('cornbread made with wheat flour still warns about gluten, corn tortillas do not', () => {
  expect(foodAllergens(foodById('recipe:r1853')!, ['Gluten'])).toEqual(['Gluten']);
  expect(foodAllergens(foodById('usda:2707823')!, ['Gluten'])).toEqual([]);
});

describe('which meat or fish', () => {
  const any = () => true;
  const open = (dish: string) => { const p = plateFor(dish)!; return { p, items: build(p) }; };
  const choose = (items: PlateItem[], p: ReturnType<typeof plateFor>, kind: string, way?: string) => {
    const c = meatChoices(items, p, any, foodById).find((m) => m.kind === kind)!;
    const part = meatPart(c, p, foodById, any, way);
    return chooseMeat(items, partItem(part, foodById(part.foodId)!, 1, true));
  };
  it('offers chicken, beef and fish on every plate that isn’t built around its own meat', () => {
    for (const p of PLATES.filter((x) => x.meats !== false)) {
      const kinds = meatChoices(build(p), p, any, foodById).map((m) => m.kind);
      expect(kinds, p.name).toEqual(expect.arrayContaining(p.dish === 'recipe:r113' ? ['chicken', 'beef'] : p.dish === 'recipe:r330' ? ['chicken', 'fish'] : ['chicken', 'beef', 'fish']));
    }
    expect(meatChoices(open('recipe:r021').items, open('recipe:r021').p, any, foodById)).toEqual([]);
  });
  it('is on many cuisines, and each ready-made plate is listed once', () => {
    expect(PLATES.length).toBeGreaterThanOrEqual(28);
    const ids = [...PLATES.map((p) => p.dish), ...MORE_PLATES];
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('adds a meat to a plate without one, and changes only that when another is picked', () => {
    const { p, items } = open('recipe:r013');
    const chicken = choose(items, p, 'chicken');
    expect(chicken).toHaveLength(items.length + 1);
    const beef = choose(chicken, p, 'beef', 'Stewed');
    expect(beef.map((i) => i.name)).toEqual(['Waakye', 'Stewed beef', 'Spaghetti', 'Gari', 'Shito']);
    expect(chooseMeat(beef, null).map((i) => [i.food.id, i.grams])).toEqual(items.map((i) => [i.food.id, i.grams]));
  });
  it('gives the dish its own meat back', () => {
    const { p, items } = open('recipe:r8791');
    expect(meatKind(items[1].food)).toBe('beef');
    const fish = choose(items, p, 'fish');
    expect(fish.map((i) => i.name)).not.toContain('Bulgogi');
    expect(choose(fish, p, 'beef')[1].name).toBe('Bulgogi');
  });
  it('keeps the diary entry and never doubles a meat already there', () => {
    const { p, items } = open('recipe:r1563');
    const logged = items.map((i, k) => ({ ...i, entryId: `e${k}` }));
    expect(choose(logged, p, 'fish')[2].entryId).toBe('e2');
    const tilapia = MEATS.find((m) => m.kind === 'fish')!.ways[0].part;
    const both = addOnce(items, [partItem(tilapia, foodById(tilapia.foodId)!)]);
    expect(choose(both, p, 'fish')).toHaveLength(items.length);
  });
  it('fits the person: no meat for vegetarians, and always something to choose', () => {
    const { p, items } = open('recipe:r330');
    expect(meatChoices(items, p, (f) => !/chicken|lamb|goat|fish|shrimp/i.test(f.name), foodById).map((m) => m.kind)).toEqual(['tofu', 'beans']);
  });
  it('stays away from desserts, breakfast bowls and dishes with meat inside', () => {
    const one = (name: string, source = 'usda-sr') => [{ food: { id: 'x', name, source, per100: { protein: 5, kcal: 100 } }, name, grams: 100, unit: 'g' }] as unknown as PlateItem[];
    for (const n of ['Rice pudding', 'Oatmeal', 'Mango sticky rice', 'Potato chips']) expect(meatChoices(one(n), undefined, any, foodById), n).toEqual([]);
    expect(meatChoices(one('Chicken fried rice', 'recipe'), undefined, any, foodById)).toEqual([]);
    expect(meatChoices(one('Coconut rice', 'recipe'), undefined, any, foodById).length).toBeGreaterThan(5);
    expect(meatKind({ id: 'x', name: 'Butter chicken', source: 'recipe', per100: { protein: 12 } } as never)).toBeUndefined();
  });
});
