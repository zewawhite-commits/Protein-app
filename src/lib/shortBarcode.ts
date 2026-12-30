import { expandShort } from './barcodes';

/**
 * Reads the short 8-digit barcode on US and Canadian cans and small packs (UPC-E). The ZXing library
 * can't: its JavaScript version loses the first and last digits. Phones without their own barcode reader
 * (every iPhone browser) need this one.
 */
// Widths of the four bars and gaps of each digit, in the "odd" form; the "even" form is the same backwards.
const ODD = [[3, 2, 1, 1], [2, 2, 2, 1], [2, 1, 2, 2], [1, 4, 1, 1], [1, 1, 3, 2], [1, 2, 3, 1], [1, 1, 1, 4], [1, 3, 1, 2], [1, 2, 1, 3], [3, 1, 1, 2]];
// Which digits are "even" (1) says what the last digit is. For codes starting with 1 it's the opposite.
const LAST = ['111000', '110100', '110010', '110001', '101100', '100110', '100011', '101010', '101001', '100101'];

/** Edges between dark and light along one line, between pixels, starting with the first dark bar. */
function edges(line: ArrayLike<number>, cut: number): number[] {
  const out: number[] = [];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    if ((a < cut) !== (b < cut)) { if (!out.length && b >= cut) continue; out.push(i - 1 + (cut - a) / (b - a)); }
  }
  return out;
}

function readLine(line: ArrayLike<number>, cut: number): string | null {
  const e = edges(line, cut);
  // 3 start runs + 6 digits of 4 + 6 end runs = 33 runs, between 34 edges.
  for (let s = 0; s + 33 < e.length; s += 2) {
    const m = (e[s + 33] - e[s]) / 51;
    if (m < 1.2) continue;
    const run = (k: number) => (e[s + k + 1] - e[s + k]) / m;
    // Clear space on both sides, then the thin start and end bars.
    if ((e[s] - (s ? e[s - 1] : 0)) / m < 5 || ((e[s + 34] ?? line.length) - e[s + 33]) / m < 4) continue;
    if ([0, 1, 2, 27, 28, 29, 30, 31, 32].some((k) => run(k) < 0.4 || run(k) > 1.8)) continue;
    let digits = '', parity = '';
    for (let d = 0; d < 6; d++) {
      const w = [0, 1, 2, 3].map((k) => run(3 + d * 4 + k)), size = w[0] + w[1] + w[2] + w[3];
      if (Math.abs(size - 7) > 1.2) break;
      let best = 1e9, second = 1e9, pick = '';
      ODD.forEach((p, n) => [p, [...p].reverse()].forEach((q, even) => {
        const off = q.reduce((t, x, k) => t + Math.abs(x - (w[k] * 7) / size), 0);
        if (off < best) { second = best; best = off; pick = `${n}${even}`; } else if (off < second) second = off;
      }));
      if (best > 1.8 || second - best < 0.25) break;
      digits += pick[0]; parity += pick[1];
    }
    if (digits.length < 6) continue;
    const at = LAST.indexOf(parity), flipped = LAST.indexOf(parity.replace(/[01]/g, (x) => (x === '1' ? '0' : '1')));
    const code = at >= 0 ? `0${digits}${at}` : flipped >= 0 ? `1${digits}${flipped}` : '';
    if (code && expandShort(code)) return code;
  }
  return null;
}

/** The short code in a camera picture (RGBA pixels), or null. At least three lines have to agree. */
export function readShortBarcode(px: ArrayLike<number>, width: number, height: number): string | null {
  const votes = new Map<string, number>();
  const line = (n: number, at: (i: number) => number) => {
    const v = Array.from({ length: n }, (_, i) => { const p = at(i) * 4; return 0.3 * px[p] + 0.59 * px[p + 1] + 0.11 * px[p + 2]; });
    const sorted = [...v].sort((a, b) => a - b), lo = sorted[Math.floor(n * 0.03)], hi = sorted[Math.floor(n * 0.97)];
    if (hi - lo < 40) return null;
    for (const t of [0.5, 0.4, 0.6]) for (const l of [v, [...v].reverse()]) { const c = readLine(l, lo + (hi - lo) * t); if (c) return c; }
    return null;
  };
  for (let k = 0; k < 30; k++) {
    const f = 0.2 + (0.6 * k) / 29, y = Math.floor(height * f), x = Math.floor(width * f);
    for (const c of [line(width, (i) => y * width + i), line(height, (i) => i * width + x)]) {
      if (!c) continue;
      const n = (votes.get(c) ?? 0) + 1;
      if (n >= 3) return c;
      votes.set(c, n);
    }
  }
  return null;
}
