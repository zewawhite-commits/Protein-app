import { describe, expect, it } from 'vitest';
import { expandShort } from './barcodes';
import { readShortBarcode } from './shortBarcode';

const ODD = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const EVEN = ODD.map((x) => [...x].reverse().map((b) => (b === '1' ? '0' : '1')).join(''));
const PARITY = ['EEEOOO', 'EEOEOO', 'EEOOEO', 'EEOOOE', 'EOEEOO', 'EOOEEO', 'EOOOEE', 'EOEOEO', 'EOEOOE', 'EOOEOE'];
/** A picture of a short barcode: grey background, a little noise, optionally slanted or upside down. */
function picture(code: string, { mod = 4, slant = 0, flip = false } = {}) {
  const W = 640, H = 240, px = new Uint8ClampedArray(W * H * 4);
  const bits = `101${[...code.slice(1, 7)].map((d, i) => ((PARITY[+code[7]][i] === 'E') === (code[0] === '0') ? EVEN : ODD)[+d]).join('')}010101`;
  const from = (W - bits.length * mod) / 2;
  let seed = 7;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const at = Math.floor(((flip ? W - 1 - x : x) - from - (y - H / 2) * slant) / mod);
    seed = (seed * 16807) % 2147483647;
    const v = (bits[at] === '1' ? 40 : 205) + (seed % 25);
    px.set([v, v, v, 255], (y * W + x) * 4);
  }
  return [px, W, H] as const;
}

describe('short barcodes on small packs', () => {
  const codes: string[] = [];
  for (let n = 1; codes.length < 60; n += 34567) for (const s of ['0', '1']) for (let d = 0; d < 10; d++) { const c = `${s}${String(n % 1000000).padStart(6, '0')}${d}`; if (expandShort(c)) codes.push(c); }
  it('reads every digit, both kinds, slanted and upside down', () => {
    for (const c of codes) { expect(readShortBarcode(...picture(c))).toBe(c); expect(readShortBarcode(...picture(c, { mod: 3, slant: 0.1 }))).toBe(c); }
    expect(readShortBarcode(...picture('04963406', { flip: true }))).toBe('04963406');
  });
  it('never makes a code out of an ordinary picture', () => {
    let seed = 11; const W = 400, H = 200;
    for (let t = 0; t < 15; t++) {
      const px = new Uint8ClampedArray(W * H * 4); let v = 0;
      const row = Array.from({ length: W }, () => { seed = (seed * 16807) % 2147483647; if (seed % 4 === 0) v = seed % 7 > 3 ? 30 : 220; return v; });
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px.set([row[x], row[x], row[x], 255], (y * W + x) * 4);
      expect(readShortBarcode(px, W, H)).toBeNull();
    }
  });
});
