import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
// @ts-expect-error a plain script, without types
import { plainName } from '../../scripts/plain-dish-names.mjs';

// Diaries, favourites and recents point at recipe ids, so a dish must keep its id forever.
describe('standard recipe ids are permanent', () => {
  const reg = JSON.parse(readFileSync('scripts/recipe-ids.json', 'utf8')).ids as Record<string, string>;
  const foods = JSON.parse(readFileSync('public/data/foods.json', 'utf8')).foods as unknown[][];
  it('no id is used twice', () => expect(new Set(Object.values(reg)).size).toBe(Object.values(reg).length));
  it('every dish in the database has the id it was given', () => {
    const names = Object.entries(reg).map(([n, id]) => [plainName(n), id] as [string, string]).sort((x, y) => y[0].length - x[0].length);
    for (const row of foods.filter((r) => r[10] === 'r')) {
      const full = row[1] as string;
      // Longest matching name first: "Jollof rice (vegan)" is its own dish, not "Jollof rice".
      // The registry keeps the full name ("Coq au vin, alcohol-free"); the app shows it without the note.
      const base = names.find(([n]) => full === n || full.startsWith(`${n} (`));
      expect(base, full).toBeTruthy();
      expect(names.filter(([n]) => n === base![0]).map(([, id]) => id), full).toContain(row[0]);
    }
  });
  it('dishes that existed before keep their old ids', () => {
    expect(reg['Nigerian stew']).toBe('r030');
    expect(reg['Native jollof (palm oil rice)']).toBe('r126');
  });
});
