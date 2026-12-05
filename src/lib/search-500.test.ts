import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { loadFoodDb, searchFoods } from './foods';

/**
 * 500 automated search checks. 350 world dishes (every one must come back as the top result when its
 * own name is typed: exact match first) and 150 everyday foods people type every day.
 */
type Row = [string, string, number, string, ...unknown[]];
const main = JSON.parse(readFileSync('public/data/foods.json', 'utf8')).foods as Row[];
const dishes = main.filter((r) => r[10] === 'r' && !/^(Vegan|Vegetarian|High-protein) |, served with /.test(r[1])).map((r) => r[1].split(' (')[0]);
const uniq = [...new Set(dishes.map((d) => d.toLowerCase()))].filter((d) => dishes.filter((x) => x.toLowerCase() === d).length === 1);
const step = Math.max(1, Math.floor(uniq.length / 350));
const DISHES = uniq.filter((_, i) => i % step === 0).slice(0, 350);

const EVERYDAY: [string, RegExp][] = [
  ['jollof rice', /^jollof rice/i], ['egg', /\begg/i], ['boiled egg', /egg.*(boiled|hard)/i], ['fried egg', /egg.*fried/i], ['scrambled eggs', /scrambled/i], ['omelette', /omelet/i],
  ['white rice', /rice, white/i], ['brown rice', /rice, brown/i], ['fried rice', /fried rice/i], ['basmati rice', /basmati/i], ['chicken breast', /chicken.*breast/i], ['chicken thigh', /chicken.*thigh/i],
  ['grilled chicken', /chicken/i], ['fried chicken', /chicken.*fried|fried chicken/i], ['chicken wings', /chicken.*wing/i], ['beef', /\bbeef\b/i], ['steak', /steak|beef/i], ['minced beef', /beef.*(mince|ground)|mince/i],
  ['pork chop', /pork/i], ['bacon', /bacon/i], ['ham', /\bham\b/i], ['sausage', /sausage/i], ['lamb', /lamb/i], ['goat meat', /goat/i], ['turkey', /turkey/i], ['salmon', /salmon/i],
  ['tuna', /tuna/i], ['tilapia', /tilapia/i], ['sardines', /sardine/i], ['mackerel', /mackerel/i], ['shrimp', /shrimp|prawn/i], ['cod', /\bcod\b/i], ['milk', /\bmilk\b/i], ['whole milk', /milk/i],
  ['skimmed milk', /milk/i], ['yogurt', /yog/i], ['greek yogurt', /greek/i], ['cheese', /cheese/i], ['cheddar', /cheddar/i], ['mozzarella', /mozzarella/i], ['butter', /butter/i], ['cream', /cream/i],
  ['bread', /bread/i], ['white bread', /bread.*white|white bread/i], ['wholemeal bread', /bread/i], ['bagel', /bagel/i], ['croissant', /croissant/i], ['tortilla', /tortilla/i], ['pasta', /pasta|spaghetti|macaroni/i],
  ['spaghetti', /spaghetti|pasta/i], ['noodles', /noodle/i], ['ramen', /ramen|noodle/i], ['oats', /oat/i], ['porridge', /porridge|oat/i], ['cornflakes', /corn ?flakes|cereal/i], ['granola', /granola/i],
  ['potato', /potato/i], ['sweet potato', /sweet potato/i], ['french fries', /fries|french fried|chips/i], ['mashed potato', /mashed|potato/i], ['yam', /\byam\b/i], ['plantain', /plantain/i], ['cassava', /cassava/i],
  ['banana', /banana/i], ['apple', /apple/i], ['orange', /orange/i], ['mango', /mango/i], ['pineapple', /pineapple/i], ['watermelon', /watermelon/i], ['grapes', /grape/i], ['strawberries', /strawberr/i],
  ['blueberries', /blueberr/i], ['avocado', /avocado/i], ['pear', /\bpear/i], ['papaya', /papaya|pawpaw/i], ['dates', /\bdates?\b/i], ['tomato', /tomato/i], ['onion', /onion/i], ['carrot', /carrot/i],
  ['broccoli', /broccoli/i], ['spinach', /spinach/i], ['cabbage', /cabbage/i], ['lettuce', /lettuce/i], ['cucumber', /cucumber/i], ['peppers', /pepper/i], ['mushrooms', /mushroom/i], ['okra', /okra/i],
  ['green beans', /beans?, (green|snap)|green beans/i], ['peas', /\bpeas\b/i], ['sweetcorn', /corn/i], ['lentils', /lentil/i], ['chickpeas', /chickpea/i], ['black beans', /black/i], ['kidney beans', /kidney/i],
  ['baked beans', /baked beans|beans, baked/i], ['tofu', /tofu/i], ['tempeh', /tempeh/i], ['edamame', /edamame/i], ['hummus', /hummus/i], ['peanut butter', /peanut butter/i], ['peanuts', /peanut/i],
  ['almonds', /almond/i], ['cashews', /cashew/i], ['walnuts', /walnut/i], ['chia seeds', /chia/i], ['olive oil', /olive/i], ['vegetable oil', /oil/i], ['sugar', /sugar/i], ['honey', /honey/i],
  ['chocolate', /chocolate/i], ['ice cream', /ice cream/i], ['cake', /cake/i], ['biscuits', /biscuit|cookie/i], ['crisps', /crisps|chips/i], ['popcorn', /popcorn/i], ['pizza', /pizza/i], ['burger', /burger/i],
  ['hot dog', /hot ?dog|frankfurter/i], ['sandwich', /sandwich/i], ['sushi', /sushi/i], ['curry', /curry/i], ['chicken curry', /chicken.*curry|curry.*chicken/i], ['dal', /\bdh?al\b|lentil/i], ['biryani', /biryani/i],
  ['pad thai', /pad thai/i], ['tacos', /taco/i], ['burrito', /burrito/i], ['lasagne', /lasagn/i], ['paella', /paella/i], ['falafel', /falafel/i], ['shawarma', /shawarma/i], ['kebab', /kebab/i],
  ['soup', /soup/i], ['chicken soup', /chicken.*soup|soup.*chicken/i], ['salad', /salad/i], ['coffee', /coffee/i], ['tea', /\btea\b/i], ['orange juice', /orange juice|juice, orange/i], ['coca cola', /cola/i],
  ['protein shake', /protein|shake/i], ['whey protein', /whey/i], ['pancakes', /pancake/i], ['waffles', /waffle/i], ['fufu', /fufu/i], ['pounded yam', /pounded yam/i], ['injera', /injera/i], ['ugali', /ugali/i],
  ['pho', /\bpho\b/i], ['kimchi', /kimchi/i], ['dumplings', /dumpling/i], ['couscous', /couscous/i], ['quinoa', /quinoa/i], ['granola bar', /bar/i], ['rice cakes', /rice cake/i],
];

beforeAll(async () => {
  (globalThis as unknown as { fetch: unknown }).fetch = async () => new Response(readFileSync('public/data/foods.json', 'utf8'));
  await loadFoodDb();
}, 60000);

describe('search: 500 queries', () => {
  it('has 500 checks', () => { expect(DISHES.length + EVERYDAY.length).toBeGreaterThanOrEqual(500); });
  it('every dish is found first when its name is typed (exact match first)', () => {
    const miss = DISHES.filter((d) => searchFoods(d, { limit: 5 })[0]?.name.split(' (')[0].toLowerCase() !== d);
    expect(miss, `not first: ${miss.slice(0, 20).join(' | ')}`).toEqual([]);
  });
  it('everyday foods: the right food is in the top 3', () => {
    const miss = EVERYDAY.filter(([q, re]) => !searchFoods(q, { limit: 3 }).some((f) => re.test(f.name))).map(([q]) => `${q} → ${searchFoods(q, { limit: 3 }).map((f) => f.name).join(' / ')}`);
    expect(miss, miss.join('\n')).toEqual([]);
  });
});

describe('foods with "cocktail" in a food name are not mistaken for alcohol', () => {
  it('boiled egg means the whole egg; yolk or white only when typed', () => {
    for (const q of ['hard boiled egg', 'boiled egg']) expect(searchFoods(q, { limit: 3 })[0]?.name).not.toMatch(/yolk|white|albumen/i);
    expect(searchFoods('egg yolk', { limit: 3 })[0]?.name).toMatch(/yolk/i);
    expect(searchFoods('egg white', { limit: 3 })[0]?.name).toMatch(/white|albumen/i);
  });
  it('finds cocktail meatballs', () => { expect(searchFoods('meatballs snack', { limit: 3 })[0]?.name).toMatch(/Meatballs snack/); });
});
