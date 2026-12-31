import { expect, it } from 'vitest';
import { brighten } from './scanner';

it('a dim, grainy striped picture comes out black and white', () => {
  const w = 60, h = 40, d = new Uint8ClampedArray(w * h * 4);
  // Bars of 40 and 60 out of 255, with grain bigger than half the difference.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = (Math.floor(x / 6) % 2 ? 60 : 40) + ((x * 7 + y * 13) % 13) - 6, i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  brighten(d, w, h);
  const at = (x: number, y: number) => d[(y * w + x) * 4];
  for (let y = 5; y < h - 5; y++) { expect(at(3, y)).toBeLessThan(90); expect(at(9, y)).toBeGreaterThan(165); }
});
it('an all-black picture does not break it', () => { const d = new Uint8ClampedArray(20 * 20 * 4); brighten(d, 20, 20); expect([...d].every((v) => v === 0 || v === 255)).toBe(true); });
