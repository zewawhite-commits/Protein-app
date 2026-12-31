import { describe, expect, it, vi } from 'vitest';

vi.mock('../_lib/accounts.js', () => ({ admin: () => null, userFromToken: async () => null }));

const DISHES = ['Jollof rice', 'Egusi soup', 'Moi moi', 'Suya', 'Pounded yam', 'Efo riro', 'Injera', 'Bobotie', 'Thieboudienne', 'Chicken fried rice',
  'Pad thai', 'Sushi', 'Ramen', 'Chicken tikka masala', 'Paella', 'Lasagne', 'Tacos al pastor', 'Shakshuka', 'Beef pho', 'Greek salad'];

describe('recipe photos are matched to the actual dish', () => {
  it('accepts only photos whose description names the dish, for 20 dishes', async () => {
    process.env.PEXELS_API_KEY = 'test';
    delete process.env.UNSPLASH_ACCESS_KEY;
    const { findDishPhoto, dishWords } = await import('../photos');
    for (const dish of DISHES) {
      const words = dishWords(dish);
      // The library answers with an unrelated photo first, then the right one.
      const fake = (async () => new Response(JSON.stringify({ photos: [
        { id: 1, url: 'https://www.pexels.com/photo/1', photographer: 'A', photographer_url: 'https://pexels.com/@a', alt: 'A green salad bowl with tomatoes', src: { medium: '', large2x: 'https://images.pexels.com/photos/1/wrong.jpeg' } },
        { id: 2, url: 'https://www.pexels.com/photo/2', photographer: 'B', photographer_url: 'https://pexels.com/@b', alt: `Delicious ${dish.toLowerCase()} served on a plate`, src: { medium: '', large2x: 'https://images.pexels.com/photos/2/right.jpeg' } },
      ] }), { headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch;
      const p = await findDishPhoto(dish, fake);
      expect(words.length, dish).toBeGreaterThan(0);
      expect(p?.url, dish).toBe('https://images.pexels.com/photos/2/right.jpeg');
      expect(p?.licence).toBe('Pexels License');
      expect(p?.author).toBe('B');
    }
  });
  it('returns nothing (placeholder) when no photo names the dish', async () => {
    const { findDishPhoto } = await import('../photos');
    const fake = (async () => new Response(JSON.stringify({ photos: [{ id: 1, url: '', photographer: 'A', photographer_url: '', alt: 'Bowl of salad', src: { medium: '', large2x: 'x' } }] }))) as unknown as typeof fetch;
    expect(await findDishPhoto('Chicken fried rice', fake)).toBeNull();
  });
  it('fried rice must mention every key word: "fried rice" photo is not used for "chicken fried rice" unless it shows chicken', async () => {
    const { describes, dishWords } = await import('../photos');
    expect(describes('plate of fried rice', dishWords('Chicken fried rice'))).toBe(false);
    expect(describes('chicken fried rice with egg', dishWords('Chicken fried rice'))).toBe(true);
  });
  it('a busy library is not the same as "no photo of this dish"', async () => {
    const { findDishPhoto } = await import('../photos');
    const asked: { answered?: boolean } = {};
    expect(await findDishPhoto('Greek salad', (async () => new Response('Rate Limit Exceeded', { status: 403 })) as unknown as typeof fetch, asked)).toBeNull();
    expect(asked.answered).toBeFalsy();
    expect(await findDishPhoto('Greek salad', (async () => new Response(JSON.stringify({ photos: [] }))) as unknown as typeof fetch, asked)).toBeNull();
    expect(asked.answered).toBe(true);
  });
});
