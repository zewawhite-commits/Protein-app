import { describe, expect, it, vi } from 'vitest';

vi.mock('../_lib/accounts.js', () => ({ admin: () => null, userFromToken: async () => null }));

describe('checked free photos are served without a database', () => {
  it('returns bundled photos for known keys and lists them for the credits page', async () => {
    const { GET } = await import('../photos');
    const { FREE_PHOTOS } = await import('../_lib/freePhotos');
    const key = Object.keys(FREE_PHOTOS)[0];
    const d = await (await GET(new Request(`https://x.test/api/photos?keys=${key}`))).json();
    expect(d.photos[key]).toMatchObject({ url: FREE_PHOTOS[key].url, licence: FREE_PHOTOS[key].licence });
    const all = await (await GET(new Request('https://x.test/api/photos?all=1'))).json();
    expect(Object.keys(all.photos).length).toBeGreaterThan(900);
    for (const p of Object.values(FREE_PHOTOS)) expect(p.url).toMatch(/^https:\/\/(upload\.wikimedia\.org|live\.staticflickr\.com|farm\d\.staticflickr\.com)\//);
  });
});
