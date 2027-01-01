import { describe, expect, it, vi } from 'vitest';
import { RECIPE_PHOTOS } from '../_lib/recipePhotos';
import { FREE_PHOTOS } from '../_lib/freePhotos';
import { BETTER, WRONG, rightPhoto } from '../_lib/photoFixes';

let rows: { key: string; url: string; author: string; author_url: null; photo_page: null; blur_color: null }[] = [];
const db = { from: () => ({ select: () => ({ in: (_: string, keys: string[]) => ({ eq: async () => ({ data: rows.filter((r) => keys.includes(r.key)) }) }) }) }) };
vi.mock('../_lib/accounts.js', () => ({ admin: () => db, userFromToken: async () => null }));
const ask = async (keys: string) => {
  const { GET } = await import('../photos');
  return ((await (await GET(new Request(`https://x/api/photos?keys=${encodeURIComponent(keys)}`))).json()) as { photos: Record<string, { url: string } | null> }).photos;
};

describe('a picture is only shown for the food it shows', () => {
  it('never searches a photo library for a dish: no checked picture means none', async () => {
    const get = vi.fn(); vi.stubGlobal('fetch', get);
    process.env.UNSPLASH_ACCESS_KEY = 'test';
    expect(await ask('dish:Chicken fried rice,dish:Slow cooker mystery stew')).toEqual({ 'dish:Chicken fried rice': null, 'dish:Slow cooker mystery stew': null });
    expect(get).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
  it('a recipe named exactly like a checked dish gets that picture', async () => {
    expect((await ask('dish:Aloo paratha'))['dish:Aloo paratha']?.url).toBe(FREE_PHOTOS.dish_aloo_paratha.url);
  });
  it('a picture found to be wrong is dropped wherever it was saved, and a newly chosen one is shown', async () => {
    rows = [{ key: 'dish_ayam_bakar', url: `https://x/${WRONG.dish_ayam_bakar}`, author: 'a', author_url: null, photo_page: null, blur_color: null }];
    expect((await ask('dish_ayam_bakar')).dish_ayam_bakar).toBeNull();
    rows = [{ ...rows[0], url: 'https://x/real-ayam-bakar.jpg' }];
    expect((await ask('dish_ayam_bakar')).dish_ayam_bakar?.url).toBe('https://x/real-ayam-bakar.jpg');
    rows = [];
  });
  it('a checked replacement is used when there is one, and never is itself a wrong one', () => {
    for (const [k, p] of Object.entries(BETTER)) { expect(rightPhoto(k, null)).toBe(p); expect(WRONG[k] && p.url.includes(WRONG[k]), k).toBeFalsy(); expect(p.licence, k).toBeTruthy(); }
    for (const [k, p] of Object.entries(RECIPE_PHOTOS)) expect(p?.url, k).toBeTruthy();
  });
});
