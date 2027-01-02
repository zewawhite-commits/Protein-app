import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadAllFoods } from './foods';
import { listedNames, resolve, searchInOrder, searchSections, type Tier } from './searchOrder';

beforeAll(async () => {
  globalThis.fetch = (async (u: string) => new Response(readFileSync(`public/data/${String(u).split('/').pop()}`))) as never;
  await loadAllFoods();
});
const tier = (q: string, t: Tier) => (searchSections(q) ?? []).find((s) => s.tier === t)?.rows ?? [];
const names = (q: string, t: Tier) => tier(q, t).map((r) => r.label ?? r.food.name);

describe('search order', () => {
  it('shows the food itself first, and its kinds before any dish', () => {
    for (const [q, want] of [['orange', /^Orange/], ['oranges', /^Orange/], ['kiwi', /^Kiwi fruit/], ['fries', /french fries/i], ['mince', /^Beef, ground/], ['olives', /^Olives/], ['clementine', /^Clementine/], ['crisps', /^Potato chips/], ['honey', /^Honey$/], ['apple', /^Apple/], ['almonds', /almonds/i], ['banana', /^Banana/], ['lemon', /^Lemon/], ['strawberry', /^Strawberr/], ['carrot', /^Carrot/], ['butter', /^Butter/]] as [string, RegExp][])
      expect(`${q}: ${searchInOrder(q)[0].name}`).toMatch(new RegExp(`^${q}: ${want.source.replace('^', '')}|${want.source.replace('^', ': ')}`, 'i'));
    for (const q of ['orange', 'kiwi', 'fries', 'mince', 'olives']) expect(`${q}: ${searchInOrder(q).slice(0, 3).filter((f) => f.source === 'recipe').map((f) => f.name)}`).toBe(`${q}: `);
  });
  it('has a real record for every food it lists', () => {
    expect(listedNames().filter((n) => !resolve(n))).toEqual([]);
  });
  it('lays out rice: basic, varieties, popular dishes, then dishes from other countries', () => {
    expect(searchSections('rice')!.map((s) => s.tier)).toEqual(['basic', 'varieties', 'dishes', 'world', 'more']);
    expect(names('rice', 'basic')).toEqual(['Rice']);
    expect(names('rice', 'varieties')).toEqual(expect.arrayContaining(['White rice, long-grain', 'Coconut rice', 'Jasmine rice', 'Basmati rice', 'Brown rice']));
    expect(names('rice', 'dishes').slice(0, 8)).toEqual(expect.arrayContaining(['Egg fried rice', 'Jollof rice', 'Rice and beans', 'Rice and stew with chicken']));
    expect(names('rice', 'world').slice(0, 10)).toEqual(expect.arrayContaining(['Nigerian fried rice', 'Jollof rice, Ghanaian style', 'Egg fried rice with shrimp, Yangzhou', 'Nasi goreng', 'Chicken biryani', 'Paella valenciana']));
  });
  it.each(['rice', 'chicken', 'bread', 'beans', 'yam', 'plantain', 'eggs', 'fish', 'pasta', 'noodles', 'potatoes', 'beef', 'milk', 'spinach', 'cassava', 'goat', 'lamb', 'cheese'])('keeps the same order for %s, with no food listed twice', (q) => {
    const s = searchSections(q)!;
    const order = ['basic', 'varieties', 'dishes', 'world', 'more'];
    expect(s[0].tier).toBe('basic');
    expect(s[1].tier).toBe('varieties');
    expect(s.map((x) => order.indexOf(x.tier))).toEqual([...s.map((x) => order.indexOf(x.tier))].sort((a, b) => a - b));
    const ids = s.flatMap((x) => x.rows).filter((r) => !r.near).map((r) => r.food.id);
    expect(new Set(ids).size).toBe(ids.length);
    const labels = s.filter((x) => x.tier !== 'more').flatMap((x) => x.rows.map((r) => (r.label ?? r.food.name).toLowerCase()));
    expect(labels.filter((n, i) => labels.indexOf(n) !== i)).toEqual([]);
  });
  it('shows dishes from many parts of the world, not one region', () => {
    for (const q of ['rice', 'chicken', 'fish', 'beans', 'noodles', 'potato', 'beef']) expect(new Set(tier(q, 'world').slice(0, 20).map((r) => r.country).filter(Boolean)).size).toBeGreaterThanOrEqual(10);
  });
  it('starts with the exact dish when one is searched for, then its country versions', () => {
    expect(searchSections('jollof rice')).toBeNull();
    const j = searchInOrder('jollof rice').map((f) => f.name);
    expect(j.slice(0, 3)).toEqual(['Jollof rice', 'Jollof rice, Ghanaian style', 'Sierra Leone jollof rice']);
    expect(searchInOrder('waakye')[0].name).toBe('Waakye');
    expect(searchInOrder('jollof')[0].name).toBe('Jollof rice');
    expect(searchInOrder('indonesian fried rice')[0].name).toBe('Nasi goreng');
    expect(searchInOrder('ghanaian jollof rice')[0].name).toBe('Jollof rice, Ghanaian style');
    expect(searchInOrder('paella').slice(0, 5).every((f) => /paella/i.test(f.name))).toBe(true);
  });
  it('leaves a particular food as the best match, not a list of dishes', () => {
    expect(searchInOrder('brown rice')[0].name).toMatch(/^Rice, brown/);
    expect(searchInOrder('chicken breast')[0].name).toMatch(/breast/);
  });
});
