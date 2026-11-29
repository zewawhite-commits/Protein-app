import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { loadAllFoods, searchFoods } from './foods';
import { WORLD_NAMES, plainName } from '../data/worldNames';

/**
 * Other names for world dishes (from Wikipedia's national-dish, street-food and breakfast lists):
 * each one, typed into search, must bring back the dish it names in the first three results.
 */
beforeAll(async () => {
  (globalThis as unknown as { fetch: unknown }).fetch = async (u: string) => new Response(readFileSync('public' + String(u).split('?')[0], 'utf8'));
  await loadAllFoods();
}, 120000);

describe('world dish names', () => {
  for (const [said, target] of Object.entries(WORLD_NAMES)) {
    it(`${said} → ${target}`, () => {
      const want = plainName(target).split(/[\s-]+/).filter((w) => w.length > 2);
      const top = searchFoods(said, { limit: 3 }).map((f) => plainName(`${f.name} ${(f.aliases ?? []).join(' ')}`));
      expect(top.some((n) => want.every((w) => n.includes(w.replace(/s$/, '')))), `${said}: ${top.join(' | ')}`).toBe(true);
    });
  }
  it('new dishes from the world check are searchable by name', () => {
    for (const d of ['carbonade flamande', 'eisbein', 'korokke', 'jajangmyeon', 'patbingsu', 'tanghulu', 'malatang', 'roujiamo', 'aloo chaat', 'kati roll', 'pempek', 'siomay', 'kai yang', 'num banhchok', 'karelian pie', 'dundee cake', 'rumbledethumps', 'zapiekanka', 'chebureki', 'texas toast', 'dutch baby pancake', 'matzah brei', 'pecel lele', 'polbo a feira', 'seitan']) {
      const top = searchFoods(d, { limit: 3 }).map((f) => plainName(f.name));
      expect(top.some((n) => n.includes(plainName(d).split(' ')[0])), `${d}: ${top.join(' | ')}`).toBe(true);
    }
  });
});
